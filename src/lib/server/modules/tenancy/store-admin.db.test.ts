// The owner's settings as fm_app (ADM-5): one version, one store at a time, and the name only
// through the function.
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { sql } from 'drizzle-orm';
import sharp from 'sharp';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type pg from 'pg';
import type { TenantTx } from '#lib/server/db/tenant.ts';
import { createWithTenant, type WithTenant } from '#lib/server/db/tenant.ts';
import { createLocalStorage } from '#lib/server/storage/local.ts';
import { deleteUnusedPictures } from '#lib/server/storage/clean-up.ts';
import { saveFavicon } from '#lib/server/storage/pictures.ts';
import { appPool, platformPool } from '../../../../../tests/db/connections.ts';
import { addStore, type TestStore } from '../../../../../tests/db/stores.ts';
import { nextOrderNumber } from './order-number.ts';
import {
	brandSettings,
	deliverySettings,
	saveBrand,
	saveDelivery,
	saveStoreDetails,
	storeDetails,
	usedBrandKeys
} from './store-admin.ts';

const owner = { role: 'owner' } as const;
let platform: pg.Pool;
let app: pg.Pool;
let withTenant: WithTenant;
let a: TestStore;
let b: TestStore;
let folder: string;

beforeAll(async () => {
	platform = platformPool();
	app = appPool(3);
	withTenant = createWithTenant(app);
	[a, b] = [await addStore(platform, 'a'), await addStore(platform, 'b')];
	folder = await mkdtemp(join(tmpdir(), 'settings-'));
});
afterAll(async () => {
	await app.end();
	await platform.end();
	await rm(folder, { recursive: true, force: true });
});

const brand = (version: number, name: string) =>
	withTenant(a.tenantId, (tx) =>
		saveBrand(tx, owner, {
			version,
			values: { name, tagline: 'Fresh', brandColor: '#123456', accentColor: '' },
			logo: undefined,
			favicon: undefined
		})
	);
const versionOf = () =>
	withTenant(a.tenantId, async (tx) => (await brandSettings(tx, owner)).version);
const nameOf = async (store: TestStore) =>
	(
		await platform.query<{ name: string }>('select name from tenants where id = $1', [
			store.tenantId
		])
	).rows[0].name;

describe('the brand', () => {
	it('is saved once, and a form that is behind overwrites nothing', async () => {
		const other = await nameOf(b);
		const version = await versionOf();
		expect(await brand(version, 'New name')).toEqual({ status: 'done' });
		expect(await brand(version, 'New name')).toEqual({ status: 'done' });
		expect(await brand(version, 'Another')).toEqual({ status: 'changed' });
		expect(await nameOf(a)).toBe('New name');
		expect(await nameOf(b)).toBe(other);
		expect(await versionOf()).toBe(version + 1);
	});

	it('gives fm_app no other way to the tenants table', async () => {
		for (const statement of [
			`update tenants set name = 'x'`,
			`update tenants set status = 'suspended'`,
			`update tenants set slug = 'x'`
		])
			await expect(
				withTenant(a.tenantId, (tx) => tx.execute(sql.raw(statement)))
			).rejects.toMatchObject({ cause: { code: '42501' } });
	});

	it('makes a square favicon, which the nightly job keeps while it is used', async () => {
		const storage = createLocalStorage(folder);
		const wide = await sharp({
			create: { width: 200, height: 50, channels: 3, background: '#ff0000' }
		})
			.png()
			.toBuffer();
		const made = await saveFavicon(storage, a.tenantId, 'form', wide);
		if ('problem' in made) throw new Error(made.problem);
		for (const size of [32, 180, 192]) {
			const file = await storage.read(`${made.key}-${size}.png`);
			expect(await sharp(file!).metadata()).toMatchObject({ width: size, height: size });
		}
		expect(await saveFavicon(storage, a.tenantId, 'form', Buffer.from('<svg/>'))).toEqual({
			problem: 'picture-type'
		});
		await withTenant(a.tenantId, async (tx) =>
			saveBrand(tx, owner, {
				...(await brandSettings(tx, owner)),
				logo: undefined,
				favicon: { key: made.key }
			})
		);
		const later = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);
		await deleteUnusedPictures(
			storage,
			a.tenantId,
			() => withTenant(a.tenantId, async (tx) => new Set(await usedBrandKeys(tx))),
			later
		);
		expect(await storage.list(a.tenantId)).toHaveLength(3);
	});
});

describe('delivery and the store', () => {
	const delivery = async (postcodes: string, confirmed = false) =>
		withTenant(a.tenantId, async (tx) =>
			saveDelivery(tx, owner, {
				version: (await deliverySettings(tx, owner)).version,
				values: { fee: '39', freeFrom: '', deliveryText: '', postcodes },
				confirmed
			})
		);

	it('replaces the postcodes of this store only, and asks before there are none', async () => {
		expect(await delivery('111\n22222')).toEqual({ status: 'done' });
		expect(await delivery('1\n111')).toMatchObject({ status: 'invalid', faulty: ['1'] });
		expect(await delivery('')).toEqual({ status: 'confirm' });
		expect(
			await withTenant(a.tenantId, async (tx) => (await deliverySettings(tx, owner)).values)
		).toMatchObject({ fee: '39,00', postcodes: '111\n22222' });
		expect(await delivery('', true)).toEqual({ status: 'done' });
		expect(
			await withTenant(
				b.tenantId,
				async (tx) => (await deliverySettings(tx, owner)).values.postcodes
			)
		).toBe('123');
	});

	it('gives orders around a new prefix different numbers', async () => {
		const first = await withTenant(a.tenantId, nextOrderNumber);
		await withTenant(a.tenantId, async (tx) => {
			const { version, values } = await storeDetails(tx, owner);
			await saveStoreDetails(tx, owner, { version, values: { ...values, orderPrefix: 'NY' } });
		});
		const second = await withTenant(a.tenantId, nextOrderNumber);
		expect(second).toMatch(/^NY/);
		expect(Number(second.slice(2))).toBe(Number(first.replace(/^[A-Z]+/, '')) + 1);
	});
});

describe('who may', () => {
	it('lets only an owner read or change the settings', async () => {
		for (const role of ['staff', 'customer'] as const) {
			const actor = { role };
			const steps: ((tx: TenantTx) => Promise<unknown>)[] = [
				(tx) => brandSettings(tx, actor),
				(tx) => deliverySettings(tx, actor),
				(tx) => storeDetails(tx, actor),
				(tx) =>
					saveBrand(tx, actor, {
						version: 1,
						values: { name: 'N', tagline: '', brandColor: '', accentColor: '' },
						logo: undefined,
						favicon: undefined
					}),
				(tx) =>
					saveDelivery(tx, actor, {
						version: 1,
						values: { fee: '0', freeFrom: '', deliveryText: '', postcodes: '' },
						confirmed: true
					}),
				async (tx) => {
					const { values } = await storeDetails(tx, owner);
					return saveStoreDetails(tx, actor, { version: 1, values });
				}
			];
			for (const step of steps)
				await expect(withTenant(a.tenantId, step)).rejects.toThrow('Only an owner');
		}
	});
});
