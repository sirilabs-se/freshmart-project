// Runs once before the browser tests: builds `freshmart_test` from nothing, as for the
// integration tests. Each test file adds its own stores as fm_platform.
export { default } from '../db/global-setup.ts';
