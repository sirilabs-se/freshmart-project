import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { latestAnswer } from './latest-answer.ts';

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

/** Questions that are answered by hand. */
function setUp() {
	const asked: { text: string; signal: AbortSignal; answer: (value: string) => void }[] = [];
	const used: (string | null)[] = [];
	const search = latestAnswer<string>(
		(text, signal) => new Promise((answer) => asked.push({ text, signal, answer })),
		(answer) => used.push(answer)
	);
	return { asked, used, search };
}

describe('latestAnswer', () => {
	it('asks only when typing pauses', async () => {
		const { asked, search } = setUp();
		search.ask('ap');
		await vi.advanceTimersByTimeAsync(100);
		search.ask('app');
		await vi.advanceTimersByTimeAsync(199);
		expect(asked).toHaveLength(0);
		await vi.advanceTimersByTimeAsync(1);
		expect(asked.map((each) => each.text)).toEqual(['app']);
	});

	it('cancels the question before, and ignores its late answer', async () => {
		const { asked, used, search } = setUp();
		search.ask('ap');
		await vi.advanceTimersByTimeAsync(200);
		search.ask('app');
		expect(asked[0].signal.aborted).toBe(true);
		await vi.advanceTimersByTimeAsync(200);
		asked[1].answer('new');
		asked[0].answer('old');
		await vi.advanceTimersByTimeAsync(0);
		expect(used).toEqual(['new']);
	});

	it('gives null when a question fails, and nothing after cancel', async () => {
		const used: unknown[] = [];
		const failing = latestAnswer(
			() => Promise.reject(new Error('offline')),
			(answer) => used.push(answer)
		);
		failing.ask('ap');
		await vi.advanceTimersByTimeAsync(200);
		expect(used).toEqual([null]);
		failing.ask('app');
		failing.cancel();
		await vi.advanceTimersByTimeAsync(500);
		expect(used).toEqual([null]);
	});
});
