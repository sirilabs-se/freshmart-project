// Promo codes in a cart, with a set clock, as fm_app (CRT-3).
import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import type pg from 'pg';
import { appPool, failure, platformPool } from '../../../../../tests/db/connections.ts';
import { addCategory, addProduct } from '../../../../../tests/db/catalogue-data.ts';
import { addStore, type TestStore } from '../../../../../tests/db/stores.ts';
import { totals } from '#lib/domain/totals.ts';
import { createWithTenant, type WithTenant } from '#lib/server/db/tenant.ts';
import { headerAccount, lockAccount } from '#lib/server/modules/accounts/index.ts';
import { defaultBranch } from '#lib/server/modules/tenancy/index.ts';
import { limits } from '#lib/server/rate-limits.ts';
import { createCartFlows, type Shopper } from './flows.ts';
import { firstOrderOffer } from './promo.ts';

// The other modules' index reads this setting of the app. Their pool is never used here.
vi.mock('$app/env/private', () => ({ DATABASE_APP_URL: '' }));

const minute = 60_000;
const start = new Date('2026-03-01T12:00:00Z');
const at = (ms: number) => new Date(start.getTime() + ms);

let platform: pg.Pool;
let app: pg.Pool;
let withTenant: WithTenant;
let flows: ReturnType<typeof createCartFlows>;
let a: TestStore;
let b: TestStore;
let apples: string;
/** Accounts that have ordered before, by email. */
const ordered = new Set<string>();

beforeAll(async () => {
	platform = platformPool();
	app = appPool();
	withTenant = createWithTenant(app);
	flows = createCartFlows({
		withTenant,
		defaultBranch,
		lockAccount,
		accountEmail: async (tx, id) => (await headerAccount(tx, id))?.email ?? null,
		hasEarlierOrder: (_tx, _id, email) => Promise.resolve(ordered.has(email))
	});
	a = await addStore(platform, 'a');
	b = await addStore(platform, 'b');
	await platform.query(
		'update branches set delivery_fee_ore = 4900, free_delivery_from_ore = 50000 where id = $1',
		[a.branchId]
	);
	const category = await addCategory(platform, a, { slug: 'fruit', name: 'Fruit' });
	apples = (
		await addProduct(
			platform,
			a,
			{ slug: 'apples', categoryId: category },
			{ priceOre: 2000, offer: null }
		)
	).productId;
	await addCode('TENOFF', 10);
	await addCode('FIRSTTIME20', 20, { firstOrderOnly: true });
});
afterAll(async () => {
	await Promise.all([platform.end(), app.end()]);
});

type CodeOptions = {
	store?: TestStore;
	startsAt?: Date;
	endsAt?: Date;
	firstOrderOnly?: boolean;
	isActive?: boolean;
};

async function addCode(code: string, percent: number, options: CodeOptions = {}) {
	const { store = a, startsAt = null, endsAt = null } = options;
	await platform.query(
		`insert into promo_codes
		(tenant_id, code, percent, starts_at, ends_at, first_order_only, is_active)
		values ($1, $2, $3, $4, $5, $6, $7)`,
		[
			store.tenantId,
			code,
			percent,
			startsAt,
			endsAt,
			options.firstOrderOnly ?? false,
			options.isActive ?? true
		]
	);
}

const set = (code: string, change: string, store = a) =>
	platform.query(`update promo_codes set ${change} where tenant_id = $1 and code = $2`, [
		store.tenantId,
		code
	]);

async function account() {
	const email = `${randomUUID()}@example.com`;
	const { rows } = await platform.query<{ id: string }>(
		'insert into accounts (tenant_id, email) values ($1, $2) returning id',
		[a.tenantId, email]
	);
	return { id: rows[0].id, email };
}

/** A browser with an IP of its own, so that no test uses up another's limits. */
const guest = (over: Partial<Shopper> = {}): Shopper => ({
	storeId: a.tenantId,
	ip: randomUUID(),
	now: start,
	accountId: null,
	token: null,
	...over
});

