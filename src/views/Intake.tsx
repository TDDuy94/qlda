import { useState } from 'react';
import { api } from '../api';
import { useP } from '../project';
import { LinkOrPath, useUi } from '../ui';
import { fmtTime } from '../logic';
import { INTAKE_KINDS, type IntakeKind } from '../../shared/defaults';
import type { Intake } from '../types';
import { TaskForm } from './TaskForm';
import { RichText, useImageInsert } from '../images';

const TAG: Record<IntakeKind, string> = { yeu_cau_kh: 'kh', phan_hoi_kh: 'ph', noi_bo: 'nb' };
const STAT: Record<Intake['status'], [string, string]> = { new: ['Chưa xử lý', 's-review'], task: ['Đã tạo việc', 's-done'], ack: ['Đã ghi nhận', 's-paused'] };

// Giá trị đã nhập ở các mục trước (mới nhất trước, không trùng) để người sau chọn lại.
// Người gửi ưu tiên những người từng gửi trong nhóm Zalo đang chọn.
function suggest(items: Intake[], group: string) {
  const uniq = (xs: string[]) => [...new Set(xs.map(x => x.trim()).filter(Boolean))];
  const recent = [...items].sort((a, b) => b.created_at.localeCompare(a.created_at));
  return {
    groups: uniq(recent.map(i => i.zalo_group)),
    senders: uniq([...recent.filter(i => group && i.zalo_group === group), ...recent].map(i => i.sender)),
  };
}
function Suggest({ items, group, id = 'dl' }: { items: Intake[]; group: string; id?: string }) {
  const { groups, senders } = suggest(items, group);
  return <>
    <datalist id={`${id}-zalo`}>{groups.map(g => <option key={g} value={g} />)}</datalist>
    <datalist id={`${id}-sender`}>{senders.map(g => <option key={g} value={g} />)}</datalist>
  </>;
}
// Tài liệu liên quan nhập mỗi dòng một link hoặc đường dẫn thư mục server.
const toLines = (v: string) => v.split(/\r?\n/).map(x => x.trim()).filter(Boolean);
function LinksInput({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  return <>
    <label className="f">Tài liệu liên quan</label>
    <textarea className="input" rows={2} value={value} onChange={e => onChange(e.target.value)} placeholder="Mỗi dòng một link hoặc đường dẫn thư mục server" />
  </>;
}

// ISO → giá trị ô datetime-local theo giờ máy.
const toLocalInput = (iso: string | null) => {
  if (!iso) return '';
  const d = new Date(iso); d.setMinutes(d.getMinutes() - d.getTimezoneOffset());
  return d.toISOString().slice(0, 16);
};

function IntakeEdit({ it, close }: { it: Intake; close: () => void }) {
  const P = useP(); const ui = useUi();
  const [kind, setKind] = useState<IntakeKind>(it.kind);
  const [f, setF] = useState({ content: it.content, zalo_group: it.zalo_group, sender: it.sender, occurred_at: toLocalInput(it.occurred_at), links: (it.links ?? []).join('\n') });
  const [busy, setBusy] = useState(false);
  const img = useImageInsert(P.d.project.id, f.content, v => setF(x => ({ ...x, content: v })));
  const save = async () => {
    if (!f.content.trim()) return ui.toast('Nội dung không được để trống');
    setBusy(true);
    try {
      P.setIntake(await api<Intake>('PATCH', `/p/${P.d.project.id}/intakes/${it.id}`, { ...f, links: toLines(f.links), kind, occurred_at: f.occurred_at ? new Date(f.occurred_at).toISOString() : null }));
      ui.toast('Đã lưu thay đổi'); close();
    } catch (e) { ui.toast((e as Error).message); } finally { setBusy(false); }
  };
  return <>
    <div className="mh">Sửa mục tiếp nhận</div>
    <div className="mb">
      <div className="seg2">{(Object.keys(INTAKE_KINDS) as IntakeKind[]).map(k => <button key={k} className={kind === k ? 'on' : ''} onClick={() => setKind(k)}>{INTAKE_KINDS[k]}</button>)}</div>
      <label className="f">Nội dung</label>
      <textarea ref={img.ref} className="input" autoFocus value={f.content} onChange={e => setF({ ...f, content: e.target.value })} onPaste={img.onPaste} />
      {img.tools}
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0 10px' }}>
        <div><label className="f">Nhóm Zalo</label><input className="input" list="ed-zalo" value={f.zalo_group} onChange={e => setF({ ...f, zalo_group: e.target.value })} /></div>
        <div><label className="f">Người gửi</label><input className="input" list="ed-sender" value={f.sender} onChange={e => setF({ ...f, sender: e.target.value })} /></div>
      </div>
      <label className="f">Thời điểm trao đổi</label>
      <input className="input" type="datetime-local" value={f.occurred_at} onChange={e => setF({ ...f, occurred_at: e.target.value })} />
      <LinksInput value={f.links} onChange={v => setF({ ...f, links: v })} />
      <Suggest items={P.d.intakes} group={f.zalo_group} id="ed" />
      {P.d.tasks.some(t => t.intake_id === it.id) && <div className="sub" style={{ marginTop: 8, fontSize: 12 }}>Việc đã tạo từ mục này giữ nguyên mô tả cũ, không đổi theo.</div>}
    </div>
    <div className="mf"><button className="btn" onClick={close}>Hủy</button><button className="btn primary" disabled={busy || img.busy} onClick={save}>Lưu</button></div>
  </>;
}

export function IntakeView() {
  const P = useP(); const ui = useUi();
  const [kind, setKind] = useState<IntakeKind>('yeu_cau_kh');
  const [f, setF] = useState({ content: '', zalo_group: '', sender: '', occurred_at: '', links: '' });
  const [show, setShow] = useState<'all' | 'new'>('all');
  const [busy, setBusy] = useState(false);
  const img = useImageInsert(P.d.project.id, f.content, v => setF(x => ({ ...x, content: v })));
  const list = P.d.intakes.filter(i => show === 'all' || i.status === 'new');

  const add = async () => {
    if (!f.content.trim()) return ui.toast('Dán nội dung Zalo trước');
    setBusy(true);
    try {
      const it = await api<Intake>('POST', `/p/${P.d.project.id}/intakes`, { ...f, links: toLines(f.links), kind, occurred_at: f.occurred_at ? new Date(f.occurred_at).toISOString() : null });
      P.setIntake(it); setF({ ...f, content: '', links: '' }); ui.toast('Đã lưu mục tiếp nhận');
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
          <textarea ref={img.ref} className="input" placeholder="Dán tin nhắn hoặc ảnh chụp Zalo vào đây…" value={f.content} onChange={e => setF({ ...f, content: e.target.value })} onPaste={img.onPaste} />
          {img.tools}
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0 10px' }}>
            <div><label className="f">Nhóm Zalo</label><input className="input" list="dl-zalo" value={f.zalo_group} onChange={e => setF({ ...f, zalo_group: e.target.value })} placeholder="VD: TD01 - CĐT & Thiết kế" /></div>
            <div><label className="f">Người gửi</label><input className="input" list="dl-sender" value={f.sender} onChange={e => setF({ ...f, sender: e.target.value })} placeholder="VD: Anh Minh (CĐT)" /></div>
          </div>
          <label className="f">Thời điểm trao đổi</label>
          <input className="input" type="datetime-local" value={f.occurred_at} onChange={e => setF({ ...f, occurred_at: e.target.value })} />
          <LinksInput value={f.links} onChange={v => setF({ ...f, links: v })} />
          <Suggest items={P.d.intakes} group={f.zalo_group} />
          <div className="sub" style={{ fontSize: 12, marginTop: 6 }}>Nhóm Zalo và người gửi gợi ý từ các mục đã nhập trước, bấm vào ô để chọn.</div>
          <div style={{ marginTop: 12 }}><button className="btn primary" disabled={busy || img.busy} onClick={add}>Lưu mục tiếp nhận</button></div>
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
                <RichText pid={P.d.project.id} text={i.content} className="c" />
                {!!i.links?.length && <div style={{ margin: "6px 0" }}><div className="sub" style={{ fontSize: 12 }}>Tài liệu liên quan</div>{i.links.map((l, k) => <div key={k}><LinkOrPath v={l} /></div>)}</div>}
                <div className="m">
                  {T.map(t => <button key={t.id} className="linkbtn" onClick={() => P.openTask(t.id)}>→ {t.title}</button>)}
                  <span className="spacer" />
                  <button className="btn sm" onClick={() => ui.modal(c => <TaskForm close={c} intake={{ id: i.id, content: i.content }} />)}>＋ Tạo việc</button>
                  {i.status === 'new' && <button className="btn sm" onClick={() => ack(i)}>Đã ghi nhận</button>}
                  <button className="btn sm" onClick={() => ui.modal(c => <IntakeEdit it={i} close={c} />)}>Sửa</button>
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
