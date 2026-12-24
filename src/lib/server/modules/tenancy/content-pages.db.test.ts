import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type pg from 'pg';
import { createWithTenant } from '#lib/server/db/tenant.ts';
import { appPool, platformPool } from '../../../../../tests/db/connections.ts';
import { addStore, type TestStore } from '../../../../../tests/db/stores.ts';
import { contentPage, contentPageList } from './content-pages.ts';

let platform: pg.Pool;
let app: pg.Pool;
let a: TestStore;
let b: TestStore;

const add = (store: TestStore, slug: string, locale: string, body: string) =>
	platform.query(
		'insert into content_pages (tenant_id, slug, locale, body) values ($1, $2, $3, $4)',
		[store.tenantId, slug, locale, body]
	);

beforeAll(async () => {
	platform = platformPool();
	app = appPool();
	// Each new store has `terms` in Swedish, its default language.
	a = await addStore(platform, 'pages-a');
	b = await addStore(platform, 'pages-b');
	await add(a, 'terms', 'en', 'English terms');
	await add(a, 'delivery', 'sv', 'Leverans');
	await add(a, 'privacy', 'en', 'Only English');
	await add(b, 'returns', 'sv', 'Retur B');
});
afterAll(async () => {
	await app.end();
	await platform.end();
});

describe('contentPage', () => {
	const read = (store: TestStore, ...args: [Parameters<typeof contentPage>[1], 'sv' | 'en']) =>
		createWithTenant(app)(store.tenantId, (tx) => contentPage(tx, ...args));

	it("uses the page's language, otherwise the store's", async () => {
		expect(await read(a, 'terms', 'en')).toEqual({ body: 'English terms', locale: 'en' });
		expect(await read(a, 'delivery', 'en')).toEqual({ body: 'Leverans', locale: 'sv' });
		expect(await read(a, 'privacy', 'sv')).toBeNull();
		expect(await read(a, 'contact', 'sv')).toBeNull();
	});

	it("never gives another store's text", async () => {
		expect(await read(a, 'returns', 'sv')).toBeNull();
		expect((await read(b, 'terms', 'sv'))?.body).toBe(`Terms of ${b.slug}`);
	});
});

describe('contentPageList', () => {
	it('lists the pages with the language each would be shown in', async () => {
		const list = await createWithTenant(app)(a.tenantId, (tx) => contentPageList(tx, 'en'));
		expect(list.sort((x, y) => x.slug.localeCompare(y.slug))).toEqual([
			{ slug: 'delivery', locale: 'sv' },
			{ slug: 'privacy', locale: 'en' },
			{ slug: 'terms', locale: 'en' }
		]);
	});
});
