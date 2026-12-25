// The ordering module: carts, promo codes and orders.
import { withTenant, type TenantTx } from '#lib/server/db/index.ts';
import { orderLinkLifeMs } from '#lib/domain/order.ts';
import { headerAccount, lockAccount } from '#lib/server/modules/accounts/index.ts';
import {
	contentPage,
	defaultBranch,
	deliversTo,
	nextOrderNumber,
	storeSettings
} from '#lib/server/modules/tenancy/index.ts';
import { addMessage } from '#lib/server/notifications/index.ts';
import { hashToken } from '#lib/server/tokens.ts';
import { createCartFlows } from './flows.ts';
import { hasEarlierOrder, orderDetails } from './orders.ts';
import { createOrderFlows } from './place-order.ts';

export { cleanUp } from './clean-up.ts';
export { unitsOrdered } from './orders.ts';
export type { OrderDetails } from './orders.ts';
export type { NewOrder, OrderResult } from './place-order.ts';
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

export const {
	view: viewCart,
	change: changeCart,
	merge: mergeCart,
	review: reviewCart
} = createCartFlows(needs);
export const { placeOrder } = createOrderFlows({
	...needs,
	deliversTo,
	nextOrderNumber,
	storeSettings,
	hasReturnsPage: async (tx, locale) => !!(await contentPage(tx, 'returns', locale)),
	addMessage
});

/** The order of a private link, or null: a wrong link and an old one look alike. */
export function orderByLink(storeId: string, token: string, now: Date) {
	const placedAfter = new Date(now.getTime() - orderLinkLifeMs);
	return withTenant(storeId, (tx) =>
		orderDetails(tx, { linkTokenHash: hashToken(token), placedAfter })
	);
}
