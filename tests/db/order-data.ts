// Orders for tests, written straight into the tables, so that each can be in any status.
import { createHash, randomUUID } from 'node:crypto';
import type pg from 'pg';
import type { TestStore } from './stores.ts';

const sha = (value: string) => createHash('sha256').update(value).digest('hex');

export type TestOrder = {
	accountId?: string | null;
	status?: 'placed' | 'packed' | 'out_for_delivery' | 'delivered' | 'cancelled';
	/** Days before now. */
	age?: number;
	items?: { productId: string; name: string; quantity?: number }[];
	email?: string;
	locale?: 'sv' | 'en';
};

export async function addOrder(platform: pg.Pool, store: TestStore, order: TestOrder = {}) {
	const { accountId = null, status = 'placed', age = 0, items = [], locale = 'en' } = order;
	const number = `T${randomUUID().slice(0, 8).toUpperCase()}`;
	const token = randomUUID().replaceAll('-', '') + randomUUID().replaceAll('-', '').slice(0, 11);
	const { rows } = await platform.query<{ id: string }>(
		`insert into orders (tenant_id, branch_id, account_id, number, idempotency_key,
			link_token_hash, placed_at, status, payment_status, name, email, phone, street, postcode,
			city, subtotal_ore, discount_ore, delivery_fee_ore, total_ore, vat_lines, locale)
		values ($1, $2, $3, $4, $5, $6, now() - make_interval(days => $7), $8, $9, 'Test Testsson',
			$10, '+46701740605', 'Testgatan 1', '12345', 'Stad', 2000, 0, 4900, 6900, '[]', $11)
		returning id`,
		[
			store.tenantId,
			store.branchId,
			accountId,
			number,
			sha(randomUUID()),
			sha(token),
			age,
			status,
			status === 'delivered' ? 'paid' : 'unpaid',
			order.email ?? `${randomUUID()}@example.com`,
			locale
		]
	);
	const id = rows[0].id;
	for (const { productId, name, quantity = 1 } of items) {
		await platform.query(
			`insert into order_items (tenant_id, order_id, product_id, name, size_text, unit_price_ore,
				vat_class, vat_percent, quantity_ordered, quantity)
			values ($1, $2, $3, $4, '500 g', 2000, 'food', 12, $5, $5)`,
			[store.tenantId, id, productId, name, quantity]
		);
	}
	return { id, number, token };
}
