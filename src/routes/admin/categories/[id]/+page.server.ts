import { randomUUID } from 'node:crypto';
import { error, fail, redirect } from '@sveltejs/kit';
import { isId } from '#lib/server/admin-form.ts';
import { submitCategory } from '#lib/server/category-editor.ts';
import { withTenant } from '#lib/server/db/index.ts';
import { adminCategory, deleteCategory } from '#lib/server/modules/catalogue/index.ts';
import { requireOwner } from '#lib/server/require-account.ts';
import { imageUrl } from '#lib/server/storage/image-url.ts';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = async (event) => {
	const { storeId } = requireOwner(event);
	const id = event.params.id;
	if (!isId(id)) error(404);
	const category = await withTenant(storeId, (tx) => adminCategory(tx, id));
	if (!category) error(404);
	const { imageKey, ...shown } = category;
	return {
		category: { ...shown, image: imageUrl(imageKey) },
		key: randomUUID(),
		saved: event.url.searchParams.has('saved')
	};
};

export const actions: Actions = {
	save: (event) => {
		const { storeId } = requireOwner(event);
		return submitCategory(event, storeId, event.params.id);
	},
	remove: async (event) => {
		const { storeId } = requireOwner(event);
		const id = event.params.id;
		if (!isId(id)) error(404);
		const outcome = await withTenant(storeId, (tx) => deleteCategory(tx, id));
		if (outcome.status === 'done') redirect(303, '/admin/categories');
		return fail(409, { hasProducts: outcome.products });
	}
};
