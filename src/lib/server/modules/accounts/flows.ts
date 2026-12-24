// Register, sign in, confirm, ask for a new link and reset a forgotten password. Each is made of short transactions with the
// slow password work between them, so these take `withTenant` and not a transaction.
//
// Nothing here may tell whether an email has an account: known and unknown addresses get the same
// answer, count against the same limits and cost a password check or hash alike.
import { and, eq, gt, inArray, isNull, ne, sql } from 'drizzle-orm';
import type { Role } from '#lib/domain/account.ts';
import type { TenantTx, WithTenant } from '#lib/server/db/tenant.ts';
import { accounts, accountTokens, sessions } from '#lib/server/db/schema/index.ts';
import { addMessage } from '#lib/server/notifications/outbox.ts';
import { clear, refund, take, type Hit } from '#lib/server/rate-limits.ts';
import { hashPassword, passwordMatches } from '#lib/server/password-hash.ts';
import { createSession, deleteSession, type NewSession } from './sessions.ts';
import { hashToken, newToken } from '#lib/server/tokens.ts';

/** How long a link to confirm an address works. */
const linkLife = 24 * 60 * 60_000;
/** How long a link to choose a new password works. */
const resetLinkLife = 60 * 60_000;

type Purpose = 'verify_email' | 'reset_password';

/** Who is asking, and in which store. */
export type Visit = {
	storeId: string;
	/** The store's main address, such as `https://shop.example`, for links in emails. */
	origin: string;
	locale: 'sv' | 'en';
	ip: string;
	now: Date;
};

export type TooMany = { status: 'too-many'; retryAt: Date };

const tooMany = (retryAt: Date): TooMany => ({ status: 'too-many', retryAt });

const tenant = sql`current_setting('app.tenant_id')::uuid`;

