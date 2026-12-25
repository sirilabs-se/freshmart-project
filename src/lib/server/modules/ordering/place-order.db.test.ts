// Placing an order, with a set clock, as fm_app (ORD-1 to ORD-5, ACC-4, CAT-2).
import { randomUUID } from 'node:crypto';
import { sql } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import type pg from 'pg';
import { appPool, platformPool } from '../../../../../tests/db/connections.ts';
import { addCategory, addProduct } from '../../../../../tests/db/catalogue-data.ts';
import { addStore, type TestStore } from '../../../../../tests/db/stores.ts';
import { totals } from '#lib/domain/totals.ts';
import { vatLines } from '#lib/domain/vat.ts';
import { createWithTenant, type WithTenant } from '#lib/server/db/tenant.ts';
import { describeError } from '#lib/server/error-log.ts';
import {
	changeAddress,
	deleteAddress,
	headerAccount,
	listAddresses,
	lockAccount,
	saveAddress
} from '#lib/server/modules/accounts/index.ts';
import { productsInCategory, savePopularity } from '#lib/server/modules/catalogue/index.ts';
import {
	contentPage,
	defaultBranch,
	deliversTo,
	nextOrderNumber,
	storeSettings
} from '#lib/server/modules/tenancy/index.ts';
import { addMessage, addText } from '#lib/server/notifications/index.ts';
import { count, countIfUnder, limits } from '#lib/server/rate-limits.ts';
import { newToken } from '#lib/server/tokens.ts';
import { createCartFlows, type Cart, type Shopper } from './flows.ts';
import { hasEarlierOrder, unitsOrdered } from './orders.ts';
import {
	createOrderFlows,
	type NewOrder,
	type OrderNeeds,
	type OrderResult
} from './place-order.ts';

// The other modules' index reads this setting of the app. Their pool is never used here.
vi.mock('$app/env/private', () => ({ DATABASE_APP_URL: '' }));

const day = 24 * 60 * 60_000;
const start = new Date('2026-03-01T12:00:00Z');

let platform: pg.Pool;
let app: pg.Pool;
let withTenant: WithTenant;
let carts: ReturnType<typeof createCartFlows>;
let orders: ReturnType<typeof createOrderFlows>;
let orderNeeds: OrderNeeds;

/** A store that delivers to 12…, for 49 SEK, free from 500 SEK. */
type Shop = TestStore & { category: string; apples: string; soap: string };
let a: Shop;
let b: Shop;

async function shop(label: string): Promise<Shop> {
	const store = await addStore(platform, label);
	await platform.query(
		'update branches set delivery_fee_ore = 4900, free_delivery_from_ore = 50000 where id = $1',
		[store.branchId]
	);
	await platform.query('delete from delivery_areas where tenant_id = $1', [store.tenantId]);
	await platform.query(
		`insert into delivery_areas (tenant_id, branch_id, postcode_prefix) values ($1, $2, '12')`,
		[store.tenantId, store.branchId]
	);
	const category = await addCategory(platform, store, { slug: 'shelf', name: 'Shelf' });
	const product = async (slug: string, priceOre: number, vatClass: string) =>
		(
			await addProduct(
				platform,
				store,
				{ slug, name: slug, categoryId: category, vatClass },
				{ priceOre, offer: null }
			)
		).productId;
	const apples = await product('apples', 2000, 'food');
	const soap = await product('soap', 3000, 'standard');
	return { ...store, category, apples, soap };
}

beforeAll(async () => {
	platform = platformPool();
	app = appPool();
	withTenant = createWithTenant(app);
	const needs = {
		withTenant,
		defaultBranch,
		lockAccount,
		accountEmail: async (tx: Parameters<typeof headerAccount>[0], id: string) =>
			(await headerAccount(tx, id))?.email ?? null,
		hasEarlierOrder
	};
	carts = createCartFlows(needs);
	orderNeeds = {
		...needs,
		saveAddress,
		deliversTo,
		nextOrderNumber,
		storeSettings,
		hasReturnsPage: async (tx, locale) => !!(await contentPage(tx, 'returns', locale)),
		addMessage,
		addText,
		textsOn: true
	};
	orders = createOrderFlows(orderNeeds);
	a = await shop('a');
	b = await shop('b');
});
afterAll(async () => {
	await Promise.all([platform.end(), app.end()]);
});

const later = (hours: number) => new Date(start.getTime() + hours * 60 * 60_000);

/** A browser with an IP of its own, so that no test uses up another's limits. */
const guest = (store: Shop = a, over: Partial<Shopper> = {}): Shopper => ({
	storeId: store.tenantId,
	ip: randomUUID(),
	now: start,
	accountId: null,
	token: null,
	...over
});

