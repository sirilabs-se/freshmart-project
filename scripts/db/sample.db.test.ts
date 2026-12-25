// npm run db:sample: two sample stores, safe to run again, and other stores left alone.
import { spawnSync } from 'node:child_process';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { sql } from 'drizzle-orm';
import type pg from 'pg';
import { createWithTenant } from '#lib/server/db/tenant.ts';
import { appPool, platformPool } from '../../tests/db/connections.ts';
import { testEnv } from '../../tests/db/env.ts';
import { weeklyDeals } from '#lib/server/modules/catalogue/index.ts';
import { addStore, type TestStore } from '../../tests/db/stores.ts';
import { addSampleStores } from './sample.ts';
import { sampleCatalogues } from './sample-data/catalogue.ts';
import { connectAdmin } from './setup.ts';
import { sampleStores } from './sample-data/stores.ts';

const platformUrl = testEnv.DATABASE_PLATFORM_URL!;
const slugs = sampleStores.map((s) => s.slug);

let platform: pg.Pool;
let app: pg.Pool;
let other: TestStore;

beforeAll(async () => {
	platform = platformPool();
	app = appPool();
	other = await addStore(platform, 'other');
});
afterAll(async () => {
	await Promise.all([platform.end(), app.end()]);
});

type Row = Record<string, string | number | boolean | null>;

/** Everything the command writes for the sample stores, read as fm_platform. */
async function sampleRows() {
	const q = async (text: string) => (await platform.query<Row>(text, [slugs])).rows;
	return {
		tenants: await q('select * from tenants where slug = any($1) order by slug'),
		settings: await q(
			'select s.* from tenant_settings s join tenants t on t.id = s.tenant_id where t.slug = any($1) order by t.slug'
		),
		branches: await q(
			'select b.* from branches b join tenants t on t.id = b.tenant_id where t.slug = any($1) order by t.slug'
		),
		areas: await q(
			`select t.slug, a.id, a.branch_id, a.postcode_prefix from delivery_areas a
			join tenants t on t.id = a.tenant_id where t.slug = any($1) order by t.slug, a.postcode_prefix`
		)
	};
}

/** Every row of one store, in every table, read as fm_platform. */
async function rowsOfStore(tenantId: string) {
	const rows: Record<string, Row[]> = {};
	for (const table of [
		'tenants',
		'tenant_domains',
		'tenant_settings',
		'branches',
		'delivery_areas',
		'categories',
		'products',
		'branch_products',
		'price_history'
	]) {
		const column = table === 'tenants' ? 'id' : 'tenant_id';
		rows[table] = (
			await platform.query<Row>(`select * from ${table} where ${column} = $1 order by 1`, [
				tenantId
			])
		).rows;
	}
	return rows;
}

