// npm run online: the built app on this Mac, the database on Neon, and a Cloudflare Quick Tunnel
// that only the listed email addresses get through. Ctrl+C stops both.
import { spawn, spawnSync, type ChildProcess } from 'node:child_process';
import { createServer } from 'node:net';
import { parseArgs } from 'node:util';
import pg from 'pg';
import { databaseReason } from '../db/reason.ts';
import { saveTunnelName, storeProblem } from './domain.ts';
import {
	allowedEmails,
	cloudflaredProblem,
	envFile,
	neonProblem,
	readEnvFile,
	redact
} from './settings.ts';

type Options = {
	path: string;
	store: string;
	/** The tests run against the local database and the app that is already built. */
	hostProblem?: typeof neonProblem;
	build?: boolean;
	port?: number;
	/** How long the tunnel may take to give its name. */
	tunnelWaitMs?: number;
};

/** The tunnel's name has hyphens, which tells it from Cloudflare's own `api.trycloudflare.com`. */
const tunnelName = /https:\/\/([a-z0-9]+(?:-[a-z0-9]+)+\.trycloudflare\.com)/;

export async function runOnline(options: Options): Promise<number> {
	const {
		path,
		store,
		hostProblem = neonProblem,
		build = true,
		port = 3000,
		tunnelWaitMs = 60_000
	} = options;
	const env = readEnvFile(path);
	for (const name of ['DATABASE_APP_URL', 'DATABASE_PLATFORM_URL']) {
		const problem = hostProblem(name, env[name]);
		if (problem) throw new Error(`${problem} Run npm run online:setup first.`);
	}
	const emails = allowedEmails(env.ONLINE_ALLOWED_EMAILS);
	const version = spawnSync('cloudflared', ['--version'], { encoding: 'utf8' });
	const versionProblem = cloudflaredProblem(version.stdout ?? '');
	if (versionProblem) throw new Error(versionProblem);
	// Or the tunnel would lead to whatever else is listening there.
	if (!(await isFree(port))) throw new Error(`Port ${port} is in use. Stop what uses it first.`);

	console.log('Connecting to the database…');
	const platformUrl = env.DATABASE_PLATFORM_URL!;
	await withDatabase(platformUrl, async (client) => {
		const problem = await storeProblem(client, store);
		if (problem) throw new Error(problem);
	});

	/** Only what a program needs: nothing from this shell or from .env reaches them. */
	const base = { PATH: process.env.PATH, HOME: process.env.HOME };
	if (build) {
		console.log('Building the app…');
		const built = spawnSync('npm', ['run', 'build'], {
			env: base,
			stdio: ['ignore', 'ignore', 'inherit']
		});
		if (built.status !== 0) throw new Error('The build failed.');
	}

	const programs: { child: ChildProcess; exited: Promise<void> }[] = [];
	let stopping = false;
	let finish: (code: number) => void;
	const finished = new Promise<number>((resolve) => (finish = resolve));

	async function stop(code: number) {
		if (stopping) return;
		stopping = true;
		// The tunnel first, so that no new request arrives. The app then finishes what it is sending.
		for (const { child } of programs) child.kill('SIGTERM');
		const forced = setTimeout(() => {
			for (const { child } of programs) child.kill('SIGKILL');
		}, 40_000);
		await Promise.all(programs.map((program) => program.exited));
		clearTimeout(forced);
		finish(code);
	}

	/** Starts a program apart from the terminal's Ctrl+C, so that this script stops it. */
	function start(name: string, command: string, args: string[], env: NodeJS.ProcessEnv) {
		const child = spawn(command, args, { env, detached: true, stdio: ['ignore', 'pipe', 'pipe'] });
		const exited = new Promise<void>((resolve) => {
			child.once('exit', () => resolve());
			child.once('error', () => resolve());
		});
		programs.push({ child, exited });
		void exited.then(() => {
			if (stopping) return;
			console.error(`${name} stopped.`);
			void stop(1);
		});
		return child;
	}

	/** Resolves with the first match in either output, or undefined when the program ends. */
	function waitFor(child: ChildProcess, pattern: RegExp, onText: (text: string) => void) {
		return new Promise<RegExpExecArray | undefined>((resolve) => {
			let seen = '';
			let found = false;
			for (const stream of [child.stdout!, child.stderr!]) {
				stream.setEncoding('utf8');
				stream.on('data', (text: string) => {
					onText(text);
					if (found) return;
					seen = (seen + text).slice(-20_000);
					const match = pattern.exec(seen);
					if (match) {
						found = true;
						resolve(match);
					}
				});
			}
			child.once('close', () => resolve(undefined));
			child.once('error', () => resolve(undefined));
		});
	}

	const signals = ['SIGINT', 'SIGTERM', 'SIGHUP'] as const;
	let interrupted = false;
	const onSignal = () => {
		interrupted = true;
		void stop(0);
	};
	for (const signal of signals) process.on(signal, onSignal);

	try {
		console.log('Starting the tunnel…');
		const tunnel = start(
			'cloudflared',
			'cloudflared',
			[
				'tunnel',
				'--url',
				`http://127.0.0.1:${port}`,
				...emails.flatMap((email) => ['--allowed-mail', email])
			],
			base
		);
		let tunnelText = '';
		let ranOut = false;
		const late = setTimeout(() => {
			ranOut = true;
			void stop(1);
		}, tunnelWaitMs);
		const name = await waitFor(tunnel, tunnelName, (text) => {
			tunnelText = (tunnelText + text).slice(-20_000);
		});
		clearTimeout(late);
		if (!name) {
			// After Ctrl+C there is nothing to explain.
			if (!interrupted) {
				if (ranOut)
					console.error(`cloudflared gave no name within ${tunnelWaitMs / 1000} seconds.`);
				// Taken out first, then shortened, so that no half of an address is left.
				console.error(redact(tunnelText).slice(-2000));
			}
			await stop(1);
			return await finished;
		}
		if (stopping) return await finished;

		// Before the app starts: it remembers "not found" for 60 seconds.
		await withDatabase(platformUrl, (client) => saveTunnelName(client, store, name[1]));

		const app = start('The app', process.execPath, ['build'], {
			...base,
			HOST: '127.0.0.1',
			PORT: String(port),
			PLATFORM_DOMAIN: 'localhost',
			PROTOCOL_HEADER: 'x-forwarded-proto',
			ADDRESS_HEADER: 'cf-connecting-ip',
			DEV_PAGES: 'true',
			EMAIL_PROVIDER: 'preview',
			SMS_PROVIDER: 'preview',
			// Lets a picture of 10 MB through; other pages keep 512 KB.
			BODY_SIZE_LIMIT: '11M',
			// Apart from the local database's pictures, as the database is.
			STORAGE_DIR: 'storage/online',
			DATABASE_APP_URL: env.DATABASE_APP_URL,
			DATABASE_PLATFORM_URL: platformUrl
		});
		const listening = await waitFor(app, /Listening/, (text) => {
			process.stdout.write(redact(text));
		});
		if (listening && !stopping) {
			console.log(`\nThe store:        https://${name[1]}`);
			console.log(`Emails and texts: http://localhost:${port}/dev/messages`);
			console.log('Stop with Ctrl+C.');
		}
		return await finished;
	} catch (error) {
		await stop(1);
		throw error;
	} finally {
		for (const signal of signals) process.off(signal, onSignal);
	}
}

