import { useEffect, useState } from 'react';
import { api } from '../api';
import { useUi, Who } from '../ui';
import type { MeInfo } from '../types';
import { go } from '../App';

type Overview = {
  projects: { id: number; code: string; name: string; status: string; is_template: number; members: number; tasks: number }[];
  managers: { project_id: number; person_id: number; name: string }[];
  accounts: { id: number; username: string; is_owner: number; active: number; person_id: number; name: string }[];
  people: { id: number; name: string; active: number }[];
};

// Trang quản trị của chủ web: dự án, quyền người quản lý, tài khoản, xuất và nhập dữ liệu.
export function Owner({ me, reloadMe }: { me: MeInfo; reloadMe: () => Promise<void> }) {
  const ui = useUi();
  const [o, setO] = useState<Overview | null>(null);
  const load = () => api<Overview>('GET', '/admin/overview').then(setO).catch(e => ui.toast(e.message));
  useEffect(() => { if (me.account?.isOwner) load(); }, []); // eslint-disable-line
  if (!me.account?.isOwner) return <main><div className="card pad">Chỉ chủ web vào được trang này. <a href="#/login">Đăng nhập</a></div></main>;
  if (!o) return <div className="loading">Đang tải…</div>;
  const run = async (fn: () => Promise<unknown>, msg: string) => { try { await fn(); await load(); await reloadMe(); ui.toast(msg); return true; } catch (e) { ui.toast((e as Error).message); return false; } };

  const tpl = o.projects.find(p => p.is_template);
  const newProject = () => ui.modal(close => <Form title="Tạo dự án" fields={[['code', 'Mã dự án (VD: TD01)'], ['name', 'Tên dự án']]} close={close}
    note={tpl ? `Sao chép cấu trúc từ dự án mẫu ${tpl.name} (${tpl.code}): danh mục, Thông tin & Quy ước, thành viên và người quản lý. Không sao chép công việc và mục tiếp nhận.` : 'Chưa có dự án mẫu, dự án mới dùng danh mục mặc định.'}
    onSave={v => run(() => api('POST', '/admin/projects', v), 'Đã tạo dự án. Bạn đang là người quản lý dự án này.').then(ok => ok && close())} />);
  const setTemplate = (p: Overview['projects'][number]) => confirm(`Dùng ${p.name} làm dự án mẫu? Dự án mới tạo sau này sẽ sao chép cấu trúc của dự án này.`)
    && run(() => api('POST', `/admin/projects/${p.id}/template`, {}), `Đã đặt ${p.name} làm dự án mẫu`);
  // Xóa dự án: gõ đúng mã dự án để xác nhận, tránh bấm nhầm.
  const removeProject = async (p: Overview['projects'][number]) => {
    const v = await ui.ask(`Xóa dự án ${p.code} · ${p.name}`, { label: `Dự án biến khỏi web, link truy cập hết hiệu lực, không ai vào được nữa. Dữ liệu vẫn có trong bản xuất. Gõ mã dự án "${p.code}" để xác nhận.` });
    if (v === null) return;
    if (v.trim().toUpperCase() !== p.code.toUpperCase()) return ui.toast('Mã dự án không khớp, chưa xóa');
    run(() => api('DELETE', `/admin/projects/${p.id}`, {}), `Đã xóa dự án ${p.name}`);
  };
  const newAccount = () => ui.modal(close => <Form title="Tạo tài khoản quản lý" fields={[['name', 'Họ tên (trùng tên trong danh sách thành viên)'], ['username', 'Tên đăng nhập (chữ thường không dấu)'], ['password', 'Mật khẩu tạm (tối thiểu 10 ký tự)', 'password']]} close={close}
    onSave={v => run(() => api('POST', '/admin/accounts', v), 'Đã tạo tài khoản. Hãy gửi mật khẩu tạm riêng cho người đó.').then(ok => ok && close())} />);
  const rename = (p: Overview['projects'][number]) => ui.modal(close => <Form title="Đổi tên dự án" fields={[['code', 'Mã dự án (VD: TD01)'], ['name', 'Tên dự án']]} initial={{ code: p.code, name: p.name }} close={close}
    onSave={v => run(() => api('PATCH', `/admin/projects/${p.id}`, { code: v.code, name: v.name }), 'Đã đổi tên dự án').then(ok => ok && close())} />);
  const grant = (pid: number) => ui.modal(close => (
    <>
      <div className="mh">Cấp quyền người quản lý</div>
      <div className="mb"><div className="sub" style={{ marginBottom: 8 }}>Người được chọn cần có tài khoản đăng nhập để dùng quyền quản lý.</div>
        <div className="people">{o.people.filter(p => p.active).map(p => {
          const isM = o.managers.some(m => m.project_id === pid && m.person_id === p.id);
          const hasAcc = o.accounts.some(a => a.person_id === p.id && a.active);
          return <button key={p.id} className={`person ${isM ? 'on' : ''}`} onClick={() => run(() => api('POST', `/admin/projects/${pid}/managers`, { person_id: p.id, manager: !isM }), isM ? 'Đã bỏ quyền quản lý' : 'Đã cấp quyền quản lý').then(close)}>
            <Who id={p.id} name={p.name} />{!hasAcc && <span className="tag">chưa có tài khoản</span>}
          </button>;
        })}</div>
      </div>
      <div className="mf"><button className="btn" onClick={close}>Đóng</button></div>
    </>
  ));

  return (
    <main>
      <div className="head"><div><h1>Quản trị web</h1><div className="sub">Chủ web: {me.account.name}</div></div></div>
      <div className="card pad">
        <div className="inline" style={{ justifyContent: 'space-between', marginBottom: 10 }}><h2 style={{ margin: 0 }}>Dự án</h2><button className="btn primary" onClick={newProject}>＋ Tạo dự án</button></div>
        <div style={{ overflow: 'auto' }}><table><tbody>
          <tr><th>Mã dự án</th><th>Tên dự án</th><th>Người quản lý</th><th className="num">Thành viên</th><th className="num">Việc</th><th /></tr>
          {o.projects.map(p => (
            <tr key={p.id}>
              <td style={{ fontWeight: 600, whiteSpace: 'nowrap' }}>{p.code}</td>
              <td><button className="linkbtn" style={{ fontWeight: 600 }} onClick={() => go(`/p/${p.id}/tong-quan`)}>{p.name}</button>
                {p.is_template ? <span className="tag kh" style={{ marginLeft: 6 }} title="Dự án mới sao chép cấu trúc của dự án này">Dự án mẫu</span> : null}</td>
              <td><span className="inline">{o.managers.filter(m => m.project_id === p.id).map(m => <Who key={m.person_id} id={m.person_id} name={m.name} />)}</span></td>
              <td className="num">{p.members}</td><td className="num">{p.tasks}</td>
              <td><span className="row-actions"><button className="btn sm" onClick={() => rename(p)}>Đổi tên</button>{!p.is_template && <button className="btn sm" onClick={() => setTemplate(p)}>Đặt làm mẫu</button>}<button className="btn sm" onClick={() => grant(p.id)}>Người quản lý</button>{!p.is_template && <button className="btn sm" style={{ color: 'var(--late)' }} onClick={() => removeProject(p)}>Xóa</button>}</span></td>
            </tr>))}
        </tbody></table></div>
      </div>

      <div className="grid two" style={{ marginTop: 14 }}>
        <div className="card pad">
          <div className="inline" style={{ justifyContent: 'space-between', marginBottom: 10 }}><h2 style={{ margin: 0 }}>Tài khoản đăng nhập</h2><button className="btn" onClick={newAccount}>＋ Tạo tài khoản</button></div>
          <table><tbody>{o.accounts.map(a => (
            <tr key={a.id} style={{ opacity: a.active ? 1 : 0.5 }}>
              <td><Who id={a.person_id} name={a.name} /></td><td className="sub">{a.username}{a.is_owner ? ' · chủ web' : ''}</td>
              <td><span className="row-actions">
                <button className="btn sm" onClick={async () => { const pw = await ui.ask('Đặt mật khẩu mới', { label: `Cho ${a.username} (tối thiểu 10 ký tự)` }); if (pw) run(() => api('PATCH', `/admin/accounts/${a.id}`, { password: pw }), 'Đã đổi mật khẩu'); }}>Đổi mật khẩu</button>
                {!a.is_owner && <button className="btn sm" onClick={() => run(() => api('PATCH', `/admin/accounts/${a.id}`, { active: !a.active }), a.active ? 'Đã khóa tài khoản' : 'Đã mở lại tài khoản')}>{a.active ? 'Khóa' : 'Mở lại'}</button>}
              </span></td>
            </tr>))}</tbody></table>
        </div>
        <div className="card pad">
          <h2>Dữ liệu</h2>
          <p className="sub">Tải toàn bộ dữ liệu: dự án, quy ước, thành viên, danh mục, công việc, việc con, tiếp nhận, lịch sử và góp ý. File ZIP gồm data.json và một file CSV cho mỗi bảng.</p>
          <a className="btn" href="/api/admin/export">⇩ Xuất toàn bộ dữ liệu</a>
          <h2 style={{ marginTop: 22 }}>Góp ý cho web</h2>
          <button className="btn" onClick={() => go('/gop-y')}>Xem và xử lý góp ý</button>
        </div>
      </div>
    </main>
  );
}

function Form({ title, fields, close, onSave, initial = {}, note }: { title: string; fields: [string, string, string?][]; close: () => void; onSave: (v: Record<string, string>) => void; initial?: Record<string, string>; note?: string }) {
  const [v, setV] = useState<Record<string, string>>(initial);
  return (
    <form onSubmit={e => { e.preventDefault(); onSave(v); }}>
      <div className="mh">{title}</div>
      <div className="mb">{fields.map(([k, l, type], i) => <div key={k}><label className="f">{l}</label><input className="input" type={type ?? 'text'} autoFocus={i === 0} value={v[k] ?? ''} onChange={e => setV({ ...v, [k]: e.target.value })} /></div>)}
        {note && <div className="callout" style={{ marginTop: 12, fontSize: 12.5 }}>{note}</div>}</div>
      <div className="mf"><button type="button" className="btn" onClick={close}>Hủy</button><button className="btn primary" disabled={fields.some(([k]) => !v[k]?.trim())}>Lưu</button></div>
    </form>
  );
}
