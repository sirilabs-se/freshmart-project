// Platform admin: admins, sign-in, sessions and the list of stores, as fm_platform.
import { randomUUID } from 'node:crypto';
import { drizzle } from 'drizzle-orm/node-postgres';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type pg from 'pg';
import { platformSessionLifeMs } from '#lib/domain/retention.ts';
import { createWithTenant, type TenantTx } from '#lib/server/db/tenant.ts';
import { createWithPlatform, type PlatformTx } from '#lib/server/db/with-platform.ts';
import { limits, take } from '#lib/server/rate-limits.ts';
import { appPool, platformPool } from '../../../../../tests/db/connections.ts';
import { addOrder } from '../../../../../tests/db/order-data.ts';
import { addStore, type TestStore } from '../../../../../tests/db/stores.ts';
import { adminExists, saveAdmin } from './admins.ts';
import { createSessions } from './sessions.ts';
import { createStoreList, createStoreLookup } from './stores.ts';

const password = 'Abcdef1!';

let platform: pg.Pool;
let app: pg.Pool;
let a: TestStore;
let b: TestStore;
let withPlatform: ReturnType<typeof createWithPlatform>;
let sessions: ReturnType<typeof createSessions>;

beforeAll(async () => {
	platform = platformPool();
	app = appPool();
	withPlatform = createWithPlatform(drizzle(platform));
	sessions = createSessions(withPlatform);
	[a, b] = [await addStore(platform, 'a'), await addStore(platform, 'b')];
});
afterAll(async () => {
	await Promise.all([platform.end(), app.end()]);
});

const address = () => `${randomUUID()}@example.com`;
const save = (email: string, first = password, second = first) =>
	withPlatform((tx) => saveAdmin(tx, { email, password: first, confirmPassword: second }));
const admin = async () => {
	const email = address();
	await save(email);
	return email;
};
const signIn = (email: string, ip: string = randomUUID(), given = password, now = new Date()) =>
	sessions.signIn({ email, password: given, ip, now });
const token = async (email: string, now = new Date()) => {
	const result = await signIn(email, randomUUID(), password, now);
	if (result.status !== 'ok') throw new Error(result.status);
	return result.token;
};

describe('saveAdmin', () => {
	it('makes an admin with the email in lower case', async () => {
		const email = address();
		expect(await save(` ${email.toUpperCase()} `)).toEqual({ status: 'created' });
		expect(await withPlatform((tx) => adminExists(tx, email))).toBe(true);
		expect((await signIn(email)).status).toBe('ok');
	});

	it('changes nothing for a weak or mistyped password, or a wrong email address', async () => {
		const email = await admin();
		expect(await save(email, 'short')).toEqual({ status: 'bad-password', problem: 'weak' });
		expect(await save(email, password, 'Abcdef1?')).toEqual({
			status: 'bad-password',
			problem: 'mismatch'
		});
		expect((await signIn(email)).status).toBe('ok');
		expect(await save('not-an-address')).toEqual({ status: 'bad-email' });
		const { rows } = await platform.query(
			"select 1 from platform_admins where email = 'not-an-address'"
		);
		expect(rows).toEqual([]);
	});

	it('gives an admin a new password and ends their sessions, and no one else’s', async () => {
		const [email, other] = [await admin(), await admin()];
		const [old, kept] = [await token(email), await token(other)];
		expect(await save(email, 'Newpass1!')).toEqual({ status: 'password-changed' });
		expect(await sessions.findSession(old, new Date())).toBeNull();
		expect(await sessions.findSession(kept, new Date())).not.toBeNull();
		expect((await signIn(email)).status).toBe('wrong');
		expect((await signIn(email, randomUUID(), 'Newpass1!')).status).toBe('ok');
	});
});

