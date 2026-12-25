// npm run db:sample refuses a database that is not on this machine, before connecting.
import { spawnSync } from 'node:child_process';
import { describe, expect, it } from 'vitest';

const local = {
	DATABASE_ADMIN_URL: 'postgres://postgres:pw@localhost:5432/postgres',
	DATABASE_OWNER_URL: 'postgres://fm_owner:pw@localhost:5432/freshmart',
	DATABASE_APP_URL: 'postgres://fm_app:pw@localhost:5432/freshmart',
	DATABASE_PLATFORM_URL: 'postgres://fm_platform:pw@localhost:5432/freshmart'
};

function run(env: Record<string, string | undefined>) {
	const result = spawnSync(process.execPath, ['scripts/db/sample.ts'], {
		env: { PATH: process.env.PATH, ...env },
		encoding: 'utf8'
	});
	return { status: result.status, stderr: result.stderr.trim() };
}

describe('db:sample', () => {
	it('refuses a database that is not on this machine', () => {
		expect(
			run({ ...local, DATABASE_PLATFORM_URL: 'postgres://fm_platform:pw@db.example.com/x' })
		).toEqual({
			status: 1,
			stderr:
				'Refusing to add the sample stores: DATABASE_PLATFORM_URL points to db.example.com, not localhost or 127.0.0.1.'
		});
	});

	it('refuses a Neon address', () => {
		const address = 'postgres://fm_platform:pw@ep-a-1.eu-central-1.aws.neon.tech/freshmart';
		expect(run({ ...local, DATABASE_PLATFORM_URL: address }).status).toBe(1);
	});

	it('refuses when an address is missing', () => {
		expect(run({ ...local, DATABASE_APP_URL: undefined })).toEqual({
			status: 1,
			stderr:
				'Refusing to add the sample stores: DATABASE_APP_URL is not set. Copy .env.example to .env.'
		});
	});
});
