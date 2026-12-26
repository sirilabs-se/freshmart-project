// The hostname decides the store (TEN-2, TEN-5, TEN-7). Stores are added as fm_platform.
import { expect, test } from '@playwright/test';
import { randomUUID } from 'node:crypto';
import type pg from 'pg';
import { platformPool } from '../db/connections.ts';
import { addStore, type TestStore } from '../db/stores.ts';
import { at, request, type Reply } from './http.ts';

let platform: pg.Pool;
let a: TestStore;
let b: TestStore;
let c: TestStore;
let primary: string;
let other: string;

test.beforeAll(async () => {
	platform = platformPool();
	a = await addStore(platform, 'a');
	b = await addStore(platform, 'b');
	c = await addStore(platform, 'c');
	primary = `shop-${c.slug}.example.se`;
	other = `old-${c.slug}.example.se`;
	await platform.query(
		`insert into tenant_domains (tenant_id, hostname, is_primary, verified_at) values
			($1, $2, true, now()), ($1, $3, false, now())`,
		[c.tenantId, primary, other]
	);
});
test.afterAll(async () => {
	await platform.end();
});

const store = (s: TestStore) => `${s.slug}.localhost`;

test('two stores on two hostnames each show their own name', async ({ page }) => {
	await page.goto(at(store(a)));
	await expect(page.getByRole('banner')).toContainText(a.name);
	await page.goto(at(store(b)));
	await expect(page.getByRole('banner')).toContainText(b.name);
	await expect(page.getByRole('banner')).not.toContainText(a.name);
});

test('an unknown address inside a store gives 404 with the store name', async ({ page }) => {
	const response = await page.goto(at(store(a), '/no-such-page'));
	expect(response?.status()).toBe(404);
	await expect(page.getByRole('banner').getByText(a.name)).toBeVisible();
	await expect(page.getByRole('heading', { name: 'Sidan finns inte' })).toBeVisible();
});

test('platform admin is only on admin.PLATFORM_DOMAIN', async ({ page }) => {
	const response = await page.goto(at('admin.localhost'));
	// Without a session it is the sign-in, in English unless another language is chosen.
	expect(response?.url()).toBe(at('admin.localhost', '/platform/login'));
	await expect(page.getByRole('heading', { name: 'Platform administration' })).toBeVisible();
	expect((await request('admin.localhost', '/platform/')).headers.location).toBe('/platform/login');

	expect((await request(store(a), '/platform')).status).toBe(404);
	for (const path of ['/admin', '/no-such-page', '/a?x=1'])
		expect((await request('admin.localhost', path)).status, path).toBe(404);
});

test.describe('the plain 404', () => {
	const hosts = () => [
		`nobody-${randomUUID().slice(0, 8)}.localhost`,
		`${a.slug}.example.se`, // a domain that is not verified
		`x.${a.slug}.localhost`,
		'localhost'
	];

	/** Everything in a reply that could name someone. */
	const visible = (reply: Reply) => `${JSON.stringify(reply.headers)}\n${reply.body}`.toLowerCase();

	test('is the same for every hostname that is not a store, and names nobody', async () => {
		const replies = await Promise.all(hosts().map((host) => request(host)));
		const forbidden = ['freshmart', 'fresh mart', ...[a, b, c].flatMap((s) => [s.name, s.slug])];

		for (const reply of replies) {
			expect(reply.status).toBe(404);
			expect(reply.headers['cache-control']).toBe('no-store');
			expect(reply.headers['content-type']).toBe('text/html; charset=utf-8');
			expect(reply.body).toBe(replies[0].body);
			for (const word of forbidden) expect(visible(reply)).not.toContain(word.toLowerCase());
			expect(reply.body).not.toMatch(/<link|<img|<script/);
		}
		expect(replies[0].body).toContain('<html lang="sv">');
		expect(replies[0].body).toContain('Sidan finns inte');
	});

	test('is in English with the English language cookie', async () => {
		const reply = await request('localhost', '/', {
			headers: { cookie: 'PARAGLIDE_LOCALE=en' }
		});
		expect(reply.body).toContain('<html lang="en">');
		expect(reply.body).toContain('Page not found');
	});

	test('is also what /platform gives, with or without a slash at the end', async () => {
		const plain = (await request('localhost')).body;
		for (const host of [store(a), `nobody-${randomUUID().slice(0, 8)}.localhost`]) {
			for (const path of ['/platform', '/platform/', '/platform/login']) {
				const reply = await request(host, path);
				expect(reply.status, `${host}${path}`).toBe(404);
				expect(reply.body, `${host}${path}`).toBe(plain);
			}
		}
	});
});

test.describe('a hostname that is not the primary one', () => {
	test('redirects there with path and query kept, cached for at most an hour', async () => {
		for (const host of [store(c), other, `${c.slug.toUpperCase()}.LOCALHOST.`]) {
			const reply = await request(host, '/some/page?q=1&x=2');
			expect(reply.status, host).toBe(308);
			expect(reply.headers.location, host).toBe(at(primary, '/some/page?q=1&x=2'));
			expect(reply.headers['cache-control'], host).toBe('max-age=3600');
		}
	});

	test('does not redirect on the primary domain itself, so there is no loop', async () => {
		const reply = await request(primary);
		expect(reply.status).toBe(200);
		expect(reply.body).toContain(c.name);
	});
});

test('a form posted from another store is refused', async () => {
	const post = (origin: string) =>
		request(store(a), '/', {
			method: 'POST',
			headers: { origin, 'content-type': 'application/x-www-form-urlencoded' },
			body: 'x=1'
		});
	const fromB = await post(at(store(b)).slice(0, -1));
	expect(fromB.status).toBe(403);
	const fromA = await post(at(store(a)).slice(0, -1));
	expect(fromA.status).not.toBe(403);
});
