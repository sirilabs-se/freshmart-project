// An uploaded picture: what is accepted, and the two files made of it (docs/architecture.md,
// Uploads). The content is what counts, never the file's name or the type the browser says.
import { createHash } from 'node:crypto';
import sharp from 'sharp';
import { pictureLimits } from '#lib/domain/product-form.ts';
import type { Storage } from './local.ts';

/** The widths that are saved. A smaller picture is never enlarged. */
const widths = [400, 1200] as const;
/** The longest side a WebP file can have. */
const longestSide = 16_383;

/** An animated PNG: sharp reads its first frame only and does not say that there are more. */
const isAnimatedPng = (bytes: Buffer) => {
	const data = bytes.indexOf('IDAT');
	return bytes.subarray(0, data < 0 ? bytes.length : data).includes('acTL');
};

export type PictureProblem =
	| 'picture-type'
	| 'picture-broken'
	| 'picture-animated'
	| 'picture-too-big'
	| 'picture-too-many-pixels';

type Made = { files: [width: number, bytes: Buffer][] } | { problem: PictureProblem };

export async function makePictures(bytes: Buffer): Promise<Made> {
	if (bytes.length > pictureLimits.bytes) return { problem: 'picture-too-big' };
	// The limit on pixels is checked below, where it can be told apart from a broken file.
	const image = () => sharp(bytes, { limitInputPixels: false });
	const about = await image()
		.metadata()
		.catch(() => null);
	if (!about || !['jpeg', 'png', 'webp'].includes(about.format)) return { problem: 'picture-type' };
	if ((about.pages ?? 1) > 1 || (about.format === 'png' && isAnimatedPng(bytes)))
		return { problem: 'picture-animated' };
	// As it will be turned: the camera may say that the sides are the other way round.
	const turned = (about.orientation ?? 1) >= 5;
	const [width, height] = turned ? [about.height, about.width] : [about.width, about.height];
	// Only the width is scaled down, so a very tall picture stays too tall to write.
	const tall = height * Math.min(1, widths[1] / width) > longestSide;
	if (tall || width * height > pictureLimits.pixels) return { problem: 'picture-too-many-pixels' };
	try {
		const files = await Promise.all(
			widths.map(async (width): Promise<[number, Buffer]> => [
				width,
				// Turned as the camera says. Metadata, such as the place, is not written.
				await image().rotate().resize({ width, withoutEnlargement: true }).webp().toBuffer()
			])
		);
		return { files };
	} catch {
		return { problem: 'picture-broken' };
	}
}

/** The sizes of a favicon: the browser's tab, an iPhone's home screen and an Android one. */
const iconSizes = [32, 180, 192] as const;

/** The name of a saved file: the same upload gives the same one. */
const keyOf = (storeId: string, form: string, bytes: Buffer) =>
	`${storeId}/${createHash('sha256').update(form).update(bytes).digest('hex').slice(0, 32)}`;

/** A favicon: square, with the whole picture in it. */
export async function saveFavicon(
	storage: Storage,
	storeId: string,
	form: string,
	bytes: Buffer
): Promise<{ key: string } | { problem: PictureProblem }> {
	// The same checks as for any picture.
	const made = await makePictures(bytes);
	if ('problem' in made) return made;
	const key = keyOf(storeId, `favicon ${form}`, bytes);
	for (const size of iconSizes) {
		const clear = { r: 0, g: 0, b: 0, alpha: 0 };
		const image = sharp(bytes)
			.rotate()
			.resize({ width: size, height: size, fit: 'contain', background: clear });
		// An iPhone shows what is clear as black.
		if (size === 180) image.flatten({ background: { r: 255, g: 255, b: 255 } });
		await storage.save(`${key}-${size}.png`, await image.png().toBuffer());
	}
	return { key };
}

/**
 * Saves a store's picture and gives its key. `form` is the random id of the form it came with, so
 * that the same form sent twice gives the same name, and any other upload a new one.
 */
export async function savePicture(
	storage: Storage,
	storeId: string,
	form: string,
	bytes: Buffer
): Promise<{ key: string } | { problem: PictureProblem }> {
	const made = await makePictures(bytes);
	if ('problem' in made) return made;
	const key = keyOf(storeId, form, bytes);
	for (const [width, file] of made.files) await storage.save(`${key}-${width}.webp`, file);
	return { key };
}
