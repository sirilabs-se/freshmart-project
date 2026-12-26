// One row of an imported file, laid over what the product is (docs/specs/admin.md, Import). An
// empty cell changes nothing and `-` empties the field. The product's own rules check the result.
import type { FieldProblem, Missing, ProductValues } from './product-form.ts';

export const importColumns = [
	'slug',
	'name',
	'category',
	'type',
	'description',
	'storage',
	'ingredients',
	'allergens',
	'origin_country',
	'organic',
	'featured',
	'single_ingredient',
	'quantity',
	'unit',
	'goods',
	'price',
	'offer_price',
	'offer_from',
	'offer_to'
] as const;

export type ImportColumn = (typeof importColumns)[number];
export type ImportRow = Partial<Record<ImportColumn, string>>;

/** The most a file may hold. */
export const importLimits = { bytes: 5 * 1024 * 1024, rows: 5000 } as const;

const textColumns = {
	name: 'name',
	type: 'type',
	description: 'description',
	storage: 'storage',
	ingredients: 'ingredients',
	origin_country: 'originCountry',
	quantity: 'netQuantity',
	unit: 'netUnit',
	goods: 'vatClass',
	price: 'price',
	offer_price: 'offerPrice',
	offer_from: 'offerFrom',
	offer_to: 'offerTo'
} as const;

const flags = {
	organic: 'isOrganic',
	featured: 'isFeatured',
	single_ingredient: 'isSingleIngredient'
} as const;

const yes = ['yes', 'ja', 'true', '1'];
const no = ['no', 'nej', 'false', '0', '-'];

/** The column a fault of a form field is shown under. */
export const columnOf: Record<string, ImportColumn> = {
	slug: 'slug',
	categoryId: 'category',
	allergens: 'allergens',
	...Object.fromEntries(Object.entries(textColumns).map(([column, field]) => [field, column]))
};

/**
 * The values of the form with the row's cells in place. `categoryId` gives the id of a category's
 * slug. `unreadable` names the cells that say neither yes nor no.
 */
export function withRow(
	values: ProductValues,
	row: ImportRow,
	categoryId: (slug: string) => string | undefined
) {
	const next = { ...values, allergens: [...values.allergens] };
	const unreadable: ImportColumn[] = [];
	const cell = (column: ImportColumn) => row[column]?.trim() ?? '';

	for (const [column, field] of Object.entries(textColumns)) {
		const text = cell(column as ImportColumn);
		if (text) next[field] = text === '-' ? '' : text;
	}
	next.netUnit = next.netUnit.toLowerCase();
	next.vatClass = next.vatClass.toLowerCase();
	// Without its price an offer is gone.
	if (cell('offer_price') === '-') next.offerFrom = next.offerTo = '';
	for (const [column, field] of Object.entries(flags)) {
		const text = cell(column as ImportColumn).toLowerCase();
		if (yes.includes(text)) next[field] = true;
		else if (no.includes(text)) next[field] = false;
		else if (text) unreadable.push(column as ImportColumn);
	}
	const allergens = cell('allergens').toLowerCase();
	if (allergens) {
		next.noAllergens = allergens === 'none';
		next.allergens =
			allergens === 'none' || allergens === '-' ? [] : allergens.split(/[\s,;]+/).filter(Boolean);
	}
	const category = cell('category').toLowerCase();
	if (category) next.categoryId = categoryId(category) ?? '';
	return { values: next, unreadable };
}

export type RowFault = {
	line: number;
	/** Null: the row as a whole. */
	column: ImportColumn | null;
	reason: FieldProblem | Missing | 'duplicate' | 'boolean' | 'category' | 'cells';
};

export type ImportedRow = {
	line: number;
	slug: string;
	id: string;
	/** Null: a new product. */
	version: number | null;
	values: ProductValues;
};

export type ImportedOffer = { price: string; from: string; to: string };

/** What a row does to the price and the offer. Null: it leaves that one as it is. */
export type PriceChange = {
	price: { before: string; after: string } | null;
	offer: { before: ImportedOffer | null; after: ImportedOffer | null } | null;
};

export type ImportPreview = {
	created: (ImportedRow & PriceChange)[];
	changed: (ImportedRow & PriceChange)[];
	unchanged: number;
	/** How many rows have faults. */
	faulty: number;
	faults: RowFault[];
};

export type ImportResult = {
	created: number;
	updated: number;
	unchanged: number;
	faulty: number;
	/** Changed since the preview, so left as they are. */
	skipped: string[];
};
