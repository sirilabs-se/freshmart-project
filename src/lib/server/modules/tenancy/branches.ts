// Every store has one default branch (TEN-6).
import { and, eq, sql } from 'drizzle-orm';
import type { TenantTx } from '#lib/server/db/index.ts';
import { branches, deliveryAreas } from '#lib/server/db/schema/index.ts';

export type Branch = {
	id: string;
	name: string;
	deliveryFeeOre: number;
	/** 0 when delivery is always free. Empty: it is never free. */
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
	if (!branch) return null;
	// Without a fee there is nothing to reach, so the shop never asks for more. The saved limit
	// stays in the owner's form for when there is a fee again.
	return branch.deliveryFeeOre === 0 ? { ...branch, freeDeliveryFromOre: 0 } : branch;
}

/** True if the branch delivers to this postcode, five digits. Without areas it delivers nowhere. */
export async function deliversTo(tx: TenantTx, branchId: string, postcode: string) {
	const [area] = await tx
		.select({ id: deliveryAreas.id })
		.from(deliveryAreas)
		.where(
			and(
				eq(deliveryAreas.branchId, branchId),
				sql`starts_with(${postcode}, ${deliveryAreas.postcodePrefix})`
			)
		)
		.limit(1);
	return !!area;
}
