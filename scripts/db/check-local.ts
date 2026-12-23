// Stops `db:reset` unless every database address points to this machine.
import { nonLocalProblem } from './local.ts';

const problem = nonLocalProblem(process.env);
if (problem) {
	console.error(`Refusing to reset: ${problem}`);
	process.exit(1);
}
