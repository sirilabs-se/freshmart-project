// CSV import as fm_app (ADM-4): the preview saves nothing, the form's rules, price history and
// each store its own.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type pg from 'pg';
import { createWithTenant, type WithTenant } from '#lib/server/db/tenant.ts';
import { addCategory } from '../../../../../tests/db/catalogue-data.ts';
import { appPool, platformPool } from '../../../../../tests/db/connections.ts';
import { addStore, type TestStore } from '../../../../../tests/db/stores.ts';
import { cleanUp, previewImport, readImport, runImport } from './product-import.ts';

let platform: pg.Pool;
let app: pg.Pool;
let withTenant: WithTenant;
let a: TestStore;
let b: TestStore;

beforeAll(async () => {
	platform = platformPool();
	app = appPool(3);
	withTenant = createWithTenant(app);
	[a, b] = [await addStore(platform, 'a'), await addStore(platform, 'b')];
	await addCategory(platform, a, { slug: 'pantry', name: 'Pantry' });
});
afterAll(async () => {
	await app.end();
	await platform.end();
});

const clock = () => new Date('2026-05-01T10:00:00Z');
const bytes = (text: string) => new TextEncoder().encode(text);
const preview = (file: Uint8Array, store = a) =>
	withTenant(store.tenantId, (tx) => previewImport(tx, store.branchId, file, clock));
const read = (id: string, store = a) => withTenant(store.tenantId, (tx) => readImport(tx, id));
const run = (id: string, store = a) =>
	withTenant(store.tenantId, (tx) => runImport(tx, store.branchId, id, clock));

async function imported(text: string) {
	const outcome = await preview(bytes(text));
	if (outcome.status !== 'ok') throw new Error(outcome.problem);
	return { id: outcome.id, result: await run(outcome.id) };
}

const product = async (slug: string) =>
	(
		await platform.query<Record<string, unknown>>(
			`select p.name, p.status, p.version, p.description, b.price_ore, b.offer_price_ore,
			(select count(*)::int from price_history h where h.branch_product_id = b.id) as history
			from products p left join branch_products b on b.product_id = p.id
			where p.tenant_id = $1 and p.slug = $2`,
			[a.tenantId, slug]
		)
	).rows[0];

const header = 'slug;name;category;quantity;unit;price;offer_price;offer_from;offer_to;description';

