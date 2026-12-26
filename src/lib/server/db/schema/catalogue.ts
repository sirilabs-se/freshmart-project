// Tables of the catalogue module: categories, products, their price in a branch, and the price
// history. See docs/data-model.md. The database checks the rules itself, with constraints.
import { sql, type SQL } from 'drizzle-orm';
import {
	boolean,
	check,
	date,
	foreignKey,
	integer,
	jsonb,
	pgTable,
	text,
	timestamp,
	unique,
	uuid,
	type AnyPgColumn
} from 'drizzle-orm/pg-core';
import type { ImportPreview, ImportResult } from '../../../domain/product-import.ts';
import { allergenCodes } from '../../../domain/allergens.ts';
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

/** Lower case letters, digits and single hyphens. */
const isSlug = (column: AnyPgColumn): SQL => sql`${column} ~ '^[a-z0-9]+(-[a-z0-9]+)*$'`;
const allergenList = sql.raw(allergenCodes.map((code) => `'${code}'`).join(', '));

export const categories = pgTable(
	'categories',
	{
		id: id(),
		tenantId: tenantId(),
		slug: text('slug').notNull(),
		name: text('name').notNull(),
		intro: text('intro'),
		sortOrder: integer('sort_order').notNull().default(0),
		imageKey: text('image_key'),
		version: integer('version').notNull().default(1)
	},
	(t) => [
		unique('categories_tenant_id_id_unique').on(t.tenantId, t.id),
		unique('categories_slug_unique').on(t.tenantId, t.slug),
		check('categories_slug_check', isSlug(t.slug)),
		// These addresses are collections.
		check('categories_slug_reserved_check', sql`${t.slug} not in ('organic', 'deals')`),
		...tenantPolicies()
	]
);

export const products = pgTable(
	'products',
	{
		id: id(),
		tenantId: tenantId(),
		slug: text('slug').notNull(),
		categoryId: uuid('category_id').notNull(),
		name: text('name').notNull(),
		type: text('type'),
		description: text('description'),
		storage: text('storage'),
		ingredients: text('ingredients'),
		// Empty (null): not stated. An empty list: contains no listed allergens.
		allergens: text('allergens').array(),
		originCountry: text('origin_country'),
		isOrganic: boolean('is_organic').notNull().default(false),
		isFeatured: boolean('is_featured').notNull().default(false),
		// For goods such as apples, which need no list of ingredients.
		isSingleIngredient: boolean('is_single_ingredient').notNull().default(false),
		netQuantity: integer('net_quantity'),
		netUnit: text('net_unit'),
		vatClass: text('vat_class').notNull(),
		imageKey: text('image_key'),
		status: text('status').notNull().default('draft'),
		// Raised by each save of the form or the status, so that an older form saves nothing.
		version: integer('version').notNull().default(1)
	},
	(t) => [
		unique('products_tenant_id_id_unique').on(t.tenantId, t.id),
		unique('products_slug_unique').on(t.tenantId, t.slug),
		// No cascade: a category with products cannot be deleted.
		foreignKey({
			name: 'products_category_fk',
			columns: [t.tenantId, t.categoryId],
			foreignColumns: [categories.tenantId, categories.id]
		}),
		check('products_slug_check', isSlug(t.slug)),
		check('products_allergens_check', sql`${t.allergens} <@ array[${allergenList}]::text[]`),
		check('products_origin_country_check', sql`${t.originCountry} ~ '^[A-Z]{2}$'`),
		check('products_net_quantity_check', sql`${t.netQuantity} > 0`),
		check('products_net_unit_check', sql`${t.netUnit} in ('g', 'ml', 'piece')`),
		check('products_vat_class_check', sql`${t.vatClass} in ('food', 'standard')`),
		check('products_status_check', sql`${t.status} in ('draft', 'active', 'archived')`),
		check(
			'products_active_quantity_check',
			sql`${t.status} <> 'active' or (${t.netQuantity} is not null and ${t.netUnit} is not null)`
		),
		check(
			'products_active_food_check',
			sql`${t.status} <> 'active' or ${t.vatClass} <> 'food' or (${t.allergens} is not null and (${t.isSingleIngredient} or coalesce(btrim(${t.ingredients}), '') <> ''))`
		),
		...tenantPolicies()
	]
);

export const branchProducts = pgTable(
	'branch_products',
	{
		id: id(),
		tenantId: tenantId(),
		branchId: uuid('branch_id').notNull(),
		productId: uuid('product_id').notNull(),
		priceOre: integer('price_ore').notNull(),
		offerPriceOre: integer('offer_price_ore'),
		// Days in the shop's time zone, both included.
		offerFrom: date('offer_from'),
		offerTo: date('offer_to'),
		isAvailable: boolean('is_available').notNull().default(true),
		popularity: integer('popularity').notNull().default(0)
	},
	(t) => [
		unique('branch_products_tenant_id_id_unique').on(t.tenantId, t.id),
		unique('branch_products_product_unique').on(t.tenantId, t.branchId, t.productId),
		foreignKey({
			name: 'branch_products_branch_fk',
			columns: [t.tenantId, t.branchId],
			foreignColumns: [branches.tenantId, branches.id]
		}),
		foreignKey({
			name: 'branch_products_product_fk',
			columns: [t.tenantId, t.productId],
			foreignColumns: [products.tenantId, products.id]
		}),
		check('branch_products_price_ore_check', sql`${t.priceOre} > 0`),
		check('branch_products_offer_price_ore_check', sql`${t.offerPriceOre} > 0`),
		check(
			'branch_products_offer_complete_check',
			sql`num_nonnulls(${t.offerPriceOre}, ${t.offerFrom}, ${t.offerTo}) in (0, 3)`
		),
		check('branch_products_offer_dates_check', sql`${t.offerTo} >= ${t.offerFrom}`),
		check('branch_products_popularity_check', sql`${t.popularity} >= 0`),
		...tenantPolicies()
	]
);

/**
 * The price that applied from one moment until the next, offers included. The exclusion
 * constraint that stops overlaps is added by hand to the migration.
 */
export const priceHistory = pgTable(
	'price_history',
	{
		id: id(),
		tenantId: tenantId(),
		branchProductId: uuid('branch_product_id').notNull(),
		priceOre: integer('price_ore').notNull(),
		validFrom: timestamp('valid_from', { withTimezone: true }).notNull(),
		// Empty: until further notice.
		validTo: timestamp('valid_to', { withTimezone: true })
	},
	(t) => [
		unique('price_history_tenant_id_id_unique').on(t.tenantId, t.id),
		foreignKey({
			name: 'price_history_branch_product_fk',
			columns: [t.tenantId, t.branchProductId],
			foreignColumns: [branchProducts.tenantId, branchProducts.id]
		}),
		check('price_history_price_ore_check', sql`${t.priceOre} > 0`),
		check('price_history_period_check', sql`${t.validTo} > ${t.validFrom}`),
		...tenantPolicies()
	]
);

/** The checked rows of a CSV file, kept for a day so that "Import" needs no second upload. */
export const productImports = pgTable(
	'product_imports',
	{
		id: id(),
		tenantId: tenantId(),
		createdAt: timestamp('created_at', { withTimezone: true }).notNull(),
		rows: jsonb('rows').$type<ImportPreview>().notNull(),
		/** Empty until it is imported. */
		result: jsonb('result').$type<ImportResult>()
	},
	(t) => [unique('product_imports_tenant_id_id_unique').on(t.tenantId, t.id), ...tenantPolicies()]
);
