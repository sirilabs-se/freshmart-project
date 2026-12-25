// The filters and sorting of a list of products, and how they are written in the address,
// such as `?type=Fruit&organic=1&max=50&sort=price`. The browser gets this file, so reading the
// address, which needs Zod, is in server/list-query.ts.
import { startsWord } from './search-match.ts';

export const pageSize = 24;

/** `match`, best match first, is a choice only in a search. */
export const sortOrders = ['match', 'popular', 'name', 'price', 'price-desc'] as const;
export type SortOrder = (typeof sortOrders)[number];

export type ListQuery = {
	/** The search text, on the search page only. It may be empty. */
	q?: string;
	types: string[];
	organic: boolean;
	swedish: boolean;
	offer: boolean;
	/** Highest price in whole kronor. */
	max: number | null;
	sort: SortOrder;
	/** How many products are shown. */
	show: number;
};

/** The sorting choices of a list, the default one first. */
export const sortChoices = (query: Pick<ListQuery, 'q'>): readonly SortOrder[] =>
	query.q === undefined ? sortOrders.slice(1) : sortOrders;

/** What filtering and sorting need to know about a product. */
export type ListedProduct = {
	name: string;
	type: string | null;
	isOrganic: boolean;
	originCountry: string | null;
	/** What the customer pays now. */
	priceOre: number;
	offer: object | null;
	/** Units ordered in the last 30 days. */
	popularity: number;
};

/** What the products of a page allow: their types and the top of the price slider. */
export function listOptions(products: readonly ListedProduct[], locale: string) {
	const collator = new Intl.Collator(locale);
	const types = [...new Set(products.flatMap((p) => (p.type ? [p.type] : [])))].sort((a, b) =>
		collator.compare(a, b)
	);
	// Rounded up to the next ten kronor.
	const highest = Math.max(0, ...products.map((p) => p.priceOre));
	return { types, maxLimit: Math.max(10, Math.ceil(highest / 1000) * 10) };
}

export type ListOptions = ReturnType<typeof listOptions>;

/** The query part of the address, `?` included, or nothing. Defaults are left out. */
export function listSearch(query: ListQuery): string {
	const params = new URLSearchParams();
	if (query.q !== undefined) params.set('q', query.q);
	for (const type of query.types) params.append('type', type);
	if (query.organic) params.set('organic', '1');
	if (query.swedish) params.set('swedish', '1');
	if (query.offer) params.set('offer', '1');
	if (query.max !== null) params.set('max', String(query.max));
	if (query.sort !== sortChoices(query)[0]) params.set('sort', query.sort);
	if (query.show > pageSize) params.set('show', String(query.show));
	return params.size ? `?${params}` : '';
}

/** The products that pass the filters, sorted. Names are compared in `locale`. */
export function filterAndSort<P extends ListedProduct>(
	products: readonly P[],
	query: ListQuery,
	locale: string
): P[] {
	const collator = new Intl.Collator(locale);
	const byName = (a: P, b: P) => collator.compare(a.name, b.name);
	const best = (p: P) => Number(startsWord(p.name, query.q ?? ''));
	const orders: Record<SortOrder, (a: P, b: P) => number> = {
		match: (a, b) => best(b) - best(a) || byName(a, b),
		popular: (a, b) => b.popularity - a.popularity || byName(a, b),
		name: byName,
		price: (a, b) => a.priceOre - b.priceOre || byName(a, b),
		'price-desc': (a, b) => b.priceOre - a.priceOre || byName(a, b)
	};
	return products
		.filter(
			(p) =>
				(!query.types.length || (p.type !== null && query.types.includes(p.type))) &&
				(!query.organic || p.isOrganic) &&
				(!query.swedish || p.originCountry === 'SE') &&
				(!query.offer || p.offer !== null) &&
				(query.max === null || p.priceOre <= query.max * 100)
		)
		.sort(orders[query.sort]);
}
