// The email of a placed order: a copy of what the order holds, with the private link and the
// store's own details. The customer's note is left out: anyone can order with another's address,
// and it would carry their text and links from the store.
//  It is added in the order's transaction (ORD-6).
import { isSwedishMobile } from '#lib/domain/account.ts';
import type { TenantTx } from '#lib/server/db/tenant.ts';
import type { StoreSettings } from '#lib/server/modules/tenancy/index.ts';
import type { addMessage, addText } from '#lib/server/notifications/index.ts';
import { countIfUnder } from '#lib/server/rate-limits.ts';
import { orderDetails } from './orders.ts';

export type ConfirmationNeeds = {
	storeSettings: (tx: TenantTx) => Promise<StoreSettings | null>;
	hasReturnsPage: (tx: TenantTx, locale: 'sv' | 'en') => Promise<boolean>;
	addMessage: typeof addMessage;
	addText: typeof addText;
	/** False with `SMS_PROVIDER=none`. */
	textsOn: boolean;
};

type Sending = {
	origin: string;
	linkToken: string;
	locale: 'sv' | 'en';
	storeId: string;
	now: Date;
};

export function createConfirmation(needs: ConfirmationNeeds) {
	const { storeSettings, hasReturnsPage, addMessage, addText, textsOn } = needs;

	return async function confirm(
		tx: TenantTx,
		orderId: string,
		{ origin, linkToken, locale, storeId, now }: Sending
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

		const { phone, number, totalOre } = order;
		if (!textsOn || !phone || !isSwedishMobile(phone)) return;
		const full = await countIfUnder(
			tx,
			storeId,
			[
				{ limit: 'textByPhone', who: [phone] },
				{ limit: 'textByStore', who: [] }
			],
			now
		);
		if (full === 'textByStore') console.warn(`Store ${storeId}: the limit of texts is reached`);
		if (full) return;
		await addText(tx, {
			recipient: phone,
			locale,
			payload: { link: `${origin}/o/${linkToken}`, number, totalOre }
		});
	};
}
