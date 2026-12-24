// Showing and changing a cart. Each function is made of its own transactions, because a new guest
// cart is counted against a limit in one of its own.
import { cartSums, maxLines, maxQuantity } from '#lib/domain/cart.ts';
import { normalizedCode, promoProblem, type PromoProblem } from '#lib/domain/promo.ts';
import type { TenantTx, WithTenant } from '#lib/server/db/tenant.ts';
import { cartProducts, type At, type CartProduct } from '#lib/server/modules/catalogue/index.ts';
import type { Branch } from '#lib/server/modules/tenancy/index.ts';
import { refund, take, type Hit } from '#lib/server/rate-limits.ts';
import { newToken } from '#lib/server/tokens.ts';
import * as carts from './cart.ts';
import * as promos from './promo.ts';

export type CartLine = Omit<CartProduct, 'id' | 'priceOre'> & {
	productId: string;
	quantity: number;
	/** Both null when the product cannot be bought: the line is not counted. */
	unitPriceOre: number | null;
	lineTotalOre: number | null;
};

export type Cart = {
	lines: CartLine[];
	/** How many items can be bought. */
	count: number;
	subtotalOre: number;
	discountOre: number;
	deliveryOre: number;
	totalOre: number;
	/** Null: delivery is never free. */
	untilFreeDeliveryOre: number | null;
	freeDeliveryFromOre: number | null;
	/** A line must be removed before the checkout. */
	blocked: boolean;
	promo: CartPromo | null;
};

/** The cart's promo code. With a problem it gives no discount. */
export type CartPromo = {
	code: string;
	percent: number;
	firstOrderOnly: boolean;
	problem: PromoProblem | null;
};

export type Change =
	| { kind: 'add' | 'less' | 'remove'; productId: string }
	| { kind: 'clear' }
	| { kind: 'uncode' }
	/** What the customer typed. */
	| { kind: 'code'; code: string };

export type Outcome =
	| 'added'
	| 'changed'
	| 'removed'
	| 'cleared'
	/** 99 of it, or 100 lines, are there already. */
	| 'at-max'
	| 'full'
	| 'unavailable'
	/** The line is not in the cart. */
	| 'gone'
	/** Too many new carts from this address. */
	| 'too-many'
	| 'code-added'
	| 'code-removed'
	/** Nothing was typed. */
	| 'code-empty'
	| `code-${PromoProblem}`
	/** Too many refused codes from this address. */
	| 'code-too-many'
	/** There is no cart to add a code to. */
	| 'no-cart';

/** Who is shopping. The token is the guest cookie's, which a signed-in browser may still have. */
export type Shopper = {
	storeId: string;
	ip: string;
	now: Date;
	accountId: string | null;
	token: string | null;
};

export type Changed = {
	outcome: Outcome;
	/** The product of the change, if the store has it. */
	name: string | null;
	quantity: number;
	cart: Cart;
	/** A guest's token, to be kept in the cookie from now. */
	keepToken: string | null;
	/** The guest cart of the cookie has been added to the account's. */
	forgetToken: boolean;
};

/** What `ordering` asks other modules for. */
export type CartNeeds = {
	withTenant: WithTenant;
	defaultBranch: (tx: TenantTx) => Promise<Branch | null>;
	/** False if the account is gone. */
	lockAccount: (tx: TenantTx, accountId: string) => Promise<boolean>;
	accountEmail: (tx: TenantTx, accountId: string) => Promise<string | null>;
	hasEarlierOrder: (tx: TenantTx, accountId: string, email: string) => Promise<boolean>;
};

const refusals: Outcome[] = ['code-unknown', 'code-expired', 'code-sign-in', 'code-not-first'];
const made: Outcome[] = ['added', 'changed', 'removed', 'cleared', 'code-added', 'code-removed'];

const atBranch = (branch: Branch, now: Date): At => ({
	branchId: branch.id,
	now: Temporal.Instant.fromEpochMilliseconds(now.getTime())
});

const noCart = (branch: Branch | null): Cart => ({
	lines: [],
	...cartSums([], { feeOre: 0, freeFromOre: branch?.freeDeliveryFromOre ?? null }),
	freeDeliveryFromOre: branch?.freeDeliveryFromOre ?? null,
	promo: null
});

