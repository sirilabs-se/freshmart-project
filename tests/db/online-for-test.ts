// `npm run online` for the test: the local database, and the app as the tests built it.
import { runOnline } from '../../scripts/online/run.ts';

const [path, store, port] = process.argv.slice(2);
process.exitCode = await runOnline({
	path: path,
	store: store,
	port: Number(port),
	hostProblem: () => undefined,
	build: false
});
