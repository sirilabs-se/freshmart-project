// The tenancy module: stores, domains, settings, branches and delivery areas.
import { readPlatform, withTenant } from '#lib/server/db/index.ts';
import { createFindStore } from './find-store.ts';

export { contentPage, contentPageList } from './content-pages.ts';
export { defaultBranch, deliversTo, type Branch } from './branches.ts';
export { jobStore } from './job-store.ts';
export { createStoreRows, type StoreRows } from './new-store.ts';
export { listStores, messageStore } from './message-store.ts';
export { nextOrderNumber } from './order-number.ts';
export {
	brandSettings,
	deliverySettings,
	saveBrand,
	saveDelivery,
	saveStoreDetails,
	storeDetails,
	usedBrandKeys
} from './store-admin.ts';
export { pageOverview, pageText, removePage, savePage, type PageState } from './page-admin.ts';
export { storeSettings, type StoreSettings } from './settings.ts';
export type { Store } from './find-store.ts';
export { hostPlace, isPlatformName, mainHostname, normalizeHostname } from './hostname.ts';

/** The store for a hostname, or null. Answers are kept for 60 seconds, "not found" included. */
export const findStore = createFindStore({ readPlatform, withTenant });

/** After the name or the language is saved. */
export const forgetStore = (storeId: string) => findStore.forget(storeId);

/** After a store is made, so that its address works at once. */
export const forgetMissingStores = () => findStore.forgetMissing();
