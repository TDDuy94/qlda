// API dành cho chủ web: /api/admin/...
import { Hono } from 'hono';
import { zipSync, strToU8 } from 'fflate';
import { type Env, type C, fail } from './context';
import { hashPassword, randomToken } from './auth';
import { DEFAULT_CATEGORIES } from '../shared/defaults';

export const admin = new Hono<Env>();

admin.use('*', async (c, next) => {
  if (!c.get('account')?.is_owner) fail(403, 'Chỉ chủ web làm được thao tác này');
  await next();
});

const str = (v: unknown, max = 200) => (typeof v === 'string' ? v.trim().replace(/\s+/g, ' ').slice(0, max) : '');

admin.get('/overview', async c => {
  const db = c.env.DB;
  const [projects, managers, accounts, people] = await Promise.all([
    db.prepare(`SELECT p.id, p.code, p.name, p.status, p.is_template,
      (SELECT count(*) FROM project_members m WHERE m.project_id = p.id AND m.active = 1) AS members,
      (SELECT count(*) FROM tasks t WHERE t.project_id = p.id AND t.parent_id IS NULL AND t.archived_at IS NULL AND t.deleted_at IS NULL) AS tasks
      FROM projects p WHERE p.archived_at IS NULL ORDER BY p.id`).all(),
    db.prepare(`SELECT m.project_id, p.id AS person_id, p.name FROM project_members m JOIN people p ON p.id = m.person_id WHERE m.role = 'manager' AND m.active = 1`).all(),
    db.prepare(`SELECT a.id, a.username, a.is_owner, a.active, p.id AS person_id, p.name FROM accounts a JOIN people p ON p.id = a.person_id ORDER BY a.id`).all(),
    db.prepare('SELECT id, name, active FROM people ORDER BY name').all(),
  ]);
  return c.json({ projects: projects.results, managers: managers.results, accounts: accounts.results, people: people.results });
});

async function createProject(c: C, code: string, name: string) {
  const r = await c.env.DB.prepare('INSERT INTO projects (code, name) VALUES (?, ?) RETURNING id').bind(code, name).first<{ id: number }>()
    .catch(() => fail(400, 'Mã dự án đã tồn tại'));
  const pid = r!.id;
  const db = c.env.DB;
  // Có dự án mẫu thì sao chép cấu trúc của nó (danh mục, Thông tin & Quy ước, thành viên đang hoạt động
  // kèm vai trò). Không sao chép công việc, mục tiếp nhận hay link truy cập. Chưa có mẫu thì dùng danh mục mặc định.
  const tpl = await db.prepare('SELECT id FROM projects WHERE is_template = 1 AND archived_at IS NULL AND id != ? LIMIT 1').bind(pid).first<{ id: number }>();
  // Ảnh trong nội dung của mẫu được sao chép sang dự án mới, dấu [[img:id]] đổi theo mã ảnh mới.
  const imgMap = new Map<string, number>();
  let tplDocs: { kind: string; content: string; url: string; sort: number }[] = [];
  if (tpl) {
    tplDocs = (await db.prepare('SELECT kind, content, url, sort FROM project_docs WHERE project_id = ? ORDER BY sort, id').bind(tpl.id).all<any>()).results;
    const ids = [...new Set(tplDocs.flatMap(d => [...d.content.matchAll(/\[\[img:(\d+)\]\]/g)].map(m => m[1])))];
    for (const id of ids) {
      const n = await db.prepare('INSERT INTO doc_images (project_id, mime, data) SELECT ?, mime, data FROM doc_images WHERE id = ? AND project_id = ? RETURNING id').bind(pid, Number(id), tpl.id).first<{ id: number }>();
      if (n) imgMap.set(id, n.id);
    }
  }
  const stmts = tpl ? [
    db.prepare('INSERT INTO categories (project_id, kind, value, meaning, sort) SELECT ?, kind, value, meaning, sort FROM categories WHERE project_id = ? ORDER BY sort, id').bind(pid, tpl.id),
    ...tplDocs.map(d => db.prepare('INSERT INTO project_docs (project_id, kind, content, url, sort) VALUES (?, ?, ?, ?, ?)')
      .bind(pid, d.kind, d.content.replace(/\[\[img:(\d+)\]\]/g, (s, id) => imgMap.has(id) ? `[[img:${imgMap.get(id)}]]` : s), d.url, d.sort)),
    db.prepare('INSERT INTO project_members (project_id, person_id, role, active) SELECT ?, person_id, role, 1 FROM project_members WHERE project_id = ? AND active = 1').bind(pid, tpl.id),
  ] : DEFAULT_CATEGORIES.map((cat, i) => db.prepare('INSERT INTO categories (project_id, kind, value, meaning, sort) VALUES (?, ?, ?, ?, ?)').bind(pid, cat.kind, cat.value, cat.meaning, i));
  await db.batch([...stmts, db.prepare('INSERT INTO access_links (project_id, token) VALUES (?, ?)').bind(pid, randomToken())]);
  return pid;
}

