// The one way amounts are written: `39,90 kr` in Swedish, `39.90 SEK` in English.
import { assertOre } from './money.ts';

/** With `trimZeros`, a whole amount of kronor has no decimals: `500 kr`. */
export function formatAmount(
	ore: number,
	locale: 'sv' | 'en',
	{ trimZeros = false }: { trimZeros?: boolean } = {}
): string {
	assertOre(ore);
	const decimals = trimZeros && ore % 100 === 0 ? 0 : 2;
	const number = new Intl.NumberFormat(locale === 'sv' ? 'sv-SE' : 'en-GB', {
		minimumFractionDigits: decimals,
		maximumFractionDigits: decimals
	}).format(ore / 100);
	// A no-break space, so the unit does not wrap onto the next line.
	return `${number}\u00a0${locale === 'sv' ? 'kr' : 'SEK'}`;
}
