// Results maths + automatic comments. Same rules as google-apps-script/Code.gs.

export const TERM = { 1: '1st Semester', 2: '2nd Semester', A: 'Annual' };

export function markValue(v) {
  v = String(v ?? '').trim();
  if (!v) return null;
  if (/^(a|ab|abs|absent)$/i.test(v)) return 0;
  const n = Number(v);
  return Number.isNaN(n) ? null : n;
}

export const isAbsent = (v) => /^(a|ab|abs|absent)$/i.test(String(v ?? '').trim());

/** '' | 'ok' | error message */
export function checkMark(v, total) {
  const s = String(v ?? '').trim();
  if (!s) return '';
  if (isAbsent(s)) return 'ok';
  const n = Number(s);
  if (Number.isNaN(n)) return 'Numbers only (or A for absent)';
  if (n < 0 || n > total) return `0 – ${total}`;
  return 'ok';
}

export function gradeFor(pct, grades) {
  for (const g of grades) if (pct >= g.min - 1e-9) return g;
  return grades[grades.length - 1] || { grade: '', remark: '', min: 0 };
}

export function termResult(subs, marks) {
  let obt = 0, total = 0, done = 0;
  const per = {};
  for (const s of subs) {
    const raw = marks ? marks[s.name] : '';
    const v = markValue(raw);
    total += s.total;
    if (v !== null) { obt += v; done++; }
    per[s.name] = { raw: raw ?? '', v, total: s.total, pct: v === null ? null : (v * 100) / s.total };
  }
  return { obt, total, pct: total ? (obt * 100) / total : 0, complete: subs.length > 0 && done === subs.length, any: done > 0, per };
}

function rank(map) {
  const done = [...map.values()].filter((r) => r.complete).sort((a, b) => b.pct - a.pct);
  done.forEach((r, i) => {
    r.pos = i > 0 && Math.abs(done[i - 1].pct - r.pct) < 1e-9 ? done[i - 1].pos : i + 1;
    r.of = done.length;
  });
}

/**
 * All results of a class. `draft` = { sem, sid, marks } lets the entry screen
 * show the live position while the teacher is still typing.
 */
export function classResults(data, cls, draft) {
  const subs = data.subjects[cls] || [];
  const list = data.students.filter((s) => s.cls.toLowerCase() === cls.toLowerCase());
  const terms = { 1: new Map(), 2: new Map(), A: new Map() };
  for (const s of list) {
    const m1 = draft && draft.sid === s.id && draft.sem === '1' ? draft.marks : data.marks['1|' + s.id];
    const m2 = draft && draft.sid === s.id && draft.sem === '2' ? draft.marks : data.marks['2|' + s.id];
    const r1 = termResult(subs, m1), r2 = termResult(subs, m2);
    const per = {};
    for (const sub of subs) {
      const a = r1.per[sub.name].v, b = r2.per[sub.name].v;
      const v = a === null || b === null ? null : a + b;
      per[sub.name] = { v, total: sub.total * 2, pct: v === null ? null : (v * 100) / (sub.total * 2) };
    }
    const ra = { obt: r1.obt + r2.obt, total: r1.total + r2.total, complete: r1.complete && r2.complete, any: r1.any && r2.any, per };
    ra.pct = ra.total ? (ra.obt * 100) / ra.total : 0;
    terms[1].set(s.id, r1); terms[2].set(s.id, r2); terms.A.set(s.id, ra);
  }
  rank(terms[1]); rank(terms[2]); rank(terms.A);
  return { subs, list, terms };
}

export function ordinal(n) {
  const s = ['th', 'st', 'nd', 'rd'], v = n % 100;
  return n + (s[(v - 20) % 10] || s[v] || s[0]);
}

export const pct1 = (p) => (Math.round(p * 10) / 10).toFixed(1);
export const num = (n) => String(Math.round(n * 100) / 100);

