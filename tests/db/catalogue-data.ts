// Categories and products for tests, added as fm_platform to a store from addStore().
import { drizzle } from 'drizzle-orm/node-postgres';
import type pg from 'pg';
import { pricePeriods, startOfShopDay, type PriceSetting } from '../../src/lib/domain/prices.ts';
import { branchProducts, categories, priceHistory, products } from '#lib/server/db/schema/index.ts';
import type { TestStore } from './stores.ts';

export async function addCategory(
	platform: pg.Pool,
	store: TestStore,
	values: { slug: string; name: string; sortOrder?: number }
): Promise<string> {
	const [row] = await drizzle(platform)
		.insert(categories)
		.values({ tenantId: store.tenantId, ...values })
		.returning();
	return row.id;
}

type NewProduct = Partial<typeof products.$inferInsert> & { slug: string; categoryId: string };

/**
 * Adds an active food product of 500 g with a price of 20 SEK in the store's branch, unless other
 * values are given. With `historyFrom`, its price history is written from that day.
 */
export async function addProduct(
	platform: pg.Pool,
	store: TestStore,
	values: NewProduct,
	price: PriceSetting = { priceOre: 2000, offer: null },
	options: { isAvailable?: boolean; historyFrom?: string } = {}
) {
	const db = drizzle(platform);
	const tenantId = store.tenantId;
	const [product] = await db
		.insert(products)
		.values({
			tenantId,
			name: values.slug,
			vatClass: 'food',
			status: 'active',
			netQuantity: 500,
			netUnit: 'g',
			allergens: [],
			isSingleIngredient: true,
			...values
		})
		.returning();
	const [branchProduct] = await db
		.insert(branchProducts)
		.values({
			tenantId,
			branchId: store.branchId,
			productId: product.id,
			priceOre: price.priceOre,
			offerPriceOre: price.offer?.priceOre,
			offerFrom: price.offer?.from.toString(),
			offerTo: price.offer?.to.toString(),
			isAvailable: options.isAvailable ?? true
		})
		.returning();
	if (options.historyFrom) {
		const from = startOfShopDay(Temporal.PlainDate.from(options.historyFrom));
		await db.insert(priceHistory).values(
			pricePeriods(price, from).map((period) => ({
				tenantId,
				branchProductId: branchProduct.id,
				priceOre: period.priceOre,
				validFrom: new Date(period.validFrom.epochMilliseconds),
				validTo: period.validTo && new Date(period.validTo.epochMilliseconds)
			}))
		);
	}
	return { productId: product.id, branchProductId: branchProduct.id };
}
