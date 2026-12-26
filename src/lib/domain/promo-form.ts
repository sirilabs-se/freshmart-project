// The rules of the promo code form (ADM-5). A code works from its first day to the end of its
// last, days of the shop. Uses Temporal: server only.
import { shopDate, startOfShopDay } from './prices.ts';
import { normalizedCode } from './promo.ts';

export type PromoValues = {
	code: string;
	percent: string;
	/** Empty: no limit. */
	firstDay: string;
	lastDay: string;
	firstOrderOnly: boolean;
	isActive: boolean;
};

export type PromoFormProblem = 'code' | 'code-taken' | 'percent' | 'date' | 'date-order';

export type PromoProblems = Partial<
	Record<'code' | 'percent' | 'firstDay' | 'lastDay', PromoFormProblem>
>;

const date = (text: string) => {
	// From this century: a year such as 0001 is a slip, and has no midnight in the shop's zone.
	if (!/^20\d{2}-\d{2}-\d{2}$/.test(text)) return null;
	try {
		return Temporal.PlainDate.from(text, { overflow: 'reject' });
	} catch {
		return null;
	}
};
const moment = (day: Temporal.PlainDate) => new Date(startOfShopDay(day).epochMilliseconds);

export function readPromo(values: PromoValues) {
	const problems: PromoProblems = {};
	const code = normalizedCode(values.code);
	if (!code) problems.code = 'code';
	const text = values.percent.trim();
	const percent = /^\d{1,3}$/.test(text) ? Number(text) : 0;
	if (percent < 1 || percent > 100) problems.percent = 'percent';
	const first = date(values.firstDay.trim());
	const last = date(values.lastDay.trim());
	if (values.firstDay.trim() && !first) problems.firstDay = 'date';
	if (values.lastDay.trim() && !last) problems.lastDay = 'date';
	if (first && last && Temporal.PlainDate.compare(last, first) < 0) problems.lastDay = 'date-order';
	return {
		fields: {
			code: code ?? '',
			percent,
			startsAt: first && moment(first),
			endsAt: last && moment(last.add({ days: 1 })),
			firstOrderOnly: values.firstOrderOnly,
			isActive: values.isActive
		},
		problems
	};
}

/** The first and last day of a stored code, as the form shows them. */
export function promoDays(startsAt: Date | null, endsAt: Date | null) {
	const day = (milliseconds: number) =>
		shopDate(Temporal.Instant.fromEpochMilliseconds(milliseconds)).toString();
	return {
		firstDay: startsAt ? day(startsAt.getTime()) : '',
		// It ends just before this moment.
		lastDay: endsAt ? day(endsAt.getTime() - 1) : ''
	};
}

export type CodeStatus = 'works' | 'planned' | 'expired' | 'off';

export function codeStatus(
	promo: { startsAt: Date | null; endsAt: Date | null; isActive: boolean },
	now: Date
): CodeStatus {
	if (!promo.isActive) return 'off';
	if (promo.endsAt && now >= promo.endsAt) return 'expired';
	return promo.startsAt && now < promo.startsAt ? 'planned' : 'works';
}
