// The addresses of an account. There is one default as long as there are any. Every change locks
// the account first, so that changes at the same moment are made one after the other.
import { and, asc, eq, sql } from 'drizzle-orm';
import {
	isBlank,
	maxAddresses,
	normalizedPostcode,
	sameAddress,
	type AddressInput
} from '#lib/domain/account.ts';
import type { TenantTx } from '#lib/server/db/tenant.ts';
import { accounts, addresses } from '#lib/server/db/schema/index.ts';

export type Address = {
	id: string;
	label: string;
	street: string;
	details: string | null;
	/** Five digits. */
	postcode: string;
	city: string;
	isDefault: boolean;
};

const columns = {
	id: addresses.id,
	label: addresses.label,
	street: addresses.street,
	details: addresses.details,
	postcode: addresses.postcode,
	city: addresses.city,
	isDefault: addresses.isDefault
};

/** This address, if it is one of the account's. */
const own = (accountId: string, id: string) =>
	and(eq(addresses.accountId, accountId), eq(addresses.id, id));

/** The account's addresses, the oldest first. */
export const listAddresses = (tx: TenantTx, accountId: string): Promise<Address[]> =>
	tx
		.select(columns)
		.from(addresses)
		.where(eq(addresses.accountId, accountId))
		.orderBy(asc(addresses.id));

export async function findAddress(
	tx: TenantTx,
	accountId: string,
	id: string
): Promise<Address | null> {
	const [found] = await tx.select(columns).from(addresses).where(own(accountId, id));
	return found ?? null;
}

async function lockAccount(tx: TenantTx, accountId: string) {
	const [account] = await tx
		.select({ id: accounts.id })
		.from(accounts)
		.where(eq(accounts.id, accountId))
		.for('update');
	return !!account;
}

/** The columns of an address that meets the rules. */
const values = (input: AddressInput) => ({
	label: input.label.trim(),
	street: input.street.trim(),
	details: isBlank(input.details) ? null : input.details.trim(),
	postcode: normalizedPostcode(input.postcode)!,
	city: input.city.trim()
});

/** The new address's id. The account is locked and checked. */
async function insert(tx: TenantTx, accountId: string, input: AddressInput) {
	if (!(await lockAccount(tx, accountId))) return 'gone' as const;
	const have = await listAddresses(tx, accountId);
	if (have.length >= maxAddresses) return 'full' as const;
	const [added] = await tx
		.insert(addresses)
		.values({
			tenantId: sql`current_setting('app.tenant_id')::uuid`,
			accountId,
			isDefault: !have.length,
			...values(input)
		})
		.returning({ id: addresses.id });
	return { id: added.id };
}

/** Adds an address; the first one becomes the default. `full`: the account has 20. */
export async function addAddress(
	tx: TenantTx,
	accountId: string,
	input: AddressInput
): Promise<'ok' | 'full' | 'gone'> {
	const added = await insert(tx, accountId, input);
	return typeof added === 'string' ? added : 'ok';
}

/**
 * Keeps the address of an order. One that is at the same place is not added again, the default
 * stays unless this is the first, and an account with 20 keeps what it has.
 */
export async function saveAddress(tx: TenantTx, accountId: string, input: AddressInput) {
	// Locked first: of two at the same moment, the second finds what the first added.
	if (!(await lockAccount(tx, accountId))) return;
	const have = await listAddresses(tx, accountId);
	if (!have.some((address) => sameAddress(address, input))) await insert(tx, accountId, input);
}

/**
 * Adds an address and makes it the default: what "Deliver to" in the header does. An address with
 * exactly these fields that is there already is chosen instead, so that sending the same one again,
 * after a double press or a lost answer, adds nothing.
 */
export async function addDefaultAddress(
	tx: TenantTx,
	accountId: string,
	input: AddressInput
): Promise<{ id: string } | 'full' | 'gone'> {
	// Locked first: of two at the same moment, the second finds what the first added.
	if (!(await lockAccount(tx, accountId))) return 'gone';
	const wanted = values(input);
	const fields = ['label', 'street', 'details', 'postcode', 'city'] as const;
	const same = (await listAddresses(tx, accountId)).find((address) =>
		fields.every((field) => address[field] === wanted[field])
	);
	const added = same ? { id: same.id } : await insert(tx, accountId, input);
	if (typeof added !== 'string') await makeDefault(tx, accountId, added.id);
	return added;
}

/** False if the account has no such address. */
export async function changeAddress(
	tx: TenantTx,
	accountId: string,
	id: string,
	input: AddressInput
): Promise<boolean> {
	await lockAccount(tx, accountId);
	const changed = await tx
		.update(addresses)
		.set(values(input))
		.where(own(accountId, id))
		.returning({ id: addresses.id });
	return changed.length > 0;
}

/** False if the account has no such address. */
export async function makeDefault(tx: TenantTx, accountId: string, id: string): Promise<boolean> {
	await lockAccount(tx, accountId);
	if (!(await findAddress(tx, accountId, id))) return false;
	// The old default first: the index allows only one at any moment.
	await tx
		.update(addresses)
		.set({ isDefault: false })
		.where(and(eq(addresses.accountId, accountId), eq(addresses.isDefault, true)));
	await tx.update(addresses).set({ isDefault: true }).where(own(accountId, id));
	return true;
}

/** False if the account has no such address. The oldest that is left takes over as default. */
export async function deleteAddress(tx: TenantTx, accountId: string, id: string): Promise<boolean> {
	await lockAccount(tx, accountId);
	const [deleted] = await tx
		.delete(addresses)
		.where(own(accountId, id))
		.returning({ isDefault: addresses.isDefault });
	if (!deleted) return false;
	if (deleted.isDefault) {
		const [oldest] = await listAddresses(tx, accountId);
		if (oldest) {
			await tx.update(addresses).set({ isDefault: true }).where(own(accountId, oldest.id));
		}
	}
	return true;
}
