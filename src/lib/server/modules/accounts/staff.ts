// Staff and owners (ADM-6): invites, roles and removal. An invite changes nothing until it is
// accepted. The caller has checked that who asks is an owner, and it is checked again here with
// the rows locked.
import { and, asc, desc, eq, gt, inArray, isNull, ne, or, sql } from 'drizzle-orm';
import type { Role } from '#lib/domain/account.ts';
import { onlyPlatformAdmin, type PlatformActor } from '#lib/server/actor.ts';
import type { TenantTx, WithTenant } from '#lib/server/db/tenant.ts';
import { accounts, accountTokens, sessions } from '#lib/server/db/schema/index.ts';
import { addMessage } from '#lib/server/notifications/outbox.ts';
import { hashPassword } from '#lib/server/password-hash.ts';
import { count, OverLimit, take, type Hit } from '#lib/server/rate-limits.ts';
import { hashToken, newToken } from '#lib/server/tokens.ts';
import type { TooMany, Visit } from './flows.ts';

/** How long an invite works. */
const inviteLife = 7 * 24 * 60 * 60_000;

export type StaffRole = Exclude<Role, 'customer'>;

const tenant = sql`current_setting('app.tenant_id')::uuid`;

/** An invite that has not been used or run out. */
const open = (now: Date) =>
	and(
		eq(accountTokens.purpose, 'invite'),
		isNull(accountTokens.usedAt),
		gt(accountTokens.expiresAt, now)
	);

const fullName = (account: { firstName: string | null; lastName: string | null }) =>
	[account.firstName, account.lastName].filter(Boolean).join(' ');

/** Everyone with a role, and the invites that are waiting. */
export async function staffList(tx: TenantTx, now: Date) {
	const people = await tx
		.select()
		.from(accounts)
		.where(ne(accounts.role, 'customer'))
		.orderBy(asc(accounts.firstName), asc(accounts.lastName), asc(accounts.email));
	const invites = await tx
		.select({
			id: accountTokens.id,
			email: accounts.email,
			role: accountTokens.inviteRole,
			expiresAt: accountTokens.expiresAt
		})
		.from(accountTokens)
		.innerJoin(accounts, eq(accounts.id, accountTokens.accountId))
		.where(open(now))
		.orderBy(asc(accounts.email));
	return {
		people: people.map((account) => ({
			id: account.id,
			name: fullName(account),
			email: account.email,
			role: account.role as StaffRole,
			lastActiveAt: account.lastActiveAt
		})),
		invites: invites.map((invite) => ({ ...invite, role: invite.role as StaffRole }))
	};
}

/** The accounts, locked in one order, so that two owners cannot wait for each other. */
async function lockBoth(tx: TenantTx, actorId: string, targetId: string) {
	const rows = await tx
		.select({ id: accounts.id, role: accounts.role })
		.from(accounts)
		.where(inArray(accounts.id, [actorId, targetId]))
		.orderBy(accounts.id)
		.for('update');
	return {
		actor: rows.find((row) => row.id === actorId),
		target: rows.find((row) => row.id === targetId)
	};
}

export type StaffChange = 'done' | 'self' | 'gone' | 'not-owner';

/**
 * Changes a role, or removes it. An owner cannot do this to themselves, and must still be one
 * when the rows are locked, so there is always an owner left.
 */
async function change(
	tx: TenantTx,
	actorId: string,
	targetId: string,
	role: Role
): Promise<StaffChange> {
	if (actorId === targetId) return 'self';
	const { actor, target } = await lockBoth(tx, actorId, targetId);
	if (actor?.role !== 'owner') return 'not-owner';
	if (!target || target.role === 'customer') return 'gone';
	await tx.update(accounts).set({ role }).where(eq(accounts.id, targetId));
	return 'done';
}

export const changeRole = (tx: TenantTx, actorId: string, targetId: string, role: StaffRole) =>
	change(tx, actorId, targetId, role);

/** The person is a customer again. Their sessions and open invites end. */
export async function removeStaff(
	tx: TenantTx,
	actorId: string,
	targetId: string
): Promise<StaffChange> {
	const outcome = await change(tx, actorId, targetId, 'customer');
	if (outcome !== 'done') return outcome;
	await tx.delete(sessions).where(eq(sessions.accountId, targetId));
	await tx
		.delete(accountTokens)
		.where(and(eq(accountTokens.accountId, targetId), eq(accountTokens.purpose, 'invite')));
	return 'done';
}

/**
 * The invite and its account. The account and the one who asks are locked in one order, as
 * everywhere. Null: the invite does not work any more.
 */
async function lockInvite(tx: TenantTx, actorId: string, inviteId: string, now: Date) {
	const invite = () =>
		tx
			.select({ accountId: accountTokens.accountId, role: accountTokens.inviteRole })
			.from(accountTokens)
			.where(and(eq(accountTokens.id, inviteId), open(now)));
	const [before] = await invite();
	const rows = await tx
		.select({ id: accounts.id, role: accounts.role, email: accounts.email })
		.from(accounts)
		.where(inArray(accounts.id, before ? [actorId, before.accountId] : [actorId]))
		.orderBy(accounts.id)
		.for('update');
	if (rows.find((row) => row.id === actorId)?.role !== 'owner') return 'not-owner';
	const account = rows.find((row) => row.id === before?.accountId);
	// It may have been accepted or replaced while the lock was waited for.
	const [still] = await invite();
	return still && account ? { ...still, email: account.email } : null;
}

