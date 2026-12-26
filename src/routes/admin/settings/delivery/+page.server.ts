import { randomUUID } from 'node:crypto';
import { textField } from '#lib/server/admin-form.ts';
import { withTenant } from '#lib/server/db/index.ts';
import { deliverySettings } from '#lib/server/modules/tenancy/index.ts';
import { requireOwner } from '#lib/server/require-account.ts';
import { submitDelivery } from '#lib/server/settings-editor.ts';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = async (event) => {
	const { storeId } = requireOwner(event);
	return {
		...(await withTenant(storeId, (tx) => deliverySettings(tx))),
		key: randomUUID(),
		saved: event.url.searchParams.has('saved')
	};
};

export const actions: Actions = {
	save: (event) => {
		const { storeId } = requireOwner(event);
		return submitDelivery(event, storeId);
	},
	// Without JavaScript: the answer for a postcode, from what is typed.
	test: async (event) => {
		requireOwner(event);
		const data = await event.request.formData();
		const values = {
			fee: textField.parse(data.get('fee')),
			freeFrom: textField.parse(data.get('freeFrom')),
			deliveryText: textField.parse(data.get('deliveryText')),
			postcodes: textField.parse(data.get('postcodes'))
		};
		return {
			values,
			postcode: textField.parse(data.get('postcode')),
			version: Number(textField.parse(data.get('version'))),
			tested: true
		};
	}
};
