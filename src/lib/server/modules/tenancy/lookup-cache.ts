// Keeps answers in memory for a while, "not found" included. A failed lookup is never kept.

export type LookupCache<T> = (key: string, load: () => Promise<T>) => Promise<T>;

export function createLookupCache<T>(options: {
	ttlMs: number;
	maxEntries: number;
	now?: () => number;
}): LookupCache<T> {
	const { ttlMs, maxEntries, now = Date.now } = options;
	// A Map keeps the order of insertion, which is also the order of expiry.
	const entries = new Map<string, { value: T; expires: number }>();

	return async (key, load) => {
		const hit = entries.get(key);
		if (hit && hit.expires > now()) return hit.value;
		entries.delete(key);

		const value = await load(); // if this throws, nothing is kept

		while (entries.size >= maxEntries) {
			const oldest = entries.keys().next();
			if (oldest.done) break;
			entries.delete(oldest.value);
		}
		entries.set(key, { value, expires: now() + ttlMs });
		return value;
	};
}
