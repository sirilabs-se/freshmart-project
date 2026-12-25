// How the built app starts with other settings.
import { spawn } from 'node:child_process';
import http from 'node:http';
import { expect, test } from '@playwright/test';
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
	await platform.end();
	const { app, exited, output } = start({ SMS_PROVIDER: 'none' });
	try {
		await expect.poll(output).toContain('Listening');
		const page = await new Promise<string>((resolve, reject) => {
			const headers = { host: `${store.slug}.localhost:${port}`, 'x-forwarded-proto': 'http' };
			http
				.get({ host: '127.0.0.1', port, path: '/checkout/__data.json', headers }, (reply) => {
					let body = '';
					reply.on('data', (chunk: Buffer) => (body += chunk.toString()));
					reply.on('end', () => resolve(body));
				})
				.on('error', reject);
		});
		// The load function's answer: texts are off, and no provider is named.
		expect(page).toContain('"texts"');
		expect(page).not.toContain('none');
	} finally {
		app.kill('SIGTERM');
	}
	await exited;
});
