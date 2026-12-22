// API trong phạm vi một dự án: /api/p/:pid/...
import { Hono } from 'hono';
import { type Env, type C, type Level, fail, levelFor, isMgr, actorFor } from './context';
import { randomToken } from './auth';
import { INTAKE_KINDS } from '../shared/defaults';

export const project = new Hono<Env>();

type Cat = { id: number; kind: string; value: string; meaning: string };
type TaskRow = Record<string, any> & { id: number; project_id: number; version: number };

async function need(c: C, min: 'member' | 'manager'): Promise<{ pid: number; level: Level }> {
  const pid = Number(c.req.param('pid'));
  if (!Number.isInteger(pid) || pid <= 0) fail(404, 'Không tìm thấy dự án');
  const level = await levelFor(c, pid);
  if (!level) fail(403, 'Bạn chưa có quyền vào dự án này. Hãy mở lại link dự án.');
  if (min === 'manager' && !isMgr(level)) fail(403, 'Chỉ người quản lý dự án làm được thao tác này');
  return { pid, level: level! };
}

const str = (v: unknown, max = 2000) => (typeof v === 'string' ? v.trim().slice(0, max) : '');
const dateOrNull = (v: unknown) => {
  if (v === null || v === '' || v === undefined) return null;
  if (typeof v !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(v)) fail(400, 'Ngày không hợp lệ');
  return v as string;
};

async function categories(c: C, pid: number) {
  const r = await c.env.DB.prepare('SELECT id, kind, value, meaning FROM categories WHERE project_id = ? ORDER BY kind, sort, id').bind(pid).all<Cat>();
  return r.results;
}
async function memberIds(c: C, pid: number) {
  const r = await c.env.DB.prepare('SELECT person_id FROM project_members WHERE project_id = ? AND active = 1').bind(pid).all<{ person_id: number }>();
  return new Set(r.results.map(x => x.person_id));
}

// Danh sách link/đường dẫn lưu dạng JSON trong một cột TEXT.
const cleanLinks = (v: unknown) => (Array.isArray(v) ? v.map(x => str(x, 500)).filter(Boolean).slice(0, 50) : []);
const intakeOut = (r: any) => r && ({ ...r, links: JSON.parse(r.links || '[]') });

const TASK_SELECT = `SELECT t.*, (SELECT max(at) FROM task_events e WHERE e.task_id = t.id AND e.field = 'assignee_id') AS assigned_at FROM tasks t`;

// ---------- Tải toàn bộ dữ liệu của dự án ----------
project.get('/:pid/bootstrap', async c => {
  const { pid, level } = await need(c, 'member');
  const db = c.env.DB;
  const mgr = isMgr(level);
  const [proj, members, cats, tasks, intakes, docs, link] = await Promise.all([
    db.prepare('SELECT id, code, name, description, status FROM projects WHERE id = ?').bind(pid).first(),
    db.prepare(`SELECT p.id, p.name, m.role, m.active FROM project_members m JOIN people p ON p.id = m.person_id WHERE m.project_id = ? ORDER BY m.active DESC, p.name`).bind(pid).all(),
    categories(c, pid),
    db.prepare(`${TASK_SELECT} WHERE t.project_id = ? AND t.deleted_at IS NULL ORDER BY t.id`).bind(pid).all(),
    db.prepare('SELECT * FROM intakes WHERE project_id = ? AND deleted_at IS NULL ORDER BY coalesce(occurred_at, created_at) DESC').bind(pid).all(),
    db.prepare('SELECT * FROM project_docs WHERE project_id = ? ORDER BY kind, sort, id').bind(pid).all(),
    mgr ? db.prepare('SELECT token FROM access_links WHERE project_id = ? AND member_id IS NULL AND revoked_at IS NULL ORDER BY id DESC').bind(pid).first<{ token: string }>() : null,
  ]);
  const acc = c.get('account');
  const accIsMember = acc ? members.results.some((m: any) => m.id === acc.person_id && m.active) : false;
  return c.json({
    project: proj, level,
    // Người có tài khoản thao tác bằng tên của tài khoản, không cần chọn tên.
    me: acc && (level !== 'member' || accIsMember) ? { personId: acc.person_id, name: acc.name, username: acc.username } : null,
    members: members.results, categories: cats,
    tasks: tasks.results.map((t: any) => ({ ...t, links: JSON.parse(t.links || '[]') })),
    intakes: intakes.results.map(intakeOut), docs: docs.results,
    linkToken: link?.token ?? null,
  });
});

