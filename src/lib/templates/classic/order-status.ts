import type { OrderStatus } from '#lib/domain/order.ts';
import { m } from '#lib/paraglide/messages.js';

/** The status as customers read it: a packed order is still being processed. */
export const statusText = (status: OrderStatus) =>
	({
		placed: m.status_processing,
		packed: m.status_processing,
		out_for_delivery: m.status_out,
		delivered: m.status_delivered,
		cancelled: m.status_cancelled
	})[status]();
