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

describe('the order email', () => {
	const order = {
		link: 'https://shop.example/o/token',
		returnsLink: 'https://shop.example/returns',
		number: 'FM000001',
		items: [{ name: 'Apples <i>', sizeText: '1 kg', quantity: 2, totalOre: 4000 }],
		subtotalOre: 4000,
		discountOre: 400,
		promoCode: 'SAVE10',
		deliveryOre: 4900,
		totalOre: 8500,
		vatLines: [{ percent: 6, amountOre: 3600, vatOre: 204 }],
		name: 'Test Testsson',
		street: 'Testgatan 1',
		details: null,
		postcode: '12345',
		city: 'Stad',
		note: '<script>x</script>\nSecond line',
		deliveryText: 'We deliver on weekdays.',
		seller: {
			legalName: 'Shop AB',
			orgNumber: '556000-0000',
			email: 'hello@shop.example',
			phone: null,
			address: null
		}
	};

	it.each([
		['sv', ['Totalt: 85,00\u00a0kr', 'varav moms 6 %', 'Organisationsnummer 556000-0000']],
		['en', ['Total: 85.00\u00a0SEK', 'of which VAT 6%', 'Organisation number 556000-0000']]
	] as const)('has everything, in %s', (locale, texts) => {
		const written = render('order-placed', order, locale, store);
		expect(written.subject).toContain('FM000001');
		for (const text of [
			...texts,
			'https://shop.example/o/token',
			'https://shop.example/returns',
			'2 × Apples <i>, 1 kg',
			'SAVE10',
			'Testgatan 1',
			'123 45 Stad',
			'We deliver on weekdays.',
			'Shop AB',
			'hello@shop.example',
			'Second line'
		]) {
			expect(written.text).toContain(text);
		}
		expect(written.html).toContain('Apples &lt;i&gt;');
		expect(written.html).toContain('&lt;script&gt;');
		expect(written.html).not.toContain('<script>');
	});

	it('leaves out what is empty', () => {
		const bare = { ...order, returnsLink: null, discountOre: 0, note: null, deliveryText: null };
		const { text } = render('order-placed', bare, 'en', store);
		expect(text).not.toContain('returns');
		expect(text).not.toContain('Discount');
		expect(text).not.toContain('Note to the driver');
	});
});
