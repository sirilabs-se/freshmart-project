// Sends what is due, one message at a time, and looks again every 5 seconds (ADR 6).
import type { PlatformDb } from '#lib/server/db/platform-pool.ts';
import { markFailed, markSent, takeDue, type Taken } from './outbox.ts';
import { SendError, sendLimitMs, type EmailSender, type TextSender } from './senders.ts';
import { oneLine, render, renderText, type MessageStore } from './templates.ts';

export type WorkerOptions = {
	db: PlatformDb;
	/** The store's name and settings, read for that store only. */
	readStore: (tenantId: string) => Promise<MessageStore>;
	sender: EmailSender;
	/** Null: texts are turned off, and those still waiting fail. */
	textSender: TextSender | null;
	now?: () => Date;
	/** Gets ids and codes, never an address, a text or a link. */
	log?: (line: string) => void;
	intervalMs?: number;
	limitMs?: number;
};

/** A code for any error: of a database, its code, never its message. */
function codeOf(error: unknown): string {
	const { code, cause } = error as { code?: unknown; cause?: { code?: unknown } };
	const found = cause?.code ?? code;
	return typeof found === 'string' && /^\w{1,30}$/.test(found) ? found : 'error';
}

async function within<T>(work: Promise<T>, limitMs: number): Promise<T> {
	let timer: ReturnType<typeof setTimeout> | undefined;
	const limit = new Promise<never>((_, reject) => {
		timer = setTimeout(() => reject(new SendError('timeout')), limitMs);
	});
	try {
		return await Promise.race([work, limit]);
	} finally {
		clearTimeout(timer);
	}
}

export function createWorker({
	db,
	readStore,
	sender,
	textSender,
	now = () => new Date(),
	log = console.error,
	intervalMs = 5000,
	limitMs = sendLimitMs
}: WorkerOptions) {
	let stopped = false;
	let timer: ReturnType<typeof setTimeout> | undefined;
	let running: Promise<void> = Promise.resolve();

	async function sendText(message: Taken) {
		if (!textSender) throw new SendError('sms_off', true);
		const store = await readStore(message.tenantId);
		let text;
		try {
			text = renderText(message.template, message.payload, message.locale, store);
		} catch {
			throw new SendError('template', true);
		}
		if (text === null) throw new SendError('too_long', true);
		await within(textSender.send({ to: message.recipient, text }), limitMs);
	}

	async function send(message: Taken) {
		const store = await readStore(message.tenantId);
		let rendered;
		try {
			rendered = render(message.template, message.payload, message.locale, store);
		} catch {
			// The same payload would fail every time.
			throw new SendError('template', true);
		}
		await within(
			sender.send({
				...rendered,
				fromName: oneLine(store.name),
				to: { name: '', address: message.recipient },
				...(store.contactEmail && {
					replyTo: { name: oneLine(store.name), address: store.contactEmail }
				})
			}),
			limitMs
		);
	}

	/** Sends every message that is due. */
	async function runOnce() {
		while (!stopped) {
			const message = await takeDue(db, now());
			if (!message) return;
			const sms = message.channel === 'sms';
			try {
				await (sms ? sendText(message) : send(message));
			} catch (error) {
				const failure = error instanceof SendError ? error : new SendError(codeOf(error));
				log(`Message ${message.id}: ${failure.code}`);
				await markFailed(db, message, now(), failure);
				continue;
			}
			await markSent(db, message.id, now(), !(sms ? textSender! : sender).sends);
		}
	}

	function look() {
		running = runOnce()
			// Also when the database is away: try again at the next look.
			.catch((error) => log(`Notification worker: ${codeOf(error)}`))
			.then(() => {
				if (!stopped) timer = setTimeout(look, intervalMs);
			});
	}

	return {
		runOnce,
		start() {
			stopped = false;
			timer = setTimeout(look, intervalMs);
		},
		/** Takes no new message, and waits for the one being sent. */
		async stop() {
			stopped = true;
			clearTimeout(timer);
			await running;
		}
	};
}
