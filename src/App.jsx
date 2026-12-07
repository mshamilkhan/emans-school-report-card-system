import { useEffect, useState, lazy, Suspense } from 'react';
import { useStore, load, logout, setSem, setSession, pump } from './store.js';
import Login from './components/Login.jsx';
import Classes from './components/Classes.jsx';
import ClassView from './components/ClassView.jsx';
import { go } from './nav.js';

// The marks screen is the biggest — load it only when it is opened.
const Entry = lazy(() => import('./components/Entry.jsx'));

const BASE = import.meta.env.BASE_URL;

function useHash() {
  const [h, setH] = useState(() => location.hash.slice(2));
  useEffect(() => {
    const f = () => { setH(location.hash.slice(2)); window.scrollTo(0, 0); };
    window.addEventListener('hashchange', f);
    return () => window.removeEventListener('hashchange', f);
  }, []);
  return h.split('/').map(decodeURIComponent);
}



function SyncBadge() {
  const queue = useStore((s) => s.queue.length);
  const failed = useStore((s) => s.failed);
  if (failed === 'offline') return <button className="sync warn" onClick={() => pump()}>Offline · {queue} waiting — tap to retry</button>;
  if (queue) return <span className="sync busy"><i className="spin" />Saving {queue}…</span>;
  return <span className="sync ok">✓ Saved</span>;
}

function Toast() {
  const t = useStore((s) => s.toast);
  if (!t) return null;
  return <div key={t.id} className={'toast ' + t.kind} role="status">{t.text}</div>;
}

export default function App() {
  const auth = useStore((s) => s.auth);
  const data = useStore((s) => s.data);
  const error = useStore((s) => s.error);
  const sem = useStore((s) => s.sem);
  const route = useHash();
  const [menu, setMenu] = useState(false);

  useEffect(() => { if (auth) { load(); pump(); } }, [auth]);

  if (!auth) return <><Login /><Toast /></>;

  let page;
  if (!data) {
    page = error
      ? <div className="empty"><p>{error}</p><button className="btn primary" onClick={() => load(true)}>Try again</button></div>
      : <div className="skeleton"><div /><div /><div /><div /></div>;
  } else if (route[0] === 'c' && route[1] && route[2]) {
    page = <Suspense fallback={<div className="skeleton"><div /><div /></div>}><Entry key={route[2] + '|' + sem} cls={route[1]} sid={route[2]} /></Suspense>;
  } else if (route[0] === 'c' && route[1]) {
    page = <ClassView cls={route[1]} />;
  } else {
    page = <Classes />;
  }

  return (
    <>
      <header className="top">
        <a className="brand" href="#/">
          <img src={BASE + 'assets/crest.png'} alt="" width="30" height="33" />
          <span>Report Cards</span>
        </a>
        <div className="seg" role="tablist" aria-label="Semester">
          <button className={sem === '1' ? 'on' : ''} onClick={() => setSem('1')}>1st<span className="hide-s"> Semester</span></button>
          <button className={sem === '2' ? 'on' : ''} onClick={() => setSem('2')}>2nd<span className="hide-s"> Semester</span></button>
        </div>
        <div className="top-right">
          {data ? <SyncBadge /> : null}
          <button className="avatar" onClick={() => setMenu(!menu)} aria-label="Menu">{(data?.user.name || auth.username).charAt(0).toUpperCase()}</button>
          {menu ? (
            <div className="menu" onClick={() => setMenu(false)}>
              <div className="menu-head"><b>{data?.user.name || auth.username}</b><small>{data?.user.role === 'admin' ? 'Admin' : 'Teacher'}</small></div>
              {data && data.sessions.length > 1 ? (
                <label className="menu-item">Session
                  <select value={data.session} onClick={(e) => e.stopPropagation()} onChange={(e) => setSession(e.target.value === data.settings.session ? '' : e.target.value)}>
                    {data.sessions.map((s) => <option key={s}>{s}</option>)}
                  </select>
                </label>
              ) : null}
              <button className="menu-item" onClick={() => load(true)}>Refresh from Google Sheet</button>
              <button className="menu-item danger" onClick={logout}>Log out</button>
            </div>
          ) : null}
        </div>
      </header>
      <main className="wrap">{page}</main>
      <Toast />
    </>
  );
}
