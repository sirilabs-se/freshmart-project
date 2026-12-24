import { describe, expect, it } from 'vitest';
import {
	comparisonPrice,
	currentPrice,
	offerToShow,
	priceBeforeOffer,
	savingPercent,
	pricePeriods,
	startOfShopDay,
	type PricePeriod,
	type PriceSetting
} from './prices.ts';

const day = (text: string) => Temporal.PlainDate.from(text);
/** A moment in the shop's time, such as '2026-05-10T12:00'. */
const at = (text: string) =>
	Temporal.PlainDateTime.from(text).toZonedDateTime('Europe/Stockholm').toInstant();
const period = (priceOre: number, from: string, to: string | null): PricePeriod => ({
	priceOre,
	validFrom: at(from),
	validTo: to ? at(to) : null
});
const offer = (priceOre: number, from: string, to: string) => ({
	priceOre,
	from: day(from),
	to: day(to)
});

describe('the current price', () => {
	const setting: PriceSetting = { priceOre: 2000, offer: offer(1500, '2026-05-10', '2026-05-16') };

	it.each([
		['the day before the offer', '2026-05-09', 2000, false],
		['its first day', '2026-05-10', 1500, true],
		['its last day', '2026-05-16', 1500, true],
		['the day after', '2026-05-17', 2000, false]
	])('on %s', (_name, today, priceOre, isOffer) => {
		expect(currentPrice(setting, day(today))).toEqual({ priceOre, isOffer });
	});

	it('ignores an offer price that is not below the normal price', () => {
		for (const price of [2000, 2500]) {
			const same = { priceOre: 2000, offer: offer(price, '2026-05-10', '2026-05-16') };
			expect(currentPrice(same, day('2026-05-12'))).toEqual({ priceOre: 2000, isOffer: false });
		}
	});

	it('refuses negative prices, fractions of öre and an offer that ends before it starts', () => {
		expect(() => currentPrice({ priceOre: -1, offer: null }, day('2026-05-10'))).toThrow();
		expect(() => currentPrice({ priceOre: 10.5, offer: null }, day('2026-05-10'))).toThrow();
		const backwards = { priceOre: 2000, offer: offer(1500, '2026-05-16', '2026-05-10') };
		expect(() => currentPrice(backwards, day('2026-05-12'))).toThrow();
	});
});

describe('the price before an offer', () => {
	// The 30 days before an offer from 31 May are 1 May to 30 May.
	const from = day('2026-05-31');

	it('leaves out a price that ended just before the 30 days', () => {
		const history = [
			period(1000, '2026-01-01T00:00', '2026-05-01T00:00'),
			period(2000, '2026-05-01T00:00', null)
		];
		expect(priceBeforeOffer(history, from)).toBe(2000);
	});

	it('counts a price that lasted partly into them', () => {
		const history = [
			period(1000, '2026-01-01T00:00', '2026-05-01T00:01'),
			period(2000, '2026-05-01T00:01', null)
		];
		expect(priceBeforeOffer(history, from)).toBe(1000);
	});

	it('counts an earlier offer inside them, also one straight before this offer', () => {
		const history = [
			period(2000, '2026-01-01T00:00', '2026-05-24T00:00'),
			period(1200, '2026-05-24T00:00', '2026-05-31T00:00'),
			period(2000, '2026-06-07T00:00', null)
		];
		expect(priceBeforeOffer(history, from)).toBe(1200);
	});

	it('stays the price before the first cut when the offer price is lowered while it runs', () => {
		const history = [
			period(2000, '2026-01-01T00:00', '2026-05-31T00:00'),
			period(1500, '2026-05-31T00:00', '2026-06-03T12:00'),
			period(1200, '2026-06-03T12:00', null)
		];
		const setting = { priceOre: 2000, offer: offer(1200, '2026-05-31', '2026-06-06') };
		expect(offerToShow(setting, day('2026-06-04'), history)).toEqual({
			priceOre: 1200,
			beforeOre: 2000
		});
	});

	it('is unknown for a new product, which then shows no offer but keeps the offer price', () => {
		const setting = { priceOre: 2000, offer: offer(1500, '2026-05-31', '2026-06-06') };
		expect(priceBeforeOffer([], from)).toBeNull();
		expect(offerToShow(setting, from, [])).toBeNull();
		expect(currentPrice(setting, from).priceOre).toBe(1500);
	});

	it('shows no offer when the price before it is not higher than the offer price', () => {
		const setting = { priceOre: 2000, offer: offer(1500, '2026-05-31', '2026-06-06') };
		for (const earlier of [1500, 1400]) {
			const history = [period(earlier, '2026-05-01T00:00', '2026-05-31T00:00')];
			expect(offerToShow(setting, from, history), String(earlier)).toBeNull();
		}
	});

	it.each([
		// Summer time begins on 29 March 2026, so these 30 days are one hour short of 720.
		['to summer time', '2026-04-15', '2026-03-16'],
		// It ends on 25 October 2026, so these are one hour longer.
		['from summer time', '2026-11-10', '2026-10-11']
	])('counts 30 calendar days across a change %s', (_name, offerFrom, firstDay) => {
		const endingAt = (end: string) => [
			period(1000, '2026-01-01T00:00', end),
			period(2000, end, null)
		];
		expect(priceBeforeOffer(endingAt(`${firstDay}T00:00`), day(offerFrom))).toBe(2000);
		expect(priceBeforeOffer(endingAt(`${firstDay}T00:30`), day(offerFrom))).toBe(1000);
	});
});

