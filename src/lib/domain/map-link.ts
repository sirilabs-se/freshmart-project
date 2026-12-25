// The link to a map. Google gets the street, postcode and city, and nothing else of the order.
import { formatPostcode } from './account.ts';

export function mapLink(address: { street: string; postcode: string; city: string }) {
	const { street, postcode, city } = address;
	const query = `${street}, ${formatPostcode(postcode)} ${city}`;
	return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(query)}`;
}
