import { useEffect, useState } from "react";
import type { DragEvent, FormEvent } from "react";
import * as api from "./api";
import type { Priority, Task, WorkflowList } from "./api";

type Zone = "before" | "inside" | "after";

const PRIORITY_BAR = ["border-l-transparent", "border-l-sky-400", "border-l-amber-400", "border-l-rose-500"];
const PRIORITY_LABEL = ["None", "Low", "Medium", "High"];

const NEW_CATEGORY = "\u0000new"; // can't collide with a real category

interface PrimaryViewProps {
	list: WorkflowList;
	/** Categories used by any list; these fill the category picker. */
	categories: string[];
	onCategoryChange: (category: string) => void;
	onCopy: (asTemplate: boolean) => void;
}

export default function PrimaryView({ list, categories, onCategoryChange, onCopy }: PrimaryViewProps) {
	const isTemplate = list.template;
	const [tasks, setTasks] = useState<Task[]>([]);
	const [error, setError] = useState<string | null>(null);
	const [newTitle, setNewTitle] = useState("");
	const [dragId, setDragId] = useState<string | null>(null);
	const [hideDone, setHideDone] = useState(false);

	const run = async (action: () => Promise<unknown>) => {
		try {
			setError(null);
			await action();
			setTasks(await api.getTasks(list.id));
		} catch (e) {
			setError(e instanceof Error ? e.message : String(e));
		}
	};

	useEffect(() => {
		api.getTasks(list.id).then(setTasks, (e: Error) => setError(e.message));
	}, [list.id]);

	const byId = new Map(tasks.map((t) => [t.id, t]));
	const children = new Map<string | null, Task[]>();
	for (const t of [...tasks].sort((a, b) => a.position - b.position)) {
		children.set(t.parentId, [...(children.get(t.parentId) ?? []), t]);
	}

	const isInside = (id: string | null, ancestorId: string) => {
		for (let cur = id; cur !== null; cur = byId.get(cur)?.parentId ?? null) {
			if (cur === ancestorId) return true;
		}
		return false;
	};

	const move = (draggedId: string, targetId: string | null, zone: Zone) => {
		const dragged = byId.get(draggedId);
		if (!dragged || draggedId === targetId) return;
		const target = targetId ? byId.get(targetId) : undefined;
		const newParent = zone === "inside" ? (target?.id ?? null) : (target?.parentId ?? null);
		if (isInside(newParent, draggedId)) return;

		const siblings = (children.get(newParent) ?? []).filter((t) => t.id !== draggedId);
		const index = zone === "inside" || !target
			? siblings.length
			: siblings.findIndex((t) => t.id === target.id) + (zone === "after" ? 1 : 0);
		siblings.splice(index, 0, dragged);

		const items: api.ReorderItem[] = siblings.map((t, i) => ({ id: t.id, position: i, parentId: newParent }));
		if (dragged.parentId !== newParent) {
			(children.get(dragged.parentId) ?? [])
				.filter((t) => t.id !== draggedId)
				.forEach((t, i) => items.push({ id: t.id, position: i, parentId: dragged.parentId }));
		}
		run(() => api.reorderTasks(list.id, items));
	};

	const addTask = (e: FormEvent) => {
		e.preventDefault();
		const title = newTitle.trim();
		if (!title) return;
		setNewTitle("");
		run(() => api.createTask(list.id, { title }));
	};

	const pickCategory = (value: string) => {
		if (value !== NEW_CATEGORY) return onCategoryChange(value);
		const name = prompt("Name for the new category")?.trim();
		if (!name) return;
		// Reuse the existing spelling if the name matches a category ignoring case.
		onCategoryChange(categories.find((c) => c.toLowerCase() === name.toLowerCase()) ?? name);
	};

	const roots = children.get(null) ?? [];
	const open = tasks.filter((t) => !t.completed).length;

	return (
		<section>
			<div className="flex items-center gap-2">
				{isTemplate ? 
					<span className="rounded-full bg-violet-100 px-2 py-0.5 text-xs font-medium text-violet-600">Template</span>
				:
					<span className="rounded-full bg-violet-100 px-2 py-0.5 text-xs font-medium text-violet-600">List</span>
				}
				<label htmlFor="category-listbox" className="ml-auto text-sm text-gray-500">Category</label>
				<select id="category-listbox" value={list.category} onChange={(e) => pickCategory(e.target.value)}
					className="rounded border border-gray-300 bg-white px-2 py-1 text-sm text-gray-700">
					<option value="">None</option>
					{categories.map((c) => <option key={c} value={c}>{c}</option>)}
					<option value={NEW_CATEGORY}>+ New category…</option>
				</select>
			</div>
			<header className="mb-6 flex items-baseline justify-between gap-4">
				<div className="flex min-w-0 items-baseline gap-3">
					<h2 className="truncate text-3xl font-semibold text-gray-900 py-2">{list.name}</h2>
				</div>
				<div className="flex shrink-0 items-center gap-4">
					{!isTemplate && (
						<label className="flex items-center gap-2 text-sm text-gray-500">
							<input type="checkbox" checked={hideDone} onChange={(e) => setHideDone(e.target.checked)} />
							Hide completed
						</label>
					)}
					{isTemplate ? (
						<button onClick={() => onCopy(false)} className="rounded-md bg-indigo-600 px-3 py-1.5 text-sm text-white hover:bg-indigo-500">
							Use template
						</button>
					) : (
						<button onClick={() => onCopy(true)} className="rounded-md border border-gray-300 bg-white px-3 py-1.5 text-sm text-gray-700 hover:bg-gray-100">
							Save as template
						</button>
					)}
				</div>
			</header>
			
			<form onSubmit={addTask} className="mb-4 flex gap-2">
				<input
					value={newTitle}
					onChange={(e) => setNewTitle(e.target.value)}
					placeholder="Add a task"
					className="flex-1 rounded-md border border-gray-300 bg-white px-3 py-2 focus:outline-2 focus:outline-indigo-500"
				/>
				<button className="rounded-md bg-gray-800 px-4 py-2 text-white hover:bg-gray-700">Add task</button>
			</form>

			{error && <p role="alert" className="mb-4 rounded-md bg-rose-50 px-3 py-2 text-sm text-rose-700">{error}</p>}

			{roots.length === 0 ? (
				<p className="py-12 text-center text-gray-500">No tasks in this {isTemplate ? "template" : "list"} yet. Add one above.</p>
			) : (
				<ul className="space-y-1">
					{roots.map((t) => (
						<TaskRow key={t.id} task={t} depth={0} children={children} hideDone={hideDone} isTemplate={isTemplate}
							dragId={dragId} setDragId={setDragId} move={move} run={run} listId={list.id} />
					))}
				</ul>
			)}

			{dragId && (
				<div
					onDragOver={(e) => e.preventDefault()}
					onDrop={(e) => { e.preventDefault(); move(dragId, null, "after"); setDragId(null); }}
					className="mt-3 rounded-md border-2 border-dashed border-gray-300 py-3 text-center text-sm text-gray-500"
				>
					Drop here to move to the top level
				</div>
			)}

			<p className="mt-6 text-sm text-gray-500">{isTemplate ? `${tasks.length} tasks` : `${open} open of ${tasks.length}`}</p>
		</section>
	);
}

