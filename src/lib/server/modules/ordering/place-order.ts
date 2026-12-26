// Placing an order: the cart becomes an order, exactly once, in one transaction, with its own copy
// of everything that counts (docs/architecture.md, Placing an order).
import { createHash } from 'node:crypto';
import {
	normalizedPhone,
	normalizedPostcode,
	isBlank,
	type AddressInput,
	type Problems
} from '#lib/domain/account.ts';
import { formatSize } from '#lib/domain/format-product.ts';
import {
	changesSince,
	normalizedNote,
	orderProblems,
	type OrderChange,
	type OrderInput,
	type SaveAddress,
	type Seen
} from '#lib/domain/order.ts';
import { shopDate } from '#lib/domain/prices.ts';
import { vatLines, vatPercentOn } from '#lib/domain/vat.ts';
import { normalizedEmail, uuidOrNull, withEmailCheck } from '#lib/server/account-input.ts';
import type { TenantTx } from '#lib/server/db/tenant.ts';
import type { Branch } from '#lib/server/modules/tenancy/index.ts';
import { count, OverLimit } from '#lib/server/rate-limits.ts';
import { hashToken } from '#lib/server/tokens.ts';
import * as carts from './cart.ts';
import { createConfirmation, type ConfirmationNeeds } from './confirmation.ts';
import type { CartNeeds, Shopper } from './flows.ts';
import * as orders from './orders.ts';
import { lockCodeOfCart } from './promo.ts';
import { createCartReader } from './read-cart.ts';

export type OrderNeeds = CartNeeds &
	ConfirmationNeeds & {
		deliversTo: (tx: TenantTx, branchId: string, postcode: string) => Promise<boolean>;
		nextOrderNumber: (tx: TenantTx) => Promise<string>;
		saveAddress: (tx: TenantTx, accountId: string, input: AddressInput) => Promise<void>;
	};

export type NewOrder = OrderInput &
	SaveAddress & {
		/** Where the store is reached, for the link in the email: `https://shop.example.se`. */
		origin: string;
		/** 32 random bytes that the server made for the checkout page (`newToken()`). */
		key: string;
		locale: 'sv' | 'en';
		seen: Seen;
	};

type ProductChange = { productId: string; name: string };

export type Refusal =
	| { reason: 'invalid'; problems: Problems & { key?: 'invalid' } }
	| { reason: 'empty' | 'area' }
	| { reason: 'unavailable'; products: ProductChange[] }
	| { reason: 'changed'; changes: OrderChange[] }
	| { reason: 'too-many'; retryAt: Date };

export type Placed = NonNullable<Awaited<ReturnType<typeof orders.orderByKey>>>;

export type OrderResult = (
	({ ok: true; order: Placed; linkToken: string } & { reason?: never }) | ({ ok: false } & Refusal)
) & {
	/** The guest cart of the cookie has been added to the account's. */
	forgetToken: boolean;
};

/**
 * The token of the order's private link. It comes from the key, so the same key always gives the
 * same link, and neither is stored.
 */
const linkTokenOf = (key: string) =>
	createHash('sha256').update(`order-link:${key}`).digest('base64url');

const keyPattern = /^[A-Za-z0-9_-]{43}$/;

function invalid(input: NewOrder): Refusal | null {
	const email = normalizedEmail(input.email);
	const problems = withEmailCheck(orderProblems(input), email);
	const all = { ...problems, ...(!keyPattern.test(input.key) && { key: 'invalid' as const }) };
	return Object.keys(all).length ? { reason: 'invalid', problems: all } : null;
}