async function account() {
	const email = `${randomUUID()}@example.com`;
	const { rows } = await platform.query<{ id: string }>(
		'insert into accounts (tenant_id, email) values ($1, $2) returning id',
		[a.tenantId, email]
	);
	return { id: rows[0].id, email };
}

/** Someone with these in the cart. */
async function filled(products: string[] = [a.apples], shopper = guest()) {
	for (const productId of products) {
		const { keepToken } = await carts.change(shopper, { kind: 'add', productId });
		shopper.token = keepToken ?? shopper.token;
	}
	return shopper;
}

const show = (shopper: Shopper) => carts.view(shopper.storeId, shopper, shopper.now);

const seen = (cart: Cart) => ({
	items: cart.lines.map(({ productId, quantity, unitPriceOre }) => ({
		productId,
		quantity,
		unitPriceOre: unitPriceOre!
	})),
	discountOre: cart.discountOre,
	deliveryOre: cart.deliveryOre,
	totalOre: cart.totalOre
});

/** A phone number of its own, so that no test uses up another's limits. */
const phone = () => `070${String(Math.floor(Math.random() * 1e7)).padStart(7, '0')}`;

/** What the checkout page of this cart would send. */
async function checkout(shopper: Shopper, over: Partial<NewOrder> = {}): Promise<NewOrder> {
	return {
		name: ' Test Testsson ',
		email: 'Test@Example.com',
		phone: phone(),
		street: 'Testgatan 1',
		details: ' ',
		postcode: '123 45',
		city: 'Stad',
		note: 'Ring.\r\nTwice.',
		key: newToken(),
		locale: 'sv',
		origin: 'https://a.example.se',
		seen: seen(await show(shopper)),
		...over
	};
}

const place = async (shopper: Shopper, over: Partial<NewOrder> = {}) =>
	orders.placeOrder(shopper, await checkout(shopper, over));

function placed(result: OrderResult) {
	if (!result.ok) throw new Error(`Refused: ${JSON.stringify(result)}`);
	return result;
}

async function rows<T extends pg.QueryResultRow>(query: string, ...values: unknown[]) {
	return (await platform.query<T>(query, values)).rows;
}
const ordersOf = (store: Shop) =>
	rows<{ number: string }>(
		`select number from orders where tenant_id = $1 and number <> 'SEED' order by number`,
		store.tenantId
	);

/** The order with its lines and events, as stored. */
async function stored(id: string) {
	const [order] = await rows('select * from orders where id = $1', id);
	const items = await rows('select * from order_items where order_id = $1 order by name', id);
	const events = await rows('select * from order_events where order_id = $1', id);
	return { order, items, events };
}

describe('an order', () => {
	it('keeps its own copy of everything, with sums and VAT from domain/', async () => {
		await platform.query(
			`insert into promo_codes (tenant_id, code, percent) values ($1, 'TENOFF', 10)`,
			[a.tenantId]
		);
		await platform.query(`update branches set delivery_text = 'Weekdays' where id = $1`, [
			a.branchId
		]);
		const shopper = await filled([a.apples, a.apples, a.soap]);
		await carts.change(shopper, { kind: 'code', code: 'tenoff' });
		const result = placed(await place(shopper));

		const expected = totals({
			lines: [
				{ unitPriceOre: 2000, quantity: 2 },
				{ unitPriceOre: 3000, quantity: 1 }
			],
			promoPercent: 10,
			delivery: { feeOre: 4900, freeFromOre: 50000 }
		});
		expect(result.order).toMatchObject({
			subtotalOre: expected.subtotalOre,
			discountOre: expected.discountOre,
			deliveryOre: expected.deliveryOre,
			totalOre: expected.totalOre
		});
		expect(result.order.number).toMatch(/^[A-Z]+\d{6}$/);

		const before = await stored(result.order.id);
		expect(before.order).toMatchObject({
			name: 'Test Testsson',
			email: 'test@example.com',
			street: 'Testgatan 1',
			details: null,
			postcode: '12345',
			city: 'Stad',
			note: 'Ring.\nTwice.',
			delivery_text: 'Weekdays',
			promo_code: 'TENOFF',
			promo_percent: 10,
			locale: 'sv',
			status: 'placed',
			payment_status: 'unpaid',
			account_id: null,
			vat_lines: vatLines({
				lines: [
					{ amountOre: 4000, vatPercent: 12 },
					{ amountOre: 3000, vatPercent: 25 }
				],
				discountOre: expected.discountOre,
				deliveryOre: expected.deliveryOre,
				deliveryVatPercent: 25
			})
		});
		expect(before.order.phone).toMatch(/^\+4670\d{7}$/);
		expect(before.items).toMatchObject([
			{ name: 'apples', size_text: '500\u00a0g', unit_price_ore: 2000, quantity_ordered: 2 },
			{ name: 'soap', vat_class: 'standard', vat_percent: 25, quantity: 1 }
		]);
		expect(before.events).toMatchObject([{ type: 'placed', actor_account_id: null }]);
		expect(await show(shopper)).toMatchObject({ lines: [], promo: null });

		await platform.query(`update products set name = 'Renamed' where id = $1`, [a.soap]);
		await platform.query('update branch_products set price_ore = 9900 where product_id = $1', [
			a.soap
		]);
		await platform.query(`update promo_codes set percent = 50 where tenant_id = $1`, [a.tenantId]);
		await platform.query('delete from promo_codes where tenant_id = $1', [a.tenantId]);
		expect(await stored(result.order.id)).toEqual(before);
		await platform.query(`update products set name = 'soap' where id = $1`, [a.soap]);
		await platform.query('update branch_products set price_ore = 3000 where product_id = $1', [
			a.soap
		]);
	});

	it('uses the VAT rates of the day in Stockholm', async () => {
		// 23:30 in UTC on the last day of March 2026 is 1 April in Stockholm, when food VAT drops.
		const rateAt = async (now: string) => {
			const shopper = await filled([a.apples], guest(a, { now: new Date(now) }));
			const [item] = (await stored(placed(await place(shopper)).order.id)).items;
			return item.vat_percent as number;
		};
		expect(await rateAt('2026-03-31T21:30:00Z')).toBe(12);
		expect(await rateAt('2026-03-31T22:30:00Z')).toBe(6);
	});
});

