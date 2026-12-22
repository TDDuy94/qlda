// Trang Tổng quan: bố cục dashboard (hàng KPI → lịch đến hạn + tiến độ → ưu tiên + việc gấp → nhân sự).
// Biểu đồ vẽ bằng SVG thuần, không thêm thư viện. Bấm KPI hoặc dòng nhân sự để mở bảng Công việc đã lọc.
import { useEffect, useRef, useState } from 'react';
import { useP } from '../project';
import { go } from '../App';
import { Avatar, Prio, SecTag, secColor } from '../ui';
import { fmtDate, type StateKey } from '../logic';
import type { Task } from '../types';

const ORDER: [StateKey, string][] = [
  ['done', 'Hoàn thành'], ['doing', 'Đang thực hiện'], ['rework', 'Cần cập nhật'],
  ['review', 'Chờ duyệt'], ['paused', 'Tạm dừng'], ['unknown', 'Chưa xác định'],
];
const OPEN: StateKey[] = ['doing', 'rework', 'review', 'paused', 'unknown'];
const v = (k: string) => `var(--${k})`;

// Ngày dạng 'YYYY-MM-DD' ↔ số ngày, để chia tuần (thứ Hai là đầu tuần).
const DAY = 864e5;
const num = (s: string) => Math.floor(Date.parse(s.slice(0, 10)) / DAY);
const str = (n: number) => new Date(n * DAY).toISOString().slice(0, 10);
const dm = (n: number) => { const [, m, d] = str(n).split('-'); return `${d}/${m}`; };
const vnDate = (iso: string) => new Date(iso).toLocaleDateString('en-CA', { timeZone: 'Asia/Ho_Chi_Minh' });

const Icon = ({ d }: { d: string }) => (
  <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d={d} /></svg>
);
const IC = {
  all: 'M9 6h11M9 12h11M9 18h11M4 6h.01M4 12h.01M4 18h.01',
  done: 'M20 6 9 17l-5-5',
  doing: 'M12 2v4M12 18v4M4.9 4.9l2.8 2.8M16.3 16.3l2.8 2.8M2 12h4M18 12h4M4.9 19.1l2.8-2.8M16.3 7.7l2.8-2.8',
  review: 'M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12zM12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6z',
  none: 'M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM19 8v6M22 11h-6',
  late: 'M12 8v4l2.5 2.5M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20z',
};