// ---------- Công việc ----------
async function loadTask(c: C, pid: number, tid: number) {
  const t = await c.env.DB.prepare(`${TASK_SELECT} WHERE t.id = ? AND t.project_id = ? AND t.deleted_at IS NULL`).bind(tid, pid).first<TaskRow>();
  if (!t) fail(404, 'Không tìm thấy công việc');
  return t!;
}

function checkCat(cats: Cat[], id: unknown, kind: string): number | null {
  if (id === null || id === undefined || id === '') return null;
  const cat = cats.find(x => x.id === Number(id) && x.kind === kind);
  if (!cat) fail(400, 'Giá trị danh mục không hợp lệ');
  return cat!.id;
}

project.post('/:pid/tasks', async c => {
  const { pid, level } = await need(c, 'member');
  const actor = await actorFor(c, pid, level);
  const b = await c.req.json<Record<string, any>>();
  const title = str(b.title, 300);
  if (!title) fail(400, 'Nhập tên công việc');
  const cats = await categories(c, pid);
  const members = await memberIds(c, pid);
  const assignee = b.assignee_id ? Number(b.assignee_id) : null;
  if (assignee && !members.has(assignee)) fail(400, 'Người phụ trách không thuộc dự án');
  let parent: number | null = null;
  // Việc con luôn theo hạng mục của việc cha.
  let section = checkCat(cats, b.section_id, 'section');
  if (b.parent_id) {
    const p = await loadTask(c, pid, Number(b.parent_id));
    if (p.parent_id) fail(400, 'Bản đầu chỉ hỗ trợ việc con một cấp');
    if (p.archived_at) fail(400, 'Việc cha đã lưu trữ, hãy khôi phục trước khi thêm việc con');
    parent = p.id;
    section = p.section_id ?? null;
  }
  let intake: number | null = null, intakeLinks: string[] = [];
  if (b.intake_id) {
    const it = await c.env.DB.prepare('SELECT id, links FROM intakes WHERE id = ? AND project_id = ? AND deleted_at IS NULL').bind(Number(b.intake_id), pid).first<{ id: number; links: string }>();
    if (!it) fail(400, 'Mục tiếp nhận không thuộc dự án');
    intake = it!.id;
    intakeLinks = JSON.parse(it!.links || '[]');
  }
  const doing = cats.find(x => x.kind === 'status' && x.meaning === 'doing');
  const status = b.status_id !== undefined ? checkCat(cats, b.status_id, 'status') : assignee ? doing?.id ?? null : null;
  // Tạo việc từ mục tiếp nhận thì mang theo tài liệu liên quan của mục đó.
  const links = [...new Set([...cleanLinks(b.links), ...intakeLinks])];
  const res = await c.env.DB.prepare(
    `INSERT INTO tasks (project_id, parent_id, section_id, title, description, assignee_id, priority_id, status_id, start_date, due_date, note, blocker, links, intake_id, created_by)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?) RETURNING id`
  ).bind(pid, parent, section, title, str(b.description, 5000), assignee, checkCat(cats, b.priority_id, 'priority'), status,
    dateOrNull(b.start_date) ?? new Date().toISOString().slice(0, 10), dateOrNull(b.due_date), str(b.note), str(b.blocker), JSON.stringify(links), intake, actor.name)
    .first<{ id: number }>();
  const id = res!.id;
  const stmts = [c.env.DB.prepare(`INSERT INTO task_events (task_id, field, old_value, new_value, actor_name, actor_kind) VALUES (?, 'created', NULL, ?, ?, ?)`).bind(id, title, actor.name, actor.kind)];
  if (assignee) stmts.push(c.env.DB.prepare(`INSERT INTO task_events (task_id, field, old_value, new_value, actor_name, actor_kind) VALUES (?, 'assignee_id', NULL, ?, ?, ?)`).bind(id, await personName(c, assignee), actor.name, actor.kind));
  if (intake) stmts.push(c.env.DB.prepare(`UPDATE intakes SET status = 'task' WHERE id = ?`).bind(intake));
  await c.env.DB.batch(stmts);
  return c.json(await loadTaskOut(c, pid, id), 201);
});

async function personName(c: C, id: number | null) {
  if (!id) return null;
  return (await c.env.DB.prepare('SELECT name FROM people WHERE id = ?').bind(id).first<{ name: string }>())?.name ?? String(id);
}
async function loadTaskOut(c: C, pid: number, id: number) {
  const t = await loadTask(c, pid, id);
  return { ...t, links: JSON.parse(t.links || '[]') };
}

