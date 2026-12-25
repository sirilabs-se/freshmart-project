import { describe, expect, it } from 'vitest';
import { isSwedishMobile } from './account.ts';
import { fitSms, gsmText, smsLength } from './sms.ts';

describe('the alphabet of a text', () => {
	it('keeps the letters it has, and replaces the others', () => {
		expect(gsmText('Åke é à Ö ü ñ')).toBe('Åke é à Ö ü ñ');
		expect(gsmText('á ê ç Ł 🍎 € [x]')).toBe('a e c ? ? ? ?x?');
	});

	it('makes a plain space of every other one', () => {
		expect(gsmText('1\u00a0234\u202fkr')).toBe('1 234 kr');
	});
});

describe('fitting a text into one SMS', () => {
	const link = 'https://shop.example/o/token';
	const write = (name: string) => `${name}: order 7, 10 kr. ${link}`;
	const unnamed = `Order 7, 10 kr. ${link}`;

	it('cuts a long store name, and never the rest', () => {
		const text = fitSms('Butik '.repeat(60), write, unnamed)!;
		expect(text.length).toBeLessThanOrEqual(smsLength);
		expect(text.endsWith(`: order 7, 10 kr. ${link}`)).toBe(true);
	});

	it('leaves the name out, or gives nothing, when the rest is too long for it', () => {
		const long = (length: number) => {
			const rest = 'x'.repeat(length);
			return fitSms('Butik', (name) => `${name}: ${rest}`, rest);
		};
		expect(long(157)).toBe(`B: ${'x'.repeat(157)}`);
		expect(long(159)).toBe('x'.repeat(159));
		expect(long(161)).toBeNull();
	});
});

it('only a Swedish mobile gets a text', () => {
	for (const prefix of ['70', '72', '73', '76', '79']) {
		expect(isSwedishMobile(`+46${prefix}1234567`)).toBe(true);
	}
	for (const phone of ['+4681234567', '+46711234567', '+4670123456', '+4740123456']) {
		expect(isSwedishMobile(phone)).toBe(false);
	}
});
