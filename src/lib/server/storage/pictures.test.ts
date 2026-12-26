// Uploaded pictures: what is refused, what is written, and what may be read and deleted.
import { mkdtemp, rm, utimes } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import sharp from 'sharp';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { deleteUnusedPictures } from './clean-up.ts';
import { imageUrl } from './image-url.ts';
import { createLocalStorage, type Storage } from './local.ts';
import { makePictures, savePicture } from './pictures.ts';

let folder: string;
let storage: Storage;
beforeAll(async () => {
	folder = await mkdtemp(join(tmpdir(), 'pictures-'));
	storage = createLocalStorage(folder);
});
afterAll(() => rm(folder, { recursive: true, force: true }));

const store = '0190a000-0000-7000-8000-000000000001';
const blank = (width: number, height: number) =>
	sharp({ create: { width, height, channels: 3, background: '#336633' } });

describe('makePictures', () => {
	it('turns a phone photo the right way up and drops where it was taken', async () => {
		const photo = await blank(1600, 800)
			.jpeg()
			.withExif({ IFD3: { GPSLatitudeRef: 'N', GPSLatitude: '59/1 20/1 0/1' } })
			.withMetadata({ orientation: 6 })
			.toBuffer();
		expect((await sharp(photo).metadata()).exif).toBeDefined();

		const made = await makePictures(photo);
		if (!('files' in made)) throw new Error(made.problem);
		const about = await Promise.all(made.files.map(([, file]) => sharp(file).metadata()));
		// Turned: it is now higher than wide.
		expect(about.map((a) => [a.format, a.width, a.height])).toEqual([
			['webp', 400, 800],
			['webp', 800, 1600]
		]);
		for (const file of about) {
			expect(file.exif).toBeUndefined();
			expect(file.orientation).toBeUndefined();
		}
	});

	it('never enlarges', async () => {
		const made = await makePictures(await blank(300, 200).png().toBuffer());
		if (!('files' in made)) throw new Error(made.problem);
		for (const [, file] of made.files) expect((await sharp(file).metadata()).width).toBe(300);
	});

	it('refuses what is not a whole, still picture within the limits', async () => {
		const jpeg = await blank(800, 800).jpeg().toBuffer();
		const frames = await sharp(
			[await blank(10, 10).png().toBuffer(), await blank(10, 10).negate().png().toBuffer()],
			{ join: { animated: true } }
		)
			.webp()
			.toBuffer();
		const cases: [Buffer, string][] = [
			[
				Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="9" height="9"/>'),
				'picture-type'
			],
			[Buffer.from('only text, named photo.jpg'), 'picture-type'],
			[await blank(10, 10).gif().toBuffer(), 'picture-type'],
			[jpeg.subarray(0, jpeg.length / 2), 'picture-broken'],
			[frames, 'picture-animated'],
			[await blank(8000, 6300).png().toBuffer(), 'picture-too-many-pixels'],
			// Too tall for a WebP file, though not many pixels.
			[await blank(300, 30_000).png().toBuffer(), 'picture-too-many-pixels'],
			[Buffer.alloc(10 * 1024 * 1024 + 1), 'picture-too-big']
		];
		for (const [bytes, problem] of cases)
			expect(await makePictures(bytes), problem).toEqual({ problem });
	});
});

describe('storage', () => {
	it('gives a form sent twice one name, and another upload another', async () => {
		const bytes = await blank(20, 20).png().toBuffer();
		const first = await savePicture(storage, store, 'form-1', bytes);
		expect(await savePicture(storage, store, 'form-1', bytes)).toEqual(first);
		expect(await savePicture(storage, store, 'form-2', bytes)).not.toEqual(first);
		if (!('key' in first)) throw new Error(first.problem);
		expect(imageUrl(first.key)).toMatch(/^\/media\/[0-9a-f]{32}-1200\.webp$/);
		expect(await storage.read(`${first.key}-400.webp`)).not.toBeNull();
	});

	it('reads nothing for a key that leaves the folder', async () => {
		expect(await storage.read('../package.json')).toBeNull();
		expect(await storage.read(`${store}/../../secret`)).toBeNull();
		await expect(storage.delete('../x')).rejects.toThrow();
	});

	it('deletes only unused pictures that are over a day old', async () => {
		const other = '0190a000-0000-7000-8000-000000000002';
		const bytes = new Uint8Array([1]);
		const key = (name: string) => `${other}/${name.repeat(32)}`;
		const files = [
			`${key('a')}-400.webp`,
			`${key('b')}-400.webp`,
			`${key('b')}-1200.webp`,
			`${other}/note.txt`
		];
		const now = new Date();
		const old = new Date(now.getTime() - 25 * 60 * 60 * 1000);
		for (const file of files) {
			await storage.save(file, bytes);
			await utimes(join(folder, file), old, old);
		}
		await storage.save(`${key('c')}-400.webp`, bytes);
		await deleteUnusedPictures(storage, other, () => Promise.resolve(new Set([key('a')])), now);
		expect((await storage.list(other)).map((file) => file.key).sort()).toEqual(
			[`${key('a')}-400.webp`, `${key('c')}-400.webp`, `${other}/note.txt`].sort()
		);
	});
});
