// A new template is one folder here and one line below. Each is loaded only when a store uses it.
import type { Template } from './types.ts';

const templates = {
	classic: () => import('./classic/index.ts')
} satisfies Record<string, () => Promise<Template>>;

export type TemplateName = keyof typeof templates;

/** The template with this name; an unknown name gives `classic`. */
export function templateName(name: string): TemplateName {
	return Object.hasOwn(templates, name) ? (name as TemplateName) : 'classic';
}

export const loadTemplate = (name: string): Promise<Template> => templates[templateName(name)]();
