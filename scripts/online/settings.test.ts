import { mkdtempSync, rmSync, writeFileSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
	allowedEmails,
	cloudflaredProblem,
	neonProblem,
	randomPassword,
	readEnvFile,
	redact,
	withRoleAddresses
} from './settings.ts';

const neon =
	'postgresql://neondb_owner:secret@ep-a-b-123.eu-central-1.aws.neon.tech/neondb?sslmode=require';

describe('neonProblem', () => {
	it('accepts a direct Neon address', () => {
		expect(neonProblem('X', neon)).toBeUndefined();
	});

	it.each([
		['postgres://u:p@localhost:5432/x', 'not on a host ending in .neon.tech'],
		['postgres://u:p@neon.tech.example.com/x', 'not on a host ending in .neon.tech'],
		['postgres://u:p@ep-a-123-pooler.eu-central-1.aws.neon.tech/x', 'is a pooled address'],
		[`${neon}&host=db.example.com`, 'must not have "host"'],
		['https://ep-a.neon.tech', 'not a PostgreSQL address'],
		['nonsense', 'is not an address'],
		['', 'is not set']
	])('refuses %s', (address, problem) => {
		expect(neonProblem('X', address)).toContain(problem);
	});
});

describe('allowedEmails', () => {
	it('reads a list', () => {
		expect(allowedEmails(' a@example.com, b@example.org ,')).toEqual([
			'a@example.com',
			'b@example.org'
		]);
	});

	it.each([undefined, '', ' , ', '*@example.com', 'a@example.com, anyone', '@example.com'])(
		'refuses %j',
		(value) => {
			expect(() => allowedEmails(value)).toThrow('ONLINE_ALLOWED_EMAILS');
		}
	);
});

describe('cloudflaredProblem', () => {
	it.each(['2026.9.3', '2026.10.0', '2027.1.0'])('accepts %s', (version) => {
		expect(cloudflaredProblem(`cloudflared version ${version} (built x)`)).toBeUndefined();
	});

	it.each(['2026.9.2', '2026.8.9', '2025.12.9'])('refuses %s', (version) => {
		expect(cloudflaredProblem(`cloudflared version ${version} (built x)`)).toContain('too old');
	});

	it('refuses when there is no cloudflared', () => {
		expect(cloudflaredProblem('')).toContain('brew install cloudflared');
	});
});

describe('the role addresses', () => {
	it('are written once, and kept on later runs', () => {
		const folder = mkdtempSync(join(tmpdir(), 'fm-online-'));
		const path = join(folder, '.env.online');
		writeFileSync(path, `DATABASE_ADMIN_URL=${neon}\n`);
		try {
			const first = withRoleAddresses(path, readEnvFile(path));
			const written = readFileSync(path, 'utf8');
			const app = new URL(first.DATABASE_APP_URL!);
			expect([app.username, app.pathname, app.search]).toEqual([
				'fm_app',
				'/freshmart',
				'?sslmode=verify-full'
			]);
			expect(readEnvFile(path)).toEqual(first);
			expect(withRoleAddresses(path, readEnvFile(path))).toEqual(first);
			expect(readFileSync(path, 'utf8')).toBe(written);
		} finally {
			rmSync(folder, { recursive: true });
		}
	});

	it('stop before anything is written when the admin address has another host', () => {
		const folder = mkdtempSync(join(tmpdir(), 'fm-online-'));
		const path = join(folder, '.env.online');
		const old = 'postgres://fm_app:pw@ep-old-1.eu.aws.neon.tech/freshmart';
		writeFileSync(path, `DATABASE_ADMIN_URL=${neon}\nDATABASE_APP_URL=${old}\n`);
		try {
			const written = readFileSync(path, 'utf8');
			let message = '';
			try {
				withRoleAddresses(path, readEnvFile(path));
			} catch (error) {
				message = (error as Error).message;
			}
			expect(message).toContain('DATABASE_APP_URL');
			expect(message).toContain('Delete those lines');
			expect(message).not.toContain('neon.tech');
			expect(readFileSync(path, 'utf8')).toBe(written);
		} finally {
			rmSync(folder, { recursive: true });
		}
	});

	it('get long random passwords with every kind of character', () => {
		const password = randomPassword();
		expect(password.length).toBeGreaterThan(40);
		for (const kind of [/[a-z]/, /[A-Z]/, /\d/, /[-_]/]) expect(password).toMatch(kind);
		expect(randomPassword()).not.toBe(password);
	});
});

describe('redact', () => {
	it('takes out addresses, database hosts and emails', () => {
		expect(
			redact(`at ${neon} and ep-a.eu.aws.neon.tech for anna@example.com, --allowed-mail b@x.se`)
		).toBe('at [database address] and [database host] for [email], --allowed-mail [email]');
	});
});
