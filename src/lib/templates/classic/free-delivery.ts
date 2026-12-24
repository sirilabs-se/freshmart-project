import { m } from '#lib/paraglide/messages.js';

/** "Free delivery from 500 kr", or nothing when delivery is never free. */
export function freeDelivery(
	fromOre: number | null,
	locale: 'sv' | 'en',
	format: (ore: number, locale: 'sv' | 'en', options: { trimZeros: boolean }) => string
): string | null {
	if (fromOre === null) return null;
	if (fromOre === 0) return m.free_delivery();
	return m.free_delivery_from({ amount: format(fromOre, locale, { trimZeros: true }) });
}
