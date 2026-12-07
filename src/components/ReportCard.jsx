import { memo } from 'react';

const BASE = import.meta.env.BASE_URL;

function Tile({ label, value, sub, strong }) {
  return (
    <div className={'rc-tile' + (strong ? ' strong' : '')}>
      <div className="rc-tile-label">{label}</div>
      <div className="rc-tile-value">{value}</div>
      {sub ? <div className="rc-tile-sub">{sub}</div> : null}
    </div>
  );
}

function SummaryRow({ title, s, strong }) {
  return (
    <div className={'rc-summary' + (strong ? ' strong' : '')}>
      <div className="rc-summary-title">{title}</div>
      <Tile label="Marks" value={s.obt} sub={'out of ' + s.total} strong={strong} />
      <Tile label="Percentage" value={s.pct} strong={strong} />
      <Tile label="Grade" value={s.grade} sub={s.remark} strong={strong} />
      <Tile label="Position" value={s.pos} sub={s.of ? 'out of ' + s.of : ''} strong={strong} />
    </div>
  );
}

/** A4 report card (794 × 1123 px). Pure: everything comes from cardModel(). */
function ReportCard({ m }) {
  const two = m.sem === '2';
  return (
    <div className="rc-page">
      <div className="rc-border">
        <header className="rc-head">
          <img className="rc-crest" src={BASE + 'assets/crest.png'} alt="" />
          <div className="rc-school">
            <img className="rc-wordmark" src={BASE + 'assets/wordmark.png'} alt={m.school} />
            <div className="rc-contact">
              {[m.campus, m.address, m.phone && 'Ph: ' + m.phone].filter(Boolean).join('  ·  ')}
            </div>
          </div>
          <div className="rc-title">
            <div className="rc-title-main">Progress Report</div>
            <div className="rc-title-term">{m.termLabel}</div>
            <div className="rc-title-session">Session {m.session}</div>
          </div>
        </header>
        <div className="rc-stripe"><i /><i /><i /></div>

        <section className="rc-info">
          <div><span>Student Name</span><b>{m.student.name}</b></div>
          <div><span>Father's Name</span><b>{m.student.father || '–'}</b></div>
          <div><span>Class</span><b>{m.student.cls}</b></div>
          <div><span>Roll No</span><b>{m.student.roll || '–'}</b></div>
          <div><span>Attendance</span><b>{m.attendance}</b></div>
          <div><span>Date of Birth</span><b>{m.student.dob || '–'}</b></div>
        </section>

        <table className="rc-table">
          <thead>
            {two ? (
              <tr>
                <th className="l">Subject</th><th>Max</th><th>1st Sem</th><th>2nd Sem</th><th>Grade</th>
                <th className="ann">Annual</th><th className="ann">Annual %</th><th className="ann">Grade</th>
              </tr>
            ) : (
              <tr><th className="l">Subject</th><th>Max Marks</th><th>Obtained</th><th className="l bar-h">Percentage</th><th>Grade</th></tr>
            )}
          </thead>
          <tbody>
            {m.rows.map((r) => two ? (
              <tr key={r.subject}>
                <td className="l b">{r.subject}</td><td>{r.max}</td><td>{r.s1}</td>
                <td className={r.low ? 'low' : ''}><b>{r.s2}</b></td><td>{r.grade}</td>
                <td className="ann">{r.ann === '–' ? '–' : `${r.ann} / ${r.annMax}`}</td>
                <td className={'ann' + (r.annLow ? ' low' : '')}>{r.annPct}</td><td className="ann b">{r.annGrade}</td>
              </tr>
            ) : (
              <tr key={r.subject}>
                <td className="l b">{r.subject}</td><td>{r.max}</td>
                <td className={r.low ? 'low' : ''}><b>{r.obt}</b></td>
                <td className="l">
                  <div className="rc-bar"><i style={{ width: Math.max(0, Math.min(100, r.pctNum || 0)) + '%' }} className={r.low ? 'low' : ''} /></div>
                  <span className={'rc-bar-txt' + (r.low ? ' low' : '')}>{r.pct}</span>
                </td>
                <td className="b">{r.grade}</td>
              </tr>
            ))}
          </tbody>
          <tfoot>
            {two ? (
              <tr>
                <td className="l">Total</td><td>{m.summary.total}</td><td>{m.sem1Obt}</td><td>{m.summary.obt}</td><td>{m.summary.grade}</td>
                <td className="ann">{m.annual.obt} / {m.annual.total}</td><td className="ann">{m.annual.pct}</td><td className="ann">{m.annual.grade}</td>
              </tr>
            ) : (
              <tr><td className="l">Total</td><td>{m.summary.total}</td><td>{m.summary.obt}</td><td className="l">{m.summary.pct}</td><td>{m.summary.grade}</td></tr>
            )}
          </tfoot>
        </table>

        <SummaryRow title={two ? '2nd Semester' : 'Result'} s={m.summary} strong={!two} />
        {two ? <SummaryRow title="Annual Result (1st + 2nd Semester)" s={m.annual} strong /> : null}

        <section className="rc-traits">
          <h3>Personal Development &amp; Activities</h3>
          <div className="rc-trait-grid">
            {m.traits.map((t) => (
              <div key={t.name} className={'rc-trait' + (t.on ? ' on' : '')}>
                <span className="rc-check">{t.on ? '✓' : ''}</span>{t.name}
              </div>
            ))}
          </div>
        </section>

        <section className="rc-comment">
          <h3>Class Teacher's Remarks</h3>
          <p>{m.comment || ' '}</p>
        </section>

        <div className="rc-scale">
          <b>Grading:</b>
          {m.scale.map((g) => <span key={g.grade}><b>{g.grade}</b> {g.range}%</span>)}
        </div>

        <footer className="rc-sign">
          <div><i />Class Teacher{m.classTeacher ? <small>{m.classTeacher}</small> : null}</div>
          <div><i />Principal{m.principal ? <small>{m.principal}</small> : null}</div>
          <div><i />Parent / Guardian</div>
        </footer>
        <div className="rc-foot">
          <span>{m.school}</span><span>Issued {m.issued}</span>
        </div>
      </div>
    </div>
  );
}

export default memo(ReportCard);
