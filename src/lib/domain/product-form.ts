// The rules of the product form (ADM-4, CAT-5, CAT-6): what is typed, what is saved from it, and
// what a product needs to be published. Uses Temporal: server only.
import { allergenCodes, type AllergenCode } from './allergens.ts';
import type { NetUnit, PriceSetting } from './prices.ts';
import { isSlug } from './slug.ts';
import type { VatClass } from './vat.ts';

/** The fields as they were typed. */
export type ProductValues = {
	name: string;
	slug: string;
	categoryId: string;
	type: string;
	description: string;
	storage: string;
	ingredients: string;
	allergens: string[];
	noAllergens: boolean;
	originCountry: string;
	isOrganic: boolean;
	isFeatured: boolean;
	isSingleIngredient: boolean;
	netQuantity: string;
	netUnit: string;
	vatClass: string;
	price: string;
	offerPrice: string;
	offerFrom: string;
	offerTo: string;
};

export type FieldName =
	| 'name'
	| 'slug'
	| 'categoryId'
	| 'type'
	| 'description'
	| 'storage'
	| 'ingredients'
	| 'allergens'
	| 'originCountry'
	| 'netQuantity'
	| 'netUnit'
	| 'vatClass'
	| 'price'
	| 'offerPrice'
	| 'offerFrom'
	| 'offerTo'
	| 'picture';

/** A picture to upload. */
export const pictureLimits = { bytes: 10 * 1024 * 1024, pixels: 50_000_000 } as const;

export type FieldProblem =
	| 'picture-type'
	| 'picture-broken'
	| 'picture-animated'
	| 'picture-too-big'
	| 'picture-too-many-pixels'
	| 'picture-published'
	| 'required'
	| 'too-long'
	| 'slug'
	| 'slug-taken'
	| 'slug-fixed'
	| 'allergens'
	| 'country'
	| 'quantity'
	| 'unit'
	| 'amount'
	| 'offer-incomplete'
	| 'offer-not-below'
	| 'offer-starts-before-today'
	| 'offer-ends-before-start'
	| 'offer-ends-before-today'
	| 'offer-keeps-first-day';

export type FieldProblems = Partial<Record<FieldName, FieldProblem>>;

export const textLengths = {
	name: 120,
	type: 120,
	description: 4000,
	storage: 1000,
	ingredients: 4000
} as const;

/** ISO 3166-1, and XK for Kosovo, which has no code there but is in common use. */
const countryCodes = new Set(
	(
		'AD AE AF AG AI AL AM AO AQ AR AS AT AU AW AX AZ BA BB BD BE BF BG BH BI BJ BL BM BN BO BQ ' +
		'BR BS BT BV BW BY BZ CA CC CD CF CG CH CI CK CL CM CN CO CR CU CV CW CX CY CZ DE DJ DK DM ' +
		'DO DZ EC EE EG EH ER ES ET FI FJ FK FM FO FR GA GB GD GE GF GG GH GI GL GM GN GP GQ GR GS ' +
		'GT GU GW GY HK HM HN HR HT HU ID IE IL IM IN IO IQ IR IS IT JE JM JO JP KE KG KH KI KM KN ' +
		'KP KR KW KY KZ LA LB LC LI LK LR LS LT LU LV LY MA MC MD ME MF MG MH MK ML MM MN MO MP MQ ' +
		'MR MS MT MU MV MW MX MY MZ NA NC NE NF NG NI NL NO NP NR NU NZ OM PA PE PF PG PH PK PL PM ' +
		'PN PR PS PT PW PY QA RE RO RS RU RW SA SB SC SD SE SG SH SI SJ SK SL SM SN SO SR SS ST SV ' +
		'SX SY SZ TC TD TF TG TH TJ TK TL TM TN TO TR TT TV TW TZ UA UG UM US UY UZ VA VC VE VG VI ' +
		'VN VU WF WS XK YE YT ZA ZM ZW'
	).split(' ')
);

