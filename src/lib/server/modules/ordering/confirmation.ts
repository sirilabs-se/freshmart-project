// The email of a placed order: a copy of what the order holds, with the private link and the
// store's own details. The customer's note is left out: anyone can order with another's address,
// and it would carry their text and links from the store.
//  It is added in the order's transaction (ORD-6).
import type { TenantTx } from '#lib/server/db/tenant.ts';
import type { StoreSettings } from '#lib/server/modules/tenancy/index.ts';
import type { addMessage } from '#lib/server/notifications/index.ts';
import { orderDetails } from './orders.ts';

export type ConfirmationNeeds = {
	storeSettings: (tx: TenantTx) => Promise<StoreSettings | null>;
	hasReturnsPage: (tx: TenantTx, locale: 'sv' | 'en') => Promise<boolean>;
	addMessage: typeof addMessage;
};

export function createConfirmation(needs: ConfirmationNeeds) {
	const { storeSettings, hasReturnsPage, addMessage } = needs;

	return async function confirm(
		tx: TenantTx,
		orderId: string,
		{ origin, linkToken, locale }: { origin: string; linkToken: string; locale: 'sv' | 'en' }
	) {
		const order = (await orderDetails(tx, { id: orderId }))!;
		const settings = await storeSettings(tx);
		const returns = await hasReturnsPage(tx, locale);
		await addMessage(tx, {
			template: 'order-placed',
			recipient: order.email!,
			locale,
			payload: {
				link: `${origin}/o/${linkToken}`,
				returnsLink: returns ? `${origin}/returns` : null,
				number: order.number,
				items: order.items.map(({ name, sizeText, quantity, lineTotalOre }) => ({
					name,
					sizeText,
					quantity,
					totalOre: lineTotalOre
				})),
				subtotalOre: order.subtotalOre,
				discountOre: order.discountOre,
				promoCode: order.promoCode,
				deliveryOre: order.deliveryOre,
				totalOre: order.totalOre,
				vatLines: order.vatLines,
				name: order.name,
				street: order.street,
				details: order.details,
				postcode: order.postcode,
				city: order.city,
				deliveryText: order.deliveryText,
				seller: {
					legalName: settings?.legalName ?? null,
					orgNumber: settings?.orgNumber ?? null,
					email: settings?.contactEmail ?? null,
					phone: settings?.contactPhone ?? null,
					address: settings?.contactAddress ?? null
				}
			}
		});
	};
}
