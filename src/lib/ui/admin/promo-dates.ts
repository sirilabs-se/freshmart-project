// When a code works, in words. An empty day means no limit at that end.
import { m } from '#lib/paraglide/messages.js';

export function promoDates(from: string, to: string) {
	if (from && to) return m.admin_promo_dates({ from, to });
	if (from) return m.admin_promo_from_only({ from });
	return to ? m.admin_promo_until({ to }) : m.admin_promo_no_dates();
}