describe('a change since the customer looked', () => {
	async function refused(change: (shopper: Shopper) => Promise<unknown>) {
		const shopper = await filled([a.apples]);
		const input = await checkout(shopper);
		const count = (await ordersOf(a)).length;
		await change(shopper);
		const result = await orders.placeOrder(shopper, input);
		expect(await ordersOf(a)).toHaveLength(count);
		expect((await show(shopper)).lines.length).toBeGreaterThan(0);
		return result;
	}
	const set = (query: string) => platform.query(query, [a.apples]);
	const about = { productId: expect.any(String) as string };

	it('is a new price', async () => {
		const result = await refused(() =>
			set('update branch_products set price_ore = 2100 where product_id = $1')
		);
		await set('update branch_products set price_ore = 2000 where product_id = $1');
		expect(result).toMatchObject({
			ok: false,
			reason: 'changed',
			changes: [{ ...about, name: 'apples', kind: 'price', before: 2000, after: 2100 }]
		});
	});

	it('is an offer that started', async () => {
		const result = await refused(() =>
			set(
				`update branch_products set offer_price_ore = 1500, offer_from = '2026-02-01',
				offer_to = '2026-04-01' where product_id = $1`
			)
		);
		await set(
			`update branch_products set offer_price_ore = null, offer_from = null, offer_to = null
			where product_id = $1`
		);
		expect(result).toMatchObject({ changes: [{ kind: 'price', before: 2000, after: 1500 }] });
	});

	it('is another quantity, a product more or one less', async () => {
		const more = await refused((shopper) =>
			carts.change(shopper, { kind: 'add', productId: a.apples })
		);
		expect(more).toMatchObject({ changes: [{ kind: 'quantity', before: 1, after: 2 }] });

		const added = await refused((shopper) =>
			carts.change(shopper, { kind: 'add', productId: a.soap })
		);
		expect(added).toMatchObject({ changes: [{ kind: 'added', name: 'soap' }] });

		const shopper = await filled([a.apples, a.soap]);
		const input = await checkout(shopper);
		await carts.change(shopper, { kind: 'remove', productId: a.soap });
		expect(await orders.placeOrder(shopper, input)).toMatchObject({
			changes: [{ kind: 'gone', productId: a.soap, name: 'soap' }]
		});
	});

	it('is a new delivery fee', async () => {
		const fee = (ore: number) =>
			platform.query('update branches set delivery_fee_ore = $2 where id = $1', [a.branchId, ore]);
		const result = await refused(() => fee(5900));
		await fee(4900);
		expect(result).toMatchObject({ changes: [{ kind: 'delivery', before: 4900, after: 5900 }] });
	});

	it('is a code that stopped working, which an order then leaves out', async () => {
		await platform.query(
			`insert into promo_codes (tenant_id, code, percent) values ($1, 'BRIEF', 10)`,
			[a.tenantId]
		);
		const shopper = await filled();
		await carts.change(shopper, { kind: 'code', code: 'BRIEF' });
		const input = await checkout(shopper);
		await platform.query(`update promo_codes set is_active = false where code = 'BRIEF'`);
		expect(await orders.placeOrder(shopper, input)).toMatchObject({
			ok: false,
			changes: [{ kind: 'discount', before: 200, after: 0 }]
		});
		// Having seen that, the customer can order.
		const order = placed(await place(shopper)).order;
		expect((await stored(order.id)).order).toMatchObject({ promo_code: null, promo_percent: null });
	});

	it.each([
		['ran out', 'update branch_products set is_available = false where product_id = $1'],
		['was archived', `update products set status = 'archived' where id = $1`]
	])('is a product that %s', async (_what, query) => {
		const result = await refused(() => set(query));
		await set('update branch_products set is_available = true where product_id = $1');
		await set(`update products set status = 'active' where id = $1`);
		expect(result).toMatchObject({
			reason: 'unavailable',
			products: [{ productId: a.apples, name: 'apples' }]
		});
	});

	it('compares what was seen, and never uses it', async () => {
		const shopper = await filled();
		const real = seen(await show(shopper));
		const cheap = { ...real, totalOre: 1 };
		expect(await place(shopper, { seen: cheap })).toMatchObject({
			changes: [{ kind: 'total', before: 1, after: 6900 }]
		});
		const odd = { ...real, items: [{ productId: 'x', quantity: 1, unitPriceOre: 1 }] };
		expect(await place(shopper, { seen: odd })).toMatchObject({ reason: 'changed' });
	});
});

