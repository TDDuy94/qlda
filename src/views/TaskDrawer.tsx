import { useEffect, useState } from 'react';
import { api } from '../api';
import { useP } from '../project';
import { useUi, Pill, Prio, Who, Avatar, Warn, LinkOrPath, SecTag } from '../ui';
import { fmtDate, fmtTime } from '../logic';
import { INTAKE_KINDS } from '../../shared/defaults';
import type { Task, TaskEvent } from '../types';
import { TaskForm } from './TaskForm';
import { ClaimButton, ReviewerCell } from './Tasks';
import { RichText } from '../images';

// Bảng chi tiết công việc: thông tin, việc con, lịch sử và các nút thao tác.
export function TaskDrawer() {
  const P = useP(); const ui = useUi(); const { L } = P;
  const t = P.d.tasks.find(x => x.id === P.openId) ?? null;
  const [events, setEvents] = useState<TaskEvent[]>([]);
  const [edit, setEdit] = useState(false);

  // Chỉ thoát chế độ Sửa khi mở sang việc khác. Lưu một ô làm tăng version; nếu thoát theo version
  // thì ô kế tiếp đang nhập bị đóng giữa chừng và mất chữ.
  useEffect(() => { setEdit(false); }, [t?.id]);

  useEffect(() => {
    if (!t) return;
    if (t.assignee_id === P.myId) P.markSeen(t);
    api<TaskEvent[]>('GET', `/p/${P.d.project.id}/tasks/${t.id}/events`).then(setEvents).catch(() => setEvents([]));
  }, [t?.id, t?.version]); // eslint-disable-line

  useEffect(() => {
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && P.openTask(null);
    window.addEventListener('keydown', esc); return () => window.removeEventListener('keydown', esc);
  }, [P]);

  const open = !!t;
  const close = () => P.openTask(null);
  if (!t) return <><div className="scrim" /><aside className="drawer" /></>;

  const s = L.state(t); const K = P.kids(t);
  const parent = P.d.tasks.find(x => x.id === t.parent_id);
  const intake = P.d.intakes.find(i => i.id === t.intake_id);
  const statusDone = L.catOf('status', 'done'), statusDoing = L.catOf('status', 'doing'), statusPaused = L.catOf('status', 'paused');
  const rvDone = L.catOf('review', 'done'), rvRework = L.catOf('review', 'rework');
  const save = (c: Partial<Task> & { archived?: boolean }, msg?: string) => P.saveTask(t, c, msg);

  const transfer = () => ui.modal(closeM => (
    <>
      <div className="mh">Chuyển việc</div>
      <div className="mb"><div className="sub">{t.title}</div>
        <label className="f">Chuyển cho (chỉ thành viên trong dự án)</label>
        <div className="people">{P.d.members.filter(m => m.active && m.id !== t.assignee_id).map(m => (
          <button key={m.id} className="person" onClick={async () => { closeM(); await save({ assignee_id: m.id }, 'Đã chuyển cho ' + m.name); }}>
            <Avatar id={m.id} name={m.name} /><span>{m.name}</span>
          </button>))}
        </div>
      </div>
      <div className="mf"><button className="btn" onClick={closeM}>Hủy</button></div>
    </>
  ));

  const actions: React.ReactNode[] = [];
  if (!t.assignee_id) actions.push(<ClaimButton key="claim" t={t} />);
  if (t.assignee_id && ['doing', 'rework', 'unknown'].includes(s)) actions.push(<button key="fin" className="btn good" onClick={() => save({ status_id: statusDone?.id ?? null, review_id: null }, 'Đã báo hoàn thành, chờ người kiểm duyệt')}>✓ Báo hoàn thành</button>);
  if (s === 'review') {
    actions.push(<button key="ok" className="btn good" onClick={() => save({ review_id: rvDone?.id ?? null }, 'Đã duyệt hoàn thành')}>Duyệt hoàn thành</button>);
    actions.push(<button key="rw" className="btn" onClick={async () => {
      const r = await ui.ask('Cần cập nhật tiếp', { label: 'Lý do (người phụ trách sẽ thấy)', multiline: true });
      if (r) save({ review_id: rvRework?.id ?? null, review_note: r }, 'Đã trả lại cho người phụ trách');
    }}>Cần cập nhật tiếp</button>);
  }
  if (t.assignee_id) actions.push(<button key="tr" className="btn" onClick={transfer}>⇄ Chuyển việc</button>);
  if (['doing', 'unknown', 'rework'].includes(s) && statusPaused) actions.push(<button key="pa" className="btn" onClick={() => save({ status_id: statusPaused.id })}>Tạm dừng</button>);
  if (s === 'paused' && statusDoing) actions.push(<button key="re" className="btn" onClick={() => save({ status_id: statusDoing.id })}>Tiếp tục</button>);
  if (P.isMgr && (s === 'done' || t.archived_at)) actions.push(<button key="del" className="btn" style={{ color: 'var(--late)' }} onClick={() => P.deleteTask(t)}>Xóa</button>);
  if (t.archived_at) { if (P.isMgr) actions.push(<button key="rs" className="btn" style={{ marginLeft: 'auto' }} onClick={() => save({ archived: false }, 'Đã khôi phục')}>Khôi phục</button>); }
  else actions.push(<button key="ar" className="btn" style={{ marginLeft: 'auto' }} onClick={async () => { if (await save({ archived: true }, 'Đã lưu trữ. Người quản lý khôi phục được.')) close(); }}>Lưu trữ</button>);

  return (
    <>
      <div className={`scrim ${open ? 'show' : ''}`} onClick={close} />
      <aside className={`drawer ${open ? 'show' : ''}`}>
        <div className="dh">
          <div style={{ flex: 1 }}>
            {parent && <div className="sub"><button className="linkbtn" onClick={() => P.openTask(parent.id)}>{parent.title}</button> ›</div>}
            <div style={{ fontSize: 17, fontWeight: 700, margin: '2px 0 6px' }}><SecTag id={P.secOf(t)} sections={P.sections} />{P.secOf(t) ? ' ' : ''}{t.title}</div>
            <Pill t={t} L={L} /> <span style={{ marginLeft: 6 }}><Warn t={t} L={L} /></span>
            {t.archived_at && <span className="tag" style={{ marginLeft: 6 }}>Đã lưu trữ</span>}
          </div>
          <button className="btn sm" onClick={() => setEdit(!edit)}>{edit ? 'Xong' : 'Sửa'}</button>
          <button className="x" onClick={close}>✕</button>
        </div>
        <div className="db">
          {s === 'rework' && t.review_note && <div className="callout" style={{ marginBottom: 14, background: 'var(--rework-soft)', color: '#7c2d12' }}><b>Người kiểm yêu cầu cập nhật:</b> {t.review_note}</div>}
          {edit ? <EditFields t={t} /> : (
            <div className="fields">
              {P.sections.length > 0 && <><span className="k">Hạng mục</span><span>{L.value(P.secOf(t)) || <span className="none">Chưa có hạng mục</span>}{t.parent_id ? <span className="sub"> (theo việc cha)</span> : null}</span></>}
              <span className="k">Người phụ trách</span><span><Who id={t.assignee_id} name={P.name(t.assignee_id)} /></span>
              <span className="k">Mức ưu tiên</span><span><Prio v={L.value(t.priority_id)} /></span>
              <span className="k">Ngày bắt đầu</span><span>{fmtDate(t.start_date) || '—'}</span>
              <span className="k">Hạn hoàn thành</span><span>{fmtDate(t.due_date) || '—'}</span>
              <span className="k">Ngày nộp hồ sơ</span><span>{fmtDate(t.submit_date) || '—'}</span>
              <span className="k">Người kiểm</span><span><ReviewerCell t={t} className="input" /></span>
              <span className="k">Trạng thái người kiểm</span><span>{L.value(t.review_id) || <span className="none">Chưa kiểm</span>}</span>
              {t.note && <><span className="k">Lưu ý</span><span style={{ whiteSpace: 'pre-wrap' }}>{t.note}</span></>}
            </div>)}
          {!edit && t.description && <div className="block"><h3>Mô tả</h3><div className="note">{t.description}</div></div>}
          {!edit && t.blocker && <div className="block"><h3>Vướng mắc</h3><div className="note">⚑ {t.blocker}</div></div>}
          {!t.parent_id && (
            <div className="block">
              <h3><span>Việc con {K.length > 0 && `(${K.filter(x => L.state(x) === 'done').length}/${K.length} xong)`}</span>
                <button className="btn sm" onClick={() => ui.modal(c => <TaskForm close={c} parentId={t.id} />)}>＋ Thêm việc con</button></h3>
              {K.length > 0 && <div className="progress" style={{ marginBottom: 8 }}><i style={{ width: `${(K.filter(x => L.state(x) === 'done').length / K.length) * 100}%` }} /></div>}
              {K.map(k => <div key={k.id} className="item" style={{ padding: '8px 0' }} onClick={() => P.openTask(k.id)}><div className="grow"><div className="t">{k.title}</div><div className="m">{P.name(k.assignee_id) || 'Chưa có người nhận'} · hạn {fmtDate(k.due_date)}</div></div><Pill t={k} L={L} /></div>)}
              {!K.length && <div className="sub">Chưa có việc con.</div>}
            </div>)}
          {intake && <div className="block"><h3>Từ mục tiếp nhận</h3><div className="note"><span className="tag">{INTAKE_KINDS[intake.kind]}</span> {intake.sender} · {intake.zalo_group}<RichText pid={P.d.project.id} text={intake.content} className="mt6" /></div></div>}
          <div className="block">
            <h3><span>Tài liệu liên quan</span><button className="btn sm" onClick={async () => {
              const u = await ui.ask('Dán link hoặc đường dẫn thư mục server', { placeholder: 'https://… hoặc \\\\server\\DuAn\\…' });
              if (u) save({ links: [...t.links, u] }, 'Đã thêm link');
            }}>＋ Dán link</button></h3>
            {t.links.map((l, i) => <div key={i} className="inline" style={{ justifyContent: 'space-between' }}><LinkOrPath v={l} /><button className="btn sm" onClick={() => save({ links: t.links.filter((_, j) => j !== i) })}>Bỏ</button></div>)}
            {!t.links.length && <div className="sub">Chưa có link (file đính kèm sẽ có ở giai đoạn 3).</div>}
          </div>
          <div className="block"><h3>Lịch sử</h3>
            <div className="timeline">{events.map((e, i) => (
              <div key={i} className="ev">{describe(e)}<small>{e.actor_name}{e.actor_kind === 'manager' || e.actor_kind === 'owner' ? ' (quản lý)' : ''} · {fmtTime(e.at.endsWith('Z') ? e.at : e.at + 'Z')}</small></div>))}
              {!events.length && <div className="sub">Chưa có thay đổi.</div>}
            </div>
          </div>
        </div>
        <div className="df">{actions}</div>
      </aside>
    </>
  );
}

