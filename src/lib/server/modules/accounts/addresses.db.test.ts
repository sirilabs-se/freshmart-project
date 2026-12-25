// The addresses of an account, as fm_app (ACC-4, TEN-4, TEN-5).
import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type pg from 'pg';
import { appPool, platformPool } from '../../../../../tests/db/connections.ts';
import { addStore, type TestStore } from '../../../../../tests/db/stores.ts';
import { createWithTenant, type TenantTx, type WithTenant } from '#lib/server/db/tenant.ts';
import {
	addAddress,
	addDefaultAddress,
	changeAddress,
	deleteAddress,
	findAddress,
	listAddresses,
	makeDefault
} from './addresses.ts';
import { headerAccount, profileOf, saveDetails } from './profile.ts';

let platform: pg.Pool;
let app: pg.Pool;
let withTenant: WithTenant;
let a: TestStore;
let b: TestStore;

beforeAll(async () => {
	platform = platformPool();
	app = appPool();
	withTenant = createWithTenant(app);
	a = await addStore(platform, 'addresses-a');
	b = await addStore(platform, 'addresses-b');
});
afterAll(async () => {
	await Promise.all([platform.end(), app.end()]);
});

const input = (label: string) => ({
	label: ` ${label} `,
	street: 'Street 1',
	details: ' ',
	postcode: '123 45',
	city: 'Town'
});

/** A new account without addresses. */
async function newAccount(store = a) {
	const { rows } = await platform.query<{ id: string }>(
		'insert into accounts (tenant_id, email) values ($1, $2) returning id',
		[store.tenantId, `${randomUUID()}@example.com`]
	);
	return rows[0].id;
}

const inA = <T>(work: (tx: TenantTx) => Promise<T>) => withTenant(a.tenantId, work);
const add = (accountId: string, label: string) =>
	inA((tx) => addAddress(tx, accountId, input(label)));
const list = (accountId: string) => inA((tx) => listAddresses(tx, accountId));
const defaults = async (accountId: string) =>
	(await list(accountId)).filter((address) => address.isDefault).map((address) => address.label);
const idOf = async (accountId: string, label: string) =>
	(await list(accountId)).find((address) => address.label === label)!.id;

describe('addresses', () => {
	it('are stored tidied, and the first one is the default', async () => {
		const account = await newAccount();
		expect(await add(account, 'Home')).toBe('ok');
		await add(account, 'Work');
		const [home, work] = await list(account);
		expect(home).toMatchObject({
			label: 'Home',
			details: null,
			postcode: '12345',
			isDefault: true
		});
		expect(work.isDefault).toBe(false);
	});

	it('move the default, and the oldest takes over when it is deleted', async () => {
		const account = await newAccount();
		for (const label of ['One', 'Two', 'Three']) await add(account, label);
		const three = await idOf(account, 'Three');
		expect(await inA((tx) => makeDefault(tx, account, three))).toBe(true);
		expect(await defaults(account)).toEqual(['Three']);
		// Choosing it again changes nothing.
		await inA((tx) => makeDefault(tx, account, three));
		expect(await defaults(account)).toEqual(['Three']);

		await inA((tx) => deleteAddress(tx, account, three));
		expect(await defaults(account)).toEqual(['One']);
		const two = await idOf(account, 'Two');
		await inA((tx) => deleteAddress(tx, account, two));
		expect(await defaults(account)).toEqual(['One']);
		const one = await idOf(account, 'One');
		await inA((tx) => deleteAddress(tx, account, one));
		expect(await list(account)).toEqual([]);
		await add(account, 'New');
		expect(await defaults(account)).toEqual(['New']);
	});

	it('have one default after many changes at the same moment', async () => {
		const account = await newAccount();
		await Promise.all(Array.from({ length: 6 }, (_, i) => add(account, `A${i}`)));
		expect(await defaults(account)).toHaveLength(1);

		for (let round = 0; round < 3; round++) {
			const now = await list(account);
			const gone = now.find((address) => address.isDefault)!.id;
			const others = now.filter((address) => !address.isDefault);
			await Promise.all([
				inA((tx) => deleteAddress(tx, account, gone)),
				inA((tx) => makeDefault(tx, account, others[0].id)),
				add(account, `B${round}`),
				inA((tx) => makeDefault(tx, account, others[1].id))
			]);
			expect(await defaults(account)).toHaveLength(1);
		}
	});

	it('are at most 20, also when added at the same moment', async () => {
		const account = await newAccount();
		for (let i = 0; i < 19; i++) await add(account, `A${i}`);
		const results = await Promise.all([add(account, 'X'), add(account, 'Y')]);
		expect(results.sort()).toEqual(['full', 'ok']);
		expect(await list(account)).toHaveLength(20);
	});

	it('are only one default each in the database itself', async () => {
		const account = await newAccount();
		await add(account, 'Home');
		await expect(
			platform.query(
				`insert into addresses (tenant_id, account_id, label, street, postcode, city, is_default)
				values ($1, $2, 'x', 'x', '12345', 'x', true)`,
				[a.tenantId, account]
			)
		).rejects.toThrow('addresses_one_default');
	});

	it.each([
		['another account of the store', () => newAccount()],
		['an account of another store', () => newAccount(b)]
	])('cannot be read, changed or deleted by %s', async (_, intruder) => {
		const owner = await newAccount();
		await add(owner, 'Home');
		await add(owner, 'Work');
		const before = await list(owner);
		const [home, work] = before;
		const them = await intruder();

		expect(await list(them)).toEqual([]);
		expect(await inA((tx) => findAddress(tx, them, home.id))).toBeNull();
		expect(await inA((tx) => changeAddress(tx, them, home.id, input('Mine')))).toBe(false);
		expect(await inA((tx) => makeDefault(tx, them, work.id))).toBe(false);
		expect(await inA((tx) => deleteAddress(tx, them, home.id))).toBe(false);
		expect(await list(owner)).toEqual(before);
	});

	it('cannot be reached from another store, even with the right account', async () => {
		const owner = await newAccount();
		await add(owner, 'Home');
		const id = await idOf(owner, 'Home');
		await withTenant(b.tenantId, async (tx) => {
			expect(await listAddresses(tx, owner)).toEqual([]);
			expect(await changeAddress(tx, owner, id, input('Mine'))).toBe(false);
			expect(await deleteAddress(tx, owner, id)).toBe(false);
			expect(await addAddress(tx, owner, input('Mine'))).toBe('gone');
		});
		expect(await list(owner)).toHaveLength(1);
	});
});