// Xóa dự án (chủ web). Xóa mềm: dự án biến khỏi web, link truy cập bị thu hồi, không ai vào được nữa;
// toàn bộ dữ liệu vẫn nằm trong bản xuất. Mã dự án được giải phóng để dùng lại cho dự án mới.
admin.delete('/projects/:pid', async c => {
  const pid = Number(c.req.param('pid'));
  const p = await c.env.DB.prepare('SELECT id, is_template FROM projects WHERE id = ? AND archived_at IS NULL').bind(pid).first<{ id: number; is_template: number }>();
  if (!p) fail(404, 'Không tìm thấy dự án');
  if (p!.is_template) fail(400, 'Đây là dự án mẫu. Hãy đặt dự án khác làm mẫu trước khi xóa.');
  const ts = new Date().toISOString();
  await c.env.DB.batch([
    c.env.DB.prepare(`UPDATE projects SET archived_at = ?, code = code || ' (đã xóa ' || id || ')' WHERE id = ?`).bind(ts, pid),
    c.env.DB.prepare('UPDATE access_links SET revoked_at = ? WHERE project_id = ? AND revoked_at IS NULL').bind(ts, pid),
  ]);
  return c.json({ ok: true });
});

// Chọn dự án mẫu (chỉ một dự án là mẫu tại một thời điểm).
admin.post('/projects/:pid/template', async c => {
  const pid = Number(c.req.param('pid'));
  const p = await c.env.DB.prepare('SELECT id FROM projects WHERE id = ? AND archived_at IS NULL').bind(pid).first();
  if (!p) fail(404, 'Không tìm thấy dự án');
  await c.env.DB.batch([
    c.env.DB.prepare('UPDATE projects SET is_template = 0 WHERE is_template = 1 AND id != ?').bind(pid),
    c.env.DB.prepare('UPDATE projects SET is_template = 1 WHERE id = ?').bind(pid),
  ]);
  return c.json({ ok: true });
});

admin.post('/projects', async c => {
  const b = await c.req.json<Record<string, any>>();
  const code = str(b.code, 30).toUpperCase(), name = str(b.name);
  if (!code || !name) fail(400, 'Nhập mã và tên dự án');
  const pid = await createProject(c, code, name);
  const acc = c.get('account')!;
  // Người tạo luôn là người quản lý (kể cả khi đã được sao chép từ mẫu với vai trò khác).
  await c.env.DB.prepare(`INSERT INTO project_members (project_id, person_id, role) VALUES (?, ?, 'manager')
    ON CONFLICT (project_id, person_id) DO UPDATE SET role = 'manager', active = 1`).bind(pid, acc.person_id).run();
  return c.json({ id: pid }, 201);
});

admin.patch('/projects/:pid', async c => {
  // Chỉ ghi các trường được gửi lên, để đổi tên không xóa mô tả hay trạng thái.
  const b = await c.req.json<Record<string, any>>();
  const pid = Number(c.req.param('pid'));
  const set: string[] = [], vals: unknown[] = [];
  if ('name' in b) { const name = str(b.name); if (!name) fail(400, 'Nhập tên dự án'); set.push('name = ?'); vals.push(name); }
  if ('code' in b) { const code = str(b.code, 30).toUpperCase(); if (!code) fail(400, 'Nhập mã dự án'); set.push('code = ?'); vals.push(code); }
  if ('description' in b) { set.push('description = ?'); vals.push(str(b.description, 2000)); }
  if ('status' in b) { set.push('status = ?'); vals.push(b.status === 'closed' ? 'closed' : 'active'); }
  if (!set.length) return c.json({ ok: true });
  const r = await c.env.DB.prepare(`UPDATE projects SET ${set.join(', ')} WHERE id = ?`).bind(...vals, pid).run()
    .catch(() => fail(400, 'Mã dự án đã tồn tại'));
  if (!r!.meta.changes) fail(404, 'Không tìm thấy dự án');
  return c.json({ ok: true });
});

