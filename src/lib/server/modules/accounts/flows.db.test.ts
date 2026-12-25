// Register, confirm and sign in, with a set clock, as fm_app (ACC-1, TEN-4, TEN-5).
import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type pg from 'pg';
import { appPool, platformPool } from '../../../../../tests/db/connections.ts';
import { addStore, type TestStore } from '../../../../../tests/db/stores.ts';
import { createWithTenant, type WithTenant } from '#lib/server/db/tenant.ts';
import { cleanUp } from './clean-up.ts';
import { createFlows, type Visit } from './flows.ts';
import { findSession } from './sessions.ts';

const password = 'Abcdef1!';
const other = 'Ghijkl2?';
const minute = 60_000;
const hour = 60 * minute;
const day = 24 * hour;
const start = new Date('2026-03-01T12:00:00Z');
const later = (ms: number) => new Date(start.getTime() + ms);

let platform: pg.Pool;
let app: pg.Pool;
let withTenant: WithTenant;
let flows: ReturnType<typeof createFlows>;
let a: TestStore;
let b: TestStore;

beforeAll(async () => {
	platform = platformPool();
	app = appPool();
	withTenant = createWithTenant(app);
	flows = createFlows(withTenant);
	a = await addStore(platform, 'a');
	b = await addStore(platform, 'b');
});
afterAll(async () => {
	await Promise.all([platform.end(), app.end()]);
});

/** A new address and IP for each test, so that no test uses up another's limits. */
const newEmail = (): string => `${randomUUID()}@example.com`;
const newIp = (): string => randomUUID();

const visit = (ip = newIp(), now = start, store = a): Visit => ({
	storeId: store.tenantId,
	origin: `https://${store.slug}.example`,
	locale: 'en',
	ip,
	now
});

/** The store's messages to an address, oldest first. */
async function messages(email: string, store = a) {
	const { rows } = await platform.query<{ template: string; payload: { link: string } }>(
		'select template, payload from notifications where tenant_id = $1 and recipient = $2 order by id',
		[store.tenantId, email]
	);
	return rows;
}
const tokenOf = (link: string) => new URL(link).searchParams.get('token')!;
const lastToken = async (email: string, store = a) =>
	tokenOf((await messages(email, store)).at(-1)!.payload.link);

async function accountRow(email: string, store = a) {
	const { rows } = await platform.query<Record<string, unknown>>(
		'select * from accounts where tenant_id = $1 and email = $2',
		[store.tenantId, email]
	);
	return rows[0];
}

/** An account that has confirmed its address. */
async function confirmed(email: string, secret = password, store = a) {
	await flows.register(visit(newIp(), start, store), { email, password: secret });
	const token = await lastToken(email, store);
	const result = await flows.confirm(visit(newIp(), start, store), { token, password: secret });
	if (result.status !== 'ok') throw new Error(result.status);
	return result.session;
}

const signIn = (
	email: string,
	secret = password,
	{ ip = newIp(), now = start, store = a, remember = false } = {}
) => flows.signIn(visit(ip, now, store), { email, password: secret, remember });

const session = (token: string, now = start, store = a) =>
	withTenant(store.tenantId, (tx) => findSession(tx, token, now));

/** How many connections wait, directly or in line, for the one with this process id. */
async function waitingFor(pid: number) {
	const { rows } = await platform.query<{ count: number }>(
		`with recursive waiting(pid) as (
			select pid from pg_stat_activity where $1 = any(pg_blocking_pids(pid))
			union
			select a.pid from pg_stat_activity a join waiting w on w.pid = any(pg_blocking_pids(a.pid))
		) select count(*)::int as count from waiting`,
		[pid]
	);
	return rows[0].count;
}

/**
 * Holds the account's row, lets the two wait for it in this order, and lets go. So the order is
 * the same in every run.
 */
async function queued<A, B>(email: string, one: () => Promise<A>, two: () => Promise<B>) {
	const holder = await platform.connect();
	try {
		await holder.query('begin');
		const { rows } = await holder.query<{ pid: number }>(
			'select pg_backend_pid() as pid from accounts where email = $1 for update',
			[email]
		);
		const { pid } = rows[0];
		const first = one();
		await expect.poll(() => waitingFor(pid)).toBe(1);
		const second = two();
		await expect.poll(() => waitingFor(pid)).toBe(2);
		const both = Promise.all([first, second]);
		await holder.query('commit');
		const [a, b] = await both;
		return { first: a, second: b };
	} finally {
		await holder.query('rollback');
		holder.release();
	}
}

