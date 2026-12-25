// Register, confirm, sign in, sign out and a forgotten password, against the built app.
import { spawn } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import http from 'node:http';
import { expect, test, type Page } from '@playwright/test';
import type pg from 'pg';
import { connectOwner, platformPool } from '../db/connections.ts';
import { testEnv } from '../db/env.ts';
import { addCategory, addProduct } from '../db/catalogue-data.ts';
import { addStore, type TestStore } from '../db/stores.ts';
import { at, request } from './http.ts';
import { ready } from './ready.ts';

const password = 'Abcdef1!';

let platform: pg.Pool;
let store: TestStore;
let other: TestStore;
let host: string;

test.beforeAll(async () => {
	platform = platformPool();
	store = await addStore(platform, 'signin');
	other = await addStore(platform, 'signin-other');
	host = `${store.slug}.localhost`;
	await platform.query(
		"update tenant_settings set default_locale = 'en' where tenant_id = any($1)",
		[[store.tenantId, other.tenantId]]
	);
});
test.afterAll(async () => {
	await platform.end();
});

const newEmail = () => `${randomUUID()}@example.com`;

// Each test is a visitor of its own, so that no test uses up another's limits.
let ip: string;
test.beforeEach(async ({ page }) => {
	ip = randomUUID();
	await page.setExtraHTTPHeaders({ 'x-forwarded-proto': 'http', 'x-forwarded-for': ip });
});

/** The link in the newest message to this address, as /dev/messages shows it. */
async function linkFor(page: Page, email: string, path = 'verify-email') {
	await page.goto(at(host, '/dev/messages'));
	const message = page.getByRole('article').filter({ hasText: email }).first();
	return (await message.getByRole('link', { name: new RegExp(path) }).getAttribute('href'))!;
}

const heading = (page: Page, name: string) => page.getByRole('heading', { level: 1, name });
const field = (page: Page, name: string) => page.getByRole('textbox', { name });
// A password field has no role of its own.
const passwordField = (page: Page, name = 'Password') => page.getByLabel(name, { exact: true });
const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true });

async function noSidewaysScroll(page: Page) {
	const width = await page.evaluate(() => document.documentElement.scrollWidth);
	expect(width).toBeLessThanOrEqual(page.viewportSize()!.width);
}

/** Presses Tab until the element has the focus. */
async function tabTo(page: Page, name: string | RegExp) {
	const target = page.getByLabel(name).or(page.getByRole('button', { name, exact: true }));
	for (let i = 0; i < 30; i++) {
		if (await target.first().evaluate((element) => element === document.activeElement)) return;
		await page.keyboard.press('Tab');
	}
	throw new Error(`Tab never reached ${String(name)}`);
}

/** Registers, confirms and signs in again, with the keyboard only. */
async function journey(page: Page) {
	const email = newEmail();
	await page.goto(at(host, '/register'));
	await expect(heading(page, 'Create account')).toBeVisible();
	await noSidewaysScroll(page);
	await tabTo(page, 'Email address');
	await page.keyboard.type(email);
	await tabTo(page, /^Password$/);
	await page.keyboard.type(password);
	await tabTo(page, 'Confirm password');
	await page.keyboard.type(password);
	await tabTo(page, /I agree/);
	await page.keyboard.press('Space');
	await page.keyboard.press('Enter');

	await expect(heading(page, 'Check your email')).toBeVisible();
	await expect(page).toHaveURL(at(host, '/verify-email'));
	await expect(page.getByText(email)).toBeVisible();
	await noSidewaysScroll(page);

	const link = await linkFor(page, email);
	expect(link).toContain(`://${host}`);
	await page.goto(link);
	await expect(heading(page, 'Confirm your email address')).toBeVisible();
	await noSidewaysScroll(page);
	await tabTo(page, /^Password$/);
	await page.keyboard.type(password);
	await page.keyboard.press('Enter');

	await expect(page).toHaveURL(at(host));
	await tabTo(page, 'Account');
	await page.keyboard.press('Enter');
	await expect(page.getByText(email)).toBeInViewport();
	await expect(button(page, 'Sign out')).toBeInViewport();
	await noSidewaysScroll(page);
	await tabTo(page, 'Sign out');
	await page.keyboard.press('Enter');
	await expect(page.getByRole('link', { name: 'Sign in' })).toBeVisible();

	await page.goto(at(host, '/c/goods'));
	await page.getByRole('link', { name: 'Sign in' }).press('Enter');
	await expect(heading(page, 'Sign in')).toBeVisible();
	await noSidewaysScroll(page);
	await tabTo(page, 'Email address');
	await page.keyboard.type(email);
	await tabTo(page, /^Password$/);
	await page.keyboard.type(password);
	await page.keyboard.press('Enter');
	// Back where the visitor was.
	await expect(page).toHaveURL(at(host, '/c/goods'));
	await expect(button(page, 'Account')).toBeVisible();

	// Someone signed in has no use for these pages.
	for (const path of ['/login', '/register']) {
		await page.goto(at(host, path));
		await expect(page).toHaveURL(at(host));
	}
}

