// Sizes, comparison prices and countries as a shopper reads them.
import { formatAmount } from './format-amount.ts';
import type { NetUnit } from './prices.ts';

type Locale = 'sv' | 'en';

const tag = (locale: Locale) => (locale === 'sv' ? 'sv-SE' : 'en-GB');

const piecesWord = (count: number, locale: Locale) =>
	locale === 'sv' ? 'st' : count === 1 ? 'piece' : 'pieces';

/** `500 g`, `1,5 l`, `12 st` or `12 pieces`. */
export function formatSize(quantity: number, unit: NetUnit, locale: Locale): string {
	const large = unit !== 'piece' && quantity >= 1000;
	const number = new Intl.NumberFormat(tag(locale), { maximumFractionDigits: 3 }).format(
		large ? quantity / 1000 : quantity
	);
	const word =
		unit === 'piece'
			? piecesWord(quantity, locale)
			: unit === 'g'
				? large
					? 'kg'
					: 'g'
				: large
					? 'l'
					: 'ml';
	// A no-break space, so the unit does not wrap onto the next line.
	return `${number}\u00a0${word}`;
}

/** `39,90 kr/kg` or `39.90 SEK/kg`. */
export function formatComparison(
	{ amountOre, per }: { amountOre: number; per: 'kg' | 'l' | 'piece' },
	locale: Locale
): string {
	return `${formatAmount(amountOre, locale)}/${per === 'piece' ? piecesWord(1, locale) : per}`;
}

/** The name of a country from its two-letter code. */
export function formatCountry(code: string, locale: Locale): string {
	return new Intl.DisplayNames([tag(locale)], { type: 'region' }).of(code) ?? code;
}
