// What the search field suggests: at most 2 categories and 5 products.
import { filterAndSort } from '#lib/domain/product-list.ts';
import { startsWord } from '#lib/domain/search-match.ts';
import type { Category, Product } from '#lib/server/modules/catalogue/index.ts';
import { imageUrl } from './storage/image-url.ts';

export function suggestions(
	q: string,
	found: { categories: Category[]; products: Product[] },
	/** The collections, by their names in the page's language. */
	collections: { slug: string; match: string }[],
	/** The store's language, which names are sorted in. */
	locale: string
) {
	const sections = [
		...found.categories.map(({ slug, name }) => ({ slug, name, match: name })),
		...collections.map(({ slug, match }) => ({ slug, name: null, match }))
	];
	const everything = {
		q,
		types: [],
		organic: false,
		swedish: false,
		offer: false,
		max: null,
		sort: 'match' as const,
		show: 0
	};
	return {
		categories: sections
			.filter((section) => startsWord(section.match, q))
			.slice(0, 2)
			.map(({ slug, name }) => ({ slug, name })),
		products: filterAndSort(found.products, everything, locale)
			.slice(0, 5)
			.map(({ slug, name, imageKey, netQuantity, netUnit, isAvailable, priceOre }) => ({
				slug,
				name,
				image: imageUrl(imageKey),
				netQuantity,
				netUnit,
				isAvailable,
				priceOre
			}))
	};
}
