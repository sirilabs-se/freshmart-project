// What the admin's forms share when they are read.
import { error } from '@sveltejs/kit';
import { z } from 'zod';

export const isId = (text: string) => z.uuid().safeParse(text).success;

/** A field that is not there is an empty one. */
export const textField = z.string().catch('');

/**
 * The random id of the form and, for something saved before, the version it showed. A new thing
 * gets the form's id as its own, so that sending the form twice makes one.
 */
export function formIdentity(data: FormData, id: string | null) {
	const key = textField.parse(data.get('key'));
	const version = z.coerce.number().int().positive().safeParse(data.get('version'));
	if (!isId(key) || (id && (!isId(id) || !version.success))) error(400);
	return { key, id: id ?? key, version: id ? version.data! : null };
}
