// The settings in the admin, against the built app (ADM-5, BRA-1).
import { randomUUID } from 'node:crypto';
import { expect, test, type Page, type Route } from '@playwright/test';
import type pg from 'pg';
import sharp from 'sharp';
import { hashPassword } from '#lib/server/password-hash.ts';
import { platformPool } from '../db/connections.ts';
import { addStore, type TestStore } from '../db/stores.ts';
import { at } from './http.ts';

const password = 'Abcdef1!';
let platform: pg.Pool;
let store: TestStore;
let host: string;

test.beforeAll(() => {
	platform = platformPool();
});
test.afterAll(async () => {
	await platform.end();
});
test.beforeEach(async ({ page }) => {
	store = await addStore(platform, 'settings');
	host = `${store.slug}.localhost`;
	await platform.query(`update tenant_settings set default_locale = 'en' where tenant_id = $1`, [
		store.tenantId
	]);
	await page.setExtraHTTPHeaders({
		'x-forwarded-proto': 'http',
		'x-forwarded-for': randomUUID()
	});
});

const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true });
const field = (page: Page, name: string) => page.getByRole('textbox', { name, exact: true });
const saved = (page: Page) => page.getByRole('status').filter({ hasText: 'Saved' });

async function open(page: Page, path: string) {
	await page.goto(at(host, path));
	await page.waitForLoadState('networkidle');
}

async function signIn(page: Page) {
	const email = `${randomUUID()}@example.com`;
	await platform.query(
		`insert into accounts (tenant_id, email, password_hash, email_verified_at, role, first_name, last_name)
		values ($1, $2, $3, now(), 'owner', 'Anna', 'Berg')`,
		[store.tenantId, email, await hashPassword(password)]
	);
	await open(page, '/login');
	await field(page, 'Email address').fill(email);
	await page.getByLabel('Password', { exact: true }).fill(password);
	await button(page, 'Sign in').click();
	await page.waitForURL(at(host, '/'));
}

const picture = async (width: number, height: number) => ({
	name: 'logo.png',
	mimeType: 'image/png',
	buffer: await sharp({ create: { width, height, channels: 3, background: '#205030' } })
		.png()
		.toBuffer()
});

const overflow = (page: Page) =>
	page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);

for (const javaScriptEnabled of [true, false]) {
	test.describe(`settings ${javaScriptEnabled ? 'with' : 'without'} JavaScript`, () => {
		test.use({ javaScriptEnabled });

		test('each shows in the shop on the next page', async ({ page }) => {
			await signIn(page);
			const name = 'Greengrocery Cooperative of the Northern Quarter';

			await open(page, '/admin/settings/brand');
			await field(page, 'Store name').fill(name);
			await field(page, 'Brand colour').fill('#ffff00');
			if (javaScriptEnabled) await expect(button(page, 'Save')).toBeDisabled();
			else {
				await button(page, 'Save').click();
				await expect(page.getByRole('alert')).toContainText('hard to read');
			}
			await field(page, 'Brand colour').fill('#123456');
			await page
				.getByLabel('Choose a picture')
				.first()
				.setInputFiles(await picture(900, 60));
			await page
				.getByLabel('Choose a picture')
				.last()
				.setInputFiles(await picture(60, 300));
			// The preview shows the logo just chosen.
			if (javaScriptEnabled)
				await expect(page.locator('section img').first()).toHaveAttribute('src', /^blob:/);
			await button(page, 'Save').click();
			await expect(saved(page)).toBeVisible();

			for (const width of [360, 768, 1024, 1280]) {
				await page.setViewportSize({ width, height: 800 });
				for (const path of ['/', '/admin/settings/brand']) {
					await page.goto(at(host, path));
					expect(await overflow(page), `${path} at ${width}`).toBeLessThanOrEqual(0);
				}
			}
			await page.goto(at(host, '/'));
			await expect(page.getByRole('banner').getByRole('link', { name })).toBeVisible();
			await page.setViewportSize({ width: 1024, height: 800 });
			const written = await page.getByRole('banner').getByText(name).boundingBox();
			// At most three lines.
			expect(written!.height).toBeLessThanOrEqual(75);
			await page.setViewportSize({ width: 1280, height: 800 });
			const icon = await page.locator('link[rel="apple-touch-icon"]').getAttribute('href');
			// The page may give the address with or without the host.
			const served = await page.request.get(new URL(icon!, at(host)).href);
			expect(served.headers()['content-type']).toBe('image/png');

			await open(page, '/admin/settings/delivery');
			await field(page, 'Delivery fee').fill('0');
			await field(page, 'Postcodes').fill('');
			await button(page, 'Save').click();
			await expect(page.getByRole('alert')).toContainText('nobody can order');
			await field(page, 'Postcodes').fill('111\n222');
			if (javaScriptEnabled) {
				await field(page, 'Test a postcode').fill('111');
				await expect(page.getByText('Write all five digits.')).toBeVisible();
			}
			await field(page, 'Test a postcode').fill('111 22');
			if (!javaScriptEnabled) await button(page, 'Test').click();
			await expect(page.getByText('We deliver there.')).toBeVisible();
			await button(page, 'Save').click();
			await expect(saved(page)).toBeVisible();

			await open(page, '/admin/settings/store');
			await field(page, 'Legal name').fill('Northern Greens AB');
			await field(page, 'Organisation number').fill('556000-0000');
			await button(page, 'Save').click();
			await expect(saved(page)).toBeVisible();
			await page.goto(at(host, '/'));
			await expect(page.getByRole('contentinfo')).toContainText('Northern Greens AB');

			await page.goto(at(host, '/admin/settings'));
			await expect(page.getByRole('link', { name: 'Delivery', exact: true })).toBeVisible();
		});
	});
}

