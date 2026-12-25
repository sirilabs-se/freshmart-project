import { error, fail, type RequestEvent } from '@sveltejs/kit';
import { z } from 'zod';
import { cancelReasons, commentProblem, paymentMethods } from '#lib/domain/order.ts';
import { withTenant, type TenantTx } from '#lib/server/db/index.ts';
import {
	cancelAsStaff,
	correctPayment,
	lowerQuantities,
	moveOrder,
	previewQuantities,
	staffOrder,
	type Actor,
	type Quantity,
	type StaffOutcome
} from '#lib/server/modules/ordering/index.ts';
import { requireOwner, requireStaff } from '#lib/server/require-account.ts';
import type { Actions, PageServerLoad } from './$types';

/** The id of the newest event that the page showed. */
const seen = z
	.union([z.uuid(), z.literal('')])
	.catch('')
	.transform((id) => id || null);
const moveForm = z.object({ to: z.enum(['packed', 'out_for_delivery']), seen });
const cancelForm = z.object({ reason: z.enum(cancelReasons), seen });
const quantityForm = z.object({ seen });
const correctForm = z.object({ method: z.enum(paymentMethods), comment: z.string(), seen });
const field = 'quantity:';

/** The quantities of a form. What is not a number stays one that is refused. */
const quantitiesOf = (data: FormData): Quantity[] =>
	[...data]
		.filter(([name]) => name.startsWith(field))
		.map(([name, value]) => ({
			productId: name.slice(field.length),
			quantity: typeof value === 'string' && value.trim() ? Number(value) : Number.NaN
		}));

export const load: PageServerLoad = async (event) => {
	const { id, role, storeId } = requireStaff(event);
	const order = await withTenant(storeId, (tx) =>
		staffOrder(tx, { accountId: id, role }, event.params.number)
	);
	if (!order) error(404);
	// `cancel` or `correct` in the address: without JavaScript the question is asked on the page.
	return {
		order,
		owner: role === 'owner',
		asked: event.url.searchParams.has('cancel'),
		correcting: event.url.searchParams.has('correct'),
		now: new Date()
	};
};

/** A page shows the fields as they were sent, after a form that saved nothing. */
const sent = (quantities: Quantity[]) =>
	Object.fromEntries(quantities.map(({ productId, quantity }) => [productId, quantity]));

/** What the page says about a step that was not taken. */
function refused(outcome: StaffOutcome, quantities: Quantity[] = []) {
	if (outcome.status === 'not-found') error(404);
	const conflict = outcome.status === 'changed' || outcome.status === 'not-allowed';
	return fail(conflict ? 409 : 400, {
		problem: outcome.status,
		by: outcome.status === 'changed' ? outcome.by : null,
		quantities: sent(quantities)
	});
}

/** Runs one step on the order, and answers what the page says about it. */
async function step(
	{ storeId }: { storeId: string },
	actor: Actor,
	done: 'packed' | 'out_for_delivery' | 'cancelled' | 'quantities' | 'corrected',
	run: (tx: TenantTx, actor: Actor) => Promise<StaffOutcome>,
	quantities: Quantity[] = []
) {
	const outcome = await withTenant(storeId, (tx) => run(tx, actor));
	return outcome.status === 'done' ? { done } : refused(outcome, quantities);
}

const actorOf = (event: RequestEvent) => {
	const { id, role, storeId } = requireStaff(event);
	return { storeId, actor: { accountId: id, role } };
};

export const actions: Actions = {
	move: async (event) => {
		const { storeId, actor } = actorOf(event);
		const data = await event.request.formData();
		const input = moveForm.safeParse(Object.fromEntries(data));
		if (!input.success) error(400);
		const number = event.params.number;
		const quantities = quantitiesOf(data);
		return step(
			{ storeId },
			actor,
			input.data.to,
			(tx, who) => moveOrder(tx, who, { number, ...input.data, quantities, now: new Date() }),
			quantities
		);
	},
	/** Asks before quantities are saved: what changes, and the old and new total. */
	review: async (event) => {
		const { storeId, actor } = actorOf(event);
		const data = await event.request.formData();
		const { seen } = quantityForm.parse(Object.fromEntries(data));
		const quantities = quantitiesOf(data);
		const found = await withTenant(storeId, (tx) =>
			previewQuantities(tx, actor, {
				number: event.params.number,
				seen,
				quantities,
				now: new Date()
			})
		);
		if (found.status !== 'ok') return refused(found, quantities);
		const { changes, oldTotalOre, newTotalOre } = found;
		return { review: { changes, oldTotalOre, newTotalOre, quantities: sent(quantities) } };
	},
	quantities: async (event) => {
		const { storeId, actor } = actorOf(event);
		const data = await event.request.formData();
		const { seen } = quantityForm.parse(Object.fromEntries(data));
		const quantities = quantitiesOf(data);
		const number = event.params.number;
		return step(
			{ storeId },
			actor,
			'quantities',
			(tx, who) => lowerQuantities(tx, who, { number, seen, quantities, now: new Date() }),
			quantities
		);
	},
	correct: async (event) => {
		const { id, role, storeId } = requireOwner(event);
		const input = correctForm.safeParse(Object.fromEntries(await event.request.formData()));
		if (!input.success) error(400);
		const { comment } = input.data;
		const problem = commentProblem(comment);
		if (problem) return fail(400, { commentProblem: problem, comment });
		const number = event.params.number;
		return step({ storeId }, { accountId: id, role }, 'corrected', (tx, who) =>
			correctPayment(tx, who, { number, ...input.data, now: new Date() })
		);
	},
	cancel: async (event) => {
		const { storeId, actor } = actorOf(event);
		const input = cancelForm.safeParse(Object.fromEntries(await event.request.formData()));
		if (!input.success) return fail(400, { reasonMissing: true });
		const number = event.params.number;
		return step({ storeId }, actor, 'cancelled', (tx, who) =>
			cancelAsStaff(tx, who, { number, ...input.data, now: new Date() })
		);
	}
};