const FIELD_LABEL: Record<string, string> = {
  title: 'Tên công việc', section_id: 'Hạng mục', description: 'Mô tả', assignee_id: 'Người phụ trách', priority_id: 'Mức ưu tiên', status_id: 'Trạng thái',
  reviewer_id: 'Người kiểm', review_id: 'Trạng thái người kiểm', review_note: 'Ghi chú người kiểm', start_date: 'Ngày bắt đầu', due_date: 'Hạn hoàn thành', submit_date: 'Ngày nộp hồ sơ',
  note: 'Lưu ý', blocker: 'Vướng mắc', links: 'Tài liệu liên quan', archived: 'Lưu trữ',
};

project.patch('/:pid/tasks/:tid', async c => {
  const { pid, level } = await need(c, 'member');
  const actor = await actorFor(c, pid, level);
  const mgr = isMgr(level);
  const t = await loadTask(c, pid, Number(c.req.param('tid')));
  const b = await c.req.json<Record<string, any>>();
  if (Number(b.version) !== t.version) {
    fail(409, 'Công việc vừa được người khác cập nhật. Dữ liệu mới đã được tải lại, hãy kiểm tra rồi thao tác lại.', { task: { ...t, links: JSON.parse(t.links || '[]') } });
  }
  const cats = await categories(c, pid);
  const catName = (id: number | null) => (id ? cats.find(x => x.id === id)?.value ?? null : null);
  const next: Record<string, any> = {};

  if ('title' in b) { next.title = str(b.title, 300); if (!next.title) fail(400, 'Tên công việc không được để trống'); }
  for (const f of ['description', 'note', 'blocker'] as const) if (f in b) next[f] = str(b[f], 5000);
  for (const f of ['start_date', 'due_date', 'submit_date'] as const) if (f in b) next[f] = dateOrNull(b[f]);
  if ('links' in b) next.links = JSON.stringify(Array.isArray(b.links) ? b.links.map((x: unknown) => str(x, 500)).filter(Boolean) : []);
  if ('assignee_id' in b) {
    const a = b.assignee_id ? Number(b.assignee_id) : null;
    if (a && !(await memberIds(c, pid)).has(a)) fail(400, 'Chỉ chuyển việc cho thành viên trong cùng dự án');
    next.assignee_id = a;
  }
  if ('priority_id' in b) next.priority_id = checkCat(cats, b.priority_id, 'priority');
  if ('section_id' in b) {
    if (t.parent_id) fail(400, 'Việc con theo hạng mục của việc cha, hãy đổi ở việc cha');
    next.section_id = checkCat(cats, b.section_id, 'section');
  }
  if ('status_id' in b) next.status_id = checkCat(cats, b.status_id, 'status');
  // Người kiểm tự chọn tên mình (hoặc bỏ tên mình); người quản lý chọn được bất kỳ thành viên nào.
  // Trạng thái người kiểm thì ai trong dự án cũng đổi được.
  if ('reviewer_id' in b) {
    const r = b.reviewer_id ? Number(b.reviewer_id) : null;
    if (r && !(await memberIds(c, pid)).has(r)) fail(400, 'Người kiểm phải là thành viên trong dự án');
    if (!mgr && r !== actor.personId && !(r === null && t.reviewer_id === actor.personId)) fail(403, 'Chỉ tự chọn hoặc bỏ tên của chính bạn ở cột Người kiểm');
    next.reviewer_id = r;
  }
  if ('review_id' in b) next.review_id = checkCat(cats, b.review_id, 'review');
  if ('review_note' in b) next.review_note = str(b.review_note, 1000);
  // Ai trong dự án cũng lưu trữ và khôi phục được. Khôi phục việc con mà việc cha còn lưu trữ thì khôi phục cả việc cha.
  if ('archived' in b) next.archived_at = b.archived ? t.archived_at ?? new Date().toISOString() : null;
  const restoreParent = 'archived' in b && !b.archived && t.parent_id
    ? await c.env.DB.prepare('SELECT id FROM tasks WHERE id = ? AND archived_at IS NOT NULL AND deleted_at IS NULL').bind(t.parent_id).first<{ id: number }>() : null;
  // Báo hoàn thành (hoặc báo lại sau khi bị trả về) luôn đưa việc về trạng thái chờ duyệt.
  const doneId = cats.find(x => x.kind === 'status' && x.meaning === 'done')?.id;
  if (next.status_id === doneId && !('review_id' in b)) next.review_id = null;
  if ('status_id' in next && next.status_id !== doneId && !('review_id' in b)) next.review_id = null;

  const changed = Object.keys(next).filter(k => (k === 'archived_at' ? (t.archived_at ?? null) !== next.archived_at : (t[k] ?? null) !== next[k]));
  if (!changed.length && !restoreParent) return c.json(await loadTaskOut(c, pid, t.id));

  const display = async (k: string, v: any) => {
    if (k === 'assignee_id' || k === 'reviewer_id') return personName(c, v);
    if (['priority_id', 'status_id', 'review_id', 'section_id'].includes(k)) return catName(v);
    if (k === 'archived_at') return v ? 'Đã lưu trữ' : 'Đang dùng';
    if (k === 'links') return JSON.parse(v).join('\n');
    return v;
  };
  const sets = changed.map(k => `${k} = ?, `).join('');
  const ts = new Date().toISOString();
  const stmts = [
    c.env.DB.prepare(`UPDATE tasks SET ${sets}version = version + 1, updated_at = ? WHERE id = ? AND version = ?`)
      .bind(...changed.map(k => next[k]), ts, t.id, t.version),
  ];
  // Chỉ ghi lịch sử nếu chính lệnh UPDATE ở trên thành công (chống ghi đè khi hai người sửa cùng lúc).
  for (const k of changed) {
    stmts.push(c.env.DB.prepare(`INSERT INTO task_events (task_id, field, old_value, new_value, actor_name, actor_kind)
      SELECT ?, ?, ?, ?, ?, ? WHERE EXISTS (SELECT 1 FROM tasks WHERE id = ? AND version = ? AND updated_at = ?)`)
      .bind(t.id, k, await display(k, t[k]), await display(k, next[k]), actor.name, actor.kind, t.id, t.version + 1, ts));
  }
  // Đổi hạng mục của việc cha thì việc con đổi theo (giao diện luôn hiện việc con theo việc cha nên không tăng version).
  if (changed.includes('section_id')) {
    stmts.push(c.env.DB.prepare(`UPDATE tasks SET section_id = ? WHERE parent_id = ? AND EXISTS (SELECT 1 FROM tasks WHERE id = ? AND version = ? AND updated_at = ?)`)
      .bind(next.section_id, t.id, t.id, t.version + 1, ts));
  }
  // Lưu trữ việc cha: việc con đang dùng đi theo, cùng mốc archived_at. Khôi phục việc cha: chỉ các việc con cùng mốc đó
  // trở lại, việc con đã lưu trữ riêng từ trước thì giữ nguyên. Lịch sử ghi trước khi đổi vì điều kiện dựa vào mốc cũ.
  const setArchived = (where: string, id: number, from: string | null, to: string | null) => {
    const cond = `${where} = ?1 AND project_id = ?2 AND deleted_at IS NULL AND archived_at IS ?3
      AND EXISTS (SELECT 1 FROM tasks s WHERE s.id = ?4 AND s.version = ?5 AND s.updated_at = ?6)`;
    const args = [id, pid, from, t.id, t.version + 1, ts];
    stmts.push(
      c.env.DB.prepare(`INSERT INTO task_events (task_id, field, old_value, new_value, actor_name, actor_kind)
        SELECT id, 'archived_at', ?7, ?8, ?9, ?10 FROM tasks WHERE ${cond}`)
        .bind(...args, from ? 'Đã lưu trữ' : 'Đang dùng', to ? 'Đã lưu trữ' : 'Đang dùng', actor.name, actor.kind),
      c.env.DB.prepare(`UPDATE tasks SET archived_at = ?7, version = version + 1, updated_at = ?6 WHERE ${cond}`).bind(...args, to));
  };
  if (changed.includes('archived_at') && !t.parent_id) setArchived('parent_id', t.id, t.archived_at ?? null, next.archived_at);
  if (restoreParent) setArchived('id', restoreParent.id, (await loadTask(c, pid, restoreParent.id)).archived_at ?? null, null);
  const [upd] = await c.env.DB.batch(stmts);
  if (!upd.meta.changes) {
    fail(409, 'Công việc vừa được người khác cập nhật. Dữ liệu mới đã được tải lại, hãy kiểm tra rồi thao tác lại.', { task: await loadTaskOut(c, pid, t.id) });
  }
  return c.json(await loadTaskOut(c, pid, t.id));
});

