import { describe, expect, it } from 'vitest';
import { sameSitePath } from './same-site-path.ts';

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