/** Someone with this many apples in the cart. */
async function filled(quantity = 1, over: Partial<Shopper> = {}) {
	const shopper = guest(over);
	for (let i = 0; i < quantity; i++) {
		const { keepToken } = await flows.change(shopper, { kind: 'add', productId: apples });
		shopper.token = keepToken ?? shopper.token;
	}
	return shopper;
}

const add = (shopper: Shopper, code: string) => flows.change(shopper, { kind: 'code', code });
const show = (shopper: Shopper, now = shopper.now) => flows.view(shopper.storeId, shopper, now);

describe('adding a code', () => {
	it('takes the percentage off, however the code is typed', async () => {
		const shopper = await filled();
		const done = await add(shopper, '  tenoff ');
		expect(done.outcome).toBe('code-added');
		expect(done.keepToken).toBe(shopper.token);
		expect(done.cart).toMatchObject({
			subtotalOre: 2000,
			discountOre: 200,
			totalOre: 6700,
			promo: { code: 'TENOFF', percent: 10, firstOrderOnly: false, problem: null }
		});
		expect((await show(shopper)).discountOre).toBe(200);
	});

	it.each(['NOPE', 'TEN\u0000OFF', 'TENOFF'.repeat(20_000), 'ТENOFF', "'; drop table carts; --"])(
		'does not know %#',
		async (typed) => {
			const done = await add(await filled(), typed);
			expect(done.outcome).toBe('code-unknown');
			expect(done.cart.promo).toBeNull();
		}
	);

	it('says that nothing was typed', async () => {
		expect((await add(await filled(), '   ')).outcome).toBe('code-empty');
	});

	it('knows no code that is turned off or has not started, and works to its last moment', async () => {
		await addCode('OFF', 5, { isActive: false });
		await addCode('SPRING', 5, { startsAt: at(0), endsAt: at(minute) });
		const shopper = await filled();
		const tried = async (code: string, ms: number) =>
			(await add({ ...shopper, now: at(ms) }, code)).outcome;
		expect(await tried('OFF', 0)).toBe('code-unknown');
		expect(await tried('SPRING', -1)).toBe('code-unknown');
		expect(await tried('SPRING', 0)).toBe('code-added');
		expect(await tried('SPRING', minute - 1)).toBe('code-added');
		expect(await tried('SPRING', minute)).toBe('code-expired');
	});

	it('asks a guest to sign in for a first-order code, and refuses a later order', async () => {
		expect((await add(await filled(), 'FIRSTTIME20')).outcome).toBe('code-sign-in');

		const fresh = await account();
		const first = await filled(1, { accountId: fresh.id });
		expect((await add(first, 'FIRSTTIME20')).outcome).toBe('code-added');

		const old = await account();
		ordered.add(old.email);
		const again = await filled(1, { accountId: old.id });
		expect((await add(again, 'FIRSTTIME20')).outcome).toBe('code-not-first');
		expect((await add(again, 'TENOFF')).outcome).toBe('code-added');

		// Ordered since the code was added: it says so.
		ordered.add(fresh.email);
		expect(await show(first)).toMatchObject({
			discountOre: 0,
			promo: { problem: 'not-first' }
		});
	});

	it('adds nothing to a cart without products', async () => {
		expect((await add(guest(), 'TENOFF')).outcome).toBe('no-cart');
		const shopper = await filled();
		await flows.change(shopper, { kind: 'remove', productId: apples });
		expect((await add(shopper, 'TENOFF')).outcome).toBe('no-cart');
	});
});

