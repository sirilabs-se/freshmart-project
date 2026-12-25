// The accounts module: accounts, sessions and the links sent to them.
import { withTenant } from '#lib/server/db/index.ts';
import { createFlows } from './flows.ts';

export { cleanUp, type StoreForWarnings } from './clean-up.ts';
export type { TooMany, Visit } from './flows.ts';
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
