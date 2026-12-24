import { describe, expect, it } from 'vitest';
import { imageUrl } from './image-url.ts';

describe('imageUrl', () => {
	it('gives the address of a sample drawing', () => {
		expect(imageUrl('sample/apples.svg')).toBe('/sample/apples.svg');
	});

	it('gives nothing for no key or one that is not a drawing', () => {
		for (const key of [null, '', 'apples.svg', 'sample/../x.svg', '//evil.example/x.svg'])
			expect(imageUrl(key), String(key)).toBeNull();
	});
});
