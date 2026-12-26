// What the two category form pages share. Each page asks for the owner itself.
import { error, fail, redirect, type RequestEvent } from '@sveltejs/kit';
import { formIdentity, textField } from '#lib/server/admin-form.ts';
import type { Actor } from '#lib/server/actor.ts';
import { withTenant } from '#lib/server/db/index.ts';
import { saveCategory } from '#lib/server/modules/catalogue/index.ts';
import { formPicture } from '#lib/server/storage/form-picture.ts';

export async function submitCategory(
	event: RequestEvent,
	owner: Actor & { storeId: string },
	id: string | null
) {
	const { storeId } = owner;
	const data = await event.request.formData();
	const identity = formIdentity(data, id);
	const values = {
		name: textField.parse(data.get('name')),
		slug: textField.parse(data.get('slug')),
		intro: textField.parse(data.get('intro'))
	};
	const picture = await formPicture(data, storeId, identity.key);
	const outcome = await withTenant(storeId, (tx) =>
		saveCategory(tx, owner, { id: identity.id, version: identity.version, values, picture })
	);
	if (outcome.status === 'done') redirect(303, `/admin/categories/${outcome.id}?saved`);
	if (outcome.status === 'not-found') error(404);
	const problems = outcome.status === 'invalid' ? outcome.problems : {};
	return fail(outcome.status === 'invalid' ? 400 : 409, {
		values,
		key: identity.key,
		version: identity.version,
		changed: outcome.status === 'changed',
		problems
	});
}
