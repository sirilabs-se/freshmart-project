import { describe, expect, it, vi } from 'vitest';
import { createLookupCache } from './lookup-cache.ts';

function setup(maxEntries = 10) {
	let time = 0;
	const cache = createLookupCache<string | null>({ ttlMs: 60_000, maxEntries, now: () => time });
	return { cache, wait: (ms: number) => (time += ms) };
}

describe('the lookup cache', () => {
	it('keeps an answer, "not found" included, for 60 seconds', async () => {
		const { cache, wait } = setup();
		const load = vi.fn(() => Promise.resolve(null));
		await cache('a', load);
		wait(59_999);
		expect(await cache('a', load)).toBeNull();
		expect(load).toHaveBeenCalledTimes(1);
		wait(1);
		await cache('a', load);
		expect(load).toHaveBeenCalledTimes(2);
	});

	it('never keeps a failed lookup', async () => {
		const { cache } = setup();
		await expect(cache('a', () => Promise.reject(new Error('database down')))).rejects.toThrow(
			'database down'
		);
		expect(await cache('a', () => Promise.resolve('found'))).toBe('found');
	});

	it('keeps at most the given number of answers, dropping the oldest', async () => {
		const { cache } = setup(2);
		const load = vi.fn(() => Promise.resolve('x'));
		await cache('a', load);
		await cache('b', load);
		await cache('c', load);
		expect(load).toHaveBeenCalledTimes(3);
		await cache('c', load);
		await cache('b', load);
		expect(load).toHaveBeenCalledTimes(3);
		await cache('a', load);
		expect(load).toHaveBeenCalledTimes(4);
	});
});
