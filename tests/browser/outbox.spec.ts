// How the built app starts with other settings.
import { spawn } from 'node:child_process';
import http from 'node:http';
import { expect, test } from '@playwright/test';
import { testEnv } from '../db/env.ts';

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
