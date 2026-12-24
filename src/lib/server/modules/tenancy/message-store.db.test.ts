// What a message says about its store, read for that store only.
import { afterAll, beforeAll, expect, it } from 'vitest';
import type pg from 'pg';
import { createWithTenant } from '#lib/server/db/tenant.ts';
import { appPool, platformPool } from '../../../../../tests/db/connections.ts';
import { addStore } from '../../../../../tests/db/stores.ts';
import { messageStore } from './message-store.ts';

let platform: pg.Pool;
let app: pg.Pool;
beforeAll(() => {
	platform = platformPool();
	app = appPool();
});
afterAll(async () => {
	await Promise.all([platform.end(), app.end()]);
});

it("reads the store's own name and reply address", async () => {
	const withTenant = createWithTenant(app);
	const [a, b] = [await addStore(platform, 'mail-a'), await addStore(platform, 'mail-b')];
	await platform.query(
		"update tenant_settings set contact_email = 'a@example.com', brand_color = '#7a2e1d' where tenant_id = $1",
		[a.tenantId]
	);
	expect(await withTenant(a.tenantId, messageStore)).toEqual({
		name: a.name,
		contactEmail: 'a@example.com',
		brandColor: '#7a2e1d',
		accentColor: null
	});
	expect(await withTenant(b.tenantId, messageStore)).toMatchObject({
		name: b.name,
		contactEmail: null
	});
});