// Xóa việc (người quản lý): chỉ việc đã lưu trữ hoặc đã hoàn thành (người kiểm đã duyệt).
// Xóa mềm kèm các việc con; dữ liệu và lịch sử vẫn còn trong bản xuất.
project.delete('/:pid/tasks/:tid', async c => {
  const { pid, level } = await need(c, 'manager');
  const actor = await actorFor(c, pid, level);
  const t = await loadTask(c, pid, Number(c.req.param('tid')));
  const cats = await categories(c, pid);
  const mean = (id: number | null) => cats.find(x => x.id === id)?.meaning;
  const done = mean(t.status_id) === 'done' && mean(t.review_id) === 'done';
  if (!t.archived_at && !done) fail(400, 'Chỉ xóa được việc đã lưu trữ hoặc đã hoàn thành');
  const ts = new Date().toISOString();
  await c.env.DB.batch([
    c.env.DB.prepare('UPDATE tasks SET deleted_at = ?, version = version + 1, updated_at = ? WHERE project_id = ? AND (id = ? OR parent_id = ?) AND deleted_at IS NULL').bind(ts, ts, pid, t.id, t.id),
    c.env.DB.prepare(`INSERT INTO task_events (task_id, field, old_value, new_value, actor_name, actor_kind) VALUES (?, 'deleted', NULL, ?, ?, ?)`).bind(t.id, t.title, actor.name, actor.kind),
    // Mục tiếp nhận không còn việc nào thì quay về "Chưa xử lý" để không bị bỏ sót.
    c.env.DB.prepare(`UPDATE intakes SET status = 'new' WHERE project_id = ?1 AND status = 'task'
      AND id IN (SELECT intake_id FROM tasks WHERE project_id = ?1 AND (id = ?2 OR parent_id = ?2) AND intake_id IS NOT NULL)
      AND NOT EXISTS (SELECT 1 FROM tasks t WHERE t.intake_id = intakes.id AND t.deleted_at IS NULL)`).bind(pid, t.id),
  ]);
  return c.json({ ok: true });
});

