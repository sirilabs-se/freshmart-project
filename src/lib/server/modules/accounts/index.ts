// The accounts module: accounts, sessions and the links sent to them.
import { eq } from 'drizzle-orm';
import { withTenant, type TenantTx } from '#lib/server/db/index.ts';
import { accounts } from '#lib/server/db/schema/index.ts';
import { createFlows } from './flows.ts';

export { cleanUp } from './clean-up.ts';
export type { TooMany, Visit } from './flows.ts';
export { findSession, type NewSession } from './sessions.ts';

export const {
	register,
	newLink,
	requestReset,
	signIn,
	signOut,
	confirm,
	resetPassword,
	linkWorks,
	resetLinkWorks
} = createFlows(withTenant);

/** The email of a signed-in account, for the header. */
export async function accountEmail(tx: TenantTx, accountId: string): Promise<string | null> {
	const [found] = await tx
		.select({ email: accounts.email })
		.from(accounts)
		.where(eq(accounts.id, accountId));
	return found?.email ?? null;
}
