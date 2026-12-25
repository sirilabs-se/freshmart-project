// Runs once before the browser tests: builds `freshmart_test` from nothing, as for the
// integration tests. Each test file adds its own stores as fm_platform.
import pg from 'pg';
import setUpDatabase from '../db/global-setup.ts';
import { testEnv } from '../db/env.ts';

export default async function setUp() {
	await setUpDatabase();
	// The app under test must not run its nightly job in the middle of the tests: mark the run
	// as made.
	const db = new pg.Client({ connectionString: testEnv.DATABASE_PLATFORM_URL });
	await db.connect();
	await db.query(
		`insert into job_runs (name, last_started_at, last_finished_at)
		values ('nightly', '2999-01-01', '2999-01-01')`
	);
	await db.end();
}
