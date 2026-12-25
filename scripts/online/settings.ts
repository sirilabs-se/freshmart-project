// The settings of the online profile: .env.online, never .env. Nothing here prints a value.
import { randomBytes } from 'node:crypto';
import { appendFileSync, chmodSync, existsSync, readFileSync } from 'node:fs';
import { parseEnv } from 'node:util';

export type Env = Record<string, string | undefined>;

export const envFile = '.env.online';
export const minimumCloudflared = [2026, 9, 3] as const;

export function readEnvFile(path: string): Env {
	if (!existsSync(path))
		throw new Error(`${path} is missing. Copy .env.online.example to .env.online.`);
	return parseEnv(readFileSync(path, 'utf8'));
}

/** Why the address is not a direct Neon address, or undefined when it is. */
export function neonProblem(name: string, value: string | undefined): string | undefined {
	if (!value) return `${name} is not set in .env.online.`;
	let url: URL;
	try {
		url = new URL(value);
	} catch {
		return `${name} is not an address.`;
	}
	if (!['postgres:', 'postgresql:'].includes(url.protocol))
		return `${name} is not a PostgreSQL address.`;
	// `?host=` would replace the host that was checked.
	if (url.searchParams.has('host')) return `${name} must not have "host" after the "?".`;
	if (!url.hostname.endsWith('.neon.tech')) return `${name} is not on a host ending in .neon.tech.`;
	if (url.hostname.split('.')[0].endsWith('-pooler'))
		return `${name} is a pooled address. Turn connection pooling off in Neon and copy it again.`;
	return undefined;
}

/** The listed addresses. Throws without any, or with one that is not a single address. */
export function allowedEmails(value: string | undefined): string[] {
	const emails = (value ?? '')
		.split(',')
		.map((email) => email.trim())
		.filter(Boolean);
	if (!emails.length)
		throw new Error(
			'ONLINE_ALLOWED_EMAILS is empty. The sample passwords are public, so list who may get in.'
		);
	if (!emails.every((email) => /^[^\s@*]+@[^\s@*]+\.[^\s@*]+$/.test(email)))
		throw new Error(
			'ONLINE_ALLOWED_EMAILS must be full email addresses, separated by commas, without "*".'
		);
	return emails;
}

/** Why `cloudflared --version` shows a version that cannot be used, or undefined. */
export function cloudflaredProblem(output: string): string | undefined {
	const found = /version (\d+)\.(\d+)\.(\d+)/.exec(output);
	const needed = minimumCloudflared.join('.');
	if (!found)
		return `cloudflared ${needed} or later is needed. Install it with: brew install cloudflared`;
	const version = found.slice(1).map(Number);
	const at = version.findIndex((part, i) => part !== minimumCloudflared[i]);
	if (at >= 0 && version[at] < minimumCloudflared[at])
		return `cloudflared ${version.join('.')} is too old: ${needed} or later is needed. Run: brew upgrade cloudflared`;
	return undefined;
}

/** A long random password with every kind of character that Neon asks for. */
export function randomPassword(): string {
	for (;;) {
		const password = randomBytes(32).toString('base64url');
		const kinds = [/[a-z]/, /[A-Z]/, /\d/, /[-_]/];
		if (kinds.every((kind) => kind.test(password)) && !/(.)\1\1/.test(password)) return password;
	}
}

export const roleSettings = {
	DATABASE_OWNER_URL: 'fm_owner',
	DATABASE_APP_URL: 'fm_app',
	DATABASE_PLATFORM_URL: 'fm_platform'
} as const;

/** The admin's address with another user, password and database, checked with verify-full. */
export function roleAddress(admin: string, role: string, password: string, database: string) {
	const url = new URL(admin);
	url.username = role;
	url.password = password;
	url.pathname = `/${database}`;
	url.search = '?sslmode=verify-full';
	return url.href;
}

/** Writes the role addresses that the file does not have yet, and returns all settings. */
export function withRoleAddresses(path: string, env: Env, database = 'freshmart'): Env {
	// Or the roles would be made on the admin's server, and the tables on the old one.
	const host = new URL(env.DATABASE_ADMIN_URL!).host;
	const elsewhere = Object.keys(roleSettings).filter(
		(name) => env[name] && new URL(env[name]).host !== host
	);
	if (elsewhere.length)
		throw new Error(
			`The host has changed since ${elsewhere.join(', ')} were written. ` +
				'Delete those lines from .env.online and run the setup again.'
		);
	const added: Env = {};
	for (const [name, role] of Object.entries(roleSettings)) {
		if (!env[name])
			added[name] = roleAddress(env.DATABASE_ADMIN_URL!, role, randomPassword(), database);
	}
	const lines = Object.entries(added).map(([name, value]) => `${name}=${value}\n`);
	if (lines.length) {
		appendFileSync(path, `\n# Written by npm run online:setup\n${lines.join('')}`);
		chmodSync(path, 0o600);
	}
	return { ...env, ...added };
}

/** Takes database hosts, database addresses and email addresses out of a line to be printed. */
export function redact(text: string): string {
	return text
		.replace(/postgres(ql)?:\/\/\S+/g, '[database address]')
		.replace(/[\w-]+(\.[\w-]+)*\.neon\.tech/g, '[database host]')
		.replace(/[^\s@"'=,<>]+@[^\s@"',<>]+\.\w+/g, '[email]');
}
