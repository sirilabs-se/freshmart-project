// The rules of a new store (TEN-1). The slug suggestion runs in the browser too.
import { slugFrom } from './slug.ts';

export const storeNameLength = 80;
/** One hostname label. */
export const storeSlugLength = 63;

/** Names the platform may need for itself. `admin` and `www` are also refused by the database. */
const reserved = new Set([
	'admin',
	'www',
	'api',
	'app',
	'assets',
	'autoconfig',
	'autodiscover',
	'cdn',
	'dev',
	'docs',
	'ftp',
	'help',
	'imap',
	'localhost',
	'mail',
	'mx',
	'ns',
	'ns1',
	'ns2',
	'pop',
	'smtp',
	'static',
	'status',
	'support',
	'test',
	'webmail'
]);

export type NewStoreValues = { name: string; slug: string; locale: string; email: string };
export type StoreNameProblem = 'required' | 'too-long';
export type StoreSlugProblem = 'required' | 'slug' | 'slug-reserved' | 'slug-taken';
export type StoreProblems = { name?: StoreNameProblem; slug?: StoreSlugProblem };

/** The address suggested for a store of this name. */
export const suggestedSlug = (name: string) =>
	slugFrom(name).slice(0, storeSlugLength).replace(/-+$/, '');

/** `xn--` begins a name in another script, which a browser would show as something else. */
function slugProblem(slug: string): StoreSlugProblem | undefined {
	if (!slug) return 'required';
	if (slug.length > storeSlugLength || !/^[a-z0-9]([a-z0-9-]*[a-z0-9])?$/.test(slug)) return 'slug';
	if (slug.startsWith('xn--') || reserved.has(slug)) return 'slug-reserved';
}

/** The name and slug as they are stored, and what is wrong with them. An empty slug is suggested. */
export function readStore(values: { name: string; slug: string }) {
	// On one line: the name goes into the headers of emails.
	const name = values.name.replace(/[\p{Cc}\s]+/gu, ' ').trim();
	const slug = values.slug.trim().toLowerCase() || suggestedSlug(name);
	const problems: StoreProblems = {};
	if (!name) problems.name = 'required';
	else if ([...name].length > storeNameLength) problems.name = 'too-long';
	const problem = slugProblem(slug);
	if (problem) problems.slug = problem;
	return { fields: { name, slug }, problems };
}

/** The letters before a store's order numbers: the first of its slug, at most five, or `S`. */
export const orderPrefix = (slug: string) =>
	slug
		.replace(/[^a-z]/g, '')
		.slice(0, 5)
		.toUpperCase() || 'S';
