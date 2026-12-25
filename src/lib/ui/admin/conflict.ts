import { m } from '#lib/paraglide/messages.js';

/** What is said when a step was not taken: who acted meanwhile, or that there is no such step. */
export function conflictText(problem: string, by: string | null) {
	if (problem === 'not-allowed') return m.admin_not_allowed();
	if (by === null) return m.admin_changed_by_customer();
	return m.admin_changed_by({ name: (by || m.role_staff()).split(' ')[0] });
}
