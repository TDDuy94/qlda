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
  type ImportReport = { read: number; created: number; updated: number; skipped: number; newMembers: string[]; warnings: string[] };
  const importSheet = async (pid: number) => {
    const key = `qlda_sheet_${pid}`;
    const url = await ui.ask('Nhập từ Google Sheet', {
      label: 'Mở tab "Danh sách công việc" trong Google Sheets, sao chép link trên thanh địa chỉ rồi dán vào đây. Sheet cần bật chia sẻ "Bất kỳ ai có đường liên kết" ở quyền Người xem.',
      initial: localStorage.getItem(key) ?? '',
    });
    if (!url?.trim()) return;
    try {
      const r = await api<ImportReport>('POST', `/admin/projects/${pid}/import-sheet`, { url: url.trim() });
      localStorage.setItem(key, url.trim());
      await load(); showReport(r);
    } catch (e) { ui.toast((e as Error).message); }
  };
  const importCsv = (pid: number) => {
    const input = document.createElement('input');
    input.type = 'file'; input.accept = '.csv,text/csv';
    input.onchange = async () => {
      const file = input.files?.[0]; if (!file) return;
      try {
        const r = await api<ImportReport>('POST', `/admin/projects/${pid}/import`, { csv: await file.text(), source: file.name.replace(/\.csv$/i, '') });
        await load(); showReport(r);
      } catch (e) { ui.toast((e as Error).message); }
    };
    input.click();
  };
  const showReport = (r: ImportReport) => {
        ui.modal(close => (
          <>
            <div className="mh">Kết quả nhập từ Google Sheets</div>
            <div className="mb">
              <p>Đọc {r.read} dòng: tạo mới {r.created}, cập nhật {r.updated}{r.skipped ? `, bỏ qua ${r.skipped} dòng không có tên việc` : ''}.</p>
              {r.newMembers.length > 0 && <p>Thêm thành viên: {r.newMembers.join(', ')}.</p>}
              {r.warnings.length > 0 && <><b>Cần kiểm tra ({r.warnings.length}):</b><ul style={{ maxHeight: 240, overflow: 'auto', paddingLeft: 18 }}>{r.warnings.map((w, i) => <li key={i} style={{ fontSize: 13 }}>{w}</li>)}</ul></>}
              <p className="sub">Nhập lại cùng Sheet (hoặc cùng file) sẽ cập nhật các dòng cũ, không tạo bản ghi trùng.</p>
            </div>
            <div className="mf"><button className="btn primary" onClick={close}>Đóng</button></div>
          </>
        ));
  };

  return (
    <main>
      <div className="head"><div><h1>Quản trị web</h1><div className="sub">Chủ web: {me.account.name}</div></div></div>
      <div className="card pad">
        <div className="inline" style={{ justifyContent: 'space-between', marginBottom: 10 }}><h2 style={{ margin: 0 }}>Dự án</h2><button className="btn primary" onClick={newProject}>＋ Tạo dự án</button></div>
        <div style={{ overflow: 'auto' }}><table><tbody>
          <tr><th>Dự án</th><th>Người quản lý</th><th className="num">Thành viên</th><th className="num">Việc</th><th /></tr>
          {o.projects.map(p => (
            <tr key={p.id}>
              <td><button className="linkbtn" style={{ fontWeight: 600 }} onClick={() => go(`/p/${p.id}/tong-quan`)}>{p.name}</button> <span className="sub">{p.code}</span>
                {p.is_template ? <span className="tag kh" style={{ marginLeft: 6 }} title="Dự án mới sao chép cấu trúc của dự án này">Dự án mẫu</span> : null}</td>
              <td><span className="inline">{o.managers.filter(m => m.project_id === p.id).map(m => <Who key={m.person_id} id={m.person_id} name={m.name} />)}</span></td>
              <td className="num">{p.members}</td><td className="num">{p.tasks}</td>
              <td><span className="row-actions"><button className="btn sm" onClick={() => rename(p)}>Đổi tên</button>{!p.is_template && <button className="btn sm" onClick={() => setTemplate(p)}>Đặt làm mẫu</button>}<button className="btn sm" onClick={() => grant(p.id)}>Người quản lý</button><button className="btn sm" onClick={() => importSheet(p.id)}>Nhập từ Google Sheet</button><button className="btn sm" onClick={() => importCsv(p.id)}>Nhập CSV</button></span></td>
            </tr>))}
        </tbody></table></div>
        <div className="sub" style={{ marginTop: 8, fontSize: 12 }}>Nhập từ Google Sheet: dán link tab Danh sách công việc (Sheet bật chia sẻ "Bất kỳ ai có đường liên kết"). Nếu không muốn mở chia sẻ: Tệp → Tải xuống → CSV rồi bấm Nhập CSV.</div>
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