describe('a code in the cart', () => {
	it.each([
		['is turned off', 'is_active = false', 'unknown'],
		['has expired', `ends_at = '2026-02-01T00:00:00Z'`, 'expired']
	])('gives no discount once it %s, and says why', async (_what, change, problem) => {
		const code = `GONE-${problem.toUpperCase()}`;
		await addCode(code, 50);
		const shopper = await filled();
		await add(shopper, code);
		await set(code, change);
		expect(await show(shopper)).toMatchObject({
			discountOre: 0,
			totalOre: 6900,
			blocked: false,
			promo: { code, problem }
		});
	});

	it('is replaced only by one that is accepted', async () => {
		await addCode('HALF', 50);
		const shopper = await filled();
		await add(shopper, 'TENOFF');
		expect((await add(shopper, 'NOPE')).cart.promo?.code).toBe('TENOFF');
		expect((await add(shopper, 'HALF')).cart.promo?.code).toBe('HALF');
	});

	it('is taken away by removing it, and by clearing the cart', async () => {
		const shopper = await filled();
		await add(shopper, 'TENOFF');
		const removed = await flows.change(shopper, { kind: 'uncode' });
		expect([removed.outcome, removed.cart.promo, removed.cart.count]).toEqual([
			'code-removed',
			null,
			1
		]);

		await add(shopper, 'TENOFF');
		await flows.change(shopper, { kind: 'clear' });
		const after = await flows.change(shopper, { kind: 'add', productId: apples });
		expect(after.cart.promo).toBeNull();
	});

	it('is kept when it is added at the same moment as a product', async () => {
		const shopper = await filled();
		await Promise.all([
			add(shopper, 'TENOFF'),
			flows.change(shopper, { kind: 'add', productId: apples })
		]);
		expect(await show(shopper)).toMatchObject({ count: 2, discountOre: 400 });
	});

	it.each([
		[25, 100],
		[25, 20],
		[24, 20]
	])('adds up as totals() does: %i apples, %i%% off', async (quantity, percent) => {
		const code = `SUM-${quantity}-${percent}`;
		await addCode(code, percent);
		const shopper = await filled();
		await platform.query(
			`update cart_items set quantity = $1 where cart_id in
			(select id from carts where tenant_id = $2 and promo_code_id is null)`,
			[quantity, a.tenantId]
		);
		const { cart } = await add(shopper, code);
		const expected = totals({
			lines: [{ quantity, unitPriceOre: 2000 }],
			promoPercent: percent,
			delivery: { feeOre: 4900, freeFromOre: 50000 }
		});
		expect(cart).toMatchObject(expected);
		// Judged before the discount: 25 apples are exactly the limit.
		expect(cart.deliveryOre).toBe(quantity === 25 ? 0 : 4900);
	});
});

describe('merging', () => {
	const codeAfter = async (mine: string | null, guests: string) => {
		const { id } = await account();
		const own = await filled(1, { accountId: id });
		if (mine) await add(own, mine);
		const visitor = await filled();
		await add(visitor, guests);
		await flows.merge(a.tenantId, id, visitor.token!, start);
		return (await show(own)).promo?.code;
	};

	it("keeps the account's code, or takes the guest's", async () => {
		await addCode('GUEST', 5);
		expect(await codeAfter('TENOFF', 'GUEST')).toBe('TENOFF');
		expect(await codeAfter(null, 'GUEST')).toBe('GUEST');
	});

	it('takes the code of a guest cart without products', async () => {
		const { id } = await account();
		const visitor = await filled();
		await add(visitor, 'TENOFF');
		await flows.change(visitor, { kind: 'remove', productId: apples });
		await flows.merge(a.tenantId, id, visitor.token!, start);
		const own = await filled(1, { accountId: id });
		expect((await show(own)).promo?.code).toBe('TENOFF');
	});
});

