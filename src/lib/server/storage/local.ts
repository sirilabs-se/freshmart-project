// Files in a folder on this machine. A key is a path of plain names, such as `<store>/<name>.webp`.
import { mkdir, readdir, readFile, rename, rm, stat, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';

export type StoredFile = { key: string; modified: Date };

/** Where uploads are kept. `s3` comes with hosting (task 9.2). */
export type Storage = {
	save(key: string, bytes: Uint8Array): Promise<void>;
	/** Null when there is no such file, also for a key that is not one. */
	read(key: string): Promise<Uint8Array<ArrayBuffer> | null>;
	delete(key: string): Promise<void>;
	/** The files directly under `<folder>/`. */
	list(folder: string): Promise<StoredFile[]>;
};

/** No name starts with a dot, so `..` is never one. */
const name = /^[a-z0-9][a-z0-9._-]*$/;
const isKey = (key: string) => key.split('/').every((part) => name.test(part));
const notThere = (error: unknown) => (error as { code?: string }).code === 'ENOENT';

export function createLocalStorage(folder: string): Storage {
	const path = (key: string) => {
		if (!isKey(key)) throw new Error('not a storage key');
		return join(folder, key);
	};
	return {
		async save(key, bytes) {
			const file = path(key);
			await mkdir(dirname(file), { recursive: true });
			// Written beside it first, so that nobody reads half a file.
			await writeFile(`${file}.part`, bytes);
			await rename(`${file}.part`, file);
		},
		async read(key) {
			if (!isKey(key)) return null;
			try {
				return new Uint8Array(await readFile(join(folder, key)));
			} catch (error) {
				if (notThere(error)) return null;
				throw error;
			}
		},
		async delete(key) {
			await rm(path(key), { force: true });
		},
		async list(under) {
			let names: string[];
			try {
				names = await readdir(path(under));
			} catch (error) {
				if (notThere(error)) return [];
				throw error;
			}
			return Promise.all(
				names.map(async (file) => ({
					key: `${under}/${file}`,
					modified: (await stat(join(folder, under, file))).mtime
				}))
			);
		}
	};
}
