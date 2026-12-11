import { useEffect, useState } from "react";
import type { FormEvent } from "react";
import * as api from "./api";
import type { WorkflowList } from "./api";
import PrimaryView from "./primary-view";
import Dashboard from "./dashboard";

const Page = {
	Dashboard: 0,
	PrimaryView: 1
} as const;

type Page = typeof Page[keyof typeof Page];

function App() {
	const [lists, setLists] = useState<WorkflowList[]>([]);
	const [selectedId, setSelectedId] = useState<string | null>(null);
	const [newName, setNewName] = useState("");
	const [newTemplateName, setNewTemplateName] = useState("");
	const [renamingId, setRenamingId] = useState<string | null>(null);
	const [renameValue, setRenameValue] = useState("");
	const [online, setOnline] = useState<boolean | null>(null);
	const [error, setError] = useState<string | null>(null);
  const [page, setPage] = useState<Page>(Page.Dashboard);

	const openList = (id: string) => {
		setSelectedId(id);
		setPage(Page.PrimaryView);
	};

	const showDashboard = () => {
		setPage(Page.Dashboard);
		refresh(); // task counts may have changed while editing a list
	};

	const refresh = async () => {
		try {
			const data = await api.getLists();
			setLists(data);
			setSelectedId((cur) =>
				cur && data.some((l) => l.id === cur) ? cur : (data.find((l) => !l.template) ?? data[0])?.id ?? null);
		} catch (e) {
			setError(e instanceof Error ? e.message : String(e));
		}
	};

	useEffect(() => {
		api.getHealth().then(() => setOnline(true), () => setOnline(false));
		refresh();
	}, []);

	const run = async (action: () => Promise<unknown>) => {
		try { setError(null); await action(); await refresh(); }
		catch (e) { setError(e instanceof Error ? e.message : String(e)); }
	};

	const addList = (e: FormEvent) => {
		e.preventDefault();
		const name = newName.trim();
		if (!name) return;
		setNewName("");
		run(async () => openList((await api.createList({ name })).id));
	};

	const addTemplate = (e: FormEvent) => {
		e.preventDefault();
		const name = newTemplateName.trim();
		if (!name) return;
		setNewTemplateName("");
		run(async () => openList((await api.createList({ name, template: true })).id));
	};

	/** Template -> list ("use") or list -> template ("save as"). */
	const copy = (source: WorkflowList, asTemplate: boolean) => {
		const name = prompt(asTemplate ? "Name for the new template" : "Name for the new list", source.name)?.trim();
		if (!name) return;
		run(async () => openList((await api.copyList(source.id, { name, template: asTemplate })).id));
	};

	const changeCategory = (list: WorkflowList, category: string) =>
		run(() => api.updateList(list.id, { category }));

	const saveRename = (list: WorkflowList) => {
		setRenamingId(null);
		const name = renameValue.trim();
		if (name && name !== list.name) run(() => api.updateList(list.id, { name }));
	};

	const selected = lists.find((l) => l.id === selectedId);
	const plainLists = lists.filter((l) => !l.template);
	const templates = lists.filter((l) => l.template);
	// Every category currently in use by any list or template, A-Z.
	const categories = [...new Set(lists.map((l) => l.category).filter(Boolean))]
		.sort((a, b) => a.localeCompare(b, undefined, { sensitivity: "base" }));

	const renderItem = (list: WorkflowList) =>
		renamingId === list.id ? (
			<input key={list.id} autoFocus value={renameValue}
				onChange={(e) => setRenameValue(e.target.value)} onBlur={() => saveRename(list)}
				onKeyDown={(e) => { if (e.key === "Enter") saveRename(list); if (e.key === "Escape") setRenamingId(null); }}
				className="w-full rounded-md border border-gray-300 px-3 py-2" />
		) : (
			<div key={list.id} className={`group flex items-center rounded-md ${list.id === selectedId && page === Page.PrimaryView ? "bg-white shadow-sm" : "hover:bg-gray-200"}`}>
				<button onClick={() => openList(list.id)}
					onDoubleClick={() => { setRenamingId(list.id); setRenameValue(list.name); }}
					className="flex-1 truncate px-3 py-2 text-left text-gray-800">{list.name}</button>
				<button aria-label={`Delete ${list.name}`}
					onClick={() => { if (confirm(`Delete "${list.name}" and all its tasks?`)) run(() => api.deleteList(list.id)); }}
					className="px-2 text-gray-400 opacity-0 hover:text-rose-600 focus:opacity-100 group-hover:opacity-100">x</button>
			</div>
		);

	return (
		<div className="flex min-h-screen flex-col bg-gray-50">
			<nav className="flex h-16 shrink-0 items-center justify-between bg-gray-800 px-6">
				<h1 className="text-lg font-semibold text-white">Workflow</h1>
				<span className="flex items-center gap-2 text-sm text-gray-300">
					{ online === null ? 
					  <><span className="h-2 w-2 rounded-full bg-gray-500"></span> Connecting</>
					: online ? 
					  <></>
					: <><span className="h-2 w-2 rounded-full bg-rose-500"></span> API unreachable</>
					}
				</span>
			</nav>

			<div className="flex min-h-0 flex-1 flex-col md:flex-row">
				<aside className="shrink-0 border-gray-200 bg-gray-100 p-6 md:w-80 md:border-r">
					<button onClick={showDashboard} aria-current={page === Page.Dashboard ? "page" : undefined}
						className={`w-full rounded-full p-4 py-2 text-left shadow-sm ${page === Page.Dashboard ? "bg-white" : "bg-gray-200 hover:bg-gray-300"}`}>
						<h2 className="text-lg font-semibold">Dashboard</h2>
					</button>
					<h2 className="mb-1 mt-4 text-lg font-semibold tracking-wide text-gray-800">Lists</h2>
					<nav className="space-y-1" aria-label="Lists">{plainLists.map(renderItem)}</nav>
					<form onSubmit={addList} className="mt-3">
						<input value={newName} onChange={(e) => setNewName(e.target.value)} placeholder="New list"
							className="w-full rounded-md border border-gray-300 bg-white px-3 py-2" />
					</form>

					<h2 className="mb-1 mt-4 text-lg font-semibold tracking-wide text-gray-800">Templates</h2>
					<nav className="space-y-1" aria-label="Templates">
						{templates.length === 0 && <p className="px-3 py-1 text-sm text-gray-500">No templates yet.</p>}
						{templates.map(renderItem)}
					</nav>
					<form onSubmit={addTemplate} className="mt-3">
						<input value={newTemplateName} onChange={(e) => setNewTemplateName(e.target.value)} placeholder="New template"
							className="w-full rounded-md border border-gray-300 bg-white px-3 py-2" />
					</form>

					<h2 className="mb-1 mt-4 text-lg font-semibold tracking-wide text-gray-800">Archive</h2>
				</aside>

				<main className="min-w-0 flex-1 overflow-y-auto p-6">
					{error && <p role="alert" className="mx-auto mb-4 max-w-3xl rounded-md bg-rose-50 px-3 py-2 text-sm text-rose-700">{error}</p>}
					{page == Page.Dashboard ? <Dashboard lists={lists} onOpen={openList} categories={categories} /> :
					<div className="mx-auto max-w-3xl">
						{selected ? <PrimaryView key={selected.id} list={selected} categories={categories}
							onCategoryChange={(category) => changeCategory(selected, category)}
							onCopy={(asTemplate) => copy(selected, asTemplate)} />
						: <p className="py-12 text-center text-gray-500">Create a list in the sidebar to get started.</p>}
					</div>
					}
				</main>
			</div>
		</div>
	);
}

export default App;