project.get('/:pid/tasks/:tid/events', async c => {
  const { pid } = await need(c, 'member');
  const t = await loadTask(c, pid, Number(c.req.param('tid')));
  const r = await c.env.DB.prepare('SELECT field, old_value, new_value, actor_name, actor_kind, at FROM task_events WHERE task_id = ? ORDER BY id DESC').bind(t.id).all();
  return c.json(r.results.map((e: any) => ({ ...e, label: FIELD_LABEL[e.field] ?? e.field })));
});

// ---------- Tiếp nhận ----------
project.post('/:pid/intakes', async c => {
  const { pid, level } = await need(c, 'member');
  const actor = await actorFor(c, pid, level);
  const b = await c.req.json<Record<string, any>>();
  const content = str(b.content, 10000);
  if (!content) fail(400, 'Dán nội dung cần xử lý');
  if (!(b.kind in INTAKE_KINDS)) fail(400, 'Chọn loại nội dung');
  const occurred = typeof b.occurred_at === 'string' && b.occurred_at ? new Date(b.occurred_at).toISOString() : null;
  const r = await c.env.DB.prepare(
    `INSERT INTO intakes (project_id, kind, content, source, zalo_group, sender, occurred_at, created_by, links) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?) RETURNING *`
  ).bind(pid, b.kind, content, str(b.source, 100) || 'zalo', str(b.zalo_group, 200), str(b.sender, 200), occurred, actor.name, JSON.stringify(cleanLinks(b.links))).first();
  return c.json(intakeOut(r), 201);
});

project.patch('/:pid/intakes/:iid', async c => {
  const { pid, level } = await need(c, 'member');
  await actorFor(c, pid, level);
  const b = await c.req.json<Record<string, any>>();
  // Đổi trạng thái và/hoặc sửa nội dung đã tiếp nhận. Chỉ cập nhật trường được gửi lên.
  const set: string[] = [], val: unknown[] = [];
  if ('status' in b) {
    if (!['new', 'task', 'ack'].includes(b.status)) fail(400, 'Trạng thái không hợp lệ');
    set.push('status = ?'); val.push(b.status);
  }
  if ('content' in b) {
    const content = str(b.content, 10000);
    if (!content) fail(400, 'Nội dung không được để trống');
    set.push('content = ?'); val.push(content);
  }
  if ('kind' in b) {
    if (!(b.kind in INTAKE_KINDS)) fail(400, 'Chọn loại nội dung');
    set.push('kind = ?'); val.push(b.kind);
  }
  if ('zalo_group' in b) { set.push('zalo_group = ?'); val.push(str(b.zalo_group, 200)); }
  if ('sender' in b) { set.push('sender = ?'); val.push(str(b.sender, 200)); }
  if ('links' in b) { set.push('links = ?'); val.push(JSON.stringify(cleanLinks(b.links))); }
  if ('occurred_at' in b) {
    const d = typeof b.occurred_at === 'string' && b.occurred_at ? new Date(b.occurred_at) : null;
    if (d && isNaN(d.getTime())) fail(400, 'Thời điểm không hợp lệ');
    set.push('occurred_at = ?'); val.push(d ? d.toISOString() : null);
  }
  if (!set.length) fail(400, 'Không có gì để cập nhật');
  const r = await c.env.DB.prepare(`UPDATE intakes SET ${set.join(', ')} WHERE id = ? AND project_id = ? AND deleted_at IS NULL RETURNING *`)
    .bind(...val, Number(c.req.param('iid')), pid).first();
  if (!r) fail(404, 'Không tìm thấy mục tiếp nhận');
  return c.json(intakeOut(r));
});