export function createFlows(withTenant: WithTenant) {
	/**
	 * Counts an email that is about to be sent. `send`: within the limits. `keep`: the address has
	 * had enough, so the answer is as usual but nothing is sent or changed.
	 */
	async function countEmail(visit: Visit, email: string): Promise<'send' | 'keep' | TooMany> {
		const { storeId, ip, now } = visit;
		const byIp = await take(withTenant, storeId, [{ limit: 'emailByIp', who: [ip] }], now);
		if (byIp) return tooMany(byIp);
		const hit: Hit = { limit: 'emailByAddress', who: [email] };
		return (await take(withTenant, storeId, [hit], now)) ? 'keep' : 'send';
	}

	/** A new token for the account; older ones for the same purpose stop working. */
	async function newLinkToken(tx: TenantTx, accountId: string, purpose: Purpose, expiresAt: Date) {
		await tx
			.delete(accountTokens)
			.where(and(eq(accountTokens.accountId, accountId), eq(accountTokens.purpose, purpose)));
		const token = newToken();
		await tx
			.insert(accountTokens)
			.values({ tenantId: tenant, accountId, purpose, tokenHash: hashToken(token), expiresAt });
		return token;
	}

	/** A new link to confirm the address. */
	async function sendLink(tx: TenantTx, visit: Visit, accountId: string, email: string) {
		const expiresAt = new Date(visit.now.getTime() + linkLife);
		const token = await newLinkToken(tx, accountId, 'verify_email', expiresAt);
		await addMessage(tx, {
			template: 'confirm-address',
			recipient: email,
			payload: { link: `${visit.origin}/verify-email?token=${token}` },
			locale: visit.locale
		});
	}

	const sendAlreadyRegistered = (tx: TenantTx, visit: Visit, email: string) =>
		addMessage(tx, {
			template: 'already-registered',
			recipient: email,
			payload: { link: `${visit.origin}/login` },
			locale: visit.locale
		});

	/** The account with this email, locked until the transaction ends. */
	async function lockAccount(tx: TenantTx, email: string) {
		const [account] = await tx
			.select()
			.from(accounts)
			.where(eq(accounts.email, email))
			.for('update');
		return account;
	}

	/** For an email that is already normalised and a password that meets the rules. */
	async function register(
		visit: Visit,
		{ email, password }: { email: string; password: string }
	): Promise<{ status: 'ok' } | TooMany> {
		const counted = await countEmail(visit, email);
		if (typeof counted !== 'string') return counted;
		const passwordHash = await hashPassword(password);
		if (counted === 'keep') return { status: 'ok' };

		await withTenant(visit.storeId, async (tx) => {
			const [added] = await tx
				.insert(accounts)
				.values({ tenantId: tenant, email, passwordHash, createdAt: visit.now })
				.onConflictDoNothing()
				.returning({ id: accounts.id });
			if (added) return sendLink(tx, visit, added.id, email);

			const account = await lockAccount(tx, email);
			if (account.emailVerifiedAt) return sendAlreadyRegistered(tx, visit, email);
			// Not confirmed, so the last one to register decides the password.
			await tx
				.update(accounts)
				.set({ passwordHash, createdAt: visit.now })
				.where(eq(accounts.id, account.id));
			await sendLink(tx, visit, account.id, email);
		});
		return { status: 'ok' };
	}

	/** Sends a new link, or says by email that there already is an account. */
	async function newLink(visit: Visit, email: string): Promise<{ status: 'ok' } | TooMany> {
		const counted = await countEmail(visit, email);
		if (typeof counted !== 'string') return counted;
		if (counted === 'send') {
			await withTenant(visit.storeId, async (tx) => {
				const account = await lockAccount(tx, email);
				if (!account) return;
				if (account.emailVerifiedAt) await sendAlreadyRegistered(tx, visit, email);
				else await sendLink(tx, visit, account.id, email);
			});
		}
		return { status: 'ok' };
	}

	/** Sends a link to choose a new password, if the address has an account with one. */
	async function requestReset(visit: Visit, email: string): Promise<{ status: 'ok' } | TooMany> {
		const counted = await countEmail(visit, email);
		if (typeof counted !== 'string') return counted;
		if (counted === 'send') {
			await withTenant(visit.storeId, async (tx) => {
				const account = await lockAccount(tx, email);
				if (!account?.passwordHash) return;
				const expiresAt = new Date(visit.now.getTime() + resetLinkLife);
				const token = await newLinkToken(tx, account.id, 'reset_password', expiresAt);
				await addMessage(tx, {
					template: 'reset-password',
					recipient: email,
					payload: { link: `${visit.origin}/reset-password?token=${token}` },
					locale: visit.locale
				});
			});
		}
		return { status: 'ok' };
	}

	const passwordHits = (visit: Visit, email: string): Hit[] => [
		{ limit: 'passwordByAccount', who: [email, visit.ip] },
		{ limit: 'passwordByIp', who: [visit.ip] }
	];

	/** A new session; the one the browser had until now ends. */
	async function startSession(
		tx: TenantTx,
		account: { id: string; role: Role },
		remember: boolean,
		now: Date,
		previous: string | undefined
	) {
		if (previous) await deleteSession(tx, previous);
		return createSession(tx, account, remember, now);
	}

	async function signIn(
		visit: Visit,
		input: { email: string; password: string; remember: boolean },
		previous?: string
	): Promise<
		| { status: 'ok'; session: NewSession; accountId: string }
		| { status: 'wrong' | 'unconfirmed' }
		| TooMany
	> {
		const { storeId, now } = visit;
		const hits = passwordHits(visit, input.email);
		const retryAt = await take(withTenant, storeId, hits, now);
		if (retryAt) return tooMany(retryAt);

		const [account] = await withTenant(storeId, (tx) =>
			tx.select().from(accounts).where(eq(accounts.email, input.email))
		);
		if (!(await passwordMatches(account?.passwordHash, input.password))) return { status: 'wrong' };
		await refund(withTenant, storeId, hits);

		if (!account.emailVerifiedAt) {
			const sent = await newLink(visit, input.email);
			return sent.status === 'ok' ? { status: 'unconfirmed' } : sent;
		}
		return withTenant(storeId, async (tx) => {
			// The password may have been changed since it was checked. The lock holds a reset back
			// until the session is made, and the reset then ends it.
			const [unchanged] = await tx
				.select({ role: accounts.role })
				.from(accounts)
				.where(and(eq(accounts.id, account.id), eq(accounts.passwordHash, account.passwordHash!)))
				.for('share');
			if (!unchanged) return { status: 'wrong' as const };
			const signedIn = { id: account.id, role: unchanged.role as Role };
			return {
				status: 'ok' as const,
				accountId: account.id,
				session: await startSession(tx, signedIn, input.remember, now, previous)
			};
		});
	}

	/** The account a link is for, if the link still works. Changes nothing. */
	async function findLink(storeId: string, purpose: Purpose, token: string, now: Date) {
		const [found] = await withTenant(storeId, (tx) =>
			tx
				.select({
					tokenId: accountTokens.id,
					accountId: accounts.id,
					email: accounts.email,
					passwordHash: accounts.passwordHash,
					role: accounts.role
				})
				.from(accountTokens)
				.innerJoin(accounts, eq(accounts.id, accountTokens.accountId))
				.where(
					and(
						eq(accountTokens.tokenHash, hashToken(token)),
						eq(accountTokens.purpose, purpose),
						isNull(accountTokens.usedAt),
						gt(accountTokens.expiresAt, now)
					)
				)
		);
		return found;
	}

	/** Confirms the address and signs in, if the password is the one chosen at registration. */
	async function confirm(
		visit: Visit,
		input: { token: string; password: string },
		previous?: string
	): Promise<
		| { status: 'ok'; session: NewSession; accountId: string }
		| { status: 'wrong' | 'bad-link' }
		| TooMany
	> {
		const { storeId, now } = visit;
		const link = await findLink(storeId, 'verify_email', input.token, now);
		const hits: Hit[] = link
			? passwordHits(visit, link.email)
			: [{ limit: 'passwordByIp', who: [visit.ip] }];
		const retryAt = await take(withTenant, storeId, hits, now);
		if (retryAt) return tooMany(retryAt);
		if (!link) return { status: 'bad-link' };
		if (!(await passwordMatches(link.passwordHash, input.password))) return { status: 'wrong' };
		await refund(withTenant, storeId, hits);

		return withTenant(storeId, async (tx) => {
			// The account before the link, as register and newLink do, or the two could wait for
			// each other.
			await tx
				.select({ id: accounts.id })
				.from(accounts)
				.where(eq(accounts.id, link.accountId))
				.for('update');
			// Fails if the link was used or replaced since it was read: it works once.
			const used = await tx
				.update(accountTokens)
				.set({ usedAt: now })
				.where(and(eq(accountTokens.id, link.tokenId), isNull(accountTokens.usedAt)))
				.returning({ id: accountTokens.id });
			if (!used.length) return { status: 'bad-link' as const };
			await tx
				.update(accounts)
				.set({ emailVerifiedAt: now, lastActiveAt: now })
				.where(eq(accounts.id, link.accountId));
			const account = { id: link.accountId, role: link.role as Role };
			return {
				status: 'ok' as const,
				accountId: link.accountId,
				session: await startSession(tx, account, false, now, previous)
			};
		});
	}

	/** Changes the password of the account a reset link is for. Signs nobody in. */
	async function resetPassword(
		visit: Visit,
		input: { token: string; password: string }
	): Promise<{ status: 'ok'; accountId: string } | { status: 'bad-link' } | TooMany> {
		const { storeId, now } = visit;
		const link = await findLink(storeId, 'reset_password', input.token, now);
		if (!link) {
			// Counted like a wrong password, and without the cost of a hash.
			const hit: Hit = { limit: 'passwordByIp', who: [visit.ip] };
			const retryAt = await take(withTenant, storeId, [hit], now);
			return retryAt ? tooMany(retryAt) : { status: 'bad-link' };
		}
		const passwordHash = await hashPassword(input.password);

		const changed = await withTenant(storeId, async (tx) => {
			// The account before the link, as everywhere else.
			await tx
				.select({ id: accounts.id })
				.from(accounts)
				.where(eq(accounts.id, link.accountId))
				.for('update');
			const used = await tx
				.update(accountTokens)
				.set({ usedAt: now })
				.where(and(eq(accountTokens.id, link.tokenId), isNull(accountTokens.usedAt)))
				.returning({ id: accountTokens.id });
			if (!used.length) return false;
			await tx
				.update(accounts)
				.set({
					passwordHash,
					// The link proves the address.
					emailVerifiedAt: sql`coalesce(${accounts.emailVerifiedAt}, ${now.toISOString()}::timestamptz)`
				})
				.where(eq(accounts.id, link.accountId));
			await tx.delete(sessions).where(eq(sessions.accountId, link.accountId));
			await tx
				.delete(accountTokens)
				.where(
					and(
						eq(accountTokens.accountId, link.accountId),
						inArray(accountTokens.purpose, ['verify_email', 'reset_password']),
						ne(accountTokens.id, link.tokenId)
					)
				);
			return true;
		});
		if (!changed) return { status: 'bad-link' };

		// Someone who tried too often can sign in right away.
		const [byAccount] = passwordHits(visit, link.email);
		await clear(withTenant, storeId, byAccount);
		return { status: 'ok', accountId: link.accountId };
	}

	/** The signed-in account, or nothing if it is gone. */
	async function accountById(storeId: string, accountId: string) {
		const [account] = await withTenant(storeId, (tx) =>
			tx
				.select({ email: accounts.email, passwordHash: accounts.passwordHash })
				.from(accounts)
				.where(eq(accounts.id, accountId))
		);
		return account;
	}

	/**
	 * Checks the password of someone who is signed in, within the limits of signing in. Gives the
	 * hash it was checked against.
	 */
	async function checkPassword(
		visit: Visit,
		accountId: string,
		password: string
	): Promise<{ status: 'ok'; passwordHash: string } | { status: 'wrong' } | TooMany> {
		const { storeId, now } = visit;
		const account = await accountById(storeId, accountId);
		if (!account?.passwordHash) return { status: 'wrong' };
		const hits = passwordHits(visit, account.email);
		const retryAt = await take(withTenant, storeId, hits, now);
		if (retryAt) return tooMany(retryAt);
		if (!(await passwordMatches(account.passwordHash, password))) return { status: 'wrong' };
		await refund(withTenant, storeId, hits);
		return { status: 'ok', passwordHash: account.passwordHash };
	}

	/** True if the account still has this password; it is then locked until the end. */
	async function lockIfUnchanged(tx: TenantTx, accountId: string, passwordHash: string) {
		const [account] = await tx
			.select({ role: accounts.role })
			.from(accounts)
			.where(and(eq(accounts.id, accountId), eq(accounts.passwordHash, passwordHash)))
			.for('update');
		return account;
	}

	/** A new password for someone signed in. The session `keep` stays; all others end. */
	async function changePassword(
		visit: Visit,
		input: { accountId: string; current: string; password: string },
		keep: string
	): Promise<{ status: 'ok' | 'wrong' } | TooMany> {
		const checked = await checkPassword(visit, input.accountId, input.current);
		if (checked.status !== 'ok') return checked;
		const passwordHash = await hashPassword(input.password);

		return withTenant(visit.storeId, async (tx) => {
			if (!(await lockIfUnchanged(tx, input.accountId, checked.passwordHash))) {
				return { status: 'wrong' as const };
			}
			await tx.update(accounts).set({ passwordHash }).where(eq(accounts.id, input.accountId));
			await tx
				.delete(sessions)
				.where(
					and(eq(sessions.accountId, input.accountId), ne(sessions.tokenHash, hashToken(keep)))
				);
			await tx
				.delete(accountTokens)
				.where(
					and(
						eq(accountTokens.accountId, input.accountId),
						eq(accountTokens.purpose, 'reset_password')
					)
				);
			return { status: 'ok' as const };
		});
	}

	/**
	 * Deletes a customer's account; its sessions, links and addresses go with it. `staff`: the
	 * account has another role, which an owner removes first.
	 */
	async function deleteAccount(
		visit: Visit,
		input: { accountId: string; password: string }
	): Promise<{ status: 'ok' | 'wrong' | 'staff' } | TooMany> {
		const checked = await checkPassword(visit, input.accountId, input.password);
		if (checked.status !== 'ok') return checked;

		return withTenant(visit.storeId, async (tx) => {
			const account = await lockIfUnchanged(tx, input.accountId, checked.passwordHash);
			if (!account) return { status: 'wrong' as const };
			// Read here, locked: the role may have changed since the page was shown.
			if (account.role !== 'customer') return { status: 'staff' as const };
			await tx.delete(accounts).where(eq(accounts.id, input.accountId));
			return { status: 'ok' as const };
		});
	}

	const linkWorks = async (storeId: string, token: string, now: Date) =>
		!!(await findLink(storeId, 'verify_email', token, now));
	const resetLinkWorks = async (storeId: string, token: string, now: Date) =>
		!!(await findLink(storeId, 'reset_password', token, now));

	const signOut = (storeId: string, token: string) =>
		withTenant(storeId, (tx) => deleteSession(tx, token));

	return {
		register,
		newLink,
		requestReset,
		signIn,
		signOut,
		confirm,
		resetPassword,
		linkWorks,
		resetLinkWorks,
		changePassword,
		deleteAccount
	};
}
