import { and, eq, gt, sql } from 'drizzle-orm';
import type { Role } from '#lib/domain/account.ts';
import type { TenantTx } from '#lib/server/db/index.ts';
import { accounts, sessions } from '#lib/server/db/schema/index.ts';
import { hashToken, newToken } from '#lib/server/tokens.ts';

const hour = 60 * 60_000;
const day = 24 * hour;
/** A customer who asked to be remembered. */
const longLife = 30 * day;
/** Staff, owners and customers who did not ask. */
const shortLife = 12 * hour;

const after = (now: Date, ms: number) => new Date(now.getTime() + ms);
const sqlTenant = sql`current_setting('app.tenant_id')::uuid`;

export type NewSession = {
	token: string;
	expiresAt: Date;
	/** How long the cookie is kept, in seconds. Null: until the browser closes. */
	cookieMaxAge: number | null;
};

export async function createSession(
	tx: TenantTx,
	account: { id: string; role: Role },
	remember: boolean,
	now: Date
): Promise<NewSession> {
	const extended = remember && account.role === 'customer';
	const life = extended ? longLife : shortLife;
	const token = newToken();
	const expiresAt = after(now, life);
	await tx.insert(sessions).values({
		tenantId: sqlTenant,
		accountId: account.id,
		tokenHash: hashToken(token),
		remembered: extended,
		expiresAt
	});
	return { token, expiresAt, cookieMaxAge: remember ? life / 1000 : null };
}

export type Session = {
	accountId: string;
	role: Role;
	/** Set when the session was extended: the cookie is to be kept this many seconds more. */
	renewedFor: number | null;
};

/**
 * The session of a cookie, or null if this store has none that still runs. Extends a remembered
 * customer's session when less than half is left, and notes the visit at most once a day.
 */
export async function findSession(tx: TenantTx, token: string, now: Date): Promise<Session | null> {
	const [found] = await tx
		.select({
			id: sessions.id,
			accountId: accounts.id,
			role: accounts.role,
			remembered: sessions.remembered,
			expiresAt: sessions.expiresAt,
			lastActiveAt: accounts.lastActiveAt
		})
		.from(sessions)
		.innerJoin(accounts, eq(accounts.id, sessions.accountId))
		.where(and(eq(sessions.tokenHash, hashToken(token)), gt(sessions.expiresAt, now)));
	if (!found) return null;

	const role = found.role as Role;
	const extend =
		role === 'customer' &&
		found.remembered &&
		found.expiresAt.getTime() - now.getTime() < longLife / 2;
	const note = !found.lastActiveAt || found.lastActiveAt < after(now, -day);
	const session = { accountId: found.accountId, role, renewedFor: null };
	if (!extend && !note) return session;

	// The account before the session, as a new password does, or the two could wait for each
	// other. The session may have ended while this waited.
	await tx
		.select({ id: accounts.id })
		.from(accounts)
		.where(eq(accounts.id, found.accountId))
		.for('no key update');
	const [still] = await tx
		.select({ id: sessions.id })
		.from(sessions)
		.where(eq(sessions.id, found.id));
	if (!still) return null;

	if (extend) {
		await tx
			.update(sessions)
			.set({ expiresAt: after(now, longLife) })
			.where(eq(sessions.id, found.id));
	}
	if (note) {
		await tx.update(accounts).set({ lastActiveAt: now }).where(eq(accounts.id, found.accountId));
	}
	return { ...session, renewedFor: extend ? longLife / 1000 : null };
}

export async function deleteSession(tx: TenantTx, token: string): Promise<void> {
	await tx.delete(sessions).where(eq(sessions.tokenHash, hashToken(token)));
}
