/** `address` as a path on the site `base`, or `/` if it would lead anywhere else. */
export function sameSitePath(address: string, base: URL): string {
	const target = URL.parse(address, base);
	if (!target || target.origin !== base.origin) return '/';
	// `//host` as a path would be read as another site.
	if (target.pathname.startsWith('//')) return '/';
	return target.pathname + target.search;
}

/**
 * The same address without a slash at the end, or null if it has none. It always starts with one
 * slash only, so it cannot be read as another site.
 */
export function withoutEndSlash({ pathname, search }: URL): string | null {
	if (pathname === '/' || !pathname.endsWith('/')) return null;
	return `/${pathname.replace(/^\/+|\/+$/g, '')}${search}`;
}
