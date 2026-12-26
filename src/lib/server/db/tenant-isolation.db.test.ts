// One store cannot read or change another's rows (TEN-3), checked as fm_app through withTenant().
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { sql, type SQL } from 'drizzle-orm';
import { drizzle } from 'drizzle-orm/node-postgres';
import type pg from 'pg';
import {
	appPool,
	connectApp,
	connectOwner,
	failure,
	platformPool
} from '../../../../tests/db/connections.ts';
import { tenantTablesIn } from '../../../../tests/db/catalogue.ts';
import { addStore, type TestStore } from '../../../../tests/db/stores.ts';
import { createWithTenant, type WithTenant } from './tenant.ts';

const rlsDenied = /new row violates row-level security policy/;

type TenantTable = {
	name: string;
	/** Columns and values of a new row for the store. */
	newRow: (store: TestStore) => SQL;
	/** A change to a column other than tenant_id. */
	change: SQL;
};

// Every T table. A test below fails with the name of any T table missing here.
const tenantTables: TenantTable[] = [
	{
		name: 'tenant_settings',
		newRow: (s) => sql`(tenant_id, order_prefix) values (${s.tenantId}, 'NEW')`,
		change: sql`tagline = 'changed'`
	},
	{
		name: 'branches',
		newRow: (s) => sql`(tenant_id, name) values (${s.tenantId}, 'New branch')`,
		change: sql`name = 'changed'`
	},
	{
		name: 'delivery_areas',
		newRow: (s) =>
			sql`(tenant_id, branch_id, postcode_prefix) values (${s.tenantId}, ${s.branchId}, '99')`,
		change: sql`postcode_prefix = '98'`
	},
	{
		name: 'content_pages',
		newRow: (s) =>
			sql`(tenant_id, slug, locale, body) values (${s.tenantId}, 'returns', 'en', 'New')`,
		change: sql`body = 'changed'`
	},
	{
		name: 'categories',
		newRow: (s) => sql`(tenant_id, slug, name) values (${s.tenantId}, 'new', 'New')`,
		change: sql`name = 'changed'`
	},
	{
		name: 'products',
		newRow: (s) =>
			sql`(tenant_id, category_id, slug, name, vat_class) values (${s.tenantId}, ${s.categoryId}, 'new', 'New', 'food')`,
		change: sql`name = 'changed'`
	},
	{
		name: 'branch_products',
		newRow: (s) =>
			sql`(tenant_id, branch_id, product_id, price_ore) values (${s.tenantId}, ${s.branchId}, ${s.productId}, 200)`,
		change: sql`price_ore = 1`
	},
	{
		name: 'price_history',
		newRow: (s) =>
			sql`(tenant_id, branch_product_id, price_ore, valid_from, valid_to) values (${s.tenantId}, ${s.branchProductId}, 100, '2024-01-01', '2024-02-01')`,
		change: sql`price_ore = 1`
	},
	{
		name: 'product_imports',
		newRow: (s) => sql`(tenant_id, created_at, rows) values (${s.tenantId}, now(), '{}')`,
		change: sql`rows = '[]'`
	},
	{
		name: 'notifications',
		newRow: (s) =>
			sql`(tenant_id, channel, template, recipient, payload, locale) values (${s.tenantId}, 'email', 'confirm-address', 'new@example.com', '{}', 'sv')`,
		change: sql`recipient = 'changed@example.com'`
	},
	{
		name: 'accounts',
		newRow: (s) => sql`(tenant_id, email) values (${s.tenantId}, 'new@example.com')`,
		change: sql`first_name = 'changed'`
	},
	{
		name: 'sessions',
		newRow: (s) =>
			sql`(tenant_id, account_id, token_hash, expires_at) values (${s.tenantId}, ${s.accountId}, 'new', '2100-01-01')`,
		change: sql`expires_at = '2000-01-01'`
	},
	{
		name: 'account_tokens',
		newRow: (s) =>
			sql`(tenant_id, account_id, purpose, token_hash, expires_at) values (${s.tenantId}, ${s.accountId}, 'verify_email', 'new', '2100-01-01')`,
		change: sql`used_at = now()`
	},
	{
		name: 'addresses',
		newRow: (s) =>
			sql`(tenant_id, account_id, label, street, postcode, city) values (${s.tenantId}, ${s.accountId}, 'New', 'New 1', '12345', 'Town')`,
		change: sql`street = 'changed'`
	},
	{
		name: 'promo_codes',
		newRow: (s) => sql`(tenant_id, code, percent) values (${s.tenantId}, 'NEW', 5)`,
		change: sql`percent = 50`
	},
	{
		name: 'orders',
		newRow: (s) =>
			sql`(tenant_id, branch_id, number, idempotency_key, link_token_hash, placed_at, name, street, postcode, city, subtotal_ore, discount_ore, delivery_fee_ore, total_ore, vat_lines, locale) values (${s.tenantId}, ${s.branchId}, 'NEW', 'new', 'new', now(), 'N', 'S', '12345', 'C', 1, 0, 0, 1, '[]', 'sv')`,
		change: sql`note = 'x'`
	},
	{
		name: 'order_items',
		newRow: (s) =>
			sql`(tenant_id, order_id, product_id, name, size_text, unit_price_ore, vat_class, vat_percent, quantity_ordered, quantity) values (${s.tenantId}, ${s.orderId}, ${s.productId}, 'N', '1', 1, 'food', 12, 1, 1)`,
		change: sql`quantity = 0`
	},
	{
		name: 'order_events',
		newRow: (s) =>
			sql`(tenant_id, order_id, type, created_at) values (${s.tenantId}, ${s.orderId}, 'placed', now())`,
		change: sql`type = 'x'`
	},
	{
		name: 'carts',
		newRow: (s) =>
			sql`(tenant_id, branch_id, token_hash, updated_at) values (${s.tenantId}, ${s.branchId}, 'new', now())`,
		change: sql`updated_at = now()`
	},
	{
		name: 'cart_items',
		newRow: (s) =>
			sql`(tenant_id, cart_id, product_id, quantity) values (${s.tenantId}, ${s.cartId}, ${s.productId}, 2)`,
		change: sql`quantity = 9`
	}
];

