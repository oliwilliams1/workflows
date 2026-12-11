const API_URL = import.meta.env.VITE_API_URL;

export interface WorkflowList {
	id: string;
	name: string;
	position: number;
	createdAt: string;
	updatedAt: string;
	template: boolean;
	category: string;
	/** Total tasks, subtasks included. Only returned by GET /api/lists. */
	taskCount?: number;
	/** Completed tasks, subtasks included. Only returned by GET /api/lists. */
	completedCount?: number;
}

export type Priority = 0 | 1 | 2 | 3;

export interface Task {
	id: string;
	listId: string;
	parentId: string | null;
	title: string;
	notes: string | null;
	completed: boolean;
	priority: Priority;
	position: number;
	dueAt: string | null;
	createdAt: string;
	updatedAt: string;
}

export interface CreateTaskInput {
	title: string;
	parentId?: string | null;
	notes?: string | null;
	priority?: Priority;
	dueAt?: string | null;
}

export type UpdateTaskInput = Partial<
	Pick<Task, "title" | "notes" | "completed" | "priority" | "position" | "dueAt" | "parentId">
>;

export interface ReorderItem {
	id: string;
	position: number;
	parentId: string | null;
}

async function request<T>(endpoint: string, options: RequestInit = {}): Promise<T> {
	const response = await fetch(`${API_URL}${endpoint}`, {
		...options,
		credentials: "include",
		headers: { "Content-Type": "application/json", ...options.headers }
	});

	if (response.status === 204) return undefined as T;

	const data = await response.json().catch(() => null);
	if (!response.ok) {
		throw new Error(data?.error?.message ?? `API error: ${response.status}`);
	}
	return data as T;
}

const send = (method: string, body?: unknown): RequestInit => ({
	method,
	body: body === undefined ? undefined : JSON.stringify(body)
});

// Lists
export const getLists = () => request<WorkflowList[]>("/api/lists");
export const createList = (data: { name: string; template?: boolean; category?: string }) =>
	request<WorkflowList>("/api/lists", send("POST", data));
export const updateList = (id: string, data: { name?: string; position?: number; template?: boolean; category?: string }) =>
	request<WorkflowList>(`/api/lists/${id}`, send("PATCH", data));
export const deleteList = (id: string) => request<void>(`/api/lists/${id}`, send("DELETE"));
/**
 * Copies a list's tasks into a new list. Use `{ template: false }` on a
 * template to create a list from it, or `{ template: true }` on a list to
 * save it as a template.
 */
export const copyList = (id: string, data: { name?: string; template?: boolean; category?: string }) =>
	request<WorkflowList>(`/api/lists/${id}/copy`, send("POST", data));

// Tasks
export const getTasks = (listId: string) => request<Task[]>(`/api/lists/${listId}/tasks`);
export const createTask = (listId: string, data: CreateTaskInput) =>
	request<Task>(`/api/lists/${listId}/tasks`, send("POST", data));
export const updateTask = (id: string, data: UpdateTaskInput) =>
	request<Task>(`/api/tasks/${id}`, send("PATCH", data));
export const deleteTask = (id: string) => request<void>(`/api/tasks/${id}`, send("DELETE"));
export const reorderTasks = (listId: string, items: ReorderItem[]) =>
	request<Task[]>(`/api/lists/${listId}/tasks/reorder`, send("POST", { items }));

// Health
export const getHealth = () => request<{ status: string; service: string }>("/api/health");