describe('other refusals', () => {
	it('names the fields that are wrong', async () => {
		const shopper = await filled();
		expect(
			await place(shopper, { name: '', email: 'x', postcode: '1', note: 'a'.repeat(501), key: 'x' })
		).toEqual({
			ok: false,
			forgetToken: false,
			reason: 'invalid',
			problems: {
				name: 'empty',
				email: 'invalid',
				postcode: 'invalid',
				note: 'too-long',
				key: 'invalid'
			}
		});
	});

	it('says that the cart is empty, or that the store does not deliver there', async () => {
		expect(await place(guest())).toMatchObject({ reason: 'empty' });
		const shopper = await filled();
		const count = (await ordersOf(a)).length;
		expect(await place(shopper, { postcode: '99999' })).toMatchObject({ reason: 'area' });
		await platform.query('delete from delivery_areas where tenant_id = $1', [a.tenantId]);
		expect(await place(shopper)).toMatchObject({ reason: 'area' });
		await platform.query(
			`insert into delivery_areas (tenant_id, branch_id, postcode_prefix) values ($1, $2, '12')`,
			[a.tenantId, a.branchId]
		);
		expect(await ordersOf(a)).toHaveLength(count);
	});
});

describe('one order per key', () => {
	it('gives the same order and link again, also after the cart is empty', async () => {
		const shopper = await filled();
		const input = await checkout(shopper);
		const first = placed(await orders.placeOrder(shopper, input));
		const again = placed(await orders.placeOrder(shopper, { ...input, name: '' }));
		expect([again.order, again.linkToken]).toEqual([first.order, first.linkToken]);

		const { order } = await stored(first.order.id);
		expect(Object.values(order)).not.toContain(input.key);
		expect(Object.values(order)).not.toContain(first.linkToken);
	});

	it('also when both arrive at the same moment', async () => {
		const shopper = await filled();
		const input = await checkout(shopper);
		const count = (await ordersOf(a)).length;
		const [first, second] = await Promise.all([
			orders.placeOrder(shopper, input),
			orders.placeOrder(shopper, input)
		]);
		expect(placed(first).order).toEqual(placed(second).order);
		expect(placed(first).linkToken).toBe(placed(second).linkToken);
		expect(await ordersOf(a)).toHaveLength(count + 1);
	});

	it('gives one order when two keys are sent for one cart', async () => {
		const shopper = await filled();
		const inputs = [await checkout(shopper), await checkout(shopper)];
		const results = await Promise.all(inputs.map((input) => orders.placeOrder(shopper, input)));
		expect(results.map((result) => result.reason ?? 'placed').sort()).toEqual(['empty', 'placed']);
	});

	it('is one per store', async () => {
		const key = newToken();
		const inA = placed(await place(await filled(), { key }));
		const inB = placed(await place(await filled([b.apples], guest(b)), { key }));
		expect(inB.order.id).not.toBe(inA.order.id);
	});
});

