// What the three settings pages share. Each page asks for the owner itself.
import { error, fail, redirect, type RequestEvent } from '@sveltejs/kit';
import { z } from 'zod';
import { settingsLimits } from '#lib/domain/store-settings.ts';
import type { Actor } from '#lib/server/actor.ts';
import { textField } from '#lib/server/admin-form.ts';
import { withTenant } from '#lib/server/db/index.ts';
import {
	forgetStore,
	saveBrand,
	saveDelivery,
	saveStoreDetails
} from '#lib/server/modules/tenancy/index.ts';
import { storage } from '#lib/server/storage/index.ts';
import { saveFavicon, savePicture } from '#lib/server/storage/pictures.ts';

const number = z.coerce.number().int().positive();

/** The version the form showed, its own random id and its fields. */
async function readForm<Field extends string>(event: RequestEvent, fields: readonly Field[]) {
	const data = await event.request.formData();
	const version = number.safeParse(data.get('version'));
	const key = z.uuid().safeParse(data.get('key'));
	if (!version.success || !key.success) error(400);
	const values = Object.fromEntries(
		fields.map((field) => [
			field,
			// The database takes no NUL character.
			textField.parse(data.get(field)).replaceAll('\u0000', '').replaceAll('\r\n', '\n')
		])
	) as Record<Field, string>;
	return { data, version: version.data, key: key.data, values };
}

/** A new logo or favicon saved, one that is refused, "remove", or no change. */
async function picture(data: FormData, field: 'logo' | 'favicon', storeId: string, form: string) {
	const file = data.get(field);
	if (file instanceof File && file.size) {
		if (file.size > settingsLimits.pictureBytes) return { problem: 'picture-too-big' as const };
		const save = field === 'favicon' ? saveFavicon : savePicture;
		return save(storage, storeId, form, Buffer.from(await file.arrayBuffer()));
	}
	return data.has(`remove-${field}`) ? ('remove' as const) : undefined;
}

export async function submitBrand(event: RequestEvent, owner: Actor & { storeId: string }) {
	const { storeId } = owner;
	const form = await readForm(event, ['name', 'tagline', 'brandColor', 'accentColor']);
	const { data, version, key } = form;
	const values = data.has('standardColours')
		? { ...form.values, brandColor: '', accentColor: '' }
		: form.values;
	const logo = await picture(data, 'logo', storeId, key);
	const favicon = await picture(data, 'favicon', storeId, key);
	const pictures = {
		logo: typeof logo === 'object' && 'problem' in logo ? logo.problem : undefined,
		favicon: typeof favicon === 'object' && 'problem' in favicon ? favicon.problem : undefined
	};
	const failed = { values, key, version, pictures };
	// Nothing is saved while a file is refused.
	if (pictures.logo || pictures.favicon) return fail(400, { ...failed, problems: {} });
	const outcome = await withTenant(storeId, (tx) =>
		saveBrand(tx, owner, {
			version,
			values,
			logo: logo as Exclude<typeof logo, { problem: unknown }>,
			favicon: favicon as Exclude<typeof favicon, { problem: unknown }>
		})
	);
	if (outcome.status === 'done') {
		forgetStore(storeId);
		redirect(303, '/admin/settings/brand?saved');
	}
	return fail(outcome.status === 'invalid' ? 400 : 409, {
		...failed,
		changed: outcome.status === 'changed',
		problems: outcome.status === 'invalid' ? outcome.problems : {}
	});
}

export async function submitDelivery(event: RequestEvent, owner: Actor & { storeId: string }) {
	const { storeId } = owner;
	const { data, version, key, values } = await readForm(event, [
		'fee',
		'freeFrom',
		'deliveryText',
		'postcodes'
	]);
	const outcome = await withTenant(storeId, (tx) =>
		saveDelivery(tx, owner, { version, values, confirmed: data.has('confirmEmpty') })
	);
	if (outcome.status === 'done') redirect(303, '/admin/settings/delivery?saved');
	return fail(outcome.status === 'changed' ? 409 : 400, {
		values,
		key,
		version,
		changed: outcome.status === 'changed',
		confirm: outcome.status === 'confirm',
		problems: outcome.status === 'invalid' ? outcome.problems : {},
		faulty: outcome.status === 'invalid' ? outcome.faulty : []
	});
}

export async function submitStore(event: RequestEvent, owner: Actor & { storeId: string }) {
	const { storeId } = owner;
	const { version, key, values } = await readForm(event, [
		'legalName',
		'orgNumber',
		'contactEmail',
		'contactPhone',
		'contactAddress',
		'openingHours',
		'facebookUrl',
		'instagramUrl',
		'xUrl',
		'defaultLocale',
		'orderPrefix'
	]);
	const outcome = await withTenant(storeId, (tx) =>
		saveStoreDetails(tx, owner, { version, values })
	);
	if (outcome.status === 'done') {
		forgetStore(storeId);
		redirect(303, '/admin/settings/store?saved');
	}
	return fail(outcome.status === 'invalid' ? 400 : 409, {
		values,
		key,
		version,
		changed: outcome.status === 'changed',
		problems: outcome.status === 'invalid' ? outcome.problems : {}
	});
}
