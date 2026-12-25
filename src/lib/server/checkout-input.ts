// The checkout form, as the server reads it.
import { z } from 'zod';
import { maxLines, maxQuantity } from '#lib/domain/cart.ts';

const text = z.string().catch('');

export const checkoutForm = z.object({
	name: text,
	email: text,
	phone: text,
	street: text,
	details: text,
	postcode: text,
	city: text,
	note: text,
	/** The checkbox: save the address, under `label`. */
	save: text.transform((value) => value === 'on'),
	label: text,
	key: text,
	seen: text,
	/** The saved address that was chosen. */
	saved: text,
	/** The product to take out of the cart. */
	remove: text
});

const amount = z.int().nonnegative();
const seen = z.object({
	items: z
		.array(
			z.object({
				productId: z.guid(),
				quantity: z.int().min(1).max(maxQuantity),
				unitPriceOre: amount
			})
		)
		// No more than a cart can hold.
		.max(maxLines),
	discountOre: amount,
	deliveryOre: amount,
	totalOre: amount
});

/** What the page showed, or null if it is not what the page writes. */
export function seenIn(value: string) {
	try {
		return seen.safeParse(JSON.parse(value)).data ?? null;
	} catch {
		return null;
	}
}
