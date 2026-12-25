// The store's order numbers: its prefix and six digits, without gaps or repeats.
import { sql } from 'drizzle-orm';
import type { TenantTx } from '#lib/server/db/index.ts';
import { tenantSettings } from '#lib/server/db/schema/index.ts';

/**
 * Takes the store's next number. The row stays locked until the transaction ends, so the store's
 * other orders wait: call it as late as possible. A transaction that is rolled back uses no number.
 */
export async function nextOrderNumber(tx: TenantTx): Promise<string> {
	const [row] = await tx
		.update(tenantSettings)
		.set({ nextOrderNumber: sql`${tenantSettings.nextOrderNumber} + 1` })
		.returning({ next: tenantSettings.nextOrderNumber, prefix: tenantSettings.orderPrefix });
	return `${row.prefix}${String(row.next - 1).padStart(6, '0')}`;
}
