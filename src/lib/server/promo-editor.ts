// What the two promo code form pages share. Each page asks for the owner itself.
import { error, fail, redirect, type RequestEvent } from '@sveltejs/kit';
import { formIdentity, textField } from '#lib/server/admin-form.ts';
import type { Actor } from '#lib/server/actor.ts';
import { withTenant } from '#lib/server/db/index.ts';
import { savePromoCode } from '#lib/server/modules/ordering/index.ts';

export async function submitPromo(
	event: RequestEvent,
	owner: Actor & { storeId: string },
	id: string | null
) {
	const { storeId } = owner;
	const data = await event.request.formData();
	const identity = formIdentity(data, id);
	const values = {
		code: textField.parse(data.get('code')),
		percent: textField.parse(data.get('percent')),
		firstDay: textField.parse(data.get('firstDay')),
		lastDay: textField.parse(data.get('lastDay')),
		firstOrderOnly: data.has('firstOrderOnly'),
		isActive: data.has('isActive')
	};
	const outcome = await withTenant(storeId, (tx) =>
		savePromoCode(tx, owner, {
			id: identity.id,
			version: identity.version,
			values,
			confirmed: data.has('confirmed')
		})
	);
	if (outcome.status === 'done') redirect(303, `/admin/promo-codes/${outcome.id}?saved`);
	if (outcome.status === 'not-found') error(404);
	return fail(outcome.status === 'invalid' ? 400 : 409, {
		values,
		key: identity.key,
		version: identity.version,
		changed: outcome.status === 'changed',
		used: outcome.status === 'used',
		confirm: outcome.status === 'confirm',
		problems: outcome.status === 'invalid' ? outcome.problems : {}
	});
}