describe('"Deliver to" in the header', () => {
	const choose = (accountId: string, label: string) =>
		inA((tx) => addDefaultAddress(tx, accountId, input(label)));
	const header = (accountId: string) => inA((tx) => headerAccount(tx, accountId));

	it('adds a new address as the default, which the header then shows', async () => {
		const account = await newAccount();
		expect(await header(account)).toMatchObject({ street: null });
		await add(account, 'Home');
		await inA((tx) =>
			addDefaultAddress(tx, account, { ...input('Work'), street: 'Work street 2' })
		);
		expect(await defaults(account)).toEqual(['Work']);
		expect(await header(account)).toMatchObject({ street: 'Work street 2' });
		await inA(async (tx) => makeDefault(tx, account, await idOf(account, 'Home')));
		expect(await header(account)).toMatchObject({ street: 'Street 1' });
	});

	it('chooses an address that is there already instead of adding it again', async () => {
		const account = await newAccount();
		await add(account, 'Home');
		await Promise.all([choose(account, 'Cabin'), choose(account, 'Cabin')]);
		expect(await list(account)).toHaveLength(2);
		// The same fields as they are stored: tidied.
		await choose(account, ' Home  ');
		expect(await defaults(account)).toEqual(['Home']);
		expect(await list(account)).toHaveLength(2);

		for (let i = 2; i < 20; i++) await add(account, `More ${i}`);
		expect(await choose(account, 'Cabin')).toHaveProperty('id');
		expect(await defaults(account)).toEqual(['Cabin']);
		expect(await choose(account, 'One more')).toBe('full');
		expect(await list(account)).toHaveLength(20);
	});

	it('leaves exactly one default after two choices at the same moment', async () => {
		const account = await newAccount();
		await add(account, 'Home');
		await add(account, 'Work');
		const [home, work] = [await idOf(account, 'Home'), await idOf(account, 'Work')];
		await Promise.all([
			inA((tx) => makeDefault(tx, account, home)),
			inA((tx) => makeDefault(tx, account, work))
		]);
		expect(await defaults(account)).toHaveLength(1);
		await Promise.all([choose(account, 'Cabin'), choose(account, 'Boat')]);
		expect(await defaults(account)).toHaveLength(1);
		expect(await list(account)).toHaveLength(4);
	});

	it("can neither read nor choose another account's or another store's address", async () => {
		const [mine, theirs] = [await newAccount(), await newAccount()];
		await add(theirs, 'Theirs');
		const id = await idOf(theirs, 'Theirs');
		expect(await inA((tx) => makeDefault(tx, mine, id))).toBe(false);
		expect(await inA((tx) => findAddress(tx, mine, id))).toBeNull();
		expect(await list(mine)).toEqual([]);

		const inB = <T>(work: (tx: TenantTx) => Promise<T>) => withTenant(b.tenantId, work);
		expect(await inB((tx) => makeDefault(tx, theirs, id))).toBe(false);
		expect(await inB((tx) => listAddresses(tx, theirs))).toEqual([]);
		expect(await inB((tx) => headerAccount(tx, theirs))).toBeNull();
		expect(await inB((tx) => addDefaultAddress(tx, theirs, input('Planted')))).toBe('gone');
		expect(await defaults(theirs)).toEqual(['Theirs']);
	});
});

describe('the details of a profile', () => {
	const details = { firstName: ' Anna ', lastName: 'Exempel', phone: '070-174 06 05' };

	it('are stored tidied, the phone as +46', async () => {
		const account = await newAccount();
		expect((await inA((tx) => headerAccount(tx, account)))?.name).toBeNull();
		await inA((tx) => saveDetails(tx, account, details));
		expect(await inA((tx) => profileOf(tx, account))).toMatchObject({
			firstName: 'Anna',
			lastName: 'Exempel',
			phone: '+46701740605'
		});
		expect((await inA((tx) => headerAccount(tx, account)))?.name).toBe('Anna Exempel');
	});

	it('cannot be read or changed from another store', async () => {
		const account = await newAccount();
		await withTenant(b.tenantId, async (tx) => {
			await saveDetails(tx, account, details);
			expect(await profileOf(tx, account)).toBeNull();
		});
		expect((await inA((tx) => profileOf(tx, account)))?.firstName).toBeNull();
	});
});
