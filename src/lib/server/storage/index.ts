// The app's storage for uploads. Now only a local folder.
import { STORAGE_DIR } from '$app/env/private';
import { createLocalStorage } from './local.ts';

export const storage = createLocalStorage(STORAGE_DIR);
