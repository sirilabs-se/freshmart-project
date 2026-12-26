/**
 * The address of a picture from its key, or null. A key is a sample drawing in static/sample/, or
 * an upload, `<store>/<name>`, whose address leaves the store out: /media finds it from the
 * hostname.
 */
export function imageUrl(key: string | null): string | null {
	if (!key) return null;
	if (/^sample\/[a-z0-9-]+\.svg$/.test(key)) return `/${key}`;
	const upload = /^[0-9a-f-]{36}\/([0-9a-f]{32})$/.exec(key);
	return upload ? `/media/${upload[1]}-1200.webp` : null;
}
