import { useState } from 'react';
import { api } from '../api';
import { useP } from '../project';
import { useUi } from '../ui';
import { fmtTime } from '../logic';
import { INTAKE_KINDS, type IntakeKind } from '../../shared/defaults';
import type { Intake } from '../types';
import { TaskForm } from './TaskForm';

const TAG: Record<IntakeKind, string> = { yeu_cau_kh: 'kh', phan_hoi_kh: 'ph', noi_bo: 'nb' };
const STAT: Record<Intake['status'], [string, string]> = { new: ['Chưa xử lý', 's-review'], task: ['Đã tạo việc', 's-done'], ack: ['Đã ghi nhận', 's-paused'] };

export function IntakeView() {
  const P = useP(); const ui = useUi();
  const [kind, setKind] = useState<IntakeKind>('yeu_cau_kh');
  const [f, setF] = useState({ content: '', zalo_group: '', sender: '', occurred_at: '' });
  const [show, setShow] = useState<'all' | 'new'>('all');
  const [busy, setBusy] = useState(false);
  const list = P.d.intakes.filter(i => show === 'all' || i.status === 'new');

  const add = async () => {
    if (!f.content.trim()) return ui.toast('Dán nội dung Zalo trước');
    setBusy(true);
    try {
      const it = await api<Intake>('POST', `/p/${P.d.project.id}/intakes`, { ...f, kind, occurred_at: f.occurred_at ? new Date(f.occurred_at).toISOString() : null });
      P.setIntake(it); setF({ ...f, content: '' }); ui.toast('Đã lưu mục tiếp nhận');
    } catch (e) { ui.toast((e as Error).message); } finally { setBusy(false); }
  };
  // Người quản lý xóa mục tiếp nhận (xóa mềm, bản xuất vẫn giữ). Việc đã tạo từ mục này không bị xóa theo.
  const del = async (i: Intake) => {
    if (!confirm('Xóa mục tiếp nhận này? Mục sẽ biến khỏi web; việc đã tạo từ mục này vẫn giữ nguyên.')) return;
    try { await api('DELETE', `/p/${P.d.project.id}/intakes/${i.id}`, {}); await P.reload(); ui.toast('Đã xóa mục tiếp nhận'); }
    catch (e) { ui.toast((e as Error).message); }
  };
  const ack = async (i: Intake) => {
    try { P.setIntake(await api<Intake>('PATCH', `/p/${P.d.project.id}/intakes/${i.id}`, { status: 'ack' })); ui.toast('Đã đánh dấu đã ghi nhận'); }
    catch (e) { ui.toast((e as Error).message); }
  };

  return (
    <>
      <div className="head"><div><h1>Tiếp nhận từ Zalo</h1><div className="sub">Dán nội dung cần xử lý, rồi tạo việc hoặc đánh dấu đã ghi nhận</div></div></div>
      <div className="grid two">
        <div className="card pad">
          <h2>Thêm mục tiếp nhận</h2>
          <div className="seg2" style={{ marginBottom: 8 }}>
            {(Object.keys(INTAKE_KINDS) as IntakeKind[]).map(k => <button key={k} className={kind === k ? 'on' : ''} onClick={() => setKind(k)}>{INTAKE_KINDS[k]}</button>)}
          </div>
          <label className="f">Nội dung (dán từ Zalo)</label>
          <textarea className="input" placeholder="Dán tin nhắn Zalo vào đây…" value={f.content} onChange={e => setF({ ...f, content: e.target.value })} />
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0 10px' }}>
            <div><label className="f">Nhóm Zalo</label><input className="input" value={f.zalo_group} onChange={e => setF({ ...f, zalo_group: e.target.value })} placeholder="VD: TD01 - CĐT & Thiết kế" /></div>
            <div><label className="f">Người gửi</label><input className="input" value={f.sender} onChange={e => setF({ ...f, sender: e.target.value })} placeholder="VD: Anh Minh (CĐT)" /></div>
          </div>
          <label className="f">Thời điểm trao đổi</label>
          <input className="input" type="datetime-local" value={f.occurred_at} onChange={e => setF({ ...f, occurred_at: e.target.value })} />
          <div style={{ marginTop: 12 }}><button className="btn primary" disabled={busy} onClick={add}>Lưu mục tiếp nhận</button></div>
        </div>
        <div className="card">
          <div className="section-title"><span>Đã tiếp nhận</span>
            <span className="inline"><button className={`chip ${show === 'all' ? 'on' : ''}`} onClick={() => setShow('all')}>Tất cả</button><button className={`chip ${show === 'new' ? 'on' : ''}`} onClick={() => setShow('new')}>Chưa xử lý</button></span></div>
          {list.map(i => {
            const T = P.d.tasks.filter(t => t.intake_id === i.id);
            return (
              <div key={i.id} className="intake">
                <div className="m"><span className={`tag ${TAG[i.kind]}`}>{INTAKE_KINDS[i.kind]}</span><span className={`pill ${STAT[i.status][1]}`}>{STAT[i.status][0]}</span>
                  {i.sender && <span>{i.sender}</span>}{i.zalo_group && <span>{i.zalo_group}</span>}<span>{fmtTime(i.occurred_at || i.created_at)}</span></div>
                <div className="c">{i.content}</div>
                <div className="m">
                  {T.map(t => <button key={t.id} className="linkbtn" onClick={() => P.openTask(t.id)}>→ {t.title}</button>)}
                  <span className="spacer" />
                  <button className="btn sm" onClick={() => ui.modal(c => <TaskForm close={c} intake={{ id: i.id, content: i.content }} />)}>＋ Tạo việc</button>
                  {i.status === 'new' && <button className="btn sm" onClick={() => ack(i)}>Đã ghi nhận</button>}
                  {P.isMgr && <button className="btn sm" onClick={() => del(i)}>Xóa</button>}
                  <span>· nhập bởi {i.created_by}</span>
                </div>
              </div>);
          })}
          {!list.length && <div className="empty">Chưa có mục tiếp nhận.</div>}
        </div>
      </div>
    </>
  );
}
