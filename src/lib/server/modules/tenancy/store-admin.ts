// The owner's settings (ADM-5). Each of the three forms saves its own fields. They share one
// version, so two people at once overwrite nothing. The role is checked again here.
import { eq, sql } from 'drizzle-orm';
import { amountText } from '#lib/domain/product-form.ts';
import {
	readBrand,
	readDelivery,
	readStore,
	type BrandValues,
	type DeliveryValues,
	type Problems,
	type StoreValues
} from '#lib/domain/store-settings.ts';
import { onlyOwner, type Actor } from '#lib/server/actor.ts';
import type { TenantTx } from '#lib/server/db/index.ts';
import { branches, deliveryAreas, tenantSettings, tenants } from '#lib/server/db/schema/index.ts';

const tenant = sql`current_setting('app.tenant_id')::uuid`;

/** `key`: a picture just saved. `remove`: the one there is goes. Undefined: no change. */
export type PictureChange = { key: string } | 'remove' | undefined;

export type SaveOutcome<Values> =
	| { status: 'done' }
	/** Someone else saved since the form was shown. */
	| { status: 'changed' }
	| { status: 'invalid'; problems: Problems<Values> };

/** The settings row, locked until the transaction ends. */
async function lockSettings(tx: TenantTx) {
	const [row] = await tx.select().from(tenantSettings).for('update');
	if (!row) throw new Error('The store has no settings');
	return row;
}

async function read(tx: TenantTx) {
	const [settings] = await tx.select().from(tenantSettings);
	const [branch] = await tx.select().from(branches).where(eq(branches.isDefault, true));
	// tenants is a platform table, without row-level security.
	const [store] = await tx
		.select({ name: tenants.name })
		.from(tenants)
		.where(eq(tenants.id, tenant));
	if (!settings || !branch || !store) throw new Error('The store is not set up');
	return { settings, branch, name: store.name };
}

export async function brandSettings(tx: TenantTx, actor: Actor) {
	onlyOwner(actor);
	const { settings, name } = await read(tx);
	return {
		version: settings.version,
		logoKey: settings.logoKey,
		faviconKey: settings.faviconKey,
		values: {
			name,
			tagline: settings.tagline ?? '',
			brandColor: settings.brandColor ?? '',
			accentColor: settings.accentColor ?? ''
		} satisfies BrandValues
	};
}

export async function deliverySettings(tx: TenantTx, actor: Actor) {
	onlyOwner(actor);
	const { settings, branch } = await read(tx);
	const areas = await tx
		.select({ prefix: deliveryAreas.postcodePrefix })
		.from(deliveryAreas)
		.where(eq(deliveryAreas.branchId, branch.id))
		.orderBy(deliveryAreas.postcodePrefix);
	return {
		version: settings.version,
		values: {
			fee: amountText(branch.deliveryFeeOre),
			freeFrom: branch.freeDeliveryFromOre === null ? '' : amountText(branch.freeDeliveryFromOre),
			deliveryText: branch.deliveryText ?? '',
			postcodes: areas.map((area) => area.prefix).join('\n')
		} satisfies DeliveryValues
	};
}

export async function storeDetails(tx: TenantTx, actor: Actor) {
	onlyOwner(actor);
	const { settings, branch } = await read(tx);
	return {
		version: settings.version,
		values: {
			legalName: settings.legalName ?? '',
			orgNumber: settings.orgNumber ?? '',
			contactEmail: settings.contactEmail ?? '',
			contactPhone: settings.contactPhone ?? '',
			contactAddress: settings.contactAddress ?? '',
			openingHours: branch.openingHours ?? '',
			facebookUrl: settings.facebookUrl ?? '',
			instagramUrl: settings.instagramUrl ?? '',
			xUrl: settings.xUrl ?? '',
			defaultLocale: settings.defaultLocale,
			orderPrefix: settings.orderPrefix
		} satisfies StoreValues
	};
}

