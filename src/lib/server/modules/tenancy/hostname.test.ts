import { describe, expect, it } from 'vitest';
import { hostPlace, normalizeHostname } from './hostname.ts';

describe('normalizeHostname', () => {
	it('ignores upper case and a dot at the end', () => {
		expect(normalizeHostname('Shop.Example.SE.')).toBe('shop.example.se');
	});
});

describe('hostPlace', () => {
	const place = (hostname: string) => hostPlace(hostname, 'freshmart.se');

	it('finds platform admin and the platform domain itself', () => {
		expect(place('admin.freshmart.se')).toEqual({ kind: 'platform-admin' });
		expect(place('ADMIN.freshmart.se.')).toEqual({ kind: 'platform-admin' });
		expect(place('freshmart.se')).toEqual({ kind: 'platform-domain' });
	});

	it('takes exactly one label before the platform domain as the slug', () => {
		expect(place('anna.freshmart.se')).toEqual({ kind: 'store-slug', slug: 'anna' });
		expect(place('Anna.FreshMart.se.')).toEqual({ kind: 'store-slug', slug: 'anna' });
		expect(place('a.b.freshmart.se')).toEqual({ kind: 'nothing' });
		expect(place('.freshmart.se')).toEqual({ kind: 'nothing' });
	});

	it('treats any other hostname as a possible own domain', () => {
		expect(place('Shop.Example.se.')).toEqual({ kind: 'own-domain', hostname: 'shop.example.se' });
		// Ends with the platform domain's text, but is not under it.
		expect(place('notfreshmart.se')).toEqual({ kind: 'own-domain', hostname: 'notfreshmart.se' });
	});
});