describe('a file', () => {
	it('is previewed without saving, and imported once, as drafts', async () => {
		const file = `\uFEFF${header}\r\nrag;Rågmjöl ÅÄÖ;pantry;1000;g;39,90;;;;=1+1\r\n`;
		const outcome = await preview(bytes(file));
		if (outcome.status !== 'ok') throw new Error(outcome.problem);
		expect(await product('rag')).toBeUndefined();

		const results = await Promise.all([run(outcome.id), run(outcome.id)]);
		expect(results[0]).toMatchObject({ created: 1, skipped: [] });
		expect(results[1]).toEqual(results[0]);
		expect(await product('rag')).toMatchObject({
			name: 'Rågmjöl ÅÄÖ',
			status: 'draft',
			version: 1,
			price_ore: 3990,
			description: '=1+1',
			history: 0
		});

		// The same file again changes nothing.
		expect((await imported(file)).result).toMatchObject({ created: 0, updated: 0, unchanged: 1 });
		expect((await product('rag')).version).toBe(1);
	});

	it('keeps what an empty cell names and empties what has -', async () => {
		await imported('slug,name,category,price,description\nsalt,Salt,pantry,10,Fine\n');
		await imported('slug,name,description\nsalt,,-\n');
		expect(await product('salt')).toMatchObject({ name: 'Salt', description: null, version: 2 });
	});

	it('writes price history for a published product as the form does', async () => {
		await imported(`${header}\noil;Oil;pantry;1;piece;20;;;;\n`);
		await platform.query(
			`update products set status = 'active', allergens = '{}', is_single_ingredient = true
			where tenant_id = $1 and slug = 'oil'`,
			[a.tenantId]
		);
		const offered = `${header}\noil;;;;;22;15;2026-05-10;2026-05-16;\n`;
		const outcome = await preview(bytes(offered));
		if (outcome.status !== 'ok') throw new Error(outcome.problem);
		expect((await read(outcome.id))!.preview.changed[0].price).toEqual({
			before: '20,00',
			after: '22,00'
		});
		await run(outcome.id);
		expect(await product('oil')).toMatchObject({ offer_price_ore: 1500, history: 3 });
		await imported(offered);
		expect(await product('oil')).toMatchObject({ version: 2, history: 3 });
	});

	it('names and skips faulty rows, and a product changed after the preview', async () => {
		await imported(`${header}\ntea;Tea;pantry;;;30;;;;\n`);
		const outcome = await preview(
			bytes(
				'slug;name;category;price;organic\n' +
					'tea;Green tea;;;\n' +
					'twice;A;pantry;1;\ntwice;B;pantry;1;\n' +
					'bad;;nowhere;x;maybe\n' +
					'good;Good;pantry;1;ja\n'
			)
		);
		if (outcome.status !== 'ok') throw new Error(outcome.problem);
		const found = (await read(outcome.id))!.preview;
		expect(found.faulty).toBe(3);
		expect(found.faults.map((fault) => [fault.line, fault.column, fault.reason])).toEqual(
			expect.arrayContaining([
				[3, 'slug', 'duplicate'],
				[4, 'slug', 'duplicate'],
				[5, 'name', 'required'],
				[5, 'category', 'category'],
				[5, 'price', 'amount'],
				[5, 'organic', 'boolean']
			])
		);
		await platform.query(
			`update products set version = version + 1 where tenant_id = $1 and slug = 'tea'`,
			[a.tenantId]
		);
		expect(await run(outcome.id)).toMatchObject({ created: 1, faulty: 3, skipped: ['tea'] });
		expect((await product('tea')).name).toBe('Tea');
	});

	it('that cannot be read says why', async () => {
		const cases: [Uint8Array, string][] = [
			[bytes(''), 'empty'],
			[bytes('slug;name\n'), 'empty'],
			[bytes('name\nA\n'), 'no-slug'],
			[bytes('slug;prise\na;1\n'), 'columns'],
			[bytes('slug;name\na;"open\n'), 'malformed'],
			[Uint8Array.of(0x73, 0x6c, 0x75, 0x67, 0x0a, 0xe5), 'not-utf8'],
			[Uint8Array.of(1, 0, 0, 2), 'binary'],
			[new Uint8Array(5 * 1024 * 1024 + 1), 'too-big'],
			[bytes(`slug\n${'a\n'.repeat(5001)}`), 'too-many-rows']
		];
		for (const [file, problem] of cases)
			expect(await preview(file), problem).toMatchObject({ status: 'refused', problem });
	});

	it('of one store is not read or imported by another, and is deleted after a day', async () => {
		const outcome = await preview(bytes('slug;name;category\nx;X;pantry\n'));
		if (outcome.status !== 'ok') throw new Error(outcome.problem);
		expect(await read(outcome.id, b)).toBeNull();
		expect(await run(outcome.id, b)).toBeNull();
		await withTenant(a.tenantId, (tx) => cleanUp(tx, new Date('2026-05-02T10:00:01Z')));
		expect(await read(outcome.id)).toBeNull();
	});

	it('of 5,000 rows is previewed and imported in time', { timeout: 200_000 }, async () => {
		const rows = Array.from(
			{ length: 5000 },
			(_, i) => `bulk-${i};Bulk ${i};pantry;500;g;12,50;;;;`
		);
		// The limit is for a developer's machine; CI shares a slower one with the other tests.
		const limit = process.env.CI ? 90_000 : 30_000;
		const started = Date.now();
		const outcome = await preview(bytes(`${header}\n${rows.join('\n')}\n`));
		if (outcome.status !== 'ok') throw new Error(outcome.problem);
		const previewed = Date.now();
		expect(await run(outcome.id)).toMatchObject({ created: 5000 });
		const done = Date.now();
		expect(previewed - started).toBeLessThan(limit);
		expect(done - previewed).toBeLessThan(limit);
	});
});
