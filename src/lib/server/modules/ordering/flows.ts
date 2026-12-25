// Showing and changing a cart. Each function is made of its own transactions, because a new guest
// cart is counted against a limit in one of its own.
import { cartSums, maxLines, maxQuantity } from '#lib/domain/cart.ts';
import { changesSince, type OrderChange, type Seen } from '#lib/domain/order.ts';
import { normalizedCode, type PromoProblem } from '#lib/domain/promo.ts';
import { uuidOrNull } from '#lib/server/account-input.ts';
import type { TenantTx, WithTenant } from '#lib/server/db/tenant.ts';
import { cartProducts, type At, type CartProduct } from '#lib/server/modules/catalogue/index.ts';
import type { Branch } from '#lib/server/modules/tenancy/index.ts';
import { refund, take, type Hit } from '#lib/server/rate-limits.ts';
import { newToken } from '#lib/server/tokens.ts';
import * as carts from './cart.ts';
import * as promos from './promo.ts';
import { orderedItems } from './my-orders.ts';
import { atBranch, createCartReader } from './read-cart.ts';

export type CartLine = Omit<CartProduct, 'id' | 'priceOre' | 'vatClass'> & {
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

/** What became of "Order again". */
export type Again = {
	/** How many items were added. */
	added: number;
	/** Products that cannot be bought now, by the names in the order. */
	missing: string[];
	/** A limit of the cart left out some. */
	limited: boolean;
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

const noCart = (branch: Branch | null): Cart => ({
	lines: [],
	...cartSums([], { feeOre: 0, freeFromOre: branch?.freeDeliveryFromOre ?? null }),
	freeDeliveryFromOre: branch?.freeDeliveryFromOre ?? null,
	promo: null
});

export function createCartFlows(needs: CartNeeds) {
	const { withTenant, defaultBranch, lockAccount } = needs;
	const { problemOf, readCart } = createCartReader(needs);

	async function cartOf(
		tx: TenantTx,
		cartId: string | null,
		branch: Branch,
		accountId: string | null,
		now: Date
	): Promise<Cart> {
		const read = cartId ? await readCart(tx, cartId, branch, accountId, now) : null;
		return shown(read, branch);
	}

	function shown(read: Awaited<ReturnType<typeof readCart>> | null, branch: Branch): Cart {
		if (!read?.lines.length) return noCart(branch);
		const lines = read.lines.map(({ product, quantity, unitPriceOre, lineTotalOre }) => {
			const { id: productId, name, slug, imageKey, netQuantity, netUnit } = product;
			const about = { productId, name, slug, imageKey, netQuantity, netUnit };
			return { ...about, quantity, unitPriceOre, lineTotalOre };
		});
		return {
			lines,
			...read.sums,
			freeDeliveryFromOre: branch.freeDeliveryFromOre,
			promo: read.promo && {
				code: read.promo.code,
				percent: read.promo.percent,
				firstOrderOnly: read.promo.firstOrderOnly,
				problem: read.promo.problem
			}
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

	/**
	 * The cart to show at the checkout, with how it differs from what the customer saw, both from
	 * one reading.
	 */
	function review(
		storeId: string,
		who: { accountId: string | null; token: string | null },
		seen: Seen,
		now: Date
	): Promise<{ cart: Cart; changes: OrderChange[] }> {
		return withTenant(storeId, async (tx) => {
			const branch = await defaultBranch(tx);
			const { accountId, token } = who;
			const owner = accountId ? { accountId } : token ? { token } : null;
			const cartId = branch && owner ? await carts.findCart(tx, owner, branch.id, now) : null;
			if (!branch || !cartId) return { cart: noCart(branch), changes: [] };
			const ids = seen.items.flatMap((item) => uuidOrNull(item.productId) ?? []);
			const read = await readCart(tx, cartId, branch, accountId, now, ids.slice(0, maxLines));
			const cart = shown(read, branch);
			const nameOf = (id: string) => read.products.get(id)?.name ?? '';
			// An empty cart is told apart, not listed as changes.
			return { cart, changes: cart.lines.length ? changesSince(seen, cart, nameOf) : [] };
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

	/**
	 * Adds what was first ordered to the cart, at today's prices, in one change. `only` keeps it to
	 * those products. Null: the account has no such order.
	 */
	function again(shopper: Shopper, number: string, only: string[] | null = null) {
		const { storeId, now, accountId, token } = shopper;
		return withTenant(storeId, async (tx) => {
			const branch = await defaultBranch(tx);
			if (!branch || !accountId || !(await lockAccount(tx, accountId))) return null;
			const ordered = await orderedItems(tx, accountId, number);
			if (!ordered) return null;
			if (token) await carts.mergeInto(tx, accountId, token, branch.id, now);
			const cartId = await carts.lockOrAddCart(tx, { accountId }, branch.id, now);
			if (!cartId) return null;
			const wanted = only ? ordered.filter((item) => only.includes(item.productId)) : ordered;
			const products = await cartProducts(
				tx,
				wanted.map((item) => item.productId),
				atBranch(branch, now)
			);
			const have = new Map(
				(await carts.linesOf(tx, cartId)).map((line) => [line.productId, line.quantity])
			);
			const result: Again = { added: 0, missing: [], limited: false };
			for (const { productId, name, quantity } of wanted) {
				if ((products.get(productId)?.priceOre ?? null) === null) {
					result.missing.push(name);
					continue;
				}
				const before = have.get(productId) ?? 0;
				const more =
					!before && have.size >= maxLines ? 0 : Math.min(quantity, maxQuantity - before);
				if (more < quantity) result.limited = true;
				if (!more) continue;
				if (before) await carts.setQuantity(tx, cartId, productId, before + more);
				else await carts.addLine(tx, cartId, productId, more);
				have.set(productId, before + more);
				result.added += more;
			}
			if (result.added) await carts.touch(tx, cartId, now);
			return {
				again: result,
				cart: await cartOf(tx, cartId, branch, accountId, now),
				forgetToken: !!token
			};
		});
	}

	return { view, change, merge, review, again };
}
