// The database addresses, and the check that they all point to this machine.
export const databaseUrlNames = [
	'DATABASE_ADMIN_URL',
	'DATABASE_OWNER_URL',
	'DATABASE_APP_URL',
	'DATABASE_PLATFORM_URL'
] as const;

const localHosts = new Set(['localhost', '127.0.0.1']);

/** Returns why the addresses are not all local, or undefined when they are. */
export function nonLocalProblem(env: Record<string, string | undefined>): string | undefined {
	for (const name of databaseUrlNames) {
		const value = env[name];
		if (!value) return `${name} is not set. Copy .env.example to .env.`;
		const host = new URL(value).hostname;
		if (!localHosts.has(host)) return `${name} points to ${host}, not localhost or 127.0.0.1.`;
	}
	return undefined;
}
