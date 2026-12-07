import { useMemo } from 'react';
import { useStore } from '../store.js';
import { classResults, TERM } from '../logic.js';
import { go } from '../nav.js';

export default function Classes() {
  const data = useStore((s) => s.data);
  const sem = useStore((s) => s.sem);

  const cards = useMemo(() => data.classes.map((c) => {
    const cr = classResults(data, c.name);
    const active = cr.list.filter((s) => s.active);
    const done = active.filter((s) => cr.terms[sem].get(s.id).complete).length;
    return { name: c.name, teacher: c.teacher, total: active.length, done };
  }), [data, sem]);

  if (!cards.length) {
    return <div className="empty"><p>No classes are assigned to you yet.</p><small>Ask the admin to add your classes in the Teachers tab of the Google Sheet.</small></div>;
  }
  return (
    <>
      <div className="page-head">
        <h1>Classes</h1>
        <p>{TERM[sem]} · Session {data.session}</p>
      </div>
      <div className="class-grid">
        {cards.map((c) => {
          const pct = c.total ? Math.round((c.done * 100) / c.total) : 0;
          return (
            <button key={c.name} className="class-card" onClick={() => go('c', c.name)}>
              <div className="class-name">{c.name}</div>
              <div className="class-meta">{c.total} students{c.teacher ? ' · ' + c.teacher : ''}</div>
              <div className="progress"><i style={{ width: pct + '%' }} className={pct === 100 ? 'full' : ''} /></div>
              <div className="class-meta">{c.done === c.total && c.total ? '✓ All results entered' : `${c.done} of ${c.total} entered`}</div>
            </button>
          );
        })}
      </div>
    </>
  );
}