/** Wrong input: the problems are tied to the fields, the email stays, the password does not. */
async function problems(page: Page) {
	await page.goto(at(host, '/register'));
	await button(page, 'Create account').click();
	const email = field(page, 'Email address');
	await expect(email).toBeFocused();
	await expect(email).toHaveAccessibleDescription('Enter your email address');
	await expect(passwordField(page)).toHaveAccessibleDescription(/Choose a password/);
	await expect(page.getByRole('checkbox')).toHaveAccessibleDescription(
		'Accept the terms to create an account'
	);

	await email.fill('anna@example.com');
	await passwordField(page).fill('short');
	await passwordField(page, 'Confirm password').fill('different');
	await button(page, 'Create account').click();
	await expect(passwordField(page)).toBeFocused();
	await expect(passwordField(page, 'Confirm password')).toHaveAccessibleDescription(
		'The passwords do not match'
	);
	await expect(email).toHaveValue('anna@example.com');

	await page.goto(at(host, '/login'));
	await email.fill('nobody@example.com');
	await passwordField(page).fill('wrong');
	await button(page, 'Sign in').click();
	const alert = page.getByRole('alert');
	await expect(alert).toHaveText('The email or password is not correct. Try again.');
	await expect(alert).toBeFocused();
	await expect(email).toHaveValue('nobody@example.com');
	await expect(passwordField(page)).toHaveValue('');
}

/** From "Forgot password?" to signing in with the new password, with the keyboard only. */
async function forgotten(page: Page) {
	const email = newEmail();
	const chosen = 'Mnopqr3#';
	await account(email);

	await page.goto(at(host, '/login'));
	await page.getByRole('link', { name: 'Forgot password?' }).press('Enter');
	await expect(heading(page, 'Reset your password')).toBeVisible();
	await noSidewaysScroll(page);
	await button(page, 'Send reset link').press('Enter');
	await expect(field(page, 'Email address')).toBeFocused();
	await expect(field(page, 'Email address')).toHaveAccessibleDescription(
		'Enter your email address'
	);
	await page.keyboard.type(email);
	await page.keyboard.press('Enter');

	await expect(heading(page, 'Check your email')).toBeVisible();
	await expect(page.getByText(email)).toBeVisible();
	await expect(page.getByText('The link works for 1 hour.')).toBeVisible();
	await noSidewaysScroll(page);
	await button(page, 'Resend reset link').press('Enter');
	await expect(page.getByRole('main').getByRole('status')).toHaveText('We have sent it again.');

	const link = await linkFor(page, email, 'reset-password');
	expect(link).toContain(`://${host}`);
	await page.goto(link);
	await expect(heading(page, 'Create new password')).toBeVisible();
	await noSidewaysScroll(page);
	// A mistake does not use up the link.
	await tabTo(page, /^New password$/);
	await page.keyboard.type('short');
	await tabTo(page, 'Confirm password');
	await page.keyboard.type('other');
	await page.keyboard.press('Enter');
	await expect(passwordField(page, 'New password')).toBeFocused();
	await expect(passwordField(page, 'New password')).toHaveAccessibleDescription(
		/meets all the rules/
	);
	await page.keyboard.press('ControlOrMeta+a');
	await page.keyboard.type(chosen);
	await tabTo(page, 'Confirm password');
	await page.keyboard.press('ControlOrMeta+a');
	await page.keyboard.type(chosen);
	await page.keyboard.press('Enter');

	await expect(heading(page, 'Your password is changed')).toBeVisible();
	await expect(page).toHaveURL(at(host, '/reset-password?done'));
	await noSidewaysScroll(page);
	await page.getByRole('main').getByRole('link', { name: 'Sign in' }).press('Enter');
	await expect(heading(page, 'Sign in')).toBeVisible();
	await tabTo(page, 'Email address');
	await page.keyboard.type(email);
	await tabTo(page, /^Password$/);
	await page.keyboard.type(chosen);
	await page.keyboard.press('Enter');
	await expect(button(page, 'Account')).toBeVisible();

	// The link is used.
	await page.goto(link);
	await expect(heading(page, 'This link does not work')).toBeVisible();
}

