// "Deliver to" in the header: the saved addresses, fetched when its dialog opens, and the choice of
// one, or of a new one, as the default. Addresses are in bodies only, never in the address bar.
import { error, json, type RequestEvent } from '@sveltejs/kit';
import { addressProblems } from '#lib/domain/account.ts';
import { addressForm, uuidOrNull } from '#lib/server/account-input.ts';
import { withTenant } from '#lib/server/db/index.ts';
import {
	addDefaultAddress,
	findAddress,
	listAddresses,
	makeDefault
} from '#lib/server/modules/accounts/index.ts';
import { defaultBranch, deliversTo } from '#lib/server/modules/tenancy/index.ts';
import type { RequestHandler } from './$types';

// Endpoints do not inherit the layout's setting.
export const trailingSlash = 'ignore';

const headers = { 'cache-control': 'no-store', 'x-robots-tag': 'noindex' };

/** The session's account, or null: the dialog then says that it is signed out. */
function signedIn({ locals }: RequestEvent) {
	if (!locals.store) error(404);
	return locals.account ? { storeId: locals.store.id, id: locals.account.id } : null;
}

const answer = (body: object, status = 200) => json(body, { status, headers });
const signedOut = () => answer({ problem: 'signed-out' }, 401);

export const GET: RequestHandler = async (event) => {
	const account = signedIn(event);
	if (!account) return signedOut();
	const addresses = await withTenant(account.storeId, async (tx) => {
		const branch = await defaultBranch(tx);
		const found = [];
		// At most 20.
		for (const address of await listAddresses(tx, account.id)) {
			const delivers = !!branch && (await deliversTo(tx, branch.id, address.postcode));
			found.push({ ...address, delivers });
		}
		return found;
	});
	return answer({ addresses });
};

export const POST: RequestHandler = async (event) => {
	const account = signedIn(event);
	if (!account) return signedOut();
	const input = addressForm.parse(Object.fromEntries(await event.request.formData()));
	const { storeId, id: accountId } = account;

	// With an id a saved address is chosen; without one the fields are a new one.
	if (input.id) {
		const id = uuidOrNull(input.id);
		const chosen =
			id &&
			(await withTenant(storeId, async (tx) =>
				(await makeDefault(tx, accountId, id)) ? findAddress(tx, accountId, id) : null
			));
		return chosen ? answer({ address: chosen }) : answer({ problem: 'gone' }, 404);
	}

	const problems = addressProblems(input);
	if (Object.keys(problems).length) return answer({ problems }, 400);
	const added = await withTenant(storeId, async (tx) => {
		const result = await addDefaultAddress(tx, accountId, input);
		return typeof result === 'string' ? result : findAddress(tx, accountId, result.id);
	});
	if (added === 'full') return answer({ problem: 'full' }, 409);
	// The account is gone, and with it the session.
	if (added === 'gone' || !added) return signedOut();
	return answer({ address: added });
};