/** "180/200" → { present, total, pct } */
export function parseAttendance(a) {
  const m = String(a || '').match(/^\s*(\d+)\s*\/\s*(\d+)\s*$/);
  if (!m || !Number(m[2])) return null;
  return { present: Number(m[1]), total: Number(m[2]), pct: (Number(m[1]) * 100) / Number(m[2]) };
}

/* =====================================================================
   Automatic teacher's comment — positive, specific, editable.
   ===================================================================== */

// Phrases for each trait (what we say when it is ticked).
const TRAIT_GOOD = {
  'class performance': 'performs confidently in class',
  intelligence: 'shows sharp thinking and grasps new ideas quickly',
  reading: 'reads with fluency and confidence',
  writing: 'writes neatly and expresses ideas clearly',
  'speaking confidence': 'speaks up with confidence',
  homework: 'completes homework regularly and carefully',
  leadership: 'shows natural leadership qualities',
  'art & creativity': 'brings wonderful creativity to art and activities',
  art: 'brings wonderful creativity to art and activities',
  responsibility: 'is responsible and dependable',
  responsible: 'is responsible and dependable',
  'team collaboration': 'works wonderfully as part of a team',
  discipline: 'is well-disciplined',
  punctuality: 'is always punctual',
  neatness: 'keeps work neat and well organised',
  sports: 'takes an enthusiastic part in sports',
  'extra-curricular activities': 'participates eagerly in extra-curricular activities',
  'good manners': 'is polite and respectful towards everyone',
};
// Gentle suggestions for a few important traits when they are NOT ticked.
const TRAIT_GROW = {
  reading: 'reading a little every day at home will build more fluency',
  writing: 'regular handwriting and writing practice will help a lot',
  homework: 'completing homework regularly will strengthen classroom learning',
  'speaking confidence': 'encouraging {him} to speak more in class will build confidence',
  'class performance': 'more active participation in class will help {him} shine',
  punctuality: 'arriving on time each day will help {him} make the most of every lesson',
  neatness: 'a little more care with neatness will make {his} work even better',
};

const OPEN = [
  [90, [
    '{Name} has delivered an outstanding performance this {term}, securing {pct}% with remarkable consistency.',
    'What an outstanding {term}! {Name} has achieved {pct}%, reflecting excellent understanding and hard work.',
  ]],
  [80, [
    '{Name} has had an excellent {term}, achieving {pct}% through steady effort and focus.',
    '{Name} has performed excellently this {term} with {pct}%, showing a strong grasp of the subjects.',
  ]],
  [70, [
    '{Name} has done very well this {term}, achieving {pct}% and showing good understanding across subjects.',
    'A very good {term} for {Name}, who has scored {pct}% with commendable effort.',
  ]],
  [60, [
    '{Name} has made good progress this {term}, achieving {pct}%.',
    '{Name} has worked well this {term} and achieved a good result of {pct}%.',
  ]],
  [50, [
    '{Name} has made satisfactory progress this {term} with {pct}%, and shows real potential to do even better.',
    '{Name} has achieved {pct}% this {term} and is building a steady foundation for further progress.',
  ]],
  [40, [
    '{Name} is making progress this {term} with {pct}%, and with a little more effort can achieve much more.',
    '{Name} has scored {pct}% this {term}; with regular practice {he} can move up to the next level.',
  ]],
  [0, [
    '{Name} has worked through a challenging {term}. With regular practice and support at home and school, {he} can improve significantly.',
    'This {term} has had its challenges for {Name}, but {he} has the ability to improve with steady practice and encouragement.',
  ]],
];

const CLOSE = [
  'Keep up the great work!',
  'We are proud of {his} efforts and look forward to even greater success.',
  'Well done, and best wishes for continued success.',
  'We look forward to seeing {him} grow even further next term.',
];

const CLOSE_SUPPORT = [
  'We believe in {his} ability and look forward to seeing {his} progress.',
  'With daily revision at home and steady effort, {he} will see real improvement.',
  'We are here to support {him}, and we are confident {his} hard work will pay off.',
];

