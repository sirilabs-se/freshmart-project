// Prices, offers and the price before an offer (docs/data-model.md, Calculations).
// Uses Temporal, which Node 26 has but not every browser: this code runs on the server only.
import { assertCount, assertOre, divide } from './money.ts';

/** The shop's time zone. An offer's dates are days here. */
export const shopTimeZone = 'Europe/Stockholm';

/** An offer from one day to another, both included. */
export type Offer = { priceOre: number; from: Temporal.PlainDate; to: Temporal.PlainDate };

/** A product's price in one branch: the normal price and, maybe, an offer. */
export type PriceSetting = { priceOre: number; offer: Offer | null };

/** A row of `price_history`: the price that applied from one moment until the next. */
export type PricePeriod = {
	priceOre: number;
	validFrom: Temporal.Instant;
	/** Empty: until further notice. */
	validTo: Temporal.Instant | null;
};

/** The day it is in the shop at a moment. */
export function shopDate(moment: Temporal.Instant): Temporal.PlainDate {
	return moment.toZonedDateTimeISO(shopTimeZone).toPlainDate();
}

/** The moment a day begins in the shop. */
export function startOfShopDay(day: Temporal.PlainDate): Temporal.Instant {
	return day.toZonedDateTime(shopTimeZone).toInstant();
}

function check(setting: PriceSetting): Offer | null {
	assertOre(setting.priceOre, 'price');
	const { offer } = setting;
	if (!offer) return null;
	assertOre(offer.priceOre, 'offer price');
	if (Temporal.PlainDate.compare(offer.from, offer.to) > 0)
		throw new RangeError('an offer must not end before it starts');
	// An offer price that is not below the normal price is ignored.
	return offer.priceOre < setting.priceOre ? offer : null;
}

/** The price on a day: the offer price during the offer, otherwise the normal price. */
export function currentPrice(
	setting: PriceSetting,
	today: Temporal.PlainDate
): { priceOre: number; isOffer: boolean } {
	const offer = check(setting);
	const during =
		!!offer &&
		Temporal.PlainDate.compare(offer.from, today) <= 0 &&
		Temporal.PlainDate.compare(today, offer.to) <= 0;
	return during
		? { priceOre: offer.priceOre, isOffer: true }
		: { priceOre: setting.priceOre, isOffer: false };
}

/**
 * The lowest price that applied at any moment in the 30 days before the offer's first day began.
 * A period that only partly falls in those days counts. Null if no price applied then.
 * The 30 days are calendar days in the shop, so a change to or from summer time is included.
 */
export function priceBeforeOffer(
	history: readonly PricePeriod[],
	offerFrom: Temporal.PlainDate
): number | null {
	const end = startOfShopDay(offerFrom);
	const start = startOfShopDay(offerFrom.subtract({ days: 30 }));
	let lowest: number | null = null;
	for (const period of history) {
		assertOre(period.priceOre, 'price');
		const startsBeforeEnd = Temporal.Instant.compare(period.validFrom, end) < 0;
		const endsAfterStart = !period.validTo || Temporal.Instant.compare(period.validTo, start) > 0;
		if (startsBeforeEnd && endsAfterStart && (lowest === null || period.priceOre < lowest))
			lowest = period.priceOre;
	}
	return lowest;
}

/**
 * The offer to show on a day: the offer price and the price before it. Null when there is no
 * offer, or the price before it is unknown or not higher: the customer still pays the offer
 * price, but it is not shown as an offer.
 */
export function offerToShow(
	setting: PriceSetting,
	today: Temporal.PlainDate,
	history: readonly PricePeriod[]
): { priceOre: number; beforeOre: number } | null {
	const current = currentPrice(setting, today);
	if (!current.isOffer || !setting.offer) return null;
	const before = priceBeforeOffer(history, setting.offer.from);
	return before !== null && before > current.priceOre
		? { priceOre: current.priceOre, beforeOre: before }
		: null;
}

/**
 * The current and future rows of `price_history` for a price setting, from `now`: no gaps, no
 * overlaps, and neighbours with the same price joined.
 */
export function pricePeriods(setting: PriceSetting, now: Temporal.Instant): PricePeriod[] {
	const offer = check(setting);
	const changes = [now];
	if (offer) {
		for (const moment of [startOfShopDay(offer.from), startOfShopDay(offer.to.add({ days: 1 }))])
			if (Temporal.Instant.compare(moment, now) > 0) changes.push(moment);
	}
	changes.sort((a, b) => Temporal.Instant.compare(a, b));

	const periods: PricePeriod[] = [];
	changes.forEach((validFrom, index) => {
		const { priceOre } = currentPrice(setting, shopDate(validFrom));
		const validTo = changes[index + 1] ?? null;
		const previous = periods.at(-1);
		if (previous && previous.priceOre === priceOre) previous.validTo = validTo;
		else periods.push({ priceOre, validFrom, validTo });
	});
	return periods;
}

export type NetUnit = 'g' | 'ml' | 'piece';

/** The price per kg, litre or piece, rounded to whole öre. */
export function comparisonPrice(
	priceOre: number,
	netQuantity: number,
	netUnit: NetUnit
): { amountOre: number; per: 'kg' | 'l' | 'piece' } {
	assertOre(priceOre, 'price');
	assertCount(netQuantity, 'net quantity');
	if (netQuantity === 0) throw new RangeError('net quantity must be above 0');
	if (netUnit === 'piece')
		return { amountOre: divide(priceOre, netQuantity, 'half-up'), per: 'piece' };
	return {
		amountOre: divide(priceOre * 1000, netQuantity, 'half-up'),
		per: netUnit === 'g' ? 'kg' : 'l'
	};
}

/**
 * The saving in whole percent from the price before an offer, never rounded up. Null below 1%.
 */
export function savingPercent(priceOre: number, beforeOre: number): number | null {
	assertOre(priceOre, 'price');
	assertOre(beforeOre, 'price before');
	if (beforeOre <= priceOre) return null;
	const percent = divide((beforeOre - priceOre) * 100, beforeOre, 'down');
	return percent >= 1 ? percent : null;
}

/** Why an offer is not shown as one: nothing was for sale before it, or not for more. */
export type NotShown = 'no-earlier-price' | 'not-higher';

/**
 * The history as it will be once `setting` is saved at `now`: the past stays, the rest comes
 * from the setting.
 */
export function projectedHistory(
	history: readonly PricePeriod[],
	setting: PriceSetting,
	now: Temporal.Instant
): PricePeriod[] {
	const past = history
		.filter((period) => Temporal.Instant.compare(period.validFrom, now) < 0)
		.map((period) =>
			!period.validTo || Temporal.Instant.compare(period.validTo, now) > 0
				? { ...period, validTo: now }
				: period
		);
	return [...past, ...pricePeriods(setting, now)];
}

/** What to say about an offer before it is saved: the price before it, or why there is none. */
export function offerOutlook(
	history: readonly PricePeriod[],
	setting: PriceSetting,
	now: Temporal.Instant
): { beforeOre: number } | { notShown: NotShown } | null {
	const { offer } = setting;
	if (!offer || offer.priceOre >= setting.priceOre) return null;
	const before = priceBeforeOffer(projectedHistory(history, setting, now), offer.from);
	if (before === null) return { notShown: 'no-earlier-price' };
	return before > offer.priceOre ? { beforeOre: before } : { notShown: 'not-higher' };
}
