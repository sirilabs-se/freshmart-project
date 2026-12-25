// "today 08:12", "yesterday 18:40" or "23 Dec 18:40", by the days of Stockholm.
import { daysBefore, formatShortDate, formatTime } from '#lib/domain/format-date.ts';
import { m } from '#lib/paraglide/messages.js';
import { getLocale } from '#lib/paraglide/runtime.js';

export function when(moment: Date, now: Date) {
	const locale = getLocale();
	const time = formatTime(moment, locale);
	const days = daysBefore(moment, now);
	if (days === 0) return m.admin_today({ time });
	if (days === 1) return m.admin_yesterday({ time });
	return `${formatShortDate(moment, now, locale)} ${time}`;
}
