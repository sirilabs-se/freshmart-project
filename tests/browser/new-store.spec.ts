// A new store (TEN-1), against the built app: the platform admin makes it and invites its owner,
// who fills it, and a customer orders from it. Everything through pages.
import { randomUUID } from 'node:crypto';
import { expect, test, type Page } from '@playwright/test';
import type pg from 'pg';
import sharp from 'sharp';
import { hashPassword } from '#lib/server/password-hash.ts';
import { platformPool } from '../db/connections.ts';
import { at, request } from './http.ts';

const password = 'Abcdef1!';
const admins = 'admin.localhost';
let platform: pg.Pool;
let admin: string;

test.beforeAll(async () => {
	platform = platformPool();
	admin = `${randomUUID()}@example.com`;
	await platform.query('insert into platform_admins (email, password_hash) values ($1, $2)', [
		admin,
		await hashPassword(password)
	]);
});
test.afterAll(async () => {
	await platform.end();
});
test.beforeEach(async ({ page }) => {
	await page.setExtraHTTPHeaders({
		'x-forwarded-proto': 'http',
		'x-forwarded-for': randomUUID()
	});
});

const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true });
const field = (page: Page, name: string) => page.getByRole('textbox', { name, exact: true });
const saved = (page: Page, text = 'Saved') => page.getByRole('status').filter({ hasText: text });
const newSlug = () => `new-${randomUUID().slice(0, 8)}`;

const ready = (page: Page) => page.waitForLoadState('networkidle');

async function open(page: Page, host: string, path: string) {
	await page.goto(at(host, path));
	await ready(page);
}

/** The footer's link to the returns page, as a visitor finds it. */
async function returnsLink(page: Page, host: string) {
	await open(page, host, '/');
	return page.getByRole('contentinfo').getByRole('link', { name: 'Returns' });
}

async function noSidewaysScroll(page: Page) {
	for (const width of [360, 768, 1024, 1280]) {
		await page.setViewportSize({ width, height: 800 });
		const over = await page.evaluate(
			() => document.documentElement.scrollWidth - document.documentElement.clientWidth
		);
		expect(over, `${page.url()} at ${width}`).toBeLessThanOrEqual(0);
	}
}

async function signInAsAdmin(page: Page) {
	await open(page, admins, '/platform/login');
	await field(page, 'Email address').fill(admin);
	await page.getByLabel('Password', { exact: true }).fill(password);
	await button(page, 'Sign in').click();
	await page.waitForURL(at(admins, '/platform'));
}

async function fillNewStore(page: Page, name: string, slug: string, owner: string) {
	await field(page, 'Store name').fill(name);
	await field(page, 'Address name (slug)').fill(slug);
	await page.getByRole('radio', { name: 'English' }).check();
	await field(page, 'The owner’s email address').fill(owner);
}

const storeId = async (slug: string) =>
	(await platform.query<{ id: string }>('select id from tenants where slug = $1', [slug])).rows[0]
		?.id;

async function inviteLink(email: string) {
	const { rows } = await platform.query<{ link: string }>(
		`select payload->>'link' as link from notifications where recipient = $1
		order by id desc limit 1`,
		[email]
	);
	return new URL(rows[0].link);
}

