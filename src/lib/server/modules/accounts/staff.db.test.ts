import { randomUUID } from 'node:crypto';
// Invites, roles and removal as fm_app (ADM-6): a link works once, there is always an owner, and
// each store has its own.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type pg from 'pg';
import { createWithTenant, type WithTenant } from '#lib/server/db/tenant.ts';
import { appPool, platformPool } from '../../../../../tests/db/connections.ts';
import { addStore, type TestStore } from '../../../../../tests/db/stores.ts';
import { cleanUp } from './clean-up.ts';
import { createFlows, type Visit } from './flows.ts';
import { findSession } from './sessions.ts';
import { changeRole, createStaffFlows, removeStaff, staffList, withdrawInvite } from './staff.ts';

let platform: pg.Pool;
let app: pg.Pool;
let withTenant: WithTenant;
let flows: ReturnType<typeof createFlows>;
let staff: ReturnType<typeof createStaffFlows>;
let a: TestStore;
let b: TestStore;
/** The owner who sends the invites. */
let inviter: string;

beforeAll(async () => {
	platform = platformPool();
	app = appPool(4);
	withTenant = createWithTenant(app);
	flows = createFlows(withTenant);
	staff = createStaffFlows(withTenant);
	[a, b] = [await addStore(platform, 'a'), await addStore(platform, 'b')];
	inviter = randomUUID();
	await platform.query(
		`insert into accounts (id, tenant_id, email, role) values ($1, $2, 'first@example.com', 'owner')`,
		[inviter, a.tenantId]
	);
});
afterAll(async () => {
	await app.end();
	await platform.end();
});

const now = new Date('2026-05-01T10:00:00Z');
let ips = 0;
const visit = (store = a, at = now): Visit => ({
	storeId: store.tenantId,
	origin: 'https://shop.example',
	locale: 'sv',
	ip: `10.0.0.${ips++}`,
	now: at
});
const password = 'Abcdef1!';

/** The token of the newest invite email to the address. */
async function tokenFor(email: string) {
	const { rows } = await platform.query<{ link: string }>(
		`select payload->>'link' as link from notifications
		where tenant_id = $1 and recipient = $2 and template = 'staff-invite' order by id desc limit 1`,
		[a.tenantId, email]
	);
	return new URL(rows[0].link).searchParams.get('token')!;
}
const account = async (email: string) =>
	(
		await platform.query<{ id: string; role: string; password_hash: string | null }>(
			'select id, role, password_hash from accounts where tenant_id = $1 and email = $2',
			[a.tenantId, email]
		)
	).rows[0];
const accept = (token: string, store = a) =>
	staff.acceptInvite(visit(store), { token, firstName: 'Eva', lastName: 'Ek', password });

async function member(email: string, role: 'staff' | 'owner') {
	await staff.invite(visit(), inviter, email, role);
	await accept(await tokenFor(email));
	return (await account(email)).id;
}

describe('an invite', () => {
	it('gives nothing until accepted, and then works once', async () => {
		expect(await staff.invite(visit(), inviter, 'new@example.com', 'staff')).toEqual({
			status: 'done'
		});
		expect(await account('new@example.com')).toMatchObject({
			role: 'customer',
			password_hash: null
		});
		const token = await tokenFor('new@example.com');
		expect(await staff.findInvite(b.tenantId, token, now)).toBeNull();
		expect(await accept(token, b)).toEqual({ status: 'bad-link' });

		const both = await Promise.all([accept(token), accept(token)]);
		expect(both.map((each) => each.status).sort()).toEqual(['bad-link', 'ok']);
		expect((await account('new@example.com')).role).toBe('staff');
		expect(await staff.invite(visit(), inviter, 'new@example.com', 'owner')).toEqual({
			status: 'has-role'
		});
	});

	it('takes an account that someone prepared away from them', async () => {
		const email = 'prepared@example.com';
		await flows.register(visit(), { email, password: 'Other-pass1!' });
		await staff.invite(visit(), inviter, email, 'staff');
		// Registering again meanwhile neither gives the role nor loses the invite.
		await flows.register(visit(), { email, password: 'Third-pass1!' });
		expect((await account(email)).role).toBe('customer');
		const before = (await account(email)).password_hash;
		expect(await accept(await tokenFor(email))).toMatchObject({ status: 'ok' });
		expect((await account(email)).password_hash).not.toBe(before);
		const { rows } = await platform.query(
			`select purpose from account_tokens where account_id = $1 and used_at is null`,
			[(await account(email)).id]
		);
		expect(rows).toEqual([]);
	});

	it('stops working when replaced or withdrawn, and is limited', async () => {
		const email = 'often@example.com';
		await staff.invite(visit(), inviter, email, 'staff');
		const first = await tokenFor(email);
		await staff.invite(visit(), inviter, email, 'staff');
		expect(await accept(first)).toEqual({ status: 'bad-link' });
		const second = await tokenFor(email);
		await withTenant(a.tenantId, async (tx) => {
			const open = (await staffList(tx, now)).invites.find((each) => each.email === email)!;
			await withdrawInvite(tx, inviter, open.id, now);
		});
		expect(await accept(second)).toEqual({ status: 'bad-link' });
		await staff.invite(visit(), inviter, email, 'staff');
		expect(await staff.invite(visit(), inviter, email, 'staff')).toMatchObject({
			status: 'too-many'
		});
	});

	it('that is never accepted leaves no account after a month', async () => {
		await staff.invite(visit(), inviter, 'never@example.com', 'staff');
		const later = new Date(now.getTime() + 31 * 24 * 60 * 60_000);
		await withTenant(a.tenantId, (tx) =>
			cleanUp(tx, later, { open: true, locale: 'sv', loginLink: 'https://shop.example/login' })
		);
		expect(await account('never@example.com')).toBeUndefined();
	});
});

