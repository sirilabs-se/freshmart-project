// The ordering module: carts, promo codes and orders.
import { SMS_PROVIDER } from '$app/env/private';
import { withTenant, type TenantTx } from '#lib/server/db/index.ts';
import { orderLinkLifeMs } from '#lib/domain/retention.ts';
import { headerAccount, lockAccount, saveAddress } from '#lib/server/modules/accounts/index.ts';
import {
	contentPage,
	defaultBranch,
	deliversTo,
	nextOrderNumber,
	messageStore,
	storeSettings
} from '#lib/server/modules/tenancy/index.ts';
import { addMessage, addText } from '#lib/server/notifications/index.ts';
import { hashToken } from '#lib/server/tokens.ts';
import { sellerOf } from '#lib/domain/receipt.ts';
import { createCancel, type Cancelling } from './cancel.ts';
import { ownOrderId } from './my-orders.ts';
import { receiptOf } from './receipt.ts';
import { createCartFlows } from './flows.ts';
import { createStaffOrders } from './staff.ts';
import { hasEarlierOrder, orderDetails } from './orders.ts';
import { createOrderFlows } from './place-order.ts';

/** Whether a text is sent with the confirmation. The provider is checked at the start. */
export const textsOn = SMS_PROVIDER !== 'none';

export { lastDelivered, listOrders, ownOrder } from './my-orders.ts';
export type { Actor, Quantity, QuantityPreview, StaffOutcome } from './staff.ts';
export type { CancelOutcome, Cancelling } from './cancel.ts';
export type { Again } from './flows.ts';
export { cleanUp } from './clean-up.ts';
export { unitsOrdered } from './orders.ts';
export type { OrderDetails } from './orders.ts';
export type { NewOrder, OrderResult } from './place-order.ts';
export { firstOrderOffer } from './promo.ts';
export {
	adminPromoCode,
	adminPromoCodes,
	deletePromoCode,
	savePromoCode,
	setPromoActive,
	type PromoOutcome
} from './promo-admin.ts';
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
	review: reviewCart,
	again: orderAgain
} = createCartFlows(needs);

const cancel = createCancel({ withTenant, addMessage });

/** `viewer`: who is signed in. */
export function cancelOrder(storeId: string, which: Cancelling, viewer: string | null, now: Date) {
	const placedAfter = new Date(now.getTime() - orderLinkLifeMs);
	return cancel(storeId, which, { viewer, now, placedAfter });
}
export const { placeOrder } = createOrderFlows({
	...needs,
	saveAddress,
	deliversTo,
	nextOrderNumber,
	storeSettings,
	hasReturnsPage: async (tx, locale) => !!(await contentPage(tx, 'returns', locale)),
	addMessage,
	addText,
	textsOn
});

/** The order of a private link, or null: a wrong link and an old one look alike. */
export function orderByLink(storeId: string, token: string, now: Date) {
	const placedAfter = new Date(now.getTime() - orderLinkLifeMs);
	return withTenant(storeId, (tx) =>
		orderDetails(tx, { linkTokenHash: hashToken(token), placedAfter })
	);
}

const storeSeller = async (tx: TenantTx) =>
	sellerOf((await messageStore(tx)).name, await storeSettings(tx));

/** The receipt of a private link's order, or null. */
export function receiptByLink(storeId: string, token: string, now: Date) {
	const placedAfter = new Date(now.getTime() - orderLinkLifeMs);
	return withTenant(storeId, (tx) =>
		receiptOf(tx, { linkTokenHash: hashToken(token), placedAfter }, storeSeller)
	);
}

/** The receipt of the account's own order, or null. */
export async function ownReceipt(tx: TenantTx, accountId: string, number: string) {
	const id = await ownOrderId(tx, accountId, number);
	return id ? receiptOf(tx, { id }, storeSeller) : null;
}

export type { ShownReceipt } from './receipt.ts';

/** The store admin's order list and order page. Each function refuses a customer. */
export const {
	list: staffOrders,
	arrivals: newOrders,
	order: staffOrder,
	deliveries: staffDeliveries,
	deliver: deliverOrder,
	correctPayment,
	move: moveOrder,
	cancel: cancelAsStaff,
	preview: previewQuantities,
	lower: lowerQuantities
} = createStaffOrders({
	nameOf: async (tx, accountId) => (await headerAccount(tx, accountId))?.name ?? null,
	addMessage,
	storeSeller
});
