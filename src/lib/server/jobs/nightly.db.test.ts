// The nightly job, as fm_app, with a set clock. It goes through the stores of this file only,
// so that it never touches what other test files are using.
import { createHash, randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import type pg from 'pg';
import { appPool, platformPool } from '../../../../tests/db/connections.ts';
import { addOrder } from '../../../../tests/db/order-data.ts';
import { addStore, type TestStore } from '../../../../tests/db/stores.ts';
import { createJobTables, type JobTables } from '#lib/server/db/job-runs.ts';
import { createWithTenant, type WithTenant } from '#lib/server/db/tenant.ts';
import { findSession } from '#lib/server/modules/accounts/index.ts';
import { createLocalStorage } from '#lib/server/storage/local.ts';
import { createNightly, type NightlyNeeds } from './nightly.ts';

// The modules' index reads this setting of the app. Their pool is never used here.
vi.mock('$app/env/private', () => ({ DATABASE_APP_URL: '', SMS_PROVIDER: 'none' }));

let platform: pg.Pool;
let app: pg.Pool;
let withTenant: WithTenant;
let tables: JobTables;

beforeAll(() => {
	platform = platformPool();
	app = appPool();
	withTenant = createWithTenant(app);
	tables = createJobTables(app);
});
afterAll(async () => {
	await Promise.all([platform.end(), app.end()]);
});

const day = 24 * 60 * 60_000;
const rows = async <T extends pg.QueryResultRow = Record<string, unknown>>(
	text: string,
	values: unknown[] = []
) => (await platform.query<T>(text, values)).rows;

const logged: string[] = [];
function nightly(stores: TestStore[], needs: Partial<NightlyNeeds> = {}) {
	return createNightly({
		withTenant,
		stores: () => Promise.resolve(stores.map((store) => ({ id: store.tenantId }))),
		// A later clock must not delete the counts of other test files.
		tables: { ...tables, deleteRateLimits: async () => {} },
		platformCleanUp: async () => {},
		storage: createLocalStorage('node_modules/.storage-test-job'),
		platformDomain: 'shops.example',
		dev: false,
		log: (line) => logged.push(line),
		...needs
	});
}
const runAt = (store: TestStore, moment: Date | string) => nightly([store]).run(new Date(moment));

it("cleans platform admin's data too, and goes on to the stores if that fails", async () => {
	const seen: Date[] = [];
	const at = new Date('2026-05-01T01:00:00Z');
	await nightly([], {
		platformCleanUp: (now) => {
			seen.push(now);
			return Promise.resolve();
		}
	}).run(at);
	expect(seen).toEqual([at]);

	logged.length = 0;
	const failing = () => Promise.reject(new Error('away'));
	expect(await nightly([], { platformCleanUp: failing }).run(at)).toBe(true);
	expect(logged[0]).toMatch(/^Nightly job, platform: /);
});

type Person = {
	role?: 'customer' | 'staff' | 'owner';
	confirmed?: string | null;
	active?: string | null;
	warned?: string | null;
	created?: string;
};
async function account(store: TestStore, person: Person = {}) {
	const email = `${randomUUID()}@example.com`;
	const [{ id }] = await rows<{ id: string }>(
		`insert into accounts (tenant_id, email, role, email_verified_at, last_active_at,
			deletion_warned_at, created_at) values ($1, $2, $3, $4, $5, $6, $7) returning id`,
		[
			store.tenantId,
			email,
			person.role ?? 'customer',
			person.confirmed === undefined ? '2025-01-01' : person.confirmed,
			person.active ?? null,
			person.warned ?? null,
			person.created ?? '2025-01-01'
		]
	);
	return { id, email };
}
const found = async (id: string) =>
	(await rows('select deletion_warned_at from accounts where id = $1', [id]))[0];
const warnings = (email: string) =>
	rows(
		`select locale, payload->>'link' as link from notifications
		where template = 'unused-account' and recipient = $1`,
		[email]
	);
const later = (moment: string, ms: number) => new Date(new Date(moment).getTime() + ms);

describe('an unused customer account', () => {
	it('is warned after 23 months, and deleted after 24 with a warning 30 days old', async () => {
		const store = await addStore(platform, 'unused');
		const used = '2027-04-15T10:00:00Z';
		const me = await account(store, { active: used });

		// The same time of day in Stockholm, an hour later in UTC, as the clocks differ.
		await runAt(store, '2029-03-15T11:00:00Z');
		expect(await warnings(me.email)).toEqual([]);
		await runAt(store, '2029-03-15T11:00:00.001Z');
		expect(await warnings(me.email)).toEqual([
			{ locale: 'sv', link: `https://${store.slug}.shops.example/login` }
		]);
		// Once.
		await runAt(store, '2029-04-01T12:00:00Z');
		expect(await warnings(me.email)).toHaveLength(1);

		// 24 months, and the warning 30 days old and more.
		await runAt(store, '2029-04-15T10:00:00Z');
		expect(await found(me.id)).toBeDefined();
		await runAt(store, '2029-04-15T10:00:00.001Z');
		expect(await found(me.id)).toBeUndefined();
	});

	it('without a visit counts from the day it was confirmed', async () => {
		const store = await addStore(platform, 'unvisited');
		const me = await account(store, { confirmed: '2027-01-10T12:00:00Z' });
		await runAt(store, '2028-12-10T12:00:00Z');
		expect(await warnings(me.email)).toEqual([]);
		await runAt(store, '2028-12-10T12:00:00.001Z');
		expect(await warnings(me.email)).toHaveLength(1);
	});

	it('that was never warned is warned first and deleted 30 days later', async () => {
		const store = await addStore(platform, 'long-unused');
		await platform.query(
			`insert into tenant_domains (tenant_id, hostname, is_primary, verified_at)
			values ($1, $2, true, now())`,
			[store.tenantId, `${store.slug}.own.example`]
		);
		await platform.query(`update tenant_settings set default_locale = 'en' where tenant_id = $1`, [
			store.tenantId
		]);
		const me = await account(store, { active: '2026-01-01' });
		const first = '2029-01-01T03:00:00Z';
		await runAt(store, first);
		expect(await warnings(me.email)).toEqual([
			{ locale: 'en', link: `https://${store.slug}.own.example/login` }
		]);
		await runAt(store, later(first, 30 * day));
		expect(await found(me.id)).toBeDefined();
		await runAt(store, later(first, 30 * day + 1));
		expect(await found(me.id)).toBeUndefined();
	});

	it('is kept after a visit, and warned again only after a new unused period', async () => {
		const store = await addStore(platform, 'came-back');
		const me = await account(store, { active: '2026-01-01' });
		await runAt(store, '2028-01-01T12:00:00Z');
		// Signed in: the first page after it notes the visit.
		const token = randomUUID();
		await platform.query(
			`insert into sessions (tenant_id, account_id, token_hash, expires_at)
			values ($1, $2, $3, '2028-01-06')`,
			[store.tenantId, me.id, createHash('sha256').update(token).digest('hex')]
		);
		await withTenant(store.tenantId, (tx) => findSession(tx, token, new Date('2028-01-05')));
		await runAt(store, '2028-03-01');
		expect(await found(me.id)).toBeDefined();
		expect(await warnings(me.email)).toHaveLength(1);
		await runAt(store, '2029-12-06');
		expect(await warnings(me.email)).toHaveLength(2);
		expect(await found(me.id)).toBeDefined();
	});

	it('that is visited at the same moment as its deletion is kept', async () => {
		const store = await addStore(platform, 'same-moment');
		const me = await account(store, { active: '2026-01-01', warned: '2027-12-01' });
		const visit = await platform.connect();
		try {
			await visit.query('begin');
			await visit.query(`update accounts set last_active_at = '2028-02-01' where id = $1`, [me.id]);
			const running = runAt(store, '2028-02-01');
			await new Promise((resolve) => setTimeout(resolve, 200));
			await visit.query('commit');
			await running;
		} finally {
			visit.release();
		}
		expect(await found(me.id)).toBeDefined();
		expect(logged.at(-1)).toBe('Nightly job: 1 stores done, 0 failed');
	});

	it('of a closed store is left, and warned anew when the store opens', async () => {
		const store = await addStore(platform, 'closed');
		const me = await account(store, { active: '2026-01-01', warned: '2027-12-01' });
		const fresh = await account(store, { confirmed: null, created: '2029-01-01' });
		const old = await account(store, { confirmed: null });
		await platform.query(`update tenants set status = 'suspended' where id = $1`, [store.tenantId]);
		await runAt(store, '2029-01-02');
		expect(await found(me.id)).toEqual({ deletion_warned_at: null });
		expect(await warnings(me.email)).toEqual([]);
		// The other periods still run.
		expect(await found(old.id)).toBeUndefined();
		expect(await found(fresh.id)).toBeDefined();

		await platform.query(`update tenants set status = 'active' where id = $1`, [store.tenantId]);
		await runAt(store, '2029-01-03');
		expect(await warnings(me.email)).toHaveLength(1);
		expect(await found(me.id)).toBeDefined();
	});

	it('is never a staff member or an owner, until they are removed', async () => {
		const store = await addStore(platform, 'roles');
		const people = [];
		for (const role of ['staff', 'owner'] as const) {
			people.push(await account(store, { role, active: '2025-01-01', warned: '2027-01-01' }));
			people.push(await account(store, { role, confirmed: null }));
		}
		// An invite that was never accepted: the account is a customer until then.
		const invite = await account(store, { confirmed: null, created: '2029-01-01T00:00:00Z' });
		await runAt(store, '2029-01-31T00:00:00Z');
		expect(await found(invite.id)).toBeDefined();
		await runAt(store, '2029-01-31T00:00:00.001Z');
		expect(await found(invite.id)).toBeUndefined();
		for (const person of people) {
			expect(await found(person.id)).toBeDefined();
			expect(await warnings(person.email)).toEqual([]);
		}
		await platform.query(
			`update accounts set role = 'customer', deletion_warned_at = null where id = $1`,
			[people[0].id]
		);
		await runAt(store, '2029-02-01');
		expect(await warnings(people[0].email)).toHaveLength(1);
	});
});

async function order(store: TestStore, ended: string, how: 'delivered' | 'cancelled' | 'placed') {
	const added = await addOrder(platform, store, {
		status: how,
		items: [{ productId: store.productId, name: 'Thing' }]
	});
	await platform.query(
		`update orders set placed_at = $2, details = 'Door 12', note = 'Ring twice' where id = $1`,
		[added.id, how === 'placed' ? ended : '2000-01-01']
	);
	if (how !== 'placed')
		await platform.query(
			`insert into order_events (tenant_id, order_id, type, created_at) values ($1, $2, $3, $4)`,
			[store.tenantId, added.id, how, ended]
		);
	return added.id;
}
const contact = async (id: string) =>
	(
		await rows('select phone, email, details, note, name, street from orders where id = $1', [id])
	)[0];

describe('orders', () => {
	it.each(['delivered', 'cancelled', 'placed'] as const)(
		'lose their contact details 12 months after they were %s',
		async (how) => {
			const store = await addStore(platform, 'contact');
			const id = await order(store, '2027-03-31T10:00:00Z', how);
			await runAt(store, '2028-03-31T10:00:00Z');
			expect(await contact(id)).toMatchObject({ details: 'Door 12', note: 'Ring twice' });
			await runAt(store, '2028-03-31T10:00:00.001Z');
			expect(await contact(id)).toEqual({
				phone: null,
				email: null,
				details: null,
				note: null,
				name: 'Test Testsson',
				street: 'Testgatan 1'
			});
		}
	);

	it('are deleted with their lines after the eighth year after the one they ended in', async () => {
		const store = await addStore(platform, 'books');
		const ended = await order(store, '2026-12-31T22:00:00Z', 'delivered');
		const next = await order(store, '2026-12-31T23:00:00Z', 'cancelled');
		const count = (table: string, column: string, id: string) =>
			rows(`select 1 from ${table} where ${column} = $1`, [id]).then((list) => list.length);

		await runAt(store, '2034-12-31T22:59:59Z');
		expect(await count('orders', 'id', ended)).toBe(1);
		await runAt(store, '2034-12-31T23:00:00Z');
		for (const table of ['order_items', 'order_events'])
			expect(await count(table, 'order_id', ended)).toBe(0);
		expect(await count('orders', 'id', ended)).toBe(0);
		expect(await count('orders', 'id', next)).toBe(1);
	});
});

describe('popularity', () => {
	it('is the units ordered, and 0 for what nobody has ordered', async () => {
		const store = await addStore(platform, 'popular');
		const popularity = async () =>
			(await rows('select popularity from branch_products where tenant_id = $1', [store.tenantId]))
				.map((row) => row.popularity)
				.sort();
		await platform.query('update branch_products set popularity = 9 where tenant_id = $1', [
			store.tenantId
		]);
		await runAt(store, new Date());
		expect(await popularity()).toEqual([0]);
		await addOrder(platform, store, {
			items: [{ productId: store.productId, name: 'Thing', quantity: 3 }]
		});
		await runAt(store, new Date());
		expect(await popularity()).toEqual([3]);
	});

	it('is updated also when the picture storage fails', async () => {
		const store = await addStore(platform, 'broken-storage');
		await platform.query('update branch_products set popularity = 9 where tenant_id = $1', [
			store.tenantId
		]);
		const broken = {
			...createLocalStorage('node_modules/.storage-test-job'),
			list: () => Promise.reject(new Error('storage is down'))
		};
		await nightly([store], { storage: broken }).run(new Date());
		const found = await rows('select popularity from branch_products where tenant_id = $1', [
			store.tenantId
		]);
		expect(found.map((row) => row.popularity)).toEqual([0]);
	});
});

describe('the run', () => {
	const contents = async (store: TestStore) => {
		const all: Record<string, unknown> = {};
		for (const table of ['accounts', 'sessions', 'carts', 'orders', 'notifications'])
			all[table] = await rows(`select * from ${table} where tenant_id = $1 order by id`, [
				store.tenantId
			]);
		return all;
	};
	const unused = async (store: TestStore) => account(store, { active: '2026-01-01' });

	it('changes nothing more the second time', async () => {
		const store = await addStore(platform, 'twice');
		await unused(store);
		await runAt(store, '2029-01-01');
		const after = await contents(store);
		await runAt(store, '2029-01-01');
		expect(await contents(store)).toEqual(after);
	});

	it("leaves another store's rows alone", async () => {
		const [mine, other] = [await addStore(platform, 'mine'), await addStore(platform, 'other')];
		await unused(other);
		const before = await contents(other);
		await runAt(mine, '2040-01-01');
		expect(await contents(other)).toEqual(before);
	});

	it('goes on after a store that fails, and leaves that one unchanged', async () => {
		const [bad, good] = [await addStore(platform, 'bad'), await addStore(platform, 'good')];
		const [first, second] = [await unused(bad), await unused(good)];
		const before = await contents(bad);
		logged.length = 0;
		const failing: WithTenant = (id, work) =>
			withTenant(id, async (tx) => {
				const result = await work(tx);
				if (id === bad.tenantId)
					throw Object.assign(new Error(`about ${first.email}`), { code: '40001' });
				return result;
			});
		expect(await nightly([bad, good], { withTenant: failing }).run(new Date('2029-01-01'))).toBe(
			true
		);
		expect(await contents(bad)).toEqual(before);
		expect(await warnings(second.email)).toHaveLength(1);
		expect(logged).toEqual([
			`Nightly job, store ${bad.tenantId}: 40001`,
			'Nightly job: 1 stores done, 1 failed'
		]);
	});

	it('takes no new store once stopped', async () => {
		const [one, two] = [await addStore(platform, 'stop-1'), await addStore(platform, 'stop-2')];
		const me = await unused(two);
		const job = nightly([one, two], {
			withTenant: (id, work) => {
				job.stop();
				return withTenant(id, work);
			}
		});
		expect(await job.run(new Date('2029-01-01'))).toBe(false);
		expect(await warnings(me.email)).toEqual([]);
	});

	it('happens once a night, also with two processes, and again if it was cut off', async () => {
		let runs = 0;
		let clock = new Date('2027-01-15T12:00:00Z');
		const process = (needs: Partial<NightlyNeeds> = {}) =>
			nightly([], {
				stores: () => {
					runs++;
					return Promise.resolve([]);
				},
				now: () => clock,
				...needs
			});
		const both = () => Promise.all([process().runIfDue(), process().runIfDue()]);

		// After a missed night, soon after the start.
		await both();
		expect(runs).toBe(1);
		clock = new Date('2027-01-16T01:59:00Z');
		await both();
		expect(runs).toBe(1);
		clock = new Date('2027-01-16T02:00:00Z');
		await both();
		expect(runs).toBe(2);

		// The next night the process is stopped in the middle of the run.
		clock = new Date('2027-01-17T02:00:00Z');
		await expect(
			process({
				stores: () => Promise.reject(new Error('cut off'))
			}).runIfDue()
		).rejects.toThrow('cut off');
		clock = new Date('2027-01-17T03:00:00Z');
		await both();
		expect(runs).toBe(2);
		clock = new Date('2027-01-17T03:00:00.001Z');
		await both();
		expect(runs).toBe(3);
	});

	it('deletes the counts of the rate limits two days after their window started', async () => {
		const key = randomUUID();
		await platform.query(
			`insert into rate_limits (key_hash, window_start, count) values ($1, '2000-01-01', 1)`,
			[key]
		);
		const kept = () => rows('select 1 from rate_limits where key_hash = $1', [key]);
		const job = nightly([], { tables });
		await job.run(new Date('2000-01-03T00:00:00Z'));
		expect(await kept()).toHaveLength(1);
		await job.run(new Date('2000-01-03T00:00:00.001Z'));
		expect(await kept()).toHaveLength(0);
	});

	it('writes no email address or name to the log', () => {
		expect(logged.join()).not.toMatch(/@|Testsson/);
	});
});
