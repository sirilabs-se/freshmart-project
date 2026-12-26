/**
 * The address of a picture from its key, or null. Until uploads (task 6.1b) the only pictures are
 * the sample drawings in static/sample/.
 */
export function imageUrl(key: string | null): string | null {
	return key && /^sample\/[a-z0-9-]+\.svg$/.test(key) ? `/${key}` : null;
}
