// Promo codes and carts. See docs/data-model.md, Cart and orders.
import { sql } from 'drizzle-orm';
import {
	boolean,
	check,
	foreignKey,
	index,
	integer,
	pgTable,
	text,
	timestamp,
	unique,
	uuid
} from 'drizzle-orm/pg-core';
import { accounts } from './accounts.ts';
import { products } from './catalogue.ts';
import { tenantPolicies } from './tenant-policies.ts';
import { branches, tenants } from './tenancy.ts';

const id = () =>
	uuid('id')
		.primaryKey()
		.default(sql`uuidv7()`);
const tenantId = () =>
	uuid('tenant_id')
		.notNull()
		.references(() => tenants.id);

export const promoCodes = pgTable(
	'promo_codes',
	{
		id: id(),
		tenantId: tenantId(),
		/** In upper case. */
		code: text('code').notNull(),
		percent: integer('percent').notNull(),
		/** It works from here until just before `endsAt`. Empty: no limit. */
		startsAt: timestamp('starts_at', { withTimezone: true }),
		endsAt: timestamp('ends_at', { withTimezone: true }),
		firstOrderOnly: boolean('first_order_only').notNull().default(false),
		isActive: boolean('is_active').notNull().default(true)
	},
	(t) => [
		unique('promo_codes_tenant_id_id_unique').on(t.tenantId, t.id),
		unique('promo_codes_tenant_id_code_unique').on(t.tenantId, t.code),
		check('promo_codes_code_check', sql`${t.code} ~ '^[A-ZÅÄÖ0-9-]{3,30}$'`),
		check('promo_codes_percent_check', sql`${t.percent} between 1 and 100`),
		check('promo_codes_dates_check', sql`${t.endsAt} > ${t.startsAt}`),
		...tenantPolicies()
	]
);

/** Of an account, or of a guest who holds its token, never both. No prices are stored. */
export const carts = pgTable(
	'carts',
	{
		id: id(),
		tenantId: tenantId(),
		branchId: uuid('branch_id').notNull(),
		accountId: uuid('account_id'),
		/** SHA-256 of the token in the guest's cookie. */
		tokenHash: text('token_hash'),
		promoCodeId: uuid('promo_code_id'),
		updatedAt: timestamp('updated_at', { withTimezone: true }).notNull()
	},
	(t) => [
		unique('carts_tenant_id_id_unique').on(t.tenantId, t.id),
		unique('carts_tenant_id_token_hash_unique').on(t.tenantId, t.tokenHash),
		unique('carts_tenant_id_account_id_branch_id_unique').on(t.tenantId, t.accountId, t.branchId),
		foreignKey({
			name: 'carts_branch_fk',
			columns: [t.tenantId, t.branchId],
			foreignColumns: [branches.tenantId, branches.id]
		}).onDelete('cascade'),
		foreignKey({
			name: 'carts_account_fk',
			columns: [t.tenantId, t.accountId],
			foreignColumns: [accounts.tenantId, accounts.id]
		}).onDelete('cascade'),
		// The migration empties only promo_code_id when a code is deleted, which Drizzle cannot say.
		foreignKey({
			name: 'carts_promo_code_fk',
			columns: [t.tenantId, t.promoCodeId],
			foreignColumns: [promoCodes.tenantId, promoCodes.id]
		}),
		check('carts_owner_check', sql`num_nonnulls(${t.accountId}, ${t.tokenHash}) = 1`),
		...tenantPolicies()
	]
);

export const cartItems = pgTable(
	'cart_items',
	{
		id: id(),
		tenantId: tenantId(),
		cartId: uuid('cart_id').notNull(),
		productId: uuid('product_id').notNull(),
		quantity: integer('quantity').notNull()
	},
	(t) => [
		unique('cart_items_tenant_id_id_unique').on(t.tenantId, t.id),
		unique('cart_items_tenant_id_cart_id_product_id_unique').on(t.tenantId, t.cartId, t.productId),
		foreignKey({
			name: 'cart_items_cart_fk',
			columns: [t.tenantId, t.cartId],
			foreignColumns: [carts.tenantId, carts.id]
		}).onDelete('cascade'),
		foreignKey({
			name: 'cart_items_product_fk',
			columns: [t.tenantId, t.productId],
			foreignColumns: [products.tenantId, products.id]
		}).onDelete('cascade'),
		check('cart_items_quantity_check', sql`${t.quantity} between 1 and 99`),
		index('cart_items_tenant_id_product_id_index').on(t.tenantId, t.productId),
		...tenantPolicies()
	]
);