/** `used`: it was accepted before it could be withdrawn. */
export async function withdrawInvite(
	tx: TenantTx,
	actorId: string,
	inviteId: string,
	now: Date
): Promise<'done' | 'used' | 'not-owner'> {
	const found = await lockInvite(tx, actorId, inviteId, now);
	if (found === 'not-owner') return found;
	if (found) {
		await tx.delete(accountTokens).where(eq(accountTokens.id, inviteId));
		return 'done';
	}
	const [kept] = await tx
		.select({ usedAt: accountTokens.usedAt })
		.from(accountTokens)
		.where(eq(accountTokens.id, inviteId));
	return kept?.usedAt ? 'used' : 'done';
}

export type InviteOutcome = { status: 'done' | 'has-role' | 'gone' | 'not-owner' } | TooMany;

export type OwnerInviteOutcome = { status: 'done' | 'has-role' | 'has-owner' } | TooMany;

export type OwnerState =
	| { hasOwner: true }
	| {
			hasOwner: false;
			invite: { email: string; sentAt: Date; expiresAt: Date; works: boolean } | null;
	  };

/**
 * One at a time for a store's first owner: the platform's invite and the accepting of one. Taken
 * before any account is locked.
 */
const lockFirstOwner = (tx: TenantTx) =>
	tx.execute(
		sql`select pg_advisory_xact_lock(hashtextextended('first-owner:' || ${tenant}::text, 0))`
	);

const hasOwner = async (tx: TenantTx) =>
	(await tx.select({ id: accounts.id }).from(accounts).where(eq(accounts.role, 'owner')).limit(1))
		.length > 0;

