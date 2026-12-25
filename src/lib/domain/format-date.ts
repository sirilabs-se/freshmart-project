// Dates and times as a shopper reads them: always in Stockholm, wherever the server or browser is.
type Locale = 'sv' | 'en';

const zone = 'Europe/Stockholm';
const tag = (locale: Locale) => (locale === 'sv' ? 'sv-SE' : 'en-GB');

/** `25 december 2026 kl. 14:05` or `25 December 2026 at 14:05`. */
export const formatDateTime = (moment: Date, locale: Locale) =>
	new Intl.DateTimeFormat(tag(locale), {
		dateStyle: 'long',
		timeStyle: 'short',
		timeZone: zone
	}).format(moment);

/** `14:05`. */
export const formatTime = (moment: Date, locale: Locale) =>
	new Intl.DateTimeFormat(tag(locale), { timeStyle: 'short', timeZone: zone }).format(moment);

/** `25 december 2026` or `25 December 2026`. */
export const formatDate = (moment: Date, locale: Locale) =>
	new Intl.DateTimeFormat(tag(locale), { dateStyle: 'long', timeZone: zone }).format(moment);
