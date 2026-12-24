import { error, fail, redirect } from '@sveltejs/kit';
import { addressProblems } from '#lib/domain/account.ts';
import { addressForm, addressIdForm, uuidOrNull } from '#lib/server/account-input.ts';
import { withTenant } from '#lib/server/db/index.ts';
import {
	addAddress,
	changeAddress,
	deleteAddress,
	listAddresses,
	makeDefault
} from '#lib/server/modules/accounts/index.ts';
import { privateHeaders, requireAccount } from '#lib/server/require-account.ts';
import type { Actions, PageServerLoad } from './$types';

const dones = ['saved', 'default', 'deleted'] as const;

/** The list, or without JavaScript the page to add, edit or delete one (`?new`, `?edit=`). */
export const load: PageServerLoad = async (event) => {
	const account = requireAccount(event);
	event.setHeaders(privateHeaders);
	const addresses = await withTenant(account.storeId, (tx) => listAddresses(tx, account.id));

	const query = event.url.searchParams;
	/** Another account's address is not found, like one that does not exist. */
	const named = (id: string) => addresses.find((address) => address.id === id) ?? error(404);
	const edit = query.get('edit');
	const remove = query.get('delete');
	const view = query.has('new')
		? ({ name: 'new' } as const)
		: edit !== null
			? { name: 'edit' as const, address: named(edit) }
			: remove !== null
				? { name: 'delete' as const, address: named(remove) }
				: ({ name: 'list' } as const);

	const done = dones.find((name) => name === query.get('done')) ?? null;
	return { addresses, view, done };
};

const done = (name: (typeof dones)[number]) => redirect(303, `/account/addresses?done=${name}`);

export const actions: Actions = {
	save: async (event) => {
		const account = requireAccount(event);
		const input = addressForm.parse(Object.fromEntries(await event.request.formData()));
		// Without an id the address is new.
		const id = input.id ? (uuidOrNull(input.id) ?? error(404)) : null;
		const problems = addressProblems(input);
		if (Object.keys(problems).length) return fail(400, { problems, values: input });

		if (id) {
			const found = await withTenant(account.storeId, (tx) =>
				changeAddress(tx, account.id, id, input)
			);
			if (!found) error(404);
		} else {
			const added = await withTenant(account.storeId, (tx) => addAddress(tx, account.id, input));
			if (added === 'full') return fail(400, { problem: added, values: input });
		}
		done('saved');
	},

	// Not `default`, which SvelteKit keeps for a page with one action.
	setDefault: async (event) => {
		const account = requireAccount(event);
		const input = addressIdForm.parse(Object.fromEntries(await event.request.formData()));
		const id = uuidOrNull(input.id) ?? error(404);
		const found = await withTenant(account.storeId, (tx) => makeDefault(tx, account.id, id));
		if (!found) error(404);
		done('default');
	},

	delete: async (event) => {
		const account = requireAccount(event);
		const input = addressIdForm.parse(Object.fromEntries(await event.request.formData()));
		const id = uuidOrNull(input.id) ?? error(404);
		const found = await withTenant(account.storeId, (tx) => deleteAddress(tx, account.id, id));
		if (!found) error(404);
		done('deleted');
	}
};