test('an SVG is refused as a logo, and nothing is saved', async ({ page }) => {
	await signIn(page);
	await open(page, '/admin/settings/brand');
	await field(page, 'Store name').fill('Changed');
	await page
		.getByLabel('Choose a picture')
		.first()
		.setInputFiles({
			name: 'logo.svg',
			mimeType: 'image/svg+xml',
			buffer: Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="1" height="1"/>')
		});
	await button(page, 'Save').click();
	await expect(page.getByRole('alert').first()).toContainText('Logo');
	await expect(field(page, 'Store name')).toHaveValue('Changed');
	const { rows } = await platform.query('select name from tenants where id = $1', [store.tenantId]);
	expect(rows[0]).not.toMatchObject({ name: 'Changed' });
});

for (const javaScriptEnabled of [true, false]) {
	test.describe(`staff ${javaScriptEnabled ? 'with' : 'without'} JavaScript`, () => {
		test.use({ javaScriptEnabled });

		test('someone is invited, accepts and is removed', async ({ page, browser }) => {
			await signIn(page);
			const email = `${randomUUID()}@example.com`;
			await open(page, '/admin/settings/staff');
			await field(page, 'Email address').fill(email);
			await button(page, 'Send invite').click();
			await expect(page.getByRole('status').filter({ hasText: 'sent' })).toBeVisible();
			const { rows } = await platform.query<{ link: string }>(
				`select payload->>'link' as link from notifications where tenant_id = $1 and recipient = $2`,
				[store.tenantId, email]
			);
			const token = new URL(rows[0].link).searchParams.get('token')!;

			const other = await browser.newContext({
				javaScriptEnabled,
				extraHTTPHeaders: { 'x-forwarded-proto': 'http', 'x-forwarded-for': randomUUID() }
			});
			const guest = await other.newPage();
			await open(guest, `/invite?token=${token}`);
			await field(guest, 'First name').fill('Eva');
			await field(guest, 'Last name').fill('Ek');
			await guest.getByLabel('New password', { exact: true }).fill(password);
			await guest.getByLabel('Confirm password', { exact: true }).fill(password);
			await button(guest, 'Accept the invite').click();
			await expect(guest.getByRole('heading', { name: 'Welcome' })).toBeVisible();
			await open(guest, `/invite?token=${token}`);
			await expect(guest.getByText('Ask for a new invite.')).toBeVisible();
			await other.close();

			for (const width of [360, 768, 1024, 1280]) {
				await page.setViewportSize({ width, height: 800 });
				await open(page, '/admin/settings/staff');
				expect(await overflow(page), `at ${width}`).toBeLessThanOrEqual(0);
			}
			await page.getByText('Remove', { exact: true }).click();
			await button(page, 'Yes, remove').click();
			await expect(page.getByRole('status').filter({ hasText: 'Removed.' })).toBeVisible();
			await expect(page.getByText(email)).toHaveCount(0);
		});
	});
}

for (const javaScriptEnabled of [true, false]) {
	test.describe(`pages ${javaScriptEnabled ? 'with' : 'without'} JavaScript`, () => {
		test.use({ javaScriptEnabled });

		test('a text is previewed, saved, shown in the shop and removed', async ({ page }) => {
			await signIn(page);
			await open(page, '/admin/settings/pages/returns/en');
			const text = field(page, 'Text (Markdown)');
			await text.fill('# Sending back\n\n<script>alert(1)</script> [bad](javascript:alert(1))');
			if (!javaScriptEnabled) await button(page, 'Preview').click();
			const preview = page.getByRole('region', { name: 'Preview' });
			await expect(preview.getByRole('heading', { name: 'Sending back' })).toBeVisible();
			await expect(preview).toContainText('<script>alert(1)</script>');
			await expect(preview.getByRole('link', { name: 'bad' })).toHaveCount(0);
			await button(page, 'Save').click();
			await expect(saved(page)).toBeVisible();

			await page.goto(at(host, '/returns'));
			await expect(page.getByRole('heading', { name: 'Sending back' })).toBeVisible();
			await expect(page.getByRole('main')).toContainText('<script>alert(1)</script>');

			for (const width of [360, 768, 1024, 1280]) {
				await page.setViewportSize({ width, height: 800 });
				for (const path of ['/admin/settings/pages', '/admin/settings/pages/returns/en']) {
					await page.goto(at(host, path));
					expect(await overflow(page), `${path} at ${width}`).toBeLessThanOrEqual(0);
				}
			}
			await page.getByText('Remove the text', { exact: true }).click();
			await button(page, 'Yes, remove the text').click();
			await expect(page.getByRole('status').filter({ hasText: 'removed' })).toBeVisible();
			expect((await page.goto(at(host, '/returns')))!.status()).toBe(404);
		});
	});
}

