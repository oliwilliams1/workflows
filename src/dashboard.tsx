import { useState } from "react";
import type { KeyboardEvent } from "react";
import type { WorkflowList } from "./api";
import { rankLists } from "./search";
import type { Progress, Ranked } from "./search";

interface DashboardProps {
	lists: WorkflowList[];
	onOpen: (listId: string) => void;
	categories: string[];
}

const MAX_SUGGESTIONS = 5;

function ProgressMeter({ progress, label }: { progress: Progress; label: string }) {
	const { percent, complete } = progress;
	return (
		<div>
			<div className="mb-1 flex items-baseline justify-between">
				<span className="text-end text-xs text-gray-500">
					{percent}%
				</span>
			</div>
			<div
				role="progressbar"
				aria-label={`${label} completion`}
				aria-valuemin={0}
				aria-valuemax={100}
				aria-valuenow={percent}
				className="h-2 overflow-hidden rounded-full bg-gray-200"
			>
				<div
					className={`h-full rounded-full transition-[width] duration-300 ${complete ? "bg-emerald-500" : "bg-indigo-500"}`}
					style={{ width: `${percent}%` }}
				/>
			</div>
		</div>
	);
}

function ListView({ label, lists, onOpen, conditionLambda }: { label: string; searching: boolean; lists: Ranked[]; onOpen: (id: string) => void; conditionLambda: (item: Ranked) => boolean }) {
	const [showComplete, setShowComplete] = useState(false);

	return (
		<>
			<div className="mb-2 mt-6 flex items-center justify-between">
				<h2 className="text-lg font-medium text-gray-900">{label}</h2>
				<button onClick={() => setShowComplete(!showComplete)}
					className="ml-auto rounded-md bg-gray-200 px-3 py-1 text-sm text-gray-700 hover:bg-gray-300">
					{showComplete ? "Hide completed" : "Show completed"}
				</button>
			</div>
			
			<div className="grid grid-cols-1 gap-4 sm:grid-cols-2 md:grid-cols-3">
				{lists.map((item) => (
					<>
						{conditionLambda(item) && (showComplete || !item.progress.complete) && <ListCard key={item.list.id} item={item} onOpen={onOpen} />}
					</>
				))}
			</div>
		</>
	);
}

function ListCard({ item, onOpen }: { item: Ranked; onOpen: (id: string) => void }) {
	const { list, progress } = item;
	return (
		<button
			onClick={() => onOpen(list.id)}
			className={`flex flex-col gap-4 rounded-md border bg-white p-4 text-left shadow-sm transition hover:shadow-md focus:outline-2 focus:outline-indigo-500 ${
				progress.complete ? "border-emerald-300" : "border-gray-200"
			}`}
		>
			<div className="flex items-start justify-between gap-2">
				<h3 className="line-clamp-2 text-lg font-semibold text-gray-900">{list.name}</h3>
			</div>
			<ProgressMeter progress={progress} label={list.name} />
		</button>
	);
}

function Dashboard({ lists, onOpen, categories }: DashboardProps) {
	const [query, setQuery] = useState("");
	const [focused, setFocused] = useState(false);
	const [active, setActive] = useState(0);

	const searching = query.trim().length > 0;
	const ranked = rankLists(lists.filter((l) => !l.template), query);
	const suggestions = searching ? ranked.slice(0, MAX_SUGGESTIONS) : [];
	const showSuggestions = focused && searching;

	const onKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
		if (e.key === "ArrowDown" && suggestions.length) {
			e.preventDefault();
			setActive((active + 1) % suggestions.length);
		} else if (e.key === "ArrowUp" && suggestions.length) {
			e.preventDefault();
			setActive((active - 1 + suggestions.length) % suggestions.length);
		} else if (e.key === "Enter" && suggestions[active]) {
			e.preventDefault();
			onOpen(suggestions[active].list.id);
		} else if (e.key === "Escape") {
			setQuery("");
		}
	};

	return (
		<div className="mx-auto max-w-5xl">
			<h1 className="text-2xl font-bold">Dashboard</h1>

			<div className="relative mx-auto mb-6 mt-4 w-full max-w-md">
				<input
					role="combobox"
					aria-expanded={showSuggestions}
					aria-controls="list-suggestions"
					aria-label="Search lists"
					value={query}
					onChange={(e) => { setQuery(e.target.value); setActive(0); }}
					onFocus={() => setFocused(true)}
					onBlur={() => setFocused(false)}
					onKeyDown={onKeyDown}
					placeholder="Search lists..."
					className="w-full rounded-md border border-gray-300 bg-white px-3 py-2 focus:outline-none focus:ring-2 focus:ring-indigo-500"
				/>
				{showSuggestions && (
					<ul id="list-suggestions" role="listbox"
						className="absolute z-10 mt-1 w-full overflow-hidden rounded-md border border-gray-200 bg-white shadow-lg">
						{suggestions.length === 0 && <li className="px-3 py-2 text-sm text-gray-500">No matching lists</li>}
						{suggestions.map((s, i) => (
							<li key={s.list.id} role="option" aria-selected={i === active}
								// mousedown fires before the input blurs, so the click isn't lost
								onMouseDown={(e) => { e.preventDefault(); onOpen(s.list.id); }}
								onMouseEnter={() => setActive(i)}
								className={`flex cursor-pointer items-center justify-between gap-3 px-3 py-2 ${i === active ? "bg-indigo-50" : ""}`}>
								<span className="truncate">{s.list.name}</span>
								<span className={`shrink-0 text-sm tabular-nums ${s.progress.complete ? "font-medium text-emerald-600" : "text-gray-500"}`}>
									{s.progress.percent}%
								</span>
							</li>
						))}
					</ul>
				)}
			</div>

			{ranked.length === 0 ? (
				<p className="py-12 text-center text-gray-500">
					{searching ? "No lists match your search." : "No lists."}
				</p>
			) : (
				<>
					{categories.map((category) => (
						<ListView key={category} label={category} searching={searching} lists={ranked} onOpen={onOpen} conditionLambda={(item) => item.category === category} />
					))}
				</>
			)}
		</div>
	);
}

export default Dashboard;
