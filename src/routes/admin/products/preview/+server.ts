// What the product form says about a price while it is typed. prices.ts cannot run in a browser.
import { json } from '@sveltejs/kit';
import { z } from 'zod';
import { withTenant } from '#lib/server/db/index.ts';
import { previewPrice } from '#lib/server/modules/catalogue/index.ts';
import { branchOf, isId } from '#lib/server/product-editor.ts';
import { requireOwner } from '#lib/server/require-account.ts';
import type { RequestHandler } from './$types';

const text = z.string().max(20).catch('');
const query = z.object({
	price: text,
	offerPrice: text,
	offerFrom: text,
	offerTo: text,
	netQuantity: text,
	netUnit: text
});

export const GET: RequestHandler = async (event) => {
	const owner = requireOwner(event);
	const values = query.parse(Object.fromEntries(event.url.searchParams));
	const id = event.url.searchParams.get('id') ?? '';
	const preview = await withTenant(owner.storeId, async (tx) =>
		previewPrice(tx, owner, await branchOf(tx), isId(id) ? id : null, values, () => new Date())
	);
	return json(preview, { headers: { 'cache-control': 'no-store' } });
};
