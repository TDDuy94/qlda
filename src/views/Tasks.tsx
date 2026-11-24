import { useEffect, useState } from 'react';
import { useP } from '../project';
import { useUi, Pill, Prio, Who, Warn } from '../ui';
import { fmtDate, type Logic } from '../logic';
import type { Task } from '../types';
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

  const Row = ({ t, sub }: { t: Task; sub?: boolean }) => {
    const K = nested && !sub ? P.kids(t) : [];
    const dn = K.filter(x => L.state(x) === 'done').length;
    return (
      <>
        <tr className={`row ${sub ? 'sub-row' : ''}`} onClick={() => P.openTask(t.id)}>
          <td className="title-cell">{t.title}{t.parent_id && !sub ? <small>việc con của: {P.tasks.find(x => x.id === t.parent_id)?.title}</small> : null}
            {K.length > 0 && <small>{dn}/{K.length} việc con xong</small>}
            {t.blocker && <small style={{ color: 'var(--rework)' }}>⚑ {t.blocker}</small>}</td>
          <td>{t.assignee_id ? <Who id={t.assignee_id} name={P.name(t.assignee_id)} /> : <ClaimButton t={t} />}</td>
          <td><Prio v={L.value(t.priority_id)} /></td><td><Pill t={t} L={L} /></td>
          <td className="warn ok">{fmtDate(t.due_date)}</td><td><Warn t={t} L={L} /></td>
        </tr>
        {K.map(k => <Row key={k.id} t={k} sub />)}
      </>
    );
  };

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
        <table><tbody>
          <tr><th>Tên công việc</th><th>Người phụ trách</th><th>Ưu tiên</th><th>Trạng thái</th><th>Hạn</th><th>Cảnh báo</th></tr>
          {list.map(t => <Row key={t.id} t={t} />)}
          {!list.length && <tr><td colSpan={6} className="empty">Không có việc nào khớp bộ lọc.</td></tr>}
        </tbody></table>
      </div>
    </>
  );
}