/** 1,000,000 kronor: far above any price, and safely inside the database's integers. */
const highestOre = 100_000_000;

/** `39,90`, `39.90` or `39` as öre; null for anything else and for 0. */
export function parseAmount(text: string): number | null {
	const found = /^(\d{1,7})(?:[.,](\d{1,2}))?$/.exec(text.replace(/\s/g, ''));
	if (!found) return null;
	const ore = Number(found[1]) * 100 + Number((found[2] ?? '').padEnd(2, '0'));
	return ore > 0 && ore <= highestOre ? ore : null;
}

/** Whole kronor and öre as the field shows them: `39,90`. */
export const amountText = (ore: number) =>
	`${Math.trunc(ore / 100)},${String(ore % 100).padStart(2, '0')}`;

export type ProductFields = {
	name: string;
	slug: string;
	categoryId: string;
	type: string | null;
	description: string | null;
	storage: string | null;
	ingredients: string | null;
	allergens: AllergenCode[] | null;
	originCountry: string | null;
	isOrganic: boolean;
	isFeatured: boolean;
	isSingleIngredient: boolean;
	netQuantity: number | null;
	netUnit: NetUnit | null;
	vatClass: VatClass;
};

/** What the product has before the form is saved. */
export type Current = {
	/** The price of the product in the branch, if it has one. */
	setting: PriceSetting | null;
	today: Temporal.PlainDate;
};

const date = (text: string) => {
	if (!/^\d{4}-\d{2}-\d{2}$/.test(text)) return null;
	try {
		return Temporal.PlainDate.from(text, { overflow: 'reject' });
	} catch {
		return null;
	}
};

/** The price and offer of the form, or their faults. No price at all gives a null setting. */
export function readPrice(
	values: Pick<ProductValues, 'price' | 'offerPrice' | 'offerFrom' | 'offerTo'>,
	{ setting: before, today }: Current
): { setting: PriceSetting | null; problems: FieldProblems } {
	const problems: FieldProblems = {};
	const priceText = values.price.trim();
	const priceOre = parseAmount(priceText);
	const offerTyped = [values.offerPrice, values.offerFrom, values.offerTo].map((v) => v.trim());
	const hasOffer = offerTyped.some(Boolean);

	if (priceText && priceOre === null) problems.price = 'amount';
	// A product that has had a price keeps one: its history hangs on it.
	else if (!priceText && (before || hasOffer)) problems.price = 'required';

	let offer: PriceSetting['offer'] = null;
	if (hasOffer) {
		const [priceTyped, fromTyped, toTyped] = offerTyped as [string, string, string];
		const offerOre = parseAmount(priceTyped);
		const from = date(fromTyped);
		const to = date(toTyped);
		if (offerOre === null) problems.offerPrice = priceTyped ? 'amount' : 'offer-incomplete';
		else if (priceOre !== null && offerOre >= priceOre) problems.offerPrice = 'offer-not-below';
		if (!from) problems.offerFrom = 'offer-incomplete';
		if (!to) problems.offerTo = 'offer-incomplete';
		if (from && to && offerOre !== null) {
			offer = { priceOre: offerOre, from, to };
			const old = before?.offer;
			const unchanged =
				!!old && old.priceOre === offerOre && old.from.equals(from) && old.to.equals(to);
			const running =
				!!old &&
				Temporal.PlainDate.compare(old.from, today) <= 0 &&
				Temporal.PlainDate.compare(today, old.to) <= 0;
			if (Temporal.PlainDate.compare(to, from) < 0) problems.offerTo = 'offer-ends-before-start';
			else if (!unchanged) {
				if (running && !old.from.equals(from)) problems.offerFrom = 'offer-keeps-first-day';
				else if (!running && Temporal.PlainDate.compare(from, today) < 0)
					problems.offerFrom = 'offer-starts-before-today';
				if (Temporal.PlainDate.compare(to, today) < 0) problems.offerTo = 'offer-ends-before-today';
			}
		}
	}
	const failed = !!(
		problems.price ||
		problems.offerPrice ||
		problems.offerFrom ||
		problems.offerTo
	);
	return {
		setting: failed || priceOre === null ? null : { priceOre, offer },
		problems
	};
}

