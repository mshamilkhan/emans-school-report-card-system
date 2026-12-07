import { useEffect, useMemo, useRef, useState, lazy, Suspense } from 'react';
import { useStore, saveStudent, toast } from '../store.js';
import { classResults, generateComment, checkMark, isAbsent, gradeFor, pct1, ordinal, num, TERM, cardModel } from '../logic.js';
import { go } from '../nav.js';

const Preview = lazy(() => import('./Preview.jsx'));

const LS_DAYS = (cls, sem) => 'rc-days-' + cls + '-' + sem;

function initial(data, sid, sem, cls) {
  const k = sem + '|' + sid;
  const ex = data.extra[k] || {};
  const att = String(ex.attendance || '').match(/^\s*(\d*)\s*\/\s*(\d*)\s*$/);
  return {
    marks: { ...(data.marks[k] || {}) },
    traits: ex.traits || [],
    present: att ? att[1] : '',
    days: att ? att[2] : (localStorage.getItem(LS_DAYS(cls, sem)) || ''),
    comment: ex.comment || '',
  };
}

const norm = (d, subs) => JSON.stringify({
  m: subs.map((s) => { const v = String(d.marks[s.name] ?? '').trim(); return isAbsent(v) ? 'A' : v; }),
  t: [...d.traits].sort(), a: d.present && d.days ? d.present + '/' + d.days : '', c: d.comment.trim(),
});