describe('sessions', () => {
	it('lasts 12 hours and is not extended, and ends at sign-out', async () => {
		const email = await admin();
		const start = new Date();
		const later = (ms: number) => new Date(start.getTime() + ms);
		const one = await token(email, start);
		expect(await sessions.findSession(one, later(platformSessionLifeMs - 1000))).not.toBeNull();
		expect(await sessions.findSession(one, later(platformSessionLifeMs))).toBeNull();

		const two = await token(email, start);
		await sessions.signOut(two);
		expect(await sessions.findSession(two, start)).toBeNull();
	});

	it('gives the same answer for a wrong password and an unknown email', async () => {
		const email = await admin();
		expect(await signIn(email, randomUUID(), 'Wrong111!')).toEqual({ status: 'wrong' });
		expect(await signIn(address())).toEqual({ status: 'wrong' });
	});

	it('refuses too many tries sent at the same moment, the right password last', async () => {
		const email = await admin();
		const ip = randomUUID();
		const { max } = limits.passwordByAccount;
		const wrong = Array.from({ length: max + 5 }, () => signIn(email, ip, 'Wrong111!'));
		const results = await Promise.all(wrong);
		expect(results.filter((r) => r.status === 'wrong')).toHaveLength(max);
		expect((await signIn(email, ip)).status).toBe('too-many');
		// Another IP is counted apart.
		expect((await signIn(email)).status).toBe('ok');
	});

	it('limits one IP over many emails', async () => {
		const ip = randomUUID();
		const { max } = limits.passwordByIp;
		const results = await Promise.all(
			Array.from({ length: max + 1 }, () => signIn(address(), ip, 'Wrong111!'))
		);
		expect(results.filter((r) => r.status === 'too-many')).toHaveLength(1);
	});

	it("does not share its count with a store's", async () => {
		const email = await admin();
		const ip = randomUUID();
		const withTenant = createWithTenant(app);
		const storeTry = () =>
			take(withTenant, a.tenantId, [{ limit: 'passwordByAccount', who: [email, ip] }], new Date());
		for (let i = 0; i < limits.passwordByAccount.max; i++) await storeTry();
		expect(await storeTry()).not.toBeNull();
		expect((await signIn(email, ip)).status).toBe('ok');

		for (let i = 0; i < limits.passwordByAccount.max + 1; i++) await signIn(email, ip, 'Wrong111!');
		const withB = [{ limit: 'passwordByAccount' as const, who: [email, ip] }];
		expect(await take(withTenant, b.tenantId, withB, new Date())).toBeNull();
	});

	it('is deleted a day after it ended', async () => {
		const email = await admin();
		const start = new Date('2000-01-01T00:00:00Z');
		await token(email, start);
		const count = async () => {
			const { rows } = await platform.query(
				`select 1 from platform_sessions s join platform_admins a on a.id = s.admin_id
				where a.email = $1`,
				[email]
			);
			return rows.length;
		};
		const day = 24 * 60 * 60_000;
		const ended = start.getTime() + platformSessionLifeMs;
		await sessions.cleanUp(new Date(ended + day));
		expect(await count()).toBe(1);
		await sessions.cleanUp(new Date(ended + day + 1));
		expect(await count()).toBe(0);
	});
});

describe('the database', () => {
	it.each(['platform_admins', 'platform_sessions'])(
		'gives fm_app no way to read or write %s',
		async (table) => {
			for (const statement of [
				`select * from ${table}`,
				`insert into ${table} default values`,
				`update ${table} set id = id`,
				`delete from ${table}`
			])
				await expect(app.query(statement), statement).rejects.toThrow('permission denied');
		}
	);

	it('keeps the two kinds of transaction apart, for the type check', () => {
		const forStore = (tx: TenantTx) => tx;
		const forPlatform = (tx: PlatformTx) => tx;
		const crossed = (store: TenantTx, admins: PlatformTx) => {
			// @ts-expect-error: a platform transaction is not a store's.
			forStore(admins);
			// @ts-expect-error: a store's transaction is not the platform's.
			forPlatform(store);
		};
		expect(crossed).toBeTypeOf('function');
	});
});