describe('order numbers', () => {
	it('have no gaps or repeats, also at the same moment and after refusals', async () => {
		const c = await shop('c');
		const shoppers = await Promise.all(
			Array.from({ length: 8 }, () => filled([c.apples], guest(c)))
		);
		expect(await place(shoppers[0], { postcode: '99999' })).toMatchObject({ reason: 'area' });
		const results = await Promise.all(shoppers.map((shopper) => place(shopper)));
		const numbers = results.map((result) => placed(result).order.number).sort();
		const prefix = numbers[0].slice(0, -6);
		expect(numbers).toEqual(
			Array.from({ length: 8 }, (_, i) => `${prefix}${String(i + 1).padStart(6, '0')}`)
		);
	});
});

describe('at the same moment as another change', () => {
	it('a cart change loses nothing', async () => {
		for (let i = 0; i < 5; i++) {
			const shopper = await filled([a.apples]);
			const input = await checkout(shopper);
			const [result] = await Promise.all([
				orders.placeOrder(shopper, input),
				carts.change(shopper, { kind: 'add', productId: a.soap })
			]);
			// Either the order came first and the soap is in the cart, or the order saw the soap.
			const names = (await show(shopper)).lines.map((line) => line.name);
			expect(names).toEqual(result.ok ? ['soap'] : ['apples', 'soap']);
		}
	});

	it('a merge loses nothing and gives no deadlock', async () => {
		for (let i = 0; i < 5; i++) {
			const { id } = await account();
			const own = await filled([a.apples], guest(a, { accountId: id }));
			const visitor = await filled([a.soap]);
			const input = await checkout(own);
			const [result] = await Promise.all([
				orders.placeOrder(own, input),
				carts.merge(a.tenantId, id, visitor.token!, start)
			]);
			const names = (await show(own)).lines.map((line) => line.name);
			expect(names).toEqual(result.ok ? ['soap'] : ['apples', 'soap']);
		}
	});

	it('merges a guest cart left behind, and shows it before ordering', async () => {
		const { id } = await account();
		const own = await filled([a.apples], guest(a, { accountId: id }));
		const visitor = await filled([a.soap]);
		const result = await place({ ...own, token: visitor.token });
		expect(result).toMatchObject({ reason: 'changed', forgetToken: true });
		expect((await show(own)).lines).toHaveLength(2);
	});
});

describe('a first-order code', () => {
	it('is refused after a guest order with the same email, unless that was cancelled', async () => {
		await platform.query(
			`insert into promo_codes (tenant_id, code, percent, first_order_only)
			values ($1, 'WELCOME20', 20, true)`,
			[a.tenantId]
		);
		const { id, email } = await account();
		const earlier = placed(await place(await filled(), { email })).order;
		const own = await filled([a.apples], guest(a, { accountId: id }));
		const tryCode = () => carts.change(own, { kind: 'code', code: 'WELCOME20' });
		expect((await tryCode()).outcome).toBe('code-not-first');

		await platform.query(`update orders set status = 'cancelled' where id = $1`, [earlier.id]);
		expect((await tryCode()).outcome).toBe('code-added');

		// Checked again when the order is placed.
		const input = await checkout(own);
		await platform.query(`update orders set status = 'placed' where id = $1`, [earlier.id]);
		expect(await orders.placeOrder(own, input)).toMatchObject({
			changes: [{ kind: 'discount', after: 0 }]
		});
	});

	it('is refused after an order of the account', async () => {
		const { id } = await account();
		const own = await filled([a.apples], guest(a, { accountId: id }));
		placed(await place(own, { email: 'another@example.com' }));
		await filled([a.apples], own);
		expect((await carts.change(own, { kind: 'code', code: 'WELCOME20' })).outcome).toBe(
			'code-not-first'
		);
	});
});

describe('deleting the account', () => {
	it('keeps the order and its events without the link to it', async () => {
		const { id } = await account();
		const own = await filled([a.apples], guest(a, { accountId: id }));
		const order = placed(await place(own)).order;
		expect((await stored(order.id)).events).toMatchObject([{ actor_account_id: id }]);

		await withTenant(a.tenantId, (tx) => tx.execute(sql`delete from accounts where id = ${id}`));
		const after = await stored(order.id);
		expect(after.order).toMatchObject({ account_id: null, number: order.number });
		expect(after.items).toHaveLength(1);
		expect(after.events).toMatchObject([{ type: 'placed', actor_account_id: null }]);
	});
});

