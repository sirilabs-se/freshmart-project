// CSV import (ADM-4): a preview that saves nothing about products, then "Import". The rules of a
// product and the way it is saved are those of the form. The role is checked again here.
import { randomUUID } from 'node:crypto';
import { and, eq, inArray, lt, sql } from 'drizzle-orm';
import { shopDate } from '#lib/domain/prices.ts';
import { amountText } from '#lib/domain/product-form.ts';
import {
	columnOf,
	withRow,
	type ImportPreview,
	type ImportResult,
	type RowFault
} from '#lib/domain/product-import.ts';
import { productImportKeptMs } from '#lib/domain/retention.ts';
import { onlyOwner, type Actor } from '#lib/server/actor.ts';
import type { TenantTx } from '#lib/server/db/index.ts';
import {
	branchProducts,
	categories,
	priceHistory,
	productImports,
	products
} from '#lib/server/db/schema/index.ts';
import {
	checkProduct,
	emptyValues,
	saveProduct,
	unchanged,
	valuesOf,
	type Clock
} from './admin.ts';
import { readCsv, type FileProblem } from './csv-file.ts';
import { settingOf } from './price.ts';

const tenant = sql`current_setting('app.tenant_id')::uuid`;

/** Every product of the store as the form would find it, in four queries. */
async function allProducts(tx: TenantTx, branchId: string) {
	const rows = await tx
		.select({ product: products, price: branchProducts })
		.from(products)
		.leftJoin(
			branchProducts,
			and(eq(branchProducts.productId, products.id), eq(branchProducts.branchId, branchId))
		);
	const withHistory = new Set(
		(await tx.selectDistinct({ id: priceHistory.branchProductId }).from(priceHistory)).map(
			(row) => row.id
		)
	);
	return new Map(
		rows.map(({ product, price }) => [
			product.slug,
			{
				product,
				setting: price ? settingOf(price) : null,
				published: product.status !== 'draft' || (!!price && withHistory.has(price.id))
			}
		])
	);
}

async function check(tx: TenantTx, branchId: string, file: Uint8Array, clock: Clock) {
	const read = readCsv(file);
	if ('problem' in read) return read;
	const found = await allProducts(tx, branchId);
	const categoryIds = new Map(
		(await tx.select().from(categories)).map((category) => [category.slug, category.id])
	);
	const today = shopDate(Temporal.Instant.fromEpochMilliseconds(clock().getTime()));
	const slugOf = (cells: { slug?: string }) => cells.slug?.trim() ?? '';
	const times = new Map<string, number>();
	for (const { cells } of read.rows) times.set(slugOf(cells), (times.get(slugOf(cells)) ?? 0) + 1);

	const preview: ImportPreview = {
		created: [],
		changed: [],
		unchanged: 0,
		faulty: 0,
		faults: []
	};
	for (const { line, cells, extraCells } of read.rows) {
		// Its cells are not under their own columns, so nothing else about it is worth saying.
		if (extraCells) {
			preview.faulty++;
			preview.faults.push({ line, column: null, reason: 'cells' });
			continue;
		}
		const slug = slugOf(cells);
		const before = found.get(slug) ?? null;
		const base = before
			? valuesOf(before.product, before.setting, today)
			: { ...emptyValues, slug };
		const { values, unreadable } = withRow(base, { ...cells, slug: '' }, (name) =>
			categoryIds.get(name)
		);
		const result = checkProduct(before, values, { intent: 'save', today });

		const faults: RowFault[] = unreadable.map((column) => ({ line, column, reason: 'boolean' }));
		for (const [field, reason] of Object.entries(result.problems))
			faults.push({
				line,
				column: columnOf[field],
				// The file names a category that the store does not have.
				reason: field === 'categoryId' && cells.category?.trim() ? 'category' : reason
			});
		// A wrong offer leaves no price to go by: the price is not missing then.
		const faulted = new Set<string | null>(faults.map((fault) => fault.column));
		const parts: Partial<Record<string, string[]>> = {
			price: ['price', 'offer_price', 'offer_from', 'offer_to'],
			quantity: ['quantity', 'unit']
		};
		for (const item of result.missing) {
			if ((parts[item] ?? [item]).some((column) => faulted.has(column))) continue;
			faults.push({
				line,
				column: item === 'picture' ? 'slug' : item === 'quantity' ? 'quantity' : item,
				reason: item
			});
		}
		if (slug && times.get(slug)! > 1) faults.push({ line, column: 'slug', reason: 'duplicate' });
		if (faults.length) {
			preview.faulty++;
			preview.faults.push(...faults);
			continue;
		}

		if (before && unchanged(before, result, today)) {
			preview.unchanged++;
			continue;
		}
		const row = {
			line,
			slug,
			id: before?.product.id ?? randomUUID(),
			version: before?.product.version ?? null,
			values
		};
		const priceBefore = before?.setting ? amountText(before.setting.priceOre) : '';
		const priceAfter = result.setting ? amountText(result.setting.priceOre) : '';
		const offerBefore =
			before && base.offerPrice
				? { price: base.offerPrice, from: base.offerFrom, to: base.offerTo }
				: null;
		const set = result.setting?.offer;
		const offerAfter = set
			? { price: amountText(set.priceOre), from: set.from.toString(), to: set.to.toString() }
			: null;
		(before ? preview.changed : preview.created).push({
			...row,
			price: priceBefore === priceAfter ? null : { before: priceBefore, after: priceAfter },
			offer:
				JSON.stringify(offerBefore) === JSON.stringify(offerAfter)
					? null
					: { before: offerBefore, after: offerAfter }
		});
	}
	return preview;
}

