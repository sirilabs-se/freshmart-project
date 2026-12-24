// The filters and sorting of a list of products, and how they are written in the address,
// such as `?type=Fruit&organic=1&max=50&sort=price`.
import { z } from 'zod';

export const pageSize = 24;
const mostShown = pageSize * 100;

export const sortOrders = ['name', 'price', 'price-desc'] as const;
export type SortOrder = (typeof sortOrders)[number];

export type ListQuery = {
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

/** What filtering and sorting need to know about a product. */
export type ListedProduct = {
	name: string;
	type: string | null;
	isOrganic: boolean;
	originCountry: string | null;
	/** What the customer pays now. */
	priceOre: number;
	offer: object | null;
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

/** Filters that a collection's own page leaves out, because every product there has them. */
export type Without = { organic?: boolean; offer?: boolean };

const flag = z
	.literal('1')
	.transform(() => true)
	.catch(false);
const wholeNumber = z
	.string()
	.regex(/^\d{1,7}$/)
	.transform(Number);

/** Reads the address. A value that is wrong or unknown is ignored, never an error. */
export function parseListQuery(
	params: URLSearchParams,
	options: ListOptions,
	without: Without = {}
): ListQuery {
	const max = wholeNumber.safeParse(params.get('max') ?? undefined);
	const show = wholeNumber.safeParse(params.get('show') ?? undefined);
	return {
		types: options.types.filter((type) => params.getAll('type').includes(type)),
		organic: !without.organic && flag.parse(params.get('organic')),
		swedish: flag.parse(params.get('swedish')),
		offer: !without.offer && flag.parse(params.get('offer')),
		// From the top of the slider up, nothing is left out, so it is no filter.
		max: max.success && max.data < options.maxLimit ? max.data : null,
		sort: z.enum(sortOrders).catch('name').parse(params.get('sort')),
		show:
			show.success && show.data > pageSize
				? Math.min(Math.ceil(show.data / pageSize) * pageSize, mostShown)
				: pageSize
	};
}

/** The query part of the address, `?` included, or nothing. Defaults are left out. */
export function listSearch(query: ListQuery): string {
	const params = new URLSearchParams();
	for (const type of query.types) params.append('type', type);
	if (query.organic) params.set('organic', '1');
	if (query.swedish) params.set('swedish', '1');
	if (query.offer) params.set('offer', '1');
	if (query.max !== null) params.set('max', String(query.max));
	if (query.sort !== 'name') params.set('sort', query.sort);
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
	const orders: Record<SortOrder, (a: P, b: P) => number> = {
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
