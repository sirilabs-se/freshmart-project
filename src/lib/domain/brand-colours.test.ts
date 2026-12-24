import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
	contrast,
	failingPairs,
	fixedColours,
	storeShades,
	templateShades
} from './brand-colours.ts';

describe('contrast', () => {
	it('goes from 1 to 21', () => {
		expect(contrast('#ffffff', '#ffffff')).toBe(1);
		expect(contrast('#000000', '#ffffff')).toBeCloseTo(21);
	});
});

describe("the template's own colours", () => {
	it('are the ones in theme.css', () => {
		const css = readFileSync('src/lib/ui/theme.css', 'utf8');
		for (const [name, value] of Object.entries({ ...templateShades, ...fixedColours }))
			expect(css, name).toContain(`--color-${name}: ${value};`);
	});

	it('reach AA in every pair', () => {
		expect(failingPairs(templateShades)).toEqual([]);
	});
});

describe('a store colour', () => {
	it('keeps the template when it is empty', () => {
		expect(storeShades(null, null)).toEqual({ shades: {}, refused: [] });
	});

	it('becomes brand-800 and offer-400, with the other shades around them', () => {
		const { shades, refused } = storeShades('#7a2e1f', '#8ecae6');
		expect(refused).toEqual([]);
		expect(shades['brand-800']).toBe('#7a2e1f');
		expect(shades['offer-400']).toBe('#8ecae6');
		expect(Object.keys(shades).sort()).toEqual(Object.keys(templateShades).sort());
		expect(failingPairs({ ...templateShades, ...shades })).toEqual([]);
	});

	it('is refused by name when its text could not be read', () => {
		expect(storeShades('#ffd400', null).refused).toEqual(['brand']);
		expect(storeShades(null, '#1f4e7a').refused).toEqual(['accent']);
		expect(storeShades('#ffd400', '#1f4e7a')).toEqual({
			shades: {},
			refused: ['brand', 'accent']
		});
	});

	it('that is accepted still applies when the other one is refused', () => {
		const { shades, refused } = storeShades('#7a2e1f', '#1f4e7a');
		expect(refused).toEqual(['accent']);
		expect(shades['brand-800']).toBe('#7a2e1f');
		expect(shades['offer-400']).toBeUndefined();
	});

	it('that is not written #rrggbb never reaches the shades', () => {
		for (const value of ['red', '#fff', '#12345678', '#000000;}body{display:none'])
			expect(storeShades(value, value)).toEqual({ shades: {}, refused: ['brand', 'accent'] });
	});

	it('is refused or gives AA in every pair, for many random colours', () => {
		let seed = 20261224;
		const random = () => {
			seed = (seed * 48271) % 2147483647;
			return `#${(seed % 0x1000000).toString(16).padStart(6, '0')}`;
		};
		let accepted = 0;
		for (let n = 0; n < 3000; n++) {
			const [brand, accent] = [random(), random()];
			const { shades, refused } = storeShades(brand, accent);
			expect(failingPairs({ ...templateShades, ...shades }), `${brand} ${accent}`).toEqual([]);
			// A colour is refused only for its own two pairs; every other shade can be adjusted.
			expect(refused.includes('brand'), brand).toBe(contrast(brand, '#ffffff') < 4.5);
			expect(refused.includes('accent'), accent).toBe(contrast(accent, fixedColours.ink) < 4.5);
			if (refused.length < 2) accepted++;
		}
		expect(accepted).toBeGreaterThan(1000);
	});
});
