// The CSV template: every column and one example row. Semicolons for Swedish, as Excel writes.
import { importColumns, type ImportRow } from '#lib/domain/product-import.ts';
import { getLocale } from '#lib/paraglide/runtime.js';
import { requireOwner } from '#lib/server/require-account.ts';
import type { RequestHandler } from './$types';

const example: ImportRow = {
	slug: 'example-oat-flakes',
	name: 'Oat flakes',
	category: 'pantry',
	ingredients: 'whole grain OATS',
	allergens: 'gluten',
	origin_country: 'SE',
	organic: 'no',
	quantity: '750',
	unit: 'g',
	goods: 'food',
	price: '24,90'
};

export const GET: RequestHandler = (event) => {
	requireOwner(event);
	const mark = getLocale() === 'sv' ? ';' : ',';
	const cell = (text: string) => (/[;,"\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text);
	const lines = [
		importColumns.join(mark),
		importColumns.map((column) => cell(example[column] ?? '')).join(mark)
	];
	// The byte order mark tells Excel that it is UTF-8.
	return new Response(`\uFEFF${lines.join('\r\n')}\r\n`, {
		headers: {
			'content-type': 'text/csv; charset=utf-8',
			'content-disposition': 'attachment; filename="products.csv"'
		}
	});
};
