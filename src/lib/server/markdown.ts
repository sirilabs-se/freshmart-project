// A store's text as HTML. Owners write it, so nothing in it may run or load: raw HTML and
// images are off, and links go only to web, mail and phone addresses or within the shop.
import MarkdownIt from 'markdown-it';

/** A stand-in for the shop's own address, to tell apart links that stay in it. */
const shop = 'https://shop.invalid';
const linkProtocols = ['http:', 'https:', 'mailto:', 'tel:'];

function allowedLink(address: string): boolean {
	const absolute = URL.parse(address);
	if (absolute) return linkProtocols.includes(absolute.protocol);
	return URL.parse(address, shop)?.origin === shop;
}

const markdown = new MarkdownIt({ html: false }).disable('image');
markdown.validateLink = allowedLink;

// The page's own title is the h1: a text's headings are moved so that its highest is an h2.
markdown.core.ruler.push('headings_from_h2', (state) => {
	const headings = state.tokens.filter((token) => token.type.startsWith('heading_'));
	const shift = 2 - Math.min(...headings.map((token) => Number(token.tag.slice(1))));
	for (const token of headings) token.tag = `h${Math.min(Number(token.tag.slice(1)) + shift, 6)}`;
});

// A wide table scrolls inside its own box, so the page does not scroll sideways.
markdown.renderer.rules.table_open = () => '<div tabindex="0"><table>\n';
markdown.renderer.rules.table_close = () => '</table></div>\n';

export const renderMarkdown = (text: string): string => markdown.render(text);
