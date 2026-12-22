import { Fragment, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { useP } from '../project';
import { useUi, Warn, tone, memberCellStyle, SecTag } from '../ui';
import type { Logic } from '../logic';
import type { Cat, Task } from '../types';
import { TaskForm } from './TaskForm';

const FILTERS: [string, string, (t: Task, L: Logic) => boolean][] = [
  ['all', 'Tất cả', () => true],
  ['unassigned', 'Chưa nhận', t => !t.assignee_id],
  ['late', 'Quá hạn', (t, L) => L.isLate(t)],
  ['soon', 'Sắp đến hạn', (t, L) => L.isSoon(t)],
  ['doing', 'Đang làm', (t, L) => ['doing', 'rework'].includes(L.state(t))],
  ['review', 'Chờ duyệt', (t, L) => L.state(t) === 'review'],
  ['paused', 'Tạm dừng', (t, L) => L.state(t) === 'paused'],
  ['done', 'Hoàn thành', (t, L) => L.state(t) === 'done'],
  ['unknown', 'Chưa xác định', (t, L) => L.state(t) === 'unknown'],
];

// Nút "Nhận việc" dùng ở nhiều nơi.
export function ClaimButton({ t }: { t: Task }) {
  const P = useP();
  return <button className="btn sm accent" onClick={e => {
    e.stopPropagation();
    if (!P.myId) return;
    const doing = P.L.catOf('status', 'doing');
    // Việc tự nhận không tính là "mới được giao".
    P.saveTask(t, { assignee_id: P.myId, ...(t.status_id ? {} : { status_id: doing?.id ?? null }) }, 'Bạn đã nhận việc: ' + t.title)
      .then(r => r && P.markSeen(r));
  }}>Nhận việc</button>;
}

// Một dòng của bảng, cột giống Google Sheet. Các ô chọn sửa ngay tại chỗ; bấm tên việc để mở chi tiết.
// Ai kiểm thì tự chọn tên mình ở cột Người kiểm; trạng thái người kiểm thì ai trong dự án cũng đổi được.
const stop = (e: { stopPropagation: () => void }) => e.stopPropagation();
const num = (v: string) => (v ? Number(v) : null);

// Việc chính có việc con: mũi tên trước tên để thu gọn/mở việc con (kc: đang thu gọn).
// hot: mã việc đang được tô sáng (nhảy tới từ Việc của tôi).
function Row({ t, sub, nested, kc, tg, hot }: { t: Task; sub?: boolean; nested: boolean; kc?: boolean; tg?: () => void; hot: number | null }) {
  const P = useP(); const ui = useUi(); const { L } = P;
  const cats = P.d.categories;
  const of = (k: Cat['kind']) => cats.filter(c => c.kind === k);
  const byId = (id: number | null) => cats.find(c => c.id === id);
  const save = (c: Partial<Task>) => P.saveTask(t, c, 'Đã lưu');
  const K = nested && !sub ? P.kids(t) : [];
  const dn = K.filter(x => L.state(x) === 'done').length;
  const sel = (id: number | null) => `cell s-${id ? tone(byId(id), cats) : 'none'}`;
  // Tô màu dòng theo cảnh báo hạn; việc cha báo thêm số việc con quá hạn / sắp đến hạn.
  const w = L.warn(t).c;
  const allKids = t.parent_id ? [] : P.kids(t);
  const kLate = allKids.filter(L.isLate).length, kSoon = allKids.filter(L.isSoon).length;
  const rowTone = w !== 'ok' ? w : kLate ? 'kid-late' : kSoon ? 'kid-soon' : '';
  const setReview = async (v: string) => {
    const c = byId(num(v));
    if (c?.meaning === 'rework') {
      const r = await ui.ask('Cần cập nhật tiếp', { label: 'Lý do (người phụ trách sẽ thấy)', multiline: true });
      if (r) save({ review_id: c.id, review_note: r });
    } else save({ review_id: c?.id ?? null });
  };
  return (
    <>
      <tr data-task={t.id} className={`row ${sub ? 'sub-row' : ''} ${rowTone ? 'w-' + rowTone : ''} ${hot === t.id ? 'jump' : ''}`} onClick={() => P.openTask(t.id)}>
        <td className="title-cell">{K.length > 0 && tg && <button className="kchev" title={kc ? 'Mở việc con' : 'Thu gọn việc con'}
          onClick={e => { e.stopPropagation(); tg(); }}>{kc ? '▸' : '▾'}</button>}{t.title}{t.parent_id && !sub ? <small>việc con của: {P.tasks.find(x => x.id === t.parent_id)?.title}</small> : null}
          {K.length > 0 && <small>{dn}/{K.length} việc con xong</small>}
          {t.blocker && <small style={{ color: 'var(--rework)' }}>⚑ {t.blocker}</small>}</td>
        <td onClick={stop}>
          <select className={`cell ${t.assignee_id ? 'who-cell' : 's-none'}`} style={memberCellStyle(t.assignee_id)} value={t.assignee_id ?? ''} onChange={e => save({ assignee_id: num(e.target.value) })}>
            <option value="">Chưa có người nhận</option>
            {P.d.members.filter(m => m.active || m.id === t.assignee_id).map(m => <option key={m.id} value={m.id}>{m.name}</option>)}
          </select>
          {!t.assignee_id && <ClaimButton t={t} />}
        </td>
        <td onClick={stop}><select className={sel(t.priority_id)} value={t.priority_id ?? ''} onChange={e => save({ priority_id: num(e.target.value) })}>
          <option value="">Chưa có</option>{of('priority').map(c => <option key={c.id} value={c.id}>{c.value}</option>)}</select></td>
        <td onClick={stop}><select className={sel(t.status_id)} value={t.status_id ?? ''} onChange={e => save({ status_id: num(e.target.value) })}>
          <option value="">Chưa xác định</option>{of('status').map(c => <option key={c.id} value={c.id}>{c.value}</option>)}</select></td>
        <td onClick={stop}><ReviewerCell t={t} /></td>
        <td onClick={stop}><select className={sel(t.review_id)} value={t.review_id ?? ''} onChange={e => setReview(e.target.value)}>
          <option value="">Chưa kiểm</option>{of('review').map(c => <option key={c.id} value={c.id}>{c.value}</option>)}</select></td>
        <td onClick={stop}><span className="drange">
          <input className="cell" type="date" title="Ngày bắt đầu" value={t.start_date ?? ''} onChange={e => save({ start_date: e.target.value || null })} />
          <input className="cell" type="date" title="Hạn hoàn thành" value={t.due_date ?? ''} onChange={e => save({ due_date: e.target.value || null })} />
        </span></td>
        <td><Warn t={t} L={L} />
          {kLate > 0 && <span className="warn late kid">{kLate} việc con quá hạn</span>}
          {kSoon > 0 && <span className="warn soon kid">{kSoon} việc con sắp đến hạn</span>}</td>
        <td onClick={stop}><input className="cell" type="date" title="Ngày nộp hồ sơ" value={t.submit_date ?? ''} onChange={e => save({ submit_date: e.target.value || null })} /></td>
        <td onClick={stop}><NoteCell t={t} /></td>
        {/* Lưu trữ: ai cũng làm được, việc con đi cùng. Xóa: chỉ người quản lý, chỉ ở việc đã hoàn thành. */}
        <td onClick={stop}><button className="btn sm" title="Chuyển vào tab Lưu trữ, khôi phục lại được" onClick={() => P.archiveTask(t)}>Lưu trữ</button>
          {P.isMgr && L.state(t) === 'done' && <button className="btn sm" style={{ color: 'var(--late)', marginTop: 3 }} title="Xóa việc đã hoàn thành (chỉ người quản lý)" onClick={() => P.deleteTask(t)}>Xóa</button>}</td>
      </tr>
      {!kc && K.map(k => <Row key={k.id} t={k} sub nested={nested} hot={hot} />)}
    </>
  );
}

// Người kiểm tự chọn tên mình; người quản lý chọn được bất kỳ ai. Ô của người khác đã nhận kiểm thì chỉ xem.
export function ReviewerCell({ t, className = 'cell' }: { t: Task; className?: string }) {
  const P = useP();
  const mine = t.reviewer_id === P.myId;
  const canPick = P.isMgr || !t.reviewer_id || mine;
  const opts = P.d.members.filter(m => P.isMgr ? m.active || m.id === t.reviewer_id : m.id === P.myId || m.id === t.reviewer_id);
  return (
    <select className={`${className} ${t.reviewer_id ? 'who-cell' : 's-none'}`} style={memberCellStyle(t.reviewer_id)} value={t.reviewer_id ?? ''}
      disabled={!canPick || !P.myId} title={canPick ? 'Ai kiểm việc này thì chọn tên mình' : 'Chỉ người kiểm hoặc người quản lý đổi được'}
      onChange={e => P.saveTask(t, { reviewer_id: e.target.value ? Number(e.target.value) : null }, 'Đã lưu')}>
      <option value="">Chưa có người kiểm</option>
      {opts.map(m => <option key={m.id} value={m.id}>{m.name}</option>)}
    </select>);
}

function NoteCell({ t }: { t: Task }) {
  const P = useP();
  const [v, setV] = useState(t.note);
  useEffect(() => setV(t.note), [t.note]);
  const ref = useRef<HTMLTextAreaElement>(null);
  // Ô tự cao theo nội dung để thấy hết các dòng.
  const fit = () => { const el = ref.current; if (el) { el.style.height = 'auto'; el.style.height = el.scrollHeight + 'px'; } };
  useLayoutEffect(fit, [v]);
  // Cột rộng theo màn hình: đổi độ rộng thì tính lại chiều cao.
  useEffect(() => {
    let w = 0;
    const ob = new ResizeObserver(([e]) => { if (e.contentRect.width !== w) { w = e.contentRect.width; fit(); } });
    ob.observe(ref.current!); return () => ob.disconnect();
  }, []);
  const commit = () => { if (v !== t.note) P.saveTask(t, { note: v }, 'Đã lưu'); };
  // Enter xuống dòng; Ctrl+Enter hoặc bấm ra ngoài để lưu; Esc bỏ thay đổi.
  return <textarea ref={ref} className="cell note-cell" rows={1} value={v} placeholder="—" title="Enter để xuống dòng, Ctrl+Enter để lưu"
    onChange={e => setV(e.target.value)} onBlur={commit}
    onKeyDown={e => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) e.currentTarget.blur(); if (e.key === 'Escape') setV(t.note); }} />;
}

