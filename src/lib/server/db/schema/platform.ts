// Platform tables that belong to no single store. See docs/data-model.md, Platform.
import { sql } from 'drizzle-orm';
import { check, date, index, integer, pgTable, text, timestamp, uuid } from 'drizzle-orm/pg-core';

/**
 * VAT rates by class, from one day to another, both included; an empty end means until further
 * notice. Changed through migrations only. The exclusion constraint that stops two rates for the
 * same class and day is added by hand to the migration, because Drizzle cannot express it.
 */
export const vatRates = pgTable(
	'vat_rates',
	{
		id: uuid('id')
			.primaryKey()
			.default(sql`uuidv7()`),
		vatClass: text('vat_class').notNull(),
		percent: integer('percent').notNull(),
		validFrom: date('valid_from').notNull(),
		validTo: date('valid_to')
	},
	(t) => [
		check('vat_rates_vat_class_check', sql`${t.vatClass} in ('food', 'standard')`),
		check('vat_rates_percent_check', sql`${t.percent} between 0 and 100`),
		check('vat_rates_period_check', sql`${t.validTo} >= ${t.validFrom}`)
	]
);

/**
 * How often something was tried, for the limits (src/lib/server/rate-limits.ts). The key is a
 * hash, so no email or IP is stored. The table is unlogged; that is added by hand to the
 * migration, because Drizzle cannot express it.
 */
export const rateLimits = pgTable('rate_limits', {
	keyHash: text('key_hash').primaryKey(),
	windowStart: timestamp('window_start', { withTimezone: true }).notNull(),
	count: integer('count').notNull()
});

/** When each nightly job last ran, so that it runs once a night (lib/server/jobs/). */
export const jobRuns = pgTable('job_runs', {
	name: text('name').primaryKey(),
	lastStartedAt: timestamp('last_started_at', { withTimezone: true }).notNull(),
	lastFinishedAt: timestamp('last_finished_at', { withTimezone: true })
});

/** Who may sign in to platform admin. Only fm_platform has rights to it, granted by hand. */
export const platformAdmins = pgTable(
	'platform_admins',
	{
		id: uuid('id')
			.primaryKey()
			.default(sql`uuidv7()`),
		email: text('email').notNull().unique(),
		passwordHash: text('password_hash').notNull()
	},
	(t) => [check('platform_admins_email_check', sql`${t.email} = lower(${t.email})`)]
);

export const platformSessions = pgTable(
	'platform_sessions',
	{
		id: uuid('id')
			.primaryKey()
			.default(sql`uuidv7()`),
		adminId: uuid('admin_id')
			.notNull()
			.references(() => platformAdmins.id, { onDelete: 'cascade' }),
		tokenHash: text('token_hash').notNull().unique(),
		expiresAt: timestamp('expires_at', { withTimezone: true }).notNull()
	},
	(t) => [index('platform_sessions_admin_id_index').on(t.adminId)]
);
