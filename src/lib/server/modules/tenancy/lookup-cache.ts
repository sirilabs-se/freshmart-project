// Keeps answers in memory for a while, "not found" included. A failed lookup is never kept.

export type LookupCache<T> = ((key: string, load: () => Promise<T>) => Promise<T>) & {
	/** Drops the kept answers that match. */
	forget(matches: (value: T) => boolean): void;
};

export function createLookupCache<T>(options: {
	ttlMs: number;
	maxEntries: number;
	now?: () => number;
}): LookupCache<T> {
	const { ttlMs, maxEntries, now = Date.now } = options;
	// A Map keeps the order of insertion, which is also the order of expiry.
	const entries = new Map<string, { value: T; expires: number }>();

	// Counts the calls to forget: an answer read before one may be old, and is not kept.
	let forgotten = 0;

	const cache = async (key: string, load: () => Promise<T>) => {
		const hit = entries.get(key);
		if (hit && hit.expires > now()) return hit.value;
		entries.delete(key);

		const before = forgotten;
		const value = await load(); // if this throws, nothing is kept
		if (before !== forgotten) return value;

		while (entries.size >= maxEntries) {
			const oldest = entries.keys().next();
			if (oldest.done) break;
			entries.delete(oldest.value);
		}
		entries.set(key, { value, expires: now() + ttlMs });
		return value;
	};
	return Object.assign(cache, {
		forget(matches: (value: T) => boolean) {
			forgotten++;
			for (const [key, { value }] of entries) if (matches(value)) entries.delete(key);
		}
	});
}