// Cấp hoặc bỏ quyền người quản lý dự án cho một người.
admin.post('/projects/:pid/managers', async c => {
  const b = await c.req.json<Record<string, any>>();
  const pid = Number(c.req.param('pid')), person = Number(b.person_id);
  const role = b.manager ? 'manager' : 'member';
  await c.env.DB.prepare(`INSERT INTO project_members (project_id, person_id, role, active) VALUES (?, ?, ?, 1)
    ON CONFLICT (project_id, person_id) DO UPDATE SET role = excluded.role, active = 1`).bind(pid, person, role).run();
  return c.json({ ok: true });
});

admin.post('/accounts', async c => {
  const b = await c.req.json<Record<string, any>>();
  const name = str(b.name, 100), username = str(b.username, 50).toLowerCase(), password = String(b.password ?? '');
  if (!name || !/^[a-z0-9._-]{3,50}$/.test(username)) fail(400, 'Tên đăng nhập chỉ gồm chữ thường không dấu, số, dấu chấm, gạch (3-50 ký tự)');
  if (password.length < 10) fail(400, 'Mật khẩu tối thiểu 10 ký tự');
  await c.env.DB.prepare('INSERT OR IGNORE INTO people (name) VALUES (?)').bind(name).run();
  const p = await c.env.DB.prepare('SELECT id FROM people WHERE name = ?').bind(name).first<{ id: number }>();
  await c.env.DB.prepare('INSERT INTO accounts (person_id, username, password_hash) VALUES (?, ?, ?)').bind(p!.id, username, await hashPassword(password)).run()
    .catch(() => fail(400, 'Tên đăng nhập đã tồn tại'));
  return c.json({ ok: true }, 201);
});

admin.patch('/accounts/:aid', async c => {
  const b = await c.req.json<Record<string, any>>();
  const aid = Number(c.req.param('aid'));
  if (aid === c.get('account')!.id && b.active === false) fail(400, 'Không tự khóa tài khoản chủ web đang dùng');
  if (typeof b.password === 'string') {
    if (b.password.length < 10) fail(400, 'Mật khẩu tối thiểu 10 ký tự');
    await c.env.DB.batch([
      c.env.DB.prepare('UPDATE accounts SET password_hash = ? WHERE id = ?').bind(await hashPassword(b.password), aid),
      c.env.DB.prepare('DELETE FROM sessions WHERE account_id = ?').bind(aid),
    ]);
  }
  if (typeof b.active === 'boolean') {
    await c.env.DB.batch([
      c.env.DB.prepare('UPDATE accounts SET active = ? WHERE id = ?').bind(b.active ? 1 : 0, aid),
      c.env.DB.prepare('DELETE FROM sessions WHERE account_id = ? AND ? = 0').bind(aid, b.active ? 1 : 0),
    ]);
  }
  return c.json({ ok: true });
});

// ---------- Xuất toàn bộ dữ liệu ----------
const EXPORT_TABLES: Record<string, string> = {
  projects: 'SELECT * FROM projects',
  access_links: 'SELECT id, project_id, version, member_id, created_at, revoked_at FROM access_links',
  people: 'SELECT * FROM people',
  project_members: 'SELECT * FROM project_members',
  accounts: 'SELECT id, person_id, username, is_owner, active, created_at FROM accounts',
  categories: 'SELECT * FROM categories',
  tasks: 'SELECT * FROM tasks',
  task_events: 'SELECT * FROM task_events',
  intakes: 'SELECT * FROM intakes',
  project_docs: 'SELECT * FROM project_docs',
  feedback: 'SELECT * FROM feedback',
};