describe('register and confirm', () => {
	it('sends a link, and opening it changes nothing', async () => {
		const email = newEmail();
		expect(await flows.register(visit(), { email, password })).toEqual({ status: 'ok' });
		const [sent] = await messages(email);
		expect(sent.template).toBe('confirm-address');
		expect(sent.payload.link).toMatch(`https://${a.slug}.example/verify-email?token=`);

		const token = tokenOf(sent.payload.link);
		expect(await flows.linkWorks(a.tenantId, token, start)).toBe(true);
		expect(await flows.linkWorks(a.tenantId, token, start)).toBe(true);
		expect(await accountRow(email)).toMatchObject({ email_verified_at: null, role: 'customer' });

		expect((await flows.confirm(visit(), { token, password: other })).status).toBe('wrong');
		expect((await flows.confirm(visit(), { token, password })).status).toBe('ok');
		expect((await accountRow(email)).email_verified_at).toEqual(start);
	});

	it('works once, for 24 hours', async () => {
		const email = newEmail();
		await flows.register(visit(), { email, password });
		const token = await lastToken(email);
		expect(await flows.linkWorks(a.tenantId, token, later(day - 1))).toBe(true);
		expect(await flows.linkWorks(a.tenantId, token, later(day))).toBe(false);
		expect(await flows.confirm(visit(newIp(), later(day)), { token, password })).toEqual({
			status: 'bad-link'
		});

		// The same link at the same moment: one of the two gets a session.
		const results = await Promise.all(
			[1, 2].map(() => flows.confirm(visit(), { token, password }))
		);
		expect(results.map(({ status }) => status).sort()).toEqual(['bad-link', 'ok']);
		expect(await flows.confirm(visit(), { token, password })).toEqual({ status: 'bad-link' });
	});

	it('does not let a second registration take over the address', async () => {
		const email = newEmail();
		// Someone prepares an account with another person's address.
		await flows.register(visit(), { email, password: other });
		const theirs = await lastToken(email);
		// The owner of the address registers: their password, and only their link works.
		await flows.register(visit(), { email, password });
		const own = await lastToken(email);

		expect((await flows.confirm(visit(), { token: theirs, password: other })).status).toBe(
			'bad-link'
		);
		expect((await flows.confirm(visit(), { token: own, password: other })).status).toBe('wrong');
		expect((await flows.confirm(visit(), { token: own, password })).status).toBe('ok');

		// Once confirmed, registering again changes nothing and says so by email.
		const before = await accountRow(email);
		expect(await flows.register(visit(), { email, password: other })).toEqual({ status: 'ok' });
		expect(await accountRow(email)).toEqual(before);
		const last = (await messages(email)).at(-1)!;
		expect(last).toEqual({
			template: 'already-registered',
			payload: { link: `https://${a.slug}.example/login` }
		});
	});

	it('answers a request for a new link the same for every address', async () => {
		const unconfirmed = newEmail();
		const done = newEmail();
		const unknown = newEmail();
		await flows.register(visit(), { email: unconfirmed, password });
		const old = await lastToken(unconfirmed);
		await confirmed(done);

		for (const email of [unconfirmed, done, unknown])
			expect(await flows.newLink(visit(), email)).toEqual({ status: 'ok' });
		expect(await flows.linkWorks(a.tenantId, old, start)).toBe(false);
		expect(await flows.linkWorks(a.tenantId, await lastToken(unconfirmed), start)).toBe(true);
		expect((await messages(done)).at(-1)!.template).toBe('already-registered');
		expect(await messages(unknown)).toEqual([]);
	});
});

describe('at the same moment', () => {
	// Both take the account before the link. In the other order they would wait for each other,
	// and PostgreSQL would end one of them with a deadlock.
	it('confirming while the same address registers again does not fail', async () => {
		const email = newEmail();
		await flows.register(visit(), { email, password });
		const token = await lastToken(email);

		const { first, second } = await queued(
			email,
			() => flows.register(visit(), { email, password: other }),
			() => flows.confirm(visit(), { token, password })
		);
		// The registration was first, so the link it replaced no longer works.
		expect([first, second]).toEqual([{ status: 'ok' }, { status: 'bad-link' }]);
	});
});