test('a lost connection keeps what is typed on the invite page', async ({ page }) => {
	await signIn(page);
	const email = `${randomUUID()}@example.com`;
	await open(page, '/admin/settings/staff');
	await field(page, 'Email address').fill(email);
	await button(page, 'Send invite').click();
	await expect(page.getByRole('status').filter({ hasText: 'sent' })).toBeVisible();
	const { rows } = await platform.query<{ link: string }>(
		`select payload->>'link' as link from notifications where tenant_id = $1 and recipient = $2`,
		[store.tenantId, email]
	);
	const lose = () =>
		page.route('**/*', (route) =>
			route.request().method() === 'POST' ? route.abort() : route.fallback()
		);

	await lose();
	await button(page, 'Send again').click();
	await expect(page.getByRole('alert')).toContainText('Check the connection');
	await page.unroute('**/*');

	await open(page, `/invite${new URL(rows[0].link).search}`);
	await field(page, 'First name').fill('Eva');
	await field(page, 'Last name').fill('Ek');
	await page.getByLabel('New password', { exact: true }).fill(password);
	await page.getByLabel('Confirm password', { exact: true }).fill(password);
	await lose();
	await button(page, 'Accept the invite').click();
	await expect(page.getByRole('alert')).toContainText('Check the connection');
	await expect(field(page, 'First name')).toHaveValue('Eva');
	await expect(page.getByLabel('New password', { exact: true })).toHaveValue(password);
});

test('a page keeps what is typed, while it is saved and when it cannot be removed', async ({
	page
}) => {
	await signIn(page);
	await platform.query(`update tenant_settings set contact_email = $2 where tenant_id = $1`, [
		store.tenantId,
		'hello@shop.example'
	]);
	await open(page, '/admin/settings/pages/contact/en');
	const text = field(page, 'Text (Markdown)');
	// A page with no text opens with a draft.
	await text.fill('');
	await button(page, 'Save').click();
	await expect(page.getByText('Write a text, or remove the page.')).toBeVisible();
	await text.fill('First');
	await expect(page.getByText('Write a text, or remove the page.')).toHaveCount(0);

	// Nothing can be typed while the save is under way, so nothing typed is lost.
	const posts = (request: (route: Route) => Promise<void>) =>
		page.route('**/contact/en?/**', (route) =>
			route.request().method() === 'POST' ? request(route) : route.fallback()
		);
	let answer = () => {};
	const held = new Promise<void>((resolve) => (answer = resolve));
	await posts(async (route) => {
		await held;
		await route.fallback();
	});
	await button(page, 'Save').click();
	await page.keyboard.type(' more');
	await expect(text).toHaveValue('First');
	answer();
	await expect(saved(page)).toBeFocused();
	await page.unrouteAll();

	await text.fill('Not saved yet');
	await page.getByText('Remove the text', { exact: true }).click();
	await expect(page.getByText('not saved goes too')).toBeVisible();
	// English is the store's language here, and the page stays for the contact details.
	await expect(page.getByText('see no page')).toHaveCount(0);
	await posts((route) => route.abort());
	await button(page, 'Yes, remove the text').click();
	await expect(page.getByRole('alert')).toContainText('Check the connection');
	await expect(text).toHaveValue('Not saved yet');
	await page.unrouteAll();

	let asked = false;
	page.on('dialog', (dialog) => {
		asked = true;
		void dialog.dismiss();
	});
	await button(page, 'Yes, remove the text').click();
	await expect(page.getByRole('status').filter({ hasText: 'removed' })).toBeVisible();
	await expect(text).toHaveValue('');
	expect(asked).toBe(false);
});

test('a save that cannot be sent gives the focus back to Save', async ({ page }) => {
	await signIn(page);
	await open(page, '/admin/settings/delivery');
	await field(page, 'Delivery fee').fill('10');
	await page.route('**/*', (route) =>
		route.request().method() === 'POST' ? route.abort() : route.fallback()
	);
	await button(page, 'Save').click();
	await expect(page.getByRole('alert')).toContainText('Check the connection');
	await expect(button(page, 'Save')).toBeFocused();
});