function toCsv(rows: Record<string, unknown>[]) {
  if (!rows.length) return '﻿';
  const cols = Object.keys(rows[0]);
  const cell = (v: unknown) => { const s = v === null || v === undefined ? '' : String(v); return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
  return '﻿' + [cols.join(','), ...rows.map(r => cols.map(k => cell(r[k])).join(','))].join('\r\n');
}

admin.get('/export', async c => {
  const names = Object.keys(EXPORT_TABLES);
  const results = await c.env.DB.batch(names.map(n => c.env.DB.prepare(EXPORT_TABLES[n])));
  const data: Record<string, unknown> = { exported_at: new Date().toISOString(), format: 'qlda-export-v1', note: 'Mật khẩu và phiên đăng nhập không được xuất. Mã truy cập link không được xuất.' };
  const files: Record<string, Uint8Array> = {};
  names.forEach((n, i) => { data[n] = results[i].results; files[`csv/${n}.csv`] = strToU8(toCsv(results[i].results as Record<string, unknown>[])); });
  // Ảnh của Thông tin & Quy ước: danh sách trong data.json, tệp ảnh trong thư mục images/.
  const imgs = await c.env.DB.prepare('SELECT id, project_id, mime, data, created_at FROM doc_images ORDER BY id').all<{ id: number; project_id: number; mime: string; data: ArrayBuffer | number[]; created_at: string }>();
  const ext: Record<string, string> = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp', 'image/gif': 'gif' };
  data.doc_images = imgs.results.map(r => {
    const file = `images/${r.id}.${ext[r.mime] ?? 'bin'}`;
    files[file] = r.data instanceof ArrayBuffer ? new Uint8Array(r.data) : new Uint8Array(r.data);
    return { id: r.id, project_id: r.project_id, mime: r.mime, created_at: r.created_at, file };
  });
  files['data.json'] = strToU8(JSON.stringify(data, null, 2));
  const zip = zipSync(files, { level: 6 });
  const day = new Date().toISOString().slice(0, 10);
  return new Response(zip, { headers: { 'Content-Type': 'application/zip', 'Content-Disposition': `attachment; filename="qlda-export-${day}.zip"`, 'Cache-Control': 'no-store' } });
});

// ---------- Nhập từ Google Sheets (file CSV của tab "Danh sách công việc") ----------
function parseCsv(text: string): string[][] {
  const rows: string[][] = []; let row: string[] = []; let cur = ''; let q = false;
  text = text.replace(/^﻿/, '');
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (q) { if (ch === '"') { if (text[i + 1] === '"') { cur += '"'; i++; } else q = false; } else cur += ch; }
    else if (ch === '"') q = true;
    else if (ch === ',') { row.push(cur); cur = ''; }
    else if (ch === '\n' || ch === '\r') { if (ch === '\r' && text[i + 1] === '\n') i++; row.push(cur); rows.push(row); row = []; cur = ''; }
    else cur += ch;
  }
  if (cur || row.length) { row.push(cur); rows.push(row); }
  return rows;
}

// Ngày trong Sheet có thể là YYYY-MM-DD hoặc DD/MM/YYYY.
function sheetDate(s: string): string | null {
  s = s.trim();
  if (!s) return null;
  let m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);
  if (m) return `${m[1]}-${m[2].padStart(2, '0')}-${m[3].padStart(2, '0')}`;
  m = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  if (m) return `${m[3]}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}`;
  return 'invalid';
}

admin.post('/projects/:pid/import', async c => {
  const b = await c.req.json<Record<string, any>>();
  return c.json(await importRows(c, Number(c.req.param('pid')), String(b.csv ?? ''), str(b.source, 200) || 'sheet'));
});

