import { describe, expect, it } from 'vitest';
import {
	contentLocales,
	contentSlugs,
	marksIn,
	maxPageLength,
	pageLength
} from '#lib/domain/content-pages.ts';
import { pageDraft } from './page-drafts.ts';

describe('pageDraft', () => {
	it('names the store and marks what must be filled in, in both languages', () => {
		for (const slug of contentSlugs)
			for (const locale of contentLocales) {
				const draft = pageDraft(slug, locale, 'Åkes Livs');
				expect(marksIn(draft).length, `${slug} ${locale}`).toBeGreaterThan(0);
				expect(pageLength(draft)).toBeLessThan(maxPageLength);
				// Every mark is whole, so none slips through.
				expect(draft.replace(/\[\[[^[\]]*\]\]/g, '')).not.toContain('[[');
			}
		expect(pageDraft('terms', 'sv', 'Åkes Livs')).toContain('Åkes Livs drivs av');
		expect(pageDraft('returns', 'en', 'Åkes Livs')).toContain('[[return address]]');
	});
});
