/** What saving lower quantities would do, as the page asks about it. */
export type Review = {
	changes: { name: string; from: number; to: number }[];
	oldTotalOre: number;
	newTotalOre: number;
};
