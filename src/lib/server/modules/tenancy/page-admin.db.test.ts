// The store's pages as fm_app (ADM-7): nothing overwritten, the store's language instead of a
// missing one, and each store its own.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type pg from 'pg';
import { maxPageLength } from '#lib/domain/content-pages.ts';
import { createWithTenant, type WithTenant } from '#lib/server/db/tenant.ts';
import { appPool, platformPool } from '../../../../../tests/db/connections.ts';
import { addStore, type TestStore } from '../../../../../tests/db/stores.ts';
import { pageOverview, pageText, removePage, savePage } from './page-admin.ts';

const owner = { role: 'owner' } as const;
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
});
afterAll(async () => {
	await app.end();
	await platform.end();
});

const read = (store: TestStore, locale: 'sv' | 'en' = 'sv') =>
	withTenant(store.tenantId, (tx) => pageText(tx, 'returns', locale));
const save = (body: string, hash: string, locale: 'sv' | 'en' = 'sv') =>
	withTenant(a.tenantId, (tx) => savePage(tx, owner, { slug: 'returns', locale, hash }, body));
const stateOf = async (slug: string) =>
	(await withTenant(a.tenantId, pageOverview)).pages
		.find((page) => page.slug === slug)!
		.locales.map((each) => each.state);

describe("a store's page", () => {
	it('is saved once, and a text that is behind overwrites nothing', async () => {
		const opened = (await read(a)).hash;
		expect(await save('First', opened)).toEqual({ status: 'done' });
		expect(await save('First', opened)).toEqual({ status: 'done' });
		expect(await save('Second', opened)).toEqual({ status: 'changed' });
		expect((await read(a)).body).toBe('First');
		expect((await read(b)).body).toBe('');
		expect(await stateOf('returns')).toEqual(['written', 'fallback']);
	});

	it('takes 50,000 characters and no more, and needs some text', async () => {
		const { hash } = await read(a, 'en');
		expect(await save('  \n ', hash, 'en')).toEqual({ status: 'empty' });
		expect(await save('å'.repeat(maxPageLength + 1), hash, 'en')).toEqual({ status: 'too-long' });
		expect(await save('😀'.repeat(maxPageLength), hash, 'en')).toEqual({ status: 'done' });
	});

	it('is removed only as it was seen, and only in its own store', async () => {
		const { hash } = await read(a);
		const target = { slug: 'returns', locale: 'sv', hash } as const;
		expect(await withTenant(b.tenantId, (tx) => removePage(tx, owner, target))).toEqual({
			status: 'done'
		});
		expect((await read(a)).body).toBe('First');
		await save('Newer', hash);
		expect(await withTenant(a.tenantId, (tx) => removePage(tx, owner, target))).toEqual({
			status: 'changed'
		});
		const newest = (await read(a)).hash;
		await withTenant(a.tenantId, (tx) => removePage(tx, owner, { ...target, hash: newest }));
		expect(await stateOf('returns')).toEqual(['missing', 'written']);
	});
});

describe('who may', () => {
	it('lets only an owner save and remove', async () => {
		const target = { slug: 'terms', locale: 'sv', hash: '' } as const;
		for (const role of ['staff', 'customer'] as const) {
			const actor = { role };
			await expect(
				withTenant(a.tenantId, (tx) => savePage(tx, actor, target, 'Text'))
			).rejects.toThrow('Only an owner');
			await expect(withTenant(a.tenantId, (tx) => removePage(tx, actor, target))).rejects.toThrow(
				'Only an owner'
			);
		}
	});
});

describe('the contact page without a text', () => {
	it('shows the contact details, and is missing without them', async () => {
		const set = (email: string | null) =>
			platform.query('update tenant_settings set contact_email = $2 where tenant_id = $1', [
				a.tenantId,
				email
			]);
		await platform.query(
			`update tenant_settings set contact_phone = null, contact_address = null where tenant_id = $1`,
			[a.tenantId]
		);
		await set(null);
		expect(await stateOf('contact')).toEqual(['missing', 'missing']);
		await set('hello@shop.example');
		expect(await stateOf('contact')).toEqual(['details', 'details']);
	});
});

describe('a draft with a part to fill in', () => {
	it('is not saved, and nothing of it is public', async () => {
		const { hash } = await read(b);
		const send = (body: string) =>
			withTenant(b.tenantId, (tx) =>
				savePage(tx, owner, { slug: 'returns', locale: 'sv', hash }, body)
			);
		expect(await send('Send it to [[return address]].')).toEqual({ status: 'marks' });
		expect((await read(b)).body).toBe('');
		expect(await send('Send it to [the shop](https://shop.example).')).toEqual({ status: 'done' });
	});
});
