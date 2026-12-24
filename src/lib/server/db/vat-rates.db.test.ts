// The VAT rates in the database: added by migration, never overlapping, and only readable.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type pg from 'pg';
import {
	connectApp,
	connectOwner,
	connectPlatform,
	failure
} from '../../../../tests/db/connections.ts';
import { vatPercentOn, type VatClass } from '#lib/domain/vat.ts';

let owner: pg.Client;
let app: pg.Client;
let platform: pg.Client;

beforeAll(async () => {
	[owner, app, platform] = await Promise.all([connectOwner(), connectApp(), connectPlatform()]);
});
afterAll(async () => {
	await Promise.all([owner.end(), app.end(), platform.end()]);
});

const insert = (vatClass: string, from: string, to: string | null) =>
	owner.query(
		'insert into vat_rates (vat_class, percent, valid_from, valid_to) values ($1, 10, $2, $3)',
		[vatClass, from, to]
	);

describe('vat_rates', () => {
	it('has exactly one rate per class on every day from 2026-01-01', async () => {
		// Up to 2035 day by day, well past the last change.
		const { rows } = await app.query(
			`select day::date::text as day, class, count(r.id)::int as rates
			from generate_series(date '2026-01-01', date '2035-12-31', interval '1 day') as day
				cross join (values ('food'), ('standard')) as c(class)
				left join vat_rates r on r.vat_class = c.class
					and day::date between r.valid_from and coalesce(r.valid_to, 'infinity')
			group by 1, 2 having count(r.id) <> 1`
		);
		expect(rows).toEqual([]);
		// And for ever after: each class has one rate without an end.
		const open = await app.query<{ vat_class: string; percent: number }>(
			'select vat_class, percent from vat_rates where valid_to is null order by 1'
		);
		expect(open.rows).toEqual([
			{ vat_class: 'food', percent: 12 },
			{ vat_class: 'standard', percent: 25 }
		]);
	});

	it('gives the rules in domain/ the rates of the law', async () => {
		const { rows } = await app.query<{
			vat_class: VatClass;
			percent: number;
			valid_from: string;
			valid_to: string | null;
		}>('select vat_class, percent, valid_from::text, valid_to::text from vat_rates');
		const rates = rows.map((row) => ({
			vatClass: row.vat_class,
			percent: row.percent,
			validFrom: Temporal.PlainDate.from(row.valid_from),
			validTo: row.valid_to ? Temporal.PlainDate.from(row.valid_to) : null
		}));
		const on = (vatClass: VatClass, day: string) =>
			vatPercentOn(rates, vatClass, Temporal.PlainDate.from(day));

		expect(
			['2026-03-31', '2026-04-01', '2027-12-31', '2028-01-01'].map((d) => on('food', d))
		).toEqual([12, 6, 6, 12]);
		expect(on('standard', '2026-01-01')).toBe(25);
	});

	it('cannot have two rates for the same class and day, even for one day', async () => {
		const overlap = /violates exclusion constraint "vat_rates_no_overlap"/;
		// Shares only the last day of a period, only its first, or lies inside one without an end.
		expect(await failure(insert('food', '2026-03-31', '2026-03-31'))).toMatch(overlap);
		expect(await failure(insert('standard', '2025-12-01', '2026-01-01'))).toMatch(overlap);
		expect(await failure(insert('standard', '2040-01-01', null))).toMatch(overlap);
	});

	it.each(['fm_app', 'fm_platform'])('can be read but not changed by %s', async (role) => {
		const client = role === 'fm_app' ? app : platform;
		expect((await client.query('select * from vat_rates')).rows).toHaveLength(4);
		for (const change of [
			'update vat_rates set percent = 0',
			'delete from vat_rates',
			"insert into vat_rates (vat_class, percent, valid_from) values ('food', 0, '2000-01-01')"
		]) {
			expect(await failure(client.query(change))).toBe('permission denied for table vat_rates');
		}
	});
});
