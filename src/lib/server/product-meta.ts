// What search engines and sharing services are told about a product. Nothing here that the page
// does not show.
import { decimalAmount } from '#lib/domain/format-amount.ts';

/**
 * The full address of a picture that sharing services can read, or null. They do not read SVG,
 * which the sample drawings are.
 */
export function sharePicture(image: string | null, origin: string): string | null {
	if (!image || image.toLowerCase().endsWith('.svg')) return null;
	return new URL(image, origin).href;
}

/** schema.org `Product` with its offer, as JSON that can stand inside a `<script>`. */
export function productJsonLd(product: {
	name: string;
	description: string | null;
	picture: string | null;
	priceOre: number;
	isAvailable: boolean;
	address: string;
}): string {
	const data = {
		'@context': 'https://schema.org',
		'@type': 'Product',
		name: product.name,
		...(product.description && { description: product.description }),
		...(product.picture && { image: product.picture }),
		offers: {
			'@type': 'Offer',
			price: decimalAmount(product.priceOre),
			priceCurrency: 'SEK',
			availability: `https://schema.org/${product.isAvailable ? 'InStock' : 'OutOfStock'}`,
			url: product.address
		}
	};
	// With no `<` left, a text such as `</script>` cannot end the script.
	return JSON.stringify(data).replaceAll('<', '\\u003c');
}
