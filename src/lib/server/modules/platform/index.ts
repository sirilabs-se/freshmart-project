// The platform module: platform admins, their sessions and the list of every store. It works as
// fm_platform, which sees every store (lib/server/db/with-platform.ts).
import { withPlatform } from '#lib/server/db/with-platform.ts';
import { createSessions } from './sessions.ts';
import { createStoreList } from './stores.ts';

export { adminExists, saveAdmin, type SaveAdmin } from './admins.ts';
export type { PlatformAdmin, SignIn } from './sessions.ts';
export type { StoreRow } from './stores.ts';

export const { signIn, findSession, signOut, cleanUp } = createSessions(withPlatform);
export const stores = createStoreList(withPlatform);