describe('the limit on refused codes', () => {
	const { max, windowMs } = limits.refusedCodeByIp;

	it('stops one address after 20 refusals, without counting accepted codes', async () => {
		const shopper = await filled();
		for (let i = 0; i < 3; i++) expect((await add(shopper, 'TENOFF')).outcome).toBe('code-added');
		for (let i = 0; i < max; i++) expect((await add(shopper, 'NOPE')).outcome).toBe('code-unknown');
		expect((await add(shopper, 'TENOFF')).outcome).toBe('code-too-many');
		expect((await add(shopper, 'NOPE')).outcome).toBe('code-too-many');
		// Another address, and later, may try.
		expect((await add({ ...shopper, ip: randomUUID() }, 'TENOFF')).outcome).toBe('code-added');
		expect((await add({ ...shopper, now: at(windowMs) }, 'TENOFF')).outcome).toBe('code-added');
	});

	it('lets no more through when the tries come at the same moment', async () => {
		const shopper = await filled();
		const outcomes = await Promise.all(
			Array.from({ length: max + 5 }, async () => (await add(shopper, 'NOPE')).outcome)
		);
		expect(outcomes.filter((outcome) => outcome === 'code-unknown')).toHaveLength(max);
	});
});

describe('two stores', () => {
	it('keep their codes apart, also when both have the same code', async () => {
		await addCode('SAME', 30, { store: b });
		await addCode('ONLY-B', 30, { store: b });
		await addCode('SAME', 5);
		const shopper = await filled();
		expect((await add(shopper, 'ONLY-B')).outcome).toBe('code-unknown');
		expect((await add(shopper, 'SAME')).cart.promo?.percent).toBe(5);
		await set('SAME', 'is_active = false', b);
		expect((await show(shopper)).promo).toMatchObject({ percent: 5, problem: null });
	});

	it('offer only their own first-order code', async () => {
		const offer = (store: TestStore) =>
			withTenant(store.tenantId, (tx) => firstOrderOffer(tx, start));
		expect(await offer(b)).toBeNull();
		expect(await offer(a)).toEqual({ code: 'FIRSTTIME20', percent: 20 });
	});
});

describe('the first-order offer', () => {
	it('is the highest percentage that works now, then the first code in the alphabet', async () => {
		const c = await addStore(platform, 'c');
		const first = { store: c, firstOrderOnly: true };
		const offer = () => withTenant(c.tenantId, (tx) => firstOrderOffer(tx, start));
		await addCode('ORDINARY', 90, { store: c });
		await addCode('OFF', 80, { ...first, isActive: false });
		await addCode('LATER', 70, { ...first, startsAt: at(1) });
		await addCode('ENDED', 60, { ...first, endsAt: at(0) });
		expect(await offer()).toBeNull();
		await addCode('LOW', 5, first);
		await addCode('Ö-CODE', 15, first);
		await addCode('Z-CODE', 15, { ...first, startsAt: at(0), endsAt: at(1) });
		expect(await offer()).toEqual({ code: 'Z-CODE', percent: 15 });
	});
});

describe('the database', () => {
	it.each([
		['ab', 5, null, 'promo_codes_code_check'],
		['lower', 5, null, 'promo_codes_code_check'],
		['WITH SPACE', 5, null, 'promo_codes_code_check'],
		['ZERO', 0, null, 'promo_codes_percent_check'],
		['MORE', 101, null, 'promo_codes_percent_check'],
		['BACKWARDS', 5, start, 'promo_codes_dates_check'],
		['TENOFF', 5, null, 'promo_codes_tenant_id_code_unique']
	])('refuses the code %s at %i%%', async (code, percent, endsAt, constraint) => {
		const refused = await failure(
			addCode(code, percent, { startsAt: endsAt ?? undefined, endsAt: endsAt ?? undefined })
		);
		expect(refused).toContain(constraint);
	});

	it('takes a deleted code out of carts, and leaves the rest', async () => {
		await addCode('SHORT', 5);
		const shopper = await filled();
		await add(shopper, 'SHORT');
		await platform.query('delete from promo_codes where tenant_id = $1 and code = $2', [
			a.tenantId,
			'SHORT'
		]);
		expect(await show(shopper)).toMatchObject({ count: 1, promo: null });
	});
});
