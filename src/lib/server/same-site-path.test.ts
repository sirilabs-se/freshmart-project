import { describe, expect, it } from 'vitest';
import { sameSitePath, withoutEndSlash } from './same-site-path.ts';

const base = new URL('https://akes-livs.example/language');

describe('sameSitePath', () => {
	it('keeps a page of the same site', () => {
		expect(sameSitePath('/c/frukt?sort=price', base)).toBe('/c/frukt?sort=price');
		expect(sameSitePath('/', base)).toBe('/');
	});

	it('never leads to another site', () => {
		for (const address of [
			'https://evil.example/',
			'//evil.example',
			'/\\evil.example',
			'/.//evil.example',
			'javascript:alert(1)',
			'http://akes-livs.example/x',
			'http://['
		])
			expect(sameSitePath(address, base), address).toBe('/');
	});
});

describe('withoutEndSlash', () => {
	const of = (address: string) => withoutEndSlash(new URL(`https://shop.example${address}`));

	it('takes away slashes at the end and keeps the query', () => {
		expect(of('/terms/')).toBe('/terms');
		expect(of('/a/b//?q=1')).toBe('/a/b?q=1');
		expect(of('/terms')).toBeNull();
		expect(of('/')).toBeNull();
	});

	it('never gives an address that leads to another site', () => {
		expect(of('//evil.example/')).toBe('/evil.example');
		expect(of('/\\evil.example/')).toBe('/evil.example');
		expect(of('///')).toBe('/');
	});
});
