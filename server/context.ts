import type { Context } from 'hono';
import { getCookie } from 'hono/cookie';
import { unsign } from './auth';

export type Bindings = { DB: D1Database; SESSION_SECRET: string };
export type Account = { id: number; person_id: number; username: string; is_owner: number; name: string };
export type Grant = { p: number; l: number; v: number };
export type Level = 'owner' | 'manager' | 'member';
export type Vars = { account: Account | null; grants: Grant[] };
export type Env = { Bindings: Bindings; Variables: Vars };
export type C = Context<Env>;

export const LINK_COOKIE = 'qlda_link';
export const SESSION_COOKIE = 'qlda_sess';

export class HttpError extends Error {
  constructor(public status: number, message: string, public extra?: Record<string, unknown>) { super(message); }
}
export const fail = (status: number, message: string, extra?: Record<string, unknown>): never => { throw new HttpError(status, message, extra); };

// Đọc phiên đăng nhập và các quyền truy cập bằng link từ cookie, gắn vào context.
export async function loadIdentity(c: C) {
  const secret = c.env.SESSION_SECRET;
  if (!secret) fail(500, 'Thiếu cấu hình SESSION_SECRET');
  const grants = (await unsign<Grant[]>(getCookie(c, LINK_COOKIE), secret)) ?? [];
  c.set('grants', Array.isArray(grants) ? grants : []);
  c.set('account', null);
  const sid = getCookie(c, SESSION_COOKIE);
  if (sid) {
    const acc = await c.env.DB.prepare(
      `SELECT a.id, a.person_id, a.username, a.is_owner, p.name FROM sessions s
       JOIN accounts a ON a.id = s.account_id JOIN people p ON p.id = a.person_id
       WHERE s.id = ? AND s.expires_at > ? AND a.active = 1`
    ).bind(sid, new Date().toISOString()).first<Account>();
    c.set('account', acc ?? null);
  }
}

// Xác định cấp quyền của người đang gọi đối với một dự án. Trả về null nếu không có quyền.
export async function levelFor(c: C, projectId: number): Promise<Level | null> {
  // Dự án đã xóa (archived_at) thì không ai vào được, kể cả chủ web.
  const live = await c.env.DB.prepare('SELECT 1 FROM projects WHERE id = ? AND archived_at IS NULL').bind(projectId).first();
  if (!live) return null;
  const acc = c.get('account');
  if (acc?.is_owner) return 'owner';
  if (acc) {
    const m = await c.env.DB.prepare('SELECT role FROM project_members WHERE project_id = ? AND person_id = ? AND active = 1')
      .bind(projectId, acc.person_id).first<{ role: string }>();
    if (m?.role === 'manager') return 'manager';
    if (m) return 'member';
  }
  const g = c.get('grants').find(x => x.p === projectId);
  if (g) {
    const link = await c.env.DB.prepare('SELECT version FROM access_links WHERE id = ? AND project_id = ? AND revoked_at IS NULL')
      .bind(g.l, projectId).first<{ version: number }>();
    if (link && link.version === g.v) return 'member';
  }
  return null;
}

export const isMgr = (l: Level | null) => l === 'owner' || l === 'manager';

// Người thao tác: người có tài khoản dùng tên của tài khoản; người vào bằng link gửi kèm mã người đã chọn.
export async function actorFor(c: C, projectId: number, level: Level): Promise<{ name: string; kind: string; personId: number | null }> {
  const acc = c.get('account');
  if (acc && level !== 'member') return { name: acc.name, kind: level, personId: acc.person_id };
  if (acc) {
    const own = await c.env.DB.prepare('SELECT 1 FROM project_members WHERE project_id = ? AND person_id = ? AND active = 1').bind(projectId, acc.person_id).first();
    if (own) return { name: acc.name, kind: 'member', personId: acc.person_id };
  }
  const pid = Number(c.req.header('X-Actor') || 0);
  const p = pid ? await c.env.DB.prepare(
    `SELECT p.id, p.name FROM project_members m JOIN people p ON p.id = m.person_id
     WHERE m.project_id = ? AND m.person_id = ? AND m.active = 1`
  ).bind(projectId, pid).first<{ id: number; name: string }>() : null;
  if (!p) fail(400, 'Hãy chọn tên của bạn trước khi thao tác');
  return { name: p!.name, kind: 'member', personId: p!.id };
}
