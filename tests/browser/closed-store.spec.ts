// A suspended store shows the closed page on every address (TEN-5), and opens again within
// 60 seconds, when the hostname lookup is no longer kept in memory. In its own file, so the
// wait runs alongside the other files.
import { expect, test } from '@playwright/test';
import type pg from 'pg';
import { platformPool } from '../db/connections.ts';
import { addStore, type TestStore } from '../db/stores.ts';
import { request } from './http.ts';

let platform: pg.Pool;
let store: TestStore;

test.beforeAll(async () => {
	platform = platformPool();
	store = await addStore(platform, 'closed');
	// Suspended before any request, so no earlier answer is kept in memory.
	await platform.query("update tenants set status = 'suspended' where id = $1", [store.tenantId]);
});
test.afterAll(async () => {
	await platform.end();
});

test('a suspended store is closed on every address, and opens again within 60 seconds', async () => {
	test.setTimeout(90_000);
	const host = `${store.slug}.localhost`;

	for (const path of ['/', '/admin', '/no-such-page', '/platform/']) {
		const reply = await request(host, path);
		expect(reply.status, path).toBe(503);
		expect(reply.headers['cache-control'], path).toBe('no-store');
		expect(reply.body, path).toContain('Butiken har stängt för tillfället.');
		expect(reply.body.toLowerCase(), path).not.toContain(store.name.toLowerCase());
	}

	await platform.query("update tenants set status = 'active' where id = $1", [store.tenantId]);
	const opened = Date.now();
	await expect
		.poll(async () => (await request(host)).status, { timeout: 61_000, intervals: [1000] })
		.toBe(200);
	expect(Date.now() - opened).toBeLessThanOrEqual(61_000);
	expect((await request(host)).body).toContain(store.name);
});
