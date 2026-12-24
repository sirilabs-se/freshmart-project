// Which names match a search best.
const words = (value: string) =>
	` ${value
		.toLowerCase()
		.split(/[\s\-/(),]+/)
		.join(' ')}`;

/** True if a word in the name starts with the text. An empty text matches nothing. */
export function startsWord(name: string, text: string): boolean {
	const wanted = words(text).trimEnd();
	return wanted !== '' && words(name).includes(wanted);
}