export function createStaffFlows(withTenant: WithTenant) {
	/** `visit.locale` is the store's own language. */
	async function send(
		tx: TenantTx,
		visit: Visit,
		actorId: string,
		email: string,
		role: StaffRole
	): Promise<InviteOutcome> {
		const rows = await tx
			.select({ id: accounts.id, role: accounts.role })
			.from(accounts)
			.where(or(eq(accounts.id, actorId), eq(accounts.email, email)))
			.orderBy(accounts.id)
			.for('update');
		if (rows.find((row) => row.id === actorId)?.role !== 'owner') return { status: 'not-owner' };
		return issue(tx, visit, email, role);
	}

	/**
	 * Makes the account if there is none, and sends it a new link; its older ones stop working.
	 * For a caller that has checked who asks.
	 */
	async function issue(
		tx: TenantTx,
		visit: Visit,
		email: string,
		role: StaffRole
	): Promise<{ status: 'done' | 'has-role' }> {
		const { now, storeId } = visit;
		// A new account has no password until the invite is accepted.
		await tx
			.insert(accounts)
			.values({ tenantId: tenant, email, createdAt: now })
			.onConflictDoNothing();
		const [account] = await tx
			.select()
			.from(accounts)
			.where(eq(accounts.email, email))
			.for('update');
		if (account.role !== 'customer') return { status: 'has-role' };

		// Only what is sent is counted. The address before the store, as every limit is taken.
		await count(
			tx,
			storeId,
			[
				{ limit: 'inviteByAddress', who: [email] },
				{ limit: 'inviteByStore', who: [] }
			],
			now
		);
		// An account that was never confirmed is kept as long as one that was just registered.
		if (!account.emailVerifiedAt)
			await tx.update(accounts).set({ createdAt: now }).where(eq(accounts.id, account.id));
		await tx
			.delete(accountTokens)
			.where(and(eq(accountTokens.accountId, account.id), eq(accountTokens.purpose, 'invite')));
		const token = newToken();
		await tx.insert(accountTokens).values({
			tenantId: tenant,
			accountId: account.id,
			purpose: 'invite',
			inviteRole: role,
			tokenHash: hashToken(token),
			expiresAt: new Date(now.getTime() + inviteLife)
		});
		await addMessage(tx, {
			template: 'staff-invite',
			recipient: email,
			payload: { link: `${visit.origin}/invite?token=${token}`, role },
			locale: visit.locale
		});
		return { status: 'done' };
	}

	async function limited<T>(visit: Visit, work: (tx: TenantTx) => Promise<T>) {
		try {
			return await withTenant(visit.storeId, work);
		} catch (error) {
			if (error instanceof OverLimit)
				return { status: 'too-many' as const, retryAt: error.retryAt };
			throw error;
		}
	}

	/** For an email that is already normalised. */
	const invite = (visit: Visit, actorId: string, email: string, role: StaffRole) =>
		limited<InviteOutcome>(visit, (tx) => send(tx, visit, actorId, email, role));

	/** A new link for the same person and role; the old one stops working. */
	const resendInvite = (visit: Visit, actorId: string, inviteId: string) =>
		limited<InviteOutcome>(visit, async (tx) => {
			const found = await lockInvite(tx, actorId, inviteId, visit.now);
			if (found === 'not-owner') return { status: found };
			return found
				? send(tx, visit, actorId, found.email, found.role as StaffRole)
				: { status: 'gone' as const };
		});

	/**
	 * The platform's invite of a store's first owner, to an email that is already normalised. Only
	 * while the store has no owner. Every earlier invite stops working, whoever it went to.
	 */
	const inviteOwner = (
		admin: PlatformActor,
		visit: Visit,
		email: string
	): Promise<OwnerInviteOutcome> => {
		onlyPlatformAdmin(admin);
		return limited<OwnerInviteOutcome>(visit, async (tx) => {
			await lockFirstOwner(tx);
			if (await hasOwner(tx)) return { status: 'has-owner' };
			await tx
				.delete(accountTokens)
				.where(and(eq(accountTokens.purpose, 'invite'), isNull(accountTokens.usedAt)));
			return issue(tx, visit, email, 'owner');
		});
	};

	/** For the platform: whether the store has an owner, and else who was invited last. */
	async function ownerState(admin: PlatformActor, storeId: string, now: Date): Promise<OwnerState> {
		onlyPlatformAdmin(admin);
		return withTenant(storeId, async (tx) => {
			if (await hasOwner(tx)) return { hasOwner: true };
			const [invite] = await tx
				.select({ email: accounts.email, expiresAt: accountTokens.expiresAt })
				.from(accountTokens)
				.innerJoin(accounts, eq(accounts.id, accountTokens.accountId))
				.where(
					and(
						eq(accountTokens.purpose, 'invite'),
						eq(accountTokens.inviteRole, 'owner'),
						isNull(accountTokens.usedAt)
					)
				)
				.orderBy(desc(accountTokens.expiresAt))
				.limit(1);
			return {
				hasOwner: false,
				invite: invite
					? {
							...invite,
							// Each send makes a new link with the same life.
							sentAt: new Date(invite.expiresAt.getTime() - inviteLife),
							works: invite.expiresAt > now
						}
					: null
			};
		});
	}

	/** What the page behind a link shows, or nothing if the link does not work. Changes nothing. */
	async function findInvite(storeId: string, token: string, now: Date) {
		const [found] = await withTenant(storeId, (tx) =>
			tx
				.select({
					tokenId: accountTokens.id,
					accountId: accounts.id,
					role: accountTokens.inviteRole,
					firstName: accounts.firstName,
					lastName: accounts.lastName
				})
				.from(accountTokens)
				.innerJoin(accounts, eq(accounts.id, accountTokens.accountId))
				.where(and(eq(accountTokens.tokenHash, hashToken(token)), open(now)))
		);
		return found ? { ...found, role: found.role as StaffRole } : null;
	}

	/**
	 * Gives the role, the name and the new password, and ends every other link and session of
	 * the account. Signs nobody in. For input that meets the rules.
	 */
	async function acceptInvite(
		visit: Visit,
		input: { token: string; firstName: string; lastName: string; password: string }
	): Promise<{ status: 'ok'; accountId: string } | { status: 'bad-link' } | TooMany> {
		const { storeId, now } = visit;
		const found = await findInvite(storeId, input.token, now);
		if (!found) {
			// Counted like a wrong password, and without the cost of a hash.
			const hit: Hit = { limit: 'passwordByIp', who: [visit.ip] };
			const retryAt = await take(withTenant, storeId, [hit], now);
			return retryAt ? { status: 'too-many', retryAt } : { status: 'bad-link' };
		}
		const passwordHash = await hashPassword(input.password);
		const accepted = await withTenant(storeId, async (tx) => {
			if (found.role === 'owner') await lockFirstOwner(tx);
			// The account before the link, as everywhere else.
			await tx
				.select({ id: accounts.id })
				.from(accounts)
				.where(eq(accounts.id, found.accountId))
				.for('update');
			// Fails if the link was used, replaced or withdrawn since it was read.
			const used = await tx
				.update(accountTokens)
				.set({ usedAt: now })
				.where(and(eq(accountTokens.id, found.tokenId), isNull(accountTokens.usedAt)))
				.returning({ id: accountTokens.id });
			if (!used.length) return false;
			await tx
				.update(accounts)
				.set({
					role: found.role,
					passwordHash,
					firstName: input.firstName.trim(),
					lastName: input.lastName.trim(),
					// The link proves the address.
					emailVerifiedAt: sql`coalesce(${accounts.emailVerifiedAt}, ${now.toISOString()}::timestamptz)`
				})
				.where(eq(accounts.id, found.accountId));
			await tx.delete(sessions).where(eq(sessions.accountId, found.accountId));
			await tx
				.delete(accountTokens)
				.where(
					and(eq(accountTokens.accountId, found.accountId), ne(accountTokens.id, found.tokenId))
				);
			return true;
		});
		return accepted ? { status: 'ok', accountId: found.accountId } : { status: 'bad-link' };
	}

	return { invite, resendInvite, inviteOwner, ownerState, findInvite, acceptInvite };
}
