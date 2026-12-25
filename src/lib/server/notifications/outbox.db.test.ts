// The outbox and its worker against PostgreSQL, with a set clock and a sender that is not real.
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type pg from 'pg';
import { createPlatformDb } from '#lib/server/db/platform-pool.ts';
import { createWithTenant, type WithTenant } from '#lib/server/db/tenant.ts';
import { appPool, platformPool } from '../../../../tests/db/connections.ts';
import { testEnv } from '../../../../tests/db/env.ts';
import { addStore, type TestStore } from '../../../../tests/db/stores.ts';
import { addMessage, addText, cleanUp, newestMessages } from './outbox.ts';
import { createMacSender, SendError, type EmailSender, type TextSender } from './senders.ts';
import { createWorker, type WorkerOptions } from './worker.ts';

let platform: pg.Pool;
let app: pg.Pool;
let withTenant: WithTenant;
let database: ReturnType<typeof createPlatformDb>;
let store: TestStore;

beforeAll(async () => {
	platform = platformPool();
	app = appPool();
	withTenant = createWithTenant(app);
	database = createPlatformDb(testEnv.DATABASE_PLATFORM_URL!);
	store = await addStore(platform, 'outbox');
});
afterAll(async () => {
	await Promise.all([platform.end(), app.end(), database.end()]);
});

// The worker takes messages of every store, so start with none.
let clock: Date;
beforeEach(async () => {
	await platform.query('delete from notifications');
	clock = new Date(Date.now() + 1000);
});
const later = (minutes: number) => (clock = new Date(clock.getTime() + minutes * 60_000));

const link = 'https://shop.example/verify?token=secret';
const add = (recipient = 'kund@example.com') =>
	withTenant(store.tenantId, (tx) =>
		addMessage(tx, { template: 'confirm-address', recipient, payload: { link }, locale: 'sv' })
	);

type Row = {
	recipient: string | null;
	payload: unknown;
	status: string;
	attempts: number;
	last_error: string | null;
	sent_at: Date | null;
};
const rows = async () =>
	(await platform.query<Row>('select * from notifications order by id')).rows;

/** A sender that keeps what it gets; `fail` makes it fail. */
function fakeSender(fail?: () => Error, sends = true) {
	const sent: Parameters<EmailSender['send']>[0][] = [];
	const sender: EmailSender = {
		sends,
		async send(email) {
			await new Promise((resolve) => setTimeout(resolve, 5));
			if (fail) throw fail();
			sent.push(email);
		}
	};
	return { sender, sent };
}

const logged: string[] = [];
const worker = (sender: EmailSender, options: Partial<WorkerOptions> = {}) =>
	createWorker({
		db: database.db,
		readStore: () =>
			Promise.resolve({
				name: 'Butiken\r\nHörnet',
				contactEmail: 'kontakt@butik.example',
				brandColor: null,
				accentColor: null
			}),
		sender,
		textSender: null,
		now: () => clock,
		log: (line) => logged.push(line),
		...options
	});

describe('adding a message', () => {
	it('is undone with the transaction, and a saved one is sent once', async () => {
		const { sender, sent } = fakeSender();
		await expect(
			withTenant(store.tenantId, async (tx) => {
				await addMessage(tx, {
					template: 'confirm-address',
					recipient: 'a@example.com',
					payload: { link },
					locale: 'sv'
				});
				throw new Error('rolled back');
			})
		).rejects.toThrow('rolled back');
		expect(await rows()).toEqual([]);

		await add('  Kund@Example.COM ');
		const sending = worker(sender);
		await sending.runOnce();
		later(60);
		await sending.runOnce();
		expect(sent).toHaveLength(1);
		expect(sent[0]).toMatchObject({
			fromName: 'Butiken Hörnet',
			to: { address: 'kund@example.com' },
			replyTo: { name: 'Butiken Hörnet', address: 'kontakt@butik.example' }
		});
		expect(sent[0].subject).toContain('Butiken Hörnet');
	});

	it('refuses anything but one plain address, and a wrong payload', async () => {
		for (const wrong of ['', 'a@b.se, c@d.se', 'A <a@b.se>', 'a@b.se\nBcc: c@d.se'])
			await expect(add(wrong), wrong).rejects.toThrow();
		await expect(
			withTenant(store.tenantId, (tx) =>
				addMessage(tx, {
					template: 'confirm-address',
					recipient: 'a@b.se',
					payload: { link: 'not a link' },
					locale: 'sv'
				})
			)
		).rejects.toThrow();
		expect(await rows()).toEqual([]);
	});
});