describe('the limits', () => {
	it('stop the sixth order of a phone number in an hour, and count only orders', async () => {
		const number = phone();
		const order = async (over: Partial<Shopper> = {}, input: Partial<NewOrder> = {}) =>
			place(await filled([a.apples], guest(a, over)), { phone: number, ...input });

		expect(await order({}, { postcode: '99999' })).toMatchObject({ reason: 'area' });
		const shopper = await filled();
		const input = await checkout(shopper, { phone: number });
		for (let i = 0; i < 3; i++) placed(await orders.placeOrder(shopper, input));
		for (let i = 1; i < limits.orderByPhone.max; i++) placed(await order());

		const refused = await filled();
		expect(await place(refused, { phone: number })).toMatchObject({
			reason: 'too-many',
			retryAt: new Date(start.getTime() + limits.orderByPhone.windowMs)
		});
		expect((await show(refused)).lines).toHaveLength(1);
		// The same key still gives its order, and an hour later there is room again.
		placed(await orders.placeOrder(shopper, input));
		placed(await order({ now: new Date(start.getTime() + limits.orderByPhone.windowMs) }));
	});

	it('stop the twenty-first order from an address in an hour', async () => {
		const ip = randomUUID();
		const order = async () => place(await filled([a.apples], guest(a, { ip })));
		for (let i = 0; i < limits.orderByIp.max; i++) placed(await order());
		expect(await order()).toMatchObject({ reason: 'too-many' });
	});
});

type Mail = { recipient: string; locale: string; payload: Record<string, unknown> };

async function mails(email: string) {
	const { rows } = await platform.query<Mail>(
		`select recipient, locale, payload from notifications
		where tenant_id = $1 and template = 'order-placed' and recipient = $2`,
		[a.tenantId, email]
	);
	return rows;
}

const ownEmail = () => `${randomUUID()}@example.com`;

describe('the confirmation email', () => {
	it('is added once, with what the order holds and its private link', async () => {
		const shopper = await filled([a.apples]);
		const email = ownEmail();
		const input = await checkout(shopper, { email, locale: 'en' });
		const first = placed(await orders.placeOrder(shopper, input));
		placed(await orders.placeOrder(shopper, input));

		const [mail, ...rest] = await mails(email);
		expect(rest).toEqual([]);
		expect(mail.locale).toBe('en');
		expect(mail.payload).toMatchObject({
			link: `https://a.example.se/o/${first.linkToken}`,
			returnsLink: null,
			number: first.order.number,
			totalOre: first.order.totalOre,
			items: [{ name: 'apples', quantity: 1, totalOre: 2000 }]
		});
		// The note is for the driver and the order's page, never for the email.
		expect(JSON.stringify(mail.payload)).not.toContain('Twice.');
	});

	it('that cannot be added leaves no order, and nothing personal in the log', async () => {
		const shopper = await filled([a.apples]);
		const email = ownEmail();
		const input = await checkout(shopper, { email, street: 'Secretgatan 7' });
		const failing = createOrderFlows({
			...orderNeeds,
			// The database refuses the language, with the whole message as the query's values.
			addMessage: (tx, message) => addMessage(tx, { ...message, locale: 'de' as 'sv' })
		});

		const error = await failing.placeOrder(shopper, input).then(
			() => null,
			(failure: unknown) => failure
		);
		expect(error).toBeInstanceOf(Error);
		const line = describeError(error);
		for (const secret of [email, 'Secretgatan', input.key, input.phone]) {
			expect(line).not.toContain(secret);
		}

		expect((await show(shopper)).count).toBe(1);
		expect(await mails(email)).toEqual([]);
		const { rows } = await platform.query('select 1 from orders where email = $1', [email]);
		expect(rows).toEqual([]);
	});
});

describe('the cart at the checkout', () => {
	it('lists how it differs from what was seen, with the names of what is gone', async () => {
		const shopper = await filled([a.apples, a.soap]);
		const before = seen(await show(shopper));
		await carts.change(shopper, { kind: 'remove', productId: a.soap });

		const { cart, changes } = await carts.review(shopper.storeId, shopper, before, start);
		expect(cart.count).toBe(1);
		expect(changes).toContainEqual({ kind: 'gone', productId: a.soap, name: 'soap' });
		expect(await carts.review(shopper.storeId, shopper, seen(cart), start)).toMatchObject({
			changes: []
		});
	});
});

