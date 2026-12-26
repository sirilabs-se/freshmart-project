// The categories a new store begins with, in its language. The owner renames or deletes them.
import { slugFrom } from '#lib/domain/slug.ts';
import { m } from '#lib/paraglide/messages.js';
import { onlyPlatformAdmin, type PlatformActor } from '#lib/server/actor.ts';
import type { PlatformTx } from '#lib/server/db/with-platform.ts';
import { categories } from '#lib/server/db/schema/index.ts';

const names = [
	m.category_start_produce,
	m.category_start_dairy,
	m.category_start_bread,
	m.category_start_meat,
	m.category_start_frozen,
	m.category_start_pantry,
	m.category_start_drinks,
	m.category_start_snacks
];

export async function addStartingCategories(
	tx: PlatformTx,
	admin: PlatformActor,
	tenantId: string,
	locale: 'sv' | 'en'
): Promise<void> {
	onlyPlatformAdmin(admin);
	await tx.insert(categories).values(
		names.map((text, sortOrder) => {
			const name = text({}, { locale });
			return { tenantId, name, slug: slugFrom(name), sortOrder: sortOrder + 1 };
		})
	);
}
