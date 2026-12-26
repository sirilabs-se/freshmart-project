// Tables of the tenancy module: stores, domains, settings, branches and delivery areas.
// See docs/data-model.md. The database checks the rules itself, with constraints.
import { sql } from 'drizzle-orm';
import {
	boolean,
	check,
	foreignKey,
	integer,
	pgTable,
	text,
	timestamp,
	unique,
	uniqueIndex,
	uuid
} from 'drizzle-orm/pg-core';
import { tenantPolicies } from './tenant-policies.ts';

const id = () =>
	uuid('id')
		.primaryKey()
		.default(sql`uuidv7()`);
const tenantId = () =>
	uuid('tenant_id')
		.notNull()
		.references(() => tenants.id);

export const tenants = pgTable(
	'tenants',
	{
		id: id(),
		slug: text('slug').notNull().unique(),
		name: text('name').notNull(),
		status: text('status').notNull().default('active')
	},
	(t) => [
		// One hostname label: lower case letters, digits and inner hyphens, at most 63 characters.
		check(
			'tenants_slug_check',
			sql`${t.slug} ~ '^[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?$' and ${t.slug} not in ('admin', 'www')`
		),
		check('tenants_status_check', sql`${t.status} in ('active', 'suspended')`)
	]
);

// Not a T table: the hostname is looked up before the store is known, so it has no
// row-level security, and fm_app may only read it.
export const tenantDomains = pgTable(
	'tenant_domains',
	{
		id: id(),
		tenantId: tenantId(),
		hostname: text('hostname').notNull().unique(),
		isPrimary: boolean('is_primary').notNull().default(false),
		verifiedAt: timestamp('verified_at', { withTimezone: true })
	},
	(t) => [
		check('tenant_domains_hostname_check', sql`${t.hostname} = lower(${t.hostname})`),
		check(
			'tenant_domains_primary_verified_check',
			sql`not ${t.isPrimary} or ${t.verifiedAt} is not null`
		),
		uniqueIndex('tenant_domains_one_primary')
			.on(t.tenantId)
			.where(sql`${t.isPrimary}`)
	]
);

export const tenantSettings = pgTable(
	'tenant_settings',
	{
		tenantId: uuid('tenant_id')
			.primaryKey()
			.references(() => tenants.id),
		template: text('template').notNull().default('classic'),
		tagline: text('tagline'),
		logoKey: text('logo_key'),
		faviconKey: text('favicon_key'),
		// Empty: the template's own colours.
		brandColor: text('brand_color'),
		accentColor: text('accent_color'),
		defaultLocale: text('default_locale').notNull().default('sv'),
		orderPrefix: text('order_prefix').notNull(),
		nextOrderNumber: integer('next_order_number').notNull().default(1),
		legalName: text('legal_name'),
		orgNumber: text('org_number'),
		contactEmail: text('contact_email'),
		contactPhone: text('contact_phone'),
		contactAddress: text('contact_address'),
		facebookUrl: text('facebook_url'),
		instagramUrl: text('instagram_url'),
		xUrl: text('x_url'),
		/** Raised by the settings forms, so that two people at once overwrite nothing. */
		version: integer('version').notNull().default(1)
	},
	(t) => [
		check('tenant_settings_brand_color_check', sql`${t.brandColor} ~ '^#[0-9a-f]{6}$'`),
		check('tenant_settings_accent_color_check', sql`${t.accentColor} ~ '^#[0-9a-f]{6}$'`),
		check('tenant_settings_default_locale_check', sql`${t.defaultLocale} in ('sv', 'en')`),
		check('tenant_settings_order_prefix_check', sql`${t.orderPrefix} ~ '^[A-Z]{1,5}$'`),
		check('tenant_settings_next_order_number_check', sql`${t.nextOrderNumber} > 0`),
		...tenantPolicies()
	]
);

export const branches = pgTable(
	'branches',
	{
		id: id(),
		tenantId: tenantId(),
		name: text('name').notNull(),
		isDefault: boolean('is_default').notNull().default(false),
		deliveryFeeOre: integer('delivery_fee_ore').notNull().default(0),
		// Empty: delivery is never free.
		freeDeliveryFromOre: integer('free_delivery_from_ore'),
		deliveryText: text('delivery_text'),
		openingHours: text('opening_hours')
	},
	(t) => [
		unique('branches_tenant_id_id_unique').on(t.tenantId, t.id),
		uniqueIndex('branches_one_default')
			.on(t.tenantId)
			.where(sql`${t.isDefault}`),
		check('branches_delivery_fee_ore_check', sql`${t.deliveryFeeOre} >= 0`),
		check('branches_free_delivery_from_ore_check', sql`${t.freeDeliveryFromOre} >= 0`),
		...tenantPolicies()
	]
);

export const deliveryAreas = pgTable(
	'delivery_areas',
	{
		id: id(),
		tenantId: tenantId(),
		branchId: uuid('branch_id').notNull(),
		postcodePrefix: text('postcode_prefix').notNull()
	},
	(t) => [
		unique('delivery_areas_tenant_id_id_unique').on(t.tenantId, t.id),
		unique('delivery_areas_branch_prefix_unique').on(t.tenantId, t.branchId, t.postcodePrefix),
		foreignKey({
			name: 'delivery_areas_branch_fk',
			columns: [t.tenantId, t.branchId],
			foreignColumns: [branches.tenantId, branches.id]
		}),
		check('delivery_areas_postcode_prefix_check', sql`${t.postcodePrefix} ~ '^[0-9]{2,5}$'`),
		...tenantPolicies()
	]
);

/** One Markdown text per store, page and language. */
export const contentPages = pgTable(
	'content_pages',
	{
		id: id(),
		tenantId: tenantId(),
		slug: text('slug').notNull(),
		locale: text('locale').notNull(),
		body: text('body').notNull()
	},
	(t) => [
		unique('content_pages_tenant_id_id_unique').on(t.tenantId, t.id),
		unique('content_pages_slug_locale_unique').on(t.tenantId, t.slug, t.locale),
		check(
			'content_pages_slug_check',
			sql`${t.slug} in ('terms', 'privacy', 'delivery', 'returns', 'contact')`
		),
		check('content_pages_locale_check', sql`${t.locale} in ('sv', 'en')`),
		// Some text that is not white space, and no more than 50,000 characters.
		check(
			'content_pages_body_check',
			sql`${t.body} ~ '[^[:space:]]' and char_length(${t.body}) <= 50000`
		),
		...tenantPolicies()
	]
);
