// Toast messages. The state is created per component tree (in the root layout) and shared through
// context, never as a module-level value, so it is never shared between requests on the server.
import { getContext, setContext } from 'svelte';

export type ToastKind = 'normal' | 'problem';
type Message = { id: number; text: string; kind: ToastKind };

const key = Symbol('toast');
const visibleFor = 5000;

export class Toasts {
	/** One message at a time: a new one replaces the old one. */
	current = $state<Message | null>(null);
	/** Counts how often a dialog opened; the toast then moves back on top of it. */
	raised = $state(0);
	#nextId = 1;
	#timer: ReturnType<typeof setTimeout> | undefined;

	show(text: string, kind: ToastKind = 'normal') {
		this.current = { id: this.#nextId++, text, kind };
		clearTimeout(this.#timer);
		this.#timer = setTimeout(() => this.dismiss(), visibleFor);
	}

	/** Called when a dialog opens, so that a toast already showing stays above it. */
	raise() {
		if (this.current) this.raised++;
	}

	dismiss() {
		clearTimeout(this.#timer);
		this.current = null;
	}
}

/** Call once, in the root layout. */
export function setToasts(): Toasts {
	return setContext(key, new Toasts());
}

/** The toasts, or undefined outside a layout that set them up. */
export function findToasts(): Toasts | undefined {
	return getContext<Toasts | undefined>(key);
}

/** Shows messages from any component below the root layout. */
export function getToasts(): Toasts {
	const toasts = getContext<Toasts | undefined>(key);
	if (!toasts) throw new Error('getToasts() needs setToasts() in the root layout.');
	return toasts;
}