function hash(str) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); }
  return Math.abs(h);
}

function joinList(items) {
  if (items.length <= 1) return items.join('');
  return items.slice(0, -1).join(', ') + ' and ' + items[items.length - 1];
}

/**
 * @param o { student, sem, res, prev, annual, subs, traits (ticked), allTraits, attendance, grade }
 */
export function generateComment(o) {
  const { student, sem, res, prev, subs } = o;
  if (!res || !res.any) return '';
  const first = student.name.split(/\s+/)[0] || student.name;
  const g = student.gender;
  const P = g === 'F' ? { he: 'she', him: 'her', his: 'her' } : g === 'M' ? { he: 'he', him: 'him', his: 'his' } : { he: first, him: first, his: first + "'s" };
  const seed = hash(student.id + '|' + sem);
  const pick = (arr, k = 0) => arr[(seed + k) % arr.length];
  const fill = (s) => s
    .replace(/\{Name\}/g, first).replace(/\{term\}/g, 'semester').replace(/\{pct\}/g, pct1(res.pct))
    .replace(/\{he\}/g, P.he).replace(/\{him\}/g, P.him).replace(/\{his\}/g, P.his);
  const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);
  const out = [];

  // 1. Opening by overall result
  const band = OPEN.find(([min]) => res.pct >= min) || OPEN[OPEN.length - 1];
  out.push(fill(pick(band[1])));

  // 2. Strongest subjects
  const scored = subs.map((s) => ({ name: s.name, pct: res.per[s.name]?.pct })).filter((x) => x.pct !== null && x.pct !== undefined);
  const best = [...scored].sort((a, b) => b.pct - a.pct).filter((x) => x.pct >= Math.max(60, res.pct - 2)).slice(0, 2);
  if (best.length && best[0].pct < 75) {
    out.push(fill(`{he} shows promising strength in ${joinList(best.map((b) => b.name))}.`).replace(/^./, (c) => c.toUpperCase()));
  } else if (best.length) {
    out.push(fill(pick([
      `{his} work in ${joinList(best.map((b) => b.name))} is particularly impressive.`,
      `${joinList(best.map((b) => b.name))} ${best.length > 1 ? 'are' : 'is'} a real strength for {him}.`,
    ], 1)).replace(/^./, (c) => c.toUpperCase()));
  }

  // 3. Good traits (up to three)
  const good = (o.traits || []).map((t) => TRAIT_GOOD[t.toLowerCase()] || `shows real strength in ${t.toLowerCase()}`);
  if (good.length) {
    const chosen = good.length > 3 ? [good[seed % good.length], good[(seed + 1) % good.length], good[(seed + 2) % good.length]] : good;
    const uniq = [...new Set(chosen)];
    const who = P.he === first ? first : cap(P.he);
    out.push(`${who} ${joinList(uniq)}.`);
  }

  // 4. Progress since the first semester (depends only on this student, so it never goes out of date)
  let suggested = false;
  if (sem === '2' && prev && prev.complete && res.complete) {
    const diff = res.pct - prev.pct;
    if (diff >= 3) out.push(fill(`It is wonderful to see an improvement of ${pct1(diff)}% since the first semester.`));
    else if (diff <= -3) { out.push(fill('With a little extra revision, {he} can soon return to {his} first-semester best.')); suggested = true; }
  }

  // 5. One gentle area to grow
  const weak = [...scored].sort((a, b) => a.pct - b.pct)[0];
  const grow = Object.keys(TRAIT_GROW).find((k) => (o.allTraits || []).some((t) => t.toLowerCase() === k) && !(o.traits || []).some((t) => t.toLowerCase() === k));
  if (suggested) { /* one suggestion is enough */ }
  else if (weak && weak.pct < 60 && weak.pct < res.pct - 5) {
    out.push(fill(`With a bit more practice in ${weak.name}, {he} can raise {his} overall result even further.`));
  } else if (grow && res.pct < 85 && (o.traits || []).length < (o.allTraits || []).length) {
    out.push(cap(fill(TRAIT_GROW[grow])) + '.');
  }

  // 6. Attendance
  const att = parseAttendance(o.attendance);
  if (att && att.pct >= 95) out.push(fill('{his} excellent attendance shows real commitment.').replace(/^./, (c) => c.toUpperCase()));
  else if (att && att.pct < 85) out.push(fill('More regular attendance will help {him} keep up the momentum.'));

  // 7. Closing (gentler for students who are still finding their feet)
  out.push(cap(fill(pick(res.pct < 50 ? CLOSE_SUPPORT : CLOSE, 2))));
  return out.join(' ').replace(/\s+/g, ' ').trim();
}