export function Dashboard() {
  const P = useP(); const { L } = P;
  const [who, setWho] = useState('all');
  // Hạng mục đang xem: 'all', mã hạng mục, hoặc 'none' (việc chưa có hạng mục). Mọi số liệu bên dưới chỉ tính hạng mục này.
  const [sec, setSec] = useState('all');
  const hasSec = P.sections.length > 0;
  const curSec = !hasSec || sec === 'all' ? null : sec === 'none' ? 'none' : P.sections.some(s => String(s.id) === sec) ? Number(sec) : null;
  const inSec = (t: Task) => curSec === null || (curSec === 'none' ? !P.secOf(t) : P.secOf(t) === curSec);
  const tasks = P.tasks.filter(inSec), roots = P.roots.filter(inSec);
  const noneTasks = hasSec ? P.tasks.filter(t => !P.secOf(t)) : [];
  const secName = curSec === 'none' ? 'Chưa có hạng mục' : curSec ? L.value(curSec) : '';
  const members = P.d.members.filter(m => m.active || P.tasks.some(t => t.assignee_id === m.id));
  // Việc của một người = việc gốc và việc con giao cho người đó. "Chưa phân công" chỉ xét việc gốc,
  // vì việc con để trống người nhận thì thuộc người phụ trách việc cha.
  const mine = (id: number | null) => (id ? tasks.filter(t => t.assignee_id === id) : roots.filter(t => !t.assignee_id));
  // Tất cả: gồm cả việc con, để việc con quá hạn hay chờ duyệt cũng hiện trên Tổng quan.
  const R = who === 'all' ? tasks : mine(who === 'none' ? null : Number(who));
  const subs = R.filter(t => t.parent_id).length;

  const st = new Map(R.map(t => [t.id, L.state(t)]));
  const by = (k: StateKey) => R.filter(t => st.get(t.id) === k).length;
  const total = R.length, done = by('done'), late = R.filter(L.isLate).length, soon = R.filter(L.isSoon).length;
  const unassigned = R.filter(t => !t.assignee_id && !t.parent_id).length;
  const noReviewer = R.filter(t => st.get(t.id) === 'review' && !t.reviewer_id).length;
  // Việc (gốc và con) đang chờ kiểm mà người này đã nhận kiểm.
  const toCheck = (id: number | null) => (id ? tasks.filter(t => t.reviewer_id === id && L.state(t) === 'review').length : 0);
  const pct = total ? Math.round((done / total) * 1000) / 10 : 0;
  const goto = (f: string) => go(`/p/${P.d.project.id}/cong-viec?loc=${f}${curSec === null ? '' : `&hm=${curSec}`}`);
  const share = (n: number) => (total ? `${Math.round((n / total) * 100)}%` : '0%');

  // Việc mới tạo 8 tuần gần nhất (sparkline ở thẻ Tổng công việc).
  const today = num(L.today);
  const monday = today - ((new Date(today * DAY).getUTCDay() + 6) % 7);
  const created = Array.from({ length: 8 }, (_, i) => {
    const a = monday - (7 - i) * 7;
    return R.filter(t => { const n = num(vnDate(t.created_at)); return n >= a && n < a + 7; }).length;
  });
  const thisWeek = created[7];

  const kpis = [
    { f: 'all', l: 'Tổng công việc', n: total, c: 'accent', ic: IC.all, h: `+${thisWeek} việc mới tuần này`, spark: created },
    { f: 'done', l: 'Hoàn thành', n: done, c: 'done', ic: IC.done, h: `${pct}% tổng số việc`, bar: done },
    { f: 'doing', l: 'Đang thực hiện', n: by('doing') + by('rework'), c: 'doing', ic: IC.doing, h: `${by('rework')} việc cần cập nhật`, bar: by('doing') + by('rework') },
    { f: 'review', l: 'Chờ duyệt', n: by('review'), c: 'review', ic: IC.review, h: noReviewer ? `${noReviewer} việc chưa có người kiểm` : 'Chờ người kiểm duyệt', bar: by('review') },
    { f: 'unassigned', l: 'Chưa có người nhận', n: unassigned, c: 'unknown', ic: IC.none, h: 'Ai cũng nhận được', bar: unassigned },
    { f: 'late', l: 'Quá hạn', n: late, c: 'late', ic: IC.late, h: `${soon} việc sắp đến hạn`, bar: late, alert: late > 0 },
  ];

  const urgent = R.filter(t => L.isLate(t) || L.isSoon(t)).sort((a, b) => (a.due_date ?? '').localeCompare(b.due_date ?? '')).slice(0, 5);
  const prios = [...P.d.categories.filter(c => c.kind === 'priority').map(p => ({ id: p.id as number | null, v: p.value })), { id: null, v: '' }]
    .map(p => ({ ...p, T: R.filter(t => t.priority_id === p.id) })).filter(p => p.id || p.T.length);

  const people = [...members.map(m => ({ id: m.id as number | null, name: m.name })), { id: null, name: '' }]
    .map(m => ({ ...m, T: mine(m.id) }))
    .filter(m => m.id || m.T.length)
    .sort((a, b) => b.T.length - a.T.length);

  // "Đang làm ở": hạng mục có việc chưa xong của người này, tính trên toàn dự án (không theo bộ lọc hạng mục)
  // để người quản lý thấy ai đang làm cùng lúc nhiều hạng mục. Không tính việc tạm dừng.
  const OPEN_STATES: StateKey[] = ['doing', 'rework', 'review', 'unknown'];
  const workAt = (id: number | null) => (id && hasSec ? [...P.sections.map(s => s.id as number | null), null].map(sid => {
    const T = P.tasks.filter(t => t.assignee_id === id && (P.secOf(t) ?? null) === sid && OPEN_STATES.includes(L.state(t)));
    return { sid, open: T.length, doing: T.filter(t => ['doing', 'rework'].includes(L.state(t))).length, review: T.filter(t => L.state(t) === 'review').length, late: T.filter(L.isLate).length };
  }).filter(w => w.open) : []);
  const multi = people.filter(p => p.id && workAt(p.id).filter(w => w.sid).length > 1).length;
  const secRows = hasSec && curSec === null ? [...P.sections.map(s => s.id as number | null), ...(noneTasks.length ? [null] : [])] : [];

  return (
    <div className="dash">
      <div className="head">
        <div>
          <div className="eyebrow">{curSec === null ? 'Tổng quan dự án' : `Tổng quan hạng mục · ${P.d.project.name}`}</div>
          <h1>{curSec === null ? P.d.project.name : secName}</h1>
          <div className="sub">{hasSec && curSec === null ? `Cả ${P.sections.length} hạng mục · ` : ''}{who === 'none' ? 'Việc gốc chưa có người nhận' : `Gồm việc gốc và việc con${who === 'all' ? '' : ' giao cho người này'}${subs ? ` (${subs} việc con)` : ''}`} · cập nhật {fmtDate(L.today)}</div>
        </div>
        <span className="spacer" />
        {hasSec && <label className="filter">
          <span className="sub">Hạng mục</span>
          <select className="input" value={curSec === null ? 'all' : String(curSec)} onChange={e => setSec(e.target.value)}>
            <option value="all">Tất cả hạng mục</option>
            {P.sections.map(s => <option key={s.id} value={s.id}>{s.value}</option>)}
            {noneTasks.length > 0 && <option value="none">Chưa có hạng mục</option>}
          </select>
        </label>}
        <label className="filter">
          <span className="sub">Nhân sự</span>
          <select className="input" value={who} onChange={e => setWho(e.target.value)}>
            <option value="all">Tất cả</option>
            {members.map(m => <option key={m.id} value={m.id}>{m.name}</option>)}
            <option value="none">Chưa phân công</option>
          </select>
        </label>
      </div>

      <div className="grid kpis">
        {kpis.map(k => (
          <button key={k.f} className={`card kpi2 ${k.alert ? 'alert' : ''}`} onClick={() => goto(k.f)} title="Mở danh sách công việc">
            <div className="kh"><span className="l">{k.l}</span><span className="ic" style={{ color: v(k.c), background: `color-mix(in srgb, ${v(k.c)} 12%, transparent)` }}><Icon d={k.ic} /></span></div>
            <div className="n" style={{ color: k.f === 'all' ? undefined : k.n ? v(k.c) : 'var(--faint)' }}>{k.n}</div>
            {k.spark ? <Spark data={k.spark} /> : <div className="mini"><i style={{ width: share(k.bar ?? 0), background: v(k.c) }} /></div>}
            <div className="h">{k.h}</div>
          </button>
        ))}
      </div>

      {secRows.length > 0 && (
        <div className="card" style={{ overflow: 'auto' }}>
          <div className="pad ch" style={{ paddingBottom: 4 }}>
            <div><h2>Tiến độ theo hạng mục</h2><div className="sub">Gồm cả việc con{who === 'all' ? '' : ' của nhân sự đang chọn'}. Bấm một hạng mục để xem Tổng quan riêng của hạng mục đó</div></div>
          </div>
          <table className="ptable"><tbody>
            <tr><th>Hạng mục</th><th className="num">Hoàn thành</th><th className="num">Tổng</th><th className="num">Đang làm</th><th className="num">Chờ duyệt</th><th className="num">Chưa nhận</th><th className="num">Quá hạn</th><th className="num">Sắp hạn</th><th>Hạn gần nhất</th></tr>
            {secRows.map(sid => {
              const T = R.filter(t => (P.secOf(t) ?? null) === sid);
              const n = (k: StateKey) => T.filter(t => L.state(t) === k).length;
              const p = T.length ? Math.round((n('done') / T.length) * 100) : 0;
              const lt = T.filter(L.isLate).length, sn = T.filter(L.isSoon).length, un = T.filter(t => !t.assignee_id && !t.parent_id).length;
              const next = T.filter(t => L.state(t) !== 'done' && t.due_date && t.due_date >= L.today).sort((a, b) => a.due_date!.localeCompare(b.due_date!))[0];
              const z = (x: number) => x || <span className="faint">0</span>;
              return (
                <tr key={sid ?? 0} className="row" onClick={() => setSec(sid ? String(sid) : 'none')}>
                  <td>{sid ? <SecTag id={sid} sections={P.sections} className="sec-tag lg" /> : <span className="none">Chưa có hạng mục</span>}</td>
                  <td className="num"><b>{p}%</b></td><td className="num">{T.length}</td>
                  <td className="num">{z(n('doing') + n('rework'))}</td><td className="num">{z(n('review'))}</td><td className="num">{z(un)}</td>
                  <td className="num">{lt ? <span className="badge late">{lt}</span> : z(0)}</td>
                  <td className="num">{sn ? <span className="badge soon">{sn}</span> : z(0)}</td>
                  <td className="sub">{next ? <>{fmtDate(next.due_date)} · <span className="ell" style={{ display: 'inline-block', maxWidth: 180, verticalAlign: 'bottom' }}>{next.title}</span></> : '—'}</td>
                </tr>);
            })}
          </tbody></table>
        </div>)}

      <div className="grid split">
        <div className="card pad">
          <div className="ch">
            <div><h2>Lịch đến hạn của việc chưa xong</h2><div className="sub">Số việc chưa xong đến hạn trong từng tuần</div></div>
          </div>
          <DueChart R={R.filter(t => st.get(t.id) !== 'done')} state={t => st.get(t.id)!} monday={monday} today={today} />
        </div>
        <div className="card pad">
          <div className="ch"><div><h2>Tiến độ chung</h2><div className="sub">{done}/{total} việc đã hoàn thành</div></div></div>
          <div className="donut-wrap">
            <Donut parts={ORDER.map(([k]) => ({ k, n: by(k) }))} total={total} pct={pct} />
          </div>
          <div className="slist">
            {ORDER.map(([k, l]) => (
              <div key={k} className="srow">
                <span className="dot" style={{ background: v(k) }} /><span className="grow">{l}</span>
                <b>{by(k)}</b><span className="pc">{share(by(k))}</span>
              </div>))}
          </div>
        </div>
      </div>

      <div className="grid halves">
        <div className="card pad">
          <div className="ch"><div><h2>Theo mức ưu tiên</h2><div className="sub">Tỉ lệ hoàn thành trong từng mức</div></div></div>
          <div className="prows">
            {prios.map(p => {
              const n = (k: StateKey) => p.T.filter(t => st.get(t.id) === k).length;
              const dn = n('done');
              return (
                <div key={p.id ?? 0} className="prow">
                  <div className="pl">{p.v ? <Prio v={p.v} /> : <span className="none">Chưa xác định</span>}<span className="sub">{dn}/{p.T.length}</span></div>
                  <StackBar parts={ORDER.map(([k, l]) => ({ k, l, n: n(k) }))} total={p.T.length} />
                </div>);
            })}
            {!prios.length && <div className="empty">Chưa có việc.</div>}
          </div>
        </div>
        <div className="card">
          <div className="pad ch" style={{ paddingBottom: 6 }}>
            <div><h2>Cần chú ý</h2><div className="sub">{late} việc quá hạn · {soon} việc sắp đến hạn</div></div>
            <span className="spacer" />
            {urgent.length > 0 && <button className="linkbtn" onClick={() => goto('late')}>Xem tất cả</button>}
          </div>
          <div className="list">
            {urgent.map(t => {
              const w = L.warn(t);
              return (
                <div key={t.id} className="item" onClick={() => P.openTask(t.id)}>
                  <span className={`ubar ${w.c}`} />
                  <Avatar id={t.assignee_id} name={P.name(t.assignee_id)} />
                  <div className="grow"><div className="t ell">{curSec === null && <SecTag id={P.secOf(t)} sections={P.sections} />}{t.title}{t.parent_id && <span className="tag" style={{ marginLeft: 6 }}>việc con</span>}</div><div className="m">{P.name(t.assignee_id) || 'Chưa có người nhận'} · hạn {fmtDate(t.due_date)}</div></div>
                  <span className={`badge ${w.c}`}>{w.l}</span>
                </div>);
            })}
            {!urgent.length && <div className="empty ok">✓ Không có việc quá hạn hay sắp đến hạn.</div>}
          </div>
        </div>
      </div>

      <div className="card" style={{ overflow: 'auto' }}>
        <div className="pad ch" style={{ paddingBottom: 4 }}>
          <div><h2>Tiến độ theo nhân sự</h2><div className="sub">{curSec === null ? 'Toàn dự án' : `Số liệu chỉ tính ${secName}`}, gồm cả việc con giao cho từng người. Bấm tên để xem việc của người đó</div></div>
          <span className="spacer" />
          {multi > 0 && <span className="badge multi">{multi} người đang làm từ 2 hạng mục trở lên</span>}
        </div>
        <table className="ptable"><tbody>
          <tr><th>Nhân sự</th>{hasSec && <th title="Hạng mục có việc chưa xong giao cho người này, tính trên toàn dự án (đang làm, cần cập nhật, chờ duyệt, chưa xác định; không tính tạm dừng)">Đang làm ở</th>}<th className="num">Hoàn thành</th><th className="num">Tổng</th><th className="num">Việc con</th><th className="num">Đang làm</th><th className="num">Chờ duyệt</th><th className="num" title="Việc đang chờ kiểm mà người này đã nhận kiểm">Chờ kiểm</th><th className="num">Quá hạn</th><th className="num">Sắp hạn</th></tr>
          {people.map(({ id, name, T }) => {
            const n = (k: StateKey) => T.filter(t => L.state(t) === k).length;
            const p = T.length ? Math.round((n('done') / T.length) * 100) : 0;
            const lt = T.filter(L.isLate).length, sn = T.filter(L.isSoon).length;
            return (
              <tr key={id ?? 0} className="row" onClick={() => setWho(id ? String(id) : 'none')}>
                <td>{id ? <span className="who"><Avatar id={id} name={name} />{name}</span> : <span className="none">Chưa phân công</span>}</td>
                {hasSec && <td onClick={e => e.stopPropagation()}><div className="workat">{(() => {
                  const W = workAt(id);
                  if (!W.length) return <span className="faint">{id ? 'Không có việc đang làm' : ''}</span>;
                  return <>{W.map(w => {
                    const name = w.sid ? L.value(w.sid) : 'Chưa có hạng mục';
                    return <span key={w.sid ?? 0} className={`wchip ${curSec !== null && w.sid !== curSec && !(curSec === 'none' && !w.sid) ? 'dim' : ''}`} style={{ '--c': secColor(w.sid, P.sections) } as React.CSSProperties}
                      title={`${name}: ${w.open} việc chưa xong · ${w.doing} đang làm · ${w.review} chờ duyệt${w.late ? ` · ${w.late} quá hạn` : ''}`}>
                      {w.sid ? name : '?'}<b>{w.open}</b>{w.late > 0 && <i className="ldot" />}</span>;
                  })}{W.filter(w => w.sid).length > 1 && <span className="badge multi">{W.filter(w => w.sid).length} hạng mục</span>}</>;
                })()}</div></td>}
                <td className="num"><b>{p}%</b></td>
                <td className="num">{T.length}</td>
                <td className="num">{T.filter(t => t.parent_id).length || <span className="faint">0</span>}</td>
                <td className="num">{n('doing') + n('rework') || <span className="faint">0</span>}</td>
                <td className="num">{n('review') || <span className="faint">0</span>}</td>
                <td className="num">{toCheck(id) ? <span className="badge review">{toCheck(id)}</span> : <span className="faint">0</span>}</td>
                <td className="num">{lt ? <span className="badge late">{lt}</span> : <span className="faint">0</span>}</td>
                <td className="num">{sn ? <span className="badge soon">{sn}</span> : <span className="faint">0</span>}</td>
              </tr>);
          })}
        </tbody></table>
        {hasSec && <div className="legend" style={{ padding: '0 16px 12px' }}>
          <span>Cột Đang làm ở: nhãn <b>C2·4</b> là 4 việc chưa xong ở C2</span>
          <span><i className="ldot inl" />Có việc quá hạn trong hạng mục đó</span>
          <span>Rê chuột vào nhãn để xem chi tiết</span>
        </div>}
      </div>
    </div>
  );
}

