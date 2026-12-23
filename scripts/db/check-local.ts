// Stops `db:reset` unless every database address points to this machine.
const localHosts = new Set(['localhost', '127.0.0.1']);
const names = [
	'DATABASE_ADMIN_URL',
	'DATABASE_OWNER_URL',
	'DATABASE_APP_URL',
	'DATABASE_PLATFORM_URL'
];

for (const name of names) {
	const value = process.env[name];
	if (!value) {
		console.error(`${name} is not set. Copy .env.example to .env.`);
		process.exit(1);
	}
	const host = new URL(value).hostname;
	if (!localHosts.has(host)) {
		console.error(`Refusing to reset: ${name} points to ${host}, not localhost or 127.0.0.1.`);
		process.exit(1);
	}
}