function describe(e: TaskEvent) {
  if (e.field === 'created') return 'Tạo việc';
  if (e.field === 'deleted') return 'Xóa việc';
  if (e.field === 'assignee_id') return e.old_value ? `Chuyển việc: ${e.old_value} → ${e.new_value ?? '(trống)'}` : `Giao cho ${e.new_value}`;
  if (e.field === 'review_id') return e.new_value ? `Trạng thái người kiểm: ${e.new_value}` : 'Chờ người kiểm duyệt';
  if (e.field === 'reviewer_id') return e.new_value ? `Người kiểm: ${e.new_value}` : 'Bỏ tên người kiểm';
  if (e.field === 'archived_at') return e.new_value === 'Đã lưu trữ' ? 'Lưu trữ việc' : 'Khôi phục việc';
  if (e.field === 'links') return 'Cập nhật tài liệu liên quan';
  return <>{e.label}: <span className="diff">{e.old_value || '(trống)'}</span> → {e.new_value || '(trống)'}</>;
}

function EditFields({ t }: { t: Task }) {
  const P = useP();
  const cats = (k: string) => P.d.categories.filter(c => c.kind === k);
  const save = (c: Partial<Task>) => P.saveTask(t, c, 'Đã lưu');
  const num = (v: string) => (v ? Number(v) : null);
  const [text, setText] = useState({ title: t.title, description: t.description, blocker: t.blocker, note: t.note });
  const blur = (k: keyof typeof text) => () => { if (text[k] !== t[k]) save({ [k]: text[k] }); };
  return (
    <div className="fields">
      <span className="k">Tên công việc</span><input className="input" value={text.title} onChange={e => setText({ ...text, title: e.target.value })} onBlur={blur('title')} />
      {P.sections.length > 0 && <><span className="k">Hạng mục</span>
        {t.parent_id ? <span>{P.L.value(P.secOf(t)) || <span className="none">Chưa có hạng mục</span>} <span className="sub">(theo việc cha)</span></span>
          : <select className="input" value={t.section_id ?? ''} onChange={e => save({ section_id: num(e.target.value) })}><option value="">Chưa có hạng mục</option>{cats('section').map(c => <option key={c.id} value={c.id}>{c.value}</option>)}</select>}</>}
      <span className="k">Người phụ trách</span>
      <select className="input" value={t.assignee_id ?? ''} onChange={e => save({ assignee_id: num(e.target.value) })}><option value="">Chưa có người nhận</option>{P.d.members.filter(m => m.active || m.id === t.assignee_id).map(m => <option key={m.id} value={m.id}>{m.name}</option>)}</select>
      <span className="k">Trạng thái</span>
      <select className="input" value={t.status_id ?? ''} onChange={e => save({ status_id: num(e.target.value) })}><option value="">Chưa xác định</option>{cats('status').map(c => <option key={c.id} value={c.id}>{c.value}</option>)}</select>
      <span className="k">Mức ưu tiên</span>
      <select className="input" value={t.priority_id ?? ''} onChange={e => save({ priority_id: num(e.target.value) })}><option value="">Chưa có</option>{cats('priority').map(c => <option key={c.id} value={c.id}>{c.value}</option>)}</select>
      <span className="k">Ngày bắt đầu</span><input className="input" type="date" value={t.start_date ?? ''} onChange={e => save({ start_date: e.target.value || null })} />
      <span className="k">Hạn hoàn thành</span><input className="input" type="date" value={t.due_date ?? ''} onChange={e => save({ due_date: e.target.value || null })} />
      <span className="k">Ngày nộp hồ sơ</span><input className="input" type="date" value={t.submit_date ?? ''} onChange={e => save({ submit_date: e.target.value || null })} />
      <span className="k">Mô tả</span><textarea className="input" style={{ minHeight: 70 }} value={text.description} onChange={e => setText({ ...text, description: e.target.value })} onBlur={blur('description')} />
      <span className="k">Vướng mắc</span><textarea className="input" style={{ minHeight: 60 }} value={text.blocker} onChange={e => setText({ ...text, blocker: e.target.value })} onBlur={blur('blocker')} />
      <span className="k">Lưu ý</span><textarea className="input" style={{ minHeight: 60 }} value={text.note} onChange={e => setText({ ...text, note: e.target.value })} onBlur={blur('note')} />
    </div>
  );
}