/** What the form saves, or every field with a fault. */
export function readProduct(
	values: ProductValues,
	current: Current
): { fields: ProductFields; setting: PriceSetting | null; problems: FieldProblems } {
	const price = readPrice(values, current);
	const problems: FieldProblems = { ...price.problems };

	// A NUL character stops PostgreSQL.
	const text = (name: keyof typeof textLengths) => {
		const value = values[name].replaceAll('\u0000', '').replaceAll('\r\n', '\n').trim();
		if (value.length > textLengths[name]) problems[name] = 'too-long';
		return value;
	};
	const name = text('name');
	if (!name) problems.name = 'required';
	const slug = values.slug.trim();
	if (!slug) problems.slug = 'required';
	else if (!isSlug(slug)) problems.slug = 'slug';
	if (!values.categoryId) problems.categoryId = 'required';

	const chosen = values.allergens;
	const known = chosen.filter((code): code is AllergenCode =>
		(allergenCodes as readonly string[]).includes(code)
	);
	// Repeated or unknown ones, and "none" together with some, are refused.
	if (
		known.length !== chosen.length ||
		new Set(chosen).size !== chosen.length ||
		(values.noAllergens && chosen.length)
	)
		problems.allergens = 'allergens';

	const originCountry = values.originCountry.trim().toUpperCase();
	if (originCountry && !countryCodes.has(originCountry)) problems.originCountry = 'country';

	const quantityText = values.netQuantity.trim();
	const netQuantity = /^\d{1,7}$/.test(quantityText) ? Number(quantityText) : null;
	const netUnit = (['g', 'ml', 'piece'] as const).find((unit) => unit === values.netUnit) ?? null;
	if (quantityText && !netQuantity) problems.netQuantity = 'quantity';
	else if (!quantityText && netUnit) problems.netQuantity = 'required';
	if (quantityText && !netUnit) problems.netUnit = 'unit';

	if (values.vatClass !== 'food' && values.vatClass !== 'standard') problems.vatClass = 'required';

	return {
		fields: {
			name,
			slug,
			categoryId: values.categoryId,
			type: text('type') || null,
			description: text('description') || null,
			storage: text('storage') || null,
			ingredients: text('ingredients') || null,
			allergens: values.noAllergens ? [] : known.length ? known : null,
			originCountry: originCountry || null,
			isOrganic: values.isOrganic,
			isFeatured: values.isFeatured,
			isSingleIngredient: values.isSingleIngredient,
			netQuantity: netQuantity || null,
			netUnit,
			vatClass: values.vatClass === 'standard' ? 'standard' : 'food'
		},
		setting: price.setting,
		problems
	};
}

export type Missing = 'price' | 'quantity' | 'allergens' | 'ingredients' | 'picture';

/** Everything a product lacks to be published, all at once. Every saved one has a category. */
export function missingToPublish(
	product: Pick<
		ProductFields,
		'netQuantity' | 'netUnit' | 'vatClass' | 'allergens' | 'ingredients' | 'isSingleIngredient'
	>,
	has: { price: boolean; picture: boolean }
): Missing[] {
	const food = product.vatClass === 'food';
	const missing: [Missing, boolean][] = [
		['price', !has.price],
		['quantity', !product.netQuantity || !product.netUnit],
		['allergens', food && product.allergens === null],
		['ingredients', food && !product.isSingleIngredient && !product.ingredients?.trim()],
		['picture', !has.picture]
	];
	return missing.filter(([, lacks]) => lacks).map(([name]) => name);
}
