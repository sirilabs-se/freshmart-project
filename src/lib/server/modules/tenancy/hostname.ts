// What a hostname points to. Pure, so it is unit tested without a database.

/** The name that links to a store use: its own domain, or else its name under the platform's. */
export function mainHostname(primary: string | null, slug: string, platformDomain: string) {
	return primary ?? `${slug}.${normalizeHostname(platformDomain)}`;
}

/** Lower case, without a dot at the end: `Shop.Example.se.` is `shop.example.se`. */
export function normalizeHostname(hostname: string): string {
	return hostname.toLowerCase().replace(/\.$/, '');
}

/** True for the platform domain and the names below it, never for a store's own domain. */
export function isPlatformName(hostname: string, platformDomain: string): boolean {
	const host = normalizeHostname(hostname);
	const domain = normalizeHostname(platformDomain);
	return host === domain || host.endsWith(`.${domain}`);
}

export type HostPlace =
	| { kind: 'platform-admin' }
	| { kind: 'platform-domain' }
	| { kind: 'store-slug'; slug: string }
	| { kind: 'own-domain'; hostname: string }
	| { kind: 'nothing' };

/**
 * `admin.<domain>` is platform admin, `<slug>.<domain>` a store, with exactly one label before
 * the domain. Any other name under the platform domain points nowhere. Hostnames outside it may
 * be a store's own domain.
 */
export function hostPlace(hostname: string, platformDomain: string): HostPlace {
	const host = normalizeHostname(hostname);
	const domain = normalizeHostname(platformDomain);
	if (host === domain) return { kind: 'platform-domain' };
	if (host === `admin.${domain}`) return { kind: 'platform-admin' };
	if (host.endsWith(`.${domain}`)) {
		const label = host.slice(0, -domain.length - 1);
		return label && !label.includes('.')
			? { kind: 'store-slug', slug: label }
			: { kind: 'nothing' };
	}
	return host ? { kind: 'own-domain', hostname: host } : { kind: 'nothing' };
}