// Xóa mục tiếp nhận (người quản lý). Xóa mềm; việc đã tạo từ mục này vẫn giữ nguyên.
project.delete('/:pid/intakes/:iid', async c => {
  const { pid } = await need(c, 'manager');
  const r = await c.env.DB.prepare('UPDATE intakes SET deleted_at = ? WHERE id = ? AND project_id = ? AND deleted_at IS NULL')
    .bind(new Date().toISOString(), Number(c.req.param('iid')), pid).run();
  if (!r.meta.changes) fail(404, 'Không tìm thấy mục tiếp nhận');
  return c.json({ ok: true });
});

// ---------- Thông tin & quy ước: thành viên được thêm, chỉ chủ web sửa và xóa ----------
async function needOwner(c: C) {
  const r = await need(c, 'member');
  if (r.level !== 'owner') fail(403, 'Chỉ chủ web được sửa hoặc xóa mục này');
  return r;
}
project.post('/:pid/docs', async c => {
  const { pid, level } = await need(c, 'member');
  const actor = await actorFor(c, pid, level);
  const b = await c.req.json<Record<string, any>>();
  if (!['info', 'convention'].includes(b.kind)) fail(400, 'Loại không hợp lệ');
  const content = str(b.content, 5000);
  if (!content) fail(400, 'Nhập nội dung');
  const r = await c.env.DB.prepare(`INSERT INTO project_docs (project_id, kind, content, url, sort, created_by) VALUES (?, ?, ?, ?, (SELECT coalesce(max(sort), 0) + 1 FROM project_docs WHERE project_id = ?), ?) RETURNING *`)
    .bind(pid, b.kind, content, str(b.url, 500), pid, actor.name).first();
  return c.json(r, 201);
});
project.patch('/:pid/docs/:did', async c => {
  const { pid } = await needOwner(c);
  const b = await c.req.json<Record<string, any>>();
  const content = str(b.content, 5000);
  if (!content) fail(400, 'Nhập nội dung');
  const r = await c.env.DB.prepare('UPDATE project_docs SET content = ?, url = ? WHERE id = ? AND project_id = ? RETURNING *').bind(content, str(b.url, 500), Number(c.req.param('did')), pid).first();
  if (!r) fail(404, 'Không tìm thấy mục');
  return c.json(r);
});
// Hình ảnh trong nội dung: trình duyệt gửi ảnh đã thu nhỏ dưới dạng data URL (JSON để giữ lớp chống CSRF).
const IMG_MIMES = ['image/jpeg', 'image/png', 'image/webp', 'image/gif'];
const IMG_MAX = 1_500_000;
// Thành viên cũng tải được (ảnh chụp Zalo trong mục tiếp nhận); người vào bằng link phải chọn tên trước.
project.post('/:pid/images', async c => {
  const { pid, level } = await need(c, 'member');
  await actorFor(c, pid, level);
  const b = await c.req.json<{ data?: string }>();
  const m = typeof b.data === 'string' ? b.data.match(/^data:([a-z/]+);base64,([A-Za-z0-9+/=]+)$/) : null;
  if (!m || !IMG_MIMES.includes(m[1])) fail(400, 'Ảnh không hợp lệ (chỉ nhận JPG, PNG, WEBP, GIF)');
  const bin = atob(m![2]);
  if (bin.length > IMG_MAX) fail(400, 'Ảnh quá lớn (tối đa 1,5 MB sau khi thu nhỏ)');
  const bytes = Uint8Array.from(bin, ch => ch.charCodeAt(0));
  const r = await c.env.DB.prepare('INSERT INTO doc_images (project_id, mime, data) VALUES (?, ?, ?) RETURNING id').bind(pid, m![1], bytes.buffer).first<{ id: number }>();
  return c.json({ id: r!.id }, 201);
});
project.get('/:pid/images/:iid', async c => {
  const { pid } = await need(c, 'member');
  const r = await c.env.DB.prepare('SELECT mime, data FROM doc_images WHERE id = ? AND project_id = ?').bind(Number(c.req.param('iid')), pid).first<{ mime: string; data: ArrayBuffer | number[] }>();
  if (!r) fail(404, 'Không tìm thấy ảnh');
  const body = r!.data instanceof ArrayBuffer ? r!.data : new Uint8Array(r!.data).buffer;
  return new Response(body, { headers: { 'Content-Type': r!.mime, 'Cache-Control': 'private, max-age=31536000, immutable' } });
});

project.delete('/:pid/docs/:did', async c => {
  const { pid } = await needOwner(c);
  await c.env.DB.prepare('DELETE FROM project_docs WHERE id = ? AND project_id = ?').bind(Number(c.req.param('did')), pid).run();
  return c.json({ ok: true });
});

