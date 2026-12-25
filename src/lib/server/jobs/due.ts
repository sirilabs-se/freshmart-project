// When the nightly job falls due: 03:00 in the shop, also on the days the clocks change.
import { shopTimeZone } from '#lib/domain/prices.ts';

const hourOfRun = 3;

/** The latest 03:00 in the shop that is not after `now`. */
export function lastDue(now: Date): Date {
	const here = Temporal.Instant.fromEpochMilliseconds(now.getTime()).toZonedDateTimeISO(
		shopTimeZone
	);
	let due = here.with({ hour: hourOfRun, minute: 0, second: 0, millisecond: 0 });
	if (due.epochMilliseconds > now.getTime()) due = due.subtract({ days: 1 });
	return new Date(due.epochMilliseconds);
}
