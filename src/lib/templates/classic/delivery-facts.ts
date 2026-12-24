// What a store says about delivery and payment, from its settings.
import { formatAmount } from '#lib/domain/format-amount.ts';
import { m } from '#lib/paraglide/messages.js';
import { getLocale } from '#lib/paraglide/runtime.js';
import type { IconName } from '#lib/ui/icons.ts';
import type { Shop } from '../types.ts';
import { freeDelivery } from './free-delivery.ts';

export type Fact = { icon: IconName; title: string; text?: string; lang?: string };

export function deliveryFacts(shop: Shop, storeLang: string | undefined): Fact[] {
	const facts: Fact[] = [];
	const { deliveryFeeOre, freeDeliveryFromOre } = shop;
	if (deliveryFeeOre !== null) {
		const fee = formatAmount(deliveryFeeOre, getLocale(), { trimZeros: true });
		const free = deliveryFeeOre === 0 ? m.free_delivery() : null;
		const limit = freeDelivery(freeDeliveryFromOre, getLocale(), formatAmount);
		facts.push({
			icon: 'truck',
			title: free ?? limit ?? m.delivery_fee({ amount: fee }),
			text: !free && limit && freeDeliveryFromOre ? m.otherwise_fee({ amount: fee }) : undefined
		});
	}
	if (shop.deliveryText)
		facts.push({
			icon: 'clock',
			title: m.delivery_times(),
			text: shop.deliveryText,
			lang: storeLang
		});
	facts.push({ icon: 'bag', title: m.pay_on_delivery(), text: m.card_or_cash() });
	return facts;
}