for (const javaScriptEnabled of [true, false]) {
	test.describe(`a new store ${javaScriptEnabled ? 'with' : 'without'} JavaScript`, () => {
		test.use({ javaScriptEnabled });

		test('is made, filled by its owner and takes an order', async ({ page, browser }) => {
			test.slow();
			const slug = newSlug();
			const name = `Corner Greens ${slug.slice(4)}`;
			const shop = `${slug}.localhost`;
			const owner = `${randomUUID()}@example.com`;
			// Asked for just before, so that "not found" is remembered.
			expect((await request(shop, '/')).status).toBe(404);

			await signInAsAdmin(page);
			await page.getByRole('link', { name: 'New store' }).press('Enter');
			await expect(page.getByRole('heading', { name: 'New store' })).toBeVisible();
			await ready(page);
			await expect(page.getByRole('radio', { name: 'Svenska' })).toBeChecked();
			await noSidewaysScroll(page);
			await field(page, 'Store name').fill(name);
			if (javaScriptEnabled) {
				await expect(field(page, 'Address name (slug)')).toHaveValue(
					`corner-greens-${slug.slice(4)}`
				);
				await expect(page.getByText(`corner-greens-${slug.slice(4)}.localhost`)).toBeVisible();
			}
			await fillNewStore(page, name, slug, owner);
			await field(page, 'The owner’s email address').press('Enter');

			await expect(saved(page, 'The invite is sent.')).toBeVisible();
			await expect(page.getByRole('heading', { level: 1, name })).toBeVisible();
			await expect(page.getByText('No owner yet')).toBeVisible();
			await expect(page.getByText(`Invited: ${owner}. The invite works until`)).toBeVisible();
			await noSidewaysScroll(page);
			const storePage = page.url().split('?')[0];
			expect((await request(shop, '/')).status).toBe(200);

			// The email names the store, and links to the store's own address.
			const link = await inviteLink(owner);
			expect(link.href.startsWith(at(shop, '/invite?token='))).toBe(true);
			const context = await browser.newContext({
				javaScriptEnabled,
				extraHTTPHeaders: { 'x-forwarded-proto': 'http', 'x-forwarded-for': randomUUID() }
			});
			const own = await context.newPage();
			await open(own, shop, '/dev/messages');
			const email = own.getByRole('article').filter({ hasText: owner });
			await expect(email.getByRole('heading')).toContainText(name);
			expect(await email.innerText()).not.toMatch(/platform|freshmart|admin\./i);

			await own.goto(link.href);
			await ready(own);
			await expect(own.getByRole('banner')).toContainText(name);
			expect(await own.content()).not.toMatch(/platform|freshmart|admin\.localhost/i);
			await field(own, 'First name').fill('Eva');
			await field(own, 'Last name').fill('Ek');
			await own.getByLabel('New password', { exact: true }).fill(password);
			await own.getByLabel('Confirm password', { exact: true }).fill(password);
			await button(own, 'Accept the invite').click();
			await expect(own.getByRole('heading', { name: 'Welcome' })).toBeVisible();

			await page.goto(storePage);
			await expect(page.getByText('Has an owner')).toBeVisible();
			await expect(page.getByRole('main')).not.toContainText(owner);
			await expect(button(page, 'Send invite')).toHaveCount(0);

			await open(own, shop, '/login');
			await field(own, 'Email address').fill(owner);
			await own.getByLabel('Password', { exact: true }).fill(password);
			await button(own, 'Sign in').click();
			await own.waitForURL(at(shop, '/'));

			await open(own, shop, '/admin/settings/store');
			await field(own, 'Legal name').fill('Corner Greens AB');
			await field(own, 'Organisation number').fill('556000-0000');
			await button(own, 'Save').click();
			await expect(saved(own)).toBeVisible();

			await open(own, shop, '/admin/settings/delivery');
			await field(own, 'Postcodes').fill('123');
			await button(own, 'Save').click();
			await expect(saved(own)).toBeVisible();

			// A draft is not in the shop, and is not saved with a part left to fill in.
			await open(own, shop, '/admin/settings/pages/returns/en');
			const text = field(own, 'Text (Markdown)');
			await expect(text).toHaveValue(/\[\[return address\]\]/);
			await expect(own.getByText('not legal advice')).toBeVisible();
			expect((await request(shop, '/returns')).status).toBe(404);
			const visitor = await context.newPage();
			await expect(await returnsLink(visitor, shop)).toHaveCount(0);
			await button(own, 'Save').click();
			await expect(own.getByText('Fill in the marked parts before saving:')).toContainText(
				'[[return address]]'
			);
			expect((await request(shop, '/returns')).status).toBe(404);
			await text.fill('# Returns\n\nBring it to Main Street 1.');
			await button(own, 'Save').click();
			await expect(saved(own)).toBeVisible();
			expect((await request(shop, '/returns')).status).toBe(200);
			await expect(await returnsLink(visitor, shop)).toBeVisible();
			await visitor.close();

			await open(own, shop, '/admin/products/new');
			await field(own, 'Name').fill('Rye bread');
			await own.getByRole('combobox', { name: 'Category' }).selectOption({ label: 'Bread' });
			await field(own, 'Quantity').fill('500');
			await own.getByRole('combobox', { name: 'Unit' }).selectOption('g');
			await own.getByRole('checkbox', { name: 'Single ingredient' }).check();
			await own.getByRole('checkbox', { name: 'Contains none of these' }).check();
			await field(own, 'Price (SEK)').fill('39,90');
			await own.getByLabel(/^Choose a picture$/).setInputFiles({
				name: 'bread.jpg',
				mimeType: 'image/jpeg',
				buffer: await sharp({
					create: { width: 900, height: 900, channels: 3, background: '#aa7733' }
				})
					.jpeg()
					.toBuffer()
			});
			await button(own, 'Publish').click();
			await expect(saved(own, 'Published')).toBeVisible();

			const guest = await browser.newContext({
				javaScriptEnabled,
				extraHTTPHeaders: { 'x-forwarded-proto': 'http', 'x-forwarded-for': randomUUID() }
			});
			const customer = await guest.newPage();
			await open(customer, shop, '/p/rye-bread');
			await customer.getByRole('main').getByRole('button', { name: /^Add/ }).first().click();
			await expect(
				customer.getByRole('banner').getByRole('link', { name: /^Cart, 1 item/ })
			).toBeVisible();
			await open(customer, shop, '/checkout');
			const buyer = `${randomUUID()}@example.com`;
			for (const [label, value] of Object.entries({
				'Street and number': 'Testgatan 1',
				Postcode: '123 45',
				City: 'Stad',
				'Full name': 'Test Testsson',
				Email: buyer,
				Phone: `070${String(Math.floor(Math.random() * 1e7)).padStart(7, '0')}`
			}))
				await field(customer, label).fill(value);
			if (!javaScriptEnabled) await button(customer, 'Check').click();
			await button(customer, 'Order and pay on delivery').click();
			await expect(
				customer.getByRole('heading', { name: 'Thank you, your order is placed' })
			).toBeVisible();
			const { rows } = await platform.query(
				'select total_ore from orders where tenant_id = $1 and email = $2',
				[await storeId(slug), buyer]
			);
			// 39.90 and the new store's delivery fee of 49.
			expect(rows).toEqual([{ total_ore: 8890 }]);
			await context.close();
			await guest.close();
		});
	});
}

