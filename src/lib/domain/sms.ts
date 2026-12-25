// A text message that fits in one SMS: at most 160 characters of the GSM 03.38 alphabet.

export const smsLength = 160;

// The basic alphabet. Its extension table, such as € and [ ], costs two characters and is left out.
const alphabet = new Set(
	'@£$¥èéùìòÇ\nØø\rÅåΔ_ΦΓΛΩΠΨΣΘΞÆæßÉ !"#¤%&\'()*+,-./0123456789:;<=>?¡ABCDEFGHIJKLMNOPQRSTUVWXYZÄÖÑÜ§¿abcdefghijklmnopqrstuvwxyzäöñüà'
);

/**
 * The text in the GSM alphabet: any space becomes a plain one, a letter with a mark that is not in
 * it loses the mark, and anything else becomes `?`.
 */
export const gsmText = (value: string) =>
	Array.from(value.normalize('NFC'), (character) => {
		if (/\s/u.test(character)) return ' ';
		if (alphabet.has(character)) return character;
		const plain = character.normalize('NFD')[0];
		return alphabet.has(plain) ? plain : '?';
	}).join('');

/**
 * The store's name is cut to make room; what `write` puts around it never is. Without room for any
 * of the name, `unnamed` is used, and null means that not even that fits.
 */
export function fitSms(
	storeName: string,
	write: (storeName: string) => string,
	unnamed: string
): string | null {
	const name = gsmText(storeName).trim();
	const room = smsLength - gsmText(write('')).length;
	if (name && room > 0) return gsmText(write(name.slice(0, room).trimEnd()));
	const text = gsmText(unnamed);
	return text.length <= smsLength ? text : null;
}
