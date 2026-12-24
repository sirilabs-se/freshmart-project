// Promo codes against the built app: the cart's form, the start page's block and the register
// page's text (CRT-3).
import { randomUUID } from 'node:crypto';
import { expect, test, type Locator, type Page } from '@playwright/test';
import type pg from 'pg';
import { addCategory, addProduct } from '../db/catalogue-data.ts';
import { platformPool } from '../db/connections.ts';
import { addStore, type TestStore } from '../db/stores.ts';
import { at, request } from './http.ts';

const password = 'Abcdef1!';

let platform: pg.Pool;
let store: TestStore;
let plain: TestStore;
let host: string;
let apples: string;

async function shop(label: string) {
	const made = await addStore(platform, label);
	await platform.query("update tenant_settings set default_locale = 'en' where tenant_id = $1", [
		made.tenantId
	]);
	return made;
}

async function addCode(code: string, percent: number, firstOrderOnly = false, endsAt?: Date) {
	await platform.query(
		`insert into promo_codes (tenant_id, code, percent, first_order_only, ends_at)
		values ($1, $2, $3, $4, $5)`,
		[store.tenantId, code, percent, firstOrderOnly, endsAt ?? null]
	);
}

const turn = (code: string, on: boolean) =>
	platform.query('update promo_codes set is_active = $3 where tenant_id = $1 and code = $2', [
		store.tenantId,
		code,
		on
	]);

test.beforeAll(async () => {
	platform = platformPool();
	store = await shop('promo');
	// A store without a first-order code.
	plain = await shop('promo-plain');
	host = `${store.slug}.localhost`;
	const fruit = await addCategory(platform, store, { slug: 'fruit', name: 'Fruit' });
	const added = await addProduct(platform, store, {
		slug: 'apples',
		name: 'Apples',
		categoryId: fruit
	});
	apples = added.productId;
	await addCode('TENOFF', 10);
	await addCode('OLD', 15, false, new Date('2020-01-01T00:00:00Z'));
	await addCode('FIRSTTIME20', 20, true);
});
test.afterAll(async () => {
	await platform.end();
});

// Each test is a visitor of its own, so that no test uses up another's limits.
let ip: string;
test.beforeEach(async ({ page }) => {
	ip = randomUUID();
	await page.setExtraHTTPHeaders({ 'x-forwarded-proto': 'http', 'x-forwarded-for': ip });
});

const form = (path: string, values: Record<string, string>, headers: Record<string, string> = {}) =>
	request(host, path, {
		method: 'POST',
		headers: {
			origin: at(host, ''),
			'content-type': 'application/x-www-form-urlencoded',
			accept: 'text/html',
			'x-forwarded-for': ip,
			...headers
		},
		body: new URLSearchParams(values).toString()
	});

/** A guest with apples in the cart, in this browser. */
async function withApples(page: Page) {
	const reply = await form('/cart/data', { change: 'add', product: apples });
	const cookie = reply.headers['set-cookie']!.find((c) => c.startsWith('cart='))!.split(';')[0];
	await page
		.context()
		.addCookies([{ name: 'cart', value: cookie.split('=')[1], url: at(host, '/') }]);
	return cookie;
}

/** A confirmed account over plain HTTP. */
async function account() {
	const email = `${randomUUID()}@example.com`;
	await form('/register', { email, password, confirmPassword: password, terms: 'yes' });
	const { rows } = await platform.query<{ link: string }>(
		`select payload->>'link' as link from notifications where recipient = $1 and tenant_id = $2`,
		[email, store.tenantId]
	);
	const token = new URL(rows[0].link).searchParams.get('token')!;
	await form(`/verify-email?/confirm&token=${token}`, { token, password });
	return email;
}

const field = (page: Page) => page.getByRole('textbox', { name: 'Promo code' });
const button = (page: Page | Locator, name: string) =>
	page.getByRole('button', { name, exact: true });
const summary = (page: Page) => page.getByRole('region', { name: 'Order summary' });
const headerCart = (page: Page) => page.getByRole('banner').getByRole('link', { name: /^Cart, / });
const offer = (page: Page) => page.getByRole('region', { name: '20% off your first order' });

/** Waits until the page's script has taken over. */
const ready = (page: Page, javaScriptEnabled: boolean) =>
	javaScriptEnabled
		? expect(headerCart(page)).toHaveAttribute('aria-haspopup', 'dialog')
		: Promise.resolve();

/** Types a code and sends it with the keyboard. */
async function send(page: Page, code: string) {
	await field(page).focus();
	await field(page).fill(code);
	await page.keyboard.press('Enter');
}

async function refused(page: Page, typed: string, message: string) {
	await expect(field(page)).toHaveAccessibleDescription(new RegExp(`^${message}`));
	await expect(field(page)).toHaveAttribute('aria-invalid', 'true');
	await expect(field(page)).toHaveValue(typed);
	await expect(field(page)).toBeFocused();
}

