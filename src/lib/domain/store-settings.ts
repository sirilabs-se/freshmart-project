// What the owner may write under Settings (docs/specs/admin.md), and what is wrong with it.
import { storeShades } from './brand-colours.ts';
import { parseAmount } from './product-form.ts';

export const settingsLimits = {
	name: 80,
	tagline: 150,
	short: 200,
	text: 500,
	postcodes: 2000,
	/** A logo or a favicon: two fit in one request. */
	pictureBytes: 5 * 1024 * 1024
} as const;

export type SettingsProblem =
	'required' | 'too-long' | 'colour' | 'amount' | 'email' | 'address' | 'prefix' | 'language';

export type Problems<Values> = Partial<Record<keyof Values, SettingsProblem>>;

export type BrandValues = {
	name: string;
	tagline: string;
	/** `#rrggbb`, or empty for the standard colour. */
	brandColor: string;
	accentColor: string;
};

export type DeliveryValues = {
	fee: string;
	freeFrom: string;
	deliveryText: string;
	/** One per line. */
	postcodes: string;
};

export type StoreValues = {
	legalName: string;
	orgNumber: string;
	contactEmail: string;
	contactPhone: string;
	contactAddress: string;
	openingHours: string;
	facebookUrl: string;
	instagramUrl: string;
	xUrl: string;
	defaultLocale: string;
	orderPrefix: string;
};

/** Empty text is stored as nothing. */
const orNull = (text: string) => text.trim() || null;

function tooLong<V extends Record<string, string>>(
	values: V,
	problems: Problems<V>,
	limits: Partial<Record<keyof V, number>>
) {
	for (const [field, limit] of Object.entries(limits) as [keyof V, number][])
		if (values[field].trim().length > limit) problems[field] = 'too-long';
}

export function readBrand(values: BrandValues) {
	const problems: Problems<BrandValues> = {};
	const name = values.name.trim();
	if (!name) problems.name = 'required';
	tooLong(values, problems, { name: settingsLimits.name, tagline: settingsLimits.tagline });
	const brandColor = orNull(values.brandColor.toLowerCase());
	const accentColor = orNull(values.accentColor.toLowerCase());
	const { refused } = storeShades(brandColor, accentColor);
	if (refused.includes('brand')) problems.brandColor = 'colour';
	if (refused.includes('accent')) problems.accentColor = 'colour';
	return { fields: { name, tagline: orNull(values.tagline), brandColor, accentColor }, problems };
}

/** The postcodes in the text, without doubles, and the lines that are none. */
export function readPostcodes(text: string) {
	const prefixes = new Set<string>();
	const faulty: string[] = [];
	for (const line of text.split('\n')) {
		const prefix = line.replace(/\s/g, '');
		if (!prefix) continue;
		if (/^[0-9]{2,5}$/.test(prefix)) prefixes.add(prefix);
		else faulty.push(line.trim());
	}
	return { prefixes: [...prefixes].sort(), faulty };
}

/** Whether a postcode of five digits is delivered to, or null if it is not one. */
export function testPostcode(text: string, postcode: string): boolean | null {
	const digits = postcode.replace(/\s/g, '');
	if (!/^[0-9]{5}$/.test(digits)) return null;
	return readPostcodes(text).prefixes.some((prefix) => digits.startsWith(prefix));
}

export function readDelivery(values: DeliveryValues) {
	const problems: Problems<DeliveryValues> = {};
	// Delivery may be free. parseAmount is made for prices, which are above 0.
	const deliveryFeeOre = /^0+([.,]0{1,2})?$/.test(values.fee.trim()) ? 0 : parseAmount(values.fee);
	if (!values.fee.trim()) problems.fee = 'required';
	else if (deliveryFeeOre === null) problems.fee = 'amount';
	const freeFrom = values.freeFrom.trim() ? parseAmount(values.freeFrom) : null;
	if (values.freeFrom.trim() && freeFrom === null) problems.freeFrom = 'amount';
	tooLong(values, problems, { deliveryText: settingsLimits.text });
	const { prefixes, faulty } = readPostcodes(values.postcodes);
	if (prefixes.length > settingsLimits.postcodes) problems.postcodes = 'too-long';
	return {
		fields: {
			deliveryFeeOre: deliveryFeeOre ?? 0,
			freeDeliveryFromOre: freeFrom,
			deliveryText: orNull(values.deliveryText)
		},
		prefixes,
		faulty,
		problems
	};
}

export function readStore(values: StoreValues) {
	const problems: Problems<StoreValues> = {};
	const { short, text } = settingsLimits;
	const email = values.contactEmail.trim();
	if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) problems.contactEmail = 'email';
	const address = (field: 'facebookUrl' | 'instagramUrl' | 'xUrl') => {
		const url = values[field].trim();
		if (url && !/^https?:\/\/[^\s]+$/i.test(url)) problems[field] = 'address';
		return url || null;
	};
	const orderPrefix = values.orderPrefix.trim().toUpperCase();
	if (!/^[A-Z]{1,5}$/.test(orderPrefix)) problems.orderPrefix = 'prefix';
	const defaultLocale = values.defaultLocale;
	if (defaultLocale !== 'sv' && defaultLocale !== 'en') problems.defaultLocale = 'language';
	const fields = {
		legalName: orNull(values.legalName),
		orgNumber: orNull(values.orgNumber),
		contactEmail: orNull(email),
		contactPhone: orNull(values.contactPhone),
		contactAddress: orNull(values.contactAddress),
		facebookUrl: address('facebookUrl'),
		instagramUrl: address('instagramUrl'),
		xUrl: address('xUrl'),
		defaultLocale,
		orderPrefix
	};
	tooLong(values, problems, {
		legalName: short,
		orgNumber: short,
		contactEmail: short,
		contactPhone: short,
		contactAddress: text,
		openingHours: short,
		facebookUrl: text,
		instagramUrl: text,
		xUrl: text
	});
	return { fields, openingHours: orNull(values.openingHours), problems };
}
