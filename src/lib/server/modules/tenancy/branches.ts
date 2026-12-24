// Every store has one default branch (TEN-6).
import { eq } from 'drizzle-orm';
import type { TenantTx } from '#lib/server/db/index.ts';
import { branches } from '#lib/server/db/schema/index.ts';

export type Branch = {
	id: string;
	name: string;
	deliveryFeeOre: number;
	/** Empty: delivery is never free. */
	freeDeliveryFromOre: number | null;
	deliveryText: string | null;
	openingHours: string | null;
};

/** The store's default branch, or null if it has none. */
export async function defaultBranch(tx: TenantTx): Promise<Branch | null> {
	const [branch] = await tx
		.select({
			id: branches.id,
			name: branches.name,
			deliveryFeeOre: branches.deliveryFeeOre,
			freeDeliveryFromOre: branches.freeDeliveryFromOre,
			deliveryText: branches.deliveryText,
			openingHours: branches.openingHours
		})
		.from(branches)
		.where(eq(branches.isDefault, true));
	return branch ?? null;
}
