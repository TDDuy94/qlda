import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { useP } from '../project';
import { useUi, Warn, tone, memberCellStyle } from '../ui';
import type { Logic } from '../logic';
import type { Cat, Task } from '../types';
import { TaskForm } from './TaskForm';

const FILTERS: [string, string, (t: Task, L: Logic) => boolean][] = [
  ['all', 'Tất cả', () => true],
  ['unassigned', 'Chưa nhận', t => !t.assignee_id],
  ['late', 'Quá hạn', (t, L) => L.isLate(t)],
  ['soon', 'Sắp đến hạn', (t, L) => L.isSoon(t)],
  ['doing', 'Đang làm', (t, L) => ['doing', 'rework'].includes(L.state(t))],
  ['review', 'Chờ duyệt', (t, L) => L.state(t) === 'review'],
  ['paused', 'Tạm dừng', (t, L) => L.state(t) === 'paused'],
  ['done', 'Hoàn thành', (t, L) => L.state(t) === 'done'],
  ['unknown', 'Chưa xác định', (t, L) => L.state(t) === 'unknown'],
];

// Nút "Nhận việc" dùng ở nhiều nơi.
export function ClaimButton({ t }: { t: Task }) {
  const P = useP();
  return <button className="btn sm accent" onClick={e => {
    e.stopPropagation();
    if (!P.myId) return;
    const doing = P.L.catOf('status', 'doing');
    // Việc tự nhận không tính là "mới được giao".
    P.saveTask(t, { assignee_id: P.myId, ...(t.status_id ? {} : { status_id: doing?.id ?? null }) }, 'Bạn đã nhận việc: ' + t.title)
      .then(r => r && P.markSeen(r));
  }}>Nhận việc</button>;
}

// Một dòng của bảng, cột giống Google Sheet. Các ô chọn sửa ngay tại chỗ; bấm tên việc để mở chi tiết.
// Người kiểm do người quản lý đề xuất; trạng thái người kiểm thì ai trong dự án cũng đổi được.
const stop = (e: { stopPropagation: () => void }) => e.stopPropagation();
const num = (v: string) => (v ? Number(v) : null);

function Row({ t, sub, nested }: { t: Task; sub?: boolean; nested: boolean }) {
  const P = useP(); const ui = useUi(); const { L } = P;
  const cats = P.d.categories;
  const of = (k: Cat['kind']) => cats.filter(c => c.kind === k);
  const byId = (id: number | null) => cats.find(c => c.id === id);
  const save = (c: Partial<Task>) => P.saveTask(t, c, 'Đã lưu');
  const K = nested && !sub ? P.kids(t) : [];
  const dn = K.filter(x => L.state(x) === 'done').length;
  const sel = (id: number | null) => `cell s-${id ? tone(byId(id), cats) : 'none'}`;
  const setReview = async (v: string) => {
    const c = byId(num(v));
    if (c?.meaning === 'rework') {
      const r = await ui.ask('Cần cập nhật tiếp', { label: 'Lý do (người phụ trách sẽ thấy)', multiline: true });
      if (r) save({ review_id: c.id, review_note: r });
    } else save({ review_id: c?.id ?? null });
  };
  return (
    <>
      <tr className={`row ${sub ? 'sub-row' : ''}`} onClick={() => P.openTask(t.id)}>
        <td className="title-cell">{t.title}{t.parent_id && !sub ? <small>việc con của: {P.tasks.find(x => x.id === t.parent_id)?.title}</small> : null}
          {K.length > 0 && <small>{dn}/{K.length} việc con xong</small>}
          {t.blocker && <small style={{ color: 'var(--rework)' }}>⚑ {t.blocker}</small>}</td>
        <td onClick={stop}>
          <select className={`cell ${t.assignee_id ? 'who-cell' : 's-none'}`} style={memberCellStyle(t.assignee_id)} value={t.assignee_id ?? ''} onChange={e => save({ assignee_id: num(e.target.value) })}>
            <option value="">Chưa có người nhận</option>
            {P.d.members.filter(m => m.active || m.id === t.assignee_id).map(m => <option key={m.id} value={m.id}>{m.name}</option>)}
          </select>
          {!t.assignee_id && <ClaimButton t={t} />}
        </td>
        <td onClick={stop}><select className={sel(t.priority_id)} value={t.priority_id ?? ''} onChange={e => save({ priority_id: num(e.target.value) })}>
          <option value="">Chưa có</option>{of('priority').map(c => <option key={c.id} value={c.id}>{c.value}</option>)}</select></td>
        <td onClick={stop}><select className={sel(t.status_id)} value={t.status_id ?? ''} onChange={e => save({ status_id: num(e.target.value) })}>
          <option value="">Chưa xác định</option>{of('status').map(c => <option key={c.id} value={c.id}>{c.value}</option>)}</select></td>
        <td onClick={stop}>{P.isMgr
          ? <select className={`cell ${t.reviewer_id ? 'who-cell' : 's-none'}`} style={memberCellStyle(t.reviewer_id)} value={t.reviewer_id ?? ''} onChange={e => save({ reviewer_id: num(e.target.value) })}>
              <option value="">Chưa đề xuất</option>
              {P.d.members.filter(m => m.active || m.id === t.reviewer_id).map(m => <option key={m.id} value={m.id}>{m.name}</option>)}</select>
          : <span className={`cell ro ${t.reviewer_id ? 'who-cell' : 's-none'}`} style={memberCellStyle(t.reviewer_id)} title="Người quản lý dự án đề xuất người kiểm">{P.name(t.reviewer_id) || 'Chưa đề xuất'}</span>}</td>
        <td onClick={stop}><select className={sel(t.review_id)} value={t.review_id ?? ''} onChange={e => setReview(e.target.value)}>
          <option value="">Chưa kiểm</option>{of('review').map(c => <option key={c.id} value={c.id}>{c.value}</option>)}</select></td>
        <td onClick={stop}><span className="drange">
          <input className="cell" type="date" title="Ngày bắt đầu" value={t.start_date ?? ''} onChange={e => save({ start_date: e.target.value || null })} />
          <input className="cell" type="date" title="Hạn hoàn thành" value={t.due_date ?? ''} onChange={e => save({ due_date: e.target.value || null })} />
        </span></td>
        <td><Warn t={t} L={L} /></td>
        <td onClick={stop}><input className="cell" type="date" title="Ngày nộp hồ sơ" value={t.submit_date ?? ''} onChange={e => save({ submit_date: e.target.value || null })} /></td>
        <td onClick={stop}><NoteCell t={t} /></td>
        {/* Cột Xóa: chỉ người quản lý thấy; nút chỉ có ở việc đã hoàn thành hoặc đã lưu trữ */}
        {P.isMgr && <td onClick={stop}>{(L.state(t) === 'done' || t.archived_at) && <button className="btn sm" style={{ color: 'var(--late)' }} title="Xóa việc đã hoàn thành (chỉ người quản lý)" onClick={() => P.deleteTask(t)}>Xóa</button>}</td>}
      </tr>
      {K.map(k => <Row key={k.id} t={k} sub nested={nested} />)}
    </>
  );
}

