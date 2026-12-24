// The shop around every page: the store's colours, texts and language (BRA-1 to BRA-3, QUA-5).
import { expect, test, type Page } from '@playwright/test';
import type pg from 'pg';
import { addSampleStores } from '../../scripts/db/sample.ts';
import { platformPool } from '../db/connections.ts';
import { testEnv } from '../db/env.ts';
import { addStore, type TestStore } from '../db/stores.ts';
import { at, request } from './http.ts';

let platform: pg.Pool;
/** A store with nothing filled in. */
let bare: TestStore;
/** Long texts, an unknown template and colours that are refused. */
let long: TestStore;
let closed: TestStore;

const freshmart = 'freshmart.localhost';
const akes = 'akes-livs.localhost';
const longText = 'Långaöppettidermedettenda ord '.repeat(4).replaceAll(' ', '');

test.beforeAll(async () => {
	platform = platformPool();
	await addSampleStores(testEnv.DATABASE_PLATFORM_URL ?? '');
	bare = await addStore(platform, 'bare');
	long = await addStore(platform, 'long');
	closed = await addStore(platform, 'shut');
	await platform.query('update tenants set name = $2 where id = $1', [long.tenantId, longText]);
	await platform.query(
		`update tenant_settings set template = 'no-such-template', tagline = $2, legal_name = $2,
			org_number = $2, contact_email = $2, contact_address = $2,
			brand_color = '#ffd400', accent_color = '#1f4e7a' where tenant_id = $1`,
		[long.tenantId, longText]
	);
	await platform.query(
		'update branches set opening_hours = $2, delivery_text = $2 where tenant_id = $1',
		[long.tenantId, longText]
	);
	await platform.query('update categories set name = $2 where tenant_id = $1', [
		long.tenantId,
		longText
	]);
	await platform.query("update tenant_settings set default_locale = 'en' where tenant_id = $1", [
		closed.tenantId
	]);
	await platform.query("update tenants set status = 'suspended' where id = $1", [closed.tenantId]);
});
test.afterAll(async () => {
	await platform.end();
});

const colour = (page: Page, name: string) =>
	page.evaluate(
		(variable) => getComputedStyle(document.documentElement).getPropertyValue(variable),
		`--color-${name}`
	);
const favicon = (page: Page) => page.locator('link[rel="icon"]').getAttribute('href');
const overflow = (page: Page) =>
	page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);

test('the two sample stores look different', async ({ page }) => {
	await page.goto(at(freshmart));
	await expect(page).toHaveTitle('Home | FreshMart');
	await expect(page.locator('meta[name="description"]')).toHaveAttribute(
		'content',
		'Fresh • Organic • Local'
	);
	const header = page.getByRole('banner');
	await expect(header).toContainText('Free delivery from 500\u00a0SEK');
	await expect(header).toContainText('Every day 07:00–22:00');
	await expect(header.getByRole('navigation', { name: 'Categories' })).toContainText(
		'Weekly deals'
	);
	const footer = page.getByRole('contentinfo');
	await expect(footer).toContainText('FreshMart Sample AB');
	await expect(footer).toContainText('000000-0000');
	await expect(footer.getByRole('link', { name: 'FreshMart on Facebook' })).toBeVisible();
	expect(await colour(page, 'brand-800')).toBe('#0d4f3c');
	const green = await favicon(page);
	expect(await page.content()).not.toContain('Åkes');

	await page.goto(at(akes));
	await expect(page).toHaveTitle('Hem | Åkes Livs');
	await expect(page.getByRole('banner')).not.toContainText('Fri leverans');
	await expect(page.getByRole('contentinfo')).toContainText('Mat från gårdar nära dig');
	await expect(page.getByRole('contentinfo')).toContainText('Åkes Livs Exempel HB');
	await expect(page.getByRole('contentinfo')).not.toContainText('Organisationsnummer');
	expect(await colour(page, 'brand-800')).toBe('#7a2e1f');
	expect(await colour(page, 'offer-400')).toBe('#8ecae6');
	expect(await favicon(page)).not.toBe(green);
	expect(await favicon(page)).toContain(encodeURIComponent('#7a2e1f'));
	expect((await page.content()).toLowerCase()).not.toContain('freshmart');
});

