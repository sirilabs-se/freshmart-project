// What a visitor typed into the search field, made safe to search for and to show.
import { z } from 'zod';

const maxCharacters = 100;
const maxWords = 8;

const text = z
	.string()
	.transform((value) =>
		value
			// An "å" typed as two characters is the same as "å".
			.normalize('NFC')
			.replace(/\s+/g, ' ')
			// A NUL character stops PostgreSQL.
			.replace(/\p{Cc}/gu, '')
			.trim()
	)
	// By character, so that no character is cut in half.
	.transform((value) => Array.from(value).slice(0, maxCharacters).join('').trim())
	.catch('');

/** The cleaned text. Anything that is not text gives an empty one; nothing gives an error. */
export const cleanSearchText = (value: unknown): string => text.parse(value);

/** The words that are searched for. */
export const searchWords = (value: unknown): string[] =>
	cleanSearchText(value).split(' ').filter(Boolean).slice(0, maxWords);
