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

/** `25 december 2026 kl. 14:05:09`: to the second, so that two sends can be told apart. */
export const formatExactTime = (moment: Date, locale: Locale) =>
	new Intl.DateTimeFormat(tag(locale), {
		dateStyle: 'long',
		timeStyle: 'medium',
		timeZone: zone
	}).format(moment);

/** `25 december 2026` or `25 December 2026`. */
export const formatDate = (moment: Date, locale: Locale) =>
	new Intl.DateTimeFormat(tag(locale), { dateStyle: 'long', timeZone: zone }).format(moment);

/** `2026-12-25`: the day in Stockholm. */
const day = (moment: Date) =>
	new Intl.DateTimeFormat('sv-SE', { dateStyle: 'short', timeZone: zone }).format(moment);

/** 0 today, 1 yesterday, and so on, by the days of Stockholm. */
export const daysBefore = (moment: Date, now: Date) =>
	Math.round((Date.parse(day(now)) - Date.parse(day(moment))) / 86_400_000);

/** `25 dec.` or `25 Dec`, with the year if it is not this one. */
export const formatShortDate = (moment: Date, now: Date, locale: Locale) =>
	new Intl.DateTimeFormat(tag(locale), {
		day: 'numeric',
		month: 'short',
		year: day(moment).slice(0, 4) === day(now).slice(0, 4) ? undefined : 'numeric',
		timeZone: zone
	}).format(moment);
