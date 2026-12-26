// What the two product form pages share: reading the form and saving it. Each page asks for the
// owner itself.
import { error, fail, redirect, type RequestEvent } from '@sveltejs/kit';
import { z } from 'zod';
import { pictureLimits, type ProductValues } from '#lib/domain/product-form.ts';
import type { Actor } from '#lib/server/actor.ts';
import { withTenant, type TenantTx } from '#lib/server/db/index.ts';
import {
	listCategories,
	previewPrice,
	saveProduct,
	type Intent
} from '#lib/server/modules/catalogue/index.ts';
import { storage } from '#lib/server/storage/index.ts';
import { savePicture } from '#lib/server/storage/pictures.ts';
import { defaultBranch } from '#lib/server/modules/tenancy/index.ts';

const clock = () => new Date();

export const isId = (text: string) => z.uuid().safeParse(text).success;

export async function branchOf(tx: TenantTx) {
	const branch = await defaultBranch(tx);
	if (!branch) error(404);
	return branch.id;
}

const text = z.string().catch('');
const valuesForm = z.object({
	name: text,
	slug: text,
	categoryId: text,
	type: text,
	description: text,
	storage: text,
	ingredients: text,
	originCountry: text,
	netQuantity: text,
	netUnit: text,
	vatClass: text,
	price: text,
	offerPrice: text,
	offerFrom: text,
	offerTo: text
});

function valuesOf(data: FormData): ProductValues {
	return {
		...valuesForm.parse(Object.fromEntries(data)),
		allergens: data.getAll('allergens').map(String),
		noAllergens: data.has('noAllergens'),
		isOrganic: data.has('isOrganic'),
		isFeatured: data.has('isFeatured'),
		isSingleIngredient: data.has('isSingleIngredient')
	};
}

/** What the form pages show beside the values. */
export async function editorData(
	owner: Actor & { storeId: string },
	id: string | null,
	values: ProductValues
) {
	const { storeId } = owner;
	return withTenant(storeId, async (tx) => {
		const categories = await listCategories(tx);
		return {
			categories: categories.map(({ id, name }) => ({ id, name })),
			preview: await previewPrice(tx, owner, await branchOf(tx), id, values, clock)
		};
	});
}

/** Saves the form and takes the step of the button that sent it. */
export async function submit(
	event: RequestEvent,
	owner: Actor & { storeId: string },
	intent: Intent,
	id: string | null
) {
	const { storeId } = owner;
	const data = await event.request.formData();
	const values = valuesOf(data);
	// A new product has its id from the start, in the form, so that sending it twice makes one.
	const key = text.parse(data.get('key'));
	const version = z.coerce.number().int().positive().safeParse(data.get('version'));
	const productId = id ?? key;
	if (!isId(productId) || !isId(key) || (id && !version.success)) error(400);

	// The file is saved before the row. If the row is not, the nightly job deletes the file.
	const file = data.get('picture');
	const picture =
		file instanceof File && file.size
			? file.size > pictureLimits.bytes
				? { problem: 'picture-too-big' as const }
				: await savePicture(storage, storeId, key, Buffer.from(await file.arrayBuffer()))
			: data.has('removePicture')
				? ('remove' as const)
				: undefined;

	const outcome = await withTenant(storeId, async (tx) =>
		saveProduct(tx, owner, {
			id: productId,
			version: id ? version.data! : null,
			values,
			intent,
			picture,
			branchId: await branchOf(tx),
			clock
		})
	);
	if (outcome.status === 'done') redirect(303, `/admin/products/${outcome.id}?saved=${intent}`);
	if (outcome.status === 'not-found') error(404);
	const { preview } = await editorData(owner, id, values);
	const invalid = outcome.status === 'invalid' ? outcome : null;
	return fail(invalid ? 400 : 409, {
		values,
		key,
		version: id ? version.data! : null,
		changed: !invalid,
		problems: invalid?.problems ?? {},
		missing: invalid?.missing ?? [],
		preview
	});
}
