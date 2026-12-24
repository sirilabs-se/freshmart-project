// Asks while someone types: waits for a pause, cancels the question before, and never lets an
// old answer replace a newer one.
export function latestAnswer<T>(
	ask: (text: string, signal: AbortSignal) => Promise<T>,
	/** Gets the answer to the latest question, or null if it failed. */
	use: (answer: T | null) => void,
	wait = 200
) {
	let timer: ReturnType<typeof setTimeout> | undefined;
	let question: AbortController | undefined;

	function cancel() {
		clearTimeout(timer);
		question?.abort();
	}

	async function run(text: string) {
		const mine = new AbortController();
		question = mine;
		const answer = await ask(text, mine.signal).catch(() => null);
		if (!mine.signal.aborted) use(answer);
	}

	return {
		cancel,
		ask(text: string) {
			cancel();
			timer = setTimeout(() => void run(text), wait);
		}
	};
}
