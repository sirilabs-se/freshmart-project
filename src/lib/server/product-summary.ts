// What a list of products sends to the page: only what a card shows.
import { savingPercent } from '#lib/domain/prices.ts';
import type { Product } from '#lib/server/modules/catalogue/index.ts';
import { imageUrl } from './storage/image-url.ts';

export function productSummary(product: Product) {
	const { id, slug, name, netQuantity, netUnit, originCountry, isOrganic, isAvailable } = product;
	const { priceOre, comparisonPrice, offer } = product;
	return {
		id,
		slug,
		name,
		image: imageUrl(product.imageKey),
		netQuantity,
		netUnit,
		originCountry,
		isOrganic,
		isAvailable,
		priceOre,
		comparisonPrice,
		offer: offer && {
			beforeOre: offer.beforeOre,
			savingPercent: savingPercent(priceOre, offer.beforeOre)
		}
	};
}
