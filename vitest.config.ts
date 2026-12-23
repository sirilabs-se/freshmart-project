import { defineConfig } from 'vitest/config';

export default defineConfig({
	test: {
		projects: [
			{
				test: {
					name: 'unit',
					include: ['src/**/*.test.ts', 'scripts/**/*.test.ts'],
					exclude: ['**/*.db.test.ts']
				}
			},
			{
				test: {
					name: 'db',
					include: ['src/**/*.db.test.ts', 'scripts/**/*.db.test.ts'],
					globalSetup: ['tests/db/global-setup.ts'],
					// One database for all files: run them one after another.
					fileParallelism: false
				}
			}
		]
	}
});
