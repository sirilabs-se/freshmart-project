// What a receipt says beyond what the order holds (PAY-6). Amounts are whole öre.
import type { PaymentMethod } from './order.ts';
import type { VatLine } from './vat.ts';

/** The store's details on a receipt. Saved on the order at delivery, so that they stay. */
export type Seller = {
	legalName: string;
	orgNumber: string | null;
	address: string | null;
	email: string | null;
	phone: string | null;
};

export type Receipt = {
	number: string;
	deliveredAt: Date;
	/** What was delivered: missing products are not here. */
	items: {
		name: string;
		sizeText: string;
		quantity: number;
		unitPriceOre: number;
		totalOre: number;
	}[];
	subtotalOre: number;
	discountOre: number;
	promoCode: string | null;
	deliveryOre: number;
	totalOre: number;
	vatLines: VatLine[];
	method: PaymentMethod;
	paidOre: number;
	/** What rounding to whole kronor added or took away, for cash. */
	roundingOre: number;
	seller: Seller;
};

type Details = {
	legalName: string | null;
	orgNumber: string | null;
	contactAddress: string | null;
	contactEmail: string | null;
	contactPhone: string | null;
};

/** A store without a legal name is named as the store is. */
export function sellerOf(storeName: string, details: Details | null): Seller {
	const filled = (value: string | null | undefined) => value?.trim() || null;
	return {
		legalName: filled(details?.legalName) ?? storeName,
		orgNumber: filled(details?.orgNumber),
		address: filled(details?.contactAddress),
		email: filled(details?.contactEmail),
		phone: filled(details?.contactPhone)
	};
}

export const roundingOf = (paidOre: number, totalOre: number) => paidOre - totalOre;