describe('sign in', () => {
	it('answers an unknown email as a wrong password', async () => {
		const email = newEmail();
		await confirmed(email);
		expect(await signIn(email, other)).toEqual({ status: 'wrong' });
		expect(await signIn(newEmail(), other)).toEqual({ status: 'wrong' });
		expect((await signIn(email)).status).toBe('ok');
	});

	it('says that the address is not confirmed only with the right password', async () => {
		const email = newEmail();
		await flows.register(visit(), { email, password });
		const old = await lastToken(email);
		expect(await signIn(email, other)).toEqual({ status: 'wrong' });
		expect(await signIn(email)).toEqual({ status: 'unconfirmed' });
		expect(await flows.linkWorks(a.tenantId, old, start)).toBe(false);
		expect(await messages(email)).toHaveLength(2);
	});

	it('keeps the stores apart: the same email, different passwords', async () => {
		const email = newEmail();
		await confirmed(email, password, a);
		await confirmed(email, other, b);
		expect((await signIn(email, other, { store: a })).status).toBe('wrong');
		expect((await signIn(email, password, { store: b })).status).toBe('wrong');
		const inA = await signIn(email, password, { store: a });
		const inB = await signIn(email, other, { store: b });
		if (inA.status !== 'ok' || inB.status !== 'ok') throw new Error('not signed in');

		expect(await session(inA.session.token, start, a)).not.toBeNull();
		expect(await session(inA.session.token, start, b)).toBeNull();
		expect(await session(inB.session.token, start, a)).toBeNull();
		await flows.signOut(b.tenantId, inA.session.token);
		expect(await session(inA.session.token, start, a)).not.toBeNull();
	});

	it('makes a new token each time, ends the old one, and signs out', async () => {
		const email = newEmail();
		const first = await confirmed(email);
		const second = await flows.signIn(visit(), { email, password, remember: false }, first.token);
		if (second.status !== 'ok') throw new Error(second.status);
		expect(second.session.token).not.toBe(first.token);
		expect(await session(first.token)).toBeNull();
		await flows.signOut(a.tenantId, second.session.token);
		expect(await session(second.session.token)).toBeNull();
	});
});

describe('sessions', () => {
	async function signedIn(email: string, remember: boolean) {
		const result = await signIn(email, password, { remember });
		if (result.status !== 'ok') throw new Error(result.status);
		return result.session;
	}

	it('last 12 hours without "Remember me", and are not extended', async () => {
		const email = newEmail();
		await confirmed(email);
		const made = await signedIn(email, false);
		expect(made.cookieMaxAge).toBeNull();
		expect(made.expiresAt).toEqual(later(12 * hour));
		expect((await session(made.token, later(11 * hour)))?.renewedFor).toBeNull();
		expect(await session(made.token, later(12 * hour))).toBeNull();
	});

	it('last 30 days when remembered, extended when less than half is left', async () => {
		const email = newEmail();
		await confirmed(email);
		const made = await signedIn(email, true);
		expect(made.cookieMaxAge).toBe(30 * 24 * 3600);
		expect(made.expiresAt).toEqual(later(30 * day));
		expect((await session(made.token, later(15 * day)))?.renewedFor).toBeNull();
		expect((await session(made.token, later(16 * day)))?.renewedFor).toBe(30 * 24 * 3600);
		// 30 days from the visit on day 16.
		expect(await session(made.token, later(45 * day))).not.toBeNull();
		const unused = await signedIn(email, true);
		expect(await session(unused.token, later(30 * day))).toBeNull();
	});

	it.each(['staff', 'owner'])('last 12 hours for %s, never extended', async (role) => {
		const email = newEmail();
		await confirmed(email);
		await platform.query('update accounts set role = $1 where email = $2', [role, email]);
		const made = await signedIn(email, true);
		expect(made.cookieMaxAge).toBe(12 * 3600);
		expect(made.expiresAt).toEqual(later(12 * hour));
		expect(await session(made.token, later(11 * hour))).toMatchObject({ role, renewedFor: null });
		expect(await session(made.token, later(12 * hour))).toBeNull();
	});

	it('note a visit at most once a day', async () => {
		const email = newEmail();
		await confirmed(email);
		const made = await signedIn(email, true);
		const active = async () => (await accountRow(email)).last_active_at;
		await session(made.token, later(day));
		expect(await active()).toEqual(start);
		await session(made.token, later(day + 1));
		expect(await active()).toEqual(later(day + 1));
	});
});

