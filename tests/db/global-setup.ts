// Runs once before the integration tests: builds `freshmart_test` from nothing.
import { nonLocalProblem } from '../../scripts/db/local.ts';
import { migrateDatabase } from '../../scripts/db/migrate.ts';
import { connectAdmin, setupDatabase } from '../../scripts/db/setup.ts';
import { testDatabase, testEnv } from './env.ts';

export default async function setup() {
	const problem = nonLocalProblem(testEnv);
	if (problem) throw new Error(`Refusing to run the integration tests: ${problem}`);

	const admin = await connectAdmin(testEnv, 2);
	try {
		await admin.query(
			`drop database if exists ${admin.escapeIdentifier(testDatabase)} with (force)`
		);
	} finally {
		await admin.end();
	}

	await setupDatabase(testEnv, () => {});
	await migrateDatabase(testEnv.DATABASE_OWNER_URL!);
}
