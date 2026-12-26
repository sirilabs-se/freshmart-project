import { error, fail, redirect } from '@sveltejs/kit';
import { importLimits } from '#lib/domain/product-import.ts';
import { isId, textField } from '#lib/server/admin-form.ts';
import { withTenant } from '#lib/server/db/index.ts';
import {
	previewImport,
	readImport,
	runImport,
	type FileProblem
} from '#lib/server/modules/catalogue/index.ts';
import { branchOf } from '#lib/server/product-editor.ts';
import { requireOwner } from '#lib/server/require-account.ts';
import type { Actions, PageServerLoad } from './$types';

const clock = () => new Date();

export const load: PageServerLoad = async (event) => {
	const { storeId } = requireOwner(event);
	const id = event.url.searchParams.get('id');
	if (id === null) return { kept: null, gone: false };
	const kept = isId(id) ? await withTenant(storeId, (tx) => readImport(tx, id)) : null;
	if (!kept) return { kept: null, gone: true };
	const { preview, result } = kept;
	// The values stay on the server.
	return {
		gone: false,
		kept: {
			id: kept.id,
			result,
			created: preview.created.length,
			changed: preview.changed.length,
			unchanged: preview.unchanged,
			faulty: preview.faulty,
			faults: preview.faults,
			prices: preview.changed.flatMap(({ line, slug, price }) =>
				price ? [{ line, slug, ...price }] : []
			)
		}
	};
};

export const actions: Actions = {
	preview: async (event) => {
		const { storeId } = requireOwner(event);
		const file = (await event.request.formData()).get('file');
		if (!(file instanceof File) || !file.size)
			return fail(400, { refused: { problem: 'empty' } satisfies FileProblem });
		if (file.size > importLimits.bytes)
			return fail(400, { refused: { problem: 'too-big' } satisfies FileProblem });
		const bytes = new Uint8Array(await file.arrayBuffer());
		const outcome = await withTenant(storeId, async (tx) =>
			previewImport(tx, await branchOf(tx), bytes, clock)
		);
		if (outcome.status === 'ok') redirect(303, `/admin/products/import?id=${outcome.id}`);
		return fail(400, { refused: outcome });
	},
	run: async (event) => {
		const { storeId } = requireOwner(event);
		const id = textField.parse((await event.request.formData()).get('id'));
		if (!isId(id)) error(400);
		const result = await withTenant(storeId, async (tx) =>
			runImport(tx, await branchOf(tx), id, clock)
		);
		if (!result) error(404);
		redirect(303, `/admin/products/import?id=${id}`);
	}
};