export default function Entry({ cls, sid }) {
  const data = useStore((s) => s.data);
  const sem = useStore((s) => s.sem);
  const klass = data.classes.find((c) => c.name.toLowerCase() === cls.toLowerCase());
  const student = data.students.find((s) => s.id === sid);
  const subs = klass ? data.subjects[klass.name] || [] : [];

  const [d, setD] = useState(() => initial(data, sid, sem, klass?.name));
  const savedRef = useRef(null);
  const [auto, setAuto] = useState(true);
  const [preview, setPreview] = useState(false);
  const inputs = useRef([]);

  // --- live results (positions update while typing) ---
  const cr = useMemo(() => (klass ? classResults(data, klass.name, { sem, sid, marks: d.marks }) : null), [data, klass, sem, sid, d.marks]);
  const res = cr?.terms[sem].get(sid);
  const prev = cr?.terms['1'].get(sid);
  const annual = cr?.terms.A.get(sid);
  const attendance = d.present && d.days ? d.present + '/' + d.days : '';

  const autoText = useMemo(() => (student && res ? generateComment({
    student, sem, res, prev, annual, subs, traits: d.traits, allTraits: data.traits, attendance,
  }) : ''), [student, sem, res, prev, annual, subs, d.traits, data.traits, attendance]);

  // decide once: was the saved comment written automatically? then keep it automatic
  useEffect(() => {
    const init = initial(data, sid, sem, klass?.name);
    savedRef.current = norm(init, subs);
    if (init.comment && klass) {
      const cr0 = classResults(data, klass.name);
      const gen = generateComment({ student, sem, res: cr0.terms[sem].get(sid), prev: cr0.terms['1'].get(sid), annual: cr0.terms.A.get(sid), subs, traits: init.traits, allTraits: data.traits, attendance: init.present && init.days ? init.present + '/' + init.days : '' });
      setAuto(gen === init.comment.trim());
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const comment = auto ? autoText : d.comment;
  const current = { ...d, comment };
  const dirty = savedRef.current !== null && norm(current, subs) !== savedRef.current;

  useEffect(() => {
    const f = (e) => { if (dirty) { e.preventDefault(); e.returnValue = ''; } };
    window.addEventListener('beforeunload', f);
    return () => window.removeEventListener('beforeunload', f);
  }, [dirty]);

  if (!klass || !student) return <div className="empty"><p>Student not found.</p><a className="btn" href="#/">Back</a></div>;

  const list = cr.list.filter((s) => s.active || cr.terms[sem].get(s.id).any);
  const at = list.findIndex((s) => s.id === sid);
  const errors = subs.map((s) => checkMark(d.marks[s.name], s.total));
  const hasError = errors.some((e) => e && e !== 'ok');

  function save(silent) {
    if (hasError) { toast('Please fix the marks shown in red.', 'error'); return false; }
    if (!dirty) return true;
    const marks = {};
    subs.forEach((s) => { const v = String(d.marks[s.name] ?? '').trim(); if (v) marks[s.name] = isAbsent(v) ? 'A' : v; });
    if (d.days) localStorage.setItem(LS_DAYS(klass.name, sem), d.days);
    saveStudent({ cls: klass.name, sid, sem, name: student.name, marks, traits: d.traits, attendance, comment: comment.trim() });
    savedRef.current = norm(current, subs);
    setD({ ...d, comment });
    if (!silent) toast('Saved ✓ ' + student.name);
    return true;
  }
  const move = (s) => { if (save(true)) go('c', klass.name, s.id); };

  const setMark = (name, v) => setD((x) => ({ ...x, marks: { ...x.marks, [name]: v } }));
  const toggle = (t) => setD((x) => ({ ...x, traits: x.traits.includes(t) ? x.traits.filter((y) => y !== t) : [...x.traits, t] }));
  const onKey = (e, i) => {
    if (e.key === 'Enter' || (e.key === 'ArrowDown')) { e.preventDefault(); const n = inputs.current[i + 1]; if (n) n.focus(); else e.target.blur(); }
    if (e.key === 'ArrowUp') { e.preventDefault(); const n = inputs.current[i - 1]; if (n) n.focus(); }
  };

  const g = res.complete ? gradeFor(res.pct, data.grades) : null;
  const ga = annual.complete ? gradeFor(annual.pct, data.grades) : null;
  const model = preview ? cardModel(data, student, sem, cr, { traits: d.traits, attendance, comment }) : null;

  return (
    <div className="entry">
      <div className="entry-head">
        <a className="back" href={'#/c/' + encodeURIComponent(klass.name)} onClick={(e) => { if (dirty && !save(true)) e.preventDefault(); }}>‹ Class {klass.name}</a>
        <div className="entry-title">
          <div>
            <h1>{student.name}</h1>
            <p>Roll {student.roll || '–'}{student.father ? ' · S/D of ' + student.father : ''} · {TERM[sem]}</p>
          </div>
          <div className="pager">
            <button className="icon" disabled={at <= 0} onClick={() => move(list[at - 1])} aria-label="Previous student">‹</button>
            <span>{at + 1}/{list.length}</span>
            <button className="icon" disabled={at >= list.length - 1} onClick={() => move(list[at + 1])} aria-label="Next student">›</button>
          </div>
        </div>
      </div>

      <div className="entry-grid">
        <div className="entry-main">
          <section className="card">
            <div className="card-head"><h2>Marks</h2><small>Type A if absent</small></div>
            <div className="marks">
              {subs.map((s, i) => {
                const v = d.marks[s.name] ?? '';
                const err = errors[i];
                const p = res.per[s.name];
                return (
                  <label key={s.name} className={'mark' + (err && err !== 'ok' ? ' bad' : '')}>
                    <span className="mark-sub">
                      {s.name}
                      {sem === '2' && prev.per[s.name].v !== null ? <small>1st sem: {isAbsent(prev.per[s.name].raw) ? 'Abs' : num(prev.per[s.name].v)}</small> : null}
                    </span>
                    <span className="mark-in">
                      <input ref={(el) => (inputs.current[i] = el)} value={v} inputMode="decimal" autoComplete="off" enterKeyHint="next"
                        onChange={(e) => setMark(s.name, e.target.value)} onKeyDown={(e) => onKey(e, i)} onFocus={(e) => e.target.select()}
                        aria-label={s.name} placeholder="–" />
                      <span className="of">/ {s.total}</span>
                    </span>
                    <span className="mark-g">
                      {err && err !== 'ok' ? <em>{err}</em> : p.pct !== null ? <><b>{gradeFor(p.pct, data.grades).grade}</b><small>{Math.round(p.pct)}%</small></> : null}
                    </span>
                  </label>
                );
              })}
              {!subs.length ? <p className="muted">No subjects set for this class. Add them in the Subjects tab.</p> : null}
            </div>
          </section>

          <section className="card">
            <div className="card-head">
              <h2>Personal development &amp; activities</h2>
              <button className="link" onClick={() => setD((x) => ({ ...x, traits: x.traits.length === data.traits.length ? [] : [...data.traits] }))}>
                {d.traits.length === data.traits.length ? 'Clear all' : 'Tick all'}
              </button>
            </div>
            <div className="traits">
              {data.traits.map((t) => {
                const on = d.traits.includes(t);
                return <button key={t} className={'trait' + (on ? ' on' : '')} onClick={() => toggle(t)} aria-pressed={on}><span className="tick">{on ? '✓' : ''}</span>{t}</button>;
              })}
            </div>
          </section>

          <section className="card">
            <div className="card-head">
              <h2>Teacher's remarks</h2>
              {!auto ? <button className="link" onClick={() => setAuto(true)}>✨ Write automatically</button> : <span className="badge">✨ Auto-written</span>}
            </div>
            <textarea rows={5} value={comment} placeholder="Enter marks and the remarks will write themselves…"
              onChange={(e) => { setAuto(false); setD((x) => ({ ...x, comment: e.target.value })); }} />
            <small className="muted">{auto ? 'Updates by itself as you enter marks and ticks. Type to edit it.' : 'Edited by you. Tap “Write automatically” to start again.'}</small>
          </section>
        </div>

        <aside className="entry-side">
          <section className="card result">
            <div className="res-grid">
              <div><small>Marks</small><b>{num(res.obt)}<i>/{res.total}</i></b></div>
              <div><small>Percentage</small><b>{res.any ? pct1(res.pct) + '%' : '–'}</b></div>
              <div><small>Grade</small><b>{g ? g.grade : '–'}</b>{g ? <i>{g.remark}</i> : null}</div>
              <div><small>Position</small><b>{res.pos ? ordinal(res.pos) : '–'}</b>{res.pos ? <i>of {res.of}</i> : null}</div>
            </div>
            {sem === '2' ? (
              <div className="annual">
                <div className="annual-t">Annual (1st + 2nd)</div>
                {annual.complete ? (
                  <div className="res-grid small">
                    <div><small>Marks</small><b>{num(annual.obt)}<i>/{annual.total}</i></b></div>
                    <div><small>%</small><b>{pct1(annual.pct)}%</b></div>
                    <div><small>Grade</small><b>{ga.grade}</b></div>
                    <div><small>Position</small><b>{ordinal(annual.pos)}</b><i>of {annual.of}</i></div>
                  </div>
                ) : <p className="muted">{prev.complete ? 'Shows when all 2nd-semester marks are entered.' : 'Needs complete 1st-semester marks too.'}</p>}
              </div>
            ) : null}
            {!res.complete && res.any ? <p className="muted small">Position appears when every subject has marks.</p> : null}
          </section>

          <section className="card">
            <div className="card-head"><h2>Attendance</h2><small>optional</small></div>
            <div className="att">
              <input value={d.present} inputMode="numeric" placeholder="Present" aria-label="Days present" onChange={(e) => setD({ ...d, present: e.target.value.replace(/\D/g, '') })} />
              <span>of</span>
              <input value={d.days} inputMode="numeric" placeholder="Days" aria-label="Total school days" onChange={(e) => setD({ ...d, days: e.target.value.replace(/\D/g, '') })} />
              <span>days</span>
            </div>
          </section>

          <div className="bar">
            <button className="btn" onClick={() => { if (save(true)) setPreview(true); }}>Report card</button>
            <button className="btn" onClick={() => save()} disabled={!dirty}>{dirty ? 'Save' : 'Saved ✓'}</button>
            <button className="btn primary" onClick={() => (at < list.length - 1 ? move(list[at + 1]) : save() && go('c', klass.name))}>
              {at < list.length - 1 ? 'Save & next ›' : 'Save & finish'}
            </button>
          </div>
        </aside>
      </div>

      {preview ? <Suspense fallback={null}><Preview model={model} onClose={() => setPreview(false)} /></Suspense> : null}
    </div>
  );
}
