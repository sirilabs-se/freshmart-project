// The database's own reason for a failed query. Drizzle wraps it as "Failed query: …" and puts
// the database's message, such as 'relation "tenants" does not exist', on `error.cause`.
export function databaseReason(error: unknown): string {
	const cause = error instanceof Error && error.cause instanceof Error ? error.cause : error;
	return cause instanceof Error ? cause.message : String(cause);
}
