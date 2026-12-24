import { describe, expect, it } from 'vitest';
import { databaseReason } from './reason.ts';

describe('databaseReason', () => {
	it("gives the database's message from the cause, not Drizzle's wrapper", () => {
		const error = new Error('Failed query: insert into "tenants" …', {
			cause: new Error('relation "tenants" does not exist')
		});
		expect(databaseReason(error)).toBe('relation "tenants" does not exist');
	});

	it('gives the message of an error without a cause, and any other value as text', () => {
		expect(databaseReason(new Error('connect ECONNREFUSED'))).toBe('connect ECONNREFUSED');
		expect(databaseReason('plain text')).toBe('plain text');
	});
});
