// The accounts module: accounts, sessions and the links sent to them.
import { withTenant } from '#lib/server/db/index.ts';
import { createFlows } from './flows.ts';
import { createStaffFlows } from './staff.ts';

export { cleanUp, type StoreForWarnings } from './clean-up.ts';
export type { TooMany, Visit } from './flows.ts';
export {
	changeRole,
	removeStaff,
	staffList,
	withdrawInvite,
	type InviteOutcome,
	type OwnerInviteOutcome,
	type OwnerState,
	type StaffChange,
	type StaffRole
} from './staff.ts';
export const { invite, resendInvite, inviteOwner, ownerState, findInvite, acceptInvite } =
	createStaffFlows(withTenant);
export { findSession, type NewSession } from './sessions.ts';
export { headerAccount, lockAccount, profileOf, saveDetails, type Profile } from './profile.ts';
export {
	addAddress,
	addDefaultAddress,
	changeAddress,
	deleteAddress,
	findAddress,
	listAddresses,
	makeDefault,
	saveAddress,
	type Address
} from './addresses.ts';

export const {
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
} = createFlows(withTenant);
