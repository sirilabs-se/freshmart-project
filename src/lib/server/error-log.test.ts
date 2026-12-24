import { describe, expect, it } from 'vitest';
import { describeError } from './error-log.ts';

const secret = 'anna@example.com';

/** As Drizzle and pg make them. */
function failedQuery(code: string, reason: string) {
	const cause = Object.assign(new Error(reason), {
		severity: 'ERROR',
		code,
		detail: `Key (email)=(${secret}) already exists.`
	});
	// A parameter with a line that looks like a stack frame.
	return new Error(`Failed query: insert …\nparams: ${secret}\n    at ${secret}`, { cause });
}

describe('describeError', () => {
	it("gives the code, the database's reason and the frames, but no parameter or detail", () => {
		const text = describeError(failedQuery('42501', 'permission denied for table notifications'));
		expect(text).toContain('[42501]: permission denied for table notifications');
		expect(text).toMatch(/\n\s+at .+error-log\.test\.ts/);
		expect(text).not.toContain(secret);
		expect(text).not.toContain('params');
	});

	it('leaves out a reason that quotes the value', () => {
		const text = describeError(failedQuery('22P02', `invalid input syntax: "${secret}"`));
		expect(text).toContain('[22P02]');
		expect(text).not.toContain(secret);
	});

	it('writes no message of any other error', () => {
		const error = Object.assign(new TypeError(`Invalid URL: ${secret}`), { code: 'ERR_INVALID' });
		expect(describeError(error)).toMatch(/^TypeError \[ERR_INVALID\]\n\s+at /);
		expect(describeError(error)).not.toContain(secret);
		expect(describeError(secret)).not.toContain(secret);
	});
});
