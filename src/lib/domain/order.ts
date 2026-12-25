// What a customer types at the checkout. The rules are those of the profile and the addresses.
import {
	addressProblems,
	control,
	emailProblem,
	isBlank,
	maxLengths,
	normalizedPhone,
	textProblem,
	type Problems
} from './account.ts';

export type OrderInput = {
	/** The full name. */
	name: string;
	email: string;
	phone: string;
	street: string;
	/** Floor or door code; may be empty. */
	details: string;
	postcode: string;
	city: string;
	/** To the driver; may be empty. Line breaks are allowed. */
	note: string;
};

/** Whether the address is to be saved to the customer's account, under `label`. */
export type SaveAddress = { save?: boolean; label?: string };

/** A note as it is stored: one kind of line break, and nothing around it. */
export const normalizedNote = (note: string) => note.replace(/\r\n?/g, '\n').trim();

function noteProblem(note: string) {
	const text = normalizedNote(note);
	if (control.test(text.replaceAll('\n', ''))) return 'invalid';
	return text.length > maxLengths.note ? 'too-long' : undefined;
}

/** Only the fields with a problem, in the order of the form. */
export function orderProblems(input: OrderInput & SaveAddress): Problems {
	const { street, details, postcode, city } = input;
	// An address of an account also has a name of its own, which counts only when it is saved.
	const label = input.save ? (input.label ?? '') : 'x';
	const address = addressProblems({ label, street, details, postcode, city });
	const phone =
		textProblem(input.phone, 'phone') ?? (normalizedPhone(input.phone) ? undefined : 'invalid');
	const problems: Problems = {
		name: textProblem(input.name, 'name'),
		email: emailProblem(input.email),
		phone,
		...address,
		note: isBlank(normalizedNote(input.note)) ? undefined : noteProblem(input.note)
	};
	return Object.fromEntries(Object.entries(problems).filter(([, problem]) => problem));
}

export const paymentMethods = ['card', 'cash'] as const;

export type PaymentMethod = (typeof paymentMethods)[number];

/** Why an order that was out could not be delivered. */
export const deliveryFailReasons = [
	'not_home',
	'refused',
	'customer_asked',
	'other'
] as const satisfies readonly CancelReason[];

/** The comment that a corrected payment needs: at most as long as a note. */
export function commentProblem(comment: string) {
	return isBlank(normalizedNote(comment)) ? 'empty' : noteProblem(comment);
}

/** What the checkout page showed. It is only compared, never used. */
export type Seen = {
	items: { productId: string; quantity: number; unitPriceOre: number }[];
	discountOre: number;
	deliveryOre: number;
	totalOre: number;
};

export type PricedCart = {
	lines: {
		productId: string;
		name: string;
		quantity: number;
		/** Null: the product cannot be bought now. */
		unitPriceOre: number | null;
	}[];
	discountOre: number;
	deliveryOre: number;
	totalOre: number;
};

type ProductChange = { productId: string; name: string };

export type OrderChange =
	| (ProductChange & { kind: 'price' | 'quantity'; before: number; after: number })
	| (ProductChange & { kind: 'added' | 'gone' })
	| { kind: 'discount' | 'delivery' | 'total'; before: number; after: number };

/** What a page that shows this cart sends back with its order. */
export const seenOf = (cart: PricedCart): Seen => ({
	items: cart.lines.flatMap(({ productId, quantity, unitPriceOre }) =>
		unitPriceOre === null ? [] : [{ productId, quantity, unitPriceOre }]
	),
	discountOre: cart.discountOre,
	deliveryOre: cart.deliveryOre,
	totalOre: cart.totalOre
});

/**
 * How the cart differs from what the customer saw. A line that cannot be bought is not a change:
 * it is told apart, by name.
 */
