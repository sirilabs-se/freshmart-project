// Payment in cash (docs/data-model.md, Calculations).
import { divide } from './money.ts';

/** The total rounded to the nearest whole krona, with 50 öre rounded up. */
export function cashAmount(totalOre: number): { exactOre: number; roundedOre: number } {
	return { exactOre: totalOre, roundedOre: divide(totalOre, 100, 'half-up') * 100 };
}

/** What is taken at the door: card pays the exact total, cash a whole number of kronor. */
export function amountToCollect(method: 'card' | 'cash', totalOre: number): number {
	const { exactOre, roundedOre } = cashAmount(totalOre);
	return method === 'card' ? exactOre : roundedOre;
}
