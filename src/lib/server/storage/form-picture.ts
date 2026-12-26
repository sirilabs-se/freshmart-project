// The picture of an admin form: a new file saved, one that is refused, "remove", or no change.
import { pictureLimits } from '#lib/domain/product-form.ts';
import { storage } from './index.ts';
import { savePicture } from './pictures.ts';

export async function formPicture(data: FormData, storeId: string, form: string) {
	// The file is saved before the row. If the row is not, the nightly job deletes the file.
	const file = data.get('picture');
	if (file instanceof File && file.size) {
		if (file.size > pictureLimits.bytes) return { problem: 'picture-too-big' as const };
		return savePicture(storage, storeId, form, Buffer.from(await file.arrayBuffer()));
	}
	return data.has('removePicture') ? ('remove' as const) : undefined;
}
