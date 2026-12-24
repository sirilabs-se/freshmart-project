// A cart with its products, prices, promo code and sums, as the cart shows it and as an order is
// made from it.
import { cartSums } from '#lib/domain/cart.ts';
import { promoProblem, type PromoProblem } from '#lib/domain/promo.ts';
import type { TenantTx } from '#lib/server/db/tenant.ts';
import { cartProducts, type At } from '#lib/server/modules/catalogue/index.ts';
import type { Branch } from '#lib/server/modules/tenancy/index.ts';
import * as carts from './cart.ts';
import * as promos from './promo.ts';

/** What reading a cart asks other modules for. */
export type ReaderNeeds = {
	accountEmail: (tx: TenantTx, accountId: string) => Promise<string | null>;
	hasEarlierOrder: (tx: TenantTx, accountId: string, email: string) => Promise<boolean>;
};

export const atBranch = (branch: Branch, now: Date): At => ({
	branchId: branch.id,
	now: Temporal.Instant.fromEpochMilliseconds(now.getTime())
});

export function createCartReader({ accountEmail, hasEarlierOrder }: ReaderNeeds) {
	/** Why the code gives this shopper no discount now, or null. */
	async function problemOf(
		tx: TenantTx,
		promo: promos.PromoCode | null,
		accountId: string | null,
		now: Date
	): Promise<PromoProblem | null> {
		const problem = promoProblem(promo, now, !!accountId);
		if (problem || !promo?.firstOrderOnly || !accountId) return problem;
		const email = await accountEmail(tx, accountId);
		return email && (await hasEarlierOrder(tx, accountId, email)) ? 'not-first' : null;
	}

	/**
	 * The products are read once, so that whoever compares a price saves the same one. `alsoRead`
	 * are products that are read with them, such as those a customer saw.
	 */
	async function readCart(
		tx: TenantTx,
		cartId: string,
		branch: Branch,
		accountId: string | null,
		now: Date,
		alsoRead: string[] = []
	) {
		const stored = await carts.linesOf(tx, cartId);
		const code = await promos.codeOfCart(tx, cartId);
		const promo = code && { ...code, problem: await problemOf(tx, code, accountId, now) };
		const ids = [...new Set([...stored.map((line) => line.productId), ...alsoRead])];
		const products = await cartProducts(tx, ids, atBranch(branch, now));
		const lines = stored.map(({ productId, quantity }) => {
			const product = products.get(productId)!;
			return { product, quantity, unitPriceOre: product.priceOre };
		});
		const { lineTotalsOre, ...sums } = cartSums(
			lines,
			{ feeOre: branch.deliveryFeeOre, freeFromOre: branch.freeDeliveryFromOre },
			promo && !promo.problem ? promo.percent : 0
		);
		return {
			lines: lines.map((line, i) => ({ ...line, lineTotalOre: lineTotalsOre[i] })),
			sums,
			promo,
			products
		};
	}

	return { problemOf, readCart };
}