describe('limits', () => {
	const statuses = async (times: number, work: () => Promise<{ status: string }>) => {
		const results = await Promise.all(Array.from({ length: times }, work));
		return results.map(({ status }) => status);
	};
	const count = (list: string[], status: string) => list.filter((s) => s === status).length;

	it.each([
		['a known address', true],
		['an unknown address', false]
	])('allow 10 wrong passwords in 15 minutes for %s', async (_, known) => {
		const email = newEmail();
		if (known) await confirmed(email);
		const ip = newIp();
		const results = await statuses(15, () => signIn(email, other, { ip }));
		expect([count(results, 'wrong'), count(results, 'too-many')]).toEqual([10, 5]);
		expect(await signIn(email, password, { ip, now: later(14 * minute) })).toEqual({
			status: 'too-many',
			retryAt: later(15 * minute)
		});
		// Another IP is not stopped, and neither is this one after 15 minutes.
		expect((await signIn(email, other)).status).toBe('wrong');
		const after = await signIn(email, password, { ip, now: later(15 * minute) });
		expect(after.status).toBe(known ? 'ok' : 'wrong');
	});

	it('do not count a right password', async () => {
		const email = newEmail();
		await confirmed(email);
		const ip = newIp();
		for (let i = 0; i < 12; i++) expect((await signIn(email, password, { ip })).status).toBe('ok');
	});

	it('allow 100 wrong passwords from one IP', async () => {
		const ip = newIp();
		const results = await statuses(105, () => signIn(newEmail(), other, { ip }));
		expect([count(results, 'wrong'), count(results, 'too-many')]).toEqual([100, 5]);
		// The stores count separately.
		expect((await signIn(newEmail(), other, { ip, store: b })).status).toBe('wrong');
	});

	it('cover the passwords tried on a link', async () => {
		const email = newEmail();
		await flows.register(visit(), { email, password });
		const token = await lastToken(email);
		const ip = newIp();
		const results = await statuses(12, () => flows.confirm(visit(ip), { token, password: other }));
		expect([count(results, 'wrong'), count(results, 'too-many')]).toEqual([10, 2]);
		expect((await flows.confirm(visit(ip), { token, password })).status).toBe('too-many');
		// Sign-in counts with it.
		expect((await signIn(email, password, { ip })).status).toBe('too-many');
	});

	it('cover links that do not work', async () => {
		const ip = newIp();
		const results = await statuses(103, () =>
			flows.confirm(visit(ip), { token: randomUUID(), password })
		);
		expect([count(results, 'bad-link'), count(results, 'too-many')]).toEqual([100, 3]);
	});

	it.each([
		['register', (ip: string, email: string) => flows.register(visit(ip), { email, password })],
		['a new link', (ip: string, email: string) => flows.newLink(visit(ip), email)]
	])('send at most 3 emails to an address: %s', async (_, ask) => {
		const known = newEmail();
		const unknown = newEmail();
		await confirmed(known);
		const before = (await messages(known)).length;
		const answers = async (email: string) => {
			const all = [];
			for (let i = 0; i < 5; i++) all.push(await ask(newIp(), email));
			return all;
		};
		// Over the limit the answer is the same; only nothing is sent.
		expect(await answers(known)).toEqual(await answers(unknown));
		// Registering the known address used one of its three.
		expect((await messages(known)).length - before).toBe(2);
	});

	it('leave the account alone over the address limit', async () => {
		const email = newEmail();
		for (let i = 0; i < 3; i++) await flows.register(visit(), { email, password });
		const token = await lastToken(email);
		expect(await flows.register(visit(), { email, password: other })).toEqual({ status: 'ok' });
		expect((await flows.confirm(visit(), { token, password })).status).toBe('ok');
	});

	it('send at most 10 emails for one IP in an hour, also at the same moment', async () => {
		const ip = newIp();
		const results = await statuses(13, () => flows.newLink(visit(ip), newEmail()));
		expect([count(results, 'ok'), count(results, 'too-many')]).toEqual([10, 3]);
		expect(await flows.register(visit(ip), { email: newEmail(), password })).toEqual({
			status: 'too-many',
			retryAt: later(hour)
		});
		expect((await flows.newLink(visit(ip, later(hour)), newEmail())).status).toBe('ok');
	});

	it('send at most 3 emails to an address at the same moment', async () => {
		const email = newEmail();
		await flows.register(visit(), { email, password });
		await Promise.all(Array.from({ length: 6 }, () => flows.newLink(visit(), email)));
		expect(await messages(email)).toHaveLength(3);
	});
});