let platform: pg.Pool;
let app: pg.Pool;
let withTenant: WithTenant;
let a: TestStore;
let b: TestStore;

beforeAll(async () => {
	platform = platformPool();
	app = appPool();
	withTenant = createWithTenant(app);
	a = await addStore(platform, 'a');
	b = await addStore(platform, 'b');
});
afterAll(async () => {
	await Promise.all([platform.end(), app.end()]);
});

/** Rows of a table that belong to the store, read as fm_platform, which sees every store. */
async function rowsOf(table: string, store: TestStore) {
	const { rows } = await platform.query<Record<string, unknown>>(
		`select * from ${table} where tenant_id = $1 order by 1`,
		[store.tenantId]
	);
	return rows;
}

it('covers every T table', async () => {
	const inCatalogue = await tenantTablesIn(platform, 'public');
	const missing = inCatalogue.filter((name) => !tenantTables.some((t) => t.name === name));
	expect(missing, 'T tables missing from the list in this file').toEqual([]);
});

describe.each(tenantTables)('$name, as store A', ({ name, newRow, change }) => {
	const table = sql.identifier(name);

	it("reads only A's rows", async () => {
		const { rows } = await withTenant(a.tenantId, (tx) => tx.execute(sql`select * from ${table}`));
		expect(rows.length).toBeGreaterThan(0);
		expect(new Set(rows.map((row) => row.tenant_id))).toEqual(new Set([a.tenantId]));
	});

	it('cannot insert a row for B', async () => {
		const message = await failure(
			withTenant(a.tenantId, (tx) => tx.execute(sql`insert into ${table} ${newRow(b)}`))
		);
		expect(message).toMatch(rlsDenied);
	});

	it("does not change or delete B's rows", async () => {
		const before = await rowsOf(name, b);
		const results = await withTenant(a.tenantId, async (tx) => [
			await tx.execute(sql`update ${table} set ${change} where tenant_id = ${b.tenantId}`),
			await tx.execute(sql`delete from ${table} where tenant_id = ${b.tenantId}`)
		]);
		expect(results.map((result) => result.rowCount)).toEqual([0, 0]);
		expect(await rowsOf(name, b)).toEqual(before);
	});

	it('cannot move a row to B', async () => {
		const message = await failure(
			withTenant(a.tenantId, (tx) =>
				tx.execute(
					sql`update ${table} set tenant_id = ${b.tenantId} where tenant_id = ${a.tenantId}`
				)
			)
		);
		expect(message).toMatch(rlsDenied);
	});
});

