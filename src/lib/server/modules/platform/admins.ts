// Who may use platform admin. Made and given a new password by `npm run platform:admin`.
import { eq } from 'drizzle-orm';
import { newPasswordProblems, type Problem } from '#lib/domain/account.ts';
import { normalizedEmail } from '#lib/server/account-input.ts';
import { platformAdmins, platformSessions } from '#lib/server/db/schema/index.ts';
import type { PlatformTx } from '#lib/server/db/with-platform.ts';
import { hashPassword } from '#lib/server/password-hash.ts';

export async function adminExists(tx: PlatformTx, email: string): Promise<boolean> {
	const [found] = await tx
		.select({ id: platformAdmins.id })
		.from(platformAdmins)
		.where(eq(platformAdmins.email, normalizedEmail(email) ?? ''));
	return !!found;
}

export type SaveAdmin =
	| { status: 'created' | 'password-changed' }
	| { status: 'bad-email' }
	| { status: 'bad-password'; problem: Problem };

/** Makes an admin, or gives one a new password and ends their sessions. */
export async function saveAdmin(
	tx: PlatformTx,
	input: { email: string; password: string; confirmPassword: string }
): Promise<SaveAdmin> {
	const email = normalizedEmail(input.email);
	if (!email) return { status: 'bad-email' };
	const problems = newPasswordProblems(input);
	const problem = problems.password ?? problems.confirmPassword;
	if (problem) return { status: 'bad-password', problem };

	const passwordHash = await hashPassword(input.password);
	const [made] = await tx
		.insert(platformAdmins)
		.values({ email, passwordHash })
		.onConflictDoNothing()
		.returning({ id: platformAdmins.id });
	if (made) return { status: 'created' };
	// The row is locked before its sessions, as at sign-in, so none is made in between.
	const [changed] = await tx
		.update(platformAdmins)
		.set({ passwordHash })
		.where(eq(platformAdmins.email, email))
		.returning({ id: platformAdmins.id });
	await tx.delete(platformSessions).where(eq(platformSessions.adminId, changed.id));
	return { status: 'password-changed' };
}
