// The rows of the outbox: adding a message, taking one that is due, and writing how it went.
import { and, asc, desc, eq, gte, lt, lte, or, sql } from 'drizzle-orm';
import { z } from 'zod';
import type { TenantTx } from '#lib/server/db/index.ts';
import type { PlatformDb } from '#lib/server/db/platform-pool.ts';
import { notifications } from '#lib/server/db/schema/index.ts';
import {
	orderText,
	templates,
	textTemplate,
	type OrderText,
	type Payload,
	type TemplateName
} from './templates.ts';
import { isSwedishMobile } from '#lib/domain/account.ts';
import { messageKeptMs } from '#lib/domain/retention.ts';

export const maxAttempts = 5;
/** The pause after the first, second, third and fourth attempt, in minutes. */
const pauses = [1, 5, 15, 30];
/** After the last attempt: longer than sending may take. */
const lastWait = 1;

const minutesAfter = (now: Date, minutes: number) => new Date(now.getTime() + minutes * 60_000);

/** One plain address, trimmed and in lower case. */
const address = z.string().trim().toLowerCase().max(254).pipe(z.email());

/**
 * Adds a message in the caller's transaction, so it is saved only with what it is about. Throws
 * for a recipient or payload that is not right.
 */
export async function addMessage<N extends TemplateName>(
	tx: TenantTx,
	message: { template: N; recipient: string; payload: Payload<N>; locale: 'sv' | 'en' }
): Promise<void> {
	await tx.insert(notifications).values({
		tenantId: sql`current_setting('app.tenant_id')::uuid`,
		channel: 'email',
		template: message.template,
		recipient: address.parse(message.recipient),
		payload: templates[message.template].payload.parse(message.payload),
		locale: message.locale
	});
}

/** A text message, added like `addMessage`. Only to a Swedish mobile number, as `+46…`. */
export async function addText(
	tx: TenantTx,
	message: { recipient: string; payload: OrderText; locale: 'sv' | 'en' }
): Promise<void> {
	if (!isSwedishMobile(message.recipient)) throw new Error('Not a Swedish mobile number');
	await tx.insert(notifications).values({
		tenantId: sql`current_setting('app.tenant_id')::uuid`,
		channel: 'sms',
		template: textTemplate,
		recipient: message.recipient,
		payload: orderText.parse(message.payload),
		locale: message.locale
	});
}

export type Taken = {
	id: string;
	channel: 'email' | 'sms';
	tenantId: string;
	template: string;
	recipient: string;
	payload: unknown;
	locale: 'sv' | 'en';
	attempts: number;
};

const failed = (now: Date, code: string) => ({
	status: 'failed',
	payload: null,
	lastError: code,
	nextAttemptAt: now
});

/**
 * Takes the message that has waited longest, or null. Counts the attempt and sets the next one in
 * one short transaction, so that no lock is held while it is sent.
 */
export async function takeDue(db: PlatformDb, now: Date): Promise<Taken | null> {
	const due = and(eq(notifications.status, 'pending'), lte(notifications.nextAttemptAt, now));
	return db.transaction(async (tx) => {
		// The app stopped during the last attempt: nothing is known about it, so no more.
		await tx
			.update(notifications)
			.set(failed(now, 'interrupted'))
			.where(and(due, gte(notifications.attempts, maxAttempts)));

		const [row] = await tx
			.select()
			.from(notifications)
			.where(and(due, lt(notifications.attempts, maxAttempts)))
			.orderBy(asc(notifications.nextAttemptAt))
			.limit(1)
			.for('update', { skipLocked: true });
		if (!row) return null;

		const attempts = row.attempts + 1;
		await tx
			.update(notifications)
			.set({ attempts, nextAttemptAt: minutesAfter(now, pauses[attempts - 1] ?? lastWait) })
			.where(eq(notifications.id, row.id));
		return {
			id: row.id,
			channel: row.channel as 'email' | 'sms',
			tenantId: row.tenantId,
			template: row.template,
			// A pending message always has both.
			recipient: row.recipient!,
			payload: row.payload,
			locale: row.locale as 'sv' | 'en',
			attempts
		};
	});
}

/** `keepPayload`: in preview, the payload stays, for /dev/messages. */
export async function markSent(db: PlatformDb, id: string, now: Date, keepPayload: boolean) {
	await db
		.update(notifications)
		.set({ status: 'sent', sentAt: now, lastError: null, ...(!keepPayload && { payload: null }) })
		.where(and(eq(notifications.id, id), eq(notifications.status, 'pending')));
}

/** The attempt failed. `final`: there is no point in trying again. */
export async function markFailed(
	db: PlatformDb,
	message: Taken,
	now: Date,
	{ code, final }: { code: string; final: boolean }
) {
	const last = final || message.attempts >= maxAttempts;
	await db
		.update(notifications)
		.set(last ? failed(now, code) : { lastError: code })
		.where(
			and(
				eq(notifications.id, message.id),
				eq(notifications.status, 'pending'),
				// Not if someone else has taken it since.
				eq(notifications.attempts, message.attempts)
			)
		);
}

/** Empties recipient and payload 30 days after sending or failing. The row stays, for counting. */
export async function cleanUp(tx: TenantTx, now: Date): Promise<void> {
	const before = new Date(now.getTime() - messageKeptMs);
	await tx
		.update(notifications)
		.set({ recipient: null, payload: null })
		.where(
			or(
				and(eq(notifications.status, 'sent'), lt(notifications.sentAt, before)),
				and(eq(notifications.status, 'failed'), lt(notifications.nextAttemptAt, before))
			)
		);
}

/** The store's newest messages, for /dev/messages. */
export async function newestMessages(tx: TenantTx, limit: number) {
	// The id is made with uuidv7(), so it is in the order of adding.
	return tx
		.select({
			id: notifications.id,
			channel: notifications.channel,
			template: notifications.template,
			recipient: notifications.recipient,
			payload: notifications.payload,
			locale: notifications.locale,
			status: notifications.status,
			attempts: notifications.attempts,
			lastError: notifications.lastError,
			addedAt: sql<string>`uuid_extract_timestamp(${notifications.id})`.mapWith((value: string) =>
				new Date(value).toISOString()
			)
		})
		.from(notifications)
		.orderBy(desc(notifications.id))
		.limit(limit);
}