// ---------- Thành viên (người quản lý) ----------
project.post('/:pid/members', async c => {
  const { pid } = await need(c, 'manager');
  const b = await c.req.json<Record<string, any>>();
  const name = str(b.name, 100).replace(/\s+/g, ' ');
  if (!name) fail(400, 'Nhập tên thành viên');
  await c.env.DB.prepare('INSERT OR IGNORE INTO people (name) VALUES (?)').bind(name).run();
  const p = await c.env.DB.prepare('SELECT id FROM people WHERE name = ?').bind(name).first<{ id: number }>();
  await c.env.DB.prepare(`INSERT INTO project_members (project_id, person_id, role, active) VALUES (?, ?, 'member', 1)
    ON CONFLICT (project_id, person_id) DO UPDATE SET active = 1`).bind(pid, p!.id).run();
  return c.json({ id: p!.id, name }, 201);
});
project.patch('/:pid/members/:mid', async c => {
  const { pid, level } = await need(c, 'manager');
  const b = await c.req.json<Record<string, any>>();
  const mid = Number(c.req.param('mid'));
  const m = await c.env.DB.prepare('SELECT role FROM project_members WHERE project_id = ? AND person_id = ?').bind(pid, mid).first<{ role: string }>();
  if (!m) fail(404, 'Không tìm thấy thành viên');
  if (m!.role === 'manager' && level !== 'owner') fail(403, 'Chỉ chủ web thay đổi được người quản lý');
  const db = c.env.DB;
  if (b.name !== undefined) {
    // Đổi tên trong danh sách nhân sự chung: áp dụng cho mọi dự án người này tham gia.
    // Lịch sử lưu tên dạng chữ nên đổi theo để vẫn khớp với người này.
    const name = str(b.name, 100).replace(/\s+/g, ' ');
    if (!name) fail(400, 'Nhập tên thành viên');
    const old = (await db.prepare('SELECT name FROM people WHERE id = ?').bind(mid).first<{ name: string }>())!.name;
    if (name !== old) {
      if (await db.prepare('SELECT 1 FROM people WHERE name = ? AND id <> ?').bind(name, mid).first()) fail(409, `Đã có người tên ${name}`);
      await db.batch([
        db.prepare('UPDATE people SET name = ?1 WHERE id = ?2').bind(name, mid),
        db.prepare(`UPDATE task_events SET old_value = ?1 WHERE field = 'assignee_id' AND old_value = ?2`).bind(name, old),
        db.prepare(`UPDATE task_events SET new_value = ?1 WHERE field = 'assignee_id' AND new_value = ?2`).bind(name, old),
        db.prepare('UPDATE task_events SET actor_name = ?1 WHERE actor_name = ?2').bind(name, old),
        db.prepare('UPDATE tasks SET created_by = ?1 WHERE created_by = ?2').bind(name, old),
        db.prepare('UPDATE intakes SET created_by = ?1 WHERE created_by = ?2').bind(name, old),
      ]);
    }
  }
  if (b.active !== undefined)
    await db.prepare('UPDATE project_members SET active = ? WHERE project_id = ? AND person_id = ?').bind(b.active ? 1 : 0, pid, mid).run();
  return c.json({ ok: true });
});
// Xóa chỉ dành cho tên thêm nhầm: người chưa từng được giao việc nào trong dự án (kể cả việc đã lưu trữ).
// Tên trong danh sách nhân sự chung (people) vẫn giữ.
project.delete('/:pid/members/:mid', async c => {
  const { pid } = await need(c, 'manager');
  const mid = Number(c.req.param('mid'));
  const db = c.env.DB;
  const m = await db.prepare('SELECT role FROM project_members WHERE project_id = ? AND person_id = ?').bind(pid, mid).first<{ role: string }>();
  if (!m) fail(404, 'Không tìm thấy thành viên');
  if (m!.role === 'manager') fail(403, 'Người quản lý dự án do chủ web gỡ trong trang Quản trị');
  // Lịch sử giao việc (task_events) lưu tên người, không lưu id. Việc đã xóa không tính:
  // người vẫn còn trong danh sách nhân sự chung nên bản xuất vẫn đọc được tên người phụ trách.
  const used = await db.prepare(`SELECT 1 FROM tasks t WHERE t.project_id = ?1 AND t.deleted_at IS NULL AND (t.assignee_id = ?2 OR EXISTS (
      SELECT 1 FROM task_events e WHERE e.task_id = t.id AND e.field = 'assignee_id'
        AND (SELECT name FROM people WHERE id = ?2) IN (e.old_value, e.new_value))) LIMIT 1`)
    .bind(pid, mid).first();
  if (used) fail(409, 'Người này đã có việc trong dự án, hãy dùng Ngừng để giữ lịch sử');
  await db.prepare('DELETE FROM project_members WHERE project_id = ? AND person_id = ?').bind(pid, mid).run();
  return c.json({ ok: true });
});