for (const javaScriptEnabled of [true, false]) {
	test.describe(javaScriptEnabled ? 'with JavaScript' : 'without JavaScript', () => {
		test.use({ javaScriptEnabled });
		for (const width of [1280, 360]) {
			test.describe(`at ${width} px`, () => {
				test.use({ viewport: { width, height: 800 } });
				test('register, confirm, sign out and sign in by keyboard', async ({ page }) => {
					await journey(page);
				});
				test('a forgotten password, by keyboard', async ({ page }) => {
					await forgotten(page);
				});
			});
		}
		test('wrong input', async ({ page }) => {
			await problems(page);
		});
		test('a link that does not work offers a new one', async ({ page }) => {
			await page.goto(at(host, '/verify-email?token=nothing'));
			await expect(heading(page, 'This link does not work')).toBeVisible();
			const email = newEmail();
			await field(page, 'Email address').fill(email);
			await button(page, 'Send a new link').click();
			await expect(heading(page, 'Check your email')).toBeVisible();
			await button(page, 'Resend confirmation email').click();
			await expect(page.getByRole('main').getByRole('status')).toHaveText('We have sent it again.');
		});
	});
}

test('the rules show while a password is typed', async ({ page }) => {
	await page.goto(at(host, '/register'));
	await passwordField(page).fill('abcdefgh');
	await expect(page.getByText('Password strength: Weak')).toBeVisible();
	await passwordField(page).fill(password);
	await expect(page.getByText('Password strength: Strong')).toBeVisible();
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

/** Registers and confirms over plain HTTP, and returns the session's Set-Cookie header. */
async function account(email: string) {
	await form('/register', { email, password, confirmPassword: password, terms: 'yes' });
	const { rows } = await platform.query<{ link: string }>(
		`select payload->>'link' as link from notifications where recipient = $1 and tenant_id = $2`,
		[email, store.tenantId]
	);
	const token = new URL(rows[0].link).searchParams.get('token')!;
	const reply = await form(`/verify-email?/confirm&token=${token}`, { token, password });
	expect(reply.status).toBe(303);
	return { token, cookie: reply.headers['set-cookie']!.find((c) => c.startsWith('session='))! };
}

test('the cookie stays on one host, and gives nothing in another store', async () => {
	const { cookie } = await account(newEmail());
	expect(cookie).toContain('HttpOnly');
	expect(cookie).toContain('SameSite=Lax');
	expect(cookie).not.toMatch(/domain|max-age|expires|secure/i);
	const session = cookie.split(';')[0];

	const here = await request(host, '/login', { headers: { cookie: session } });
	expect(here.status).toBe(303);
	const there = await request(`${other.slug}.localhost`, '/login', {
		headers: { cookie: session }
	});
	expect(there.status).toBe(200);
});

test('over https the cookie is Secure, and an extended session renews it', async () => {
	const email = newEmail();
	await account(email);
	const reply = await form(
		'/login',
		{ email, password, remember: 'yes' },
		{ origin: at(host, '').replace('http:', 'https:'), 'x-forwarded-proto': 'https' }
	);
	const cookie = reply.headers['set-cookie']!.find((c) => c.startsWith('session='))!;
	expect(cookie).toContain('Secure');
	expect(cookie).toContain('Max-Age=2592000');

	// One day left: the next visit extends the session and keeps the cookie 30 days more.
	await platform.query(
		`update sessions set expires_at = now() + interval '1 day'
		where remembered and account_id = (select id from accounts where email = $1)`,
		[email]
	);
	const visit = () => request(host, '/', { headers: { cookie: cookie.split(';')[0] } });
	expect((await visit()).headers['set-cookie']?.join()).toContain('Max-Age=2592000');
	expect((await visit()).headers['set-cookie']?.join() ?? '').not.toContain('session=');
});

test('the confirm page is not indexed and gives no address away', async () => {
	const reply = await request(host, '/verify-email?token=abc');
	expect(reply.headers['referrer-policy']).toBe('strict-origin');
	expect(reply.headers['x-robots-tag']).toBe('noindex');
	expect(reply.body).toContain('<meta name="robots" content="noindex"');
});

/** The link to choose a new password in the newest such message to this address. */
async function resetToken(email: string) {
	const { rows } = await platform.query<{ link: string }>(
		`select payload->>'link' as link from notifications
		where recipient = $1 and tenant_id = $2 and template = 'reset-password' order by id desc`,
		[email, store.tenantId]
	);
	return new URL(rows[0].link).searchParams.get('token')!;
}

test('a reset signs this browser out, and only if it was the same account', async () => {
	const chosen = { password: 'Mnopqr3#', confirmPassword: 'Mnopqr3#' };
	const [mine, theirs] = [newEmail(), newEmail()];
	const signedIn = (await account(mine)).cookie.split(';')[0];
	await account(theirs);
	const resetWithCookie = async (email: string) => {
		await form('/forgot-password', { email });
		const token = await resetToken(email);
		const headers = { cookie: signedIn };
		// A reset link works for someone who is signed in.
		expect((await request(host, `/reset-password?token=${token}`, { headers })).body).toContain(
			'Create new password'
		);
		return form(`/reset-password?token=${token}`, { token, ...chosen }, headers);
	};
	// Someone signed in may have forgotten the password that the profile asks for.
	expect((await request(host, '/forgot-password', { headers: { cookie: signedIn } })).status).toBe(
		200
	);

	const other = await resetWithCookie(theirs);
	expect(other.status).toBe(303);
	expect(other.headers['set-cookie']?.join() ?? '').not.toContain('session=');
	const own = await resetWithCookie(mine);
	expect(own.headers['set-cookie']?.join()).toContain('session=;');
});

test('the reset page is not indexed and gives no address away', async () => {
	const reply = await request(host, '/reset-password?token=abc');
	expect(reply.headers['referrer-policy']).toBe('strict-origin');
	expect(reply.headers['x-robots-tag']).toBe('noindex');
});

test('?next= never leads to another site', async () => {
	const email = newEmail();
	await account(email);
	const evil = [
		'https://evil.example/',
		'//evil.example/',
		'/\\evil.example',
		'/.//evil.example',
		'javascript:alert(1)',
		`http://${other.slug}.localhost/c/goods`
	];
	for (const next of evil) {
		const reply = await form('/login', { email, password, next });
		expect([next, reply.status, reply.headers.location]).toEqual([next, 303, '/']);
	}
	const reply = await form('/login', { email, password, next: '/c/goods?sort=name' });
	expect(reply.headers.location).toBe('/c/goods?sort=name');
});

test('known and unknown addresses get the same pages, over the limits too', async () => {
	const known = newEmail();
	const unknown = newEmail();
	await account(known);

	/** What the visitor sees, with the address they typed taken out. */
	const seen = async (path: string, email: string, values: Record<string, string>) => {
		// A new IP each time, so that only the limits of the address are reached.
		const reply = await form(path, { email, ...values }, { 'x-forwarded-for': randomUUID() });
		const cookie = reply.headers['set-cookie']
			?.join()
			.replaceAll(email, 'X')
			.replaceAll(encodeURIComponent(email), 'X');
		return [
			reply.status,
			reply.headers.location,
			cookie?.replace(/Expires=[^;]+/g, ''),
			reply.body.replaceAll(email, 'X')
		];
	};
	const registration = { password, confirmPassword: password, terms: 'yes' };
	for (let i = 0; i < 4; i++) {
		expect(await seen('/register', known, registration)).toEqual(
			await seen('/register', unknown.replace('@', `+${i}@`), registration)
		);
		expect(await seen('/verify-email?/link', known, {})).toEqual(
			await seen('/verify-email?/link', newEmail(), {})
		);
	}
	const forgetful = newEmail();
	await account(forgetful);
	for (let i = 0; i < 4; i++) {
		expect(await seen('/forgot-password', forgetful, {})).toEqual(
			await seen('/forgot-password', newEmail(), {})
		);
	}
	// Wrong passwords from one IP, up to and over the limit of 10.
	const wrong = async (email: string) => {
		const from = randomUUID();
		const replies = [];
		for (let i = 0; i < 12; i++) {
			const reply = await form('/login', { email, password: 'wrong' }, { 'x-forwarded-for': from });
			replies.push([reply.status, reply.body.replaceAll(email, 'X')]);
		}
		return replies;
	};
	const answers = await wrong(known);
	expect(answers).toEqual(await wrong(unknown));
	expect(answers.map(([status]) => status)).toEqual([...Array<number>(10).fill(400), 429, 429]);
	expect(answers[11][1]).toContain('Try again in 15 min.');
});

/** Starts the built app on a port of its own, so that its output can be read. */
async function startApp() {
	const port = 4175;
	const app = spawn('node', ['build'], {
		env: {
			PATH: process.env.PATH,
			PORT: String(port),
			PLATFORM_DOMAIN: 'localhost',
			PROTOCOL_HEADER: 'x-forwarded-proto',
			ADDRESS_HEADER: 'x-forwarded-for',
			DATABASE_APP_URL: testEnv.DATABASE_APP_URL,
			DATABASE_PLATFORM_URL: testEnv.DATABASE_PLATFORM_URL,
			EMAIL_PROVIDER: 'preview',
			SMS_PROVIDER: 'preview'
		}
	});
	let output = '';
	app.stdout.on('data', (chunk: Buffer) => (output += chunk.toString()));
	app.stderr.on('data', (chunk: Buffer) => (output += chunk.toString()));
	const exited = new Promise((resolve) => app.on('exit', resolve));
	await expect.poll(() => output).toContain('Listening');

	const post = (path: string, values: Record<string, string>, cookie = '') =>
		new Promise<number>((resolve, reject) => {
			const req = http.request(
				{
					host: '127.0.0.1',
					port,
					path,
					method: 'POST',
					headers: {
						host: `${host}:${port}`,
						origin: `http://${host}:${port}`,
						'x-forwarded-proto': 'http',
						'x-forwarded-for': ip,
						accept: 'text/html',
						'content-type': 'application/x-www-form-urlencoded',
						...(cookie && { cookie })
					}
				},
				(reply) => {
					reply.resume();
					resolve(reply.statusCode ?? 0);
				}
			);
			req.on('error', reject);
			req.end(new URLSearchParams(values).toString());
		});
	const stop = async () => {
		app.kill('SIGTERM');
		await exited;
	};
	return { post, stop, output: () => output };
}

const registration = (email: string, secret: string) => ({
	email,
	password: secret,
	confirmPassword: secret,
	terms: 'yes'
});

test.describe(() => {
	// One after the other: they use the same port.
	test.describe.configure({ mode: 'serial' });

	test('nothing about the visitor is logged', async () => {
		const email = newEmail();
		const secret = 'Secret-password-1!';
		const app = await startApp();
		try {
			expect(await app.post('/register', registration(email, secret))).toBe(303);
			expect(await app.post('/login', { email, password: secret })).toBe(400);
			const confirm = { token: 'abc', password: secret };
			expect(await app.post('/verify-email?/confirm&token=abc', confirm)).toBe(400);
		} finally {
			await app.stop();
		}
		for (const value of [email, secret, ip, 'token=']) expect(app.output()).not.toContain(value);
	});

	test('a failed query logs no email, hash or token', async () => {
		const owner = await connectOwner();
		const secret = 'Secret-password-1!';
		// Only this test's addresses fail, so other tests are not touched. The detail quotes the
		// address, as PostgreSQL's own details can.
		const refused = `@refused-${randomUUID().slice(0, 8)}.example`;
		const unsaved = `@unsaved-${randomUUID().slice(0, 8)}.example`;
		await owner.query(`
			create or replace function refuse_for_test() returns trigger language plpgsql as $$
			begin
				if to_jsonb(new)::text like '%' || tg_argv[0] || '%' then
					raise exception 'refused by the test' using detail = to_jsonb(new)::text;
				end if;
				return new;
			end $$;
			create trigger refuse_account before insert on accounts
				for each row execute function refuse_for_test('${unsaved}');
			create trigger refuse_message before insert on notifications
				for each row execute function refuse_for_test('${refused}');
		`);
		const app = await startApp();
		try {
			// The account fails: its parameters are the address and the password's hash.
			expect(await app.post('/register', registration(`a${unsaved}`, secret))).toBe(500);
			// The message fails: its parameters are the address and the link with its token.
			expect(await app.post('/register', registration(`b${refused}`, secret))).toBe(500);
			// Signing in to an unconfirmed account sends a new link, which fails too.
			const email = `c${refused}`;
			await owner.query('alter table notifications disable trigger refuse_message');
			expect(await app.post('/register', registration(email, secret))).toBe(303);
			await owner.query('alter table notifications enable trigger refuse_message');
			expect(await app.post('/login', { email, password: secret })).toBe(500);
			// Asking for a reset link, and saving the new password.
			expect(await app.post('/forgot-password', { email })).toBe(500);
			// Saving the new password, for an account of its own: its address has had no emails.
			const changing = `d${refused}`;
			await owner.query('alter table notifications disable trigger refuse_message');
			const signedIn = (await account(changing)).cookie.split(';')[0];
			expect(await app.post('/forgot-password', { email: changing })).toBe(303);
			const token = await resetToken(changing);
			await owner.query(`create trigger refuse_change before update on accounts
				for each row execute function refuse_for_test('${refused}')`);
			const values = { token, password: secret, confirmPassword: secret };
			expect(await app.post(`/reset-password?token=${token}`, values)).toBe(500);
			// The profile and an address: their parameters are a name, a phone and a street.
			const details = { firstName: 'Secretname', lastName: 'Secretname', phone: '0701740699' };
			expect(await app.post('/account/profile?/details', details, signedIn)).toBe(500);
			await owner.query(`create trigger refuse_address before insert on addresses
				for each row execute function refuse_for_test('${refused}')`);
			const address = { label: 'Secretname', street: `1 ${refused}`, details: 'Secretcode' };
			const rest = { postcode: '12345', city: 'Secretcity' };
			const added = { ...address, ...rest };
			expect(await app.post('/account/addresses?/save', added, signedIn)).toBe(500);

			// A cart: the guest's cookie holds a token, and merging at sign-in may fail.
			const category = await addCategory(platform, store, { slug: 'logged', name: 'Logged' });
			const { productId } = await addProduct(platform, store, {
				slug: 'logged',
				categoryId: category
			});
			const cartToken = 'Secretcarttoken';
			await platform.query(
				`insert into carts (tenant_id, branch_id, token_hash, updated_at)
				values ($1, $2, encode(sha256($3::bytea), 'hex'), now())`,
				[store.tenantId, store.branchId, cartToken]
			);
			await owner.query(`create trigger refuse_line before insert on cart_items
				for each row execute function refuse_for_test('${productId}')`);
			const add = { change: 'add', product: productId };
			expect(await app.post('/cart/data', add, `cart=${cartToken}`)).toBe(500);
			// Signing in still works when the guest cart cannot be added.
			await owner.query('drop trigger refuse_line on cart_items');
			await platform.query(
				`insert into cart_items (tenant_id, cart_id, product_id, quantity)
				select tenant_id, id, $1, 1 from carts where token_hash = encode(sha256($2::bytea), 'hex')`,
				[productId, cartToken]
			);
			await owner.query(`create trigger refuse_line before insert on cart_items
				for each row execute function refuse_for_test('${productId}')`);
			const signIn = { email: changing, password };
			expect(await app.post('/login', signIn, `cart=${cartToken}`)).toBe(303);
		} finally {
			await app.stop();
			await owner.query('drop function refuse_for_test() cascade');
			await owner.end();
		}
		const output = app.output();
		const personal = ['Secretname', 'Secretcode', 'Secretcity', '701740699', 'Secretcarttoken'];
		for (const value of [refused, unsaved, secret, '$argon2', 'token=', 'params', ...personal])
			expect(output).not.toContain(value);
		for (const route of [
			'POST /(shop)/register',
			'POST /(shop)/login',
			'POST /(shop)/forgot-password',
			'POST /(shop)/reset-password',
			'POST /(shop)/account/profile',
			'POST /(shop)/account/addresses',
			'POST /(shop)/cart/data',
			'Merging a cart'
		])
			expect(output).toContain(route);
		expect(output).toContain('[P0001]: refused by the test');
	});
});

/** The rules of a new password, and the line that names how strong it is. */
const rules = (page: Page) => page.getByText('Your password needs');

/** Opens a page where a password is chosen, with `field` as its name there. */
async function choosing(page: Page, which: 'register' | 'reset' | 'profile') {
	if (which === 'register') await page.goto(at(host, '/register'));
	else {
		const email = newEmail();
		const { cookie } = await account(email);
		if (which === 'reset') {
			await form('/forgot-password', { email });
			const { rows } = await platform.query<{ link: string }>(
				`select payload->>'link' as link from notifications
				where recipient = $1 and tenant_id = $2 order by id desc limit 1`,
				[email, store.tenantId]
			);
			const { pathname, search } = new URL(rows[0].link);
			await page.goto(at(host, pathname + search));
		} else {
			const [name, value] = cookie.split(';')[0].split('=');
			await page.context().addCookies([{ name, value, url: at(host, '/') }]);
			await page.goto(at(host, '/account/profile'));
		}
	}
	if (which === 'profile') await ready(page);
	return page.getByLabel(which === 'register' ? 'Password' : 'New password', { exact: true });
}

for (const which of ['register', 'reset', 'profile'] as const) {
	test(`the password rules show from when the field has the focus: ${which}`, async ({ page }) => {
		const input = await choosing(page, which);
		await expect(page.getByText('Password strength', { exact: true })).toBeVisible();
		await expect(rules(page)).toBeHidden();
		await input.focus();
		await expect(rules(page)).toBeVisible();
		await expect(input).toHaveAccessibleDescription(/Password strength.*At least 8 characters/);
		await input.blur();
		await expect(rules(page)).toBeVisible();

		await input.fill(password);
		await expect(rules(page)).toBeHidden();
		await expect(input).toHaveAccessibleDescription('Password strength: Strong');
		await input.fill('abc');
		await expect(rules(page)).toBeVisible();
	});
}

test('the password rules are hidden after a successful change', async ({ page }) => {
	const input = await choosing(page, 'profile');
	const chosen = 'Mnopqr3#';
	await page.getByLabel('Current password', { exact: true }).fill(password);
	await input.fill(chosen);
	await page.getByLabel('Confirm password', { exact: true }).fill(chosen);
	await page.getByRole('button', { name: 'Change password' }).click();
	await expect(input).toHaveValue('');
	await expect(page.getByText('Password strength', { exact: true })).toBeVisible();
	await expect(rules(page)).toBeHidden();
	await input.focus();
	await expect(rules(page)).toBeVisible();
});

test('one click ticks the terms with a password rule missing', async ({ page }) => {
	await page.goto(at(host, '/register'));
	const input = passwordField(page);
	await expect(async () => {
		await input.blur();
		await input.focus();
		await expect(rules(page)).toBeVisible({ timeout: 500 });
	}).toPass();
	await input.fill('abc');
	const terms = page.getByRole('checkbox');
	await terms.click();
	await expect(terms).toBeChecked();
});

for (const [locale, label, words] of [
	['en', 'Password strength', ['Weak', 'Weak', 'Fair', 'Good', 'Strong']],
	['sv', 'Lösenordets styrka', ['Svagt', 'Svagt', 'Okej', 'Bra', 'Starkt']]
] as const) {
	test(`the strength has a word and a colour for each rule met, in ${locale}`, async ({ page }) => {
		await page.context().addCookies([{ name: 'PARAGLIDE_LOCALE', value: locale, url: at(host) }]);
		await page.goto(at(host, '/register'));
		const input = page.locator('input[name="password"]');
		/** The colours of the bars, as the names of the theme's colours. */
		const bars = () =>
			page.locator('[data-strength-bars]').evaluate((box) => {
				const probe = box.appendChild(document.createElement('i'));
				const names = new Map<string, string>();
				for (const name of ['danger', 'offer-400', 'brand-600', 'line']) {
					probe.style.backgroundColor = `var(--color-${name})`;
					names.set(getComputedStyle(probe).backgroundColor, name);
				}
				probe.remove();
				return [...box.children].map((bar) => names.get(getComputedStyle(bar).backgroundColor));
			});
		const measured = [
			['a', 0, 'danger'],
			['abcdefgh', 1, 'danger'],
			['Abcdefgh', 2, 'offer-400'],
			['Abcdefg1', 3, 'offer-400'],
			[password, 4, 'brand-600']
		] as const;
		for (const [value, met, colour] of measured) {
			await expect(async () => {
				await input.fill(value);
				await expect(page.getByText(`${label}: ${words[met]}`, { exact: true })).toBeVisible({
					timeout: 500
				});
			}).toPass();
			expect(await bars()).toEqual([0, 1, 2, 3].map((i) => (i < met ? colour : 'line')));
		}
		await input.fill('');
		await expect(page.getByText(label, { exact: true })).toBeVisible();
	});
}

test('a password field with the focus shows its rules when the script loads', async ({ page }) => {
	let release = () => {};
	const held = new Promise<void>((resolve) => (release = resolve));
	await page.route('**/*.js', async (route) => {
		await held;
		await route.continue();
	});
	await page.goto(at(host, '/register'), { waitUntil: 'commit' });
	await passwordField(page).focus();
	release();
	await expect(rules(page)).toBeVisible();
});

test('a password typed before the page was ready is measured', async ({ page }) => {
	let release = () => {};
	const held = new Promise<void>((resolve) => (release = resolve));
	await page.route('**/*.js', async (route) => {
		await held;
		await route.continue();
	});
	await page.goto(at(host, '/register'), { waitUntil: 'commit' });
	await passwordField(page).fill(password);
	release();
	await expect(page.getByText('Password strength: Strong')).toBeVisible();
});
