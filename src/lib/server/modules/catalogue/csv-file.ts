// Reads an uploaded CSV file into rows of the import's columns.
import { parse } from 'csv-parse/sync';
import {
	importColumns,
	importLimits,
	type ImportColumn,
	type ImportRow
} from '#lib/domain/product-import.ts';

export type FileProblem =
	| { problem: 'too-big' | 'empty' | 'not-utf8' | 'binary' | 'no-slug' | 'too-many-rows' }
	| { problem: 'malformed'; line: number }
	| { problem: 'columns'; names: string };

/** Excel in Swedish writes semicolons; the header line tells which it is. */
function delimiterOf(text: string) {
	const header = text.slice(0, text.indexOf('\n') >>> 0).replace(/"[^"]*"/g, '');
	const count = (mark: string) => header.split(mark).length;
	return count(';') > count(',') ? ';' : ',';
}

export function readCsv(
	bytes: Uint8Array
): { rows: { line: number; cells: ImportRow; extraCells: boolean }[] } | FileProblem {
	if (bytes.length > importLimits.bytes) return { problem: 'too-big' };
	let text: string;
	try {
		// Takes the byte order mark away.
		text = new TextDecoder('utf-8', { fatal: true }).decode(bytes);
	} catch {
		return { problem: 'not-utf8' };
	}
	if (text.includes('\u0000')) return { problem: 'binary' };
	if (!text.trim()) return { problem: 'empty' };

	let records: string[][];
	try {
		records = parse(text, { delimiter: delimiterOf(text), relax_column_count: true });
	} catch (error) {
		return { problem: 'malformed', line: (error as { lines?: number }).lines ?? 1 };
	}
	const header = records[0].map((name) => name.trim().toLowerCase());
	// A column that is misspelled would change nothing without saying so.
	const wrong = header.filter(
		(name, i) =>
			name && (!(importColumns as readonly string[]).includes(name) || header.indexOf(name) !== i)
	);
	if (!header.includes('slug')) return { problem: 'no-slug' };
	if (wrong.length) return { problem: 'columns', names: wrong.join(', ') };

	// The number is the row's in a spreadsheet: the header is row 1.
	const rows = records
		.slice(1)
		.map((record, i) => ({ line: i + 2, record }))
		.filter(({ record }) => record.some((cell) => cell.trim()))
		.map(({ line, record }) => ({
			line,
			// Such as a comma in a price, which moves the cells after it.
			extraCells: record.length > header.length,
			cells: Object.fromEntries(
				header.flatMap((name, i) => (name ? [[name as ImportColumn, record[i] ?? '']] : []))
			)
		}));
	if (!rows.length) return { problem: 'empty' };
	if (rows.length > importLimits.rows) return { problem: 'too-many-rows' };
	return { rows };
}
