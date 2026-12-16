import { useState } from 'react';
import { api } from '../api';
import { useP } from '../project';
import { tone, useUi, Who, secColor } from '../ui';
import type { Cat } from '../types';

const KIND_LABEL: Record<Cat['kind'], string> = { status: 'Trạng thái', priority: 'Mức ưu tiên', review: 'Trạng thái người kiểm', section: 'Hạng mục' };
const MEANING: Record<string, string> = { doing: 'đang làm', done: 'hoàn thành', paused: 'tạm dừng', rework: 'cần cập nhật' };

// Mỗi lần deploy, Cloudflare Pages tạo thêm địa chỉ riêng <mã 8 ký tự>.<dự án>.pages.dev, gắn cố định với bản đó.
// Link gửi vào Zalo luôn dùng địa chỉ chính để mọi người được dùng bản mới nhất.
function mainOrigin() {
  const m = location.hostname.match(/^[0-9a-f]{8}\.(.+\.pages\.dev)$/);
  return m ? `${location.protocol}//${m[1]}` : location.origin;
}

// Màn hình quản lý của người quản lý dự án.
export function ProjectAdmin() {
  const P = useP(); const ui = useUi();
  const pid = P.d.project.id;
  const [newName, setNewName] = useState('');
  const link = P.d.linkToken ? `${mainOrigin()}/p/${P.d.linkToken}` : '';
  const run = async (fn: () => Promise<unknown>, msg: string) => { try { await fn(); await P.reload(); ui.toast(msg); } catch (e) { ui.toast((e as Error).message); } };
  const archived = P.d.tasks.filter(t => t.archived_at);
  // Việc gốc chưa có hạng mục (việc cũ, việc nhập từ Sheet) để gán hàng loạt.
  const unset = P.d.tasks.filter(t => !t.parent_id && !t.section_id).length;
  const [bulk, setBulk] = useState('');

  return (
    <>
      <div className="head"><div><h1>Quản lý dự án</h1><div className="sub">{P.d.project.name} · {P.d.level === 'owner' ? 'chủ web' : 'người quản lý dự án'}</div></div></div>
      <div className="grid two">
        <div className="card pad">
          <h2>Link truy cập của dự án</h2>
          <div className="linkbox"><span>{link || 'Chưa có link'}</span><button className="btn sm" onClick={() => navigator.clipboard.writeText(link).then(() => ui.toast('Đã sao chép link'), () => ui.toast('Không sao chép được, hãy chọn và sao chép tay'))}>Sao chép</button></div>
          <div className="callout" style={{ marginTop: 10 }}>Ai có link này đều xem và thao tác được như thành viên dự án, kể cả người được chuyển tiếp. Tên tự chọn không xác thực danh tính. Đổi link thì link cũ hết hiệu lực ngay.</div>
          <div style={{ marginTop: 10 }}><button className="btn" onClick={() => confirm('Đổi link? Mọi người đang dùng link cũ sẽ phải mở link mới.') && run(() => api('POST', `/p/${pid}/link/rotate`, {}), 'Đã tạo link mới. Hãy gửi lại vào nhóm Zalo.')}>↻ Đổi link</button></div>

          <h2 style={{ marginTop: 22 }}>Danh mục</h2>
          <div className="sub" style={{ marginBottom: 8 }}>Đổi tên hiển thị không ảnh hưởng cách tính tiến độ.</div>
          {(['section', 'status', 'priority', 'review'] as const).map(kind => (
            <div key={kind} style={{ marginBottom: 10 }}>
              <div className="inline" style={{ justifyContent: 'space-between' }}><b style={{ fontSize: 13 }}>{KIND_LABEL[kind]}</b>
                <button className="btn sm" onClick={async () => {
                  const value = await ui.ask(`Thêm vào ${KIND_LABEL[kind]}`, { label: 'Tên hiển thị' });
                  if (!value) return;
                  let meaning = '';
                  if (kind === 'status') meaning = (await ui.ask('Ý nghĩa để tính tiến độ', { label: 'Gõ một trong: doing (đang làm), done (hoàn thành), paused (tạm dừng)', initial: 'doing' })) ?? '';
                  if (kind === 'review') meaning = (await ui.ask('Ý nghĩa để tính tiến độ', { label: 'Gõ một trong: done (hoàn thành), rework (cần cập nhật)', initial: 'rework' })) ?? '';
                  run(() => api('POST', `/p/${pid}/categories`, { kind, value, meaning }), 'Đã thêm');
                }}>＋ Thêm</button></div>
              <div className="inline" style={{ marginTop: 6 }}>
                {kind === 'section' && !P.sections.length && <span className="sub">Chưa có. Thêm hạng mục (ví dụ C1, C2, C3) để chia việc theo hạng mục; dự án không dùng thì để trống.</span>}
                {P.d.categories.filter(c => c.kind === kind).map(c => (
                  <button key={c.id} className={`pill s-${tone(c, P.d.categories)}`} style={{ border: 0, cursor: 'pointer', ...(kind === 'section' ? { background: secColor(c.id, P.sections), color: '#fff' } : {}) }} title={`Bấm để đổi tên${MEANING[c.meaning] ? ' · được tính là ' + MEANING[c.meaning] : ''}`} onClick={async () => {
                    const v = await ui.ask('Đổi tên hiển thị', { initial: c.value });
                    if (v && v !== c.value) run(() => api('PATCH', `/p/${pid}/categories/${c.id}`, { value: v }), 'Đã đổi tên');
                  }}>{c.value}</button>))}
              </div>
              {kind === 'section' && P.sections.length > 0 && unset > 0 && (
                <div className="callout inline" style={{ marginTop: 8 }}>
                  <span>{unset} việc chưa có hạng mục. Gán tất cả vào</span>
                  <select className="input" style={{ width: 'auto', padding: '3px 6px' }} value={bulk} onChange={e => setBulk(e.target.value)}>
                    <option value="">Chọn hạng mục</option>{P.sections.map(s => <option key={s.id} value={s.id}>{s.value}</option>)}
                  </select>
                  <button className="btn sm" disabled={!bulk} onClick={() => {
                    const s = P.sections.find(x => x.id === Number(bulk));
                    if (s && confirm(`Gán ${unset} việc chưa có hạng mục (kèm việc con) vào ${s.value}?`)) run(() => api('POST', `/p/${pid}/sections/${s.id}/assign-unset`, {}), 'Đã gán vào ' + s.value).then(() => setBulk(''));
                  }}>Gán</button>
                </div>)}
            </div>))}
        </div>

        <div className="card pad">
          <h2>Thành viên dự án</h2>
          <table><tbody>{P.d.members.map(m => (
            <tr key={m.id} style={{ opacity: m.active ? 1 : 0.5 }}>
              <td><Who id={m.id} name={m.name} /></td>
              <td>{m.role === 'manager' ? <span className="tag kh">Quản lý</span> : <span className="tag">Thành viên</span>}{!m.active && <span className="tag" style={{ marginLeft: 4 }}>Đã ngừng</span>}</td>
              <td className="num">{(m.role !== 'manager' || P.d.level === 'owner') && <button className="btn sm" style={{ marginRight: 6 }} title="Đổi tên áp dụng cho mọi dự án người này tham gia" onClick={async () => {
                  const v = (await ui.ask('Sửa tên thành viên', { label: 'Họ tên (đổi ở mọi dự án người này tham gia)', initial: m.name }))?.trim();
                  if (v && v !== m.name) run(() => api('PATCH', `/p/${pid}/members/${m.id}`, { name: v }), 'Đã đổi tên thành ' + v);
                }}>Sửa</button>}
                {(m.role !== 'manager' || P.d.level === 'owner') && <button className="btn sm" onClick={() => run(() => api('PATCH', `/p/${pid}/members/${m.id}`, { active: !m.active }), m.active ? 'Đã ngừng thành viên' : 'Đã thêm lại')}>{m.active ? 'Ngừng' : 'Thêm lại'}</button>}
                {m.role !== 'manager' && <button className="btn sm" style={{ marginLeft: 6 }} title="Chỉ xóa được người chưa từng được giao việc trong dự án" onClick={() => confirm(`Xóa ${m.name} khỏi dự án? Chỉ xóa được khi người này chưa từng được giao việc.`) && run(() => api('DELETE', `/p/${pid}/members/${m.id}`, {}), 'Đã xóa ' + m.name)}>Xóa</button>}</td>
            </tr>))}</tbody></table>
          <form className="inline" style={{ marginTop: 10 }} onSubmit={e => { e.preventDefault(); if (newName.trim()) run(() => api('POST', `/p/${pid}/members`, { name: newName }), 'Đã thêm ' + newName).then(() => setNewName('')); }}>
            <input className="input" style={{ flex: 1 }} placeholder="Họ tên thành viên mới (đúng tên thật)" value={newName} onChange={e => setNewName(e.target.value)} />
            <button className="btn primary" disabled={!newName.trim()}>Thêm</button>
          </form>
          <div className="sub" style={{ marginTop: 6, fontSize: 12 }}>Quyền người quản lý do chủ web cấp trong trang Quản trị.</div>

          <h2 style={{ marginTop: 22 }}>Việc đã lưu trữ ({archived.length})</h2>
          {archived.map(t => (
            <div key={t.id} className="item" style={{ padding: '8px 0', cursor: 'default' }}>
              <div className="grow">{t.title}</div>
              <span className="row-actions"><button className="btn sm" onClick={() => P.saveTask(t, { archived: false }, 'Đã khôi phục')}>Khôi phục</button>
                <button className="btn sm" onClick={() => P.deleteTask(t)}>Xóa</button></span>
            </div>))}
          {!archived.length && <div className="sub">Không có việc nào.</div>}
        </div>
      </div>
    </>
  );
}
