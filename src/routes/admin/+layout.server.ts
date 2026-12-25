import { withTenant } from '#lib/server/db/index.ts';
import { headerAccount } from '#lib/server/modules/accounts/index.ts';
import { requireAccount } from '#lib/server/require-account.ts';
import type { LayoutServerLoad } from './$types';

// As in the shop, handle deals with a slash at the end, once it knows the store.
export const trailingSlash = 'ignore';

// Not requireStaff: a customer is shown "No access" inside this layout, and an error from a
// layout would leave it. The pages below ask for the role.
export const load: LayoutServerLoad = async (event) => {
	const { id, role, storeId } = requireAccount(event);
	const storeName = event.locals.store!.name;
	if (role === 'customer') return { storeName, person: null };

	const found = await withTenant(storeId, (tx) => headerAccount(tx, id));
	const name = found?.name ?? found?.email ?? '';
	return { storeName, person: { name, owner: role === 'owner' } };
};