describe('db:sample', () => {
	it('run twice, still gives two stores with one branch each, the same ids and no double areas', async () => {
		await addSampleStores(platformUrl);
		const first = await sampleRows();
		await addSampleStores(platformUrl);
		const second = await sampleRows();

		expect(second).toEqual(first);
		expect(second.tenants.map((t) => t.slug)).toEqual(['akes-livs', 'freshmart']);
		expect(second.branches.map((b) => b.is_default)).toEqual([true, true]);
		expect(second.areas.map((a) => `${a.slug} ${a.postcode_prefix}`)).toEqual([
			'akes-livs 753',
			'akes-livs 754',
			'akes-livs 75591',
			'freshmart 11',
			'freshmart 12'
		]);
	});

	it('run twice, gives each sample store one owner and one staff member', async () => {
		await addSampleStores(platformUrl);
		await addSampleStores(platformUrl);
		const { rows } = await platform.query<Row>(
			`select t.slug, a.role, a.email, a.email_verified_at is not null as confirmed,
				count(*) over (partition by a.password_hash)::int as same_password
			from accounts a join tenants t on t.id = a.tenant_id
			where t.slug = any($1) and a.role <> 'customer' order by t.slug, a.role`,
			[slugs]
		);
		expect(rows).toEqual(
			['akes-livs', 'freshmart'].flatMap((slug) =>
				['owner', 'staff'].map((role) => ({
					slug,
					role,
					email: `${role}@example.com`,
					confirmed: true,
					same_password: 1
				}))
			)
		);
	});

	it('run again later, gives the same products and ids, and offers that run on that date', async () => {
		const withTenant = createWithTenant(app);
		/** The ids of the sample categories, products and prices, and what runs on a date. */
		const catalogueOn = async (date: string) => {
			const now = Temporal.Instant.from(`${date}T10:00:00Z`);
			const stores = await addSampleStores(platformUrl, now);
			const ids = await platform.query<Row>(
				`select t.slug as store, c.id as category, p.id as product, p.slug, b.id as price
				from tenants t
					join products p on p.tenant_id = t.id
					join categories c on c.id = p.category_id
					join branch_products b on b.product_id = p.id
				where t.slug = any($1) order by t.slug, p.slug`,
				[slugs]
			);
			const seen: Record<string, { deals: string[]; products: number; periods: number }> = {};
			for (const store of stores) {
				seen[store.slug] = await withTenant(store.tenantId, async (tx) => {
					const branch = await tx.execute<{ id: string }>(
						sql`select id from branches where is_default`
					);
					const branchId = branch.rows[0].id;
					const count = async (table: string) =>
						Number(
							(
								await tx.execute<{ n: string }>(
									sql`select count(*) as n from ${sql.identifier(table)}`
								)
							).rows[0].n
						);
					return {
						deals: (await weeklyDeals(tx, { branchId, now })).map((p) => p.slug).sort(),
						products: await count('products'),
						periods: await count('price_history')
					};
				});
			}
			return { ids: ids.rows, seen };
		};

		const first = await catalogueOn('2026-06-01');
		// Long after the first offers ended.
		const second = await catalogueOn('2027-03-15');

		expect(second.ids).toEqual(first.ids);
		expect(second.seen).toEqual(first.seen);
		expect(second.seen.freshmart.deals).toEqual([
			'apples',
			'coffee',
			'juice',
			'peppers',
			'strawberries'
		]);
		expect(second.seen['akes-livs'].deals).toEqual(['applen']);
		for (const slug of slugs) {
			const catalogue = sampleCatalogues[slug];
			const offers = catalogue.products.filter((p) => p.wasOre).length;
			// No duplicates: one period for each price, and two more for each offer.
			expect(second.seen[slug].products).toBe(catalogue.products.length);
			expect(second.seen[slug].periods).toBe(catalogue.products.length + 2 * offers);
		}
	});

	it('puts the sample values back and opens the store, but keeps next_order_number', async () => {
		await addSampleStores(platformUrl);
		const before = await sampleRows();
		const id = String(before.tenants.find((t) => t.slug === 'freshmart')?.id);

		await platform.query(
			"update tenants set name = 'Changed', status = 'suspended' where id = $1",
			[id]
		);
		await platform.query(
			`update tenant_settings set tagline = 'Changed', brand_color = '#000000', default_locale = 'sv',
				org_number = null, next_order_number = 1237 where tenant_id = $1`,
			[id]
		);
		await platform.query(
			"update branches set delivery_fee_ore = 1, delivery_text = 'Changed' where tenant_id = $1",
			[id]
		);
		await platform.query(
			"delete from delivery_areas where tenant_id = $1 and postcode_prefix = '12'",
			[id]
		);

		await addSampleStores(platformUrl);
		const after = await sampleRows();
		const settings = (rows: typeof after) => rows.settings.find((s) => s.tenant_id === id)!;

		expect(after.tenants).toEqual(before.tenants);
		expect(after.tenants.find((t) => t.id === id)?.status).toBe('active');
		expect(after.branches).toEqual(before.branches);
		expect(after.areas.filter((a) => a.slug === 'freshmart').map((a) => a.postcode_prefix)).toEqual(
			['11', '12']
		);
		expect({ ...settings(after), next_order_number: 0 }).toEqual({
			...settings(before),
			next_order_number: 0
		});
		expect(settings(after).next_order_number).toBe(1237);
	});

	it('gives each sample customer one order in each status, once', async () => {
		await addSampleStores(platformUrl);
		const stores = await addSampleStores(platformUrl);
		for (const store of stores) {
			const { rows } = await platform.query<Row>(
				`select o.status, o.number, o.total_ore from orders o join accounts a on a.id = o.account_id
				where o.tenant_id = $1 and a.email = 'customer@example.com' order by o.placed_at`,
				[store.tenantId]
			);
			expect(rows.map((row) => row.status)).toEqual([
				'cancelled',
				'delivered',
				'out_for_delivery',
				'packed',
				'placed'
			]);
			const numbers = rows.map((row) => String(row.number));
			expect(numbers).toEqual([...numbers].sort());
			expect(rows.every((row) => Number(row.total_ore) > 0)).toBe(true);
		}
	});

	it('says in each sample history that the sample staff acted, also on older sample orders', async () => {
		const stores = await addSampleStores(platformUrl);
		const ids = stores.map((store) => store.tenantId);
		const events = async () =>
			(
				await platform.query<Row>(
					`select e.type, e.actor_name, count(*)::int as events from order_events e
					join orders o on o.id = e.order_id join accounts a on a.id = o.account_id
					where o.tenant_id = any($1) and a.email = 'customer@example.com'
					group by 1, 2 order by 1, 2`,
					[ids]
				)
			).rows;
		const first = await events();
		expect(first.filter((row) => row.type !== 'placed').map((row) => row.actor_name)).toEqual(
			Array(4).fill('Johan Ek')
		);
		await platform.query(
			`update order_events set actor_name = null, actor_account_id = null
			where tenant_id = any($1) and type = 'packed'`,
			[ids]
		);
		await addSampleStores(platformUrl);
		expect(await events()).toEqual(first);
	});

	it.each([
		['2026-06-01', 6],
		['2028-03-01', 12]
	])('gives a sample order placed on %s the VAT of that day', async (date, food) => {
		await platform.query(
			'delete from orders where tenant_id in (select id from tenants where slug = any($1))',
			[slugs]
		);
		await addSampleStores(platformUrl, Temporal.Instant.from(`${date}T10:00:00Z`));
		const { rows } = await platform.query<Row>(
			`select distinct i.vat_class, i.vat_percent from order_items i
			join orders o on o.id = i.order_id join tenants t on t.id = o.tenant_id
			where t.slug = any($1) and i.vat_class = 'food'`,
			[slugs]
		);
		expect(rows).toEqual([{ vat_class: 'food', vat_percent: food }]);
		const lines = await platform.query<{ vat_lines: { percent: number }[] }>(
			`select o.vat_lines from orders o join tenants t on t.id = o.tenant_id
			where t.slug = any($1)`,
			[slugs]
		);
		expect(lines.rows.flatMap((row) => row.vat_lines.map((line) => line.percent))).toContain(food);
	});

	it('leaves another store alone', async () => {
		const before = await rowsOfStore(other.tenantId);
		await addSampleStores(platformUrl);
		expect(await rowsOfStore(other.tenantId)).toEqual(before);
	});

	it('gives each sample store, as fm_app, only its own settings, branch and delivery areas', async () => {
		const stores = await addSampleStores(platformUrl);
		const withTenant = createWithTenant(app);
		for (const store of stores) {
			const sample = sampleStores.find((s) => s.slug === store.slug)!;
			const seen = await withTenant(store.tenantId, async (tx) => {
				const rows = async (table: string) =>
					(await tx.execute<{ tenant_id: string }>(sql`select * from ${sql.identifier(table)}`))
						.rows;
				return {
					settings: await rows('tenant_settings'),
					branches: await rows('branches'),
					areas: await rows('delivery_areas')
				};
			});
			expect(seen.settings, store.slug).toHaveLength(1);
			expect(seen.branches, store.slug).toHaveLength(1);
			expect(seen.areas, store.slug).toHaveLength(sample.postcodePrefixes.length);
			for (const row of [...seen.settings, ...seen.branches, ...seen.areas])
				expect(row.tenant_id, store.slug).toBe(store.tenantId);
		}
	});

	it("shows the database's own reason when a query fails", async () => {
		// A database without migrations, so the table is missing.
		const empty = 'freshmart_sample_empty';
		const admin = await connectAdmin(testEnv, 2);
		const toEmpty = (url: string | undefined) => {
			const address = new URL(url!);
			address.pathname = `/${empty}`;
			return address.href;
		};
		try {
			await admin.query(`drop database if exists ${empty} with (force)`);
			await admin.query(`create database ${empty}`);
			const result = spawnSync(process.execPath, ['scripts/db/sample.ts'], {
				env: {
					PATH: process.env.PATH,
					DATABASE_ADMIN_URL: testEnv.DATABASE_ADMIN_URL,
					DATABASE_OWNER_URL: toEmpty(testEnv.DATABASE_OWNER_URL),
					DATABASE_APP_URL: toEmpty(testEnv.DATABASE_APP_URL),
					DATABASE_PLATFORM_URL: toEmpty(testEnv.DATABASE_PLATFORM_URL)
				},
				encoding: 'utf8'
			});
			expect(result.status).toBe(1);
			expect(result.stderr.trim()).toBe(
				'Adding the sample stores failed: relation "tenants" does not exist'
			);
		} finally {
			await admin.query(`drop database if exists ${empty} with (force)`);
			await admin.end();
		}
	});
});