describe('roles', () => {
	it('leave an owner when two remove each other at once', async () => {
		const one = await member('one@example.com', 'owner');
		const two = await member('two@example.com', 'owner');
		// Only those two are owners now.
		await platform.query(`update accounts set role = 'customer' where id = $1`, [inviter]);
		const outcomes = await Promise.all([
			withTenant(a.tenantId, (tx) => removeStaff(tx, one, two)),
			withTenant(a.tenantId, (tx) => changeRole(tx, two, one, 'staff'))
		]);
		expect(outcomes.sort()).toEqual(['done', 'not-owner']);
		const owners = (await withTenant(a.tenantId, (tx) => staffList(tx, now))).people.filter(
			(person) => person.role === 'owner'
		);
		expect(owners.length).toBe(1);
		expect(await withTenant(a.tenantId, (tx) => removeStaff(tx, one, one))).toBe('self');
		await platform.query(`update accounts set role = 'owner' where id = $1`, [inviter]);
	});

	it('that are removed end the sessions, and stay within their store', async () => {
		const owner = await member('boss@example.com', 'owner');
		const gone = await member('gone@example.com', 'staff');
		const signedIn = await flows.signIn(visit(), {
			email: 'gone@example.com',
			password,
			remember: false
		});
		if (signedIn.status !== 'ok') throw new Error(signedIn.status);
		expect(await withTenant(b.tenantId, (tx) => removeStaff(tx, owner, gone))).toBe('not-owner');
		expect(await withTenant(a.tenantId, (tx) => removeStaff(tx, owner, gone))).toBe('done');
		expect(
			await withTenant(a.tenantId, (tx) => findSession(tx, signedIn.session.token, now))
		).toBeNull();
		expect(await staff.invite(visit(), inviter, 'gone@example.com', 'staff')).toEqual({
			status: 'done'
		});
	});
});

describe('an invite', () => {
	it('is sent, sent again and withdrawn by an owner only', async () => {
		const clerk = await member('clerk@example.com', 'staff');
		await staff.invite(visit(), inviter, 'waiting@example.com', 'staff');
		const open = (await withTenant(a.tenantId, (tx) => staffList(tx, now))).invites.find(
			(each) => each.email === 'waiting@example.com'
		)!;
		expect(await staff.invite(visit(), clerk, 'other@example.com', 'owner')).toEqual({
			status: 'not-owner'
		});
		expect(await account('other@example.com')).toBeUndefined();
		expect(await staff.resendInvite(visit(), clerk, open.id)).toEqual({ status: 'not-owner' });
		expect(await withTenant(a.tenantId, (tx) => withdrawInvite(tx, clerk, open.id, now))).toBe(
			'not-owner'
		);
		await accept(await tokenFor('waiting@example.com'));
		expect(await withTenant(a.tenantId, (tx) => withdrawInvite(tx, inviter, open.id, now))).toBe(
			'used'
		);
	});
});
