// How long data is kept (docs/data-model.md, Keeping and deleting data): every period, for the
// nightly job and for the pages that check the same limits. Days and hours have a fixed length;
// months and years follow the calendar in the shop's time zone.
// Uses Temporal only inside the functions, which run on the server.
import { shopTimeZone } from './prices.ts';

const hour = 60 * 60_000;
const day = 24 * hour;

/** A guest's cart, after its last change. */
export const guestCartLifeMs = 30 * day;
/** The cart of a signed-in customer, after its last change. */
export const accountCartLifeMonths = 12;
/** A platform admin's session, from sign-in. It is not extended. */
export const platformSessionLifeMs = 12 * hour;
/** How far back the orders in the platform's list of stores are counted. */
export const recentOrdersMs = 30 * day;
/** Sessions and email links, after they expire. */
export const expiredKeptMs = day;
/** An upload that no row uses is deleted after this. */
export const unusedPictureKeptMs = day;
/** A CSV preview, so that "Import" works without the file. */
export const productImportKeptMs = day;
/** The counts of the rate limits, after their window started. The longest window is 24 hours. */
export const rateLimitKeptMs = 2 * day;
/** An account that never confirmed its email, invites never accepted included. */
export const unconfirmedLifeMs = 30 * day;
/** A customer account that is not used: the warning, then the deletion. */
export const unusedWarnMonths = 23;
export const unusedDeleteMonths = 24;
/** How long a warned account is kept at least. The email says this number. */
export const warningNoticeMs = 30 * day;
/** The recipient and content of a message, after it was sent or failed. */
export const messageKeptMs = 30 * day;
/** The private link of an order, after it was placed. */
export const orderLinkLifeMs = 90 * day;
/** Phone, email, door code and note of an order, after delivery or cancellation. */
export const orderContactKeptMonths = 12;
/**
 * Whole calendar years an order is kept after the year it was delivered or cancelled. The law
 * says seven after the financial year ends, which can be in the next calendar year.
 */
export const orderKeptYears = 8;

const inShop = (moment: Date) =>
	Temporal.Instant.fromEpochMilliseconds(moment.getTime()).toZonedDateTimeISO(shopTimeZone);

/** The same time of day, this many months earlier: a month before 31 March is in February. */
export function monthsBefore(moment: Date, months: number): Date {
	return new Date(inShop(moment).subtract({ months }).epochMilliseconds);
}

/** Orders that ended before this moment are deleted. */
export function ordersDeletedBefore(now: Date): Date {
	const first = inShop(now)
		.subtract({ years: orderKeptYears })
		.with({ month: 1, day: 1 })
		.startOfDay();
	return new Date(first.epochMilliseconds);
}
