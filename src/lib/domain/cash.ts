// Payment in cash (docs/data-model.md, Calculations).
import { divide } from './money.ts';

/** The total rounded to the nearest whole krona, with 50 öre rounded up. */
export function cashAmount(totalOre: number): { exactOre: number; roundedOre: number } {
	return { exactOre: totalOre, roundedOre: divide(totalOre, 100, 'half-up') * 100 };
}
