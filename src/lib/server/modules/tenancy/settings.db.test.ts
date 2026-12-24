import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type pg from 'pg';
import { createWithTenant } from '#lib/server/db/tenant.ts';
import { appPool, platformPool } from '../../../../../tests/db/connections.ts';
import { addStore, type TestStore } from '../../../../../tests/db/stores.ts';
import { storeSettings } from './settings.ts';

let platform: pg.Pool;
let app: pg.Pool;
let a: TestStore;
let b: TestStore;

beforeAll(async () => {
	platform = platformPool();
	app = appPool();
	a = await addStore(platform, 'settings-a');
	b = await addStore(platform, 'settings-b');
	await platform.query(
		`update tenant_settings set tagline = 'Tagline A', facebook_url = 'javascript:alert(1)',
			instagram_url = 'https://instagram.example/a' where tenant_id = $1`,
		[a.tenantId]
	);
	await platform.query("update tenant_settings set tagline = 'Tagline B' where tenant_id = $1", [
		b.tenantId
	]);
});
afterAll(async () => {
	await app.end();
	await platform.end();
});

describe('storeSettings', () => {
	const settingsOf = (store: TestStore) => createWithTenant(app)(store.tenantId, storeSettings);

	it("gives each store its own settings and never another store's", async () => {
		expect((await settingsOf(a))?.tagline).toBe('Tagline A');
		expect((await settingsOf(b))?.tagline).toBe('Tagline B');
	});

	it('gives only web addresses as social links', async () => {
		const settings = await settingsOf(a);
		expect(settings?.facebookUrl).toBeNull();
		expect(settings?.instagramUrl).toBe('https://instagram.example/a');
	});
});
