// Adds the two sample stores with their products, or puts their sample values back. Safe to run
// again: stores and products are found by slug, ids stay, next_order_number only moves on when a
// sample order is added, and nothing is deleted but the price history of the sample products (sample-catalogue.ts).
// Runs as fm_platform, which may reach every store. Never runs in production.
import { and, eq } from 'drizzle-orm';
import { drizzle, type NodePgDatabase } from 'drizzle-orm/node-postgres';
import pg from 'pg';
import { hashPassword } from '#lib/server/password-hash.ts';
import {
	accounts,
	addresses,
	branches,
	contentPages,
	deliveryAreas,
	promoCodes,
	tenantSettings,
	tenants
} from '#lib/server/db/schema/index.ts';
import { nonLocalProblem } from './local.ts';
import { databaseReason } from './reason.ts';
import { addSampleCatalogue } from './sample-catalogue.ts';
import { addSampleOrders } from './sample-orders.ts';
import { sampleCatalogues } from './sample-data/catalogue.ts';
import { samplePages } from './sample-data/pages.ts';
import { sampleCustomerEmail, sampleStores, type SampleStore } from './sample-data/stores.ts';

export type SampledStore = { slug: string; name: string; tenantId: string };

/** Adds the sample addresses, or restores them by name. Others the customer added stay. */
async function addSampleAddresses(
	tx: NodePgDatabase,
	tenantId: string,
	accountId: string,
	samples: SampleStore['customer']['addresses']
) {
	const ofAccount = and(eq(addresses.tenantId, tenantId), eq(addresses.accountId, accountId));
	// The first sample is the default again; the index allows only one at a time.
	await tx.update(addresses).set({ isDefault: false }).where(ofAccount);
	for (const [index, sample] of samples.entries()) {
		const values = { ...sample, isDefault: index === 0 };
		const [existing] = await tx
			.select({ id: addresses.id })
			.from(addresses)
			.where(and(ofAccount, eq(addresses.label, sample.label)))
			.limit(1);
		if (existing) await tx.update(addresses).set(values).where(eq(addresses.id, existing.id));
		else await tx.insert(addresses).values({ tenantId, accountId, ...values });
	}
}

/** Adds or restores the sample stores in one transaction, so a failure leaves nothing half done. */
export async function addSampleStores(
	platformUrl: string,
	now = Temporal.Now.instant()
): Promise<SampledStore[]> {
	const client = new pg.Client({ connectionString: platformUrl });
	await client.connect();
	try {
		return await drizzle(client).transaction(async (tx) => {
			const added: SampledStore[] = [];
			for (const sample of sampleStores) {
				const [tenant] = await tx
					.insert(tenants)
					.values({ slug: sample.slug, name: sample.name, status: 'active' })
					.onConflictDoUpdate({
						target: tenants.slug,
						set: { name: sample.name, status: 'active' }
					})
					.returning({ id: tenants.id });

				const settings = {
					template: 'classic',
					logoKey: null,
					faviconKey: null,
					...sample.settings
				};
				// next_order_number is left out, so it keeps its value: order numbers are never reused.
				await tx
					.insert(tenantSettings)
					.values({ tenantId: tenant.id, ...settings })
					.onConflictDoUpdate({ target: tenantSettings.tenantId, set: settings });

				const [existing] = await tx
					.select({ id: branches.id })
					.from(branches)
					.where(and(eq(branches.tenantId, tenant.id), eq(branches.isDefault, true)));
				const branchId = existing
					? (
							await tx
								.update(branches)
								.set(sample.branch)
								.where(eq(branches.id, existing.id))
								.returning({ id: branches.id })
						)[0].id
					: (
							await tx
								.insert(branches)
								.values({ tenantId: tenant.id, isDefault: true, ...sample.branch })
								.returning({ id: branches.id })
						)[0].id;

				await tx
					.insert(deliveryAreas)
					.values(
						sample.postcodePrefixes.map((postcodePrefix) => ({
							tenantId: tenant.id,
							branchId,
							postcodePrefix
						}))
					)
					.onConflictDoNothing();

				for (const page of samplePages[sample.slug]) {
					await tx
						.insert(contentPages)
						.values({ tenantId: tenant.id, ...page })
						.onConflictDoUpdate({
							target: [contentPages.tenantId, contentPages.slug, contentPages.locale],
							set: { body: page.body }
						});
				}

				await addSampleCatalogue(
					tx,
					{ tenantId: tenant.id, branchId },
					sampleCatalogues[sample.slug],
					now
				);

				for (const { expired, ...code } of sample.promoCodes) {
					const values = {
						...code,
						startsAt: null,
						endsAt: expired ? new Date(now.epochMilliseconds - 24 * 60 * 60_000) : null,
						isActive: true
					};
					await tx
						.insert(promoCodes)
						.values({ tenantId: tenant.id, ...values })
						.onConflictDoUpdate({ target: [promoCodes.tenantId, promoCodes.code], set: values });
				}

				const staff: { accountId: string; role: string; name: string }[] = [];
				for (const { password, ...person } of sample.staff) {
					const values = {
						...person,
						passwordHash: await hashPassword(password),
						emailVerifiedAt: new Date(now.epochMilliseconds)
					};
					const [added] = await tx
						.insert(accounts)
						.values({ tenantId: tenant.id, ...values })
						.onConflictDoUpdate({ target: [accounts.tenantId, accounts.email], set: values })
						.returning({ id: accounts.id });
					const name = `${person.firstName} ${person.lastName}`;
					staff.push({ accountId: added.id, role: person.role, name });
				}

				const { addresses: sampleAddresses, ...details } = sample.customer;
				const customer = {
					...details,
					passwordHash: await hashPassword(sample.customerPassword),
					role: 'customer',
					emailVerifiedAt: new Date(now.epochMilliseconds)
				};
				const [account] = await tx
					.insert(accounts)
					.values({ tenantId: tenant.id, email: sampleCustomerEmail, ...customer })
					.onConflictDoUpdate({ target: [accounts.tenantId, accounts.email], set: customer })
					.returning({ id: accounts.id });
				await addSampleAddresses(tx, tenant.id, account.id, sampleAddresses);
				await addSampleOrders(
					tx,
					{ tenantId: tenant.id, branchId, accountId: account.id },
					sample,
					sampleCustomerEmail,
					staff.find(({ role }) => role === 'staff')!,
					now
				);

				added.push({ slug: sample.slug, name: sample.name, tenantId: tenant.id });
			}
			return added;
		});
	} finally {
		await client.end();
	}
}

if (import.meta.main) {
	const problem = nonLocalProblem(process.env);
	if (problem) {
		console.error(`Refusing to add the sample stores: ${problem}`);
		process.exit(1);
	}
	try {
		const stores = await addSampleStores(process.env.DATABASE_PLATFORM_URL!);
		const domain = process.env.PLATFORM_DOMAIN || 'localhost';
		const at = (host: string) => `http://${host}.${domain}:5173`;
		console.log('Sample stores ready (with npm run dev):');
		for (const store of stores) console.log(`  ${store.name}: ${at(store.slug)}`);
		console.log(`  Platform admin: ${at('admin')}`);
	} catch (error) {
		console.error(`Adding the sample stores failed: ${databaseReason(error)}`);
		process.exitCode = 1;
	}
}