function NoteCell({ t }: { t: Task }) {
  const P = useP();
  const [v, setV] = useState(t.note);
  useEffect(() => setV(t.note), [t.note]);
  const ref = useRef<HTMLTextAreaElement>(null);
  // Ô tự cao theo nội dung để thấy hết các dòng.
  useLayoutEffect(() => { const el = ref.current; if (el) { el.style.height = 'auto'; el.style.height = el.scrollHeight + 'px'; } }, [v]);
  const commit = () => { if (v !== t.note) P.saveTask(t, { note: v }, 'Đã lưu'); };
  // Enter xuống dòng; Ctrl+Enter hoặc bấm ra ngoài để lưu; Esc bỏ thay đổi.
  return <textarea ref={ref} className="cell note-cell" rows={1} value={v} placeholder="—" title="Enter để xuống dòng, Ctrl+Enter để lưu"
    onChange={e => setV(e.target.value)} onBlur={commit}
    onKeyDown={e => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) e.currentTarget.blur(); if (e.key === 'Escape') setV(t.note); }} />;
}

export function Tasks() {
  const P = useP(); const ui = useUi(); const { L } = P;
  const initial = new URLSearchParams(location.hash.split('?')[1] || '').get('loc') || 'all';
  const [filter, setFilter] = useState(initial);
  const [who, setWho] = useState('all');
  const [q, setQ] = useState('');
  useEffect(() => setFilter(initial), [initial]);

  const fn = (FILTERS.find(x => x[0] === filter) ?? FILTERS[0])[2];
  const base = filter === 'review' ? P.tasks : P.roots; // chờ duyệt: hiện cả việc con
  const sortKey = (t: Task) => (L.state(t) === 'done' ? '2' : '1') + (t.due_date ?? '9999');
  const list = base.filter(t => fn(t, L) && (who === 'all' || t.assignee_id === Number(who)) && (!q || t.title.toLowerCase().includes(q.toLowerCase())))
    .sort((a, b) => sortKey(a).localeCompare(sortKey(b)));
  const nested = filter !== 'review';

  return (
    <>
      <div className="head">
        <div><h1>Công việc</h1><div className="sub">{P.roots.length} việc · {P.d.project.name}</div></div>
        <span className="spacer" />
        <button className="btn primary" onClick={() => ui.modal(close => <TaskForm close={close} />)}>＋ Thêm việc</button>
      </div>
      <div className="toolbar">
        <input className="search" placeholder="Tìm công việc…" value={q} onChange={e => setQ(e.target.value)} />
        <select className="input" style={{ width: 'auto' }} value={who} onChange={e => setWho(e.target.value)}>
          <option value="all">Mọi người phụ trách</option>
          {P.d.members.map(m => <option key={m.id} value={m.id}>{m.name}</option>)}
        </select>
      </div>
      <div className="chips" style={{ marginBottom: 12 }}>
        {FILTERS.map(([k, l, f]) => (
          <button key={k} className={`chip ${filter === k ? 'on' : ''}`} onClick={() => setFilter(k)}>
            {l}<span className="count">{(k === 'review' ? P.tasks : P.roots).filter(t => f(t, L)).length}</span>
          </button>))}
      </div>
      <div className="card" style={{ overflow: 'auto' }}>
        <table className="ttable"><tbody>
          <tr><th>Tên công việc</th><th>Người phụ trách</th><th>Mức ưu tiên</th><th>Trạng thái</th><th>Người kiểm</th><th>Trạng thái người kiểm</th><th>Bắt đầu<br />Hạn hoàn thành</th><th>Cảnh báo</th><th>Nộp hồ sơ</th><th>Lưu ý</th>{P.isMgr && <th>Xóa</th>}</tr>
          {list.map(t => <Row key={t.id} t={t} nested={nested} />)}
          {!list.length && <tr><td colSpan={P.isMgr ? 11 : 10} className="empty">Không có việc nào khớp bộ lọc.</td></tr>}
        </tbody></table>
      </div>
    </>
  );
}