test("the first HTML already has the store's colours", async () => {
	const { body } = await request(akes);
	const head = body.slice(0, body.indexOf('</head>'));
	expect(head).toMatch(/<style>:root\{[^<]*--color-brand-800:#7a2e1f;/);
});

test('a store with nothing filled in has no empty parts or dead links', async ({ page }) => {
	await page.goto(at(`${bare.slug}.localhost`));
	await expect(page.locator('meta[name="description"]')).toHaveCount(0);
	await expect(page.getByRole('heading', { name: 'Kontakt' })).toHaveCount(0);
	await expect(page.getByRole('contentinfo').getByRole('list')).toHaveCount(0);
	await expect(page.locator('a:not([href]), a[href=""], p:empty, li:empty')).toHaveCount(0);
	expect(await colour(page, 'brand-800')).toBe('#0d4f3c');
});

test('refused colours and an unknown template give the template', async ({ page }) => {
	await page.goto(at(`${long.slug}.localhost`));
	await expect(page.getByRole('contentinfo')).toBeVisible();
	expect(await colour(page, 'brand-800')).toBe('#0d4f3c');
	expect(await colour(page, 'offer-400')).toBe('#f6b13d');
});

for (const javaScriptEnabled of [true, false]) {
	test.describe(`language, JavaScript ${javaScriptEnabled ? 'on' : 'off'}`, () => {
		test.use({ javaScriptEnabled });

		test("is the store's own until the visitor chooses in the footer", async ({
			page,
			context
		}) => {
			const problems: string[] = [];
			page.on('console', (message) => {
				if (['error', 'warning'].includes(message.type())) problems.push(message.text());
			});

			await page.goto(at(freshmart));
			await expect(page.locator('html')).toHaveAttribute('lang', 'en');
			await expect(page.getByRole('contentinfo')).toContainText('Opening hours');
			await page.goto(at(akes, '/?q=1'));
			await expect(page.locator('html')).toHaveAttribute('lang', 'sv');
			await expect(page.getByRole('contentinfo')).toContainText('Öppettider');
			expect(await context.cookies()).toEqual([]);

			await page.getByRole('button', { name: 'English' }).click();
			await expect(page.locator('html')).toHaveAttribute('lang', 'en');
			expect(page.url()).toBe(at(akes, '/?q=1'));
			await expect(page.getByRole('contentinfo')).toContainText('Opening hours');
			await expect(page.getByRole('contentinfo').locator('[lang="sv"]').first()).toBeVisible();
			expect((await context.cookies()).map((c) => c.value)).toEqual(['en']);

			await page.reload();
			await expect(page.locator('html')).toHaveAttribute('lang', 'en');
			expect(problems).toEqual([]);
		});
	});
}

test('the language choice never leads to another site', async () => {
	const post = (body: string) =>
		request(akes, '/language', {
			method: 'POST',
			headers: {
				origin: at(akes).slice(0, -1),
				'content-type': 'application/x-www-form-urlencoded'
			},
			body
		});
	for (const back of ['https://evil.example/', '//evil.example', '/\\evil.example']) {
		const reply = await post(`locale=en&back=${encodeURIComponent(back)}`);
		expect(reply.status, back).toBe(303);
		expect(reply.headers.location, back).toBe('/');
	}
	expect((await post('locale=de&back=/')).status).toBe(400);
});

test("the closed page is in the store's language", async () => {
	const reply = await request(`${closed.slug}.localhost`);
	expect(reply.status).toBe(503);
	expect(reply.body).toContain('<html lang="en">');
});

test('an unknown address in a store gives 404 with header and footer', async ({ page }) => {
	for (const path of ['/no-such-page', '/c/goods', '/a/b/c/']) {
		const response = await page.goto(at(akes, path));
		expect(response?.status(), path).toBe(404);
		await expect(page.getByRole('heading', { level: 1, name: 'Sidan finns inte' })).toBeVisible();
		await expect(page.getByRole('banner')).toBeVisible();
		await expect(page.getByRole('contentinfo')).toBeVisible();
		await expect(page).toHaveTitle('Sidan finns inte | Åkes Livs');
	}

	const plain = (await request('nobody.localhost')).body;
	for (const path of ['/no-such-page/', '/c/goods/']) {
		const reply = await request('nobody.localhost', path);
		expect(reply.status, path).toBe(404);
		expect(reply.body, path).toBe(plain);
	}
});

test('platform admin keeps the default green and a neutral icon', async ({ page }) => {
	await page.goto(at('admin.localhost', '/platform'));
	expect(await colour(page, 'brand-800')).toBe('#0d4f3c');
	// Not the seedling.
	expect(await favicon(page)).not.toContain('M512');
	await expect(page.getByRole('contentinfo')).toHaveCount(0);
});

test.describe('at 360 px', () => {
	test.use({ viewport: { width: 360, height: 740 } });

	test('the menu works with the keyboard', async ({ page }) => {
		await page.goto(at(akes));
		const open = page.getByRole('button', { name: 'Öppna menyn' });
		await open.focus();
		await page.keyboard.press('Enter');
		const menu = page.getByRole('dialog', { name: 'Meny' });
		await expect(menu).toBeVisible();
		await page.keyboard.press('Escape');
		await expect(menu).toBeHidden();
		await expect(open).toBeFocused();

		await page.keyboard.press('Enter');
		await menu.getByRole('link', { name: 'Ekologiskt' }).focus();
		await page.keyboard.press('Enter');
		await expect(page).toHaveURL(at(akes, '/c/organic'));
		await expect(menu).toBeHidden();
	});

	for (const javaScriptEnabled of [true, false]) {
		test.describe(`JavaScript ${javaScriptEnabled ? 'on' : 'off'}`, () => {
			test.use({ javaScriptEnabled });

			test('nothing scrolls sideways, also with long texts', async ({ page }) => {
				for (const host of [freshmart, akes, `${long.slug}.localhost`]) {
					await page.goto(at(host));
					expect(await overflow(page), host).toBe(0);
				}
			});
		});
	}

	test.describe('without JavaScript', () => {
		test.use({ javaScriptEnabled: false });

		test('the categories are listed instead of the menu button', async ({ page }) => {
			await page.goto(at(akes));
			await expect(page.getByRole('button', { name: 'Öppna menyn' })).toBeHidden();
			await expect(
				page.getByRole('banner').getByRole('link', { name: 'Ekologiskt' })
			).toBeVisible();
		});
	});
});
