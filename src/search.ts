import type { WorkflowList } from "./api";

/**
 * Ranking weights. A result's score is how well its name matches the query
 * (0-100) plus how much it is "worth" for being complete (0-45 by default).
 * Tune these to taste.
 */
export const COMPLETION_WEIGHT = 20; // points for 0% -> 100% progress
export const FULL_BONUS = 25;        // extra points when a list is exactly 100% done

export interface Progress {
	done: number;
	total: number;
	/** Whole percent, rounded down so 100 is only shown when truly complete. */
	percent: number;
	complete: boolean;
}

export function progressOf(list: WorkflowList): Progress {
	const total = list.taskCount ?? 0;
	const done = Math.min(list.completedCount ?? 0, total);
	return {
		done,
		total,
		percent: total === 0 ? 0 : Math.floor((done / total) * 100),
		complete: total > 0 && done === total
	};
}

/** How much a list is worth on progress alone. */
export function valueOf(p: Progress): number {
	if (p.total === 0) return 0;
	return (p.done / p.total) * COMPLETION_WEIGHT + (p.complete ? FULL_BONUS : 0);
}

function isSubsequence(needle: string, haystack: string): boolean {
	let i = 0;
	for (const ch of haystack) if (ch === needle[i] && ++i === needle.length) return true;
	return needle.length === 0;
}

/** Score one query word against a name: 0 means no match. */
function wordScore(name: string, word: string): number {
	if (name === word) return 100;
	if (name.startsWith(word)) return 80;
	if (name.split(/[^\p{L}\p{N}]+/u).some((w) => w.startsWith(word))) return 65;
	if (name.includes(word)) return 45;
	if (word.length >= 3 && isSubsequence(word, name)) return 20; // typo-ish / abbreviation
	return 0;
}

/** Match quality of `name` for `query` (0-100), or 0 if any word fails to match. */
export function relevance(name: string, query: string): number {
	const words = query.toLowerCase().split(/\s+/).filter(Boolean);
	if (words.length === 0) return 0;
	const n = name.toLowerCase();
	let total = 0;
	for (const w of words) {
		const s = wordScore(n, w);
		if (s === 0) return 0;
		total += s;
	}
	return total / words.length;
}

export interface Ranked {
	list: WorkflowList;
	progress: Progress;
	score: number;
	category: string;
}

/**
 * Best matches first. With an empty query every list is returned, ordered by
 * progress value alone (finished lists first). Ties keep the original order.
 */
export function rankLists(lists: WorkflowList[], query: string): Ranked[] {
	const searching = query.trim().length > 0;
	const ranked: Ranked[] = [];
	for (const list of lists) {
		const progress = progressOf(list);
		const rel = searching ? relevance(list.name, query) : 0;
		if (searching && rel === 0) continue;
		ranked.push({ list, progress, score: rel + valueOf(progress), category: list.category });
	}
	return ranked
		.map((r, i) => ({ r, i }))
		.sort((a, b) => b.r.score - a.r.score || a.i - b.i)
		.map(({ r }) => r);
}
