// Sign-in to platform admin. A session lasts 12 hours and is not extended.
import { and, eq, gt, lt } from 'drizzle-orm';
import { expiredKeptMs, platformSessionLifeMs } from '#lib/domain/retention.ts';
import { platformAdmins, platformSessions } from '#lib/server/db/schema/index.ts';
import type { WithPlatform } from '#lib/server/db/with-platform.ts';
import { passwordMatches } from '#lib/server/password-hash.ts';
import { refundIn, takeIn, type Hit } from '#lib/server/rate-limits.ts';
import { hashToken, newToken } from '#lib/server/tokens.ts';

/** Who is signed in to platform admin. */
export type PlatformAdmin = { adminId: string };

export type SignIn =
	| { status: 'ok'; token: string; maxAge: number }
	| { status: 'wrong' }
	| { status: 'too-many'; retryAt: Date };

/** Counted apart from every store's tries. */
const scope = 'platform';

export function createSessions(withPlatform: WithPlatform) {
	async function signIn(
		input: { email: string; password: string; ip: string; now: Date },
		previous?: string
	): Promise<SignIn> {
		const { email, password, ip, now } = input;
		const hits: Hit[] = [
			{ limit: 'passwordByAccount', who: [email, ip] },
			{ limit: 'passwordByIp', who: [ip] }
		];
		const retryAt = await takeIn(withPlatform, scope, hits, now);
		if (retryAt) return { status: 'too-many', retryAt };

		const [admin] = await withPlatform((tx) =>
			tx.select().from(platformAdmins).where(eq(platformAdmins.email, email))
		);
		if (!(await passwordMatches(admin?.passwordHash, password))) return { status: 'wrong' };
		await refundIn(withPlatform, scope, hits);

		return withPlatform(async (tx) => {
			// The password may have been changed since it was checked.
			const [unchanged] = await tx
				.select({ id: platformAdmins.id })
				.from(platformAdmins)
				.where(
					and(eq(platformAdmins.id, admin.id), eq(platformAdmins.passwordHash, admin.passwordHash))
				)
				.for('share');
			if (!unchanged) return { status: 'wrong' as const };
			if (previous)
				await tx
					.delete(platformSessions)
					.where(eq(platformSessions.tokenHash, hashToken(previous)));
			const token = newToken();
			await tx.insert(platformSessions).values({
				adminId: admin.id,
				tokenHash: hashToken(token),
				expiresAt: new Date(now.getTime() + platformSessionLifeMs)
			});
			return { status: 'ok' as const, token, maxAge: platformSessionLifeMs / 1000 };
		});
	}

	/** The admin of a cookie, or null if there is no session that still runs. */
	async function findSession(token: string, now: Date): Promise<PlatformAdmin | null> {
		const [found] = await withPlatform((tx) =>
			tx
				.select({ adminId: platformSessions.adminId })
				.from(platformSessions)
				.where(
					and(eq(platformSessions.tokenHash, hashToken(token)), gt(platformSessions.expiresAt, now))
				)
		);
		return found ?? null;
	}

	async function signOut(token: string): Promise<void> {
		await withPlatform((tx) =>
			tx.delete(platformSessions).where(eq(platformSessions.tokenHash, hashToken(token)))
		);
	}

	/** For the nightly job: sessions that ended. */
	async function cleanUp(now: Date): Promise<void> {
		const before = new Date(now.getTime() - expiredKeptMs);
		await withPlatform((tx) =>
			tx.delete(platformSessions).where(lt(platformSessions.expiresAt, before))
		);
	}

	return { signIn, findSession, signOut, cleanUp };
}
