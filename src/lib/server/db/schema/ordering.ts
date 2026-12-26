// Promo codes, carts and orders. See docs/data-model.md, Cart and orders.
import { sql } from 'drizzle-orm';
import {
	boolean,
	check,
	foreignKey,
	index,
	integer,
	jsonb,
	pgTable,
	text,
	timestamp,
	unique,
	uuid
} from 'drizzle-orm/pg-core';
import { accounts } from './accounts.ts';
import { products } from './catalogue.ts';
import type { Seller } from '../../../domain/receipt.ts';
import type { VatLine } from '../../../domain/vat.ts';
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
		isActive: boolean('is_active').notNull().default(true),
		version: integer('version').notNull().default(1)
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

/**
 * An order keeps its own copy of everything that counts. Contact and address are columns of their
 * own; phone, email, details and note are emptied after a while.
 */
export const orders = pgTable(
	'orders',
	{
		id: id(),
		tenantId: tenantId(),
		branchId: uuid('branch_id').notNull(),
		/** Null for a guest, and once the account is deleted. */
		accountId: uuid('account_id'),
		number: text('number').notNull(),
		/** SHA-256 of the key of the checkout page: one order per key. */
		idempotencyKey: text('idempotency_key').notNull(),
		/** SHA-256 of the token in the order's private link. */
		linkTokenHash: text('link_token_hash').notNull(),
		placedAt: timestamp('placed_at', { withTimezone: true }).notNull(),
		status: text('status').notNull().default('placed'),
		paymentStatus: text('payment_status').notNull().default('unpaid'),
		paymentMethod: text('payment_method'),
		collectedOre: integer('collected_ore'),
		paidAt: timestamp('paid_at', { withTimezone: true }),
		collectedBy: uuid('collected_by'),
		name: text('name').notNull(),
		email: text('email'),
		phone: text('phone'),
		street: text('street').notNull(),
		details: text('details'),
		postcode: text('postcode').notNull(),
		city: text('city').notNull(),
		note: text('note'),
		deliveryText: text('delivery_text'),
		promoCode: text('promo_code'),
		promoPercent: integer('promo_percent'),
		subtotalOre: integer('subtotal_ore').notNull(),
		discountOre: integer('discount_ore').notNull(),
		deliveryFeeOre: integer('delivery_fee_ore').notNull(),
		totalOre: integer('total_ore').notNull(),
		vatLines: jsonb('vat_lines').$type<VatLine[]>().notNull(),
		// The store's details as they were at delivery, for the receipt. Empty until then.
		seller: jsonb('seller').$type<Seller>(),
		locale: text('locale').notNull(),
		cancelReason: text('cancel_reason')
	},
	(t) => [
		unique('orders_tenant_id_id_unique').on(t.tenantId, t.id),
		unique('orders_tenant_id_number_unique').on(t.tenantId, t.number),
		unique('orders_tenant_id_idempotency_key_unique').on(t.tenantId, t.idempotencyKey),
		unique('orders_tenant_id_link_token_hash_unique').on(t.tenantId, t.linkTokenHash),
		index('orders_tenant_id_account_id_index').on(t.tenantId, t.accountId),
		index('orders_tenant_id_email_index').on(t.tenantId, t.email),
		index('orders_tenant_id_placed_at_index').on(t.tenantId, t.placedAt),
		foreignKey({
			name: 'orders_branch_fk',
			columns: [t.tenantId, t.branchId],
			foreignColumns: [branches.tenantId, branches.id]
		}),
		// The migration empties only the one column when an account is deleted.
		foreignKey({
			name: 'orders_account_fk',
			columns: [t.tenantId, t.accountId],
			foreignColumns: [accounts.tenantId, accounts.id]
		}),
		foreignKey({
			name: 'orders_collected_by_fk',
			columns: [t.tenantId, t.collectedBy],
			foreignColumns: [accounts.tenantId, accounts.id]
		}),
		check(
			'orders_status_check',
			sql`${t.status} in ('placed', 'packed', 'out_for_delivery', 'delivered', 'cancelled')`
		),
		check('orders_payment_status_check', sql`${t.paymentStatus} in ('unpaid', 'paid')`),
		check('orders_payment_method_check', sql`${t.paymentMethod} in ('cash', 'card')`),
		check(
			'orders_delivered_paid_check',
			sql`${t.status} <> 'delivered' or ${t.paymentStatus} = 'paid'`
		),
		check('orders_promo_percent_check', sql`${t.promoPercent} between 1 and 100`),
		check('orders_promo_complete_check', sql`num_nonnulls(${t.promoCode}, ${t.promoPercent}) <> 1`),
		check(
			'orders_amounts_check',
			sql`least(${t.subtotalOre}, ${t.discountOre}, ${t.deliveryFeeOre}, ${t.totalOre}, ${t.collectedOre}) >= 0`
		),
		check('orders_locale_check', sql`${t.locale} in ('sv', 'en')`),
		...tenantPolicies()
	]
);