describe('what is stored', () => {
	it('holds no password, token, email or IP in clear text outside accounts and notifications', async () => {
		const email = newEmail();
		const ip = `203.0.113.7-${randomUUID()}`;
		await flows.register(visit(ip), { email, password });
		const token = await lastToken(email);
		const result = await flows.confirm(visit(ip), { token, password });
		if (result.status !== 'ok') throw new Error(result.status);
		await signIn(email, other, { ip });

		for (const table of ['accounts', 'sessions', 'account_tokens', 'rate_limits']) {
			const { rows } = await platform.query(`select * from ${table}`);
			const text = JSON.stringify(rows);
			for (const secret of [password, token, result.session.token, ip])
				expect(text, table).not.toContain(secret);
			if (table !== 'accounts') expect(text, table).not.toContain(email);
		}
		expect((await accountRow(email)).password_hash).toMatch(/^\$argon2id\$v=19\$m=19456,t=2,p=1\$/);
	});

	it('is cleaned up: sessions and links a day after they end, unconfirmed accounts after 30 days', async () => {
		const [unconfirmed, done] = [newEmail(), newEmail()];
		await flows.register(visit(), { email: unconfirmed, password });
		const kept = await confirmed(done);
		const inStore = { open: true, locale: 'sv', loginLink: 'https://shop.example/login' } as const;
		const at = (now: Date) => withTenant(a.tenantId, (tx) => cleanUp(tx, now, inStore));
		const sessions = async () =>
			(
				await platform.query('select 1 from sessions where account_id = $1', [
					(await accountRow(done)).id
				])
			).rowCount;

		await at(later(12 * hour + day));
		expect(await sessions()).toBe(1);
		await at(later(12 * hour + day + 1));
		expect(await sessions()).toBe(0);
		expect(await session(kept.token)).toBeNull();

		await at(later(30 * day));
		expect(await accountRow(unconfirmed)).toBeDefined();
		await at(later(30 * day + 1));
		expect(await accountRow(unconfirmed)).toBeUndefined();
		expect(await accountRow(done)).toBeDefined();
	});
});

