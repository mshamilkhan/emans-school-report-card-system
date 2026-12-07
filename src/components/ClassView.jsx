import { useMemo, useState } from 'react';
import { useStore, toast } from '../store.js';
import { classResults, cardModel, TERM, pct1, ordinal, num, gradeFor } from '../logic.js';
import { go } from '../nav.js';

export default function ClassView({ cls }) {
  const data = useStore((s) => s.data);
  const sem = useStore((s) => s.sem);
  const [tab, setTab] = useState('list');
  const [sheetTerm, setSheetTerm] = useState(null);
  const [busy, setBusy] = useState('');
  const [q, setQ] = useState('');

  const klass = data.classes.find((c) => c.name.toLowerCase() === cls.toLowerCase());
  const cr = useMemo(() => (klass ? classResults(data, klass.name) : null), [data, klass]);
  if (!klass) return <div className="empty"><p>Class not found.</p><a className="btn" href="#/">Back</a></div>;

  const term = sheetTerm && (sheetTerm !== 'A' || sem === '2') ? sheetTerm : sem;
  const students = cr.list.filter((s) => s.active || cr.terms[sem].get(s.id).any);
  const shown = q ? students.filter((s) => (s.name + ' ' + s.roll).toLowerCase().includes(q.toLowerCase())) : students;
  const done = students.filter((s) => cr.terms[sem].get(s.id).complete);

  async function bulk(kind) {
    if (!done.length) { toast('No complete results yet for ' + TERM[sem] + '.', 'warn'); return; }
    setBusy(kind === 'pdf' ? 'Preparing PDF…' : 'Preparing Word file…');
    try {
      const ex = await import('../export.js');
      const models = done.map((s) => cardModel(data, s, sem, cr, data.extra[sem + '|' + s.id]));
      const name = `Class ${klass.name} - ${TERM[sem]} ${data.session} - Report Cards.${kind === 'pdf' ? 'pdf' : 'docx'}`;
      if (kind === 'pdf') await ex.downloadPdf(models, name, (i, n) => setBusy(`Preparing PDF… ${i + 1} of ${n}`));
      else await ex.downloadDocx(models, name);
      toast('Downloaded ' + done.length + ' report cards ✓');
    } catch (e) { toast('Download failed: ' + e.message, 'error'); }
    finally { setBusy(''); }
  }

  return (
    <>
      <div className="page-head row">
        <div>
          <a href="#/" className="back">‹ Classes</a>
          <h1>Class {klass.name}</h1>
          <p>{TERM[sem]} · {done.length} of {students.length} entered</p>
        </div>
        <div className="actions">
          <button className="btn" onClick={() => bulk('pdf')} disabled={!!busy}>⬇ All PDF</button>
          <button className="btn" onClick={() => bulk('docx')} disabled={!!busy}>⬇ All Word</button>
        </div>
      </div>
      {busy ? <div className="busy-bar"><i className="spin" />{busy}</div> : null}

      <div className="tabs">
        <button className={tab === 'list' ? 'on' : ''} onClick={() => setTab('list')}>Students</button>
        <button className={tab === 'sheet' ? 'on' : ''} onClick={() => setTab('sheet')}>Result sheet</button>
      </div>

      {tab === 'list' ? (
        <>
          {students.length > 12 ? <input className="search" placeholder="Search name or roll no" value={q} onChange={(e) => setQ(e.target.value)} /> : null}
          <ul className="students">
            {shown.map((s) => {
              const r = cr.terms[sem].get(s.id);
              const g = r.complete ? gradeFor(r.pct, data.grades) : null;
              return (
                <li key={s.id}>
                  <button onClick={() => go('c', klass.name, s.id)}>
                    <span className="roll">{s.roll || '–'}</span>
                    <span className="who"><b>{s.name}</b><small>{s.father ? 'S/D of ' + s.father : ' '}</small></span>
                    {r.complete ? (
                      <span className="res"><span className="pct">{pct1(r.pct)}%</span><span className="chip">{g.grade}</span><span className="pos">{ordinal(r.pos)}</span></span>
                    ) : r.any ? <span className="res"><span className="chip warn">Incomplete</span></span>
                      : <span className="res"><span className="chip muted">Enter marks</span></span>}
                    <span className="chev">›</span>
                  </button>
                </li>
              );
            })}
          </ul>
          {!students.length ? <div className="empty"><p>No students in this class yet.</p><small>Add them in the Students tab of the Google Sheet.</small></div> : null}
        </>
      ) : (
        <ResultSheet data={data} cr={cr} term={term} sem={sem} setTerm={setSheetTerm} />
      )}
    </>
  );
}

function ResultSheet({ data, cr, term, sem, setTerm }) {
  const rows = [...cr.list].filter((s) => cr.terms[term].get(s.id).any)
    .sort((a, b) => (cr.terms[term].get(a.id).pos || 1e9) - (cr.terms[term].get(b.id).pos || 1e9));
  const val = (s, sub) => {
    if (term === 'A') { const v = cr.terms.A.get(s.id).per[sub].v; return v === null ? '–' : num(v); }
    const p = cr.terms[term].get(s.id).per[sub];
    return p.v === null ? '–' : /^a/i.test(String(p.raw)) ? 'Abs' : num(p.v);
  };
  return (
    <>
      {sem === '2' ? (
        <div className="seg small">
          <button className={term === '1' ? 'on' : ''} onClick={() => setTerm('1')}>1st Sem</button>
          <button className={term === '2' ? 'on' : ''} onClick={() => setTerm('2')}>2nd Sem</button>
          <button className={term === 'A' ? 'on' : ''} onClick={() => setTerm('A')}>Annual</button>
        </div>
      ) : null}
      {!rows.length ? <div className="empty"><p>No marks entered yet.</p></div> : (
        <div className="sheet-wrap">
          <table className="sheet">
            <thead>
              <tr>
                <th>Pos</th><th className="l">Student</th>
                {cr.subs.map((s) => <th key={s.name}>{s.name}<small>/{term === 'A' ? s.total * 2 : s.total}</small></th>)}
                <th>Total</th><th>%</th><th>Grade</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((s) => {
                const r = cr.terms[term].get(s.id);
                return (
                  <tr key={s.id} className={r.pos && r.pos <= 3 ? 'top' + r.pos : ''}>
                    <td className="b">{r.pos ? ordinal(r.pos) : '–'}</td>
                    <td className="l"><b>{s.name}</b><small> · {s.roll}</small></td>
                    {cr.subs.map((sub) => <td key={sub.name}>{val(s, sub.name)}</td>)}
                    <td className="b">{num(r.obt)}/{r.total}</td>
                    <td>{r.complete ? pct1(r.pct) + '%' : '…'}</td>
                    <td className="b">{r.complete ? gradeFor(r.pct, data.grades).grade : '–'}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}
