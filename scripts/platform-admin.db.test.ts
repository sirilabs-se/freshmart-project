// `npm run platform:admin`, run as it is, with what is typed piped in.
import { spawnSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type pg from 'pg';
import { platformPool } from '../tests/db/connections.ts';
import { testEnv } from '../tests/db/env.ts';

let platform: pg.Pool;
beforeAll(() => {
	platform = platformPool();
});
afterAll(async () => {
	await platform.end();
});

function command(args: string[], typed: string[] = []) {
	const run = spawnSync(process.execPath, ['scripts/platform-admin.ts', ...args], {
		input: typed.map((line) => `${line}\n`).join(''),
		env: { ...process.env, DATABASE_PLATFORM_URL: testEnv.DATABASE_PLATFORM_URL },
		encoding: 'utf8',
		timeout: 30_000
	});
	return { code: run.status, said: run.stdout + run.stderr };
}

const hashOf = async (email: string) => {
	const { rows } = await platform.query<{ password_hash: string }>(
		'select password_hash from platform_admins where email = $1',
		[email]
	);
	return rows[0]?.password_hash;
};

describe('platform:admin', () => {
	it('makes an admin, asks before a new password, and shows neither password nor email', async () => {
		const email = `${randomUUID()}@example.com`;
		const made = command([email], ['Abcdef1!', 'Abcdef1!']);
		expect(made).toMatchObject({ code: 0 });
		expect(made.said).toContain('Database: freshmart_test on ');
		expect(made.said).toContain('The admin was made.');
		const first = await hashOf(email);
		expect(first).toBeDefined();

		const kept = command([email], ['n']);
		expect(kept.code).toBe(1);
		expect(await hashOf(email)).toBe(first);

		const changed = command([email], ['y', 'Newpass1!', 'Newpass1!']);
		expect(changed.code).toBe(0);
		expect(await hashOf(email)).not.toBe(first);

		for (const { said } of [made, kept, changed]) {
			expect(said).not.toContain(email);
			expect(said).not.toMatch(/Abcdef1!|Newpass1!|fm_local|argon/);
		}
	});

	it('changes nothing for a weak password, a wrong address or a password as an argument', async () => {
		const email = `${randomUUID()}@example.com`;
		expect(command([email], ['weak', 'weak']).code).toBe(1);
		expect(command(['not-an-address']).said).toContain('not an email address');
		expect(command([email, 'Abcdef1!']).said).toContain('no password');
		expect(command([email]).said).toContain('Stopped. Nothing was changed.');
		expect(await hashOf(email)).toBeUndefined();
	});
});
