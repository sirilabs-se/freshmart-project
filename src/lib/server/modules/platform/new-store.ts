// Makes a store (TEN-1): everything in one transaction, or nothing. Each module writes its own rows.
import type { WithPlatform } from '#lib/server/db/with-platform.ts';
import type { PlatformAdmin } from './sessions.ts';

/**
 * The other modules, loaded at first use: `npm run platform:admin` loads this module with plain
 * Node, and theirs need SvelteKit.
 */
async function load() {
	const [tenancy, catalogue] = await Promise.all([
		import('#lib/server/modules/tenancy/index.ts'),
		import('#lib/server/modules/catalogue/index.ts')
	]);
	return {
		createStoreRows: tenancy.createStoreRows,
		addStartingCategories: catalogue.addStartingCategories,
		forgetMissingStores: tenancy.forgetMissingStores
	};
}

export type NewStore = { id: string; name: string; slug: string; locale: 'sv' | 'en' };

export function createStoreMaker(withPlatform: WithPlatform, modules = load) {
	return async function createStore(
		admin: PlatformAdmin,
		store: NewStore
	): Promise<{ status: 'created' | 'already' | 'slug-taken' }> {
		if (!admin?.adminId) throw new Error('Only a platform admin may make a store');
		const { createStoreRows, addStartingCategories, forgetMissingStores } = await modules();
		const status = await withPlatform(async (tx) => {
			const rows = await createStoreRows(tx, admin, store);
			if (rows === 'created') await addStartingCategories(tx, admin, store.id, store.locale);
			return rows;
		});
		// The address may have been asked for just before, and "not found" is kept for a while.
		if (status !== 'slug-taken') forgetMissingStores();
		return { status };
	};
}