describe('a forgotten password', () => {
	const chosen = 'Mnopqr3#';
	const request = (email: string, at = visit()) => flows.requestReset(at, email);
	const reset = (token: string, secret = chosen, at = visit()) =>
		flows.resetPassword(at, { token, password: secret });
	const linkFor = async (email: string, at = visit()) => {
		await request(email, at);
		return lastToken(email);
	};
	async function sessionsOf(email: string, store = a) {
		const { rows } = await platform.query<{ count: number }>(
			'select count(*)::int as count from sessions where account_id = $1',
			[(await accountRow(email, store)).id]
		);
		return rows[0].count;
	}

	it('sends a link to the store, and opening it changes nothing', async () => {
		const email = newEmail();
		await confirmed(email);
		const before = await accountRow(email);
		expect(await request(email)).toEqual({ status: 'ok' });
		const sent = (await messages(email)).at(-1)!;
		expect(sent.template).toBe('reset-password');
		expect(sent.payload.link).toMatch(`https://${a.slug}.example/reset-password?token=`);

		const token = tokenOf(sent.payload.link);
		expect(await flows.resetLinkWorks(a.tenantId, token, start)).toBe(true);
		expect(await flows.resetLinkWorks(a.tenantId, token, start)).toBe(true);
		expect(await accountRow(email)).toEqual(before);
		expect(await sessionsOf(email)).toBe(1);
	});

	it('works once, for 1 hour', async () => {
		const email = newEmail();
		await confirmed(email);
		const token = await linkFor(email);
		expect(await flows.resetLinkWorks(a.tenantId, token, later(hour - 1))).toBe(true);
		expect(await flows.resetLinkWorks(a.tenantId, token, later(hour))).toBe(false);
		expect(await reset(token, chosen, visit(newIp(), later(hour)))).toEqual({
			status: 'bad-link'
		});

		expect((await reset(token)).status).toBe('ok');
		expect(await reset(token, other)).toEqual({ status: 'bad-link' });
		expect((await signIn(email, password)).status).toBe('wrong');
		expect((await signIn(email, chosen)).status).toBe('ok');
	});

	it('changes the password once for two requests at the same moment', async () => {
		const email = newEmail();
		await confirmed(email);
		const token = await linkFor(email);
		const passwords = [chosen, other];
		const results = await Promise.all(passwords.map((secret) => reset(token, secret)));
		expect(results.map(({ status }) => status).sort()).toEqual(['bad-link', 'ok']);
		const winner = results.findIndex(({ status }) => status === 'ok');
		expect((await signIn(email, passwords[winner])).status).toBe('ok');
		expect((await signIn(email, passwords[1 - winner])).status).toBe('wrong');
	});

	it('stops an older link when a newer one is sent', async () => {
		const email = newEmail();
		await confirmed(email);
		const older = await linkFor(email);
		const newer = await linkFor(email);
		expect(await reset(older)).toEqual({ status: 'bad-link' });
		expect((await reset(newer)).status).toBe('ok');
	});

	it('ends every session of the account, and no other', async () => {
		const [email, neighbour] = [newEmail(), newEmail()];
		const mine = await confirmed(email);
		const second = await signIn(email, password, { remember: true });
		const theirs = await confirmed(neighbour);
		const elsewhere = await confirmed(email, password, b);
		if (second.status !== 'ok') throw new Error(second.status);

		expect((await reset(await linkFor(email))).status).toBe('ok');
		expect(await session(mine.token)).toBeNull();
		expect(await session(second.session.token)).toBeNull();
		expect(await session(theirs.token)).not.toBeNull();
		expect(await session(elsewhere.token, start, b)).not.toBeNull();
		expect((await signIn(email, password, { store: b })).status).toBe('ok');
	});

	it('leaves no session for a sign-in with the old password at the same moment', async () => {
		const email = newEmail();
		await confirmed(email);
		const token = await linkFor(email);
		// The sign-in has checked the old password, and waits while the password is changed.
		const { first, second } = await queued(
			email,
			() => reset(token),
			() => signIn(email, password)
		);
		expect([first.status, second.status]).toEqual(['ok', 'wrong']);
		expect(await sessionsOf(email)).toBe(0);
	});

	it('leaves no session for a confirmation at the same moment', async () => {
		const email = newEmail();
		await flows.register(visit(), { email, password });
		const confirmToken = await lastToken(email);
		const token = await linkFor(email);
		const { first, second } = await queued(
			email,
			() => reset(token),
			() => flows.confirm(visit(), { token: confirmToken, password })
		);
		expect([first.status, second.status]).toEqual(['ok', 'bad-link']);
		expect(await sessionsOf(email)).toBe(0);
	});

	it('confirms an unconfirmed address and stops its other links', async () => {
		const email = newEmail();
		await flows.register(visit(), { email, password });
		const confirmToken = await lastToken(email);
		expect((await reset(await linkFor(email))).status).toBe('ok');
		expect((await accountRow(email)).email_verified_at).toEqual(start);
		expect(await flows.linkWorks(a.tenantId, confirmToken, start)).toBe(false);
		expect((await signIn(email, chosen)).status).toBe('ok');
	});

	it('keeps the two kinds of link and the two stores apart', async () => {
		const email = newEmail();
		await flows.register(visit(), { email, password });
		const confirmToken = await lastToken(email);
		const resetToken = await linkFor(email);

		expect(await reset(confirmToken)).toEqual({ status: 'bad-link' });
		expect(await flows.confirm(visit(), { token: resetToken, password })).toEqual({
			status: 'bad-link'
		});
		const inB = visit(newIp(), start, b);
		expect(await flows.resetLinkWorks(b.tenantId, resetToken, start)).toBe(false);
		expect(await reset(resetToken, chosen, inB)).toEqual({ status: 'bad-link' });
		expect(await flows.resetLinkWorks(a.tenantId, resetToken, start)).toBe(true);
	});

	it('answers known, unknown and invited addresses alike, over the limits too', async () => {
		const known = newEmail();
		const invited = newEmail();
		const unknown = newEmail();
		await confirmed(known);
		await platform.query('insert into accounts (tenant_id, email) values ($1, $2)', [
			a.tenantId,
			invited
		]);
		const answers = async (email: string) => {
			const all = [];
			for (let i = 0; i < 5; i++) all.push(await request(email));
			return all;
		};
		const ofKnown = await answers(known);
		expect(await answers(unknown)).toEqual(ofKnown);
		expect(await answers(invited)).toEqual(ofKnown);
		expect(await messages(unknown)).toEqual([]);
		expect(await messages(invited)).toEqual([]);
		// The confirmation used one of the three emails to the address.
		const resets = (await messages(known)).filter((m) => m.template === 'reset-password');
		expect(resets).toHaveLength(2);
		// Over the limit the last link keeps working.
		const last = tokenOf(resets[1].payload.link);
		expect(await flows.resetLinkWorks(a.tenantId, last, start)).toBe(true);
	});

	it("shares the IP's email limit with registration", async () => {
		const ip = newIp();
		for (let i = 0; i < 10; i++) await flows.register(visit(ip), { email: newEmail(), password });
		expect(await request(newEmail(), visit(ip))).toEqual({
			status: 'too-many',
			retryAt: later(hour)
		});
	});

	it('counts links that do not work against the IP', async () => {
		const ip = newIp();
		const results = await Promise.all(
			Array.from({ length: 103 }, () => reset(randomUUID(), chosen, visit(ip)))
		);
		const count = (status: string) => results.filter((r) => r.status === status).length;
		expect([count('bad-link'), count('too-many')]).toEqual([100, 3]);
	});

	it('lets someone who tried too often sign in right away', async () => {
		const email = newEmail();
		await confirmed(email);
		const ip = newIp();
		for (let i = 0; i < 10; i++) await signIn(email, other, { ip });
		expect((await signIn(email, password, { ip })).status).toBe('too-many');
		expect((await reset(await linkFor(email), chosen, visit(ip))).status).toBe('ok');
		expect((await signIn(email, chosen, { ip })).status).toBe('ok');
	});
});

