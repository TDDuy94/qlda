// Dữ liệu và thao tác của dự án đang mở, dùng chung cho mọi màn hình.
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { api, ApiError, setActor } from './api';
import { makeLogic, type Logic } from './logic';
import type { Boot, Cat, Task, Intake } from './types';
import { ModalHost, useUi } from './ui';

type Ctx = {
  d: Boot; L: Logic; reload: () => Promise<void>;
  myId: number | null; myName: string; isMgr: boolean;
  setActorId: (id: number | null) => void;
  name: (id: number | null) => string;
  roots: Task[]; tasks: Task[]; kids: (t: Task) => Task[];
  // Hạng mục của dự án (danh mục kind = 'section'); secOf trả hạng mục của việc, việc con theo việc cha.
  sections: Cat[]; secOf: (t: Task) => number | null;
  saveTask: (t: Task, changes: Partial<Task>, okMsg?: string) => Promise<Task | null>;
  createTask: (body: Record<string, unknown>) => Promise<Task | null>;
  deleteTask: (t: Task) => Promise<boolean>;
  // Lưu trữ / khôi phục (ai cũng làm được). Việc con đi cùng việc cha nên xong thì tải lại cả dự án.
  archiveTask: (t: Task) => Promise<boolean>; restoreTask: (t: Task) => Promise<boolean>; isArchived: (t: Task) => boolean;
  setIntake: (it: Intake) => void;
  openTask: (id: number | null) => void; openId: number | null;
  seen: (t: Task) => boolean; markSeen: (t: Task) => void;
};
const ProjectCtx = createContext<Ctx>(null!);
export const useP = () => useContext(ProjectCtx);

const actorKey = (pid: number) => `qlda_actor_${pid}`;

