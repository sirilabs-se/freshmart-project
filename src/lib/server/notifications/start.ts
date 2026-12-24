// Starts the one worker of the app process. Called from init in hooks.server.ts.
import { withTenant } from '#lib/server/db/index.ts';
import { createPlatformDb } from '#lib/server/db/platform-pool.ts';
import { messageStore } from '#lib/server/modules/tenancy/index.ts';
import { createSmtpSender, emailSettings, previewSender } from './senders.ts';
import { createWorker } from './worker.ts';

const started = Symbol.for('freshmart.outbox');

export function startOutbox(env: {
	databaseUrl: string;
	provider?: string;
	smtpUrl?: string;
	from?: string;
}) {
	// First, so that wrong settings stop the app.
	const settings = emailSettings({ provider: env.provider, url: env.smtpUrl, from: env.from });

	// The development server may run init again: keep one worker.
	const global = globalThis as { [started]?: boolean };
	if (global[started]) return;
	global[started] = true;

	const database = createPlatformDb(env.databaseUrl);
	const worker = createWorker({
		db: database.db,
		readStore: (tenantId) => withTenant(tenantId, messageStore),
		sender:
			settings.provider === 'smtp' ? createSmtpSender(settings.url, settings.from) : previewSender
	});
	worker.start();

	// Sent by adapter-node when the server has stopped taking requests.
	process.once('sveltekit:shutdown' as 'SIGTERM', () => {
		void worker.stop().then(database.end);
	});
}
