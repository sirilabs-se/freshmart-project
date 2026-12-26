import { describe, expect, it } from 'vitest';
import { bodyOf } from './page-editor.ts';

describe("a page's text", () => {
	it('has no NUL character and one kind of line break', () => {
		const data = new FormData();
		data.set('body', 'a\u0000b\r\nc');
		expect(bodyOf(data)).toBe('ab\nc');
	});
});
