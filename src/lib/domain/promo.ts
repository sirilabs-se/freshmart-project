// The rules of a promo code (docs/data-model.md, Cart and orders, and "First order").

/** Far more than a code: longer input is not looked at. */
const mostTyped = 100;
const codePattern = /^[A-ZÅÄÖ0-9-]{3,30}$/;

/** What someone typed as a code is stored, or null if no code can be written so. */
export function normalizedCode(typed: string): string | null {
	if (typed.length > mostTyped) return null;
	const code = typed.trim().normalize('NFC').toUpperCase();
	return codePattern.test(code) ? code : null;
}

export type PromoRules = {
	/** It works from here… */
	startsAt: Date | null;
	/** …until just before here. */
	endsAt: Date | null;
	isActive: boolean;
	firstOrderOnly: boolean;
};

export type PromoProblem = 'unknown' | 'expired' | 'sign-in' | 'not-first';

/**
 * Why the code gives no discount, or null. The first reason that holds is given. A missing code,
 * one that is turned off and one that has not started look the same. Whether a signed-in customer
 * has ordered before is asked only when nothing else is in the way.
 */
export function promoProblem(
	promo: PromoRules | null | undefined,
	now: Date,
	signedIn: boolean
): Exclude<PromoProblem, 'not-first'> | null {
	if (!promo?.isActive || (promo.startsAt && now < promo.startsAt)) return 'unknown';
	if (promo.endsAt && now >= promo.endsAt) return 'expired';
	return promo.firstOrderOnly && !signedIn ? 'sign-in' : null;
}
