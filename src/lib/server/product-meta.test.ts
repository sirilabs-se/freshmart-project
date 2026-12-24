import { describe, expect, it } from 'vitest';
import { productJsonLd, sharePicture } from './product-meta.ts';

const origin = 'https://shop.example';

describe('sharePicture', () => {
	it('leaves out a drawing in SVG, and no picture', () => {
		expect(sharePicture('/sample/apples.svg', origin)).toBeNull();
		expect(sharePicture(null, origin)).toBeNull();
	});

	it('gives a real picture its full address', () => {
		expect(sharePicture('/pictures/apples.webp', origin)).toBe(
			'https://shop.example/pictures/apples.webp'
		);
	});
});

describe('productJsonLd', () => {
	const product = {
		name: 'Apples',
		description: 'Sweet </script><script>alert(1)</script>',
		picture: null,
		priceOre: 3905,
		isAvailable: false,
		address: `${origin}/p/apples`
	};

	it('cannot end the script it stands in, and reads back unchanged', () => {
		const json = productJsonLd(product);
		expect(json).not.toContain('<');
		expect(JSON.parse(json)).toEqual({
			'@context': 'https://schema.org',
			'@type': 'Product',
			name: 'Apples',
			description: product.description,
			offers: {
				'@type': 'Offer',
				price: '39.05',
				priceCurrency: 'SEK',
				availability: 'https://schema.org/OutOfStock',
				url: product.address
			}
		});
	});
});