describe('retries', () => {
	it('waits 1, 5, 15 and 30 minutes, and gives up after 5 attempts', async () => {
		let attempts = 0;
		const { sender } = fakeSender(() => {
			attempts++;
			return new SendError('smtp_451');
		});
		const sending = worker(sender);
		await add();
		await sending.runOnce();
		expect(attempts).toBe(1);
		let expected = 1;
		for (const pause of [1, 5, 15, 30]) {
			later(pause - 0.5);
			await sending.runOnce();
			expect(attempts, `before ${pause} minutes`).toBe(expected);
			later(0.5);
			await sending.runOnce();
			expect(attempts, `after ${pause} minutes`).toBe(++expected);
		}
		later(1000);
		await sending.runOnce();
		expect(attempts).toBe(5);
		expect(await rows()).toMatchObject([
			{ status: 'failed', attempts: 5, last_error: 'smtp_451', payload: null }
		]);
	});

	it('fails a message at once when the address is refused for good', async () => {
		const { sender } = fakeSender(() => new SendError('smtp_550', true));
		await add();
		await worker(sender).runOnce();
		expect(await rows()).toMatchObject([
			{ status: 'failed', attempts: 1, last_error: 'smtp_550', payload: null }
		]);
	});

	it('fails a message whose last attempt was cut off by a stop', async () => {
		await add();
		await platform.query('update notifications set attempts = 5');
		const { sender, sent } = fakeSender();
		await worker(sender).runOnce();
		expect(sent).toEqual([]);
		expect(await rows()).toMatchObject([
			{ status: 'failed', attempts: 5, last_error: 'interrupted', payload: null }
		]);
	});

	it('tries again after an attempt that was cut off earlier', async () => {
		await add();
		await platform.query('update notifications set attempts = 2');
		const { sender, sent } = fakeSender();
		await worker(sender).runOnce();
		expect(sent).toHaveLength(1);
		expect(await rows()).toMatchObject([{ status: 'sent', attempts: 3 }]);
	});

	it('gives up on a send that takes too long', async () => {
		await add();
		const never: EmailSender = { sends: true, send: () => new Promise(() => {}) };
		await worker(never, { limitMs: 20 }).runOnce();
		expect(await rows()).toMatchObject([{ status: 'pending', last_error: 'timeout' }]);
	});

	it('holds no address or link in the error or the log, whatever is thrown', async () => {
		logged.length = 0;
		await add();
		const { sender } = fakeSender(() => new Error(`no mail for kund@example.com at ${link}`));
		await worker(sender).runOnce();
		const [row] = await rows();
		expect(row.last_error).toBe('error');
		expect(logged).toHaveLength(1);
		expect(logged.join()).not.toMatch(/kund|example|token/);
	});
});

describe('the payload', () => {
	it('is emptied after a real send, and kept in preview', async () => {
		await add('a@example.com');
		await worker(fakeSender().sender).runOnce();
		await add('b@example.com');
		await worker(fakeSender(undefined, false).sender).runOnce();
		expect(await rows()).toMatchObject([
			{ status: 'sent', payload: null, recipient: 'a@example.com' },
			{ status: 'sent', payload: { link }, recipient: 'b@example.com' }
		]);
	});

	it('and the recipient are emptied 30 days after sending or failing', async () => {
		await add('sent@example.com');
		await worker(fakeSender(undefined, false).sender).runOnce();
		await add('failed@example.com');
		await worker(fakeSender(() => new SendError('smtp_550', true)).sender).runOnce();
		await add('waiting@example.com');

		const clean = () => withTenant(store.tenantId, (tx) => cleanUp(tx, clock));
		later(29 * 24 * 60);
		await clean();
		expect((await rows()).map((row) => row.recipient)).not.toContain(null);
		later(2 * 24 * 60);
		await clean();
		expect((await rows()).map((row) => [row.recipient, row.payload])).toEqual([
			[null, null],
			[null, null],
			['waiting@example.com', { link }]
		]);
	});
});

