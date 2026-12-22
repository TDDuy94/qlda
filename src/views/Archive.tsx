import { Fragment, useState } from 'react';
import { useP } from '../project';
import { Pill, SecTag } from '../ui';
import { fmtDate } from '../logic';
import type { Task } from '../types';

// Việc đã lưu trữ: ai trong dự án cũng xem và khôi phục được; xóa hẳn thì chỉ người quản lý.
// Việc con xếp dưới việc cha nếu việc cha cũng đã lưu trữ, còn lại hiện thành dòng riêng.
export function Archive() {
  const P = useP(); const { L } = P;
  const [q, setQ] = useState('');
  const all = P.d.tasks.filter(P.isArchived);
  const ids = new Set(all.map(t => t.id));
  const hit = (t: Task) => t.title.toLowerCase().includes(q.trim().toLowerCase());
  const tops = all.filter(t => !t.parent_id || !ids.has(t.parent_id))
    .filter(t => hit(t) || P.kids(t).some(hit))
    .sort((a, b) => (b.archived_at ?? '').localeCompare(a.archived_at ?? '') || b.id - a.id);
  const cols = P.sections.length ? 6 : 5;

  const row = (t: Task, sub: boolean) => (
    <tr key={t.id} className={`row ${sub ? 'sub-row' : ''}`} onClick={() => P.openTask(t.id)}>
      {P.sections.length > 0 && <td>{!sub && <SecTag id={P.secOf(t)} sections={P.sections} />}</td>}
      <td className="title-cell">{t.title}{t.parent_id && !sub && <div className="sub">việc con của: {P.d.tasks.find(x => x.id === t.parent_id)?.title}</div>}</td>
      <td>{P.name(t.assignee_id) || <span className="none">Chưa có người nhận</span>}</td>
      <td><Pill t={t} L={L} /></td>
      <td>{t.archived_at && fmtDate(new Date(t.archived_at).toLocaleDateString('en-CA', { timeZone: 'Asia/Ho_Chi_Minh' }))}</td>
      <td onClick={e => e.stopPropagation()}><span className="row-actions">
        <button className="btn sm" onClick={() => P.restoreTask(t)}>Khôi phục</button>
        {P.isMgr && <button className="btn sm" style={{ color: 'var(--late)' }} onClick={() => P.deleteTask(t)}>Xóa</button>}
      </span></td>
    </tr>);

  return (
    <>
      <div className="head"><div><h1>Lưu trữ</h1><div className="sub">{all.length} việc đã lưu trữ · {P.d.project.name}</div></div></div>
      <div className="toolbar"><input className="search" placeholder="Tìm việc đã lưu trữ…" value={q} onChange={e => setQ(e.target.value)} /></div>
      <div className="card" style={{ overflow: 'auto' }}>
        <table className="ptable"><tbody>
          <tr>{P.sections.length > 0 && <th>Hạng mục</th>}<th>Tên công việc</th><th>Người phụ trách</th><th>Trạng thái</th><th>Ngày lưu trữ</th><th></th></tr>
          {tops.map(t => <Fragment key={t.id}>{row(t, false)}{!t.parent_id && P.kids(t).map(k => row(k, true))}</Fragment>)}
          {!tops.length && <tr><td colSpan={cols} className="empty">{all.length ? 'Không có việc nào khớp.' : 'Chưa có việc nào được lưu trữ.'}</td></tr>}
        </tbody></table>
      </div>
    </>
  );
}