for (const javaScriptEnabled of [true, false]) {
	test.describe(`the new store form ${javaScriptEnabled ? 'with' : 'without'} JavaScript`, () => {
		test.use({ javaScriptEnabled });

		test('says what is wrong at the field, and keeps what was typed', async ({ page }) => {
			const taken = newSlug();
			await platform.query('insert into tenants (slug, name) values ($1, $1)', [taken]);
			await signInAsAdmin(page);
			await open(page, admins, '/platform/stores/new');
			await button(page, 'Create store').click();
			await expect(field(page, 'Store name')).toHaveAccessibleDescription(/Enter the store/);

			const slug = field(page, 'Address name (slug)');
			await fillNewStore(page, 'Another Shop', 'mail', 'not-an-address');
			await button(page, 'Create store').click();
			await expect(slug).toHaveAccessibleDescription(/kept for the platform/);
			await expect(field(page, 'The owner’s email address')).toHaveAccessibleDescription(
				/like name@example\.com/
			);
			await field(page, 'The owner’s email address').fill('owner@example.com');
			await slug.fill(taken);
			await button(page, 'Create store').click();
			await expect(slug).toHaveAccessibleDescription(/Another store has this address/);
			await expect(slug).toHaveValue(taken);
			await expect(field(page, 'Store name')).toHaveValue('Another Shop');
			await expect(page.getByRole('radio', { name: 'English' })).toBeChecked();
		});
	});
}

