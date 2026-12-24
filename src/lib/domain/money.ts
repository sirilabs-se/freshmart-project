// Amounts are integers in öre (docs/agents/RULES.md, Data). Everything else is an error.

/** Throws unless `value` is a whole number of öre, 0 or more. */
export function assertOre(value: number, name = 'amount'): void {
	if (!Number.isSafeInteger(value) || value < 0)
		throw new RangeError(`${name} must be a whole number of öre, 0 or more, not ${value}`);
}

/** Throws unless `value` is a whole number, 0 or more. */
export function assertCount(value: number, name: string): void {
	if (!Number.isSafeInteger(value) || value < 0)
		throw new RangeError(`${name} must be a whole number, 0 or more, not ${value}`);
}

/**
 * The one place that rounds. Divides whole numbers, 0 or more, with integers only:
 * `half-up` rounds to the nearest, with a half rounded up; `down` drops the remainder.
 */
export function divide(numerator: number, denominator: number, mode: 'half-up' | 'down'): number {
	assertCount(numerator, 'numerator');
	if (!Number.isSafeInteger(denominator) || denominator <= 0)
		throw new RangeError(`denominator must be a whole number above 0, not ${denominator}`);
	// Half up: floor(n / d + 1/2) = floor((2n + d) / 2d). The remainder (%) keeps it exact.
	const [n, d] =
		mode === 'down' ? [numerator, denominator] : [2 * numerator + denominator, 2 * denominator];
	if (!Number.isSafeInteger(n) || !Number.isSafeInteger(d))
		throw new RangeError('amount too large to divide exactly');
	return (n - (n % d)) / d;
}
