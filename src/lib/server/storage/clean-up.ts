// Deletes a store's pictures that nothing uses, such as one of a save that failed.
import { unusedPictureKeptMs } from '#lib/domain/retention.ts';
import type { Storage } from './local.ts';

/** Only these are ever deleted. */
const picture = /^([0-9a-f-]{36}\/[0-9a-f]{32})-((400|1200)\.webp|(32|180|192)\.png)(\.part)?$/;

export async function deleteUnusedPictures(
	storage: Storage,
	storeId: string,
	used: () => Promise<Set<string>>,
	now: Date
) {
	const old = (await storage.list(storeId)).filter(
		(file) => now.getTime() - file.modified.getTime() > unusedPictureKeptMs
	);
	if (!old.length) return;
	// Read after the files, so that a picture saved in between is not missed.
	const keys = await used();
	for (const { key } of old) {
		const found = picture.exec(key);
		if (found && !keys.has(found[1])) await storage.delete(key);
	}
}