// Nhập thẳng từ link Google Sheet. Sheet phải bật chia sẻ "Bất kỳ ai có đường liên kết đều xem được".
// Chỉ lấy mã Sheet và mã tab từ link rồi tự dựng địa chỉ xuất CSV của Google, không gọi tới địa chỉ người dùng nhập.
export function parseSheetUrl(url: string): { id: string; gid: string } | null {
  const m = url.match(/docs\.google\.com\/spreadsheets\/d\/([a-zA-Z0-9_-]{20,})/);
  if (!m) return null;
  const g = url.match(/[#?&]gid=(\d+)/);
  return { id: m[1], gid: g ? g[1] : '0' };
}

admin.post('/projects/:pid/import-sheet', async c => {
  const b = await c.req.json<Record<string, any>>();
  const s = parseSheetUrl(String(b.url ?? ''));
  if (!s) fail(400, 'Link không phải Google Sheet. Hãy mở tab Danh sách công việc rồi sao chép link trên thanh địa chỉ.');
  const res = await fetch(`https://docs.google.com/spreadsheets/d/${s!.id}/export?format=csv&gid=${s!.gid}`, { redirect: 'follow' });
  const type = res.headers.get('content-type') ?? '';
  if (!res.ok || !type.includes('text/csv')) {
    fail(400, res.status === 404 ? 'Không tìm thấy Sheet hoặc tab trong link.' : 'Không đọc được Sheet. Hãy bật chia sẻ "Bất kỳ ai có đường liên kết" ở quyền Người xem rồi thử lại.');
  }
  return c.json(await importRows(c, Number(c.req.param('pid')), await res.text(), `gsheet:${s!.id}:${s!.gid}`));
});

async function importRows(c: C, pid: number, csv: string, source: string) {
  const rows = parseCsv(csv);
  const headerIdx = rows.findIndex(r => r.some(x => x.trim() === 'Tên công việc'));
  if (headerIdx < 0) fail(400, 'Không thấy dòng tiêu đề có cột "Tên công việc". Hãy dùng tab Danh sách công việc (link phải mở đúng tab đó).');
  const H = rows[headerIdx].map(x => x.trim());
  const col = (name: string) => H.indexOf(name);
  const C = { title: col('Tên công việc'), a: col('Người phụ trách'), pr: col('Mức ưu tiên'), st: col('Trạng thái'), rv: col('Trạng thái người kiểm'), s: col('Ngày bắt đầu'), due: col('Hạn hoàn thành'), note: col('Lưu ý'), sec: col('Hạng mục') };

  const db = c.env.DB;
  const cats = (await db.prepare('SELECT id, kind, value FROM categories WHERE project_id = ?').bind(pid).all<{ id: number; kind: string; value: string }>()).results;
  if (!cats.length) fail(404, 'Không tìm thấy dự án');
  const catId = (kind: string, v: string) => cats.find(x => x.kind === kind && x.value === v)?.id;
  const report = { read: 0, created: 0, updated: 0, skipped: 0, newMembers: [] as string[], warnings: [] as string[] };

  for (let i = headerIdx + 1; i < rows.length; i++) {
    const r = rows[i]; const get = (k: keyof typeof C) => (C[k] >= 0 ? (r[C[k]] ?? '').trim() : '');
    const title = get('title');
    if (!title) { if (r.some(x => x.trim())) report.skipped++; continue; }
    report.read++;
    const line = i + 1;
    const warn = (m: string) => report.warnings.push(`Dòng ${line} (${title}): ${m}`);
    let assignee: number | null = null;
    const an = get('a').replace(/\s+/g, ' ');
    if (an) {
      await db.prepare('INSERT OR IGNORE INTO people (name) VALUES (?)').bind(an).run();
      const p = await db.prepare('SELECT id FROM people WHERE name = ?').bind(an).first<{ id: number }>();
      assignee = p!.id;
      const m = await db.prepare('INSERT OR IGNORE INTO project_members (project_id, person_id) VALUES (?, ?)').bind(pid, assignee).run();
      if (m.meta.changes && !report.newMembers.includes(an)) report.newMembers.push(an);
    }
    const pick = (kind: string, v: string, label: string) => { if (!v) return null; const id = catId(kind, v); if (!id) warn(`${label} "${v}" không có trong Danh mục, để trống`); return id ?? null; };
    const pr = pick('priority', get('pr'), 'Mức ưu tiên'), st = pick('status', get('st'), 'Trạng thái'), rv = pick('review', get('rv'), 'Trạng thái người kiểm');
    // Cột Hạng mục là tùy chọn: Sheet không có cột này thì giữ nguyên hạng mục đang có của việc.
    const sec = C.sec >= 0 ? pick('section', get('sec'), 'Hạng mục') : undefined;
    const dates = [get('s'), get('due')].map(sheetDate);
    dates.forEach((d, k) => { if (d === 'invalid') warn(`${k ? 'Hạn hoàn thành' : 'Ngày bắt đầu'} không đọc được, để trống`); });
    const [s, due] = dates.map(d => (d === 'invalid' ? null : d));
    if (!assignee) warn('chưa có người phụ trách');
    const ref = `${source}:${line}`;
    const exist = await db.prepare('SELECT id FROM tasks WHERE external_ref = ?').bind(ref).first<{ id: number }>();
    if (exist) {
      await db.prepare(`UPDATE tasks SET title = ?, assignee_id = ?, priority_id = ?, status_id = ?, review_id = ?, start_date = ?, due_date = ?, note = ?, section_id = ${sec === undefined ? 'section_id' : '?'}, version = version + 1, updated_at = ? WHERE id = ?`)
        .bind(title, assignee, pr, st, rv, s, due, get('note'), ...(sec === undefined ? [] : [sec]), new Date().toISOString(), exist.id).run();
      report.updated++;
    } else {
      const t = await db.prepare(`INSERT INTO tasks (project_id, title, assignee_id, priority_id, status_id, review_id, start_date, due_date, note, section_id, external_ref, created_by) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'Nhập từ Google Sheets') RETURNING id`)
        .bind(pid, title, assignee, pr, st, rv, s, due, get('note'), sec ?? null, ref).first<{ id: number }>();
      await db.prepare(`INSERT INTO task_events (task_id, field, new_value, actor_name, actor_kind) VALUES (?, 'created', ?, ?, 'import')`).bind(t!.id, title, c.get('account')!.name).run();
      report.created++;
    }
  }
  return report;
}