export async function saveBrand(
	tx: TenantTx,
	actor: Actor,
	input: { version: number; values: BrandValues; logo: PictureChange; favicon: PictureChange }
): Promise<SaveOutcome<BrandValues>> {
	onlyOwner(actor);
	const row = await lockSettings(tx);
	const { fields, problems } = readBrand(input.values);
	const { name, ...stored } = fields;
	const keyAfter = (change: PictureChange, now: string | null) =>
		change === 'remove' ? null : change ? change.key : now;
	const next = {
		...stored,
		logoKey: keyAfter(input.logo, row.logoKey),
		faviconKey: keyAfter(input.favicon, row.faviconKey)
	};
	if (row.version !== input.version) {
		// Sent twice: what is stored is already what was sent.
		const { name: current } = await read(tx);
		const same =
			current === name &&
			Object.entries(next).every(([key, value]) => row[key as keyof typeof next] === value);
		return same ? { status: 'done' } : { status: 'changed' };
	}
	if (Object.keys(problems).length) return { status: 'invalid', problems };
	await tx.update(tenantSettings).set({ ...next, version: row.version + 1 });
	// fm_app may not write tenants: this function changes the name of the current store only.
	await tx.execute(sql`select set_store_name(${name})`);
	return { status: 'done' };
}

export type DeliveryOutcome =
	| Exclude<SaveOutcome<DeliveryValues>, { status: 'invalid' }>
	| { status: 'invalid'; problems: Problems<DeliveryValues>; faulty: string[] }
	/** Without a postcode nobody could order: asked before it is saved. */
	| { status: 'confirm' };

export async function saveDelivery(
	tx: TenantTx,
	actor: Actor,
	input: { version: number; values: DeliveryValues; confirmed: boolean }
): Promise<DeliveryOutcome> {
	onlyOwner(actor);
	const row = await lockSettings(tx);
	const { fields, prefixes, faulty, problems } = readDelivery(input.values);
	if (row.version !== input.version) {
		const { values } = await deliverySettings(tx, actor);
		const stored = readDelivery(values);
		const same =
			!faulty.length &&
			!Object.keys(problems).length &&
			JSON.stringify([stored.fields, stored.prefixes]) === JSON.stringify([fields, prefixes]);
		return same ? { status: 'done' } : { status: 'changed' };
	}
	if (faulty.length || Object.keys(problems).length) return { status: 'invalid', problems, faulty };
	if (!prefixes.length && !input.confirmed) return { status: 'confirm' };
	const [branch] = await tx
		.update(branches)
		.set(fields)
		.where(eq(branches.isDefault, true))
		.returning({ id: branches.id });
	await tx.delete(deliveryAreas).where(eq(deliveryAreas.branchId, branch.id));
	if (prefixes.length)
		await tx.insert(deliveryAreas).values(
			prefixes.map((postcodePrefix) => ({
				tenantId: tenant,
				branchId: branch.id,
				postcodePrefix
			}))
		);
	await tx.update(tenantSettings).set({ version: row.version + 1 });
	return { status: 'done' };
}

export async function saveStoreDetails(
	tx: TenantTx,
	actor: Actor,
	input: { version: number; values: StoreValues }
): Promise<SaveOutcome<StoreValues>> {
	onlyOwner(actor);
	const row = await lockSettings(tx);
	const { fields, openingHours, problems } = readStore(input.values);
	if (row.version !== input.version) {
		const stored = readStore((await storeDetails(tx, actor)).values);
		const same =
			!Object.keys(problems).length &&
			JSON.stringify([stored.fields, stored.openingHours]) ===
				JSON.stringify([fields, openingHours]);
		return same ? { status: 'done' } : { status: 'changed' };
	}
	if (Object.keys(problems).length) return { status: 'invalid', problems };
	await tx.update(tenantSettings).set({ ...fields, version: row.version + 1 });
	await tx.update(branches).set({ openingHours }).where(eq(branches.isDefault, true));
	return { status: 'done' };
}

/** The store's logo and favicon, which the nightly job must keep. */
export async function usedBrandKeys(tx: TenantTx): Promise<string[]> {
	const [row] = await tx
		.select({ logo: tenantSettings.logoKey, favicon: tenantSettings.faviconKey })
		.from(tenantSettings);
	return [row?.logo, row?.favicon].filter((key) => key != null);
}
