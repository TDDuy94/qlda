import { useEffect, useState } from 'react';
import { api } from '../api';
import { useUi } from '../ui';
import { fmtTime } from '../logic';
import { FEEDBACK_STATUSES } from '../../shared/defaults';
import type { Feedback } from '../types';

export function FeedbackView({ isOwner, projectId, author }: { isOwner: boolean; projectId: number | null; author: string }) {
  const ui = useUi();
  const [list, setList] = useState<Feedback[] | null>(null);
  const [kind, setKind] = useState<'de_xuat' | 'loi'>('de_xuat');
  const [content, setContent] = useState('');
  const load = () => api<Feedback[]>('GET', '/feedback').then(setList).catch(e => { ui.toast(e.message); setList([]); });
  useEffect(() => { load(); }, []); // eslint-disable-line

  const send = async () => {
    try { await api('POST', '/feedback', { kind, content, project_id: projectId, created_by: author }); setContent(''); ui.toast('Cảm ơn góp ý của bạn'); load(); }
    catch (e) { ui.toast((e as Error).message); }
  };
  const setStatus = async (f: Feedback, status: string) => {
    try { await api('PATCH', `/feedback/${f.id}`, { status }); ui.toast('Đã cập nhật trạng thái góp ý'); load(); } catch (e) { ui.toast((e as Error).message); }
  };
  return (
    <>
      <div className="head"><div><h1>Góp ý cho web</h1><div className="sub">Báo lỗi hoặc đề xuất cải tiến. Không tính vào tiến độ dự án.</div></div></div>
      <div className="grid two">
        <div className="card pad">
          <h2>Gửi góp ý</h2>
          <div className="seg2"><button className={kind === 'de_xuat' ? 'on' : ''} onClick={() => setKind('de_xuat')}>Đề xuất</button><button className={kind === 'loi' ? 'on' : ''} onClick={() => setKind('loi')}>Báo lỗi</button></div>
          <label className="f">Nội dung</label>
          <textarea className="input" value={content} onChange={e => setContent(e.target.value)} placeholder="Bạn muốn web cải thiện điều gì?" />
          <div style={{ marginTop: 12 }}><button className="btn primary" disabled={!content.trim()} onClick={send}>Gửi góp ý</button></div>
        </div>
        <div className="card">
          {list === null && <div className="empty">Đang tải…</div>}
          {list?.map(f => (
            <div key={f.id} className="intake">
              <div className="m">
                <span className={`tag ${f.kind === 'loi' ? 'kh' : 'ph'}`}>{f.kind === 'loi' ? 'Báo lỗi' : 'Đề xuất'}</span>
                {isOwner
                  ? <select className="input" style={{ width: 'auto', padding: '3px 8px' }} value={f.status} onChange={e => setStatus(f, e.target.value)}>{FEEDBACK_STATUSES.map(s => <option key={s}>{s}</option>)}</select>
                  : <span className={`pill ${f.status === 'Mới' ? 's-review' : f.status === 'Đã xử lý' ? 's-done' : 's-doing'}`}>{f.status}</span>}
                <span>{f.created_by} · {fmtTime(f.created_at)}</span>{f.project_name && <span>· {f.project_name}</span>}
              </div>
              <div className="c">{f.content}</div>
            </div>))}
          {list && !list.length && <div className="empty">Chưa có góp ý.</div>}
        </div>
      </div>
    </>
  );
}