function Spark({ data }: { data: number[] }) {
  const W = 100, H = 22, max = Math.max(1, ...data);
  const pts = data.map((d, i) => [(i / (data.length - 1)) * W, H - 2 - (d / max) * (H - 4)]);
  const line = pts.map(p => p.map(x => x.toFixed(1)).join(',')).join(' ');
  return (
    <svg className="spark" viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" aria-label="Việc mới tạo 8 tuần gần nhất">
      <polygon points={`0,${H} ${line} ${W},${H}`} fill="var(--accent)" opacity=".1" />
      <polyline points={line} fill="none" stroke="var(--accent)" strokeWidth="1.6" vectorEffect="non-scaling-stroke" />
      <title>Việc mới tạo mỗi tuần (8 tuần): {data.join(', ')}</title>
    </svg>
  );
}

function StackBar({ parts, total, thin }: { parts: { k: StateKey; l: string; n: number }[]; total: number; thin?: boolean }) {
  return (
    <div className={`sbar ${thin ? 'thin' : ''}`}>
      {total ? parts.map(p => p.n ? <i key={p.k} title={`${p.l}: ${p.n}`} style={{ width: `${(p.n / total) * 100}%`, background: v(p.k) }} /> : null) : null}
    </div>
  );
}

function Donut({ parts, total, pct }: { parts: { k: StateKey; n: number }[]; total: number; pct: number }) {
  const r = 52, C = 2 * Math.PI * r;
  let off = 0;
  return (
    <svg viewBox="0 0 140 140" className="donut" role="img" aria-label={`Hoàn thành ${pct}%`}>
      <circle cx="70" cy="70" r={r} fill="none" stroke="var(--surface-2)" strokeWidth="16" />
      {total > 0 && parts.map(p => {
        if (!p.n) return null;
        const len = (p.n / total) * C;
        const el = <circle key={p.k} cx="70" cy="70" r={r} fill="none" stroke={v(p.k)} strokeWidth="16"
          strokeDasharray={`${Math.max(len - 1.5, 0.5)} ${C}`} strokeDashoffset={-off} transform="rotate(-90 70 70)" />;
        off += len; return el;
      })}
      <text x="70" y="70" textAnchor="middle" className="dv">{pct}%</text>
      <text x="70" y="88" textAnchor="middle" className="dl">hoàn thành</text>
    </svg>
  );
}