export function createOrderFlows(needs: OrderNeeds) {
	const { withTenant, defaultBranch, lockAccount, deliversTo, nextOrderNumber, saveAddress } =
		needs;
	const { readCart } = createCartReader(needs);
	const confirm = createConfirmation(needs);

	/** Inside the order's transaction, with the account locked and the guest cart merged. */
	async function make(
		tx: TenantTx,
		shopper: Shopper,
		input: NewOrder,
		branch: Branch
	): Promise<{ ok: true; order: Placed } | ({ ok: false } & Refusal)> {
		const { storeId, ip, now, accountId, token } = shopper;
		const owner = accountId ? { accountId } : token ? { token } : null;
		const cartId = owner ? await carts.lockCart(tx, owner, branch.id, now) : null;
		if (cartId) await lockCodeOfCart(tx, cartId);
		// Asked after the lock: the same key at the same moment has made its order by now.
		const keyHash = hashToken(input.key);
		const made = await orders.orderByKey(tx, keyHash);
		if (made) return { ok: true, order: made };

		const refuse = (refusal: Refusal) => ({ ok: false as const, ...refusal });
		if (!cartId) return refuse({ reason: 'empty' });
		// Only ids reach the database, and no more than a cart can hold.
		const seenIds = input.seen.items.flatMap((item) => uuidOrNull(item.productId) ?? []);
		const cart = await readCart(tx, cartId, branch, accountId, now, seenIds.slice(0, 100));
		if (!cart.lines.length) return refuse({ reason: 'empty' });

		const gone = cart.lines.filter((line) => line.unitPriceOre === null);
		if (gone.length) {
			const products = gone.map(({ product }) => ({ productId: product.id, name: product.name }));
			return refuse({ reason: 'unavailable', products });
		}
		const postcode = normalizedPostcode(input.postcode)!;
		if (!(await deliversTo(tx, branch.id, postcode))) return refuse({ reason: 'area' });
		const nameOf = (id: string) => cart.products.get(id)?.name ?? '';
		const lines = cart.lines.map(({ product, quantity, unitPriceOre }) => {
			return { productId: product.id, name: product.name, quantity, unitPriceOre };
		});
		const changes = changesSince(input.seen, { lines, ...cart.sums }, nameOf);
		if (changes.length) return refuse({ reason: 'changed', changes });

		// The rates of today: VAT is worked out again when the order is delivered.
		const rates = await orders.vatRatesOf(tx);
		const today = shopDate(Temporal.Instant.fromEpochMilliseconds(now.getTime()));
		const items = cart.lines.map(({ product, quantity, unitPriceOre }) => ({
			productId: product.id,
			name: product.name,
			// A product that can be bought has a size.
			sizeText: formatSize(product.netQuantity!, product.netUnit!, input.locale),
			unitPriceOre: unitPriceOre!,
			vatClass: product.vatClass,
			vatPercent: vatPercentOn(rates, product.vatClass, today),
			quantityOrdered: quantity,
			quantity
		}));
		const { subtotalOre, discountOre, deliveryOre, totalOre } = cart.sums;
		const promo = cart.promo && !cart.promo.problem ? cart.promo : null;
		const phone = normalizedPhone(input.phone)!;
		const details = input.details.trim();
		const note = normalizedNote(input.note);
		const values = {
			branchId: branch.id,
			accountId,
			idempotencyKey: keyHash,
			linkTokenHash: hashToken(linkTokenOf(input.key)),
			placedAt: now,
			name: input.name.trim(),
			email: normalizedEmail(input.email)!,
			phone,
			street: input.street.trim(),
			details: isBlank(details) ? null : details,
			postcode,
			city: input.city.trim(),
			note: isBlank(note) ? null : note,
			deliveryText: branch.deliveryText,
			promoCode: promo?.code ?? null,
			promoPercent: promo?.percent ?? null,
			subtotalOre,
			discountOre,
			deliveryFeeOre: deliveryOre,
			totalOre,
			vatLines: vatLines({
				lines: cart.lines.map((line, i) => ({
					amountOre: line.lineTotalOre!,
					vatPercent: items[i].vatPercent
				})),
				discountOre,
				deliveryOre,
				deliveryVatPercent: vatPercentOn(rates, 'standard', today)
			}),
			locale: input.locale
		};

		await carts.removeLines(tx, cartId);
		await carts.setCode(tx, cartId, null);
		await carts.touch(tx, cartId, now);
		// Only an order that is placed is counted: a refusal or a repeat never gets here.
		const limits = [
			{ limit: 'orderByPhone' as const, who: [phone] },
			{ limit: 'orderByIp' as const, who: [ip] }
		];
		await count(tx, storeId, limits, now);
		// Last: it makes the store's other orders wait.
		const number = await nextOrderNumber(tx);
		const order = await orders.addOrder(tx, { ...values, number }, items);
		if (input.save && accountId) {
			const { label = '', street, details, postcode, city } = input;
			await saveAddress(tx, accountId, { label, street, details, postcode, city });
		}
		// In the order's transaction: no order without its messages, and none without an order.
		const { origin, locale } = input;
		const linkToken = linkTokenOf(input.key);
		await confirm(tx, order.id, { origin, locale, linkToken, storeId, now });
		return { ok: true, order };
	}

	async function placeOrder(shopper: Shopper, sent: NewOrder): Promise<OrderResult> {
		const { storeId, now, accountId, token } = shopper;
		// Nobody is signed in, perhaps not any more: there is no account to save to.
		const input = { ...sent, save: !!sent.save && !!accountId };
		const linkToken = linkTokenOf(input.key);
		const answer = (
			result: { ok: true; order: Placed } | ({ ok: false } & Refusal),
			forgetToken = false
		): OrderResult =>
			result.ok ? { ...result, linkToken, forgetToken } : { ...result, forgetToken };

		// A key that has made its order gives it again, whatever is sent with it.
		if (keyPattern.test(input.key)) {
			const made = await withTenant(storeId, (tx) => orders.orderByKey(tx, hashToken(input.key)));
			if (made) return answer({ ok: true, order: made });
		}
		const wrong = invalid(input);
		if (wrong) return answer({ ok: false, ...wrong });

		try {
			return await withTenant(storeId, async (tx) => {
				const branch = await defaultBranch(tx);
				const known = accountId ? await lockAccount(tx, accountId) : true;
				if (!branch || !known) return answer({ ok: false, reason: 'empty' });
				// As a cart change does: what could not be added when the customer signed in.
				const forgetToken = !!accountId && !!token;
				if (accountId && token) await carts.mergeInto(tx, accountId, token, branch.id, now);
				return answer(await make(tx, shopper, input, branch), forgetToken);
			});
		} catch (error) {
			if (!(error instanceof OverLimit)) throw error;
			return answer({ ok: false, reason: 'too-many', retryAt: error.retryAt });
		}
	}

	return { placeOrder };
}