export function createCartFlows(needs: CartNeeds) {
	const { withTenant, defaultBranch, lockAccount, accountEmail, hasEarlierOrder } = needs;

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

	async function cartOf(
		tx: TenantTx,
		cartId: string | null,
		branch: Branch,
		accountId: string | null,
		now: Date
	): Promise<Cart> {
		const stored = cartId ? await carts.linesOf(tx, cartId) : [];
		if (!cartId || !stored.length) return noCart(branch);
		const code = await promos.codeOfCart(tx, cartId);
		const promo = code && {
			code: code.code,
			percent: code.percent,
			firstOrderOnly: code.firstOrderOnly,
			problem: await problemOf(tx, code, accountId, now)
		};
		const products = await cartProducts(
			tx,
			stored.map((line) => line.productId),
			atBranch(branch, now)
		);
		const lines = stored.map(({ productId, quantity }) => {
			const { name, slug, imageKey, netQuantity, netUnit, priceOre } = products.get(productId)!;
			const about = { name, slug, imageKey, netQuantity, netUnit };
			return { ...about, productId, quantity, unitPriceOre: priceOre };
		});
		const { lineTotalsOre, ...sums } = cartSums(
			lines,
			{ feeOre: branch.deliveryFeeOre, freeFromOre: branch.freeDeliveryFromOre },
			promo && !promo.problem ? promo.percent : 0
		);
		return {
			lines: lines.map((line, i) => ({ ...line, lineTotalOre: lineTotalsOre[i] })),
			...sums,
			freeDeliveryFromOre: branch.freeDeliveryFromOre,
			promo
		};
	}

	/** The cart to show. Looking makes nothing. */
	function view(
		storeId: string,
		who: { accountId: string | null; token: string | null },
		now: Date
	): Promise<Cart> {
		return withTenant(storeId, async (tx) => {
			const branch = await defaultBranch(tx);
			const { accountId, token } = who;
			const owner = accountId ? { accountId } : token ? { token } : null;
			if (!branch || !owner) return noCart(branch);
			const cartId = await carts.findCart(tx, owner, branch.id, now);
			return cartOf(tx, cartId, branch, accountId, now);
		});
	}

	/** Adds the guest cart to the account's, once. */
	async function merge(storeId: string, accountId: string, token: string, now: Date) {
		await withTenant(storeId, async (tx) => {
			const branch = await defaultBranch(tx);
			if (branch && (await lockAccount(tx, accountId))) {
				await carts.mergeInto(tx, accountId, token, branch.id, now);
			}
		});
	}

	/** A token for a guest without a cart, or why they get none. */
	async function startCart(shopper: Shopper, productId: string) {
		const { storeId, ip, now, token } = shopper;
		const found = await withTenant(storeId, async (tx) => {
			const branch = await defaultBranch(tx);
			if (!branch) return { sellable: false, has: false };
			const has = !!token && !!(await carts.findCart(tx, { token }, branch.id, now));
			const product = (await cartProducts(tx, [productId], atBranch(branch, now))).get(productId);
			return { sellable: !!product && product.priceOre !== null, has };
		});
		if (found.has) return { token: token! };
		// A product that cannot be added starts no cart and uses up no limit.
		if (!found.sellable) return { refused: 'unavailable' as const };
		const hit = { limit: 'newCartByIp' as const, who: [ip] };
		if (await take(withTenant, storeId, [hit], now)) return { refused: 'too-many' as const };
		return { token: newToken() };
	}

	/** Makes the change to the cart that `cartId` names. */
	async function apply(
		tx: TenantTx,
		cartId: string | null,
		change: Change,
		at: At,
		accountId: string | null,
		now: Date
	): Promise<{ outcome: Outcome; name: string | null; quantity: number }> {
		const just = (outcome: Outcome) => ({ outcome, name: null, quantity: 0 });
		if (change.kind === 'clear') {
			if (cartId) {
				await carts.removeLines(tx, cartId);
				await carts.setCode(tx, cartId, null);
			}
			return just('cleared');
		}
		if (change.kind === 'uncode') {
			if (cartId) await carts.setCode(tx, cartId, null);
			return just('code-removed');
		}
		if (change.kind === 'code') {
			// An empty cart shows no code, so none is added to it.
			if (!cartId || !(await carts.linesOf(tx, cartId)).length) return just('no-cart');
			const written = normalizedCode(change.code);
			const promo = written ? await promos.findCode(tx, written) : null;
			const problem = await problemOf(tx, promo, accountId, now);
			if (problem) return just(`code-${problem}`);
			// Only an accepted code replaces the one that is there.
			await carts.setCode(tx, cartId, promo!.id);
			return just('code-added');
		}
		const { kind, productId } = change;
		const product = (await cartProducts(tx, [productId], at)).get(productId);
		const lines = cartId ? await carts.linesOf(tx, cartId) : [];
		const quantity = lines.find((line) => line.productId === productId)?.quantity ?? 0;
		const result = (outcome: Outcome, after = quantity) => ({
			outcome,
			name: product?.name ?? null,
			quantity: after
		});
		const sellable = !!product && product.priceOre !== null;

		if (kind === 'add') {
			if (!sellable || !cartId) return result('unavailable');
			if (quantity >= maxQuantity) return result('at-max');
			if (quantity) {
				await carts.setQuantity(tx, cartId, productId, quantity + 1);
				return result('changed', quantity + 1);
			}
			if (lines.length >= maxLines) return result('full');
			await carts.addLine(tx, cartId, productId, 1);
			return result('added', 1);
		}
		if (!quantity || !cartId) return result('gone');
		if (kind === 'less') {
			// A product that cannot be bought can only be removed.
			if (!sellable) return result('unavailable');
			if (quantity > 1) {
				await carts.setQuantity(tx, cartId, productId, quantity - 1);
				return result('changed', quantity - 1);
			}
		}
		await carts.removeLine(tx, cartId, productId);
		return result('removed', 0);
	}

	async function change(shopper: Shopper, wanted: Change): Promise<Changed> {
		if (wanted.kind !== 'code') return make(shopper, wanted);
		const { storeId, ip, now } = shopper;
		const nothing = { name: null, quantity: 0, keepToken: null, forgetToken: false };
		if (!wanted.code.trim()) {
			return { ...nothing, outcome: 'code-empty', cart: await view(storeId, shopper, now) };
		}
		// Counted before the code is looked at, so that requests at the same moment cannot all
		// slip under the limit, and taken back unless the code is refused.
		const hit: Hit = { limit: 'refusedCodeByIp', who: [ip] };
		if (await take(withTenant, storeId, [hit], now)) {
			return { ...nothing, outcome: 'code-too-many', cart: await view(storeId, shopper, now) };
		}
		const result = await make(shopper, wanted);
		if (!refusals.includes(result.outcome)) await refund(withTenant, storeId, [hit]);
		return result;
	}

	async function make(shopper: Shopper, wanted: Change): Promise<Changed> {
		const { storeId, now, accountId } = shopper;
		let token: string | null = shopper.token;

		if (!accountId && wanted.kind === 'add') {
			const started = await startCart(shopper, wanted.productId);
			if (started.refused) {
				const cart = await view(storeId, shopper, now);
				const unchanged = { name: null, quantity: 0, keepToken: null, forgetToken: false };
				return { ...unchanged, outcome: started.refused, cart };
			}
			token = started.token ?? null;
		}

		return withTenant(storeId, async (tx) => {
			const branch = await defaultBranch(tx);
			const known = accountId ? await lockAccount(tx, accountId) : true;
			const owner = accountId ? { accountId } : token ? { token } : null;
			if (!branch || !known || !owner) {
				const outcome: Outcome =
					wanted.kind === 'add' ? 'unavailable' : wanted.kind === 'code' ? 'no-cart' : 'gone';
				const cart = noCart(branch);
				return { outcome, name: null, quantity: 0, cart, keepToken: null, forgetToken: false };
			}
			// What could not be added when the customer signed in.
			const forgetToken = !!accountId && !!token;
			if (accountId && token) await carts.mergeInto(tx, accountId, token, branch.id, now);

			const cartId =
				wanted.kind === 'add'
					? await carts.lockOrAddCart(tx, owner, branch.id, now)
					: await carts.lockCart(tx, owner, branch.id, now);
			const done = await apply(tx, cartId, wanted, atBranch(branch, now), accountId, now);
			const changed = made.includes(done.outcome);
			if (changed && cartId) await carts.touch(tx, cartId, now);
			return {
				...done,
				cart: await cartOf(tx, cartId, branch, accountId, now),
				keepToken: changed && cartId && 'token' in owner ? (owner.token ?? null) : null,
				forgetToken
			};
		});
	}

	return { view, change, merge };
}