// Biểu đồ đường theo tuần đến hạn: "Đã qua hạn", 6 tuần từ tuần này, "Sau đó". Việc không có hạn ghi riêng.
function DueChart({ R, state, monday, today }: { R: Task[]; state: (t: Task) => StateKey; monday: number; today: number }) {
  // Khung rộng thì trải biểu đồ theo chiều ngang, giữ cỡ chữ và chiều cao thay vì phóng to cả hình.
  const wrap = useRef<HTMLDivElement>(null);
  const [CW, setCW] = useState(620);
  useEffect(() => {
    const ob = new ResizeObserver(([e]) => setCW(Math.max(620, Math.round(e.contentRect.width / 1.2))));
    ob.observe(wrap.current!); return () => ob.disconnect();
  }, []);
  const W = 6;
  const cols: { l: string; s: string; T: Task[]; past?: boolean }[] = [
    { l: 'Đã qua hạn', s: `trước ${dm(today)}`, T: [], past: true },
    ...Array.from({ length: W }, (_, i) => ({ l: i === 0 ? 'Tuần này' : i === 1 ? 'Tuần sau' : `+${i} tuần`, s: dm(monday + i * 7), T: [] as Task[] })),
    { l: 'Sau đó', s: `từ ${dm(monday + W * 7)}`, T: [] },
  ];
  const noDue: Task[] = [];
  for (const t of R) {
    if (!t.due_date) { noDue.push(t); continue; }
    const n = num(t.due_date);
    if (n < today) cols[0].T.push(t);
    else { const w = Math.floor((n - monday) / 7); cols[Math.min(w, W) + 1].T.push(t); }
  }
  const max = Math.max(1, ...cols.map(c => c.T.length));
  const step = max <= 5 ? 1 : max <= 10 ? 2 : max <= 25 ? 5 : 10;
  const top = Math.ceil(max / step) * step;
  const ticks = Array.from({ length: top / step + 1 }, (_, i) => i * step);
  const H = 236, PL = 28, PB = 38, bw = (CW - PL) / cols.length;
  const y = (n: number) => H - PB - (n / top) * (H - PB - 22);
  const keys: StateKey[] = ['doing', 'rework', 'review', 'unknown', 'paused'];
  const labels: Record<string, string> = { doing: 'Đang thực hiện', rework: 'Cần cập nhật', review: 'Chờ duyệt', unknown: 'Chưa xác định', paused: 'Tạm dừng' };
  const pts = cols.map((c, i) => ({ x: PL + i * bw + bw / 2, y: y(c.T.length) }));
  // Đường chỉ nối các tuần tới (từ "Tuần này"), điểm "Đã qua hạn" nối bằng nét đứt.
  const fut = pts.slice(1);
  const line = fut.map((p, i) => `${i ? 'L' : 'M'}${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ');
  const area = `${line} L${fut[fut.length - 1].x.toFixed(1)},${y(0)} L${fut[0].x.toFixed(1)},${y(0)} Z`;

  return (
    <>
      <div className="due-wrap" ref={wrap}><svg viewBox={`0 0 ${CW} ${H}`} className="due" role="img" aria-label="Số việc chưa xong theo tuần đến hạn">
        {ticks.map(tk => <g key={tk}><line x1={PL} x2={CW} y1={y(tk)} y2={y(tk)} className={tk ? 'grid-l' : 'base-l'} /><text x={PL - 6} y={y(tk) + 3.5} textAnchor="end" className="ax">{tk}</text></g>)}
        {/* Vùng "Đã qua hạn" tách khỏi đường các tuần tới bằng nền đỏ nhạt và nét đứt */}
        <rect x={PL + 2} y={6} width={bw - 4} height={H - PB - 6} rx="6" fill="var(--late)" opacity=".06" />
        {pts.length > 1 && <path d={`M${pts[0].x},${pts[0].y} L${pts[1].x},${pts[1].y}`} className="due-link" />}
        <path d={area} className="due-area" />
        <path d={line} className="due-line" />
        {cols.map((c, i) => {
          const p = pts[i];
          const tip = `${c.l} (${c.s}): ${c.T.length} việc` + keys.map(k => { const n = c.T.filter(t => state(t) === k).length; return n ? `\n· ${labels[k]}: ${n}` : ''; }).join('');
          return (
            <g key={i} className="pt">
              <rect x={PL + i * bw} y={0} width={bw} height={H - PB} fill="transparent"><title>{tip}</title></rect>
              <circle cx={p.x} cy={p.y} r={c.T.length ? 5 : 3.5} fill="var(--surface)" stroke={c.past ? 'var(--late)' : 'var(--accent)'} strokeWidth="2.5" pointerEvents="none" />
              {c.T.length > 0 && <text x={p.x} y={p.y - 11} textAnchor="middle" className="vl" fill={c.past ? 'var(--late)' : undefined} pointerEvents="none">{c.T.length}</text>}
              <text x={p.x} y={H - PB + 16} textAnchor="middle" className={`xl ${c.past ? 'past' : ''}`}>{c.l}</text>
              <text x={p.x} y={H - PB + 29} textAnchor="middle" className="ax">{c.s}</text>
            </g>);
        })}
      </svg></div>
      <div className="legend" style={{ marginTop: 6 }}>
        <span><span className="dot" style={{ background: 'var(--late)' }} />Đã qua hạn, chưa xong</span>
        <span><span className="dot" style={{ background: 'var(--accent)' }} />Đến hạn theo tuần</span>
        <span className="sub" style={{ fontSize: 12 }}>Rê chuột vào điểm để xem theo trạng thái</span>
        <span className="spacer" />
        {noDue.length > 0 && <span>{noDue.length} việc chưa đặt hạn</span>}
      </div>
    </>
  );
}
