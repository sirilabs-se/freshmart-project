import { error, fail, redirect, type RequestEvent } from '@sveltejs/kit';
import { normalizedPostcode } from '#lib/domain/account.ts';
import { getLocale } from '#lib/paraglide/runtime.js';
import { uuidOrNull } from '#lib/server/account-input.ts';
import { cartToken, clearCartCookie } from '#lib/server/cart-cookie.ts';
import { cartView, currentCart } from '#lib/server/cart.ts';
import { checkoutForm, seenIn } from '#lib/server/checkout-input.ts';
import { withTenant } from '#lib/server/db/index.ts';
import { listAddresses, profileOf, type Address } from '#lib/server/modules/accounts/index.ts';
import { changeCart, placeOrder, reviewCart, textsOn } from '#lib/server/modules/ordering/index.ts';
import { defaultBranch, deliversTo } from '#lib/server/modules/tenancy/index.ts';
import { privateHeaders } from '#lib/server/require-account.ts';
import { newToken } from '#lib/server/tokens.ts';
import { visitOf } from '#lib/server/visit.ts';
import type { Actions, PageServerLoad } from './$types';

/** Null: there is no postcode to ask about. */
async function delivers(storeId: string, typed: string) {
	const postcode = normalizedPostcode(typed);
	if (!postcode) return null;
	return withTenant(storeId, async (tx) => {
		const branch = await defaultBranch(tx);
		return !!branch && (await deliversTo(tx, branch.id, postcode));
	});
}

const fieldsOf = (address: Address) => ({
	street: address.street,
	details: address.details ?? '',
	postcode: address.postcode,
	city: address.city
});

export const load: PageServerLoad = async (event) => {
	const store = event.locals.store;
	if (!store) error(404);
	event.setHeaders(privateHeaders);
	const accountId = event.locals.account?.id;
	const { profile, addresses } = accountId
		? await withTenant(store.id, async (tx) => ({
				profile: await profileOf(tx, accountId),
				addresses: await listAddresses(tx, accountId)
			}))
		: { profile: null, addresses: [] };
	const chosen = addresses.find((address) => address.isDefault) ?? addresses[0];
	const initial = {
		name: [profile?.firstName, profile?.lastName].filter(Boolean).join(' '),
		email: profile?.email ?? '',
		phone: profile?.phone ?? '',
		...(chosen ? fieldsOf(chosen) : { street: '', details: '', postcode: '', city: '' }),
		note: '',
		save: false,
		label: '',
		saved: chosen?.id ?? ''
	};
	return {
		// Made when the page is opened: one order for each, however often it is sent.
		key: newToken(),
		current: await currentCart(event),
		initial,
		addresses,
		signedIn: !!accountId,
		texts: textsOn,
		delivers: await delivers(store.id, initial.postcode)
	};
};

/** The form as it was sent. */
async function read(event: RequestEvent) {
	if (!event.locals.store) error(404);
	const form = checkoutForm.parse(Object.fromEntries(await event.request.formData()));
	const seen = seenIn(form.seen);
	if (!seen) error(400, 'Bad request');
	return { form, seen };
}

/**
 * The page again, with everything typed kept: the cart as it is now, and how it differs from what
 * was sent as seen, so that nothing new is ever shown without being listed.
 */
async function again(event: RequestEvent, { form, seen }: Awaited<ReturnType<typeof read>>) {
	const storeId = event.locals.store!.id;
	const who = {
		accountId: event.locals.account?.id ?? null,
		token: cartToken(event.cookies)
	};
	const { cart, changes } = await reviewCart(storeId, who, seen, new Date());
	const { key, name, email, phone, street, details, postcode, city, note, saved } = form;
	const { save, label } = form;
	return {
		key,
		values: { name, email, phone, street, details, postcode, city, note, saved, save, label },
		cart: cartView(cart, Date.now()),
		changes,
		delivers: await delivers(storeId, postcode)
	};
}

export const actions: Actions = {
	order: async (event) => {
		const sent = await read(event);
		const { form, seen } = sent;
		const visit = visitOf(event);
		const accountId = event.locals.account?.id ?? null;
		const result = await placeOrder(
			{ ...visit, accountId, token: cartToken(event.cookies) },
			{ ...form, locale: getLocale(), seen, origin: visit.origin }
		);
		if (result.forgetToken) clearCartCookie(event.cookies, event.url);
		if (result.ok) redirect(303, `/o/${result.linkToken}?placed=1`);

		const page = await again(event, sent);
		// The page's own comparison comes from the reading that it shows.
		const refusal =
			result.reason === 'too-many'
				? { reason: result.reason, retryAt: result.retryAt }
				: result.reason === 'invalid'
					? { reason: result.reason, problems: result.problems }
					: { reason: result.reason };
		const status = result.reason === 'too-many' ? 429 : result.reason === 'invalid' ? 400 : 409;
		return fail(status, { ...page, refusal });
	},

	// Without JavaScript: does the store deliver to the postcode?
	check: async (event) => ({ ...(await again(event, await read(event))), refusal: undefined }),

	// Without JavaScript: the fields of a saved address.
	address: async (event) => {
		const sent = await read(event);
		const accountId = event.locals.account?.id;
		const id = uuidOrNull(sent.form.saved);
		if (accountId && id) {
			const addresses = await withTenant(event.locals.store!.id, (tx) =>
				listAddresses(tx, accountId)
			);
			const chosen = addresses.find((address) => address.id === id);
			if (chosen) Object.assign(sent.form, fieldsOf(chosen));
		}
		return { ...(await again(event, sent)), refusal: undefined };
	},

	// A product that ran out is taken out here, so that nothing typed is lost.
	remove: async (event) => {
		const sent = await read(event);
		const productId = uuidOrNull(sent.form.remove) ?? error(400, 'Bad request');
		const visit = visitOf(event);
		const accountId = event.locals.account?.id ?? null;
		const result = await changeCart(
			{ ...visit, accountId, token: cartToken(event.cookies) },
			{ kind: 'remove', productId }
		);
		if (result.forgetToken) clearCartCookie(event.cookies, event.url);
		return { ...(await again(event, sent)), refusal: undefined };
	}
};
