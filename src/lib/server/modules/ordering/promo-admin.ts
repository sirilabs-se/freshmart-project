// What the owner does with promo codes (ADM-5). The caller has checked the role. A code that an
// order has used can only be turned off and on.
import { and, asc, count, eq, ne, sql } from 'drizzle-orm';
import {
	codeStatus,
	promoDays,
	readPromo,
	type PromoProblems,
	type PromoValues
} from '#lib/domain/promo-form.ts';
import { onlyOwner, type Actor } from '#lib/server/actor.ts';
import type { TenantTx } from '#lib/server/db/tenant.ts';
import { carts, orders, promoCodes } from '#lib/server/db/schema/index.ts';

const tenant = sql`current_setting('app.tenant_id')::uuid`;

/** How many orders used each code, cancelled ones counted and shown apart. */
async function uses(tx: TenantTx, code?: string) {
	const rows = await tx
		.select({
			code: orders.promoCode,
			orders: count(),
			cancelled: sql<number>`count(*) filter (where ${orders.status} = 'cancelled')`.mapWith(Number)
		})
		.from(orders)
		.where(code ? eq(orders.promoCode, code) : undefined)
		.groupBy(orders.promoCode);
	return new Map(rows.map(({ code, ...used }) => [code, used]));
}

const unused = { orders: 0, cancelled: 0 };

export async function adminPromoCodes(tx: TenantTx, now: Date) {
	const rows = await tx.select().from(promoCodes).orderBy(asc(promoCodes.code));
	const used = await uses(tx);
	return rows.map((row) => ({
		id: row.id,
		code: row.code,
		percent: row.percent,
		...promoDays(row.startsAt, row.endsAt),
		firstOrderOnly: row.firstOrderOnly,
		status: codeStatus(row, now),
		...(used.get(row.code) ?? unused)
	}));
}

export async function adminPromoCode(tx: TenantTx, id: string, now: Date) {
	const [row] = await tx.select().from(promoCodes).where(eq(promoCodes.id, id));
	if (!row) return null;
	const values: PromoValues = {
		code: row.code,
		percent: String(row.percent),
		...promoDays(row.startsAt, row.endsAt),
		firstOrderOnly: row.firstOrderOnly,
		isActive: row.isActive
	};
	return {
		id,
		version: row.version,
		status: codeStatus(row, now),
		...((await uses(tx, row.code)).get(row.code) ?? unused),
		values
	};
}

/**
 * Locks a code before it is changed or deleted: first the carts that hold it, then the code, the
 * order in which placing an order locks them. One of the two waits for the other.
 */
async function lockCode(tx: TenantTx, id: string) {
	await tx.select({ id: carts.id }).from(carts).where(eq(carts.promoCodeId, id)).for('update');
	const [row] = await tx.select().from(promoCodes).where(eq(promoCodes.id, id)).for('update');
	if (!row) return null;
	// Asked after the lock: an order placed meanwhile is counted.
	return { row, used: (await uses(tx, row.code)).has(row.code) };
}

export type SavePromo = {
	/** For a new code, an id made for its form, so that sending it twice makes one. */
	id: string;
	/** Null: a new code. */
	version: number | null;
	values: PromoValues;
	/** The owner has said yes to 100 %. */
	confirmed: boolean;
};

export type PromoOutcome =
	| { status: 'done'; id: string }
	| { status: 'not-found' }
	| { status: 'changed' }
	| { status: 'used' }
	| { status: 'confirm' }
	| { status: 'invalid'; problems: PromoProblems };

export async function savePromoCode(
	tx: TenantTx,
	actor: Actor,
	save: SavePromo
): Promise<PromoOutcome> {
	onlyOwner(actor);
	const { id } = save;
	// One new or changed code of the store at a time, so that two cannot take the same one.
	await tx.execute(
		sql`select pg_advisory_xact_lock(hashtextextended('promo:' || current_setting('app.tenant_id'), 0))`
	);
	const found = await lockCode(tx, id);
	if (save.version !== null && !found) return { status: 'not-found' };
	const { fields, problems } = readPromo(save.values);

	if (found && found.row.version !== save.version) {
		const stored = found.row;
		const same =
			!Object.keys(problems).length &&
			(Object.keys(fields) as (keyof typeof fields)[]).every(
				(key) => String(fields[key]) === String(stored[key])
			);
		return same ? { status: 'done', id } : { status: 'changed' };
	}
	if (found?.used) return { status: 'used' };

	if (!problems.code) {
		const [taken] = await tx
			.select({ id: promoCodes.id })
			.from(promoCodes)
			.where(and(eq(promoCodes.code, fields.code), ne(promoCodes.id, id)));
		if (taken) problems.code = 'code-taken';
	}
	if (Object.keys(problems).length) return { status: 'invalid', problems };
	if (fields.percent === 100 && found?.row.percent !== 100 && !save.confirmed)
		return { status: 'confirm' };

	if (found)
		await tx
			.update(promoCodes)
			.set({ ...fields, version: found.row.version + 1 })
			.where(eq(promoCodes.id, id));
	else await tx.insert(promoCodes).values({ ...fields, id, tenantId: tenant });
	return { status: 'done', id };
}

/** "Turn off" and "Turn on", which a used code keeps. False: there is no such code. */
export async function setPromoActive(tx: TenantTx, actor: Actor, id: string, isActive: boolean) {
	onlyOwner(actor);
	const rows = await tx
		.update(promoCodes)
		.set({ isActive, version: sql`${promoCodes.version} + 1` })
		.where(and(eq(promoCodes.id, id), ne(promoCodes.isActive, isActive)))
		.returning({ id: promoCodes.id });
	if (rows.length) return true;
	const [found] = await tx.select().from(promoCodes).where(eq(promoCodes.id, id));
	return !!found;
}

/** Deletes a code that no order has used. The carts that hold it lose it. */
export async function deletePromoCode(
	tx: TenantTx,
	actor: Actor,
	id: string
): Promise<'done' | 'used'> {
	onlyOwner(actor);
	const found = await lockCode(tx, id);
	if (!found) return 'done';
	if (found.used) return 'used';
	await tx.delete(promoCodes).where(eq(promoCodes.id, id));
	return 'done';
}
