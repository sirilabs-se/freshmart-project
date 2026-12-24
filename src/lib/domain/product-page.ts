// What a product's own page shows: allergens in order, other products and a short description.
import { allergenCodes, type AllergenCode } from './allergens.ts';

/** Always in the order of the regulation. Null stays null: nothing is stated. */
export const orderedAllergens = (codes: readonly AllergenCode[] | null): AllergenCode[] | null =>
	codes && allergenCodes.filter((code) => codes.includes(code));

/** Up to 4 others: the available ones first, then by name in `locale`. */
export function relatedProducts<P extends { id: string; name: string; isAvailable: boolean }>(
	sameCategory: readonly P[],
	productId: string,
	locale: string
): P[] {
	const collator = new Intl.Collator(locale);
	return sameCategory
		.filter((other) => other.id !== productId)
		.sort(
			(a, b) => Number(b.isAvailable) - Number(a.isAvailable) || collator.compare(a.name, b.name)
		)
		.slice(0, 4);
}

/** The text on one line, at most `max` characters, cut between words. */
export function shortened(text: string, max = 160): string {
	const line = text.replace(/\s+/g, ' ').trim();
	const characters = Array.from(line);
	if (characters.length <= max) return line;
	// One character more, so that a word ending exactly at the limit is kept.
	const start = characters.slice(0, max).join('');
	const space = start.lastIndexOf(' ');
	// One very long word is cut where it is.
	return `${(space > 0 ? start.slice(0, space) : characters.slice(0, max - 1).join('')).replace(/[,.;:]+$/, '')}…`;
}
