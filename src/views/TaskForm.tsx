import { useState } from 'react';
import { useP } from '../project';
import { RichText } from '../images';

// Hộp thoại tạo việc (việc gốc, việc con, hoặc từ mục tiếp nhận).
export function TaskForm({ close, parentId, intake }: { close: () => void; parentId?: number; intake?: { id: number; content: string } }) {
  const P = useP();
  const prios = P.d.categories.filter(c => c.kind === 'priority');
  const [f, setF] = useState({ title: '', assignee_id: '', priority_id: String(P.L.catOf('priority', '3')?.id ?? ''), due_date: '' });
  const [busy, setBusy] = useState(false);
  const set = (k: keyof typeof f) => (e: { target: { value: string } }) => setF({ ...f, [k]: e.target.value });
  return (
    <form onSubmit={async e => {
      e.preventDefault(); if (!f.title.trim()) return; setBusy(true);
      const r = await P.createTask({ title: f.title, assignee_id: f.assignee_id ? Number(f.assignee_id) : null, priority_id: f.priority_id ? Number(f.priority_id) : null, due_date: f.due_date || null, parent_id: parentId ?? null, intake_id: intake?.id ?? null });
      setBusy(false); if (r) close();
    }}>
      <div className="mh">{intake ? 'Tạo việc từ mục tiếp nhận' : parentId ? 'Thêm việc con' : 'Thêm công việc'}</div>
      <div className="mb">
        {intake && <div className="note" style={{ marginBottom: 6, maxHeight: 90, overflow: 'auto' }}><RichText pid={P.d.project.id} text={intake.content} /></div>}
        <label className="f">Tên công việc</label>
        <input className="input" autoFocus value={f.title} onChange={set('title')} placeholder="VD: Cập nhật mặt đứng theo cửa lùa" />
        <label className="f">Người phụ trách</label>
        <select className="input" value={f.assignee_id} onChange={set('assignee_id')}>
          <option value="">Để trống, ai cũng nhận được</option>
          {P.d.members.filter(m => m.active).map(m => <option key={m.id} value={m.id}>{m.name}</option>)}
        </select>
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0 10px' }}>
          <div><label className="f">Mức ưu tiên</label><select className="input" value={f.priority_id} onChange={set('priority_id')}><option value="">Chưa có</option>{prios.map(p => <option key={p.id} value={p.id}>{p.value}</option>)}</select></div>
          <div><label className="f">Hạn hoàn thành</label><input className="input" type="date" value={f.due_date} onChange={set('due_date')} /></div>
        </div>
      </div>
      <div className="mf"><button type="button" className="btn" onClick={close}>Hủy</button><button className="btn primary" disabled={busy || !f.title.trim()}>Tạo việc</button></div>
    </form>
  );
}
