// Tạo seed/seed.sql từ seed/sample-data.json (dữ liệu thử, chỉ dùng chạy thử trên máy).
// Chạy: node scripts/build-seed.mjs
import { readFileSync, writeFileSync } from 'node:fs';
import { hashPassword, sql } from './lib.mjs';

const root = new URL('..', import.meta.url);
const data = JSON.parse(readFileSync(new URL('seed/sample-data.json', root), 'utf8'));
const CATS = JSON.parse(readFileSync(new URL('shared/default-categories.json', root), 'utf8'));
const out = ['-- Tự sinh bởi scripts/build-seed.mjs. Không sửa tay.', 'PRAGMA foreign_keys = OFF;'];

const personId = new Map(data.people.map((n, i) => [n, i + 1]));
for (const [n, id] of personId) out.push(`INSERT INTO people (id, name) VALUES (${id}, ${sql(n)});`);

let catId = 0, taskId = 0, intakeId = 0;
const SHEET_ID = '13s1LNNcMQNV1vqrdM4EvVxv2EqLSHvO6FLLxoHIP-Jg';

data.projects.forEach((p, pi) => {
  const pid = pi + 1;
  out.push(`INSERT INTO projects (id, code, name) VALUES (${pid}, ${sql(p.code)}, ${sql(p.name)});`);
  out.push(`INSERT INTO access_links (project_id, token) VALUES (${pid}, ${sql(p.token)});`);
  for (const m of p.members) out.push(`INSERT INTO project_members (project_id, person_id, role) VALUES (${pid}, ${personId.get(m)}, ${sql(p.managers.includes(m) ? 'manager' : 'member')});`);
  const cat = {};
  CATS.forEach((c, i) => {
    catId++; cat[`${c.kind}:${c.value}`] = catId;
    out.push(`INSERT INTO categories (id, project_id, kind, value, meaning, sort) VALUES (${catId}, ${pid}, ${sql(c.kind)}, ${sql(c.value)}, ${sql(c.meaning)}, ${i});`);
  });
  p.docs.forEach((d, i) => out.push(`INSERT INTO project_docs (project_id, kind, content, url, sort) VALUES (${pid}, ${sql(d.kind)}, ${sql(d.content)}, ${sql(d.url) === 'NULL' ? "''" : sql(d.url)}, ${i});`));
  const intakeIds = {};
  for (const it of p.intakes) {
    intakeIds[it.key] = ++intakeId;
    out.push(`INSERT INTO intakes (id, project_id, kind, content, zalo_group, sender, occurred_at, status, created_by) VALUES (${intakeId}, ${pid}, ${sql(it.kind)}, ${sql(it.content)}, ${sql(it.zalo_group)}, ${sql(it.sender)}, ${sql(it.occurred_at)}, ${sql(it.status)}, ${sql(it.created_by)});`);
  }
  const insertTask = (t, parent) => {
    const id = ++taskId;
    const ref = t.row ? `${SHEET_ID}:Danh sách công việc:${t.row}` : null;
    out.push(`INSERT INTO tasks (id, project_id, parent_id, title, assignee_id, priority_id, status_id, review_id, review_note, start_date, due_date, blocker, intake_id, external_ref, created_by) VALUES (${id}, ${pid}, ${parent ?? 'NULL'}, ${sql(t.title)}, ${t.a ? personId.get(t.a) : 'NULL'}, ${t.pr ? cat['priority:' + t.pr] : 'NULL'}, ${t.st ? cat['status:' + t.st] : 'NULL'}, ${t.rv ? cat['review:' + t.rv] : 'NULL'}, ${sql(t.review_note || '') === 'NULL' ? "''" : sql(t.review_note)}, ${sql(t.s)}, ${sql(t.due)}, ${t.blocker ? sql(t.blocker) : "''"}, ${t.intake ? intakeIds[t.intake] : 'NULL'}, ${sql(ref)}, 'Dữ liệu thử');`);
    out.push(`INSERT INTO task_events (task_id, field, old_value, new_value, actor_name, actor_kind) VALUES (${id}, 'created', NULL, ${sql(t.title)}, 'Nhập dữ liệu thử', 'import');`);
    (t.children || []).forEach(c => insertTask(c, id));
  };
  p.tasks.forEach(t => insertTask(t));
});

for (const a of data.accounts) out.push(`INSERT INTO accounts (person_id, username, password_hash, is_owner) VALUES (${personId.get(a.person)}, ${sql(a.username)}, ${sql(hashPassword(a.password))}, ${a.is_owner});`);
for (const f of data.feedback) out.push(`INSERT INTO feedback (kind, content, created_by, status) VALUES (${sql(f.kind)}, ${sql(f.content)}, ${sql(f.created_by)}, ${sql(f.status)});`);
out.push('PRAGMA foreign_keys = ON;');

writeFileSync(new URL('seed/seed.sql', root), out.join('\n') + '\n');
console.log(`Đã tạo seed/seed.sql: ${data.projects.length} dự án, ${taskId} việc, ${data.accounts.length} tài khoản.`);
