// The online test profile with a fake `cloudflared`: the store on the tunnel's name, which is a
// store's own domain, and Ctrl+C.
import { spawn } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { chmodSync, existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import http from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, test } from '@playwright/test';
import { platformPool } from '../db/connections.ts';
import { testEnv } from '../db/env.ts';
import { addStore } from '../db/stores.ts';

const port = 4175;
const email = 'allowed@example.com';

/** Prints a tunnel name as cloudflared does, and notes what it was started with. */
const fake = `#!/usr/bin/env node
const { readFileSync, writeFileSync } = require('node:fs');
const args = process.argv.slice(2);
if (args[0] === '--version') {
	console.log('cloudflared version 2026.12.2 (built 2026-12-17)');
} else {
	writeFileSync(__dirname + '/started', JSON.stringify({ pid: process.pid, args }));
	console.error('INF Requesting new quick Tunnel on api.trycloudflare.com...');
	console.error('INF |  https://' + readFileSync(__dirname + '/name', 'utf8') + '  |');
	setInterval(() => {}, 1000);
}
`;

const status = (host: string, path: string) =>
	new Promise<number>((resolve, reject) => {
		http
			.get(
				{ host: '127.0.0.1', port, path, headers: { host, 'x-forwarded-proto': 'https' } },
				(reply) => {
					reply.resume();
					resolve(reply.statusCode ?? 0);
				}
			)
			.on('error', reject);
	});

const running = (pid: number) => {
	try {
		return process.kill(pid, 0);
	} catch {
		return false;
	}
};

test('online serves the store on the tunnel name, and Ctrl+C stops both', async () => {
	const platform = platformPool();
	const store = await addStore(platform, 'online');
	const folder = mkdtempSync(join(tmpdir(), 'fm-online-'));
	writeFileSync(join(folder, 'cloudflared'), fake);
	chmodSync(join(folder, 'cloudflared'), 0o755);
	const settings = join(folder, '.env.online');
	writeFileSync(
		settings,
		`DATABASE_APP_URL=${testEnv.DATABASE_APP_URL}
DATABASE_PLATFORM_URL=${testEnv.DATABASE_PLATFORM_URL}
ONLINE_ALLOWED_EMAILS=${email}
`
	);

	async function online(name: string) {
		writeFileSync(join(folder, 'name'), name);
		const script = spawn('node', ['tests/db/online-for-test.ts', settings, store.slug, `${port}`], {
			env: { PATH: `${folder}:${process.env.PATH}`, HOME: process.env.HOME }
		});
		let output = '';
		script.stdout.on('data', (chunk: Buffer) => (output += chunk.toString()));
		script.stderr.on('data', (chunk: Buffer) => (output += chunk.toString()));
		const exited = new Promise<number | null>((resolve) => script.on('exit', resolve));
		await expect.poll(() => output, { timeout: 20_000 }).toContain('Stop with Ctrl+C.');
		const started = JSON.parse(readFileSync(join(folder, 'started'), 'utf8')) as {
			pid: number;
			args: string[];
		};
		return {
			started,
			output: () => output,
			async stop() {
				script.kill('SIGINT');
				expect(await exited).toBe(0);
				expect(running(started.pid)).toBe(false);
				await expect(status('localhost', '/')).rejects.toThrow();
			}
		};
	}

	const id = () => randomUUID().slice(0, 8);
	const first = `first-test-${id()}.trycloudflare.com`;
	const second = `second-test-${id()}.trycloudflare.com`;
	try {
		const run = await online(first);
		try {
			expect(run.started.args).toEqual([
				'tunnel',
				'--url',
				`http://127.0.0.1:${port}`,
				'--allowed-mail',
				email
			]);
			expect(run.output()).toContain(`https://${first}`);
			expect(await status(first, '/')).toBe(200);
			// The tunnel's name is a store's own domain: no development pages there.
			expect(await status(first, '/dev/messages')).toBe(404);
			expect(await status(first, '/dev/components')).toBe(404);
			expect(await status(`localhost:${port}`, '/dev/messages')).toBe(200);
		} finally {
			await run.stop();
		}

		const again = await online(second);
		try {
			expect(await status(second, '/')).toBe(200);
			expect(await status(first, '/')).toBe(404);
		} finally {
			await again.stop();
		}
		const { rows } = await platform.query(
			`select hostname, is_primary from tenant_domains
			where tenant_id = $1 and hostname like '%.trycloudflare.com'`,
			[store.tenantId]
		);
		expect(rows).toEqual([{ hostname: second, is_primary: true }]);
		for (const output of [run.output(), again.output()]) {
			expect(output).not.toContain(email);
			expect(output).not.toContain('postgres://');
		}
	} finally {
		await platform.end();
		rmSync(folder, { recursive: true });
	}
});

/** A `cloudflared` that never gives a name: it prints a reason, then exits or waits. */
const broken = (then: 'exit' | 'wait') => `#!/usr/bin/env node
if (process.argv[2] === '--version') {
	console.log('cloudflared version 2026.12.2 (built 2026-12-17)');
} else {
	require('node:fs').writeFileSync(__dirname + '/started', '');
	console.error('ERR no tunnel for ${email}');
	${then === 'exit' ? 'process.exitCode = 1;' : 'setInterval(() => {}, 1000);'}
}
`;

for (const [when, then, waitMs, interrupt] of [
	['cloudflared exits', 'exit', 60_000, false],
	['the wait runs out', 'wait', 2000, false],
	['Ctrl+C stops the wait', 'wait', 60_000, true]
] as const) {
	test(`online without a tunnel name, when ${when}`, async () => {
		const platform = platformPool();
		const store = await addStore(platform, 'online-broken');
		await platform.end();
		const folder = mkdtempSync(join(tmpdir(), 'fm-online-'));
		writeFileSync(join(folder, 'cloudflared'), broken(then));
		chmodSync(join(folder, 'cloudflared'), 0o755);
		const settings = join(folder, '.env.online');
		writeFileSync(
			settings,
			`DATABASE_APP_URL=${testEnv.DATABASE_APP_URL}
DATABASE_PLATFORM_URL=${testEnv.DATABASE_PLATFORM_URL}
ONLINE_ALLOWED_EMAILS=${email}
`
		);
		try {
			const script = spawn(
				'node',
				['tests/db/online-for-test.ts', settings, store.slug, `${port}`, `${waitMs}`],
				{ env: { PATH: `${folder}:${process.env.PATH}`, HOME: process.env.HOME } }
			);
			let output = '';
			script.stdout.on('data', (chunk: Buffer) => (output += chunk.toString()));
			script.stderr.on('data', (chunk: Buffer) => (output += chunk.toString()));
			const exited = new Promise<number | null>((resolve) => script.on('close', resolve));
			if (interrupt) {
				await expect.poll(() => existsSync(join(folder, 'started'))).toBe(true);
				script.kill('SIGINT');
				expect(await exited).toBe(0);
				expect(output).not.toContain('ERR no tunnel');
				expect(output).not.toContain('stopped');
			} else {
				expect(await exited).toBe(1);
				expect(output).toContain('ERR no tunnel for [email]');
				expect(output.includes('gave no name within 2 seconds')).toBe(then === 'wait');
			}
			expect(output).not.toContain(email);
		} finally {
			rmSync(folder, { recursive: true });
		}
	});
}
