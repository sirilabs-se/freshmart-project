import { randomUUID } from 'node:crypto';
import { submitPromo } from '#lib/server/promo-editor.ts';
import { requireOwner } from '#lib/server/require-account.ts';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = (event) => {
	requireOwner(event);
	const values = {
		code: '',
		percent: '',
		firstDay: '',
		lastDay: '',
		firstOrderOnly: false,
		isActive: true
	};
	return { key: randomUUID(), values };
};

export const actions: Actions = {
	save: (event) => submitPromo(event, requireOwner(event).storeId, null)
};