/** Connects, trying again for up to 30 seconds while Neon wakes up. */
async function withDatabase<T>(url: string, work: (client: pg.Client) => Promise<T>): Promise<T> {
	const until = Date.now() + 30_000;
	for (;;) {
		const client = new pg.Client({ connectionString: url, connectionTimeoutMillis: 10_000 });
		try {
			await client.connect();
		} catch (error) {
			await client.end().catch(() => {});
			// A wrong password will not fix itself (28P01: invalid_password).
			if ((error as { code?: string }).code === '28P01' || Date.now() > until) throw error;
			await new Promise((resolve) => setTimeout(resolve, 1000));
			continue;
		}
		try {
			return await work(client);
		} finally {
			await client.end();
		}
	}
}

const isFree = (port: number) =>
	new Promise<boolean>((resolve) => {
		const server = createServer();
		server.once('error', () => resolve(false));
		server.listen(port, '127.0.0.1', () => server.close(() => resolve(true)));
	});

if (import.meta.main) {
	try {
		const { values } = parseArgs({ options: { store: { type: 'string', default: 'freshmart' } } });
		process.exitCode = await runOnline({ path: envFile, store: values.store });
	} catch (error) {
		console.error(redact(databaseReason(error)));
		process.exitCode = 1;
	}
}
