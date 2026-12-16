// Thành phần giao diện dùng chung.
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import type { Cat, Task } from './types';

// Màu theo mức độ (class s-<tone>). Trạng thái và người kiểm theo ý nghĩa tính tiến độ;
// mức ưu tiên theo thứ tự trong danh mục (mục đầu là gấp nhất).
const PRIO_TONE = ['late', 'rework', 'review'];
export function tone(c: Cat | undefined, cats: Cat[]) {
  if (!c) return 'unknown';
  if (c.kind === 'priority') return PRIO_TONE[cats.filter(x => x.kind === 'priority').indexOf(c)] ?? 'paused';
  return ['doing', 'done', 'paused', 'rework'].includes(c.meaning) ? c.meaning : 'unknown';
}
import { STATE_LABEL, type Logic } from './logic';

// Mỗi thành viên một màu cố định theo mã người, dùng cho avatar và ô Người phụ trách trong bảng.
// Tránh các màu đã mang nghĩa (đỏ/cam/vàng của ưu tiên, xanh dương/xanh lá/tím/xám của trạng thái).
const COLORS = ['#0f766e', '#be185d', '#4338ca', '#8b5e3c', '#a21caf', '#65730f', '#0e7490', '#9f1239', '#475569'];
export const memberColor = (id: number) => COLORS[(id - 1) % COLORS.length];
// Nền nhạt + chữ đậm cùng màu, giống ô mức ưu tiên.
export const memberCellStyle = (id: number | null) =>
  id ? { background: `color-mix(in srgb, ${memberColor(id)} 13%, white)`, color: memberColor(id) } : undefined;
// Màu hạng mục theo thứ tự trong danh mục (C1, C2, C3...).
const SEC_COLORS = ['#0e9488', '#2f5bea', '#a54bd8', '#b45309', '#be185d', '#4d7c0f'];
export const secColor = (id: number | null, sections: Cat[]) => {
  const i = sections.findIndex(s => s.id === id);
  return i < 0 ? 'var(--faint)' : SEC_COLORS[i % SEC_COLORS.length];
};
// Nhãn hạng mục nhỏ (nền màu, chữ trắng). Không có hạng mục thì không hiện gì.
export function SecTag({ id, sections, className = 'sec-tag' }: { id: number | null; sections: Cat[]; className?: string }) {
  const s = sections.find(x => x.id === id);
  if (!s) return null;
  return <span className={className} style={{ background: secColor(id, sections) }}>{s.value}</span>;
}
const initials = (n: string) => n.split(' ').filter(Boolean).slice(-2).map(w => w[0]).join('').toUpperCase();

export function Avatar({ id, name }: { id: number | null; name?: string }) {
  if (!id || !name) return <span className="av" style={{ background: 'var(--line-strong)' }}>?</span>;
  return <span className="av" style={{ background: memberColor(id) }}>{initials(name)}</span>;
}
export function Who({ id, name }: { id: number | null; name?: string }) {
  if (!id || !name) return <span className="none">Chưa có người nhận</span>;
  return <span className="who"><Avatar id={id} name={name} />{name}</span>;
}
export function Pill({ t, L }: { t: Task; L: Logic }) {
  const k = L.state(t);
  return <span className={`pill s-${k}`}>{STATE_LABEL[k]}</span>;
}
export function Prio({ v }: { v: string }) {
  if (!v) return <span className="none">Chưa có</span>;
  return <span className={`prio ${v === 'Ưu tiên trước' ? 'p0' : v === 'Cao' ? 'p1' : ''}`}>{v}</span>;
}
export function Warn({ t, L }: { t: Task; L: Logic }) {
  const w = L.warn(t);
  return <span className={`warn ${w.c}`}>{w.l}</span>;
}

