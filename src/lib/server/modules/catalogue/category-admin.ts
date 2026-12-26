// What the owner does with categories (ADM-4). The caller has checked the role.
import { asc, count, eq, ne, and, sql } from 'drizzle-orm';
import {
	readCategory,
	type CategoryProblem,
	type CategoryProblems,
	type CategoryValues
} from '#lib/domain/category-form.ts';
import { slugFrom } from '#lib/domain/slug.ts';
import { onlyOwner, type Actor } from '#lib/server/actor.ts';
import type { TenantTx } from '#lib/server/db/index.ts';
import { categories, products } from '#lib/server/db/schema/index.ts';

const tenant = sql`current_setting('app.tenant_id')::uuid`;
const inOrder = [asc(categories.sortOrder), asc(categories.name), asc(categories.id)];
/** One change of the store's categories at a time. */
const lock = (tx: TenantTx) =>
	tx.execute(
		sql`select pg_advisory_xact_lock(hashtextextended('categories:' || current_setting('app.tenant_id'), 0))`
	);

/** The categories in the shop's order, with how many products each has, of any status. */
export async function adminCategories(tx: TenantTx) {
	return tx
		.select({
			id: categories.id,
			name: categories.name,
			imageKey: categories.imageKey,
			products: count(products.id)
		})
		.from(categories)
		.leftJoin(products, eq(products.categoryId, categories.id))
		.groupBy(categories.id)
		.orderBy(...inOrder);
}

export async function adminCategory(tx: TenantTx, id: string) {
	const [found] = await tx.select().from(categories).where(eq(categories.id, id));
	if (!found) return null;
	const [{ total }] = await tx
		.select({ total: count() })
		.from(products)
		.where(eq(products.categoryId, id));
	return {
		id,
		name: found.name,
		version: found.version,
		imageKey: found.imageKey,
		products: total,
		values: { name: found.name, slug: found.slug, intro: found.intro ?? '' }
	};
}

export type SaveCategory = {
	/** For a new one, an id made for its form, so that sending it twice makes one. */
	id: string;
	/** Null: a new category. */
	version: number | null;
	values: CategoryValues;
	picture?: { key: string } | { problem: CategoryProblem } | 'remove';
};

export type CategoryOutcome =
	| { status: 'done'; id: string }
	| { status: 'not-found' }
	| { status: 'changed' }
	| { status: 'invalid'; problems: CategoryProblems };

export async function saveCategory(
	tx: TenantTx,
	actor: Actor,
	save: SaveCategory
): Promise<CategoryOutcome> {
	onlyOwner(actor);
	const { id, picture } = save;
	await lock(tx);
	const [found] = await tx.select().from(categories).where(eq(categories.id, id)).for('update');
	if (save.version !== null && !found) return { status: 'not-found' };

	const values = { ...save.values };
	// The address is fixed once the category is saved, so that links keep working.
	if (found && save.version !== null) values.slug = found.slug;
	else if (!values.slug.trim()) values.slug = slugFrom(values.name);
	const { fields, problems } = readCategory(values);
	if (typeof picture === 'object' && 'problem' in picture) problems.picture = picture.problem;
	const stored = found?.imageKey ?? null;
	const imageKey = picture === 'remove' ? null : picture && 'key' in picture ? picture.key : stored;

	if (found && found.version !== save.version) {
		// Sent twice: what is stored is already what was sent.
		const same =
			!Object.keys(problems).length &&
			imageKey === stored &&
			fields.name === found.name &&
			fields.slug === found.slug &&
			fields.intro === found.intro;
		return same ? { status: 'done', id } : { status: 'changed' };
	}

	if (!problems.slug) {
		const [taken] = await tx
			.select({ id: categories.id })
			.from(categories)
			.where(and(eq(categories.slug, fields.slug), ne(categories.id, id)));
		if (taken) problems.slug = 'slug-taken';
	}
	if (Object.keys(problems).length) return { status: 'invalid', problems };

	if (found)
		await tx
			.update(categories)
			.set({ ...fields, imageKey, version: found.version + 1 })
			.where(eq(categories.id, id));
	else {
		const [{ last }] = await tx
			.select({ last: sql<number>`coalesce(max(${categories.sortOrder}), 0)`.mapWith(Number) })
			.from(categories);
		await tx
			.insert(categories)
			.values({ ...fields, imageKey, id, tenantId: tenant, sortOrder: last + 1 });
	}
	return { status: 'done', id };
}

/**
 * Moves a category one step. `from` is where the person saw it: if it is no longer there, nothing
 * moves, so that a button pressed twice moves it once.
 */
export async function moveCategory(
	tx: TenantTx,
	actor: Actor,
	id: string,
	from: number,
	step: 1 | -1
) {
	onlyOwner(actor);
	await lock(tx);
	const ids = (
		await tx
			.select({ id: categories.id })
			.from(categories)
			.orderBy(...inOrder)
	).map((row) => row.id);
	const to = from + step;
	if (ids[from] !== id || to < 0 || to >= ids.length) return;
	[ids[from], ids[to]] = [ids[to], id];
	for (const [sortOrder, each] of ids.entries())
		await tx.update(categories).set({ sortOrder }).where(eq(categories.id, each));
}

/** Deletes an empty category. With products, of any status, it says how many it has. */
export async function deleteCategory(
	tx: TenantTx,
	actor: Actor,
	id: string
): Promise<{ status: 'done' } | { status: 'has-products'; products: number }> {
	onlyOwner(actor);
	// A product being added waits for this lock, and then finds the category gone.
	const [found] = await tx.select().from(categories).where(eq(categories.id, id)).for('update');
	if (!found) return { status: 'done' };
	const [{ total }] = await tx
		.select({ total: count() })
		.from(products)
		.where(eq(products.categoryId, id));
	if (total) return { status: 'has-products', products: total };
	await tx.delete(categories).where(eq(categories.id, id));
	return { status: 'done' };
}
