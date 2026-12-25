// The ordering module: carts, promo codes and orders.
import { withTenant, type TenantTx } from '#lib/server/db/index.ts';
import { headerAccount, lockAccount } from '#lib/server/modules/accounts/index.ts';
import { defaultBranch, deliversTo, nextOrderNumber } from '#lib/server/modules/tenancy/index.ts';
import { createCartFlows } from './flows.ts';
import { hasEarlierOrder } from './orders.ts';
import { createOrderFlows } from './place-order.ts';

export { cleanUp } from './clean-up.ts';
export { unitsOrdered } from './orders.ts';
export type { NewOrder, OrderChange, OrderResult, Seen } from './place-order.ts';
export { firstOrderOffer } from './promo.ts';
export type { Cart, CartLine, CartPromo, Change, Changed, Outcome, Shopper } from './flows.ts';

const needs = {
	withTenant,
	defaultBranch,
	lockAccount,
	accountEmail: async (tx: TenantTx, accountId: string) =>
		(await headerAccount(tx, accountId))?.email ?? null,
	hasEarlierOrder
};

export const { view: viewCart, change: changeCart, merge: mergeCart } = createCartFlows(needs);
export const { placeOrder } = createOrderFlows({ ...needs, deliversTo, nextOrderNumber });
