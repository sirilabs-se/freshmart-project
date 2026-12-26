import { describe, expect, it } from 'vitest';
import { orderPrefix, readStore, suggestedSlug } from './store-form.ts';

const slugProblem = (slug: string) => readStore({ name: 'Shop', slug }).problems.slug;

describe('readStore', () => {
	it('takes a name on one line and a slug in lower case', () => {
		expect(readStore({ name: '  Åkes \n Livs ', slug: ' Akes-Livs ' })).toEqual({
			fields: { name: 'Åkes Livs', slug: 'akes-livs' },
			problems: {}
		});
	});

	it('suggests the slug from the name when none is written', () => {
		expect(readStore({ name: 'Åkes Livs & Frukt', slug: '' }).fields.slug).toBe('akes-livs-frukt');
		expect(suggestedSlug(`${'a'.repeat(62)} b`)).toBe('a'.repeat(62));
	});

	it('asks for a name, of at most 80 characters', () => {
		expect(readStore({ name: ' ', slug: 'shop' }).problems).toEqual({ name: 'required' });
		expect(readStore({ name: 'a'.repeat(81), slug: 'shop' }).problems).toEqual({
			name: 'too-long'
		});
		expect(readStore({ name: '!!', slug: '' }).problems).toEqual({ slug: 'required' });
	});

	it('follows the database rule for a slug', () => {
		for (const slug of ['a', 'shop-2', 'a--b', 'a'.repeat(63)])
			expect(slugProblem(slug), slug).toBeUndefined();
		for (const slug of ['-a', 'a-', 'a.b', 'a_b', 'å', 'a b', 'a'.repeat(64)])
			expect(slugProblem(slug), slug).toBe('slug');
	});

	it('refuses names the platform may need', () => {
		for (const slug of ['admin', 'www', 'mail', 'smtp', 'api', 'status', 'xn--bcher-kva'])
			expect(slugProblem(slug), slug).toBe('slug-reserved');
	});
});

describe('orderPrefix', () => {
	it('is the first letters of the slug, at most five, or S', () => {
		expect(orderPrefix('akes-livs')).toBe('AKESL');
		expect(orderPrefix('a-1-b')).toBe('AB');
		expect(orderPrefix('2000')).toBe('S');
	});
});
