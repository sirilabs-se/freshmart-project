// The rules of the category form (ADM-4). Runs on the server.
import { isSlug } from './slug.ts';

export type CategoryValues = { name: string; slug: string; intro: string };

export type CategoryProblem =
	| 'required'
	| 'too-long'
	| 'slug'
	| 'slug-reserved'
	| 'slug-taken'
	| 'picture-type'
	| 'picture-broken'
	| 'picture-animated'
	| 'picture-too-big'
	| 'picture-too-many-pixels';

export type CategoryProblems = Partial<Record<keyof CategoryValues | 'picture', CategoryProblem>>;

/** These addresses are collections of the shop. */
const reserved = ['organic', 'deals'];

export function readCategory(values: CategoryValues) {
	const problems: CategoryProblems = {};
	// A NUL character stops PostgreSQL.
	const clean = (text: string) => text.replaceAll('\u0000', '').replaceAll('\r\n', '\n').trim();
	const name = clean(values.name);
	const intro = clean(values.intro);
	const slug = values.slug.trim();
	if (!name) problems.name = 'required';
	else if (name.length > 80) problems.name = 'too-long';
	if (intro.length > 500) problems.intro = 'too-long';
	if (!slug) problems.slug = 'required';
	else if (!isSlug(slug)) problems.slug = 'slug';
	else if (reserved.includes(slug)) problems.slug = 'slug-reserved';
	return { fields: { name, slug, intro: intro || null }, problems };
}
