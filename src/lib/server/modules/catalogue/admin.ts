// What the store's owner and staff do with products (ADM-4). The caller has checked the role and
// reads the branch; the clock is an argument.
import { and, asc, count, eq, ilike, isNotNull, ne, sql } from 'drizzle-orm';
import { z } from 'zod';
import {
	comparisonPrice,
	currentPrice,
	offerOutlook,
	shopDate,
	type PriceSetting
} from '#lib/domain/prices.ts';
import {
	amountText,
	missingToPublish,
	readPrice,
	readProduct,
	type FieldProblem,
	type FieldProblems,
	type Missing,
	type ProductValues
} from '#lib/domain/product-form.ts';
import { slugFrom } from '#lib/domain/slug.ts';
import { onlyOwner, onlyStaff, type Actor } from '#lib/server/actor.ts';
import type { TenantTx } from '#lib/server/db/index.ts';
import { branchProducts, categories, priceHistory, products } from '#lib/server/db/schema/index.ts';
import { historyOf, savePrice, settingOf } from './price.ts';

const tenant = sql`current_setting('app.tenant_id')::uuid`;
export const productStatuses = ['draft', 'active', 'archived'] as const;
export type ProductStatus = (typeof productStatuses)[number];

export const productsPerPage = 50;

export type ProductFilter = {
	search: string;
	categoryId: string | null;
	status: ProductStatus | null;
	page: number;
};

export type Clock = () => Date;

const now = (clock: Clock) => Temporal.Instant.fromEpochMilliseconds(clock().getTime());

const inBranch = (branchId: string) =>
	and(eq(branchProducts.productId, products.id), eq(branchProducts.branchId, branchId));

/** The products of the store by name, 50 a page, whatever their status. */
export async function adminProducts(
	tx: TenantTx,
	branchId: string,
	filter: ProductFilter,
	clock: Clock
) {
	const pattern = `%${filter.search.replace(/[\\%_]/g, '\\$&')}%`;
	const where = and(
		filter.search ? ilike(products.name, pattern) : undefined,
		filter.categoryId ? eq(products.categoryId, filter.categoryId) : undefined,
		filter.status ? eq(products.status, filter.status) : undefined
	);
	const [{ total }] = await tx.select({ total: count() }).from(products).where(where);
	const pages = Math.max(1, Math.ceil(total / productsPerPage));
	const page = Math.min(Math.max(1, filter.page), pages);
	const rows = await tx
		.select({ product: products, price: branchProducts, category: categories.name })
		.from(products)
		.innerJoin(categories, eq(categories.id, products.categoryId))
		.leftJoin(branchProducts, inBranch(branchId))
		.where(where)
		.orderBy(asc(products.name), asc(products.id))
		.limit(productsPerPage)
		.offset((page - 1) * productsPerPage);

	const today = shopDate(now(clock));
	return {
		page,
		pages,
		products: rows.map(({ product, price, category }) => {
			const offer = price && settingOf(price).offer;
			// An offer that has ended is not listed.
			const listed = offer && Temporal.PlainDate.compare(offer.to, today) >= 0 ? offer : null;
			return {
				id: product.id,
				name: product.name,
				imageKey: product.imageKey,
				category,
				status: product.status as ProductStatus,
				priceOre: price?.priceOre ?? null,
				offer: listed && {
					priceOre: listed.priceOre,
					from: listed.from.toString(),
					to: listed.to.toString()
				},
				inStock: price ? price.isAvailable : null
			};
		})
	};
}

export const emptyValues: ProductValues = {
	name: '',
	slug: '',
	categoryId: '',
	type: '',
	description: '',
	storage: '',
	ingredients: '',
	allergens: [],
	noAllergens: false,
	originCountry: '',
	isOrganic: false,
	isFeatured: false,
	isSingleIngredient: false,
	netQuantity: '',
	netUnit: '',
	vatClass: 'food',
	price: '',
	offerPrice: '',
	offerFrom: '',
	offerTo: ''
};

type ProductRow = typeof products.$inferSelect;

export function valuesOf(row: ProductRow, setting: PriceSetting | null, today: Temporal.PlainDate) {
	// An offer that has ended leaves the form, so that the next save takes it away.
	const offer =
		setting?.offer && Temporal.PlainDate.compare(setting.offer.to, today) >= 0
			? setting.offer
			: null;
	return {
		name: row.name,
		slug: row.slug,
		categoryId: row.categoryId,
		type: row.type ?? '',
		description: row.description ?? '',
		storage: row.storage ?? '',
		ingredients: row.ingredients ?? '',
		allergens: row.allergens ?? [],
		noAllergens: row.allergens?.length === 0,
		originCountry: row.originCountry ?? '',
		isOrganic: row.isOrganic,
		isFeatured: row.isFeatured,
		isSingleIngredient: row.isSingleIngredient,
		netQuantity: row.netQuantity ? String(row.netQuantity) : '',
		netUnit: row.netUnit ?? '',
		vatClass: row.vatClass,
		price: setting ? amountText(setting.priceOre) : '',
		offerPrice: offer ? amountText(offer.priceOre) : '',
		offerFrom: offer?.from.toString() ?? '',
		offerTo: offer?.to.toString() ?? ''
	} satisfies ProductValues;
}