/* =====================================================================
   Everything a report card shows — used by the screen, the PDF and Word.
   ===================================================================== */
export function cardModel(data, student, sem, cr, extra) {
  const st = data.settings;
  const grades = data.grades;
  const r1 = cr.terms[1].get(student.id), r2 = cr.terms[2].get(student.id), ra = cr.terms.A.get(student.id);
  const cur = sem === '2' ? r2 : r1;
  const low = (pct) => pct !== null && pct !== undefined && pct < st.pass;
  const cell = (p) => (p.v === null ? '–' : isAbsent(p.raw) ? 'Abs' : num(p.v));
  const rows = cr.subs.map((s) => {
    const a = r1.per[s.name], b = r2.per[s.name], c = ra.per[s.name];
    const p = cur.per[s.name];
    return {
      subject: s.name, max: s.total,
      s1: cell(a), s2: cell(b),
      obt: cell(p), pct: p.pct === null ? '–' : pct1(p.pct) + '%', pctNum: p.pct,
      grade: p.pct === null ? '–' : gradeFor(p.pct, grades).grade, low: low(p.pct),
      ann: c.v === null ? '–' : num(c.v), annMax: s.total * 2,
      annPct: c.pct === null ? '–' : pct1(c.pct) + '%', annPctNum: c.pct,
      annGrade: c.pct === null ? '–' : gradeFor(c.pct, grades).grade, annLow: low(c.pct),
    };
  });
  const summary = (r) => {
    const g = r.complete ? gradeFor(r.pct, grades) : null;
    return {
      obt: num(r.obt), total: r.total, pct: r.complete ? pct1(r.pct) + '%' : '–',
      grade: g ? g.grade : '–', remark: g ? g.remark : 'Incomplete',
      pos: r.pos ? ordinal(r.pos) : '–', of: r.of || 0, complete: r.complete,
    };
  };
  const ticked = new Set((extra?.traits || []).map((t) => t.toLowerCase()));
  const att = parseAttendance(extra?.attendance);
  const cls = data.classes.find((c) => c.name.toLowerCase() === student.cls.toLowerCase());
  return {
    school: st.school, campus: st.campus, address: st.address, phone: st.phone, principal: st.principal,
    session: data.session, sem, termLabel: TERM[sem],
    student: { name: student.name, father: student.father, cls: student.cls, roll: student.roll, dob: student.dob },
    attendance: att ? `${att.present} / ${att.total} days (${Math.round(att.pct)}%)` : '–',
    rows,
    summary: summary(cur),
    annual: sem === '2' ? summary(ra) : null,
    sem1Obt: num(r1.obt),
    traits: data.traits.map((t) => ({ name: t, on: ticked.has(t.toLowerCase()) })),
    comment: extra?.comment || '',
    scale: grades.map((g, i) => ({ grade: g.grade, remark: g.remark, range: i === 0 ? `${g.min}–100` : `${g.min}–${grades[i - 1].min - 1}` })),
    classTeacher: cls?.teacher || '',
    issued: new Date().toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }),
  };
}
