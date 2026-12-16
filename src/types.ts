export type Level = 'owner' | 'manager' | 'member';
export type Cat = { id: number; kind: 'status' | 'priority' | 'review' | 'section'; value: string; meaning: string };
export type Member = { id: number; name: string; role: 'manager' | 'member'; active: number };
export type Task = {
  id: number; project_id: number; parent_id: number | null; section_id: number | null; title: string; description: string;
  assignee_id: number | null; priority_id: number | null; status_id: number | null; review_id: number | null; review_note: string; reviewer_id: number | null;
  start_date: string | null; due_date: string | null; submit_date: string | null; note: string; blocker: string; links: string[];
  intake_id: number | null; version: number; created_by: string; created_at: string; updated_at: string;
  archived_at: string | null; assigned_at: string | null;
};
export type Intake = {
  id: number; project_id: number; kind: 'yeu_cau_kh' | 'phan_hoi_kh' | 'noi_bo'; content: string; source: string;
  zalo_group: string; sender: string; occurred_at: string | null; status: 'new' | 'task' | 'ack'; created_by: string; created_at: string; links: string[];
};
export type Doc = { id: number; project_id: number; kind: 'info' | 'convention'; content: string; url: string; sort: number; created_by: string };
export type Project = { id: number; code: string; name: string; description: string; status: string };
export type Boot = {
  project: Project; level: Level; me: { personId: number; name: string; username: string } | null;
  members: Member[]; categories: Cat[]; tasks: Task[]; intakes: Intake[]; docs: Doc[]; linkToken: string | null;
};
export type MeInfo = {
  account: { name: string; username: string; isOwner: boolean; personId: number } | null;
  projects: { id: number; code: string; name: string; status: string; level: Level }[];
};
export type TaskEvent = { field: string; label: string; old_value: string | null; new_value: string | null; actor_name: string; actor_kind: string; at: string };
export type Feedback = { id: number; project_id: number | null; project_name: string | null; kind: 'loi' | 'de_xuat'; content: string; status: string; created_by: string; created_at: string };
