// Khung ứng dụng: điều hướng theo hash (#/p/<mã dự án>/<màn hình>), đăng nhập, trang chủ.
import { useCallback, useEffect, useState } from 'react';
import { api } from './api';
import type { MeInfo } from './types';
import { useUi, Avatar } from './ui';
import { ProjectProvider, useP } from './project';
import { Dashboard } from './views/Dashboard';
import { Tasks } from './views/Tasks';
import { Mine, myGroups } from './views/Mine';
import { Archive } from './views/Archive';
import { IntakeView } from './views/Intake';
import { Docs } from './views/Docs';
import { FeedbackView } from './views/Feedback';
import { ProjectAdmin } from './views/ProjectAdmin';
import { Owner } from './views/Owner';
import { TaskDrawer } from './views/TaskDrawer';

type Route = { page: 'home' } | { page: 'login' } | { page: 'owner' } | { page: 'feedback' } | { page: 'project'; pid: number; view: string };
const parse = (): Route => {
  const h = location.hash.replace(/^#\/?/, '').split('/');
  if (h[0] === 'login') return { page: 'login' };
  if (h[0] === 'admin') return { page: 'owner' };
  if (h[0] === 'gop-y') return { page: 'feedback' };
  if (h[0] === 'p' && Number(h[1])) return { page: 'project', pid: Number(h[1]), view: (h[2] || 'tong-quan').split('?')[0] };
  return { page: 'home' };
};
export const go = (path: string) => { location.hash = path; };

export function App() {
  const ui = useUi();
  const [route, setRoute] = useState<Route>(parse);
  const [me, setMe] = useState<MeInfo | null>(null);
  const [linkErr, setLinkErr] = useState('');

  const loadMe = useCallback(async () => setMe(await api<MeInfo>('GET', '/me')), []);
  useEffect(() => {
    const on = () => { setRoute(parse()); window.scrollTo(0, 0); };
    window.addEventListener('hashchange', on);
    (async () => {
      // Mở link dự án dạng /p/<mã>: đổi mã lấy cookie truy cập rồi vào dự án.
      const m = location.pathname.match(/^\/p\/([A-Za-z0-9_-]{6,100})\/?$/);
      if (m) {
        try {
          const r = await api<{ projectId: number; name: string }>('POST', '/link', { token: m[1] });
          history.replaceState(null, '', `/#/p/${r.projectId}/tong-quan`);
          setRoute(parse());
        } catch (e) { setLinkErr((e as Error).message); history.replaceState(null, '', '/'); }
      }
      await loadMe();
    })();
    return () => window.removeEventListener('hashchange', on);
  }, [loadMe]);

  if (!me) return <div className="loading">Đang tải…</div>;
  if (route.page === 'login') return <Login onDone={async () => { await loadMe(); go('/'); }} />;
  if (route.page === 'owner') return <Shell me={me} onLogout={loadMe}><Owner me={me} reloadMe={loadMe} /></Shell>;
  if (route.page === 'feedback') return <Shell me={me} onLogout={loadMe}><main><FeedbackView isOwner={!!me.account?.isOwner} projectId={null} author="" /></main></Shell>;
  if (route.page === 'project') {
    return (
      <ProjectProvider key={route.pid} pid={route.pid} fallback={err => <Shell me={me} onLogout={loadMe}><main><div className="card pad"><h2>Không mở được dự án</h2><p className="sub">{err}</p><button className="btn" onClick={() => go('/')}>Về trang chủ</button></div></main></Shell>}>
        <ProjectLayout me={me} view={route.view} onLogout={loadMe} />
      </ProjectProvider>
    );
  }
  // Trang chủ: tự vào dự án nếu chỉ có một.
  if (me.projects.length === 1 && !me.account && !linkErr) { go(`/p/${me.projects[0].id}/tong-quan`); return null; }
  return (
    <Shell me={me} onLogout={loadMe}>
      <main>
        {linkErr && <div className="callout" style={{ marginBottom: 14, background: 'var(--late-soft)', color: 'var(--late)' }}>{linkErr}</div>}
        <div className="head"><div><h1>Dự án của bạn</h1><div className="sub">{me.account ? `Đăng nhập: ${me.account.name}` : 'Vào dự án bằng link người quản lý gửi qua Zalo'}</div></div></div>
        {me.projects.length ? (
          <div className="projects">{me.projects.map(p => (
            <button key={p.id} className="card pcard" onClick={() => go(`/p/${p.id}/tong-quan`)}>
              <div style={{ fontWeight: 600 }}>{p.name}</div>
              <div className="sub">{p.code} · {p.level === 'owner' ? 'Chủ web' : p.level === 'manager' ? 'Quản lý dự án' : 'Thành viên'}</div>
            </button>))}
          </div>
        ) : <div className="card pad"><p>Bạn chưa vào dự án nào. Hãy mở link dự án do người quản lý gửi.</p><p className="sub">Người quản lý và chủ web <a href="#/login">đăng nhập tại đây</a>.</p></div>}
        {me.account?.isOwner && <div style={{ marginTop: 14 }}><button className="btn" onClick={() => go('/admin')}>⚙ Quản trị web</button></div>}
        {!!me.projects.length && <div style={{ marginTop: 14 }}><button className="linkbtn" onClick={() => go('/gop-y')}>Góp ý cho web</button></div>}
      </main>
    </Shell>
  );
}

function Shell({ me, children, onLogout, projectSlot }: { me: MeInfo; children: React.ReactNode; onLogout: () => void; projectSlot?: React.ReactNode }) {
  return (
    <>
      <header className="top">
        <div className="bar">
          <a className="logo" href="#/" style={{ textDecoration: 'none' }}>QLDA</a>
          {projectSlot ?? <span className="spacer" />}
          <span className="acct"><AccountChip me={me} onLogout={onLogout} /></span>
        </div>
        {projectSlot && <ProjectTabs />}
      </header>
      {children}
    </>
  );
}

export function AccountChip({ me, onLogout }: { me: MeInfo; onLogout: () => void }) {
  if (!me.account) return <a className="btn sm" href="#/login">Đăng nhập quản lý</a>;
  return (
    <span className="inline">
      {me.account.isOwner && <a className="btn sm" href="#/admin">⚙ Quản trị</a>}
      <button className="btn sm" title={`Đăng nhập: ${me.account.username}`} onClick={async () => { await api('POST', '/auth/logout', {}); onLogout(); go('/'); }}>Đăng xuất</button>
    </span>
  );
}

// ---------- Trong một dự án ----------
const VIEWS = [
  { k: 'tong-quan', l: 'Tổng quan', ic: '▦' },
  { k: 'cong-viec', l: 'Công việc', ic: '☰' },
  { k: 'viec-cua-toi', l: 'Việc của tôi', ic: '◎' },
  { k: 'luu-tru', l: 'Lưu trữ', ic: '▤' },
  { k: 'tiep-nhan', l: 'Tiếp nhận', ic: '⇣' },
  { k: 'quy-uoc', l: 'Thông tin & Quy ước', ic: 'ⓘ' },
  { k: 'gop-y', l: 'Góp ý cho web', ic: '✎' },
  { k: 'quan-ly', l: 'Quản lý', ic: '⚙', mgr: true },
];
let currentView = 'tong-quan';

function ProjectTabs() {
  const P = useP();
  const items = VIEWS.filter(v => !v.mgr || P.isMgr);
  const mineBadge = myGroups(P).attention;
  const badge: Record<string, number> = { 'viec-cua-toi': mineBadge, 'tiep-nhan': P.d.intakes.filter(i => i.status === 'new').length };
  return (
    <nav className="tabs">{items.map(v => (
      <button key={v.k} className={currentView === v.k ? 'on' : ''} onClick={() => go(`/p/${P.d.project.id}/${v.k}`)}>
        {v.l}{!!badge[v.k] && <span className="count hot">{badge[v.k]}</span>}
      </button>))}
    </nav>
  );
}

function ProjectLayout({ me, view, onLogout }: { me: MeInfo; view: string; onLogout: () => void }) {
  const P = useP();
  const ui = useUi();
  currentView = view;
  const needName = !P.myId;
  useEffect(() => { if (needName) pickName(); }, [needName]); // eslint-disable-line

  function pickName() {
    ui.modal(close => (
      <>
        <div className="mh">Bạn là ai?</div>
        <div className="mb">
          <div className="sub" style={{ marginBottom: 10 }}>Chọn tên của bạn trong dự án <b>{P.d.project.name}</b>. Tên này dùng để ghi lịch sử thao tác, web nhớ trên thiết bị này.</div>
          <div className="people">{P.d.members.filter(m => m.active).map(m => (
            <button key={m.id} className={`person ${P.myId === m.id ? 'on' : ''}`} onClick={() => { P.setActorId(m.id); close(); ui.toast('Xin chào ' + m.name); }}>
              <Avatar id={m.id} name={m.name} /><span>{m.name}</span>
            </button>))}
          </div>
          <div className="sub" style={{ marginTop: 12, fontSize: 12 }}>Không thấy tên? Nhờ người quản lý dự án thêm bạn vào danh sách.</div>
        </div>
      </>
    ));
  }

  const projectSlot = (
    <>
      <label className="proj">📁 <select value={P.d.project.id} disabled={me.projects.length < 2} onChange={e => go(`/p/${e.target.value}/${view}`)}>
        {me.projects.some(p => p.id === P.d.project.id) ? null : <option value={P.d.project.id}>{P.d.project.name}</option>}
        {me.projects.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
      </select></label>
      <span className="spacer" />
      <button className="me" onClick={() => !P.d.me && pickName()} title={P.d.me ? 'Tên theo tài khoản đăng nhập' : 'Đổi tên'}>
        {P.myId ? <><Avatar id={P.myId} name={P.myName} /><span><span className="nm">{P.myName}</span><br /><span className="role">{P.d.level === 'owner' ? 'Chủ web' : P.d.level === 'manager' ? 'Quản lý dự án' : P.d.me ? 'Thành viên' : 'Thành viên qua link'}</span></span></> : 'Chọn tên'}
      </button>
    </>
  );
  const V: Record<string, React.ReactNode> = {
    'tong-quan': <Dashboard />, 'cong-viec': <Tasks />, 'viec-cua-toi': <Mine />, 'luu-tru': <Archive />, 'tiep-nhan': <IntakeView />, 'quy-uoc': <Docs />,
    'gop-y': <FeedbackView isOwner={P.d.level === 'owner'} projectId={P.d.project.id} author={P.myName} />,
    'quan-ly': P.isMgr ? <ProjectAdmin /> : null,
  };
  return (
    <Shell me={me} onLogout={onLogout} projectSlot={projectSlot}>
      <main>{V[view] ?? V['tong-quan']}</main>
      <TaskDrawer />
    </Shell>
  );
}

function Login({ onDone }: { onDone: () => void }) {
  const [u, setU] = useState(''); const [p, setPw] = useState(''); const [err, setErr] = useState(''); const [busy, setBusy] = useState(false);
  return (
    <div className="center">
      <form className="card pad auth" onSubmit={async e => {
        e.preventDefault(); setBusy(true); setErr('');
        try { await api('POST', '/auth/login', { username: u, password: p }); onDone(); } catch (x) { setErr((x as Error).message); } finally { setBusy(false); }
      }}>
        <span className="logo">QLDA</span>
        <h1 style={{ marginTop: 14 }}>Đăng nhập quản lý</h1>
        <div className="sub">Dành cho người quản lý dự án và chủ web. Thành viên vào bằng link dự án, không cần đăng nhập.</div>
        <label className="f">Tên đăng nhập</label><input className="input" autoComplete="username" value={u} onChange={e => setU(e.target.value)} autoFocus />
        <label className="f">Mật khẩu</label><input className="input" type="password" autoComplete="current-password" value={p} onChange={e => setPw(e.target.value)} />
        {err && <div className="err">{err}</div>}
        <div style={{ marginTop: 14, display: 'flex', gap: 8 }}><button className="btn primary" disabled={busy || !u || !p}>Đăng nhập</button><a className="btn" href="#/">Quay lại</a></div>
      </form>
    </div>
  );
}
