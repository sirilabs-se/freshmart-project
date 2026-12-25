import { describe, expect, it } from 'vitest';
import { nonLocalProblem } from './local.ts';

const local = {
	DATABASE_ADMIN_URL: 'postgres://postgres:pw@localhost:5432/postgres',
	DATABASE_OWNER_URL: 'postgres://fm_owner:pw@127.0.0.1:5432/freshmart',
	DATABASE_APP_URL: 'postgres://fm_app:pw@localhost/freshmart',
	DATABASE_PLATFORM_URL: 'postgres://fm_platform:pw@localhost/freshmart'
};

describe('nonLocalProblem', () => {
	it('accepts addresses on localhost and 127.0.0.1', () => {
		expect(nonLocalProblem(local)).toBeUndefined();
	});

	it('refuses an address on another host', () => {
		const env = { ...local, DATABASE_APP_URL: 'postgres://fm_app:pw@db.example.com/freshmart' };
		expect(nonLocalProblem(env)).toBe(
			'DATABASE_APP_URL points to db.example.com, not localhost or 127.0.0.1.'
		);
	});

	it('refuses a host that only starts with localhost', () => {
		const env = { ...local, DATABASE_OWNER_URL: 'postgres://fm_owner:pw@localhost.example.com/x' };
		expect(nonLocalProblem(env)).toMatch(/^DATABASE_OWNER_URL points to localhost\.example\.com/);
	});

	it('refuses a Neon address, so db:reset never touches it', () => {
		const address = 'postgres://fm_owner:pw@ep-a-1.eu-central-1.aws.neon.tech/freshmart';
		expect(nonLocalProblem({ ...local, DATABASE_OWNER_URL: address })).toMatch(/neon\.tech/);
	});

	it('refuses a missing address', () => {
		const env = { ...local, DATABASE_ADMIN_URL: undefined };
		expect(nonLocalProblem(env)).toBe('DATABASE_ADMIN_URL is not set. Copy .env.example to .env.');
	});
});
