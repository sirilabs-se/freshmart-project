import { m } from '#lib/paraglide/messages.js';
import type { Again } from '../types.ts';

/** How many items "Order again" added. */
export const againAdded = ({ added }: Again) =>
	added === 0
		? m.again_nothing()
		: added === 1
			? m.again_added_one()
			: m.again_added({ count: added });
