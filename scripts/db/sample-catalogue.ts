// Adds a sample store's categories and products, or puts their sample values back. Products are
// found by slug, so ids stay. Their price history is replaced, so that offers always run now:
// it is the only thing that is deleted, and only for the sample products.
import { readdirSync } from 'node:fs';
import { inArray } from 'drizzle-orm';
import type { NodePgTransaction } from 'drizzle-orm/node-postgres';
import type { ExtractTablesWithRelations } from 'drizzle-orm';
import {
	pricePeriods,
	shopDate,
	startOfShopDay,
	type PriceSetting
} from '../../src/lib/domain/prices.ts';
import { branchProducts, categories, priceHistory, products } from '#lib/server/db/schema/index.ts';
import type { SampleCatalogue } from './sample-data/catalogue.ts';

type Tx = NodePgTransaction<
	Record<string, never>,
	ExtractTablesWithRelations<Record<string, never>>
>;

/** The drawings in static/sample/, by the name of their file. */
const drawings = new Set(readdirSync('static/sample'));
const sampleImage = (name: string | undefined) =>
	name && drawings.has(`${name}.svg`) ? `sample/${name}.svg` : null;

/** Offers run from this many days before today to this many days after. */
const offerDays = { before: 7, after: 21 };
const historyDays = 90;

export async function addSampleCatalogue(
	tx: Tx,
	store: { tenantId: string; branchId: string },
	catalogue: SampleCatalogue,
	now: Temporal.Instant
) {
	const { tenantId, branchId } = store;
	const today = shopDate(now);

	const categoryIds = new Map<string, string>();
	for (const [index, category] of catalogue.categories.entries()) {
		const { picture, ...fields } = category;
		const values = { ...fields, sortOrder: index, imageKey: sampleImage(picture) };
		const [row] = await tx
			.insert(categories)
			.values({ tenantId, ...values })
			.onConflictDoUpdate({ target: [categories.tenantId, categories.slug], set: values })
			.returning({ id: categories.id });
		categoryIds.set(category.slug, row.id);
	}

	const prices: { id: string; setting: PriceSetting }[] = [];
	for (const sample of catalogue.products) {
		const values = {
			slug: sample.slug,
			categoryId: categoryIds.get(sample.category)!,
			name: sample.name,
			type: sample.type,
			description: sample.description,
			storage: sample.storage,
			ingredients: sample.ingredients ?? null,
			allergens: sample.allergens ?? null,
			originCountry: sample.originCountry ?? null,
			isOrganic: sample.isOrganic ?? false,
			isFeatured: sample.isFeatured ?? false,
			// Food without a list of ingredients is a single ingredient, unless it is still a draft.
			isSingleIngredient: !sample.ingredients && !sample.vatClass && sample.status !== 'draft',
			netQuantity: sample.quantity[0],
			netUnit: sample.quantity[1],
			vatClass: sample.vatClass ?? 'food',
			imageKey: sampleImage(sample.picture ?? sample.slug),
			status: sample.status ?? 'active'
		};
		const [product] = await tx
			.insert(products)
			.values({ tenantId, ...values })
			.onConflictDoUpdate({ target: [products.tenantId, products.slug], set: values })
			.returning({ id: products.id });

		const offer =
			sample.wasOre === undefined
				? null
				: {
						priceOre: sample.priceOre,
						from: today.subtract({ days: offerDays.before }),
						to: today.add({ days: offerDays.after })
					};
		const setting: PriceSetting = { priceOre: sample.wasOre ?? sample.priceOre, offer };
		// The nightly job (task 4.7) works popularity out from the orders.
		const price = {
			priceOre: setting.priceOre,
			offerPriceOre: offer?.priceOre ?? null,
			offerFrom: offer?.from.toString() ?? null,
			offerTo: offer?.to.toString() ?? null,
			isAvailable: !sample.isOutOfStock,
			popularity: sample.popularity ?? 0
		};
		const [branchProduct] = await tx
			.insert(branchProducts)
			.values({ tenantId, branchId, productId: product.id, ...price })
			.onConflictDoUpdate({
				target: [branchProducts.tenantId, branchProducts.branchId, branchProducts.productId],
				set: price
			})
			.returning({ id: branchProducts.id });
		prices.push({ id: branchProduct.id, setting });
	}

	await tx.delete(priceHistory).where(
		inArray(
			priceHistory.branchProductId,
			prices.map((price) => price.id)
		)
	);
	// The history as if the offer had been set up 90 days ago.
	const from = startOfShopDay(today.subtract({ days: historyDays }));
	await tx.insert(priceHistory).values(
		prices.flatMap(({ id, setting }) =>
			pricePeriods(setting, from).map((period) => ({
				tenantId,
				branchProductId: id,
				priceOre: period.priceOre,
				validFrom: new Date(period.validFrom.epochMilliseconds),
				validTo: period.validTo && new Date(period.validTo.epochMilliseconds)
			}))
		)
	);
}
