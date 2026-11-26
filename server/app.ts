// Điểm vào của API. Pages Functions chuyển mọi request /api/* vào đây (functions/api/[[route]].ts).
import { Hono } from 'hono';
import { setCookie, deleteCookie, getCookie } from 'hono/cookie';
import { type Env, type Grant, HttpError, fail, loadIdentity, levelFor, LINK_COOKIE, SESSION_COOKIE } from './context';
import { sign, verifyPassword, randomToken } from './auth';
import { project } from './project';
import { admin } from './admin';
import { FEEDBACK_STATUSES } from '../shared/defaults';

const app = new Hono<Env>().basePath('/api');

app.onError((err, c) => {
  if (err instanceof HttpError) return c.json({ error: err.message, ...err.extra }, err.status as 400);
  console.error(err);
  return c.json({ error: 'Lỗi máy chủ, hãy thử lại sau' }, 500);
});

// Chống CSRF đơn giản: mọi request thay đổi dữ liệu phải là JSON gửi từ chính trang web.
app.use('*', async (c, next) => {
  if (!['GET', 'HEAD'].includes(c.req.method)) {
    const origin = c.req.header('Origin');
    if (origin && new URL(origin).host !== new URL(c.req.url).host) fail(403, 'Yêu cầu không hợp lệ');
    if (!(c.req.header('Content-Type') || '').includes('application/json')) fail(415, 'Yêu cầu phải là JSON');
  }
  await loadIdentity(c);
  await next();
  if (!c.res.headers.get('Cache-Control')) c.header('Cache-Control', 'no-store');
});

const cookieOpts = (c: any, maxAge: number) => ({ path: '/', httpOnly: true, sameSite: 'Lax' as const, secure: new URL(c.req.url).protocol === 'https:', maxAge });

// Mở link dự án: kiểm tra mã, cấp cookie truy cập cho dự án đó.
app.post('/link', async c => {
  const { token } = await c.req.json<{ token?: string }>();
  if (!token || token.length > 100) fail(404, 'Link không hợp lệ');
  const link = await c.env.DB.prepare(
    `SELECT l.id, l.project_id, l.version, p.name FROM access_links l JOIN projects p ON p.id = l.project_id
     WHERE l.token = ? AND l.revoked_at IS NULL AND p.archived_at IS NULL`
  ).bind(token).first<{ id: number; project_id: number; version: number; name: string }>();
  if (!link) fail(404, 'Link không còn hiệu lực. Hãy xin người quản lý dự án link mới.');
  const grants: Grant[] = c.get('grants').filter(g => g.p !== link!.project_id);
  grants.push({ p: link!.project_id, l: link!.id, v: link!.version });
  setCookie(c, LINK_COOKIE, await sign(grants.slice(-30), c.env.SESSION_SECRET), cookieOpts(c, 60 * 60 * 24 * 180));
  return c.json({ projectId: link!.project_id, name: link!.name });
});

app.post('/auth/login', async c => {
  const b = await c.req.json<{ username?: string; password?: string }>();
  const acc = await c.env.DB.prepare('SELECT id, password_hash FROM accounts WHERE username = ? AND active = 1')
    .bind(String(b.username ?? '').trim().toLowerCase()).first<{ id: number; password_hash: string }>();
  const ok = acc ? await verifyPassword(String(b.password ?? ''), acc.password_hash) : false;
  if (!ok) { await new Promise(r => setTimeout(r, 800)); fail(401, 'Sai tên đăng nhập hoặc mật khẩu'); }
  const sid = randomToken(32);
  const days = 30;
  await c.env.DB.batch([
    c.env.DB.prepare('DELETE FROM sessions WHERE expires_at < ?').bind(new Date().toISOString()),
    c.env.DB.prepare('INSERT INTO sessions (id, account_id, expires_at) VALUES (?, ?, ?)').bind(sid, acc!.id, new Date(Date.now() + days * 864e5).toISOString()),
  ]);
  setCookie(c, SESSION_COOKIE, sid, cookieOpts(c, days * 86400));
  return c.json({ ok: true });
});

app.post('/auth/logout', async c => {
  const sid = getCookie(c, SESSION_COOKIE);
  if (sid) await c.env.DB.prepare('DELETE FROM sessions WHERE id = ?').bind(sid).run();
  deleteCookie(c, SESSION_COOKIE, { path: '/' });
  return c.json({ ok: true });
});

// Ai đang dùng web và vào được những dự án nào.
app.get('/me', async c => {
  const acc = c.get('account');
  const ids = new Set<number>(c.get('grants').map(g => g.p));
  if (acc?.is_owner) (await c.env.DB.prepare('SELECT id FROM projects WHERE archived_at IS NULL').all<{ id: number }>()).results.forEach(r => ids.add(r.id));
  else if (acc) (await c.env.DB.prepare('SELECT project_id AS id FROM project_members WHERE person_id = ? AND active = 1').bind(acc.person_id).all<{ id: number }>()).results.forEach(r => ids.add(r.id));
  const projects = [];
  for (const id of ids) {
    const level = await levelFor(c, id);
    if (!level) continue;
    const p = await c.env.DB.prepare('SELECT id, code, name, status FROM projects WHERE id = ? AND archived_at IS NULL').bind(id).first();
    if (p) projects.push({ ...p, level });
  }
  return c.json({ account: acc ? { name: acc.name, username: acc.username, isOwner: !!acc.is_owner, personId: acc.person_id } : null, projects });
});

app.route('/p', project);
app.route('/admin', admin);

// ---------- Góp ý cho web ----------
async function anyAccess(c: any) {
  if (c.get('account')) return true;
  for (const g of c.get('grants') as Grant[]) if (await levelFor(c, g.p)) return true;
  return false;
}
app.get('/feedback', async c => {
  if (!(await anyAccess(c))) fail(403, 'Hãy mở link dự án trước');
  const r = await c.env.DB.prepare('SELECT f.*, p.name AS project_name FROM feedback f LEFT JOIN projects p ON p.id = f.project_id ORDER BY f.id DESC LIMIT 300').all();
  return c.json(r.results);
});
app.post('/feedback', async c => {
  if (!(await anyAccess(c))) fail(403, 'Hãy mở link dự án trước');
  const b = await c.req.json<Record<string, any>>();
  const content = typeof b.content === 'string' ? b.content.trim().slice(0, 5000) : '';
  if (!content) fail(400, 'Nhập nội dung góp ý');
  const pid = b.project_id ? Number(b.project_id) : null;
  if (pid && !(await levelFor(c, pid))) fail(403, 'Không có quyền với dự án này');
  const r = await c.env.DB.prepare('INSERT INTO feedback (project_id, kind, content, created_by) VALUES (?, ?, ?, ?) RETURNING *')
    .bind(pid, b.kind === 'loi' ? 'loi' : 'de_xuat', content, c.get('account')?.name ?? (String(b.created_by ?? '').slice(0, 100) || 'Không ghi tên')).first();
  return c.json(r, 201);
});
app.patch('/feedback/:id', async c => {
  if (!c.get('account')?.is_owner) fail(403, 'Chỉ chủ web đổi được trạng thái góp ý');
  const b = await c.req.json<Record<string, any>>();
  if (!FEEDBACK_STATUSES.includes(b.status)) fail(400, 'Trạng thái không hợp lệ');
  await c.env.DB.prepare('UPDATE feedback SET status = ?, updated_at = ? WHERE id = ?').bind(b.status, new Date().toISOString(), Number(c.req.param('id'))).run();
  return c.json({ ok: true });
});

app.notFound(c => c.json({ error: 'Không tìm thấy' }, 404));

export default app;
