// Reads products with their prices. SQL only fetches rows; every price comes from domain/.
// The branch and the current moment are arguments. Each function makes at most two queries,
// however many products there are.
import { and, asc, eq, gt, ilike, inArray, isNotNull, isNull, or, type SQL } from 'drizzle-orm';
import type { AllergenCode } from '#lib/domain/allergens.ts';
import {
	comparisonPrice,
	currentPrice,
	offerToShow,
	shopDate,
	startOfShopDay,
	type NetUnit,
	type PricePeriod,
	type PriceSetting
} from '#lib/domain/prices.ts';
import { relatedProducts } from '#lib/domain/product-page.ts';
import type { VatClass } from '#lib/domain/vat.ts';
import { searchWords } from './search-text.ts';
import type { TenantTx } from '#lib/server/db/index.ts';
import { branchProducts, categories, priceHistory, products } from '#lib/server/db/schema/index.ts';

export type Product = {
	id: string;
	slug: string;
	name: string;
	category: { slug: string; name: string };
	type: string | null;
	description: string | null;
	storage: string | null;
	ingredients: string | null;
	/** Null: not stated. An empty list: contains no listed allergens. */
	allergens: AllergenCode[] | null;
	isSingleIngredient: boolean;
	originCountry: string | null;
	isOrganic: boolean;
	isFeatured: boolean;
	netQuantity: number;
	netUnit: NetUnit;
	vatClass: VatClass;
	imageKey: string | null;
	isAvailable: boolean;
	/** What the customer pays now. */
	priceOre: number;
	comparisonPrice: { amountOre: number; per: 'kg' | 'l' | 'piece' };
	/** Set only when there is an offer to show: the lowest price of the 30 days before it. */
	offer: { beforeOre: number } | null;
	/** Units ordered in the last 30 days, as the nightly job saved them. */
	popularity: number;
};

/** Which branch's prices, and at what moment. */
export type At = { branchId: string; now: Temporal.Instant };

export function productsInCategory(tx: TenantTx, categorySlug: string, at: At) {
	return read(tx, at, eq(categories.slug, categorySlug));
}

/** The collection "Organic". */
export function organicProducts(tx: TenantTx, at: At) {
	return read(tx, at, eq(products.isOrganic, true));
}

/** The collection "Weekly deals": only products shown as an offer. */
export async function weeklyDeals(tx: TenantTx, at: At) {
	const withOffer = await read(tx, at, isNotNull(branchProducts.offerPriceOre));
	return withOffer.filter((product) => product.offer);
}

/** What the start page shows: the featured products, and those on offer. */
export async function homeProducts(tx: TenantTx, at: At) {
	const found = await read(
		tx,
		at,
		or(
			eq(products.isFeatured, true),
			isNotNull(branchProducts.offerPriceOre),
			eq(products.isOrganic, true)
		)
	);
	return {
		featured: found.filter((product) => product.isFeatured),
		deals: found.filter((product) => product.offer),
		organic: found.filter((product) => product.isOrganic)
	};
}

/**
 * The products where every word of the text is in the name, type or category, by name. An empty
 * text finds every product.
 */
export function searchProducts(tx: TenantTx, text: string, at: At) {
	const words = searchWords(text).map((word) => {
		// %, _ and \ are ordinary characters in a search.
		const pattern = `%${word.replace(/[\\%_]/g, '\\$&')}%`;
		return or(
			ilike(products.name, pattern),
			ilike(products.type, pattern),
			ilike(categories.name, pattern)
		);
	});
	return read(tx, at, and(...words));
}

/** The active products among these, by name. */
export const productsByIds = (tx: TenantTx, ids: string[], at: At) =>
	ids.length ? read(tx, at, inArray(products.id, ids)) : Promise.resolve([]);

/** One active product, or null. */
export async function productBySlug(tx: TenantTx, slug: string, at: At): Promise<Product | null> {
	const [product] = await read(tx, at, eq(products.slug, slug));
	return product ?? null;
}

export type CartProduct = {
	id: string;
	name: string;
	/** Null when the product has no page any more. */
	slug: string | null;
	imageKey: string | null;
	netQuantity: number | null;
	netUnit: NetUnit | null;
	/** What one costs now, or null if it cannot be bought. */
	priceOre: number | null;
	vatClass: VatClass;
};

/**
 * The products of a cart, by id: those on sale with their price, and those that no longer are.
 * At most three queries.
 */
export async function cartProducts(
	tx: TenantTx,
	ids: string[],
	at: At
): Promise<Map<string, CartProduct>> {
	const found = new Map<string, CartProduct>();
	if (!ids.length) return found;
	for (const product of await read(tx, at, inArray(products.id, ids))) {
		const { id, name, slug, imageKey, netQuantity, netUnit, vatClass } = product;
		const priceOre = product.isAvailable ? product.priceOre : null;
		found.set(id, { id, name, slug, imageKey, netQuantity, netUnit, vatClass, priceOre });
	}
	const rest = ids.filter((id) => !found.has(id));
	if (rest.length) {
		for (const row of await tx.select().from(products).where(inArray(products.id, rest))) {
			const { id, name, imageKey, netQuantity } = row;
			const netUnit = row.netUnit as NetUnit | null;
			const vatClass = row.vatClass as VatClass;
			const about = { id, name, imageKey, netQuantity, netUnit, vatClass };
			found.set(id, { ...about, slug: null, priceOre: null });
		}
	}
	return found;
}

