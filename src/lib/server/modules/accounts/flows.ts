// Register, sign in, confirm and ask for a new link. Each is made of short transactions with the
// slow password work between them, so these take `withTenant` and not a transaction.
//
// Nothing here may tell whether an email has an account: known and unknown addresses get the same
// answer, count against the same limits and cost a password check or hash alike.
import { and, eq, gt, isNull, sql } from 'drizzle-orm';
import type { Role } from '#lib/domain/account.ts';
import type { TenantTx, WithTenant } from '#lib/server/db/tenant.ts';
import { accounts, accountTokens } from '#lib/server/db/schema/index.ts';
import { addMessage } from '#lib/server/notifications/outbox.ts';
import { refund, take, type Hit } from '#lib/server/rate-limits.ts';
import { hashPassword, passwordMatches } from '#lib/server/password-hash.ts';
import { createSession, deleteSession, type NewSession } from './sessions.ts';
import { hashToken, newToken } from './tokens.ts';

/** How long a link to confirm an address works. */
const linkLife = 24 * 60 * 60_000;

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

	/** A new link to confirm the address; older ones stop working. */
	async function sendLink(tx: TenantTx, visit: Visit, accountId: string, email: string) {
		await tx
			.delete(accountTokens)
			.where(
				and(eq(accountTokens.accountId, accountId), eq(accountTokens.purpose, 'verify_email'))
			);
		const token = newToken();
		await tx.insert(accountTokens).values({
			tenantId: tenant,
			accountId,
			purpose: 'verify_email',
			tokenHash: hashToken(token),
			expiresAt: new Date(visit.now.getTime() + linkLife)
		});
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
		{ status: 'ok'; session: NewSession } | { status: 'wrong' | 'unconfirmed' } | TooMany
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
		const session = await withTenant(storeId, (tx) =>
			startSession(
				tx,
				{ id: account.id, role: account.role as Role },
				input.remember,
				now,
				previous
			)
		);
		return { status: 'ok', session };
	}

	/** The account a link is for, if the link still works. Changes nothing. */
	async function findLink(storeId: string, token: string, now: Date) {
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
						eq(accountTokens.purpose, 'verify_email'),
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
	): Promise<{ status: 'ok'; session: NewSession } | { status: 'wrong' | 'bad-link' } | TooMany> {
		const { storeId, now } = visit;
		const link = await findLink(storeId, input.token, now);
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
				session: await startSession(tx, account, false, now, previous)
			};
		});
	}

	const linkWorks = async (storeId: string, token: string, now: Date) =>
		!!(await findLink(storeId, token, now));

	const signOut = (storeId: string, token: string) =>
		withTenant(storeId, (tx) => deleteSession(tx, token));

	return { register, newLink, signIn, signOut, confirm, linkWorks };
}