test('a lost connection keeps what is typed', async ({ page }) => {
	await signInAsAdmin(page);
	await open(page, admins, '/platform/stores/new');
	const slug = newSlug();
	await fillNewStore(page, 'Offline Shop', slug, 'owner@example.com');
	await page.route('**/*', (route) =>
		route.request().method() === 'POST' ? route.abort() : route.fallback()
	);
	await button(page, 'Create store').click();
	await expect(page.getByRole('alert')).toContainText('Check the connection');
	await expect(field(page, 'Address name (slug)')).toHaveValue(slug);
	await expect(field(page, 'The owner’s email address')).toHaveValue('owner@example.com');
	expect(await storeId(slug)).toBeUndefined();

	await page.unrouteAll();
	await button(page, 'Create store').click();
	await expect(saved(page, 'The invite is sent.')).toBeVisible();
	await page.route('**/*', (route) =>
		route.request().method() === 'POST' ? route.abort() : route.fallback()
	);
	await field(page, 'Invite this email address').fill('other@example.com');
	await button(page, 'Send invite').click();
	await expect(page.getByRole('alert')).toContainText('Check the connection');
	await expect(page.getByRole('alert')).toBeFocused();
	await expect(field(page, 'Invite this email address')).toHaveValue('other@example.com');
});

test('an invite is sent again, also to another address, until the limit', async ({ page }) => {
	await signInAsAdmin(page);
	await open(page, admins, '/platform/stores/new');
	const first = `${randomUUID()}@example.com`;
	const second = `${randomUUID()}@example.com`;
	await fillNewStore(page, 'Invited Shop', newSlug(), first);
	await button(page, 'Create store').click();
	await expect(saved(page, 'The invite is sent.')).toBeVisible();
	const old = await inviteLink(first);

	await field(page, 'Invite this email address').fill(second);
	await button(page, 'Send invite').click();
	await expect(page.getByText(`Invited: ${second}.`)).toBeVisible();
	await page.goto(old.href);
	await expect(page.getByText('Ask for a new invite.')).toBeVisible();

	await page.goBack();
	await ready(page);
	// Three in an hour to one address.
	const lastSent = page.getByText('Last sent:');
	for (let sent = 1; sent < 3; sent++) {
		const before = await lastSent.innerText();
		// The time is shown to the second.
		await page.waitForTimeout(1000);
		await button(page, 'Send again').click();
		await expect(lastSent).not.toHaveText(before);
		await expect(saved(page, 'The invite is sent.')).toBeVisible();
	}
	await button(page, 'Send again').click();
	await expect(page.getByRole('alert')).toContainText('Too many tries');
	await expect(page.getByRole('alert')).toBeFocused();
});

test('the new pages refuse a request without an admin', async () => {
	const id = randomUUID();
	for (const path of ['/platform/stores/new', `/platform/stores/${id}`]) {
		const reply = await request(admins, path, { headers: { accept: 'text/html' } });
		expect([reply.status, reply.headers.location], path).toEqual([303, '/platform/login']);
	}
	for (const path of ['/platform/stores/new', `/platform/stores/${id}?/invite`]) {
		const reply = await request(admins, path, {
			method: 'POST',
			headers: {
				origin: at(admins, ''),
				'content-type': 'application/x-www-form-urlencoded'
			},
			body: 'name=Shop&slug=shop-x&email=a%40example.com'
		});
		expect([reply.status, reply.headers.location], path).toEqual([303, '/platform/login']);
	}
	expect(await storeId('shop-x')).toBeUndefined();
});
