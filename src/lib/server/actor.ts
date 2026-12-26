// Who is acting. Module functions that change data check the role themselves, whatever the page
// did before (docs/architecture.md).
import type { Role } from '#lib/domain/account.ts';

export type Actor = { role: Role };

export function onlyStaff({ role }: Actor) {
	if (role !== 'staff' && role !== 'owner') throw new Error('Only staff may do this');
}

export function onlyOwner({ role }: Actor) {
	if (role !== 'owner') throw new Error('Only an owner may do this');
}

/** A signed-in platform admin, who makes stores and invites their first owner. */
export type PlatformActor = { adminId: string };

export function onlyPlatformAdmin(admin: PlatformActor | undefined) {
	if (!admin?.adminId) throw new Error('Only a platform admin may do this');
}
