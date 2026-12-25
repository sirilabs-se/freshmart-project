// The receipt's page behind the private link and in the account, and its email (PAY-6).
import { createHash, randomBytes, randomUUID } from 'node:crypto';
import { expect, test, type Page } from '@playwright/test';
import type pg from 'pg';
import { hashPassword } from '#lib/server/password-hash.ts';
import { addCategory, addProduct } from '../db/catalogue-data.ts';
import { platformPool } from '../db/connections.ts';
import { addOrder, type TestOrder } from '../db/order-data.ts';
import { addStore, type TestStore } from '../db/stores.ts';
import { at } from './http.ts';

const password = 'Abcdef1!';
let platform: pg.Pool;
let store: TestStore;
let other: TestStore;
let host: string;

test.beforeAll(async () => {
	platform = platformPool();
	store = await addStore(platform, 'receipts');
	other = await addStore(platform, 'receipts-other');
	host = `${store.slug}.localhost`;
	await platform.query(
		`update tenant_settings set default_locale = 'en', legal_name = 'Shop AB',
		org_number = '556000-0000', contact_email = 'hello@shop.example' where tenant_id = $1`,
		[store.tenantId]
	);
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

async function addPerson(role: 'customer' | 'staff') {
	const email = `${randomUUID()}@example.com`;
	const { rows } = await platform.query<{ id: string }>(
		`insert into accounts (tenant_id, email, password_hash, email_verified_at, role, first_name, last_name)
		values ($1, $2, $3, now(), $4, 'Anna', 'Berg') returning id`,
		[store.tenantId, email, await hashPassword(password), role]
	);
	return { email, id: rows[0].id };
}

async function signIn(page: Page, email: string) {
	await page.context().clearCookies();
	await page.goto(at(host, '/login'));
	await page.waitForLoadState('networkidle');
	await page.getByRole('textbox', { name: 'Email' }).fill(email);
	await page.getByLabel('Password', { exact: true }).fill(password);
	await page.getByRole('button', { name: 'Sign in', exact: true }).click();
	await page.waitForURL(at(host, '/'));
}

/** An order with its link, delivered by the staff's page unless it says otherwise. */
async function order(
	page: Page,
	details: TestOrder = {},
	{ delivered = true, deliveryOre = 4950 } = {}
) {
	const added = await addOrder(platform, store, {
		status: 'out_for_delivery',
		items: [{ productId: store.productId, name: 'Oat milk' }],
		...details
	});
	const token = randomBytes(32).toString('base64url');
	await platform.query(
		`update orders set link_token_hash = $2, delivery_fee_ore = $3::int, total_ore = 2000 + $3::int
		where id = $1`,
		[added.id, createHash('sha256').update(token).digest('hex'), deliveryOre]
	);
	await platform.query(
		"insert into order_events (tenant_id, order_id, type, created_at) values ($1, $2, 'placed', now())",
		[store.tenantId, added.id]
	);
	if (delivered) {
		await signIn(page, (await addPerson('staff')).email);
		await page.goto(at(host, `/admin/orders/${added.number}/deliver`));
		await page.waitForLoadState('networkidle');
		await page.getByRole('radio', { name: /^Cash/ }).check();
		await page.getByRole('button', { name: 'Confirm paid' }).click();
		await expect(
			page.getByRole('status').filter({ hasText: 'is delivered and paid' })
		).toBeVisible();
		await page.context().clearCookies();
	}
	return { ...added, token };
}

const heading = (page: Page) => page.getByRole('heading', { level: 1, name: 'Receipt' });
const main = (page: Page) => page.getByRole('main');

test('a delivered order has a receipt by its link, and the same by email', async ({ page }) => {
	const email = `${randomUUID()}@example.com`;
	const { number, token } = await order(page, { email });
	await page.goto(at(host, `/o/${token}`));
	await page.getByRole('link', { name: 'Show receipt' }).click();
	await expect(heading(page)).toBeVisible();
	await expect(page.getByRole('banner')).toHaveCount(0);
	await expect(page.getByRole('contentinfo')).toHaveCount(0);
	await expect(page.getByRole('button', { name: 'Print' })).toBeVisible();
	const values = [
		'Shop AB',
		'556000-0000',
		number,
		'Oat milk',
		'69.50 SEK',
		'Cash rounding: 0.50 SEK',
		'Paid by cash: 70.00 SEK'
	];
	for (const value of values) await expect(main(page)).toContainText(value);

	const reply = await page.reload();
	expect(reply!.headers()['cache-control']).toBe('no-store');
	expect(reply!.headers()['x-robots-tag']).toBe('noindex');
	expect(reply!.headers()['referrer-policy']).toBe('strict-origin');

	await page.goto(at(host, '/dev/messages'));
	const message = page.getByRole('article').filter({ hasText: email }).first();
	await expect(message).toContainText('receipt for order');
	for (const value of values) await expect(message).toContainText(value);

	await page.context().addCookies([{ name: 'PARAGLIDE_LOCALE', value: 'sv', url: at(host) }]);
	await page.goto(at(host, `/o/${token}/receipt`));
	await expect(page.getByRole('heading', { level: 1, name: 'Kvitto' })).toBeVisible();
	await expect(main(page)).toContainText('Betalt kontant: 70,00');
});

test('cash that is rounded down shows on the page, by link and account, and by email', async ({
	page
}) => {
	const customer = await addPerson('customer');
	const email = `${randomUUID()}@example.com`;
	const details = { accountId: customer.id, email };
	const { number, token } = await order(page, details, { deliveryOre: 12504 });
	const values = ['145.04 SEK', 'Cash rounding: −0.04 SEK', 'Paid by cash: 145.00 SEK'];

	await page.goto(at(host, `/o/${token}/receipt`));
	for (const value of values) await expect(main(page)).toContainText(value);
	await page.goto(at(host, '/dev/messages'));
	const message = page.getByRole('article').filter({ hasText: email }).first();
	for (const value of values) await expect(message).toContainText(value);
	await signIn(page, customer.email);
	await page.goto(at(host, `/account/orders/${number}/receipt`));
	for (const value of values) await expect(main(page)).toContainText(value);
});

test('nobody else gets a receipt, and an order that is not delivered has none', async ({
	page
}) => {
	const customer = await addPerson('customer');
	const mine = await order(page, { accountId: customer.id });
	const open = await order(page, { accountId: customer.id }, { delivered: false });
	const status = async (at_: string) => (await page.goto(at_))!.status();

	expect(await status(at(host, `/o/${open.token}/receipt`))).toBe(404);
	await page.goto(at(host, `/o/${open.token}`));
	await expect(page.getByRole('link', { name: 'Show receipt' })).toHaveCount(0);
	expect(await status(at(host, `/o/${'x'.repeat(43)}/receipt`))).toBe(404);
	expect(await status(at(`${other.slug}.localhost`, `/o/${mine.token}/receipt`))).toBe(404);

	const account = (number: string) => at(host, `/account/orders/${number}/receipt`);
	await page.goto(account(mine.number));
	await expect(page).toHaveURL(/\/login/);

	await signIn(page, customer.email);
	await page.goto(at(host, `/account/orders/${mine.number}`));
	await page.getByRole('link', { name: 'Show receipt' }).click();
	await expect(heading(page)).toBeVisible();
	expect(await status(account(open.number))).toBe(404);
	await signIn(page, (await addPerson('customer')).email);
	expect(await status(account(mine.number))).toBe(404);

	// The link stops working as the order page's does.
	await platform.query("update orders set placed_at = now() - interval '2 years' where id = $1", [
		mine.id
	]);
	expect(await status(at(host, `/o/${mine.token}/receipt`))).toBe(404);
});

test('it prints on one A4 page, a long one on more, and fits narrow screens', async ({ page }) => {
	const long = 'Väldigtlångtnamnutanettendamellanslag'.repeat(2);
	const small = await order(page);
	const big = await order(page);
	const category = await addCategory(platform, store, { slug: 'many', name: 'Many' });
	// An order has one line for each product.
	for (let i = 0; i < 39; i++) {
		const product = { slug: `many-${i}`, name: `Many ${i}`, categoryId: category };
		const { productId } = await addProduct(platform, store, product);
		await platform.query(
			`insert into order_items (tenant_id, order_id, product_id, name, size_text, unit_price_ore,
				vat_class, vat_percent, quantity_ordered, quantity)
			values ($1, $2, $3, $4, '500 g', 2000, 'food', 12, 1, 1)`,
			[store.tenantId, big.id, productId, `${long} ${i}`]
		);
	}
	const pages = async (name: string) => {
		const pdf = await page.pdf({
			preferCSSPageSize: true,
			path: test.info().outputPath(`${name}.pdf`)
		});
		return pdf.toString('latin1').match(/\/Type\s*\/Page\b/g)!.length;
	};
	await page.goto(at(host, `/o/${small.token}/receipt`));
	expect(await pages('small')).toBe(1);
	await page.goto(at(host, `/o/${big.token}/receipt`));
	expect(await pages('forty')).toBeGreaterThan(1);

	for (const width of [360, 768, 1024, 1280]) {
		await page.setViewportSize({ width, height: 700 });
		const measured = await page.evaluate(() => ({
			wider: document.documentElement.scrollWidth - window.innerWidth,
			cut: [...document.querySelectorAll('main p, main td, main th, main dt, main dd')]
				.filter((element) => element.checkVisibility() && element.clientWidth > 0)
				.filter((element) => element.scrollWidth > element.clientWidth + 1)
				.map((element) => element.textContent)
		}));
		expect(measured, `${width}`).toEqual({ wider: 0, cut: [] });
	}
});