/** The product, its price row in the branch and whether it has ever been published. */
async function find(tx: TenantTx, branchId: string, id: string, lock: boolean) {
	const query = tx.select().from(products).where(eq(products.id, id));
	// Not "for update": a cart that takes the product would wait, as long as a whole import runs.
	const [product] = lock ? await query.for('no key update') : await query;
	if (!product) return null;
	const [price] = await tx
		.select()
		.from(branchProducts)
		.where(and(eq(branchProducts.productId, id), eq(branchProducts.branchId, branchId)));
	const [history] = price
		? await tx
				.select({ id: priceHistory.id })
				.from(priceHistory)
				.where(eq(priceHistory.branchProductId, price.id))
				.limit(1)
		: [];
	return {
		product,
		price: price ?? null,
		setting: price ? settingOf(price) : null,
		// The address is fixed from then on, so that links keep working.
		published: product.status !== 'draft' || !!history
	};
}

/** One product as its form shows it, or null. */
export async function adminProduct(tx: TenantTx, branchId: string, id: string, clock: Clock) {
	const found = await find(tx, branchId, id, false);
	if (!found) return null;
	const { product, setting, published } = found;
	return {
		id: product.id,
		name: product.name,
		version: product.version,
		status: product.status as ProductStatus,
		slugFixed: published,
		imageKey: product.imageKey,
		values: valuesOf(product, setting, shopDate(now(clock)))
	};
}

export type Intent = 'save' | 'publish' | 'archive' | 'restore';

export type SaveProduct = {
	/** For a new product, an id made for its form, so that sending it twice makes one. */
	id: string;
	/** Null: a new product. */
	version: number | null;
	values: ProductValues;
	intent: Intent;
	/** A new picture already saved, one that was refused, or "remove". Without it, no change. */
	picture?: { key: string } | { problem: FieldProblem } | 'remove';
	branchId: string;
	clock: Clock;
};

export type SaveOutcome =
	| { status: 'done'; id: string }
	| { status: 'not-found' }
	| { status: 'changed' }
	| { status: 'invalid'; problems: FieldProblems; missing: Missing[] };

const statusAfter = (intent: Intent, before: ProductStatus): ProductStatus =>
	(({ save: before, publish: 'active', archive: 'archived', restore: 'draft' }) as const)[intent];

/** What is stored of a product, as far as the rules look at it. */
export type Known = { product: ProductRow; setting: PriceSetting | null; published: boolean };

/**
 * What saving would do with these values: every rule that needs no other product or category.
 * The form and the CSV import both ask here.
 */
export function checkProduct(
	found: Known | null,
	values: ProductValues,
	{
		intent,
		picture,
		today
	}: { intent: Intent; picture?: SaveProduct['picture']; today: Temporal.PlainDate }
) {
	const { fields, setting, problems } = readProduct(values, {
		setting: found?.setting ?? null,
		today
	});
	const stored = found?.product.imageKey ?? null;
	if (typeof picture === 'object' && 'problem' in picture) problems.picture = picture.problem;
	const imageKey = picture === 'remove' ? null : picture && 'key' in picture ? picture.key : stored;
	if (found?.published && fields.slug !== found.product.slug) problems.slug = 'slug-fixed';
	const status = statusAfter(intent, (found?.product.status ?? 'draft') as ProductStatus);
	// A published product's picture can be replaced, not removed.
	if (picture === 'remove' && stored && status === 'active') problems.picture = 'picture-published';
	// Products published before pictures were asked for stay published without one.
	const missing =
		status === 'active'
			? missingToPublish(fields, { price: !!setting, picture: !!imageKey }).filter(
					(item) => item !== 'picture' || intent === 'publish'
				)
			: [];
	return { fields, setting, imageKey, status, problems, missing };
}

/** Whether the fields and the price are those that are stored. */
export function unchanged(
	found: Pick<Known, 'product' | 'setting'>,
	{ fields, setting }: Pick<ReturnType<typeof checkProduct>, 'fields' | 'setting'>,
	today: Temporal.PlainDate
) {
	return (
		JSON.stringify(valuesOf(found.product, found.setting, today)) ===
		JSON.stringify(valuesOf({ ...found.product, ...fields }, setting, today))
	);
}

