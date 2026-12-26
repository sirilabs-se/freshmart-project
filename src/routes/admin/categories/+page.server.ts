import { error } from '@sveltejs/kit';
import { z } from 'zod';
import { withTenant } from '#lib/server/db/index.ts';
import { adminCategories, moveCategory } from '#lib/server/modules/catalogue/index.ts';
import { requireOwner } from '#lib/server/require-account.ts';
import { imageUrl } from '#lib/server/storage/image-url.ts';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = async (event) => {
	const { storeId } = requireOwner(event);
	const categories = await withTenant(storeId, adminCategories);
	return {
		categories: categories.map(({ imageKey, ...category }) => ({
			...category,
			image: imageUrl(imageKey)
		}))
	};
};

const moveForm = z.object({
	category: z.uuid(),
	from: z.coerce.number().int().min(0),
	to: z.enum(['up', 'down'])
});

export const actions: Actions = {
	move: async (event) => {
		const owner = requireOwner(event);
		const input = moveForm.safeParse(Object.fromEntries(await event.request.formData()));
		if (!input.success) error(400);
		const { category, from, to } = input.data;
		await withTenant(owner.storeId, (tx) =>
			moveCategory(tx, owner, category, from, to === 'up' ? -1 : 1)
		);
		return { done: true };
	}
};
