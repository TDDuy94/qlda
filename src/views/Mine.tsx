import { useP } from '../project';
import { go } from '../App';
import { Pill, Prio, SecTag } from '../ui';
import { fmtDate } from '../logic';
import type { Task } from '../types';

// Chia việc của người đang dùng thành các nhóm. Dùng chung cho trang Việc của tôi và nhãn số trên tab.
export function myGroups(P: ReturnType<typeof useP>) {
  const { L } = P;
  const all = P.myId ? P.tasks.filter(t => t.assignee_id === P.myId) : [];
  const newly = all.filter(t => !P.seen(t));
  const rest = all.filter(t => !newly.includes(t));
  const rework = rest.filter(t => L.state(t) === 'rework');
  const urgent = rest.filter(t => (L.isLate(t) || L.isSoon(t)) && L.state(t) !== 'rework');
  const doing = rest.filter(t => L.state(t) === 'doing' && !L.isLate(t) && !L.isSoon(t));
  const review = rest.filter(t => L.state(t) === 'review');
  const other = rest.filter(t => ['paused', 'unknown'].includes(L.state(t)) && !L.isLate(t) && !L.isSoon(t));
  // Việc chờ kiểm bạn đã nhận kiểm; người quản lý thấy thêm các việc chờ kiểm chưa có người kiểm.
  const approve = P.myId ? P.tasks.filter(t => L.state(t) === 'review' && (t.reviewer_id === P.myId || (P.isMgr && !t.reviewer_id))) : [];
  // Số trên tab: các việc cần bạn xử lý ngay (mới giao, cần cập nhật lại, quá hạn / sắp đến hạn, chờ bạn kiểm).
  const attention = new Set([...newly, ...rework, ...urgent, ...approve].map(t => t.id)).size;
  return { newly, rework, urgent, doing, review, other, approve, attention };
}

export function Mine() {
  const P = useP(); const { L } = P;
  if (!P.myId) return <div className="empty">Chọn tên để xem việc của bạn.</div>;
  const { newly, rework, urgent, doing, review, other, approve } = myGroups(P);

  // Bấm việc: sang tab Công việc, tới đúng dòng của việc đó (Tasks đọc tham số `viec`). Bấm rồi thì tính là đã xem.
  const goTask = (t: Task) => { if (t.assignee_id === P.myId) P.markSeen(t); go(`/p/${P.d.project.id}/cong-viec?viec=${t.id}`); };

  const Sec = ({ title, arr, hint }: { title: string; arr: Task[]; hint?: (t: Task) => React.ReactNode }) => (
    <>
      <div className="section-title"><span>{title}</span><span>{arr.length}</span></div>
      {arr.map(t => (
        <div key={t.id} className="item" title="Tới việc này ở tab Công việc" onClick={() => goTask(t)}>
          <div className="grow">
            <div className="t"><SecTag id={P.secOf(t)} sections={P.sections} />{t.title}{t.parent_id && <span className="tag" style={{ marginLeft: 6 }}>việc con</span>}</div>
            <div className="m"><Pill t={t} L={L} /> <Prio v={L.value(t.priority_id)} /> {t.due_date && <span>hạn {fmtDate(t.due_date)}</span>}{hint?.(t)}</div>
          </div>
          <span className={`warn ${L.warn(t).c}`}>{L.warn(t).l}</span>
        </div>))}
      {!arr.length && <div className="empty">Không có.</div>}
    </>
  );
  return (
    <>
      <div className="head"><div><h1>Việc của tôi</h1><div className="sub">{P.myName} · {P.d.project.name}</div></div></div>
      <div className="grid two">
        <div className="card">
          <Sec title="Mới được giao cho bạn" arr={newly} />
          <Sec title="Cần cập nhật lại" arr={rework} hint={t => t.review_note ? <span style={{ color: 'var(--rework)' }}>{t.review_note}</span> : null} />
          <Sec title="Quá hạn và sắp đến hạn" arr={urgent} />
          <Sec title="Đang làm" arr={doing} />
        </div>
        <div className="card">
          {(P.isMgr || approve.length > 0) && <Sec title="Chờ bạn kiểm" arr={approve} hint={t => <span>{P.name(t.assignee_id)}</span>} />}
          <Sec title="Đã báo hoàn thành, chờ duyệt" arr={review} />
          <Sec title="Tạm dừng / chưa xác định" arr={other} />
        </div>
      </div>
    </>
  );
}
