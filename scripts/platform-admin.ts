// `npm run platform:admin -- name@example.com`: makes a platform admin, or gives one a new
// password and ends their sessions. It works on the database of DATABASE_PLATFORM_URL, also in
// production. The password is asked for, never taken as an argument, shown or logged.
import { Writable } from 'node:stream';
import { createInterface } from 'node:readline';
import type { Problem } from '#lib/domain/account.ts';
import { normalizedEmail } from '#lib/server/account-input.ts';
import { createPlatformDb } from '#lib/server/db/platform-pool.ts';
import { createWithPlatform } from '#lib/server/db/with-platform.ts';
import { adminExists, saveAdmin } from '#lib/server/modules/platform/index.ts';

const weak: Partial<Record<Problem, string>> = {
	empty: 'Enter a password twice.',
	weak: 'Use at least 8 characters, with a capital letter, a number and a special character.',
	'too-long': 'A password can have at most 128 characters.',
	mismatch: 'The two passwords are not the same.'
};

class Stop extends Error {}

const [given, ...more] = process.argv.slice(2);
const url = process.env.DATABASE_PLATFORM_URL;

// What is typed is read but never written back.
let hidden = false;
const output = new Writable({
	write(chunk: Buffer, encoding, done) {
		if (hidden) done();
		else process.stdout.write(chunk, done);
	}
});
const lines = createInterface({ input: process.stdin, output, terminal: !!process.stdin.isTTY });
const typed = lines[Symbol.asyncIterator]();
lines.on('SIGINT', () => lines.close());

async function ask(question: string, secret = false): Promise<string> {
	process.stdout.write(question);
	hidden = secret;
	const { value, done } = await typed.next();
	hidden = false;
	if (secret) process.stdout.write('\n');
	if (done) throw new Stop('Stopped. Nothing was changed.');
	return value;
}

async function run() {
	if (!given || more.length)
		throw new Stop('Use: npm run platform:admin -- name@example.com (no password)');
	const email = normalizedEmail(given);
	if (!email) throw new Stop('That is not an email address. Nothing was changed.');
	if (!url) throw new Stop('DATABASE_PLATFORM_URL is not set. Nothing was changed.');
	const { hostname, port, pathname } = new URL(url);
	console.log(`Database: ${pathname.slice(1)} on ${hostname}:${port || '5432'}`);

	const { db, end } = createPlatformDb(url);
	const withPlatform = createWithPlatform(db);
	try {
		if (await withPlatform((tx) => adminExists(tx, email))) {
			const answer = await ask(
				'This email is already an admin. Set a new password and end its sessions? (y/N) '
			);
			if (answer.trim().toLowerCase() !== 'y') throw new Stop('Nothing was changed.');
		}
		const password = await ask('Password: ', true);
		const confirmPassword = await ask('The same password again: ', true);
		const result = await withPlatform((tx) => saveAdmin(tx, { email, password, confirmPassword }));
		if (result.status === 'bad-password')
			throw new Stop(`${weak[result.problem]} Nothing was changed.`);
		if (result.status === 'bad-email') throw new Stop('That is not an email address.');
		console.log(
			result.status === 'created'
				? 'The admin was made.'
				: 'The password was changed and the sessions were ended.'
		);
	} finally {
		await end();
	}
}

try {
	await run();
} catch (error) {
	// Never the whole error: a failed query holds what was sent with it.
	const { code, cause } = error as { code?: string; cause?: { code?: string } };
	console.error(
		error instanceof Stop ? error.message : `It failed: ${cause?.code ?? code ?? 'error'}`
	);
	process.exitCode = 1;
}
lines.close();
