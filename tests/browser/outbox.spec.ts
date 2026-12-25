// How the built app starts with other settings.
import { spawn } from 'node:child_process';
import http from 'node:http';
import { expect, test } from '@playwright/test';
import { addCategory, addProduct } from '../db/catalogue-data.ts';
import { platformPool } from '../db/connections.ts';
import { testEnv } from '../db/env.ts';
import { addStore } from '../db/stores.ts';

const port = 4174;

/** Starts the built app; `env` replaces the usual settings. */
function start(env: Record<string, string>) {
	const app = spawn('node', ['build'], {
		env: {
			PATH: process.env.PATH,
			PORT: String(port),
			PLATFORM_DOMAIN: 'localhost',
			PROTOCOL_HEADER: 'x-forwarded-proto',
			DATABASE_APP_URL: testEnv.DATABASE_APP_URL,
			DATABASE_PLATFORM_URL: testEnv.DATABASE_PLATFORM_URL,
			EMAIL_PROVIDER: 'preview',
			SMS_PROVIDER: 'preview',
			...env
		}
	});
	let output = '';
	app.stdout.on('data', (chunk: Buffer) => (output += chunk.toString()));
	app.stderr.on('data', (chunk: Buffer) => (output += chunk.toString()));
	const exited = new Promise<number | null>((resolve) => app.on('exit', resolve));
	return { app, exited, output: () => output };
}

const status = (path: string) =>
	new Promise<number>((resolve, reject) => {
		http
			.get({ host: '127.0.0.1', port, path, headers: { host: `localhost:${port}` } }, (reply) => {
				reply.resume();
				resolve(reply.statusCode ?? 0);
			})
			.on('error', reject);
	});

/** A request to the started app; with a body it is a POST. */
const send = (path: string, headers: Record<string, string>, body?: string) =>
	new Promise<{ body: string; cookies: string[] }>((resolve, reject) => {
		const method = body === undefined ? 'GET' : 'POST';
		http
			.request({ host: '127.0.0.1', port, path, method, headers }, (reply) => {
				let text = '';
				reply.on('data', (chunk: Buffer) => (text += chunk.toString()));
				reply.on('end', () => resolve({ body: text, cookies: reply.headers['set-cookie'] ?? [] }));
			})
			.on('error', reject)
			.end(body);
	});

test.describe.configure({ mode: 'serial' });

test('without DEV_PAGES there is no /dev/messages, and the app stops when asked', async () => {
	const { app, exited, output } = start({});
	try {
		await expect.poll(output).toContain('Listening');
		expect(await status('/dev/messages')).toBe(404);
	} finally {
		app.kill('SIGTERM');
	}
	// The worker does not keep the process alive.
	expect(await exited).toBe(0);
});

test('the app does not start with smtp and no SMTP_URL or EMAIL_FROM', async () => {
	for (const [env, missing] of [
		[{ EMAIL_FROM: 'no-reply@mail.example' }, 'SMTP_URL'],
		[{ SMTP_URL: 'smtp://127.0.0.1:1' }, 'EMAIL_FROM']
	] as const) {
		const { exited, output } = start({ EMAIL_PROVIDER: 'smtp', ...env });
		expect(await exited).not.toBe(0);
		expect(output()).toContain(`${missing} is not set`);
	}
});

test('the app does not start with a wrong SMS_PROVIDER, or with mac in the built app', async () => {
	for (const [env, message] of [
		[{ SMS_PROVIDER: 'phone' }, 'SMS_PROVIDER must be'],
		[{ SMS_PROVIDER: 'mac', SMS_TEST_RECIPIENTS: '0701740605' }, 'only with the development server']
	] as const) {
		const { exited, output } = start(env);
		expect(await exited).not.toBe(0);
		expect(output()).toContain(message);
	}
});

test('with SMS_PROVIDER=none the checkout mentions no text', async () => {
	const platform = platformPool();
	const store = await addStore(platform, 'no-texts');
	const category = await addCategory(platform, store, { slug: 'fruit', name: 'Fruit' });
	const product = { slug: 'apples', name: 'Apples', categoryId: category };
	const { productId } = await addProduct(platform, store, product);
	await platform.end();

	const host = `${store.slug}.localhost:${port}`;
	const headers = { host, 'x-forwarded-proto': 'http' };
	const { app, exited, output } = start({ SMS_PROVIDER: 'none' });
	try {
		await expect.poll(output).toContain('Listening');
		// The checkout shows its fields only with something in the cart.
		const added = await send(
			'/cart/data',
			{
				...headers,
				origin: `http://${host}`,
				'content-type': 'application/x-www-form-urlencoded',
				accept: 'text/html'
			},
			new URLSearchParams({ change: 'add', product: productId }).toString()
		);
		const cookie = added.cookies.map((each) => each.split(';')[0]).join('; ');
		const page = await send('/checkout', {
			...headers,
			cookie: `${cookie}; PARAGLIDE_LOCALE=en`
		});
		expect(page.body).toContain('We call this number about the delivery.');
		expect(page.body).not.toContain('We send a text');
	} finally {
		app.kill('SIGTERM');
	}
	await exited;
});