/** Saves the form, and the step taken with it. Nothing is saved unless all of it can be. */
export async function saveProduct(
	tx: TenantTx,
	actor: Actor,
	save: SaveProduct
): Promise<SaveOutcome> {
	onlyOwner(actor);
	const { id, branchId, intent, picture, clock } = save;
	// One form of the store is saved at a time, so that two cannot take the same address.
	await tx.execute(
		sql`select pg_advisory_xact_lock(hashtextextended('products:' || current_setting('app.tenant_id'), 0))`
	);
	const found = await find(tx, branchId, id, true);
	if (save.version !== null && !found) return { status: 'not-found' };

	const moment = now(clock);
	const current = { setting: found?.setting ?? null, today: shopDate(moment) };
	const values = { ...save.values };
	// Without JavaScript nothing suggests the address while the name is typed.
	if (!values.slug.trim()) values.slug = slugFrom(values.name);
	const check = checkProduct(found, values, { intent, picture, today: current.today });
	const { fields, setting, imageKey } = check;
	const stored = found?.product.imageKey ?? null;

	if (found && found.product.version !== save.version) {
		// Sent twice: what is stored is already what was sent.
		const same =
			Object.keys(check.problems).length === 0 &&
			imageKey === stored &&
			unchanged(found, check, current.today) &&
			check.status === found.product.status;
		return same ? { status: 'done', id } : { status: 'changed' };
	}

	// Anything but an id, such as in a form sent directly, is no category: the database would fail.
	const [category] =
		check.problems.categoryId || !z.guid().safeParse(fields.categoryId).success
			? []
			: await tx
					.select()
					.from(categories)
					.where(eq(categories.id, fields.categoryId))
					// Waits for a delete of the category, and keeps one from starting.
					.for('key share');
	const [taken] = check.problems.slug
		? []
		: await tx
				.select({ id: products.id })
				.from(products)
				.where(and(eq(products.slug, fields.slug), ne(products.id, id)));
	const problems: FieldProblems = { ...check.problems };
	if (!category) problems.categoryId = 'required';
	if (taken) problems.slug = 'slug-taken';
	const { status, missing } = check;
	if (Object.keys(problems).length || missing.length)
		return { status: 'invalid', problems, missing };

	if (found)
		await tx
			.update(products)
			.set({ ...fields, imageKey, status, version: found.product.version + 1 })
			.where(eq(products.id, id));
	else await tx.insert(products).values({ ...fields, imageKey, id, tenantId: tenant, status });

	await savePrice(tx, {
		branchId,
		productId: id,
		setting,
		published: status === 'active',
		clock
	});
	return { status: 'done', id };
}

/** The switch. It changes nothing else, and not the version. False: no such product with a price. */
export async function setInStock(
	tx: TenantTx,
	actor: Actor,
	branchId: string,
	productId: string,
	inStock: boolean
): Promise<boolean> {
	onlyStaff(actor);
	const rows = await tx
		.update(branchProducts)
		.set({ isAvailable: inStock })
		.where(and(eq(branchProducts.productId, productId), eq(branchProducts.branchId, branchId)))
		.returning({ id: branchProducts.id });
	return rows.length > 0;
}

export type PricePreview = {
	comparison: { amountOre: number; per: 'kg' | 'l' | 'piece' } | null;
	outlook: ReturnType<typeof offerOutlook>;
};

/** What the form says about a price before it is saved. Nothing is written. */
export async function previewPrice(
	tx: TenantTx,
	actor: Actor,
	branchId: string,
	id: string | null,
	values: Pick<
		ProductValues,
		'price' | 'offerPrice' | 'offerFrom' | 'offerTo' | 'netQuantity' | 'netUnit'
	>,
	clock: Clock
): Promise<PricePreview> {
	onlyOwner(actor);
	const moment = now(clock);
	const today = shopDate(moment);
	const found = id ? await find(tx, branchId, id, false) : null;
	const { setting } = readPrice(values, { setting: found?.setting ?? null, today });
	if (!setting) return { comparison: null, outlook: null };

	const quantity = /^\d{1,7}$/.test(values.netQuantity.trim()) ? Number(values.netQuantity) : 0;
	const unit = (['g', 'ml', 'piece'] as const).find((known) => known === values.netUnit);
	const history = found?.price ? await historyOf(tx, found.price.id) : [];
	return {
		comparison:
			quantity && unit
				? comparisonPrice(currentPrice(setting, today).priceOre, quantity, unit)
				: null,
		outlook: offerOutlook(history, setting, moment)
	};
}

/** The keys of the pictures that products and categories show, so the rest can be deleted. */
export async function usedPictureKeys(tx: TenantTx): Promise<string[]> {
	const rows = await tx
		.select({ key: products.imageKey })
		.from(products)
		.where(isNotNull(products.imageKey))
		.union(
			tx.select({ key: categories.imageKey }).from(categories).where(isNotNull(categories.imageKey))
		);
	return rows.map((row) => row.key!);
}
