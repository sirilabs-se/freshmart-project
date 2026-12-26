// The one way a price is changed (docs/data-model.md, Price before the offer): the price, the
// offer and the history, in the caller's transaction. CSV import (6.3) uses it too.
import { and, asc, eq, gt, gte, isNull, lt, or, sql } from 'drizzle-orm';
import { pricePeriods, type PricePeriod, type PriceSetting } from '#lib/domain/prices.ts';
import type { TenantTx } from '#lib/server/db/tenant.ts';
import { branchProducts, priceHistory } from '#lib/server/db/schema/index.ts';

const tenant = sql`current_setting('app.tenant_id')::uuid`;
const instant = (date: Date) => Temporal.Instant.fromEpochMilliseconds(date.getTime());
const dateOf = (moment: Temporal.Instant) => new Date(moment.epochMilliseconds);

type Row = typeof branchProducts.$inferSelect;

export const settingOf = (
	row: Pick<Row, 'priceOre' | 'offerPriceOre' | 'offerFrom' | 'offerTo'>
): PriceSetting => ({
	priceOre: row.priceOre,
	offer:
		row.offerPriceOre !== null && row.offerFrom && row.offerTo
			? {
					priceOre: row.offerPriceOre,
					from: Temporal.PlainDate.from(row.offerFrom),
					to: Temporal.PlainDate.from(row.offerTo)
				}
			: null
});

export async function historyOf(tx: TenantTx, branchProductId: string): Promise<PricePeriod[]> {
	const rows = await tx
		.select()
		.from(priceHistory)
		.where(eq(priceHistory.branchProductId, branchProductId))
		.orderBy(asc(priceHistory.validFrom));
	return rows.map((row) => ({
		priceOre: row.priceOre,
		validFrom: instant(row.validFrom),
		validTo: row.validTo && instant(row.validTo)
	}));
}

type Price = {
	branchId: string;
	productId: string;
	/** Null: keep the price as it is, and only bring the history in line with `published`. */
	setting: PriceSetting | null;
	/** History covers only the time a product is published. */
	published: boolean;
	/** Read here, after the caller's lock, so that a save that waited writes no earlier moment. */
	clock: () => Date;
};

export async function savePrice(tx: TenantTx, price: Price): Promise<void> {
	const { branchId, productId, published } = price;
	const inBranch = and(
		eq(branchProducts.branchId, branchId),
		eq(branchProducts.productId, productId)
	);
	// No lock: the caller lets one save of the store run at a time.
	const [found] = await tx.select().from(branchProducts).where(inBranch);
	const setting = price.setting ?? (found && settingOf(found));
	if (!setting) return;
	const now = instant(price.clock());

	const columns = {
		priceOre: setting.priceOre,
		offerPriceOre: setting.offer?.priceOre ?? null,
		offerFrom: setting.offer?.from.toString() ?? null,
		offerTo: setting.offer?.to.toString() ?? null
	};
	let row = found;
	// A row that is written is locked, and the "In stock" switch waits for the whole import.
	const same =
		!!row &&
		(Object.keys(columns) as (keyof typeof columns)[]).every((key) => row[key] === columns[key]);
	if (row && !same)
		await tx.update(branchProducts).set(columns).where(eq(branchProducts.id, row.id));
	else if (!row) {
		[row] = await tx
			.insert(branchProducts)
			.values({ tenantId: tenant, branchId, productId, ...columns })
			.returning();
	}
	const ofProduct = eq(priceHistory.branchProductId, row.id);

	// Rows that have not started yet are written again.
	await tx.delete(priceHistory).where(and(ofProduct, gte(priceHistory.validFrom, dateOf(now))));
	const [applies] = await tx
		.select()
		.from(priceHistory)
		.where(
			and(
				ofProduct,
				lt(priceHistory.validFrom, dateOf(now)),
				or(isNull(priceHistory.validTo), gt(priceHistory.validTo, dateOf(now)))
			)
		);

	let periods = published ? pricePeriods(setting, now) : [];
	if (applies) {
		const [first, ...rest] = periods;
		// The same price goes on in the same row: neighbours with one price are one period.
		const goesOn = first && first.priceOre === applies.priceOre;
		const end = goesOn ? first.validTo : now;
		await tx
			.update(priceHistory)
			.set({ validTo: end && dateOf(end) })
			.where(eq(priceHistory.id, applies.id));
		if (goesOn) periods = rest;
	}
	if (!periods.length) return;
	await tx.insert(priceHistory).values(
		periods.map((period) => ({
			tenantId: tenant,
			branchProductId: row.id,
			priceOre: period.priceOre,
			validFrom: dateOf(period.validFrom),
			validTo: period.validTo && dateOf(period.validTo)
		}))
	);
}