// Khối việc của một hạng mục trong bảng (tab "Tất cả"): dòng tiêu đề kèm số liệu và nút thêm việc vào hạng mục.
// Bấm dòng tiêu đề để thu gọn hoặc mở khối.
function SecHead({ sid, cols, closed, toggle }: { sid: number | null; cols: number; closed: boolean; toggle: () => void }) {
  const P = useP(); const ui = useUi(); const { L } = P;
  const s = P.sections.find(x => x.id === sid);
  const R = P.roots.filter(t => P.secOf(t) === sid), T = P.tasks.filter(t => P.secOf(t) === sid);
  const lt = T.filter(L.isLate).length;
  return (
    <tr className={`sec-head ${closed ? 'closed' : ''}`} onClick={toggle} title={closed ? 'Bấm để mở khối' : 'Bấm để thu gọn khối'}><td colSpan={cols}><div className="sh">
      <span className="chev">{closed ? '▸' : '▾'}</span>
      {s ? <SecTag id={sid} sections={P.sections} className="sec-tag lg" /> : <b>Chưa có hạng mục</b>}
      <span className="st"><span>{R.length} việc</span>{lt > 0 && <span className="late">{lt} quá hạn</span>}</span>
      <span className="spacer" />
      {s && <button className="btn sm" onClick={e => { e.stopPropagation(); ui.modal(c => <TaskForm close={c} sectionId={s.id} />); }}>＋ Thêm việc vào {s.value}</button>}
    </div></td></tr>);
}

