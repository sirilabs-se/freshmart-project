import { randomUUID } from 'node:crypto';
import { editorData, submit } from '#lib/server/product-editor.ts';
import { emptyValues } from '#lib/server/modules/catalogue/index.ts';
import { requireOwner } from '#lib/server/require-account.ts';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = async (event) => {
	const { storeId } = requireOwner(event);
	const data = await editorData(storeId, null, emptyValues);
	return { ...data, values: emptyValues, key: randomUUID() };
};

export const actions: Actions = {
	save: (event) => submit(event, requireOwner(event).storeId, 'save', null),
	publish: (event) => submit(event, requireOwner(event).storeId, 'publish', null)
};
