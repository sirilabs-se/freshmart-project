// Accounts, their sessions and the links sent to them. All belong to one store: the same email
// is another account in another store (ADR 3). See docs/data-model.md, Accounts.
import { sql } from 'drizzle-orm';
import {
	boolean,
	check,
	foreignKey,
	index,
	pgTable,
	text,
	timestamp,
	unique,
	uniqueIndex,
	uuid
} from 'drizzle-orm/pg-core';
import { tenantPolicies } from './tenant-policies.ts';
import { tenants } from './tenancy.ts';

const id = () =>
	uuid('id')
		.primaryKey()
		.default(sql`uuidv7()`);
const tenantId = () =>
	uuid('tenant_id')
		.notNull()
		.references(() => tenants.id);
const moment = (name: string) => timestamp(name, { withTimezone: true });

export const accounts = pgTable(
	'accounts',
	{
		id: id(),
		tenantId: tenantId(),
		/** Trimmed and in lower case. */
		email: text('email').notNull(),
		/** Argon2id. Empty until an invite is accepted. */
		passwordHash: text('password_hash'),
		role: text('role').notNull().default('customer'),
		firstName: text('first_name'),
		lastName: text('last_name'),
		phone: text('phone'),
		emailVerifiedAt: moment('email_verified_at'),
		lastActiveAt: moment('last_active_at'),
		/** When the customer was told that the unused account will be deleted. */
		deletionWarnedAt: moment('deletion_warned_at'),
		/** When it was registered, or registered again before it was confirmed. */
		createdAt: moment('created_at').notNull().defaultNow()
	},
	(t) => [
		unique('accounts_tenant_id_id_unique').on(t.tenantId, t.id),
		unique('accounts_tenant_id_email_unique').on(t.tenantId, t.email),
		check('accounts_email_check', sql`${t.email} = lower(btrim(${t.email}))`),
		check('accounts_role_check', sql`${t.role} in ('customer', 'staff', 'owner')`),
		...tenantPolicies()
	]
);

export const sessions = pgTable(
	'sessions',
	{
		id: id(),
		tenantId: tenantId(),
		accountId: uuid('account_id').notNull(),
		/** SHA-256 of the token in the cookie. */
		tokenHash: text('token_hash').notNull(),
		/** "Remember me": the session is extended while it is used. */
		remembered: boolean('remembered').notNull().default(false),
		expiresAt: moment('expires_at').notNull()
	},
	(t) => [
		unique('sessions_tenant_id_token_hash_unique').on(t.tenantId, t.tokenHash),
		foreignKey({
			name: 'sessions_account_fk',
			columns: [t.tenantId, t.accountId],
			foreignColumns: [accounts.tenantId, accounts.id]
		}).onDelete('cascade'),
		index('sessions_tenant_id_account_id_index').on(t.tenantId, t.accountId),
		...tenantPolicies()
	]
);

export const accountTokens = pgTable(
	'account_tokens',
	{
		id: id(),
		tenantId: tenantId(),
		accountId: uuid('account_id').notNull(),
		purpose: text('purpose').notNull(),
		/** The role an invite gives. */
		inviteRole: text('invite_role'),
		tokenHash: text('token_hash').notNull(),
		expiresAt: moment('expires_at').notNull(),
		usedAt: moment('used_at')
	},
	(t) => [
		unique('account_tokens_tenant_id_token_hash_unique').on(t.tenantId, t.tokenHash),
		foreignKey({
			name: 'account_tokens_account_fk',
			columns: [t.tenantId, t.accountId],
			foreignColumns: [accounts.tenantId, accounts.id]
		}).onDelete('cascade'),
		check(
			'account_tokens_purpose_check',
			sql`${t.purpose} in ('verify_email', 'reset_password', 'invite')`
		),
		check('account_tokens_invite_role_check', sql`${t.inviteRole} in ('staff', 'owner')`),
		index('account_tokens_tenant_id_account_id_index').on(t.tenantId, t.accountId),
		...tenantPolicies()
	]
);

/** Where a customer can have orders delivered. At most 20 an account (domain/account.ts). */
export const addresses = pgTable(
	'addresses',
	{
		id: id(),
		tenantId: tenantId(),
		accountId: uuid('account_id').notNull(),
		/** What the customer calls it, such as Home. */
		label: text('label').notNull(),
		street: text('street').notNull(),
		/** Such as a floor or a door code. */
		details: text('details'),
		/** Five digits, without a space. */
		postcode: text('postcode').notNull(),
		city: text('city').notNull(),
		isDefault: boolean('is_default').notNull().default(false)
	},
	(t) => [
		unique('addresses_tenant_id_id_unique').on(t.tenantId, t.id),
		foreignKey({
			name: 'addresses_account_fk',
			columns: [t.tenantId, t.accountId],
			foreignColumns: [accounts.tenantId, accounts.id]
		}).onDelete('cascade'),
		check('addresses_postcode_check', sql`${t.postcode} ~ '^[0-9]{5}$'`),
		index('addresses_tenant_id_account_id_index').on(t.tenantId, t.accountId),
		uniqueIndex('addresses_one_default')
			.on(t.tenantId, t.accountId)
			.where(sql`${t.isDefault}`),
		...tenantPolicies()
	]
);
