// The ordering module: carts and promo codes, and later orders.
import { withTenant } from '#lib/server/db/index.ts';
import { headerAccount, lockAccount } from '#lib/server/modules/accounts/index.ts';
import { defaultBranch } from '#lib/server/modules/tenancy/index.ts';
import { createCartFlows } from './flows.ts';
import { hasEarlierOrder } from './promo.ts';

export { cleanUp } from './clean-up.ts';
export { firstOrderOffer } from './promo.ts';
export type { Cart, CartLine, CartPromo, Change, Changed, Outcome, Shopper } from './flows.ts';

export const {
	view: viewCart,
	change: changeCart,
	merge: mergeCart
} = createCartFlows({
	withTenant,
	defaultBranch,
	lockAccount,
	accountEmail: async (tx, accountId) => (await headerAccount(tx, accountId))?.email ?? null,
	hasEarlierOrder
});
