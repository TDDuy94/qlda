import { useRef, useState } from 'react';
import { api } from '../api';
import { useP } from '../project';
import { LinkOrPath, useUi } from '../ui';
import type { Doc } from '../types';

export function Docs() {
  const P = useP(); const ui = useUi();
  const pid = P.d.project.id;
  const edit = P.isMgr;

  const form = (kind: Doc['kind'], d?: Doc) => ui.modal(close => <DocForm kind={kind} d={d} close={close} onSave={async body => {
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
        <div className="section-title"><span>{title}</span>{edit && <button className="btn sm" onClick={() => form(kind)}>＋ Thêm</button>}</div>
        {arr.map(d => (
          <div key={d.id} className="item" style={{ cursor: 'default' }}>
            <div className="grow"><DocContent pid={pid} text={d.content} />{d.url && <div className="m"><LinkOrPath v={d.url} /></div>}</div>
            {edit && <span className="row-actions"><button className="btn sm" onClick={() => form(kind, d)}>Sửa</button><button className="btn sm" onClick={() => del(d)}>Xóa</button></span>}
          </div>))}
        {!arr.length && <div className="empty">Chưa có nội dung.</div>}
      </div>
    );
  };
  return (
    <>
      <div className="head"><div><h1>Thông tin & Quy ước</h1><div className="sub">{edit ? 'Bạn sửa được vì là người quản lý dự án' : 'Chỉ người quản lý dự án sửa được'}</div></div></div>
      <div className="grid two"><List kind="info" title="Thông tin dự án" /><List kind="convention" title="Quy ước dự án" /></div>
    </>
  );
}

// Nội dung có thể chứa ảnh: mỗi ảnh là một dòng [[img:<id>]].
const IMG_LINE = /^\s*\[\[img:(\d+)\]\]\s*$/;
function DocContent({ pid, text }: { pid: number; text: string }) {
  const parts: ({ t: string } | { img: string })[] = [];
  for (const line of text.split('\n')) {
    const m = line.match(IMG_LINE);
    const last = parts[parts.length - 1];
    if (m) parts.push({ img: m[1] });
    else if (last && 't' in last) last.t += '\n' + line;
    else parts.push({ t: line });
  }
  return (
    <div className="doc-content">
      {parts.map((p, i) => 'img' in p
        ? <a key={i} href={`/api/p/${pid}/images/${p.img}`} target="_blank" rel="noreferrer" title="Mở ảnh cỡ lớn"><img className="doc-img" src={`/api/p/${pid}/images/${p.img}`} alt="" loading="lazy" /></a>
        : p.t.trim() ? <div key={i} style={{ whiteSpace: 'pre-wrap' }}>{p.t.replace(/^\n+|\n+$/g, '')}</div> : null)}
    </div>
  );
}

// Thu nhỏ ảnh ở trình duyệt (cạnh dài tối đa 1600 px) trước khi tải lên. Ảnh nhỏ và GIF giữ nguyên.
async function shrink(file: File): Promise<string> {
  const read = (f: Blob) => new Promise<string>((ok, bad) => { const r = new FileReader(); r.onload = () => ok(r.result as string); r.onerror = bad; r.readAsDataURL(f); });
  if (file.type === 'image/gif' || (file.size < 300_000 && ['image/png', 'image/jpeg', 'image/webp'].includes(file.type))) return read(file);
  const bmp = await createImageBitmap(file);
  const k = Math.min(1, 1600 / Math.max(bmp.width, bmp.height));
  const cv = document.createElement('canvas'); cv.width = Math.round(bmp.width * k); cv.height = Math.round(bmp.height * k);
  const g = cv.getContext('2d')!; g.fillStyle = '#fff'; g.fillRect(0, 0, cv.width, cv.height); g.drawImage(bmp, 0, 0, cv.width, cv.height);
  return cv.toDataURL('image/jpeg', 0.85);
}

function DocForm({ kind, d, close, onSave }: { kind: Doc['kind']; d?: Doc; close: () => void; onSave: (b: { content: string; url: string }) => void }) {
  const P = useP(); const ui = useUi();
  const pid = P.d.project.id;
  const [content, setContent] = useState(d?.content ?? ''); const [url, setUrl] = useState(d?.url ?? '');
  const [busy, setBusy] = useState(false);
  const ta = useRef<HTMLTextAreaElement>(null); const fileIn = useRef<HTMLInputElement>(null);

  const addImages = async (files: File[]) => {
    files = files.filter(f => f.type.startsWith('image/'));
    if (!files.length) return;
    setBusy(true);
    try {
      const marks: string[] = [];
      for (const f of files) { const r = await api<{ id: number }>('POST', `/p/${pid}/images`, { data: await shrink(f) }); marks.push(`[[img:${r.id}]]`); }
      // Chèn tại vị trí con trỏ, mỗi ảnh một dòng riêng.
      const el = ta.current; const v = el ? el.value : content;
      const a = el?.selectionStart ?? v.length; const b = el?.selectionEnd ?? v.length;
      const before = v.slice(0, a); const after = v.slice(b);
      const ins = (before && !before.endsWith('\n') ? '\n' : '') + marks.join('\n') + (after.startsWith('\n') ? '' : '\n');
      setContent(before + ins + after);
      requestAnimationFrame(() => { if (el) { el.focus(); el.selectionStart = el.selectionEnd = (before + ins).length; } });
    } catch (e) { ui.toast((e as Error).message); }
    setBusy(false);
  };
  const hasImg = /\[\[img:\d+\]\]/.test(content);

  return (
    <form onSubmit={e => { e.preventDefault(); onSave({ content, url }); }}>
      <div className="mh">{d ? 'Sửa' : 'Thêm'} {kind === 'info' ? 'thông tin dự án' : 'quy ước'}</div>
      <div className="mb">
        <label className="f">Nội dung</label>
        <textarea ref={ta} className="input" autoFocus value={content} onChange={e => setContent(e.target.value)} rows={6}
          onPaste={e => { const fs = [...e.clipboardData.files]; if (fs.some(f => f.type.startsWith('image/'))) { e.preventDefault(); addImages(fs); } }} />
        <div className="doc-tools">
          <button type="button" className="btn sm" disabled={busy} onClick={() => fileIn.current?.click()}>{busy ? 'Đang tải ảnh…' : '＋ Chèn hình ảnh'}</button>
          <span>Hoặc dán ảnh (Ctrl+V) vào ô nội dung. Mỗi ảnh là một dòng [[img:…]], xóa dòng đó để bỏ ảnh.</span>
          <input ref={fileIn} type="file" accept="image/*" multiple hidden onChange={e => { addImages([...(e.target.files ?? [])]); e.target.value = ''; }} />
        </div>
        {hasImg && <><label className="f">Xem trước</label><div className="doc-preview"><DocContent pid={pid} text={content} /></div></>}
        <label className="f">Đường dẫn thư mục trên server công ty</label><input className="input" value={url} onChange={e => setUrl(e.target.value)} placeholder="VD: \\server\DuAn\TD01\03_Ho so thiet ke" />
      </div>
      <div className="mf"><button type="button" className="btn" onClick={close}>Hủy</button><button className="btn primary" disabled={!content.trim() || busy}>Lưu</button></div>
    </form>
  );
}
