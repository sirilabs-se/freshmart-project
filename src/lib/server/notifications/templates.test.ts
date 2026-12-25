import { describe, expect, it } from 'vitest';
import { oneLine, render, type MessageStore, renderText } from './templates.ts';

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
			'hello@shop.example'
		]) {
			expect(written.text).toContain(text);
		}
		expect(written.html).toContain('Apples &lt;i&gt;');
	});

	it("takes no note: a customer's own text is never sent from the store", () => {
		const note = 'See https://elsewhere.example';
		expect(() => render('order-placed', { ...order, note }, 'en', store)).toThrow();
	});

	it('leaves out what is empty', () => {
		const bare = { ...order, returnsLink: null, discountOre: 0, deliveryText: null };
		const { text } = render('order-placed', bare, 'en', store);
		expect(text).not.toContain('returns');
		expect(text).not.toContain('Discount');
	});
});

describe('the text of an order', () => {
	const payload = {
		link: `https://${'a'.repeat(40)}.example.se/o/${'t'.repeat(43)}`,
		number: '100001',
		totalOre: 123_456_789
	};
	// The basic alphabet of GSM 03.38, as far as these texts go.
	const gsm = /^[A-Za-z0-9 ÅÄÖåäöÉé@£$_!"#%&'()*+,\-./:;<=>?]+$/;

	it.each(['sv', 'en'] as const)('fits in one SMS, in %s', (locale) => {
		const store = { name: `Åke é Łucja 🍎\r\n${'Matbutiken '.repeat(20)}` };
		const text = renderText('order-sms', payload, locale, store)!;
		expect(text.length).toBeLessThanOrEqual(160);
		expect(text).toMatch(gsm);
		expect(text.startsWith('Åke é')).toBe(true);
		expect(text).toContain('100001');
		expect(text).toContain(locale === 'sv' ? '1 234 567,89 kr' : '1,234,567.89 SEK');
		expect(text.endsWith(payload.link)).toBe(true);
	});

	it('is nothing when even without the name it does not fit', () => {
		const link = `https://${'a'.repeat(63)}.${'b'.repeat(63)}.se/o/${'t'.repeat(43)}`;
		expect(renderText('order-sms', { ...payload, link }, 'sv', { name: 'Butik' })).toBeNull();
	});
});

describe('the email of a cancelled order', () => {
	it.each([
		['sv', 'beställning FM000007 är avbokad', '1 234,50 kr', 'Du har inget att betala.'],
		['en', 'order FM000007 is cancelled', '1,234.50 SEK', 'You have nothing to pay.']
	] as const)('has the number and total and no link, in %s', (locale, subject, total, nothing) => {
		const payload = { number: 'FM000007', totalOre: 123_450 };
		const written = render('order-cancelled', payload, locale, store);
		expect(written.subject).toBe(`${store.name}: ${subject}`);
		for (const part of [written.text, written.html]) {
			expect(part).toContain('FM000007');
			// The amount is written with spaces that do not break.
			expect(part.replace(/\s/g, ' ')).toContain(total);
			expect(part).toContain(nothing);
			expect(part).not.toMatch(/https?:|<a |href=|undefined/);
		}
	});
});

describe('the warning of an unused account', () => {
	it.each([
		['sv', 'ditt konto raderas om 30 dagar', 'Logga in före dess'],
		['en', 'your account will be deleted in 30 days', 'sign in before then']
	] as const)('says when, and links to the login page, in %s', (locale, subject, keep) => {
		const link = 'https://shop.example/login';
		const written = render('unused-account', { link }, locale, store);
		expect(written.subject).toBe(`${store.name}: ${subject}`);
		expect(written.text).toContain(keep);
		expect(written.text).toContain(link);
		expect(written.html).toContain(`href="${link}"`);
	});
});

describe('order-changed', () => {
	it.each([
		['sv', 'beställning FM000007 har ändrats', '2 i stället för 3', 'saknas'],
		['en', 'order FM000007 has changed', '2 instead of 3', 'missing']
	] as const)('says what changed and what to pay, with no link, in %s', (locale, ...parts) => {
		const [subject, lowered, missing] = parts;
		const payload = {
			number: 'FM000007',
			totalOre: 123_450,
			changes: [
				{ name: 'Oat\nmilk', from: 3, to: 2 },
				{ name: '<Rye>', from: 1, to: 0 }
			]
		};
		const written = render('order-changed', payload, locale, store);
		expect(written.subject).toBe(`${store.name}: ${subject}`);
		expect(written.text).toContain(`Oat milk: ${lowered}`);
		expect(written.text).toContain(`<Rye>: ${missing}`);
		expect(written.html).toContain(`&lt;Rye&gt;: ${missing}`);
		expect(written.text.replace(/\s/g, ' ')).toMatch(locale === 'sv' ? /1 234,50/ : /1,234[.]50/);
		expect(written.text + written.html).not.toMatch(/https?:|<a |href=|undefined/);
	});
});

describe('the receipt', () => {
	const receipt = {
		number: 'FM000001',
		// Half past midnight on 2 January in Sweden.
		deliveredAt: '2027-01-01T23:30:00.000Z',
		items: [{ name: 'Oat milk', sizeText: '1 l', quantity: 2, unitPriceOre: 2000, totalOre: 4000 }],
		subtotalOre: 4000,
		discountOre: 500,
		promoCode: 'SAVE',
		deliveryOre: 4950,
		totalOre: 8450,
		vatLines: [{ percent: 6, amountOre: 8450, vatOre: 478 }],
		method: 'cash',
		paidOre: 8500,
		roundingOre: 50,
		seller: {
			legalName: 'Shop AB',
			orgNumber: '556000-0000',
			address: 'Gatan 1',
			email: 'hello@shop.example',
			phone: '08-1'
		}
	};

	it.each([
		['en', 'Receipt', '2 January 2027', 'Cash rounding: 0.50 SEK', 'Paid by cash: 85.00 SEK'],
		['sv', 'Kvitto', '2 januari 2027', 'Öresavrundning: 0,50', 'Betalt kontant: 85,00']
	] as const)('is written in %s, with every value and no link', (locale, word, ...expected) => {
		const { subject, text, html } = render('order-receipt', receipt, locale, store);
		expect(subject.toLowerCase()).toContain(word.toLowerCase());
		for (const part of [
			...expected,
			'Oat milk',
			'1 l',
			'SAVE',
			'Shop AB',
			'556000-0000',
			'Gatan 1'
		])
			expect(text.replace(/\u00a0/g, ' ')).toContain(part);
		expect(text).not.toMatch(/https?:|invoice|faktura/i);
		expect(html).not.toContain('<a ');
	});

	it.each([
		['en', 'Cash rounding: −0.04 SEK', 'Paid by cash: 145.00 SEK'],
		['sv', 'Öresavrundning: −0,04 kr', 'Betalt kontant: 145,00 kr']
	] as const)('writes cash that is rounded down in %s', (locale, ...expected) => {
		const down = { ...receipt, totalOre: 14504, paidOre: 14500, roundingOre: -4 };
		const text = render('order-receipt', down, locale, store).text.replace(/\u00a0/g, ' ');
		for (const part of expected) expect(text).toContain(part);
	});
});
