import Dexie, { type EntityTable } from "dexie";

export type Note = {
  id: string;
  kind: "text" | "voice" | "photo";
  text: string;      // reviewed by the user
  noteDate: string;  // YYYY-MM-DD, anchor for "tomorrow", "Friday"
  createdAt: number;
  summary?: string;
  trace?: string[];
};

export type Source = "claimed" | "confirmed"; // by agent / by you

export type Task = {
  id: string;
  title: string;
  noteIds: string[];
  owner?: { name: string; source: Source; evidence?: string };
  nobodyYet?: boolean;
  due?: { date: string; source: Source; evidence?: string };
  priority: "low" | "normal" | "high";
  done: boolean;
  doing?: boolean;
};

export type Answer = { id: string; question: string; answer: string };

export type AgentAction = {
  id: string;
  taskId: string;
  tool: "add_task" | "update_task";
  before?: Task; // empty for add, so undo = delete
  after: Task;
  status: "pending" | "confirmed" | "undone";
  at: number;
};

export const db = new Dexie("organiser") as Dexie & {
  notes: EntityTable<Note, "id">;
  tasks: EntityTable<Task, "id">;
  answers: EntityTable<Answer, "id">;
  actions: EntityTable<AgentAction, "id">;
};

db.version(1).stores({
  notes: "id, createdAt",
  tasks: "id",
  answers: "id",
  actions: "id, status, at",
});