describe('the list of stores', () => {
	const list = (search = '', now = new Date()) =>
		createStoreList(withPlatform)(
			{ adminId: randomUUID() },
			{
				search,
				locale: 'en',
				addressOf: (primary, slug) => primary ?? `${slug}.shops.example`,
				now
			}
		);
	const rowOf = async (store: TestStore, now?: Date) =>
		(await list(store.slug, now)).find((row) => row.address === `${store.slug}.shops.example`);

	it('counts the orders of the last 30 days without cancelled ones, store by store', async () => {
		const [one, two] = [await addStore(platform, 'count'), await addStore(platform, 'count')];
		await addOrder(platform, one);
		await addOrder(platform, one, { status: 'delivered', age: 29 });
		await addOrder(platform, one, { status: 'cancelled' });
		await addOrder(platform, one, { age: 31 });
		await addOrder(platform, two);
		expect((await rowOf(one))?.orders).toBe(2);
		expect((await rowOf(two))?.orders).toBe(1);

		// Exactly 30 days old still counts.
		const { rows } = await platform.query<{ placed_at: Date }>(
			'select placed_at from orders where tenant_id = $1 order by placed_at desc limit 1',
			[two.tenantId]
		);
		await platform.query(
			"update orders set placed_at = date_trunc('milliseconds', placed_at) where tenant_id = $1",
			[two.tenantId]
		);
		const edge = Math.floor(rows[0].placed_at.getTime()) + 30 * 24 * 60 * 60_000;
		expect((await rowOf(two, new Date(edge)))?.orders).toBe(1);
		expect((await rowOf(two, new Date(edge + 1)))?.orders).toBe(0);
	});

	it('gives only name, address, status and count, sorted by name and searched', async () => {
		const [first, second] = [await addStore(platform, 'list'), await addStore(platform, 'list')];
		const mark = randomUUID().slice(0, 8);
		await platform.query('update tenants set name = $2 where id = $1', [
			first.tenantId,
			`Öst ${mark}`
		]);
		await platform.query("update tenants set name = $2, status = 'suspended' where id = $1", [
			second.tenantId,
			`Alm ${mark}`
		]);
		await platform.query(
			`update tenant_domains set verified_at = now(), is_primary = true where tenant_id = $1`,
			[second.tenantId]
		);
		expect(await list(mark.toUpperCase())).toEqual([
			{
				id: second.tenantId,
				name: `Alm ${mark}`,
				address: `${second.slug}.example.se`,
				status: 'suspended',
				orders: 0
			},
			{
				id: first.tenantId,
				name: `Öst ${mark}`,
				address: `${first.slug}.shops.example`,
				status: 'active',
				orders: 0
			}
		]);
		expect((await list(`${second.slug}.example`)).map((row) => row.name)).toEqual([`Alm ${mark}`]);
		expect(await list(`no-store-${mark}`)).toEqual([]);
	});

	it('gives one store by its id, and nothing for another id', async () => {
		const store = createStoreLookup(withPlatform);
		const who = { adminId: randomUUID() };
		const addressOf = (primary: string | null, slug: string) => primary ?? slug;
		expect(await store(who, a.tenantId, addressOf)).toEqual({
			id: a.tenantId,
			name: `Store ${a.slug}`,
			address: a.slug,
			status: 'active',
			locale: 'sv'
		});
		expect(await store(who, randomUUID(), addressOf)).toBeNull();
		await expect(store(undefined as never, a.tenantId, addressOf)).rejects.toThrow(
			'platform admin'
		);
	});

	it('refuses a caller that is not an admin', async () => {
		await expect(
			createStoreList(withPlatform)(undefined as never, {
				search: '',
				locale: 'en',
				addressOf: () => '',
				now: new Date()
			})
		).rejects.toThrow('Only a platform admin');
	});
});
