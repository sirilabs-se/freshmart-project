// The invite of a store's first owner, sent from platform admin. The link is to the store's own
// address, reached as platform admin was: the same protocol and, in development, port.
import type { RequestEvent } from '@sveltejs/kit';
import { describeError } from '#lib/server/error-log.ts';
import { inviteOwner, type OwnerInviteOutcome } from '#lib/server/modules/accounts/index.ts';
import type { PlatformAdmin, StoreInfo } from '#lib/server/modules/platform/index.ts';

export async function sendOwnerInvite(
	{ url, getClientAddress }: RequestEvent,
	admin: PlatformAdmin,
	store: StoreInfo,
	email: string
): Promise<OwnerInviteOutcome | { status: 'failed' }> {
	const origin = new URL(url.origin);
	origin.hostname = store.address;
	const visit = {
		storeId: store.id,
		origin: origin.origin,
		locale: store.locale,
		ip: getClientAddress(),
		now: new Date()
	};
	try {
		return await inviteOwner(admin, visit, email);
	} catch (error) {
		// The store stays, and its page offers to send it.
		console.error(`Invite of the owner of store ${store.id}: ${describeError(error)}`);
		return { status: 'failed' };
	}
}