// Link web thì bấm mở được. Đường dẫn thư mục trên server công ty (\\server\..., Z:\...) trình duyệt
// không cho mở từ trang web, nên hiện kèm nút sao chép để dán vào File Explorer.
export function LinkOrPath({ v }: { v: string }) {
  const ui = useUi();
  if (/^https?:\/\//i.test(v)) return <a href={v} target="_blank" rel="noreferrer noopener" style={{ wordBreak: 'break-all' }}>{v}</a>;
  const copy = async () => {
    let ok = await navigator.clipboard?.writeText(v).then(() => true, () => false);
    if (!ok) { // Dự phòng khi trình duyệt chặn Clipboard API
      const ta = document.createElement('textarea'); ta.value = v; ta.style.position = 'fixed'; ta.style.opacity = '0';
      document.body.appendChild(ta); ta.select(); ok = document.execCommand('copy'); ta.remove();
    }
    ui.toast(ok ? 'Đã sao chép, dán vào File Explorer để mở' : 'Không sao chép được, hãy bôi đen đường dẫn để chép');
  };
  return <span className="inline" style={{ gap: 6, alignItems: 'center' }}>
    <code style={{ wordBreak: 'break-all' }} title="Đường dẫn thư mục trên server công ty">{v}</code>
    <button type="button" className="btn sm" onClick={copy}>Sao chép</button>
  </span>;
}

// ---------- Thông báo nhanh và hộp thoại ----------
type UiCtx = {
  toast: (m: string) => void;
  modal: (render: (close: () => void) => ReactNode) => void;
  ask: (title: string, opts?: { label?: string; initial?: string; placeholder?: string; multiline?: boolean }) => Promise<string | null>;
};
const Ctx = createContext<UiCtx>(null!);
export const useUi = () => useContext(Ctx);

export function UiProvider({ children }: { children: ReactNode }) {
  const [msg, setMsg] = useState<string | null>(null);
  const [content, setContent] = useState<ReactNode>(null);
  const timer = useRef<number>(0);
  const toast = useCallback((m: string) => {
    setMsg(m); clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setMsg(null), 2600);
  }, []);
  const close = useCallback(() => setContent(null), []);
  const modal = useCallback((render: (close: () => void) => ReactNode) => setContent(render(close)), [close]);
  const ask = useCallback((title: string, opts: { label?: string; initial?: string; placeholder?: string; multiline?: boolean } = {}) =>
    new Promise<string | null>(resolve => {
      const done = (v: string | null) => { setContent(null); resolve(v); };
      setContent(<AskBox title={title} {...opts} onDone={done} />);
    }), []);
  // Số chỗ đặt hộp thoại (ModalHost) đang có bên trong cây giao diện, ví dụ trong ProjectProvider.
  const [hosts, setHosts] = useState(0);
  const host = useMemo(() => ({ content, close, register: () => { setHosts(n => n + 1); return () => setHosts(n => n - 1); } }), [content, close]);
  return (
    <Ctx.Provider value={{ toast, modal, ask }}>
      <HostCtx.Provider value={host}>
        {children}
        {hosts === 0 && <ModalView content={content} close={close} />}
      </HostCtx.Provider>
      <div className={`toast ${msg ? 'show' : ''}`}>{msg}</div>
    </Ctx.Provider>
  );
}

// Hộp thoại phải vẽ bên trong ProjectProvider thì form (vd. Thêm công việc) mới đọc được dữ liệu dự án.
// Khi có ModalHost ở đó, UiProvider nhường chỗ, không tự vẽ hộp thoại nữa.
const HostCtx = createContext<{ content: ReactNode; close: () => void; register: () => () => void }>(null!);
export function ModalHost() {
  const { content, close, register } = useContext(HostCtx);
  useEffect(register, []); // eslint-disable-line react-hooks/exhaustive-deps
  return <ModalView content={content} close={close} />;
}
function ModalView({ content, close }: { content: ReactNode; close: () => void }) {
  if (!content) return null;
  return <>
    <div className="scrim show" style={{ zIndex: 55 }} onClick={close} />
    <div className="modal show" role="dialog">{content}</div>
  </>;
}

function AskBox({ title, label, initial = '', placeholder, multiline, onDone }: { title: string; label?: string; initial?: string; placeholder?: string; multiline?: boolean; onDone: (v: string | null) => void }) {
  const [v, setV] = useState(initial);
  return (
    <form onSubmit={e => { e.preventDefault(); if (v.trim()) onDone(v.trim()); }}>
      <div className="mh">{title}</div>
      <div className="mb">
        {label && <label className="f">{label}</label>}
        {multiline
          ? <textarea className="input" autoFocus value={v} placeholder={placeholder} onChange={e => setV(e.target.value)} />
          : <input className="input" autoFocus value={v} placeholder={placeholder} onChange={e => setV(e.target.value)} />}
      </div>
      <div className="mf"><button type="button" className="btn" onClick={() => onDone(null)}>Hủy</button><button className="btn primary" disabled={!v.trim()}>Đồng ý</button></div>
    </form>
  );
}