for (const javaScriptEnabled of [true, false]) {
	test.describe(javaScriptEnabled ? 'with JavaScript' : 'without JavaScript', () => {
		test.use({ javaScriptEnabled, viewport: { width: 360, height: 800 } });

		test('a code is refused with its reason, added and removed, by keyboard', async ({ page }) => {
			await withApples(page);
			await page.goto(at(host, '/cart'));
			await ready(page, javaScriptEnabled);
			const header = await headerCart(page).getAttribute('aria-label');

			await send(page, '');
			await refused(page, '', 'Enter a promo code first');
			await send(page, 'NOPE');
			await refused(page, 'NOPE', 'This code does not exist.');
			await send(page, 'old');
			await refused(page, 'old', 'This code has expired.');
			await send(page, 'FIRSTTIME20');
			await refused(page, 'FIRSTTIME20', 'Sign in to use this code.');
			await expect(
				summary(page).getByRole('link', { name: 'Sign in', exact: true })
			).toHaveAttribute('href', /login\?next=\/?.*cart$/);

			await send(page, ' tenoff ');
			const remove = button(page, 'Remove promo code');
			await expect(remove).toBeFocused();
			await expect(remove).toHaveAccessibleDescription('TENOFF: 10% off');
			await expect(summary(page).getByRole('status')).toHaveText('Promo code added');
			await expect(summary(page)).toContainText('Discount');
			await expect(field(page)).toHaveCount(0);
			// The header keeps showing the subtotal.
			await expect(headerCart(page)).toHaveAttribute('aria-label', header!);
			const width = await page.evaluate(() => document.documentElement.scrollWidth);
			expect(width).toBeLessThanOrEqual(360);

			if (javaScriptEnabled) {
				await headerCart(page).click();
				await expect(page.getByRole('dialog', { name: 'Your cart' })).toContainText('Discount');
				await page.keyboard.press('Escape');
				// Closing gives the focus back to the header's button.
				await expect(headerCart(page)).toBeFocused();
			}

			await remove.focus();
			await page.keyboard.press('Enter');
			await expect(field(page)).toBeFocused();
			await expect(field(page)).toHaveValue('');
			await expect(summary(page).getByRole('status')).toHaveText('Promo code removed');
			await expect(summary(page)).not.toContainText('Discount');

			// A code that is turned off while in the cart.
			await send(page, 'TENOFF');
			await expect(remove).toBeVisible();
			await turn('TENOFF', false);
			await page.reload();
			await expect(summary(page)).toContainText('No discount: This code does not exist.');
			await expect(summary(page)).not.toContainText('Discount');
			await expect(remove).toBeVisible();
			await expect(field(page)).toBeVisible();
			await turn('TENOFF', true);
		});

		test('the sign-in link comes back to the cart, where the code then works', async ({ page }) => {
			const email = await account();
			await withApples(page);
			await page.goto(at(host, '/cart'));
			await ready(page, javaScriptEnabled);
			await send(page, 'FIRSTTIME20');
			await summary(page).getByRole('link', { name: 'Sign in', exact: true }).click();
			await page.getByLabel('Email').fill(email);
			await page.getByLabel('Password', { exact: true }).fill(password);
			await page.getByRole('main').getByRole('button', { name: 'Sign in', exact: true }).click();
			await expect(page.getByRole('heading', { level: 1, name: 'Your cart' })).toBeVisible();
			await ready(page, javaScriptEnabled);
			await send(page, 'FIRSTTIME20');
			await expect(summary(page)).toContainText('FIRSTTIME20: 20% off your first order');

			// Someone signed in is not told about the offer on the start page.
			await page.goto(at(host, '/'));
			await expect(offer(page)).toHaveCount(0);
		});

		test('the start page and the register page tell of the first-order code', async ({ page }) => {
			await page.goto(at(host, '/'));
			await expect(offer(page)).toContainText('use the code FIRSTTIME20 in your cart');
			await offer(page).getByRole('link', { name: 'Create account' }).click();
			await expect(page.getByText('your first order is 20% off')).toContainText('FIRSTTIME20');

			await turn('FIRSTTIME20', false);
			await page.goto(at(host, '/'));
			await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
			await expect(offer(page)).toHaveCount(0);
			await page.goto(at(host, '/register'));
			await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
			await expect(page.getByText('first order')).toHaveCount(0);
			await turn('FIRSTTIME20', true);

			await page.goto(at(`${plain.slug}.localhost`, '/'));
			await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
			await expect(page.getByText('first order')).toHaveCount(0);
		});
	});
}

// There are no orders yet (task 4.3), so the built app cannot refuse a later order. The page is
// given that answer, to see that it has its message.
test('a code that is only for a first order says so', async ({ page }) => {
	await withApples(page);
	await page.goto(at(host, '/cart'));
	await ready(page, true);
	await page.route('**/cart/data', async (route) => {
		const reply = await route.fetch();
		const answer = (await reply.json()) as object;
		await route.fulfill({ json: { ...answer, outcome: 'code-not-first' } });
	});
	await send(page, 'NOPE');
	await refused(page, 'NOPE', 'This code is only for a first order.');

	await page.context().addCookies([
		{
			name: 'code_note',
			value: encodeURIComponent(JSON.stringify(['code-not-first', 'FIRSTTIME20'])),
			url: at(host, '/')
		}
	]);
	await page.goto(at(host, '/cart'));
	await refused(page, 'FIRSTTIME20', 'This code is only for a first order.');
});

test('after 20 refused codes the address has to wait, and the page says so', async ({ page }) => {
	const cookie = await withApples(page);
	for (let i = 0; i < 20; i++) {
		await form('/cart/data', { change: 'code', code: 'NOPE' }, { cookie });
	}
	await page.goto(at(host, '/cart'));
	await ready(page, true);
	await send(page, 'TENOFF');
	await refused(page, 'TENOFF', 'Too many codes that did not work.');
});

test('control characters and very long input are refused without an error', async ({ page }) => {
	const cookie = await withApples(page);
	for (const code of ['A\u0000\u202eB', 'x'.repeat(100_000), '🍎'.repeat(100)]) {
		const reply = await form('/cart/data', { change: 'code', code }, { cookie });
		expect(reply.status).toBe(303);
	}
});