interface RowProps {
	task: Task;
	depth: number;
	children: Map<string | null, Task[]>;
	hideDone: boolean;
	/** Templates have no completion state or due dates; both are dropped when copied. */
	isTemplate: boolean;
	dragId: string | null;
	setDragId: (id: string | null) => void;
	move: (draggedId: string, targetId: string | null, zone: Zone) => void;
	run: (action: () => Promise<unknown>) => Promise<void>;
	listId: string;
}

function TaskRow(props: RowProps) {
	const { task, depth, children, hideDone, isTemplate, dragId, setDragId, move, run, listId } = props;
	const [collapsed, setCollapsed] = useState(false);
	const [expanded, setExpanded] = useState(false);
	const [editing, setEditing] = useState(false);
	const [title, setTitle] = useState(task.title);
	const [notes, setNotes] = useState(task.notes ?? "");
	const [subtask, setSubtask] = useState("");
	const [zone, setZone] = useState<Zone | null>(null);

	if (!isTemplate && hideDone && task.completed) return null;
	const kids = children.get(task.id) ?? [];
	const update = (data: api.UpdateTaskInput) => run(() => api.updateTask(task.id, data));
	const overdue = task.dueAt && !task.completed && new Date(task.dueAt) < new Date(new Date().toDateString());

	const onDragOver = (e: DragEvent<HTMLDivElement>) => {
		if (!dragId || dragId === task.id) return;
		e.preventDefault();
		const box = e.currentTarget.getBoundingClientRect();
		const y = (e.clientY - box.top) / box.height;
		setZone(y < 0.25 ? "before" : y > 0.75 ? "after" : "inside");
	};

	const saveTitle = () => {
		setEditing(false);
		const next = title.trim();
		if (next && next !== task.title) update({ title: next });
		else setTitle(task.title);
	};

	const zoneStyle = zone === "before" ? "border-t-indigo-500" : zone === "after" ? "border-b-indigo-500"
		: zone === "inside" ? "bg-indigo-50" : "";

	return (
		<li>
			<div
				draggable={!editing}
				onDragStart={(e) => { e.dataTransfer.effectAllowed = "move"; setDragId(task.id); }}
				onDragEnd={() => setDragId(null)}
				onDragOver={onDragOver}
				onDragLeave={() => setZone(null)}
				onDrop={(e) => { e.preventDefault(); if (dragId && zone) move(dragId, task.id, zone); setZone(null); setDragId(null); }}
				style={{ marginLeft: depth * 24 }}
				className={`group flex items-center gap-2 rounded-md border-2 border-l-4 border-transparent bg-white px-2 py-2 shadow-sm ${PRIORITY_BAR[task.priority]} ${zoneStyle} ${dragId === task.id ? "opacity-40" : ""}`}
			>
				<button
					aria-label={collapsed ? "Expand subtasks" : "Collapse subtasks"}
					onClick={() => setCollapsed(!collapsed)}
					className={`w-5 text-gray-400 ${kids.length ? "" : "invisible"}`}
				>{collapsed ? "▸" : "▾"}</button>
				{!isTemplate && (
					<input type="checkbox" aria-label="Completed" checked={task.completed}
						onChange={(e) => update({ completed: e.target.checked })} className="h-4 w-4 accent-gray-800" />
				)}

				{editing ? (
					<input autoFocus value={title} onChange={(e) => setTitle(e.target.value)} onBlur={saveTitle}
						onKeyDown={(e) => { if (e.key === "Enter") saveTitle(); if (e.key === "Escape") { setTitle(task.title); setEditing(false); } }}
						className="flex-1 rounded border border-gray-300 px-1" />
				) : (
					<button onDoubleClick={() => setEditing(true)} onClick={() => setExpanded(!expanded)}
						className={`flex-1 truncate text-left ${task.completed ? "text-gray-400 line-through" : "text-gray-900"}`}>
						{task.title}
						{kids.length > 0 && <span className="ml-2 text-xs text-gray-400">{kids.filter((k) => k.completed).length}/{kids.length}</span>}
					</button>
				)}

				{!isTemplate && task.dueAt && (
					<span className={`text-xs ${overdue ? "font-medium text-rose-600" : "text-gray-500"}`}>
						{new Date(task.dueAt).toLocaleDateString(undefined, { day: "numeric", month: "short", timeZone: "UTC" })}
					</span>
				)}
				<button onClick={() => { if (confirm(`Delete "${task.title}" and its subtasks?`)) run(() => api.deleteTask(task.id)); }}
					className="text-sm text-gray-400 opacity-0 hover:text-rose-600 focus:opacity-100 group-hover:opacity-100">Delete</button>
			</div>

			{expanded && (
				<div style={{ marginLeft: depth * 24 + 36 }} className="my-1 grid gap-2 rounded-md bg-gray-100 p-3 text-sm sm:grid-cols-2">
					<label className="flex flex-col gap-1">Priority
						<select value={task.priority} onChange={(e) => update({ priority: Number(e.target.value) as Priority })}
							className="rounded border border-gray-300 bg-white px-2 py-1">
							{PRIORITY_LABEL.map((l, i) => <option key={l} value={i}>{l}</option>)}
						</select>
					</label>
					{!isTemplate && (
						<label className="flex flex-col gap-1">Due date
							<input type="date" value={task.dueAt?.slice(0, 10) ?? ""}
								onChange={(e) => update({ dueAt: e.target.value ? `${e.target.value}T00:00:00.000Z` : null })}
								className="rounded border border-gray-300 bg-white px-2 py-1" />
						</label>
					)}
					<label className="flex flex-col gap-1 sm:col-span-2">Notes
						<textarea value={notes} rows={3} onChange={(e) => setNotes(e.target.value)}
							onBlur={() => { if (notes !== (task.notes ?? "")) update({ notes: notes || null }); }}
							className="rounded border border-gray-300 bg-white px-2 py-1" />
					</label>
					<form className="flex gap-2 sm:col-span-2" onSubmit={(e) => {
						e.preventDefault();
						const t = subtask.trim();
						if (!t) return;
						setSubtask("");
						setCollapsed(false);
						run(() => api.createTask(listId, { title: t, parentId: task.id }));
					}}>
						<input value={subtask} onChange={(e) => setSubtask(e.target.value)} placeholder="Add a subtask"
							className="flex-1 rounded border border-gray-300 bg-white px-2 py-1" />
						<button className="rounded bg-gray-800 px-3 py-1 text-white">Add subtask</button>
					</form>
				</div>
			)}

			{!collapsed && kids.length > 0 && (
				<ul className="mt-1 space-y-1">
					{kids.map((k) => <TaskRow key={k.id} {...props} task={k} depth={depth + 1} />)}
				</ul>
			)}
		</li>
	);
}