describe('saving the address', () => {
	const signedIn = async () => {
		const { id } = await account();
		return filled([a.apples], guest(a, { accountId: id }));
	};
	const saved = (shopper: Shopper, store: Shop = a) =>
		withTenant(store.tenantId, (tx) => listAddresses(tx, shopper.accountId!));
	const have = (shopper: Shopper, count: number) =>
		platform.query(
			`insert into addresses (tenant_id, account_id, label, street, postcode, city, is_default)
			select $1, $2, 'Old', 'Oldstreet ' || n, '12345', 'Stad', n = 1
			from generate_series(1, $3::int) as n`,
			[a.tenantId, shopper.accountId, count]
		);
	const save = { save: true, label: ' Home ' };

	it('adds it to the account as the default, only when asked', async () => {
		const unticked = await signedIn();
		placed(await place(unticked, { label: 'Home' }));
		expect(await saved(unticked)).toEqual([]);

		const shopper = await signedIn();
		placed(await place(shopper, save));
		expect(await saved(shopper)).toMatchObject([
			{
				label: 'Home',
				street: 'Testgatan 1',
				details: null,
				postcode: '12345',
				city: 'Stad',
				isDefault: true
			}
		]);
	});

	it('keeps the default, and adds no address twice', async () => {
		const shopper = await signedIn();
		await have(shopper, 1);
		placed(await place(shopper, save));
		await filled([a.apples], shopper);
		placed(await place(shopper, { ...save, label: 'Again', street: ' Testgatan 1 ' }));
		expect(await saved(shopper)).toMatchObject([
			{ label: 'Old', isDefault: true },
			{ label: 'Home', isDefault: false }
		]);
	});

	it('saves one address when the order is sent twice at the same moment', async () => {
		const shopper = await signedIn();
		const input = await checkout(shopper, save);
		const both = await Promise.all([
			orders.placeOrder({ ...shopper }, input),
			orders.placeOrder({ ...shopper }, input)
		]);
		expect(both.map((result) => result.ok)).toEqual([true, true]);
		expect(await saved(shopper)).toHaveLength(1);
	});

	it('saves nothing when the order is refused, and needs a name', async () => {
		const shopper = await signedIn();
		expect(await place(shopper, { ...save, postcode: '999 99' })).toMatchObject({
			reason: 'area'
		});
		expect(await place(shopper, { save: true, label: '' })).toMatchObject({
			reason: 'invalid',
			problems: { label: 'empty' }
		});
		expect(await saved(shopper)).toEqual([]);
	});

	it('places the order of a full account without adding the address', async () => {
		const shopper = await signedIn();
		await have(shopper, 20);
		placed(await place(shopper, save));
		expect(await saved(shopper)).toHaveLength(20);
	});

	it('ignores the box of a guest, also without a name', async () => {
		const shopper = await filled();
		placed(await place(shopper, { save: true, label: '' }));
	});

	it('cannot be read or changed from another store', async () => {
		const shopper = await signedIn();
		placed(await place(shopper, save));
		const [address] = await saved(shopper);

		expect(await saved(shopper, b)).toEqual([]);
		await withTenant(b.tenantId, async (tx) => {
			const input = { label: 'x', street: 'x', details: '', postcode: '12345', city: 'x' };
			expect(await changeAddress(tx, shopper.accountId!, address.id, input)).toBe(false);
			expect(await deleteAddress(tx, shopper.accountId!, address.id)).toBe(false);
		});
		expect(await saved(shopper)).toEqual([address]);
	});
});

describe('popularity', () => {
	it('counts the units of 30 days without cancelled orders, and sorts by it', async () => {
		const c = await shop('popular');
		const order = async (products: string[], now: Date) => {
			const shopper = await filled(products, guest(c, { now }));
			return placed(await place(shopper)).order;
		};
		const now = new Date(start.getTime() + 40 * day);
		await order([c.apples, c.apples, c.apples], start);
		await order([c.soap, c.soap], now);
		await order([c.apples], now);
		const cancelled = await order([c.apples, c.apples, c.apples], now);
		await platform.query(`update orders set status = 'cancelled' where id = $1`, [cancelled.id]);

		const sorted = await withTenant(c.tenantId, async (tx) => {
			const units = await unitsOrdered(tx, c.branchId, now);
			await savePopularity(tx, c.branchId, units);
			const at = {
				branchId: c.branchId,
				now: Temporal.Instant.fromEpochMilliseconds(now.getTime())
			};
			return productsInCategory(tx, 'shelf', at);
		});
		expect(Object.fromEntries(sorted.map((p) => [p.name, p.popularity]))).toEqual({
			apples: 1,
			soap: 2
		});
	});
});

