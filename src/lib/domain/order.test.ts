import { describe, expect, it } from 'vitest';
import {
	changesSince,
	finishedSteps,
	normalizedNote,
	orderProblems,
	seenOf,
	type OrderInput,
	type PricedCart,
	canBecome,
	orderSearch
} from './order.ts';

const good: OrderInput = {
	name: 'Test Testsson',
	email: 'test@example.com',
	phone: '070-174 06 05',
	street: 'Testgatan 1',
	details: '',
	postcode: '123 45',
	city: 'Stad',
	note: ''
};

describe('what is typed at the checkout', () => {
	it('is accepted with and without the optional fields', () => {
		expect(orderProblems(good)).toEqual({});
		expect(orderProblems({ ...good, details: 'Code 12', note: 'Ring.\r\nTwice.' })).toEqual({});
	});

	it('names every field that is empty, but not the optional ones', () => {
		const empty = Object.fromEntries(Object.keys(good).map((key) => [key, '  '])) as OrderInput;
		expect(orderProblems(empty)).toEqual({
			name: 'empty',
			email: 'empty',
			phone: 'empty',
			street: 'empty',
			postcode: 'empty',
			city: 'empty'
		});
	});

	it.each([
		['name', 'a'.repeat(162), 'too-long'],
		['name', 'A\nB', 'invalid'],
		['email', 'a@b', 'invalid'],
		['phone', '12345', 'invalid'],
		['street', 'a\u202eb', 'invalid'],
		['details', 'a'.repeat(101), 'too-long'],
		['postcode', '1234', 'invalid'],
		['city', 'a'.repeat(51), 'too-long'],
		['note', 'a'.repeat(501), 'too-long'],
		['note', 'a\u0000b', 'invalid']
	])('refuses %s %#', (field, value, problem) => {
		expect(orderProblems({ ...good, [field]: value })).toEqual({ [field]: problem });
	});

	it('counts a line break of a note as one character', () => {
		const note = `${'a'.repeat(249)}\r\n${'b'.repeat(250)}`;
		expect(orderProblems({ ...good, note })).toEqual({});
		expect(normalizedNote(' a\rb ')).toBe('a\nb');
	});
});

describe('what changed since the page was shown', () => {
	const cart: PricedCart = {
		lines: [{ productId: 'a', name: 'Apples', quantity: 2, unitPriceOre: 2000 }],
		discountOre: 0,
		deliveryOre: 4900,
		totalOre: 8900
	};
	const nameOf = (id: string) => (id === 'b' ? 'Pears' : '');

	it('is nothing when the cart is as it was', () => {
		expect(changesSince(seenOf(cart), cart, nameOf)).toEqual([]);
	});

	it('is each price, quantity, product and fee that differs', () => {
		const seen = {
			items: [
				{ productId: 'a', quantity: 1, unitPriceOre: 1500 },
				{ productId: 'b', quantity: 1, unitPriceOre: 100 }
			],
			discountOre: 0,
			deliveryOre: 0,
			totalOre: 1600
		};
		expect(changesSince(seen, cart, nameOf).map((change) => change.kind)).toEqual([
			'price',
			'quantity',
			'gone',
			'delivery'
		]);
	});

	it('leaves a product that ran out to be told by name', () => {
		const blocked: PricedCart = {
			lines: [{ productId: 'a', name: 'Apples', quantity: 2, unitPriceOre: null }],
			discountOre: 0,
			deliveryOre: 0,
			totalOre: 0
		};
		const seen = seenOf(cart);
		expect(changesSince(seen, blocked, nameOf).map((change) => change.kind)).toEqual(['delivery']);
		expect(seenOf(blocked).items).toEqual([]);
	});
});

describe('the steps of an order', () => {
	it('are finished as the status table says', () => {
		expect(
			(['placed', 'packed', 'out_for_delivery', 'delivered', 'cancelled'] as const).map(
				finishedSteps
			)
		).toEqual([1, 2, 3, 4, null]);
	});
});

describe('which step may follow which', () => {
	const all = ['placed', 'packed', 'out_for_delivery', 'delivered', 'cancelled'] as const;
	const allowed = (by: 'customer' | 'staff') =>
		all.flatMap((from) => all.filter((to) => canBecome(from, to, by)).map((to) => `${from} ${to}`));

	it('lets a customer only cancel, and only until the order is packed', () => {
		expect(allowed('customer')).toEqual(['placed cancelled']);
	});

	it('lets staff move an order on, or cancel one that is not delivered', () => {
		expect(allowed('staff')).toEqual([
			'placed packed',
			'placed cancelled',
			'packed out_for_delivery',
			'packed cancelled',
			'out_for_delivery delivered',
			'out_for_delivery cancelled'
		]);
	});
});

it('drops control characters from a search', () => {
	expect(orderSearch('\u0000Anna\u001f Berg\u007f').text).toBe('Anna Berg');
});

describe('the name of an address to save', () => {
	const input = {
		name: 'Test Testsson',
		email: 'test@example.com',
		phone: '0701740605',
		street: 'Testgatan 1',
		details: '',
		postcode: '123 45',
		city: 'Stad',
		note: ''
	};

	it('is needed only when the address is to be saved', () => {
		expect(orderProblems({ ...input, save: false, label: '' })).toEqual({});
		expect(orderProblems({ ...input, save: true, label: ' ' })).toEqual({ label: 'empty' });
		expect(orderProblems({ ...input, save: true, label: 'x'.repeat(51) })).toEqual({
			label: 'too-long'
		});
		expect(orderProblems({ ...input, save: true, label: 'Home' })).toEqual({});
	});
});