describe('a password changed by someone signed in', () => {
	const chosen = 'Mnopqr3#';
	const change = (
		email: string,
		accountId: string,
		keep: string,
		{ current = password, ip = newIp(), next = chosen } = {}
	) => flows.changePassword(visit(ip), { accountId, current, password: next }, keep);
	const idOf = async (email: string) => (await accountRow(email)).id as string;
	const signedIn = async (email: string) => {
		const result = await signIn(email);
		if (result.status !== 'ok') throw new Error(result.status);
		return result.session.token;
	};
	const resetToken = async (email: string) => {
		await flows.requestReset(visit(), email);
		return lastToken(email);
	};

	it('ends the other sessions and older reset links, and keeps this one', async () => {
		const [email, another] = [newEmail(), newEmail()];
		const mine = (await confirmed(email)).token;
		const second = await signedIn(email);
		const theirs = (await confirmed(another)).token;
		const link = await resetToken(email);

		expect(await change(email, await idOf(email), mine)).toEqual({ status: 'ok' });
		expect(await session(mine)).not.toBeNull();
		expect(await session(second)).toBeNull();
		expect(await session(theirs)).not.toBeNull();
		expect(await flows.resetLinkWorks(a.tenantId, link, start)).toBe(false);
		expect((await signIn(email)).status).toBe('wrong');
		expect((await signIn(email, chosen)).status).toBe('ok');
	});

	it('needs the current password, within the limits of signing in', async () => {
		const email = newEmail();
		const mine = (await confirmed(email)).token;
		const id = await idOf(email);
		const ip = newIp();
		for (let i = 0; i < 10; i++) {
			expect(await change(email, id, mine, { current: other, ip })).toEqual({ status: 'wrong' });
		}
		expect((await change(email, id, mine, { ip })).status).toBe('too-many');
		// The same count as signing in.
		expect((await signIn(email, password, { ip })).status).toBe('too-many');
		expect((await signIn(email)).status).toBe('ok');
	});

	it('does nothing to an account of another store', async () => {
		const email = newEmail();
		const mine = (await confirmed(email)).token;
		const id = await idOf(email);
		const foreign = await flows.changePassword(
			visit(newIp(), start, b),
			{ accountId: id, current: password, password: chosen },
			mine
		);
		expect(foreign).toEqual({ status: 'wrong' });
		expect((await signIn(email)).status).toBe('ok');
	});

	it('does not deadlock with a visit that extends a session', async () => {
		const email = newEmail();
		const mine = (await confirmed(email)).token;
		const remembered = await signIn(email, password, { remember: true });
		if (remembered.status !== 'ok') throw new Error(remembered.status);
		const id = await idOf(email);

		const { first, second } = await queued(
			email,
			() => change(email, id, mine),
			// 20 days on, less than half is left.
			() => session(remembered.session.token, later(20 * day))
		);
		expect(first).toEqual({ status: 'ok' });
		expect(second).toBeNull();
	});
});