/** How slugs are written. Anything else in an address is no product. */
const slugs = /^[a-z0-9]+(-[a-z0-9]+)*$/;

/**
 * A product and up to 4 others from its category, or null. `locale` is the language the names
 * are sorted in.
 */
export async function productPage(tx: TenantTx, slug: string, at: At, locale: string) {
	// Also keeps a NUL character, which stops PostgreSQL, out of the query.
	if (!slugs.test(slug)) return null;
	const product = await productBySlug(tx, slug, at);
	if (!product) return null;
	const sameCategory = await productsInCategory(tx, product.category.slug, at);
	return { product, related: relatedProducts(sameCategory, product.id, locale) };
}

/** Active products that have a price in the branch, by name. */
async function read(tx: TenantTx, at: At, filter?: SQL): Promise<Product[]> {
	const rows = await tx
		.select({ product: products, price: branchProducts, category: categories })
		.from(products)
		.innerJoin(
			branchProducts,
			and(eq(branchProducts.productId, products.id), eq(branchProducts.branchId, at.branchId))
		)
		.innerJoin(categories, eq(categories.id, products.categoryId))
		.where(and(eq(products.status, 'active'), filter))
		.orderBy(asc(products.name), asc(products.id));

	const today = shopDate(at.now);
	const priced = rows.map(({ product, price, category }) => {
		const setting: PriceSetting = {
			priceOre: price.priceOre,
			offer:
				price.offerPriceOre !== null && price.offerFrom && price.offerTo
					? {
							priceOre: price.offerPriceOre,
							from: Temporal.PlainDate.from(price.offerFrom),
							to: Temporal.PlainDate.from(price.offerTo)
						}
					: null
		};
		return { product, price, category, setting, current: currentPrice(setting, today) };
	});

	const history = await historyBeforeOffers(
		tx,
		priced.filter((row) => row.current.isOffer)
	);

	return priced.map(({ product, price, category, setting, current }) => {
		const offer = offerToShow(setting, today, history.get(price.id) ?? []);
		// The database requires both for an active product.
		const netQuantity = product.netQuantity!;
		const netUnit = product.netUnit as NetUnit;
		return {
			id: product.id,
			slug: product.slug,
			name: product.name,
			category: { slug: category.slug, name: category.name },
			type: product.type,
			description: product.description,
			storage: product.storage,
			ingredients: product.ingredients,
			allergens: product.allergens as AllergenCode[] | null,
			isSingleIngredient: product.isSingleIngredient,
			originCountry: product.originCountry,
			isOrganic: product.isOrganic,
			isFeatured: product.isFeatured,
			netQuantity,
			netUnit,
			vatClass: product.vatClass as VatClass,
			imageKey: product.imageKey,
			isAvailable: price.isAvailable,
			priceOre: current.priceOre,
			comparisonPrice: comparisonPrice(current.priceOre, netQuantity, netUnit),
			offer: offer && { beforeOre: offer.beforeOre },
			popularity: price.popularity
		};
	});
}

/** The price history of the products on offer today, by branch product, in one query. */
async function historyBeforeOffers(
	tx: TenantTx,
	onOffer: { price: { id: string }; setting: PriceSetting }[]
): Promise<Map<string, PricePeriod[]>> {
	const history = new Map<string, PricePeriod[]>();
	if (onOffer.length === 0) return history;

	// Nothing older than the 30 days before the earliest offer can count.
	const [earliest] = onOffer
		.map((row) => row.setting.offer!.from)
		.sort((a, b) => Temporal.PlainDate.compare(a, b));
	const since = new Date(startOfShopDay(earliest.subtract({ days: 30 })).epochMilliseconds);

	const rows = await tx
		.select()
		.from(priceHistory)
		.where(
			and(
				inArray(
					priceHistory.branchProductId,
					onOffer.map((row) => row.price.id)
				),
				or(isNull(priceHistory.validTo), gt(priceHistory.validTo, since))
			)
		);
	for (const row of rows) {
		const periods = history.get(row.branchProductId) ?? [];
		periods.push({
			priceOre: row.priceOre,
			validFrom: Temporal.Instant.fromEpochMilliseconds(row.validFrom.getTime()),
			validTo: row.validTo && Temporal.Instant.fromEpochMilliseconds(row.validTo.getTime())
		});
		history.set(row.branchProductId, periods);
	}
	return history;
}

/**
 * Saves how many units of each product were ordered in the last 30 days, for "Most popular". A
 * product that is not in the map has none.
 */
export async function savePopularity(tx: TenantTx, branchId: string, units: Map<string, number>) {
	const inBranch = eq(branchProducts.branchId, branchId);
	await tx.update(branchProducts).set({ popularity: 0 }).where(inBranch);
	for (const [productId, popularity] of units) {
		await tx
			.update(branchProducts)
			.set({ popularity })
			.where(and(inBranch, eq(branchProducts.productId, productId)));
	}
}
