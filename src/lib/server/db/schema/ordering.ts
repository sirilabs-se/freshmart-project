// Carts. See docs/data-model.md, Cart and orders.
import { sql } from 'drizzle-orm';
import {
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
