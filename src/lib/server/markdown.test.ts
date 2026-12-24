import { describe, expect, it } from 'vitest';
import { renderMarkdown } from './markdown.ts';

const hrefs = (html: string) => [...html.matchAll(/href="([^"]*)"/g)].map((match) => match[1]);

describe('renderMarkdown', () => {
	it('shows raw HTML as text', () => {
		const html = renderMarkdown(
			'<script>alert(1)</script>\n\nHi <img src=x onerror=alert(1)> <b>there</b>'
		);
		expect(html).not.toMatch(/<(script|img|b)\b/);
		expect(html).toContain('&lt;script&gt;');
	});

	it('makes no images', () => {
		const html = renderMarkdown('![a cat](https://evil.example/cat.png)\n\n![b][c]\n\n[c]: /x.png');
		expect(html).not.toContain('<img');
		expect(html).not.toContain('src=');
	});

	it('links only to web, mail and phone addresses and within the shop', () => {
		const good = [
			'https://a.example/x',
			'http://a.example',
			'mailto:a@a.example',
			'tel:+46846500400',
			'/returns',
			'#top',
			'contact'
		];
		expect(hrefs(renderMarkdown(good.map((url) => `[x](${url})`).join(' ')))).toEqual(good);

		const bad = [
			'[x](javascript:alert(1))',
			'[x](JAVASCRIPT:alert(1))',
			'[x](javascript&#58;alert(1))',
			'[x](vbscript:x)',
			'[x](data:text/html,hi)',
			'[x](file:///etc/passwd)',
			'[x](ftp://a.example)',
			'[x](//evil.example/)',
			'<javascript:alert(1)>',
			'[x][y]\n\n[y]: javascript:alert(1)'
		];
		for (const text of bad) expect(renderMarkdown(text), text).not.toContain('<a');
	});

	it('starts headings at h2 and keeps their order', () => {
		expect(renderMarkdown('# One\n\n## Two')).toBe('<h2>One</h2>\n<h3>Two</h3>\n');
		expect(renderMarkdown('## One\n\n### Two')).toBe('<h2>One</h2>\n<h3>Two</h3>\n');
		expect(renderMarkdown('### One')).toBe('<h2>One</h2>\n');
		expect(renderMarkdown('# a\n\n###### f')).toContain('<h6>f</h6>');
	});

	it('puts a table in a box of its own', () => {
		expect(renderMarkdown('| a |\n| - |\n| 1 |')).toMatch(/^<div tabindex="0"><table>/);
	});
});
