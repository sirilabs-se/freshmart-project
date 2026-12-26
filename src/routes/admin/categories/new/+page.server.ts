import { randomUUID } from 'node:crypto';
import { submitCategory } from '#lib/server/category-editor.ts';
import { requireOwner } from '#lib/server/require-account.ts';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = (event) => {
	requireOwner(event);
	return { key: randomUUID(), values: { name: '', slug: '', intro: '' } };
};

export const actions: Actions = {
	save: (event) => submitCategory(event, requireOwner(event).storeId, null)
};
