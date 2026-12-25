// What is written to the log about an error that nobody expected. A message can quote the input,
// and a failed query's holds its parameters: emails, password hashes and link tokens. So no
// message of an error is written, only the database's own reason for a failed query.

type Failure = Error & { code?: unknown; severity?: unknown };

/** PostgreSQL's errors with these codes quote the value that was wrong. */
const quotesValues = (code: string) => code.startsWith('22');

const plainCode = (code: unknown) =>
	typeof code === 'string' && /^\w{1,40}$/.test(code) ? code : null;

/**
 * The stack without the message above it, which may itself have lines that look like frames.
 * Nothing if the message cannot be found, so that none of it slips through.
 */
function frames({ stack, message }: Error): string[] {
	const at = stack?.indexOf(message) ?? -1;
	if (!stack || at < 0) return [];
	return stack
		.slice(at + message.length)
		.split('\n')
		.filter((line) => /^\s+at /.test(line));
}

/** The error and its causes: name, code, the database's reason and the stack frames. */
export function describeError(error: unknown): string {
	const lines: string[] = [];
	let current = error;
	for (let depth = 0; current instanceof Error && depth < 5; depth++) {
		const { name, message, code, severity } = current as Failure;
		const found = plainCode(code);
		// Only PostgreSQL's errors have a severity. Its "detail" is never written.
		const reason = severity && found && !quotesValues(found) ? message : null;
		lines.push(
			`${depth ? 'Caused by: ' : ''}${name}${found ? ` [${found}]` : ''}${reason ? `: ${reason}` : ''}`,
			...frames(current)
		);
		current = current.cause;
	}
	return lines.length ? lines.join('\n') : 'A value that is not an error was thrown';
}

/** A short code for any error: of a database, its code, never its message. */
export function errorCode(error: unknown): string {
	const { code, cause } = error as { code?: unknown; cause?: { code?: unknown } };
	return plainCode(cause?.code ?? code) ?? 'error';
}
