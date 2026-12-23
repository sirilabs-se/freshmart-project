// Fails when a fixed colour is written outside the design tokens.
// Colours belong in src/lib/ui/theme.css; a store's shades are worked out in domain/brand-colours.ts.
import { readdirSync, readFileSync } from 'node:fs';
import { join, relative } from 'node:path';

const root = 'src';
const extensions = ['.svelte', '.css', '.ts', '.html'];
const allowed = [
	/^src\/lib\/ui\/theme\.css$/,
	/^src\/lib\/domain\/brand-colours\.ts$/,
	/^src\/lib\/paraglide\//, // generated
	/(^|\/)sample-data\//, // sample data
	/\.test\.ts$/ // tests
];

// #rgb, #rgba, #rrggbb, #rrggbbaa, but not HTML entities such as &#123;
const hex = /(?<![&\w])#(?:[0-9a-f]{8}|[0-9a-f]{6}|[0-9a-f]{3,4})\b/i;
const colourFunction = /\b(?:rgba?|hsla?|hwb|lab|lch|oklab|oklch)\(/i;

function files(dir: string): string[] {
	return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
		const path = join(dir, entry.name);
		return entry.isDirectory() ? files(path) : [path];
	});
}

const problems: string[] = [];
for (const path of files(root)) {
	const name = relative('.', path).split('\\').join('/');
	if (!extensions.some((ext) => name.endsWith(ext))) continue;
	if (allowed.some((pattern) => pattern.test(name))) continue;
	readFileSync(path, 'utf8')
		.split('\n')
		.forEach((line, index) => {
			const found = line.match(hex) ?? line.match(colourFunction);
			if (found) problems.push(`${name}:${index + 1}: fixed colour "${found[0]}"`);
		});
}

if (problems.length) {
	console.error(problems.join('\n'));
	console.error('Use a token from src/lib/ui/theme.css instead (docs/agents/RULES.md).');
	process.exit(1);
}
console.log('✔ no fixed colours outside the design tokens');
