// The details of a signed-in account. Every function takes the account of the session, never one
// named by the request.
import { eq } from 'drizzle-orm';
import { normalizedPhone, type Details, type Role } from '#lib/domain/account.ts';
import type { TenantTx } from '#lib/server/db/tenant.ts';
import { accounts } from '#lib/server/db/schema/index.ts';

export type Profile = {
	email: string;
	firstName: string | null;
	lastName: string | null;
	phone: string | null;
	role: Role;
};

export async function profileOf(tx: TenantTx, accountId: string): Promise<Profile | null> {
	const [found] = await tx
		.select({
			email: accounts.email,
			firstName: accounts.firstName,
			lastName: accounts.lastName,
			phone: accounts.phone,
			role: accounts.role
		})
		.from(accounts)
		.where(eq(accounts.id, accountId));
	return found ? { ...found, role: found.role as Role } : null;
}

/** What the header shows about who is signed in. */
export async function headerAccount(tx: TenantTx, accountId: string) {
	const found = await profileOf(tx, accountId);
	if (!found) return null;
	const name = [found.firstName, found.lastName].filter(Boolean).join(' ');
	return { email: found.email, name: name || null };
}

/** For details that meet the rules. */
export async function saveDetails(tx: TenantTx, accountId: string, details: Details) {
	await tx
		.update(accounts)
		.set({
			firstName: details.firstName.trim(),
			lastName: details.lastName.trim(),
			phone: normalizedPhone(details.phone)
		})
		.where(eq(accounts.id, accountId));
}
