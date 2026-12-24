// findStore(): the hostname decides the store (TEN-2).
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type pg from 'pg';
import { createReadPlatform } from '#lib/server/db/platform-read.ts';
import { createWithTenant } from '#lib/server/db/tenant.ts';
import { appPool, platformPool } from '../../../../../tests/db/connections.ts';
import { addStore, type TestStore } from '../../../../../tests/db/stores.ts';
import { createFindStore, type FindStore } from './find-store.ts';

const domain = 'freshmart.test';

let platform: pg.Pool;
let app: pg.Pool;
let a: TestStore;
let b: TestStore;
/** A finder with no cache, so each test sees the database as it is. */
let findStore: FindStore;

beforeAll(async () => {
	platform = platformPool();
	app = appPool();
	findStore = createFindStore(
		{ readPlatform: createReadPlatform(app), withTenant: createWithTenant(app) },
		{ ttlMs: 0, maxEntries: 1 }
	);
	a = await addStore(platform, 'a');
	b = await addStore(platform, 'b');
	await platform.query(
		`insert into tenant_domains (tenant_id, hostname, is_primary, verified_at) values
			($1, $2, true, now()), ($1, $3, false, now())`,
		[b.tenantId, `shop-${b.slug}.example.se`, `old-${b.slug}.example.se`]
	);
	await platform.query("update tenant_settings set default_locale = 'en' where tenant_id = $1", [
		b.tenantId
	]);
});
afterAll(async () => {
	await Promise.all([platform.end(), app.end()]);
});

describe('findStore', () => {
	it('finds a store by <slug>.PLATFORM_DOMAIN, ignoring upper case and a dot at the end', async () => {
		const expected = {
			id: a.tenantId,
			slug: a.slug,
			name: a.name,
			status: 'active',
			defaultLocale: 'sv',
			primaryHostname: null
		};
		expect(await findStore(`${a.slug}.${domain}`, domain)).toEqual(expected);
		expect(await findStore(`${a.slug.toUpperCase()}.${domain.toUpperCase()}.`, domain)).toEqual(
			expected
		);
	});

	it('finds a store by a verified own domain, with its primary domain and language', async () => {
		const expected = {
			id: b.tenantId,
			slug: b.slug,
			name: b.name,
			status: 'active',
			defaultLocale: 'en',
			primaryHostname: `shop-${b.slug}.example.se`
		};
		expect(await findStore(`old-${b.slug}.example.se`, domain)).toEqual(expected);
		expect(await findStore(`SHOP-${b.slug}.example.se.`, domain)).toEqual(expected);
		expect(await findStore(`${b.slug}.${domain}`, domain)).toEqual(expected);
	});

	it('finds nothing for an unverified domain, two labels, the platform domain or admin', async () => {
		for (const hostname of [
			`${a.slug}.example.se`, // unverified
			`x.${a.slug}.${domain}`,
			domain,
			`admin.${domain}`,
			`nobody.${domain}`,
			'nobody.example.se'
		]) {
			expect(await findStore(hostname, domain), hostname).toBeNull();
		}
	});

	it('reports a suspended store as suspended', async () => {
		await platform.query("update tenants set status = 'suspended' where id = $1", [a.tenantId]);
		try {
			expect(await findStore(`${a.slug}.${domain}`, domain)).toMatchObject({ status: 'suspended' });
		} finally {
			await platform.query("update tenants set status = 'active' where id = $1", [a.tenantId]);
		}
	});
});
