// Whether the store delivers to a postcode, for the checkout page's script. A postcode is part of
// an address, so it is sent in the body, never in the address bar or a log of requests.
import { error, json } from '@sveltejs/kit';
import { normalizedPostcode } from '#lib/domain/account.ts';
import { withTenant } from '#lib/server/db/index.ts';
import { defaultBranch, deliversTo } from '#lib/server/modules/tenancy/index.ts';
import type { RequestHandler } from './$types';

// Endpoints do not inherit the layout's setting.
export const trailingSlash = 'ignore';

export const POST: RequestHandler = async ({ locals, request }) => {
	if (!locals.store) error(404);
	const typed = (await request.formData()).get('postcode');
	const postcode = typeof typed === 'string' ? normalizedPostcode(typed) : null;
	if (!postcode) error(400, 'Bad request');
	const delivers = await withTenant(locals.store.id, async (tx) => {
		const branch = await defaultBranch(tx);
		return !!branch && (await deliversTo(tx, branch.id, postcode));
	});
	return json({ delivers }, { headers: { 'cache-control': 'no-store' } });
};
