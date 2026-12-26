import { error } from '@sveltejs/kit';
import { z } from 'zod';
import { withTenant } from '#lib/server/db/index.ts';
import {
	adminProducts,
	listCategories,
	productStatuses,
	setInStock
} from '#lib/server/modules/catalogue/index.ts';
import { branchOf } from '#lib/server/product-editor.ts';
import { requireStaff } from '#lib/server/require-account.ts';
import { imageUrl } from '#lib/server/storage/image-url.ts';
import type { Actions, PageServerLoad } from './$types';

const filters = z.object({
	// A NUL character stops PostgreSQL.
	q: z
		.string()
		.catch('')
		.transform((q) => q.replaceAll('\u0000', '').trim().slice(0, 100)),
	category: z.uuid().nullable().catch(null),
	status: z.enum(productStatuses).nullable().catch(null),
	page: z.coerce.number().int().positive().max(100_000).catch(1)
});

export const load: PageServerLoad = async (event) => {
	const { role, storeId } = requireStaff(event);
	const { q, category, status, page } = filters.parse(Object.fromEntries(event.url.searchParams));
	const found = await withTenant(storeId, async (tx) => ({
		categories: (await listCategories(tx)).map(({ id, name }) => ({ id, name })),
		list: await adminProducts(
			tx,
			await branchOf(tx),
			{ search: q, categoryId: category, status, page },
			() => new Date()
		)
	}));
	return {
		owner: role === 'owner',
		search: q,
		category,
		status,
		page: found.list.page,
		pages: found.list.pages,
		categories: found.categories,
		products: found.list.products.map(({ imageKey, ...product }) => ({
			...product,
			image: imageUrl(imageKey)
		}))
	};
};

const stockForm = z.object({ product: z.uuid(), inStock: z.enum(['true', 'false']) });

export const actions: Actions = {
	stock: async (event) => {
		const staff = requireStaff(event);
		const input = stockForm.safeParse(Object.fromEntries(await event.request.formData()));
		if (!input.success) error(400);
		const { product, inStock } = input.data;
		const done = await withTenant(staff.storeId, async (tx) =>
			setInStock(tx, staff, await branchOf(tx), product, inStock === 'true')
		);
		if (!done) error(404);
		return { done: true };
	}
};
