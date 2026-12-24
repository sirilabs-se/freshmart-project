// The outbox: messages to customers, saved with what they are about and sent afterwards
// (ADR 6, src/lib/server/notifications/). See docs/data-model.md.
import { sql } from 'drizzle-orm';
import {
	check,
	index,
	integer,
	jsonb,
	pgTable,
	text,
	timestamp,
	unique,
	uuid
} from 'drizzle-orm/pg-core';
import { tenantPolicies } from './tenant-policies.ts';
import { tenants } from './tenancy.ts';

export const notifications = pgTable(
	'notifications',
	{
		/** Made with uuidv7(), so it also says when the message was added. */
		id: uuid('id')
			.primaryKey()
			.default(sql`uuidv7()`),
		tenantId: uuid('tenant_id')
			.notNull()
			.references(() => tenants.id),
		channel: text('channel').notNull(),
		template: text('template').notNull(),
		/** Emptied 30 days after sending or failing. */
		recipient: text('recipient'),
		/** What the text is made from. It can hold a secret link, so it is emptied early. */
		payload: jsonb('payload'),
		locale: text('locale').notNull(),
		status: text('status').notNull().default('pending'),
		attempts: integer('attempts').notNull().default(0),
		/** For a failed message: when it failed. */
		nextAttemptAt: timestamp('next_attempt_at', { withTimezone: true }).notNull().defaultNow(),
		/** A code, never a text. */
		lastError: text('last_error'),
		sentAt: timestamp('sent_at', { withTimezone: true })
	},
	(t) => [
		unique('notifications_tenant_id_id_unique').on(t.tenantId, t.id),
		check('notifications_channel_check', sql`${t.channel} in ('email', 'sms')`),
		check('notifications_status_check', sql`${t.status} in ('pending', 'sent', 'failed')`),
		check('notifications_locale_check', sql`${t.locale} in ('sv', 'en')`),
		check('notifications_attempts_check', sql`${t.attempts} >= 0`),
		check(
			'notifications_pending_check',
			sql`${t.status} <> 'pending' or (${t.recipient} is not null and ${t.payload} is not null)`
		),
		// Only the waiting messages, which are few: the worker never reads through the sent ones.
		index('notifications_due_index')
			.on(t.tenantId, t.nextAttemptAt)
			.where(sql`${t.status} = 'pending'`),
		...tenantPolicies()
	]
);
