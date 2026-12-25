// How an order's status looks and what it is called in the admin.
import type { OrderStatus } from '#lib/domain/order.ts';
import { m } from '#lib/paraglide/messages.js';

export const statusLooks = {
	placed: {
		icon: 'inbox',
		look: 'bg-offer-100 text-offer-800',
		text: m.admin_status_placed,
		tab: m.admin_tab_placed
	},
	packed: {
		icon: 'box',
		look: 'bg-brand-50 text-brand-800 ring-1 ring-inset ring-brand-200',
		text: m.admin_status_packed,
		tab: m.admin_tab_packed
	},
	out_for_delivery: {
		icon: 'truck',
		look: 'bg-brand-800 text-white',
		text: m.admin_status_out_for_delivery,
		tab: m.admin_tab_out_for_delivery
	},
	delivered: {
		icon: 'check',
		look: 'bg-brand-100 text-brand-800',
		text: m.admin_status_delivered,
		tab: m.admin_tab_delivered
	},
	cancelled: {
		icon: 'close',
		look: 'border border-line bg-tile text-muted',
		text: m.admin_status_cancelled,
		tab: m.admin_tab_cancelled
	}
} as const satisfies Record<OrderStatus, unknown>;