describe.each(tenantTables)('$name, with no store set', ({ name, newRow }) => {
	let client: pg.Client;
	beforeAll(async () => {
		client = await connectApp();
	});
	afterAll(async () => {
		await client.end();
	});

	it('shows no rows', async () => {
		const { rows } = await client.query(`select * from ${name}`);
		expect(rows).toEqual([]);
	});

	it('cannot insert', async () => {
		const message = await failure(
			drizzle(client).execute(sql`insert into ${sql.identifier(name)} ${newRow(a)}`)
		);
		expect(message).toMatch(rlsDenied);
	});
});

// A row of store A that points to something of store B. The foreign keys include the tenant, so
// this fails for store A, and even for fm_platform, which row-level security does not stop.
const crossStore: [string, string, () => SQL][] = [
	[
		"a cart to another store's account",
		'carts_account_fk',
		() =>
			sql`insert into carts (tenant_id, branch_id, account_id, updated_at) values (${a.tenantId}, ${a.branchId}, ${b.accountId}, now())`
	],
	[
		"a cart to another store's promo code",
		'carts_promo_code_fk',
		() =>
			sql`insert into carts (tenant_id, branch_id, token_hash, promo_code_id, updated_at) values (${a.tenantId}, ${a.branchId}, 'y', ${b.promoCodeId}, now())`
	],
	[
		"an order to another store's branch",
		'orders_branch_fk',
		() =>
			sql`insert into orders (tenant_id, branch_id, number, idempotency_key, link_token_hash, placed_at, name, street, postcode, city, subtotal_ore, discount_ore, delivery_fee_ore, total_ore, vat_lines, locale) values (${a.tenantId}, ${b.branchId}, 'NEW', 'new', 'new', now(), 'N', 'S', '12345', 'C', 1, 0, 0, 1, '[]', 'sv')`
	],
	[
		"an order to another store's account",
		'orders_account_fk',
		() =>
			sql`insert into orders (tenant_id, branch_id, number, idempotency_key, link_token_hash, placed_at, name, street, postcode, city, subtotal_ore, discount_ore, delivery_fee_ore, total_ore, vat_lines, locale, account_id) values (${a.tenantId}, ${a.branchId}, 'NEW', 'new', 'new', now(), 'N', 'S', '12345', 'C', 1, 0, 0, 1, '[]', 'sv', ${b.accountId})`
	],
	[
		"an order paid to another store's account",
		'orders_collected_by_fk',
		() =>
			sql`insert into orders (tenant_id, branch_id, number, idempotency_key, link_token_hash, placed_at, name, street, postcode, city, subtotal_ore, discount_ore, delivery_fee_ore, total_ore, vat_lines, locale, collected_by) values (${a.tenantId}, ${a.branchId}, 'NEW', 'new', 'new', now(), 'N', 'S', '12345', 'C', 1, 0, 0, 1, '[]', 'sv', ${b.accountId})`
	],
	[
		"an order line to another store's order",
		'order_items_order_fk',
		() =>
			sql`insert into order_items (tenant_id, order_id, product_id, name, size_text, unit_price_ore, vat_class, vat_percent, quantity_ordered, quantity) values (${a.tenantId}, ${b.orderId}, ${a.productId}, 'N', '1', 1, 'food', 12, 1, 1)`
	],
	[
		"an order line to another store's product",
		'order_items_product_fk',
		() =>
			sql`insert into order_items (tenant_id, order_id, product_id, name, size_text, unit_price_ore, vat_class, vat_percent, quantity_ordered, quantity) values (${a.tenantId}, ${a.orderId}, ${b.productId}, 'N', '1', 1, 'food', 12, 1, 1)`
	],
	[
		"an event of another store's order",
		'order_events_order_fk',
		() =>
			sql`insert into order_events (tenant_id, order_id, type, created_at) values (${a.tenantId}, ${b.orderId}, 'placed', now())`
	],
	[
		"an event by another store's account",
		'order_events_actor_fk',
		() =>
			sql`insert into order_events (tenant_id, order_id, type, actor_account_id, created_at) values (${a.tenantId}, ${a.orderId}, 'placed', ${b.accountId}, now())`
	],
	[
		"a cart to another store's branch",
		'carts_branch_fk',
		() =>
			sql`insert into carts (tenant_id, branch_id, token_hash, updated_at) values (${a.tenantId}, ${b.branchId}, 'x', now())`
	],
	[
		"a cart line to another store's cart",
		'cart_items_cart_fk',
		() =>
			sql`insert into cart_items (tenant_id, cart_id, product_id, quantity) values (${a.tenantId}, ${b.cartId}, ${a.productId}, 1)`
	],
	[
		"a cart line to another store's product",
		'cart_items_product_fk',
		() =>
			sql`insert into cart_items (tenant_id, cart_id, product_id, quantity) values (${a.tenantId}, ${a.cartId}, ${b.productId}, 1)`
	],
	[
		"an address of another store's account",
		'addresses_account_fk',
		() =>
			sql`insert into addresses (tenant_id, account_id, label, street, postcode, city) values (${a.tenantId}, ${b.accountId}, 'x', 'x', '12345', 'x')`
	],
	[
		"a session to another store's account",
		'sessions_account_fk',
		() =>
			sql`insert into sessions (tenant_id, account_id, token_hash, expires_at) values (${a.tenantId}, ${b.accountId}, 'x', '2100-01-01')`
	],
	[
		"a link to another store's account",
		'account_tokens_account_fk',
		() =>
			sql`insert into account_tokens (tenant_id, account_id, purpose, token_hash, expires_at) values (${a.tenantId}, ${b.accountId}, 'verify_email', 'x', '2100-01-01')`
	],
	[
		"a delivery area to another store's branch",
		'delivery_areas_branch_fk',
		() =>
			sql`insert into delivery_areas (tenant_id, branch_id, postcode_prefix) values (${a.tenantId}, ${b.branchId}, '77')`
	],
	[
		"a product to another store's category",
		'products_category_fk',
		() =>
			sql`insert into products (tenant_id, category_id, slug, name, vat_class) values (${a.tenantId}, ${b.categoryId}, 'x', 'X', 'food')`
	],
	[
		"a price to another store's product",
		'branch_products_product_fk',
		() =>
			sql`insert into branch_products (tenant_id, branch_id, product_id, price_ore) values (${a.tenantId}, ${a.branchId}, ${b.productId}, 1)`
	],
	[
		"a price to another store's branch",
		'branch_products_branch_fk',
		() =>
			sql`insert into branch_products (tenant_id, branch_id, product_id, price_ore) values (${a.tenantId}, ${b.branchId}, ${a.productId}, 1)`
	],
	[
		"a past price to another store's price",
		'price_history_branch_product_fk',
		() =>
			sql`insert into price_history (tenant_id, branch_product_id, price_ore, valid_from) values (${a.tenantId}, ${b.branchProductId}, 1, '2030-01-01')`
	]
];