export const orderItems = pgTable(
	'order_items',
	{
		id: id(),
		tenantId: tenantId(),
		orderId: uuid('order_id').notNull(),
		productId: uuid('product_id').notNull(),
		name: text('name').notNull(),
		sizeText: text('size_text').notNull(),
		unitPriceOre: integer('unit_price_ore').notNull(),
		vatClass: text('vat_class').notNull(),
		vatPercent: integer('vat_percent').notNull(),
		quantityOrdered: integer('quantity_ordered').notNull(),
		/** Staff can reduce it. */
		quantity: integer('quantity').notNull()
	},
	(t) => [
		unique('order_items_tenant_id_id_unique').on(t.tenantId, t.id),
		unique('order_items_tenant_id_order_id_product_id_unique').on(
			t.tenantId,
			t.orderId,
			t.productId
		),
		foreignKey({
			name: 'order_items_order_fk',
			columns: [t.tenantId, t.orderId],
			foreignColumns: [orders.tenantId, orders.id]
		}).onDelete('cascade'),
		// No cascade: a product in an order is archived, never deleted.
		foreignKey({
			name: 'order_items_product_fk',
			columns: [t.tenantId, t.productId],
			foreignColumns: [products.tenantId, products.id]
		}),
		check('order_items_unit_price_ore_check', sql`${t.unitPriceOre} >= 0`),
		check('order_items_vat_class_check', sql`${t.vatClass} in ('food', 'standard')`),
		check('order_items_vat_percent_check', sql`${t.vatPercent} between 0 and 100`),
		check('order_items_quantity_ordered_check', sql`${t.quantityOrdered} between 1 and 99`),
		check('order_items_quantity_check', sql`${t.quantity} between 0 and ${t.quantityOrdered}`),
		...tenantPolicies()
	]
);

/** What happened to an order. Never changed, and deleted only with the order. */
export const orderEvents = pgTable(
	'order_events',
	{
		id: id(),
		tenantId: tenantId(),
		orderId: uuid('order_id').notNull(),
		type: text('type').notNull(),
		/** Null for a guest or the system, and once the account is deleted. */
		actorAccountId: uuid('actor_account_id'),
		/** A copy of a staff member's name. */
		actorName: text('actor_name'),
		data: jsonb('data').notNull().default({}),
		createdAt: timestamp('created_at', { withTimezone: true }).notNull()
	},
	(t) => [
		unique('order_events_tenant_id_id_unique').on(t.tenantId, t.id),
		index('order_events_tenant_id_order_id_index').on(t.tenantId, t.orderId),
		foreignKey({
			name: 'order_events_order_fk',
			columns: [t.tenantId, t.orderId],
			foreignColumns: [orders.tenantId, orders.id]
		}).onDelete('cascade'),
		foreignKey({
			name: 'order_events_actor_fk',
			columns: [t.tenantId, t.actorAccountId],
			foreignColumns: [accounts.tenantId, accounts.id]
		}),
		...tenantPolicies()
	]
);
