// A new store's rows: the store, its settings and its one branch. It works inside the platform's
// transaction, where row-level security filters nothing: every row names its store.
import { eq } from 'drizzle-orm';
import { orderPrefix } from '#lib/domain/store-form.ts';
import { onlyPlatformAdmin, type PlatformActor } from '#lib/server/actor.ts';
import type { PlatformTx } from '#lib/server/db/with-platform.ts';
import { branches, tenants, tenantSettings } from '#lib/server/db/schema/index.ts';

/** A new store's delivery fee. It has no free delivery limit and no delivery areas. */
const deliveryFeeOre = 4900;

export type StoreRows = {
	/** Made for the form, so that sending it twice makes one store. */
	id: string;
	/** For a name and a slug that meet the rules. */
	name: string;
	slug: string;
	locale: 'sv' | 'en';
};

/** `already`: this form has made its store. */
export async function createStoreRows(
	tx: PlatformTx,
	admin: PlatformActor,
	store: StoreRows
): Promise<'created' | 'already' | 'slug-taken'> {
	onlyPlatformAdmin(admin);
	const { id, name, slug, locale } = store;
	// Waits for another that is making the same slug or id at this moment.
	const made = await tx
		.insert(tenants)
		.values({ id, slug, name })
		.onConflictDoNothing()
		.returning({ id: tenants.id });
	if (!made.length) {
		const [same] = await tx.select({ id: tenants.id }).from(tenants).where(eq(tenants.id, id));
		return same ? 'already' : 'slug-taken';
	}
	await tx
		.insert(tenantSettings)
		.values({ tenantId: id, defaultLocale: locale, orderPrefix: orderPrefix(slug) });
	await tx.insert(branches).values({ tenantId: id, name, isDefault: true, deliveryFeeOre });
	return 'created';
}
