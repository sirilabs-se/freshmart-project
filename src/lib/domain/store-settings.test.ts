import { describe, expect, it } from 'vitest';
import {
	readBrand,
	readDelivery,
	readPostcodes,
	readStore,
	testPostcode,
	type StoreValues
} from './store-settings.ts';

describe('postcodes', () => {
	it('drops doubles and spaces, and names faulty lines', () => {
		expect(readPostcodes('111\r\n 111 22 \n111\n\n1\nabc\n123456')).toEqual({
			prefixes: ['111', '11122'],
			faulty: ['1', 'abc', '123456']
		});
	});

	it('answers for a whole postcode only', () => {
		expect(testPostcode('111', '111 22')).toBe(true);
		expect(testPostcode('111', '21122')).toBe(false);
		expect(testPostcode('111', '111')).toBeNull();
	});
});

describe('the forms', () => {
	it('refuses a colour that cannot be read, and takes an empty one', () => {
		const brand = { name: 'Shop', tagline: '', brandColor: '#FFFF00', accentColor: '' };
		expect(readBrand(brand).problems).toEqual({ brandColor: 'colour' });
		expect(readBrand({ ...brand, brandColor: '' }).problems).toEqual({});
		expect(readBrand({ ...brand, brandColor: 'red' }).problems).toEqual({ brandColor: 'colour' });
	});

	it('takes an empty limit as never free, and asks for a fee', () => {
		const delivery = { fee: '', freeFrom: '', deliveryText: '', postcodes: '' };
		expect(readDelivery(delivery).problems).toEqual({ fee: 'required' });
		expect(readDelivery({ ...delivery, fee: '49,50' }).fields).toEqual({
			deliveryFeeOre: 4950,
			freeDeliveryFromOre: null,
			deliveryText: null
		});
	});

	it('checks addresses, the prefix and the language', () => {
		const store: StoreValues = {
			legalName: '',
			orgNumber: '',
			contactEmail: 'no',
			contactPhone: '',
			contactAddress: '',
			openingHours: '',
			facebookUrl: 'javascript:alert(1)',
			instagramUrl: 'https://example.com/a',
			xUrl: '',
			defaultLocale: 'de',
			orderPrefix: 'ab1'
		};
		expect(readStore(store).problems).toEqual({
			contactEmail: 'email',
			facebookUrl: 'address',
			defaultLocale: 'language',
			orderPrefix: 'prefix'
		});
		expect(readStore({ ...store, orderPrefix: ' ab ' }).fields.orderPrefix).toBe('AB');
	});
});