/** Checks a file and keeps the good rows for "Import". No product is touched. */
export async function previewImport(
	tx: TenantTx,
	actor: Actor,
	branchId: string,
	file: Uint8Array,
	clock: Clock
): Promise<{ status: 'ok'; id: string } | ({ status: 'refused' } & FileProblem)> {
	onlyOwner(actor);
	const preview = await check(tx, branchId, file, clock);
	if ('problem' in preview) return { status: 'refused', ...preview };
	const [row] = await tx
		.insert(productImports)
		.values({ tenantId: tenant, createdAt: clock(), rows: preview })
		.returning({ id: productImports.id });
	return { status: 'ok', id: row.id };
}

/** A preview that is kept, with the result once it is imported. */
export async function readImport(tx: TenantTx, actor: Actor, id: string) {
	onlyOwner(actor);
	const [row] = await tx.select().from(productImports).where(eq(productImports.id, id));
	return row ? { id, preview: row.rows, result: row.result } : null;
}

/**
 * Saves the good rows, in the caller's transaction. Pressed twice, the second waits and gets the
 * first one's result. Null: the preview is gone.
 */
export async function runImport(
	tx: TenantTx,
	actor: Actor,
	branchId: string,
	id: string,
	clock: Clock
): Promise<ImportResult | null> {
	onlyOwner(actor);
	const [kept] = await tx
		.select()
		.from(productImports)
		.where(eq(productImports.id, id))
		.for('update');
	if (!kept) return null;
	if (kept.result) return kept.result;
	const { created, changed, faulty } = kept.rows;
	const result: ImportResult = {
		created: 0,
		updated: 0,
		unchanged: kept.rows.unchanged,
		faulty,
		skipped: []
	};
	const rows = [...created, ...changed];
	const versions = new Map<string, number>();
	const ids = changed.map((row) => row.id);
	if (ids.length)
		for (const row of await tx
			.select({ id: products.id, version: products.version })
			.from(products)
			.where(inArray(products.id, ids)))
			versions.set(row.id, row.version);

	for (const row of rows) {
		const stale = row.version !== null && versions.get(row.id) !== row.version;
		const outcome = stale
			? null
			: await saveProduct(tx, actor, {
					id: row.id,
					version: row.version,
					values: row.values,
					intent: 'save',
					branchId,
					clock
				});
		if (outcome?.status !== 'done') result.skipped.push(row.slug);
		else if (row.version === null) result.created++;
		else result.updated++;
	}
	await tx.update(productImports).set({ result }).where(eq(productImports.id, id));
	return result;
}

/** Deletes previews after a day. */
export async function cleanUp(tx: TenantTx, now: Date): Promise<void> {
	const before = new Date(now.getTime() - productImportKeptMs);
	await tx.delete(productImports).where(lt(productImports.createdAt, before));
}
