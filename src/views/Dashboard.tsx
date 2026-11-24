import { useState } from 'react';
import { useP } from '../project';
import { go } from '../App';
import { Prio, Who } from '../ui';
import { fmtDate, type StateKey } from '../logic';

const ORDER: [StateKey, string, string][] = [
  ['doing', 'Đang thực hiện', '--doing'], ['review', 'Chờ duyệt', '--review'], ['rework', 'Cần cập nhật', '--rework'],
  ['done', 'Hoàn thành', '--done'], ['paused', 'Tạm dừng', '--paused'], ['unknown', 'Chưa xác định', '--unknown'],
];

export function Dashboard() {
  const P = useP(); const { L } = P;
  const [who, setWho] = useState('all');
  const members = P.d.members.filter(m => m.active || P.roots.some(t => t.assignee_id === m.id));
  let R = P.roots;
  if (who !== 'all') R = R.filter(t => (who === 'none' ? !t.assignee_id : t.assignee_id === Number(who)));
  const by = (k: StateKey) => R.filter(t => L.state(t) === k).length;
  const total = R.length, done = by('done'), late = R.filter(L.isLate).length, soon = R.filter(L.isSoon).length;
  const pct = total ? Math.round((done / total) * 1000) / 10 : 0;
  const goto = (f: string) => go(`/p/${P.d.project.id}/cong-viec?loc=${f}`);
  const urgent = R.filter(t => L.isLate(t) || L.isSoon(t)).sort((a, b) => (a.due_date ?? '').localeCompare(b.due_date ?? '')).slice(0, 10);
  const prios = P.d.categories.filter(c => c.kind === 'priority');
  const Kpi = ({ n, l, h, f, color }: { n: number; l: string; h: string; f: string; color?: string }) => (
    <div className="card kpi" onClick={() => goto(f)}><div className="l">{l}</div><div className="n" style={{ color }}>{n}</div><div className="h sub">{h}</div></div>
  );
  const perPerson = [...members.map(m => ({ id: m.id as number | null, name: m.name })), { id: null, name: '' }].map(m => ({ ...m, T: P.roots.filter(t => t.assignee_id === m.id) }));

  return (
    <>
      <div className="head">
        <div><h1>Tổng quan tiến độ</h1><div className="sub">{P.d.project.name} · cập nhật {fmtDate(L.today)}</div></div>
        <span className="spacer" />
        <select className="input" style={{ width: 'auto' }} value={who} onChange={e => setWho(e.target.value)}>
          <option value="all">Tất cả nhân sự</option>
          {members.map(m => <option key={m.id} value={m.id}>{m.name}</option>)}
          <option value="none">Chưa phân công</option>
        </select>
      </div>
      <div className="grid kpis">
        <Kpi n={total} l="Tổng công việc" h="Việc gốc, không tính việc con" f="all" />
        <Kpi n={done} l="Hoàn thành" h={`Đạt ${pct}%`} f="done" color="var(--done)" />
        <Kpi n={by('doing') + by('rework')} l="Đang thực hiện" h={`${by('rework')} việc cần cập nhật`} f="doing" color="var(--doing)" />
        <Kpi n={by('review')} l="Chờ duyệt" h="Chờ người quản lý" f="review" color="var(--review)" />
        <Kpi n={R.filter(t => !t.assignee_id).length} l="Chưa có người nhận" h="Ai cũng nhận được" f="unassigned" color="var(--unknown)" />
        <Kpi n={late} l="Quá hạn" h={`${soon} việc sắp đến hạn`} f="late" color="var(--late)" />
      </div>
      <div className="grid two" style={{ marginTop: 14 }}>
        <div className="card pad">
          <h2>Trạng thái công việc</h2>
          <div style={{ display: 'flex', alignItems: 'baseline', gap: 8, marginBottom: 8 }}><span style={{ fontSize: 28, fontWeight: 700 }}>{pct}%</span><span className="sub">hoàn thành ({done}/{total} việc)</span></div>
          <div className="stack">{ORDER.map(([k, l, c]) => by(k) ? <i key={k} title={`${l}: ${by(k)}`} style={{ width: `${(by(k) / total) * 100}%`, background: `var(${c})` }} /> : null)}</div>
          <div className="legend">{ORDER.map(([k, l, c]) => <span key={k}><span className="dot" style={{ background: `var(${c})` }} />{l} <b>{by(k)}</b></span>)}</div>
          <h2 style={{ marginTop: 20 }}>Theo mức ưu tiên</h2>
          <table><tbody>
            <tr><th>Mức</th><th className="num">Tổng</th><th className="num">Xong</th><th /></tr>
            {[...prios.map(p => ({ id: p.id as number | null, v: p.value })), { id: null, v: '' }].map(p => {
              const T = R.filter(t => t.priority_id === p.id); const dn = T.filter(t => L.state(t) === 'done').length;
              if (!p.id && !T.length) return null;
              return <tr key={p.id ?? 0}><td>{p.v ? <Prio v={p.v} /> : <span className="none">Chưa xác định</span>}</td><td className="num">{T.length}</td><td className="num">{dn}</td><td style={{ width: '40%' }}><div className="progress"><i style={{ width: `${T.length ? (dn / T.length) * 100 : 0}%` }} /></div></td></tr>;
            })}
          </tbody></table>
        </div>
        <div className="card">
          <div className="pad" style={{ paddingBottom: 4 }}><h2>Quá hạn và sắp đến hạn</h2></div>
          <div className="list">
            {urgent.map(t => (
              <div key={t.id} className="item" onClick={() => P.openTask(t.id)}>
                <div className="grow"><div className="t">{t.title}</div><div className="m">{P.name(t.assignee_id) || 'Chưa có người nhận'} · hạn {fmtDate(t.due_date)}</div></div>
                <span className={`warn ${L.warn(t).c}`}>{L.warn(t).l}</span>
              </div>))}
            {!urgent.length && <div className="empty">Không có việc gấp.</div>}
          </div>
        </div>
      </div>
      <div className="card" style={{ marginTop: 14, overflow: 'auto' }}>
        <div className="pad" style={{ paddingBottom: 0 }}><h2>Tiến độ theo nhân sự</h2></div>
        <table><tbody>
          <tr><th>Nhân sự</th><th className="num">Tổng</th><th className="num">Xong</th><th className="num">Đang làm</th><th className="num">Chờ duyệt</th><th className="num">Quá hạn</th><th className="num">Sắp hạn</th></tr>
          {perPerson.filter(m => m.id || m.T.length).map(({ id, name, T }) => (
            <tr key={id ?? 0}>
              <td>{id ? <Who id={id} name={name} /> : <span className="none">Chưa phân công</span>}</td>
              <td className="num">{T.length}</td><td className="num">{T.filter(t => L.state(t) === 'done').length}</td>
              <td className="num">{T.filter(t => ['doing', 'rework'].includes(L.state(t))).length}</td>
              <td className="num">{T.filter(t => L.state(t) === 'review').length}</td>
              <td className="num" style={{ color: 'var(--late)' }}>{T.filter(L.isLate).length || ''}</td>
              <td className="num" style={{ color: 'var(--review)' }}>{T.filter(L.isSoon).length || ''}</td>
            </tr>))}
        </tbody></table>
      </div>
    </>
  );
}
