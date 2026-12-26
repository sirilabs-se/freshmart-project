import { randomUUID } from 'node:crypto';
import { error, type RequestEvent } from '@sveltejs/kit';
import { withTenant } from '#lib/server/db/index.ts';
import { adminProduct, type Intent } from '#lib/server/modules/catalogue/index.ts';
import { branchOf, editorData, isId, submit } from '#lib/server/product-editor.ts';
import { requireOwner } from '#lib/server/require-account.ts';
import { imageUrl } from '#lib/server/storage/image-url.ts';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = async (event) => {
	const owner = requireOwner(event);
	const { storeId } = owner;
	const id = event.params.id;
	if (!isId(id)) error(404);
	const product = await withTenant(storeId, async (tx) =>
		adminProduct(tx, await branchOf(tx), id, () => new Date())
	);
	if (!product) error(404);
	const { imageKey, ...shown } = product;
	return {
		...(await editorData(owner, id, product.values)),
		product: { ...shown, image: imageUrl(imageKey) },
		key: randomUUID(),
		saved: event.url.searchParams.get('saved')
	};
};

const act = (intent: Intent) => (event: RequestEvent) => {
	const owner = requireOwner(event);
	const id = event.params.id!;
	if (!isId(id)) error(404);
	return submit(event, owner, intent, id);
};

export const actions: Actions = {
	save: act('save'),
	publish: act('publish'),
	archive: act('archive'),
	restore: act('restore')
};