// ---------- Danh mục (người quản lý) ----------
project.post('/:pid/categories', async c => {
  const { pid } = await need(c, 'manager');
  const b = await c.req.json<Record<string, any>>();
  const value = str(b.value, 100);
  if (!value || !['status', 'priority', 'review', 'section'].includes(b.kind)) fail(400, 'Thiếu loại hoặc giá trị');
  const meanings: Record<string, string[]> = { status: ['doing', 'done', 'paused'], review: ['done', 'rework'] };
  let meaning = str(b.meaning, 20);
  if (b.kind === 'priority') meaning = meaning || '9';
  else if (b.kind === 'section') meaning = '';
  else if (!meanings[b.kind].includes(meaning)) fail(400, 'Chọn ý nghĩa cho giá trị mới (dùng để tính tiến độ)');
  const r = await c.env.DB.prepare(`INSERT INTO categories (project_id, kind, value, meaning, sort) VALUES (?, ?, ?, ?, (SELECT coalesce(max(sort), 0) + 1 FROM categories WHERE project_id = ?)) RETURNING id, kind, value, meaning`)
    .bind(pid, b.kind, value, meaning, pid).first().catch(() => fail(400, 'Giá trị này đã có trong danh mục'));
  return c.json(r, 201);
});
project.patch('/:pid/categories/:cid', async c => {
  const { pid } = await need(c, 'manager');
  const b = await c.req.json<Record<string, any>>();
  const value = str(b.value, 100);
  if (!value) fail(400, 'Nhập tên hiển thị');
  const r = await c.env.DB.prepare('UPDATE categories SET value = ? WHERE id = ? AND project_id = ? RETURNING id, kind, value, meaning').bind(value, Number(c.req.param('cid')), pid).first()
    .catch(() => fail(400, 'Giá trị này đã có trong danh mục'));
  if (!r) fail(404, 'Không tìm thấy giá trị');
  return c.json(r);
});

// Gán hạng mục cho mọi việc chưa có hạng mục (việc cũ trước khi dùng hạng mục, việc nhập từ Sheet).
// Việc con theo việc cha nên chỉ ghi lịch sử cho việc gốc.
project.post('/:pid/sections/:cid/assign-unset', async c => {
  const { pid, level } = await need(c, 'manager');
  const actor = await actorFor(c, pid, level);
  const cats = await categories(c, pid);
  const sid = checkCat(cats, c.req.param('cid'), 'section')!;
  const name = cats.find(x => x.id === sid)!.value;
  const ts = new Date().toISOString();
  const db = c.env.DB;
  const [, , upd] = await db.batch([
    db.prepare(`INSERT INTO task_events (task_id, field, old_value, new_value, actor_name, actor_kind)
      SELECT id, 'section_id', NULL, ?, ?, ? FROM tasks WHERE project_id = ? AND parent_id IS NULL AND section_id IS NULL AND deleted_at IS NULL`).bind(name, actor.name, actor.kind, pid),
    // Việc con của việc gốc chưa có hạng mục: theo việc cha (kể cả khi việc cha đang có hạng mục khác).
    db.prepare(`UPDATE tasks SET section_id = (SELECT p.section_id FROM tasks p WHERE p.id = tasks.parent_id) WHERE project_id = ? AND parent_id IS NOT NULL AND section_id IS NULL
      AND (SELECT p.section_id FROM tasks p WHERE p.id = tasks.parent_id) IS NOT NULL`).bind(pid),
    db.prepare(`UPDATE tasks SET section_id = ?, version = version + 1, updated_at = ? WHERE project_id = ? AND section_id IS NULL AND deleted_at IS NULL`).bind(sid, ts, pid),
  ]);
  return c.json({ ok: true, changed: upd.meta.changes });
});

// ---------- Link truy cập (người quản lý) ----------
project.post('/:pid/link/rotate', async c => {
  const { pid } = await need(c, 'manager');
  const token = randomToken();
  const r = await c.env.DB.prepare(`UPDATE access_links SET token = ?, version = version + 1 WHERE project_id = ? AND member_id IS NULL AND revoked_at IS NULL RETURNING token`).bind(token, pid).first<{ token: string }>();
  if (!r) await c.env.DB.prepare('INSERT INTO access_links (project_id, token) VALUES (?, ?)').bind(pid, token).run();
  return c.json({ token });
});