describe('an account that is deleted', () => {
	const idOf = async (email: string, store = a) => (await accountRow(email, store)).id as string;
	const remove = (accountId: string, { secret = password, ip = newIp(), store = a } = {}) =>
		flows.deleteAccount(visit(ip, start, store), { accountId, password: secret });

	async function rowsOf(accountId: string) {
		const { rows } = await platform.query<{ count: number }>(
			`select (select count(*) from accounts where id = $1)
				+ (select count(*) from sessions where account_id = $1)
				+ (select count(*) from account_tokens where account_id = $1)
				+ (select count(*) from addresses where account_id = $1) as count`,
			[accountId]
		);
		return Number(rows[0].count);
	}
	const withAddress = async (email: string, store = a) => {
		await confirmed(email, password, store);
		const id = await idOf(email, store);
		await flows.requestReset(visit(newIp(), start, store), email);
		await platform.query(
			`insert into addresses (tenant_id, account_id, label, street, postcode, city, is_default)
			values ($1, $2, 'Home', 'Street 1', '12345', 'Town', true)`,
			[store.tenantId, id]
		);
		return id;
	};

	it('takes all its rows with it, and leaves the same email in another store', async () => {
		const email = newEmail();
		const here = await withAddress(email);
		const there = await withAddress(email, b);
		const before = await rowsOf(there);
		expect(await rowsOf(here)).toBeGreaterThanOrEqual(4);

		expect(await remove(here)).toEqual({ status: 'ok' });
		expect(await rowsOf(here)).toBe(0);
		expect(await rowsOf(there)).toBe(before);
	});

	it('needs the password, within the limits, and never reaches another store', async () => {
		const email = newEmail();
		const id = await withAddress(email);
		expect(await remove(id, { store: b })).toEqual({ status: 'wrong' });
		const ip = newIp();
		for (let i = 0; i < 10; i++) {
			expect(await remove(id, { secret: other, ip })).toEqual({ status: 'wrong' });
		}
		expect((await remove(id, { ip })).status).toBe('too-many');
		expect(await accountRow(email)).toBeDefined();
	});

	it.each(['staff', 'owner'])('is never one with the role %s', async (role) => {
		const email = newEmail();
		const id = await withAddress(email);
		await platform.query('update accounts set role = $2 where id = $1', [id, role]);
		const before = await rowsOf(id);
		expect(await remove(id)).toEqual({ status: 'staff' });
		expect(await rowsOf(id)).toBe(before);
	});

	it('reads the role when it deletes, not when the request began', async () => {
		const email = newEmail();
		const id = await withAddress(email);
		const holder = await platform.connect();
		try {
			await holder.query('begin');
			const { rows } = await holder.query<{ pid: number }>(
				'select pg_backend_pid() as pid from accounts where id = $1 for update',
				[id]
			);
			const removal = remove(id);
			await expect.poll(() => waitingFor(rows[0].pid)).toBe(1);
			await holder.query("update accounts set role = 'staff' where id = $1", [id]);
			await holder.query('commit');
			expect(await removal).toEqual({ status: 'staff' });
		} finally {
			await holder.query('rollback');
			holder.release();
		}
	});
});
