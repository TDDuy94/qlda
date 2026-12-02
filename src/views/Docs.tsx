import { useState } from 'react';
import { api } from '../api';
import { useP } from '../project';
import { LinkOrPath, useUi } from '../ui';
import type { Doc } from '../types';
import { RichText, useImageInsert } from '../images';

export function Docs() {
  const P = useP(); const ui = useUi();
  const pid = P.d.project.id;
  // Mọi thành viên thêm được; chỉ chủ web sửa và xóa (máy chủ kiểm tra lại).
  const edit = P.d.level === 'owner';

  const form = (kind: Doc['kind'], d?: Doc) => !P.myId ? ui.toast('Hãy chọn tên của bạn trước khi thêm') : ui.modal(close => <DocForm kind={kind} d={d} close={close} onSave={async body => {
    try {
      if (d) await api('PATCH', `/p/${pid}/docs/${d.id}`, body); else await api('POST', `/p/${pid}/docs`, { ...body, kind });
      await P.reload(); close(); ui.toast('Đã lưu');
    } catch (e) { ui.toast((e as Error).message); }
  }} />);
  const del = async (d: Doc) => {
    if (!confirm('Xóa mục này?')) return;
    await api('DELETE', `/p/${pid}/docs/${d.id}`, {}).catch(e => ui.toast(e.message));
    await P.reload();
  };
  const List = ({ kind, title }: { kind: Doc['kind']; title: string }) => {
    const arr = P.d.docs.filter(d => d.kind === kind);
    return (
      <div className="card">
        <div className="section-title"><span>{title}</span><button className="btn sm" onClick={() => form(kind)}>＋ Thêm</button></div>
        {arr.map(d => (
          <div key={d.id} className="item" style={{ cursor: 'default' }}>
            <div className="grow"><RichText pid={pid} text={d.content} />{d.url && <div className="m"><LinkOrPath v={d.url} /></div>}{d.created_by && <div className="m">Thêm bởi {d.created_by}</div>}</div>
            {edit && <span className="row-actions"><button className="btn sm" onClick={() => form(kind, d)}>Sửa</button><button className="btn sm" onClick={() => del(d)}>Xóa</button></span>}
          </div>))}
        {!arr.length && <div className="empty">Chưa có nội dung.</div>}
      </div>
    );
  };
  return (
    <>
      <div className="head"><div><h1>Thông tin & Quy ước</h1><div className="sub">{edit ? 'Thành viên thêm được; bạn là chủ web nên sửa và xóa được' : 'Bạn thêm được nội dung mới; chỉ chủ web sửa và xóa'}</div></div></div>
      <div className="grid two"><List kind="info" title="Thông tin dự án" /><List kind="convention" title="Quy ước dự án" /></div>
    </>
  );
}

function DocForm({ kind, d, close, onSave }: { kind: Doc['kind']; d?: Doc; close: () => void; onSave: (b: { content: string; url: string }) => void }) {
  const P = useP();
  const [content, setContent] = useState(d?.content ?? ''); const [url, setUrl] = useState(d?.url ?? '');
  const img = useImageInsert(P.d.project.id, content, setContent);
  return (
    <form onSubmit={e => { e.preventDefault(); onSave({ content, url }); }}>
      <div className="mh">{d ? 'Sửa' : 'Thêm'} {kind === 'info' ? 'thông tin dự án' : 'quy ước'}</div>
      <div className="mb">
        <label className="f">Nội dung</label>
        <textarea ref={img.ref} className="input" autoFocus value={content} onChange={e => setContent(e.target.value)} rows={6} onPaste={img.onPaste} />
        {img.tools}
        <label className="f">Đường dẫn thư mục trên server công ty</label><input className="input" value={url} onChange={e => setUrl(e.target.value)} placeholder="VD: \server\DuAn\TD01\03_Ho so thiet ke" />
      </div>
      <div className="mf"><button type="button" className="btn" onClick={close}>Hủy</button><button className="btn primary" disabled={!content.trim() || img.busy}>Lưu</button></div>
    </form>
  );
}
