import { describe, expect, it } from 'vitest';
import { oneLine, render, type MessageStore } from './templates.ts';

const store: MessageStore = {
	name: 'Åke & "Söner" <b>',
	contactEmail: null,
	brandColor: null,
	accentColor: null
};
const payload = { link: 'https://shop.example/verify?a=1&b="2"' };

describe('render', () => {
	it.each([
		['sv', 'Bekräfta din e-postadress hos', 'Bekräfta din adress'],
		['en', 'Confirm your address at', 'Confirm your address']
	] as const)('writes the message in %s', (locale, subject, label) => {
		const written = render('confirm-address', payload, locale, store);
		expect(written.subject).toBe(`${subject} ${store.name}`);
		expect(written.text).toContain(`${label}: ${payload.link}`);
		expect(written.html).toContain(`<html lang="${locale}">`);
		expect(written.html).toContain(label);
	});

	it('escapes every value in the HTML', () => {
		const { html } = render('confirm-address', payload, 'en', store);
		expect(html).toContain('Åke &amp; &quot;Söner&quot; &lt;b&gt;');
		expect(html).not.toContain('<b>');
		expect(html).toContain('href="https://shop.example/verify?a=1&amp;b=&quot;2&quot;"');
	});

	it("uses the store's colour", () => {
		const own = render('confirm-address', payload, 'en', { ...store, brandColor: '#7a2e1d' });
		expect(own.html).toContain('color: #');
		expect(own.html).not.toBe(render('confirm-address', payload, 'en', store).html);
	});

	it("keeps a store's name on one line", () => {
		const written = render('confirm-address', payload, 'en', {
			...store,
			name: 'Shop\r\nBcc: other@example.com\u2028x'
		});
		expect(written.subject).toBe('Confirm your address at Shop Bcc: other@example.com x');
		expect(oneLine('a\u0000b\tc')).toBe('a b c');
	});

	it('refuses a payload that is not right, and an unknown template', () => {
		for (const wrong of [{}, { link: 'javascript:alert(1)' }, { ...payload, more: 1 }])
			expect(() => render('confirm-address', wrong, 'en', store)).toThrow();
		expect(() => render('nothing', payload, 'en', store)).toThrow('Unknown template');
	});
});
