import { asc } from 'drizzle-orm';
import type { TenantTx } from '#lib/server/db/index.ts';
import { categories } from '#lib/server/db/schema/index.ts';

export type Category = {
	id: string;
	slug: string;
	name: string;
	intro: string | null;
	imageKey: string | null;
};

/** All categories of the store, in their order. */
export async function listCategories(tx: TenantTx): Promise<Category[]> {
	return tx
		.select({
			id: categories.id,
			slug: categories.slug,
			name: categories.name,
			intro: categories.intro,
			imageKey: categories.imageKey
		})
		.from(categories)
		.orderBy(asc(categories.sortOrder), asc(categories.name), asc(categories.id));
}