export function changesSince(
	seen: Seen,
	cart: PricedCart,
	nameOf: (productId: string) => string
): OrderChange[] {
	const changes: OrderChange[] = [];
	const unseen = new Map(seen.items.map((item) => [item.productId, item]));
	let blocked = false;
	for (const { productId, name, quantity, unitPriceOre } of cart.lines) {
		const about = { productId, name };
		const before = unseen.get(productId);
		unseen.delete(productId);
		if (unitPriceOre === null) blocked = true;
		else if (!before) changes.push({ ...about, kind: 'added' });
		else {
			if (before.unitPriceOre !== unitPriceOre) {
				changes.push({ ...about, kind: 'price', before: before.unitPriceOre, after: unitPriceOre });
			}
			if (before.quantity !== quantity) {
				changes.push({ ...about, kind: 'quantity', before: before.quantity, after: quantity });
			}
		}
	}
	for (const productId of unseen.keys()) {
		changes.push({ kind: 'gone', productId, name: nameOf(productId) });
	}
	for (const [kind, field] of [
		['discount', 'discountOre'],
		['delivery', 'deliveryOre']
	] as const) {
		if (seen[field] !== cart[field]) {
			changes.push({ kind, before: seen[field], after: cart[field] });
		}
	}
	if (!changes.length && !blocked && seen.totalOre !== cart.totalOre) {
		changes.push({ kind: 'total', before: seen.totalOre, after: cart.totalOre });
	}
	return changes;
}

export type OrderStatus = 'placed' | 'packed' | 'out_for_delivery' | 'delivered' | 'cancelled';

/**
 * Which step may follow which (ADR 5), for customers and staff alike. A customer can only cancel,
 * and only until the order is packed; the link of an order counts as its customer.
 */
export function canBecome(from: OrderStatus, to: OrderStatus, by: 'customer' | 'staff'): boolean {
	if (by === 'customer') return from === 'placed' && to === 'cancelled';
	const next: Record<OrderStatus, OrderStatus[]> = {
		placed: ['packed', 'cancelled'],
		packed: ['out_for_delivery', 'cancelled'],
		out_for_delivery: ['delivered', 'cancelled'],
		delivered: [],
		cancelled: []
	};
	return next[from].includes(to);
}

/** The filters of "Orders" and the statuses each one shows; `all` shows every one. */
export const orderFilters = {
	all: null,
	processing: ['placed', 'packed'],
	out: ['out_for_delivery'],
	delivered: ['delivered'],
	cancelled: ['cancelled']
} as const satisfies Record<string, readonly OrderStatus[] | null>;

export type OrderFilter = keyof typeof orderFilters;

export const orderFilter = (value: string | null): OrderFilter =>
	value && Object.hasOwn(orderFilters, value) ? (value as OrderFilter) : 'all';

/** How many of the four steps are finished; null for a cancelled order, which has none. */
export const finishedSteps = (status: OrderStatus): number | null =>
	({ placed: 1, packed: 2, out_for_delivery: 3, delivered: 4, cancelled: null })[status];

/** The statuses in the order of the admin's tabs. */
export const orderStatuses = [
	'placed',
	'packed',
	'out_for_delivery',
	'delivered',
	'cancelled'
] as const satisfies readonly OrderStatus[];

export const orderStatus = (value: string | null): OrderStatus =>
	orderStatuses.find((status) => status === value) ?? 'placed';

/** Why staff cancel an order. */
export const cancelReasons = [
	'customer_asked',
	'not_home',
	'refused',
	'out_of_stock',
	'other'
] as const;

export type CancelReason = (typeof cancelReasons)[number];

/**
 * A search of the admin's order list: `text` is looked for in names, `number` in order numbers,
 * and `phone`, if the text can be part of a phone number, in numbers as they are stored (+46…).
 */
export function orderSearch(value: string) {
	// Control characters are never meant, and the database refuses the character 0.
	const text = value
		.replace(/\p{Cc}/gu, '')
		.trim()
		.slice(0, 100);
	const number = text.replace(/[\s-]/g, '');
	const phone = /^\+?\d+$/.test(number) ? number.replace(/^(?:0046|0)/, '+46') : null;
	return { text, number, phone };
}

/** Quantities are lowered while an order is packed, until it goes out. */
export const canLower = (status: OrderStatus) => status === 'placed' || status === 'packed';