describe('the periods for price_history', () => {
	const summer = { priceOre: 2000, offer: offer(1500, '2026-05-10', '2026-05-16') };

	it('are the normal price, the offer and the normal price again', () => {
		expect(pricePeriods(summer, at('2026-05-01T12:00'))).toEqual([
			period(2000, '2026-05-01T12:00', '2026-05-10T00:00'),
			period(1500, '2026-05-10T00:00', '2026-05-17T00:00'),
			period(2000, '2026-05-17T00:00', null)
		]);
	});

	it('start with the offer when it runs now, and are one period once it has ended', () => {
		expect(pricePeriods(summer, at('2026-05-12T12:00'))).toEqual([
			period(1500, '2026-05-12T12:00', '2026-05-17T00:00'),
			period(2000, '2026-05-17T00:00', null)
		]);
		expect(pricePeriods(summer, at('2026-05-17T00:00'))).toEqual([
			period(2000, '2026-05-17T00:00', null)
		]);
	});

	it('join neighbours with the same price', () => {
		const ignored = { priceOre: 2000, offer: offer(2000, '2026-05-10', '2026-05-16') };
		expect(pricePeriods(ignored, at('2026-05-01T12:00'))).toEqual([
			period(2000, '2026-05-01T12:00', null)
		]);
	});

	it('agree with the current price at every start and end, without gaps or overlaps', () => {
		const offers = [
			offer(1500, '2026-03-28', '2026-03-29'),
			offer(1500, '2026-10-25', '2026-10-25'),
			offer(1500, '2026-05-10', '2026-05-16'),
			offer(2500, '2026-05-10', '2026-05-16'),
			null
		];
		const moments = [
			'2026-03-27T23:59',
			'2026-03-28T00:00',
			'2026-05-12T08:00',
			'2026-10-26T00:00'
		];
		const priceAt = (setting: PriceSetting, moment: Temporal.Instant) =>
			currentPrice(setting, moment.toZonedDateTimeISO('Europe/Stockholm').toPlainDate()).priceOre;

		for (const o of offers) {
			for (const moment of moments) {
				const setting = { priceOre: 2000, offer: o };
				const periods = pricePeriods(setting, at(moment));
				expect(periods[0].validFrom).toEqual(at(moment));
				expect(periods.at(-1)?.validTo).toBeNull();
				periods.forEach((p, i) => {
					expect(p.priceOre).toBe(priceAt(setting, p.validFrom));
					if (!p.validTo) return;
					expect(periods[i + 1].validFrom).toEqual(p.validTo);
					expect(p.priceOre).toBe(priceAt(setting, p.validTo.subtract({ nanoseconds: 1 })));
					expect(periods[i + 1].priceOre).not.toBe(p.priceOre);
				});
			}
		}
	});

	it('put the start of a shop day at midnight in Stockholm', () => {
		expect(startOfShopDay(day('2026-05-10')).toString()).toBe('2026-05-09T22:00:00Z');
		expect(startOfShopDay(day('2026-12-10')).toString()).toBe('2026-12-09T23:00:00Z');
	});
});

describe('the comparison price', () => {
	it('is per kg, litre or piece, rounded half up to whole öre', () => {
		expect(comparisonPrice(2495, 500, 'g')).toEqual({ amountOre: 4990, per: 'kg' });
		expect(comparisonPrice(1000, 330, 'ml')).toEqual({ amountOre: 3030, per: 'l' });
		expect(comparisonPrice(1001, 2, 'piece')).toEqual({ amountOre: 501, per: 'piece' });
		expect(() => comparisonPrice(1000, 0, 'g')).toThrow(RangeError);
	});
});

describe('savingPercent', () => {
	it('is never rounded up, and nothing below one percent', () => {
		expect(savingPercent(8000, 10000)).toBe(20);
		expect(savingPercent(3990, 4990)).toBe(20);
		expect(savingPercent(8001, 10000)).toBe(19);
		expect(savingPercent(9901, 10000)).toBeNull();
		expect(savingPercent(9900, 10000)).toBe(1);
		expect(savingPercent(100, 100)).toBeNull();
	});
});