describe('the worker', () => {
	it('two at once send each message once', async () => {
		for (let n = 0; n < 20; n++) await add(`n${n}@example.com`);
		const first = fakeSender();
		const second = fakeSender();
		const other = createPlatformDb(testEnv.DATABASE_PLATFORM_URL!);
		await Promise.all([
			worker(first.sender).runOnce(),
			worker(second.sender, { db: other.db }).runOnce()
		]);
		await other.end();
		const all = [...first.sent, ...second.sent].map((email) => email.to.address);
		expect(all).toHaveLength(20);
		expect(new Set(all).size).toBe(20);
		expect(first.sent.length).toBeGreaterThan(0);
		expect(second.sent.length).toBeGreaterThan(0);
	});

	it('finishes what it is sending when it stops, and takes no more', async () => {
		await add('a@example.com');
		await add('b@example.com');
		let release = () => {};
		let begun = () => {};
		const started = new Promise<void>((resolve) => (begun = resolve));
		const slow: EmailSender = {
			sends: true,
			send: () => {
				begun();
				return new Promise<void>((resolve) => (release = resolve));
			}
		};
		const sending = worker(slow, { intervalMs: 5 });
		sending.start();
		await started;
		let stopped = false;
		const stopping = sending.stop().then(() => (stopped = true));
		await new Promise((resolve) => setTimeout(resolve, 20));
		expect(stopped).toBe(false);
		release();
		await stopping;
		expect((await rows()).map((row) => row.status)).toEqual(['sent', 'pending']);
	});

	it('goes on when the database is away for a while', async () => {
		await add();
		const { sender, sent } = fakeSender();
		let away = true;
		const db = new Proxy(database.db, {
			get(target, key) {
				if (key === 'transaction' && away) {
					away = false;
					return () => Promise.reject(Object.assign(new Error('secret'), { code: '57P01' }));
				}
				return Reflect.get(target, key) as unknown;
			}
		});
		logged.length = 0;
		const sending = worker(sender, { db, intervalMs: 5 });
		sending.start();
		await expect.poll(() => sent.length).toBe(1);
		await sending.stop();
		expect(logged).toEqual(['Notification worker: 57P01']);
	});
});

describe('a text message', () => {
	const number = '+46701740605';
	const addOne = (recipient = number) =>
		withTenant(store.tenantId, (tx) =>
			addText(tx, {
				recipient,
				locale: 'sv',
				payload: { link, number: '100001', totalOre: 4900 }
			})
		);
	function fakeTexts(sends = true) {
		const sent: Parameters<TextSender['send']>[0][] = [];
		const textSender: TextSender = { sends, send: (text) => Promise.resolve(void sent.push(text)) };
		return { textSender, sent };
	}

	it('goes to the sender of texts, and no email sender', async () => {
		await addOne();
		const email = fakeSender();
		const { textSender, sent } = fakeTexts();
		await worker(email.sender, { textSender }).runOnce();
		expect(email.sent).toEqual([]);
		expect(sent).toEqual([{ to: number, text: `Butiken Hörnet: order 100001, 49,00 kr. ${link}` }]);
		expect(await rows()).toMatchObject([{ status: 'sent', payload: null }]);
	});

	it('keeps its payload in preview, and is only for a Swedish mobile', async () => {
		await expect(addOne('+4681234567')).rejects.toThrow('mobile');
		await addOne();
		await worker(fakeSender().sender, { textSender: fakeTexts(false).textSender }).runOnce();
		expect(await rows()).toMatchObject([{ status: 'sent', payload: { number: '100001' } }]);
	});

	it('that waits when texts are turned off fails for good, with its own code', async () => {
		await addOne();
		await worker(fakeSender().sender).runOnce();
		expect(await rows()).toMatchObject([
			{ status: 'failed', last_error: 'sms_off', attempts: 1, payload: null }
		]);
	});

	it('leaves no number and no text in the log or the error', async () => {
		await addOne();
		logged.length = 0;
		const textSender = createMacSender(['+46721234567'], { command: '/usr/bin/false' });
		await worker(fakeSender().sender, { textSender }).runOnce();
		const [row] = await rows();
		expect(row.last_error).toBe('not_allowed');
		expect(logged.join()).toContain('not_allowed');
		for (const secret of [number, '701740605', link, '100001']) {
			expect(logged.join()).not.toContain(secret);
		}
	});

	it('cannot be read from another store', async () => {
		await addOne();
		const other = await addStore(platform, 'outbox-other');
		const seenBy = async (tenantId: string) =>
			(await withTenant(tenantId, (tx) => newestMessages(tx, 10))).map(({ channel }) => channel);
		// A test store has one email of its own.
		expect(await seenBy(other.tenantId)).toEqual(['email']);
		expect(await seenBy(store.tenantId)).toEqual(['sms']);
	});
});