export function Tasks() {
  const P = useP(); const ui = useUi(); const { L } = P;
  const params = new URLSearchParams(location.hash.split('?')[1] || '');
  const initial = params.get('loc') || 'all';
  const initialSec = params.get('hm') || 'all';
  // Việc cần nhảy tới (?viec=mã). Chỉ đọc lúc mở trang.
  const [jump] = useState(() => P.tasks.find(t => t.id === Number(params.get('viec'))) ?? null);
  const [hot, setHot] = useState<number | null>(jump?.id ?? null);
  const [filter, setFilter] = useState(initial);
  const [sec, setSec] = useState(initialSec);
  const [who, setWho] = useState('all');
  const [q, setQ] = useState('');
  useEffect(() => setFilter(initial), [initial]);
  useEffect(() => setSec(initialSec), [initialSec]);

  // Hạng mục: 'all', mã hạng mục, hoặc 'none' (việc chưa có hạng mục). Dự án chưa đặt hạng mục thì không có tab.
  const hasSec = P.sections.length > 0;
  const noneCount = hasSec ? P.roots.filter(t => !P.secOf(t)).length : 0;
  const curSec = !hasSec || sec === 'all' ? null : sec === 'none' ? 'none' : P.sections.find(s => String(s.id) === sec) ? Number(sec) : null;
  const inSec = (t: Task) => curSec === null || (curSec === 'none' ? !P.secOf(t) : P.secOf(t) === curSec);

  const fn = (FILTERS.find(x => x[0] === filter) ?? FILTERS[0])[2];
  // Tất cả và Chưa nhận: việc gốc, việc con xếp dưới việc cha. Các bộ lọc khác xét cả việc con (hiện riêng từng dòng).
  const flat = (k: string) => k !== 'all' && k !== 'unassigned';
  const base = (flat(filter) ? P.tasks : P.roots).filter(inSec);
  const sortKey = (t: Task) => (L.state(t) === 'done' ? '2' : '1') + (t.due_date ?? '9999');
  const list = base.filter(t => fn(t, L) && (who === 'all' || t.assignee_id === Number(who)) && (!q || t.title.toLowerCase().includes(q.toLowerCase())))
    .sort((a, b) => sortKey(a).localeCompare(sortKey(b)));
  const nested = !flat(filter);
  const cols = 11;
  // Khối hạng mục đang thu gọn, nhớ theo dự án trên thiết bị này. Khóa: mã hạng mục, 'none' cho việc chưa có hạng mục.
  const gk = (g: number | null) => (g === null ? 'none' : String(g));
  const ckey = `qlda_sec_closed_${P.d.project.id}`;
  const [closed, setClosed] = useState<string[]>(() => {
    const v: string[] = JSON.parse(localStorage.getItem(ckey) || '[]');
    return jump ? v.filter(x => x !== gk(P.secOf(jump))) : v;
  });
  const saveClosed = (v: string[]) => { setClosed(v); localStorage.setItem(ckey, JSON.stringify(v)); };
  const toggle = (g: number | null) => saveClosed(closed.includes(gk(g)) ? closed.filter(x => x !== gk(g)) : [...closed, gk(g)]);
  // Việc chính đang thu gọn việc con, nhớ theo dự án trên thiết bị này (mã việc).
  const tkey = `qlda_task_closed_${P.d.project.id}`;
  const [tClosed, setTClosed] = useState<number[]>(() => {
    const v: number[] = JSON.parse(localStorage.getItem(tkey) || '[]');
    return jump ? v.filter(x => x !== jump.parent_id) : v;
  });
  const saveT = (v: number[]) => { setTClosed(v); localStorage.setItem(tkey, JSON.stringify(v)); };
  const toggleT = (id: number) => saveT(tClosed.includes(id) ? tClosed.filter(x => x !== id) : [...tClosed, id]);
  // Nhảy tới việc: khối và việc cha đã được mở ở trên, nhớ lại trạng thái đó, cuộn tới dòng và tô sáng vài giây.
  // Bỏ ?viec khỏi địa chỉ để tải lại trang không nhảy lần nữa. Dòng không có trong bảng thì mở chi tiết.
  useEffect(() => {
    if (!jump) return;
    saveClosed(closed); saveT(tClosed);
    history.replaceState(null, '', location.hash.split('?')[0]);
    const el = document.querySelector(`tr[data-task="${jump.id}"]`);
    if (el) el.scrollIntoView({ block: 'center', inline: 'nearest' }); else P.openTask(jump.id);
    const timer = window.setTimeout(() => setHot(null), 4000);
    return () => clearTimeout(timer);
  }, []); // eslint-disable-line
  const parents = nested ? list.filter(t => P.kids(t).length > 0).map(t => t.id) : [];
  const row = (t: Task) => <Row key={t.id} t={t} nested={nested} kc={tClosed.includes(t.id)} tg={() => toggleT(t.id)} hot={hot} />;
  // Tab "Tất cả" của dự án có hạng mục: chia bảng thành khối theo hạng mục.
  const groups: (number | null)[] = hasSec && curSec === null ? [...P.sections.map(s => s.id), ...(noneCount ? [null] : [])] : [];
  const curName = curSec === 'none' ? 'Chưa có hạng mục' : curSec ? L.value(curSec) : '';

  const tab = (key: string, label: React.ReactNode, R: Task[], T: Task[]) => {
    const dn = R.filter(t => L.state(t) === 'done').length, lt = T.filter(L.isLate).length;
    return (
      <button key={key} className={`sec-tab ${(curSec === null ? 'all' : String(curSec)) === key ? 'on' : ''}`} onClick={() => setSec(key)}>
        <span className="t">{label}</span>
        <span className="m"><span>{R.length} việc</span><span>{dn} xong</span>{lt > 0 && <span className="late">{lt} quá hạn</span>}</span>
        <span className="mini"><i style={{ width: R.length ? `${(dn / R.length) * 100}%` : 0 }} /></span>
      </button>);
  };

  return (
    <>
      <div className="head">
        <div><h1>Công việc</h1><div className="sub">{curSec !== null ? `${curName} · ${P.roots.filter(inSec).length} việc` : `${P.roots.length} việc${hasSec ? ` · ${P.sections.length} hạng mục` : ''}`} · {P.d.project.name}</div></div>
        <span className="spacer" />
        <button className="btn primary" onClick={() => ui.modal(close => <TaskForm close={close} sectionId={typeof curSec === 'number' ? curSec : null} />)}>＋ Thêm việc{typeof curSec === 'number' ? ` vào ${curName}` : ''}</button>
      </div>
      {hasSec && <div className="sec-tabs">
        {tab('all', 'Tất cả hạng mục', P.roots, P.tasks)}
        {P.sections.map(s => tab(String(s.id), <SecTag id={s.id} sections={P.sections} className="sec-tag lg" />, P.roots.filter(t => P.secOf(t) === s.id), P.tasks.filter(t => P.secOf(t) === s.id)))}
        {noneCount > 0 && tab('none', <span className="none">Chưa có hạng mục</span>, P.roots.filter(t => !P.secOf(t)), P.tasks.filter(t => !P.secOf(t)))}
      </div>}
      <div className="toolbar">
        {groups.length > 1 && (groups.every(g => closed.includes(gk(g)))
          ? <button className="btn" onClick={() => saveClosed([])}>▾ Mở tất cả khối</button>
          : <button className="btn" onClick={() => saveClosed(groups.map(gk))}>▸ Thu gọn tất cả khối</button>)}
        {parents.length > 0 && (parents.every(id => tClosed.includes(id))
          ? <button className="btn" onClick={() => saveT(tClosed.filter(id => !parents.includes(id)))}>▾ Mở tất cả việc con</button>
          : <button className="btn" onClick={() => saveT([...new Set([...tClosed, ...parents])])}>▸ Thu gọn tất cả việc con</button>)}
        <input className="search" placeholder="Tìm công việc…" value={q} onChange={e => setQ(e.target.value)} />
        <select className="input" style={{ width: 'auto' }} value={who} onChange={e => setWho(e.target.value)}>
          <option value="all">Mọi người phụ trách</option>
          {P.d.members.map(m => <option key={m.id} value={m.id}>{m.name}</option>)}
        </select>
      </div>
      <div className="chips" style={{ marginBottom: 12 }}>
        {FILTERS.map(([k, l, f]) => (
          <button key={k} className={`chip ${filter === k ? 'on' : ''}`} onClick={() => setFilter(k)}>
            {l}<span className="count">{(flat(k) ? P.tasks : P.roots).filter(t => inSec(t) && f(t, L)).length}</span>
          </button>))}
      </div>
      <div className="card" style={{ overflow: 'auto' }}>
        <table className="ttable"><tbody>
          <tr><th>Tên công việc</th><th>Người phụ trách</th><th>Mức ưu tiên</th><th>Trạng thái</th><th>Người kiểm</th><th>Trạng thái người kiểm</th><th>Bắt đầu<br />Hạn hoàn thành</th><th>Cảnh báo</th><th>Nộp hồ sơ</th><th>Lưu ý</th><th>Thao tác</th></tr>
          {groups.length ? groups.map(g => {
            const G = list.filter(t => P.secOf(t) === g);
            // Bộ lọc khác "Tất cả" thì ẩn khối không có việc khớp.
            if (!G.length && filter !== 'all') return null;
            return <Fragment key={g ?? 0}><SecHead sid={g} cols={cols} closed={closed.includes(gk(g))} toggle={() => toggle(g)} />{!closed.includes(gk(g)) && G.map(row)}</Fragment>;
          }) : list.map(row)}
          {!list.length && <tr><td colSpan={cols} className="empty">Không có việc nào khớp bộ lọc.</td></tr>}
        </tbody></table>
      </div>
    </>
  );
}