describe('the logs', () => {
	it('hold nothing personal when saving an order fails', async () => {
		const c = await shop('logs');
		// The next number is taken already, so that saving the order fails.
		const [{ prefix }] = await rows<{ prefix: string }>(
			'select order_prefix as prefix from tenant_settings where tenant_id = $1',
			c.tenantId
		);
		await platform.query(`update orders set number = $2 where id = $1`, [
			c.orderId,
			`${prefix}000001`
		]);
		const shopper = await filled([c.apples], guest(c));
		const input = await checkout(shopper, {
			name: 'Secretname Person',
			email: 'secret@example.com',
			phone: '0701234999',
			street: 'Secretstreet 9',
			details: 'Code 4711',
			city: 'Secretcity',
			note: 'Secretnote'
		});
		const error = await orders.placeOrder(shopper, input).then(
			() => null,
			(failure: unknown) => failure
		);
		const logged = describeError(error);
		expect(logged).toContain('orders_tenant_id_number_unique');
		for (const value of ['ecret', '4701234999', '4711', '12345', input.key]) {
			expect(logged).not.toContain(value);
		}
		expect((await show(shopper)).lines).toHaveLength(1);
	});
});

describe('the confirmation text', () => {
	const texts = async (number: string) =>
		rows<{ locale: string; payload: Record<string, unknown> }>(
			`select locale, payload from notifications
			where tenant_id = $1 and channel = 'sms' and recipient = $2`,
			a.tenantId,
			`+46${number.slice(1)}`
		);
	const order = async (over: Partial<NewOrder>, flows = orders) => {
		const shopper = await filled([a.apples]);
		return placed(await flows.placeOrder(shopper, await checkout(shopper, over)));
	};

	it.each(['sv', 'en'] as const)('is added once, in %s, also when sent twice', async (locale) => {
		const number = phone();
		const shopper = await filled([a.apples]);
		const input = await checkout(shopper, { phone: number, locale });
		const [first] = await Promise.all([
			orders.placeOrder(shopper, input),
			orders.placeOrder(shopper, input)
		]);
		const { order, linkToken } = placed(first);
		expect(await texts(number)).toEqual([
			{
				locale,
				payload: {
					link: `https://a.example.se/o/${linkToken}`,
					number: order.number,
					totalOre: order.totalOre
				}
			}
		]);
	});

	it('is left out for a landline and when texts are off, with the email as usual', async () => {
		const email = ownEmail();
		await order({ email, phone: '08-123 45 67' });
		const number = phone();
		await order({ email, phone: number }, createOrderFlows({ ...orderNeeds, textsOn: false }));
		expect(await mails(email)).toHaveLength(2);
		expect(await texts(number)).toEqual([]);
		expect(await texts('081234567')).toEqual([]);
	});

	it('that cannot be added leaves no order', async () => {
		const email = ownEmail();
		const failing = createOrderFlows({
			...orderNeeds,
			addText: (tx, message) => addText(tx, { ...message, locale: 'de' as 'sv' })
		});
		await expect(order({ email }, failing)).rejects.toThrow();
		expect(await mails(email)).toEqual([]);
		expect(await rows('select 1 from orders where email = $1', email)).toEqual([]);
	});

	it('is at most 5 to one number in 24 hours, and the order is placed all the same', async () => {
		const number = phone();
		const email = ownEmail();
		// Spread out, because a number also has a limit of orders in an hour.
		for (let hour = 0; hour < 7; hour++) {
			const shopper = await filled([a.apples], guest(a, { now: later(hour * 2) }));
			placed(await orders.placeOrder(shopper, await checkout(shopper, { email, phone: number })));
		}
		expect(await texts(number)).toHaveLength(5);
		expect(await mails(email)).toHaveLength(7);
	});

	it('is at most 200 from one store in 24 hours, logged with the store only', async () => {
		const store = await shop('texts');
		const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
		await withTenant(store.tenantId, async (tx) => {
			for (let i = 0; i < limits.textByStore.max; i++) {
				await count(tx, store.tenantId, [{ limit: 'textByStore', who: [] }], start);
			}
		});
		const number = phone();
		const shopper = await filled([store.apples], guest(store));
		placed(await orders.placeOrder(shopper, await checkout(shopper, { phone: number })));
		expect(
			await rows(
				`select channel from notifications where tenant_id = $1 and channel = 'sms'`,
				store.tenantId
			)
		).toEqual([]);
		expect(warn.mock.calls).toEqual([[`Store ${store.tenantId}: the limit of texts is reached`]]);
		warn.mockRestore();
		// The number's own count went back with it.
		expect(
			await withTenant(store.tenantId, (tx) =>
				countIfUnder(
					tx,
					store.tenantId,
					Array.from({ length: 5 }, () => ({
						limit: 'textByPhone' as const,
						who: [`+46${number.slice(1)}`]
					})),
					start
				)
			)
		).toBeNull();
	});
});
