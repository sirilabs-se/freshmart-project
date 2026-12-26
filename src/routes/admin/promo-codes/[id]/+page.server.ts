import { randomUUID } from 'node:crypto';
import { error, fail, redirect, type RequestEvent } from '@sveltejs/kit';
import { isId } from '#lib/server/admin-form.ts';
import { withTenant } from '#lib/server/db/index.ts';
import {
	adminPromoCode,
	deletePromoCode,
	setPromoActive
} from '#lib/server/modules/ordering/index.ts';
import { submitPromo } from '#lib/server/promo-editor.ts';
import { requireOwner } from '#lib/server/require-account.ts';
import type { Actions, PageServerLoad } from './$types';

/** The owner's store and the code of the address. */
function ownedCode(event: RequestEvent) {
	const owner = requireOwner(event);
	const id = event.params.id!;
	if (!isId(id)) error(404);
	return { owner, storeId: owner.storeId, id };
}

export const load: PageServerLoad = async (event) => {
	const { storeId, id } = ownedCode(event);
	const promo = await withTenant(storeId, (tx) => adminPromoCode(tx, id, new Date()));
	if (!promo) error(404);
	return { promo, key: randomUUID(), saved: event.url.searchParams.has('saved') };
};

const turn = (isActive: boolean) => async (event: RequestEvent) => {
	const { owner, storeId, id } = ownedCode(event);
	const found = await withTenant(storeId, (tx) => setPromoActive(tx, owner, id, isActive));
	if (!found) error(404);
	redirect(303, `/admin/promo-codes/${id}?saved`);
};

export const actions: Actions = {
	save: (event) => {
		const { owner, id } = ownedCode(event);
		return submitPromo(event, owner, id);
	},
	on: turn(true),
	off: turn(false),
	remove: async (event) => {
		const { owner, storeId, id } = ownedCode(event);
		const outcome = await withTenant(storeId, (tx) => deletePromoCode(tx, owner, id));
		if (outcome === 'used') return fail(409, { used: true });
		redirect(303, '/admin/promo-codes');
	}
};
