// Hình ảnh trong nội dung chữ (Thông tin & Quy ước, Tiếp nhận từ Zalo).
// Mỗi ảnh là một dòng [[img:<id>]] trong nội dung; ảnh lưu ở /api/p/:pid/images/:id.
import { useRef, useState, type ClipboardEvent } from 'react';
import { api } from './api';
import { useUi } from './ui';

const IMG_LINE = /^\s*\[\[img:(\d+)\]\]\s*$/;
export const hasImage = (text: string) => /\[\[img:\d+\]\]/.test(text);
// Nội dung dạng chữ thuần (bỏ dòng ảnh), dùng khi cần tóm tắt.
export const plainText = (text: string) => text.split('\n').filter(l => !IMG_LINE.test(l)).join('\n').trim();

export function RichText({ pid, text, className = '' }: { pid: number; text: string; className?: string }) {
  const parts: ({ t: string } | { img: string })[] = [];
  for (const line of text.split('\n')) {
    const m = line.match(IMG_LINE);
    const last = parts[parts.length - 1];
    if (m) parts.push({ img: m[1] });
    else if (last && 't' in last) last.t += '\n' + line;
    else parts.push({ t: line });
  }
  return (
    <div className={`doc-content ${className}`}>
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

// Gắn chèn ảnh cho một ô textarea: trả về ref, onPaste cho textarea và phần nút + xem trước đặt ngay dưới ô.
export function useImageInsert(pid: number, content: string, setContent: (v: string) => void) {
  const ui = useUi();
  const [busy, setBusy] = useState(false);
  const ref = useRef<HTMLTextAreaElement>(null); const fileIn = useRef<HTMLInputElement>(null);

  const add = async (files: File[]) => {
    files = files.filter(f => f.type.startsWith('image/'));
    if (!files.length) return;
    setBusy(true);
    try {
      const marks: string[] = [];
      for (const f of files) { const r = await api<{ id: number }>('POST', `/p/${pid}/images`, { data: await shrink(f) }); marks.push(`[[img:${r.id}]]`); }
      // Chèn tại vị trí con trỏ, mỗi ảnh một dòng riêng.
      const el = ref.current; const v = el ? el.value : content;
      const a = el?.selectionStart ?? v.length; const b = el?.selectionEnd ?? v.length;
      const before = v.slice(0, a); const after = v.slice(b);
      const ins = (before && !before.endsWith('\n') ? '\n' : '') + marks.join('\n') + (after.startsWith('\n') ? '' : '\n');
      setContent(before + ins + after);
      requestAnimationFrame(() => { if (el) { el.focus(); el.selectionStart = el.selectionEnd = (before + ins).length; } });
    } catch (e) { ui.toast((e as Error).message); }
    setBusy(false);
  };
  const onPaste = (e: ClipboardEvent<HTMLTextAreaElement>) => {
    const fs = [...e.clipboardData.files];
    if (fs.some(f => f.type.startsWith('image/'))) { e.preventDefault(); add(fs); }
  };
  const tools = (
    <>
      <div className="doc-tools">
        <button type="button" className="btn sm" disabled={busy} onClick={() => fileIn.current?.click()}>{busy ? 'Đang tải ảnh…' : '＋ Chèn hình ảnh'}</button>
        <span>Hoặc dán ảnh (Ctrl+V) vào ô nội dung. Mỗi ảnh là một dòng [[img:…]], xóa dòng đó để bỏ ảnh.</span>
        <input ref={fileIn} type="file" accept="image/*" multiple hidden onChange={e => { add([...(e.target.files ?? [])]); e.target.value = ''; }} />
      </div>
      {hasImage(content) && <><label className="f">Xem trước</label><div className="doc-preview"><RichText pid={pid} text={content} /></div></>}
    </>
  );
  return { ref, onPaste, tools, busy };
}
