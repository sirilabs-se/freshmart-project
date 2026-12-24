// Reads the filters of a list from the address, with Zod. Only the server needs it.
import { z } from 'zod';
import {
	pageSize,
	sortChoices,
	type ListOptions,
	type ListQuery
} from '#lib/domain/product-list.ts';

const mostShown = pageSize * 100;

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
	without: Without = {},
	/** The search text of the search page, already cleaned. */
	q?: string
): ListQuery {
	const sorts = sortChoices({ q });
	const max = wholeNumber.safeParse(params.get('max') ?? undefined);
	const show = wholeNumber.safeParse(params.get('show') ?? undefined);
	return {
		...(q !== undefined && { q }),
		types: options.types.filter((type) => params.getAll('type').includes(type)),
		organic: !without.organic && flag.parse(params.get('organic')),
		swedish: flag.parse(params.get('swedish')),
		offer: !without.offer && flag.parse(params.get('offer')),
		// From the top of the slider up, nothing is left out, so it is no filter.
		max: max.success && max.data < options.maxLimit ? max.data : null,
		sort: z.enum(sorts).catch(sorts[0]).parse(params.get('sort')),
		show:
			show.success && show.data > pageSize
				? Math.min(Math.ceil(show.data / pageSize) * pageSize, mostShown)
				: pageSize
	};
}