describe.each(crossStore)('pointing %s', (_name, constraint, query) => {
	it('fails, as store A and as fm_platform', async () => {
		const expected = new RegExp(`violates foreign key constraint "${constraint}"`);
		expect(await failure(withTenant(a.tenantId, (tx) => tx.execute(query())))).toMatch(expected);
		expect(await failure(drizzle(platform).execute(query()))).toMatch(expected);
	});
});

describe.each(['tenants', 'tenant_domains'])('%s, as fm_app', (name) => {
	it('can be read but not changed', async () => {
		const { rows } = await withTenant(a.tenantId, (tx) =>
			tx.execute(sql`select * from ${sql.identifier(name)}`)
		);
		// Not a T table: every store's rows are visible.
		expect(rows.length).toBeGreaterThanOrEqual(2);

		const denied = `permission denied for table ${name}`;
		const table = sql.identifier(name);
		for (const change of [
			sql`update ${table} set id = id`,
			sql`delete from ${table}`,
			sql`insert into ${table} default values`
		]) {
			expect(await failure(withTenant(a.tenantId, (tx) => tx.execute(change)))).toBe(denied);
		}
	});
});

describe('fm_owner', () => {
	let owner: pg.Client;
	beforeAll(async () => {
		owner = await connectOwner();
	});
	afterAll(async () => {
		await owner.end();
	});

	it('sees no store data and cannot insert it, because row-level security is forced', async () => {
		expect((await owner.query('select * from branches')).rows).toEqual([]);
		const message = await failure(
			owner.query("insert into branches (tenant_id, name) values ($1, 'By the owner')", [
				a.tenantId
			])
		);
		expect(message).toMatch(rlsDenied);
	});
});