export function ProjectProvider({ pid, children, fallback }: { pid: number; children: ReactNode; fallback: (err: string) => ReactNode }) {
  const ui = useUi();
  const [d, setD] = useState<Boot | null>(null);
  const [err, setErr] = useState('');
  const [actorId, setActorState] = useState<number | null>(() => Number(localStorage.getItem(actorKey(pid))) || null);
  const [openId, setOpenId] = useState<number | null>(null);
  const [seenMap, setSeenMap] = useState<Record<string, string>>(() => JSON.parse(localStorage.getItem(`qlda_seen_${pid}`) || '{}'));

  const reload = useCallback(async () => {
    try { setD(await api<Boot>('GET', `/p/${pid}/bootstrap`)); setErr(''); }
    catch (e) { setErr((e as Error).message); }
  }, [pid]);
  useEffect(() => { setD(null); reload(); }, [reload]);

  // Đồng bộ giữa các máy: tải lại ngầm mỗi 20 giây khi tab đang mở, và ngay khi quay lại tab.
  // Bỏ qua lượt khi người dùng đang gõ trong ô nhập để không ghi đè chữ đang gõ.
  // Dữ liệu không đổi thì giữ nguyên, giao diện không vẽ lại.
  useEffect(() => {
    let busy = false;
    const sync = async () => {
      if (busy || document.hidden) return;
      const el = document.activeElement;
      if (el && el.matches('input:not([type=date]), textarea')) return;
      busy = true;
      try {
        const next = await api<Boot>('GET', `/p/${pid}/bootstrap`);
        setD(old => (old && JSON.stringify(old) === JSON.stringify(next) ? old : next));
      } catch { /* mất mạng tạm thời: thử lại lượt sau */ }
      finally { busy = false; }
    };
    const timer = window.setInterval(sync, 20000);
    const onShow = () => { if (!document.hidden) sync(); };
    document.addEventListener('visibilitychange', onShow);
    window.addEventListener('focus', onShow);
    return () => { clearInterval(timer); document.removeEventListener('visibilitychange', onShow); window.removeEventListener('focus', onShow); };
  }, [pid]);

  const myId = d?.me?.personId ?? actorId;
  useEffect(() => { setActor(d?.me ? null : actorId); }, [d?.me, actorId]);

  const setActorId = useCallback((id: number | null) => {
    setActorState(id);
    if (id) localStorage.setItem(actorKey(pid), String(id)); else localStorage.removeItem(actorKey(pid));
    if (!localStorage.getItem(`qlda_first_${pid}_${id}`)) localStorage.setItem(`qlda_first_${pid}_${id}`, new Date().toISOString());
  }, [pid]);

  const value = useMemo<Ctx | null>(() => {
    if (!d) return null;
    const L = makeLogic(d.categories);
    const names = new Map(d.members.map(m => [m.id, m.name]));
    const byId = new Map(d.tasks.map(t => [t.id, t]));
    // Việc con của việc cha đã lưu trữ cũng tính là đã lưu trữ (việc cha lưu trữ từ trước khi có quy tắc đi cùng).
    const isArchived = (t: Task) => !!t.archived_at || !!(t.parent_id && byId.get(t.parent_id)?.archived_at);
    const tasks = d.tasks.filter(t => !isArchived(t));
    const roots = tasks.filter(t => !t.parent_id);
    const sections = d.categories.filter(c => c.kind === 'section');
    const secOf = (t: Task) => (t.parent_id ? byId.get(t.parent_id)?.section_id ?? t.section_id : t.section_id) ?? null;
    const replaceTask = (t: Task) => setD(old => old && ({ ...old, tasks: old.tasks.some(x => x.id === t.id) ? old.tasks.map(x => (x.id === t.id ? t : x)) : [...old.tasks, t] }));
    const handle = async <T,>(fn: () => Promise<T>, okMsg?: string): Promise<T | null> => {
      try { const r = await fn(); if (okMsg) ui.toast(okMsg); return r; }
      catch (e) {
        if (e instanceof ApiError && e.status === 409 && e.data?.task) replaceTask(e.data.task);
        ui.toast((e as Error).message); return null;
      }
    };
    const setArchived = async (t: Task, archived: boolean, msg: string) => {
      const r = await handle(() => api<Task>('PATCH', `/p/${pid}/tasks/${t.id}`, { archived, version: t.version }), msg);
      if (r) await reload();
      return !!r;
    };
    const first = localStorage.getItem(`qlda_first_${pid}_${myId}`) || '';
    return {
      d, L, reload, myId, myName: d.me?.name ?? ((myId && names.get(myId)) || ''), isMgr: d.level === 'owner' || d.level === 'manager',
      setActorId, name: id => (id ? names.get(id) ?? '' : ''), roots, tasks, kids: t => (t.archived_at ? d.tasks : tasks).filter(x => x.parent_id === t.id), sections, secOf,
      saveTask: (t, changes, okMsg) => handle(async () => {
        const r = await api<Task>('PATCH', `/p/${pid}/tasks/${t.id}`, { ...changes, version: t.version });
        replaceTask(r); return r;
      }, okMsg),
      isArchived,
      archiveTask: t => setArchived(t, true, 'Đã lưu trữ. Khôi phục ở tab Lưu trữ.'),
      restoreTask: t => setArchived(t, false, t.parent_id && byId.get(t.parent_id)?.archived_at ? 'Đã khôi phục cùng việc cha' : 'Đã khôi phục'),
      // Người quản lý xóa việc đã lưu trữ hoặc đã hoàn thành (kèm việc con). Máy chủ kiểm tra lại điều kiện.
      deleteTask: async t => {
        const kids = d.tasks.filter(x => x.parent_id === t.id).length;
        if (!confirm(`Xóa việc "${t.title}"${kids ? ` và ${kids} việc con` : ''}? Việc sẽ biến khỏi web; bản xuất dữ liệu vẫn giữ lại.`)) return false;
        try {
          await api('DELETE', `/p/${pid}/tasks/${t.id}`, {});
          if (openId === t.id) setOpenId(null);
          await reload(); ui.toast('Đã xóa việc'); return true;
        } catch (e) { ui.toast((e as Error).message); return false; }
      },
      createTask: body => handle(async () => {
        const r = await api<Task>('POST', `/p/${pid}/tasks`, body);
        replaceTask(r);
        if (r.intake_id) setD(old => old && ({ ...old, intakes: old.intakes.map(i => (i.id === r.intake_id ? { ...i, status: 'task' } : i)) }));
        return r;
      }, 'Đã tạo việc'),
      setIntake: it => setD(old => old && ({ ...old, intakes: old.intakes.some(i => i.id === it.id) ? old.intakes.map(i => (i.id === it.id ? it : i)) : [it, ...old.intakes] })),
      openTask: setOpenId, openId,
      // "Mới được giao": việc giao cho tôi sau lần đầu tôi dùng web trên thiết bị này mà tôi chưa mở xem.
      seen: t => !t.assigned_at || t.assigned_at <= first || seenMap[t.id] === t.assigned_at,
      markSeen: t => {
        if (!t.assigned_at || seenMap[t.id] === t.assigned_at) return;
        const next = { ...seenMap, [t.id]: t.assigned_at };
        setSeenMap(next); localStorage.setItem(`qlda_seen_${pid}`, JSON.stringify(next));
      },
    };
  }, [d, myId, openId, seenMap, pid, reload, setActorId, ui]);

  if (err) return <>{fallback(err)}</>;
  if (!value) return <div className="loading">Đang tải dự án…</div>;
  return <ProjectCtx.Provider value={value}>{children}<ModalHost /></ProjectCtx.Provider>;
}
