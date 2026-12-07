/**
 * EMANS Report Cards — Google Apps Script backend
 * --------------------------------------------------------------
 * Paste this whole file into Extensions → Apps Script of a NEW Google Sheet
 * (not the attendance sheet), save, reload the sheet, then use the menu
 * Report Cards → 1. Set up this sheet.
 *
 * Deploy → New deployment → Web app → Execute as: Me, Who has access: Anyone.
 * Put the Web app URL in config.js of the website.
 */

const TZ = 'Asia/Karachi';

const T = {
  view: 'Result Sheet', settings: 'Settings', classes: 'Classes', subjects: 'Subjects', grades: 'Grades',
  traits: 'Traits', students: 'Students', teachers: 'Teachers', marks: 'Marks', results: 'Results',
};

const HEADERS = {
  Settings: ['Setting', 'Value'],
  Classes: ['Class', 'Order', 'Class Teacher'],
  Subjects: ['Class', 'Subject', 'Total Marks', 'Order'],
  Grades: ['Min %', 'Grade', 'Remark'],
  Traits: ['Trait', 'Show'],
  Students: ['Student ID', 'Class', 'Roll No', 'Student Name', 'Father Name', 'Gender', 'Date of Birth', 'Active'],
  Teachers: ['Name', 'Username', 'PIN', 'Role', 'Classes'],
  Marks: ['Key', 'Session', 'Semester', 'Class', 'Student ID', 'Roll No', 'Student', 'Subject', 'Obtained', 'Total', 'Updated By', 'Updated At'],
  Results: ['Key', 'Session', 'Term', 'Class', 'Student ID', 'Roll No', 'Student', 'Obtained', 'Total', 'Percentage', 'Grade', 'Position',
    'Traits', 'Attendance', 'Comment', 'Updated By', 'Updated At'],
};
const M = { key: 1, session: 2, sem: 3, cls: 4, sid: 5, roll: 6, name: 7, subject: 8, obt: 9, total: 10, by: 11, at: 12 };
const R = { key: 1, session: 2, term: 3, cls: 4, sid: 5, roll: 6, name: 7, obt: 8, total: 9, pct: 10, grade: 11, pos: 12,
  traits: 13, att: 14, comment: 15, by: 16, at: 17 };
const TERM = { 1: '1st Semester', 2: '2nd Semester', A: 'Annual (1st + 2nd)' };

const DEFAULT_TRAITS = ['Class Performance', 'Intelligence', 'Reading', 'Writing', 'Speaking Confidence', 'Homework',
  'Leadership', 'Art & Creativity', 'Responsibility', 'Team Collaboration', 'Discipline', 'Punctuality', 'Neatness',
  'Sports', 'Extra-Curricular Activities', 'Good Manners'];
const DEFAULT_GRADES = [['90', 'A+', 'Outstanding'], ['80', 'A', 'Excellent'], ['70', 'B', 'Very Good'], ['60', 'C', 'Good'],
  ['50', 'D', 'Satisfactory'], ['40', 'E', 'Fair'], ['0', 'F', 'Needs Improvement']];
const DEFAULT_SUBJECTS = ['English', 'Urdu', 'Mathematics', 'General Science', 'Islamiat', 'Social Studies', 'Computer Studies'];

/* =====================================================================
   Menu & one-time setup
   ===================================================================== */

function onOpen() {
  SpreadsheetApp.getUi()
    .createMenu('Report Cards')
    .addItem('1. Set up this sheet', 'setup')
    .addItem('Open / refresh Result Sheet', 'refreshView')
    .addItem('Recalculate all results', 'recalcAll')
    .addToUi();
}

function currentSessionGuess() {
  const d = new Date();
  const y = d.getFullYear();
  return d.getMonth() >= 2 ? y + '-' + (y + 1) : (y - 1) + '-' + y; // new session from March
}

function setup() {
  const ss = SpreadsheetApp.getActive();
  Object.keys(HEADERS).forEach(function (name) {
    let sh = ss.getSheetByName(name);
    if (!sh) sh = ss.insertSheet(name);
    ensureSize(sh, 1005, HEADERS[name].length);
    sh.getRange(1, 1, 1000, HEADERS[name].length).setNumberFormat('@');
    if (sh.getLastRow() === 0) sh.getRange(1, 1, 1, HEADERS[name].length).setValues([HEADERS[name]]);
    sh.getRange(1, 1, 1, HEADERS[name].length).setFontWeight('bold').setBackground('#211E5E').setFontColor('#FFFFFF');
    sh.setFrozenRows(1);
  });
  const fill = function (name, rows) {
    const sh = ss.getSheetByName(name);
    if (sh.getLastRow() > 1) return;
    sh.getRange(2, 1, rows.length, rows[0].length).setValues(rows);
  };
  fill(T.settings, [
    ['School Name', 'EMANS Educational System'],
    ['Campus', ''],
    ['Address', ''],
    ['Phone', '0332-3438709'],
    ['Current Session', currentSessionGuess()],
    ['Principal Name', ''],
    ['Pass Percentage', '40'],
  ]);
  fill(T.classes, [['7', '1', '']]);
  fill(T.subjects, DEFAULT_SUBJECTS.map(function (s, i) { return ['All', s, '100', String(i + 1)]; }));
  fill(T.grades, DEFAULT_GRADES);
  fill(T.traits, DEFAULT_TRAITS.map(function (t) { return [t, 'yes']; }));
  fill(T.teachers, [['Principal', 'admin', '123456', 'admin', 'all']]);
  fill(T.students, [['', '7', '1', 'Sample Student', 'Sample Father', 'M', '', 'yes']]);
  ensureStudentIds();

  // widths for comfortable editing
  const w = {
    Settings: [180, 320], Classes: [120, 70, 180], Subjects: [120, 200, 100, 70], Grades: [80, 80, 180], Traits: [240, 70],
    Students: [90, 80, 70, 200, 200, 70, 110, 70], Teachers: [160, 120, 80, 90, 200],
    Marks: [230, 90, 110, 70, 80, 60, 180, 160, 80, 60, 120, 150],
    Results: [200, 90, 150, 70, 80, 60, 180, 80, 70, 90, 60, 70, 300, 90, 420, 120, 150],
  };
  Object.keys(w).forEach(function (n) { w[n].forEach(function (px, i) { ss.getSheetByName(n).setColumnWidth(i + 1, px); }); });
  ss.getSheetByName(T.results).getRange(2, R.comment, 1000, 1).setWrap(true);

  clearCache();
  refreshView();
  const s1 = ss.getSheetByName('Sheet1');
  if (s1 && s1.getLastRow() === 0 && ss.getSheets().length > 1) ss.deleteSheet(s1);
  try {
    SpreadsheetApp.getUi().alert('Report Cards sheet is ready ✓\n\nFill in Settings, Classes, Subjects, Students and Teachers.\n' +
      'Default login: admin / 123456 (change the PIN in the Teachers tab).');
  } catch (e) { /* not run from the menu */ }
}

/* =====================================================================
   Web API
   ===================================================================== */

function doGet() {
  return ContentService.createTextOutput('EMANS Report Cards API is running ✓');
}

function doPost(e) {
  let out;
  clearCache();
  try {
    const req = JSON.parse(e.postData.contents || '{}');
    out = route(req);
  } catch (err) {
    out = { error: String(err && err.message ? err.message : err) };
  }
  return ContentService.createTextOutput(JSON.stringify(out)).setMimeType(ContentService.MimeType.JSON);
}

function route(req) {
  const user = auth(req.username, req.pin);
  switch (req.action) {
    case 'data': return bootstrap(user, req.session);
    case 'save': return saveStudent(user, req);
    default: throw new Error('Unknown action');
  }
}

function withLock(fn) {
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(30000)) throw new Error('BUSY: The system is busy. Please try again in a few seconds.');
  try { return fn(); } finally { lock.releaseLock(); }
}

/* per-request cache */
const CACHE = {};
function cached(key, fn) { if (!(key in CACHE)) CACHE[key] = fn(); return CACHE[key]; }
function clearCache(prefix) { Object.keys(CACHE).forEach(function (k) { if (!prefix || k.indexOf(prefix) === 0) delete CACHE[k]; }); }

/* =====================================================================
   Reading the sheet
   ===================================================================== */

function readTable(name) {
  return cached('table:' + name, function () {
    const sh = SpreadsheetApp.getActive().getSheetByName(name);
    if (!sh) throw new Error('Tab "' + name + '" is missing. Open the sheet and run Report Cards → Set up this sheet.');
    const n = sh.getLastRow() - 1;
    if (n < 1) return [];
    return sh.getRange(2, 1, n, HEADERS[name].length).getDisplayValues();
  });
}

function settings() {
  return cached('settings', function () {
    const map = {};
    readTable(T.settings).forEach(function (r) { map[String(r[0]).trim().toLowerCase()] = String(r[1]).trim(); });
    return {
      school: map['school name'] || 'EMANS Educational System',
      campus: map['campus'] || '',
      address: map['address'] || '',
      phone: map['phone'] || '',
      session: map['current session'] || currentSessionGuess(),
      principal: map['principal name'] || '',
      pass: Number(map['pass percentage']) || 40,
    };
  });
}

function auth(username, pin) {
  username = String(username || '').trim().toLowerCase();
  pin = String(pin || '').trim();
  if (!username || !pin) throw new Error('Please enter your username and PIN.');
  const row = readTable(T.teachers).filter(function (r) { return String(r[1]).trim().toLowerCase() === username; })[0];
  if (!row || String(row[2]).trim() !== pin) throw new Error('Wrong username or PIN.');
  const role = String(row[3]).trim().toLowerCase() === 'admin' ? 'admin' : 'teacher';
  const classes = String(row[4]).split(',').map(function (c) { return c.trim().toLowerCase(); }).filter(String);
  return { name: String(row[0]).trim() || username, username: username, role: role, classes: classes };
}

function allClasses() {
  return cached('classes', function () {
    return readTable(T.classes)
      .map(function (r, i) { return { name: String(r[0]).trim(), order: Number(r[1]) || 1000 + i, teacher: String(r[2]).trim() }; })
      .filter(function (c) { return c.name; })
      .sort(function (a, b) { return a.order - b.order || a.name.localeCompare(b.name); });
  });
}

function userClasses(user) {
  return allClasses().filter(function (c) {
    return user.role === 'admin' || user.classes.indexOf('all') >= 0 || user.classes.indexOf(c.name.toLowerCase()) >= 0;
  });
}

function checkClass(user, cls) {
  const c = userClasses(user).filter(function (x) { return x.name.toLowerCase() === String(cls).trim().toLowerCase(); })[0];
  if (!c) throw new Error('You do not have access to class ' + cls + '.');
  return c.name;
}

/** Subjects of a class: its own rows, or the "All" rows when it has none. */
function subjectsFor(cls) {
  return cached('subjects:' + cls.toLowerCase(), function () {
    const rows = readTable(T.subjects).map(function (r, i) {
      return { cls: String(r[0]).trim(), name: String(r[1]).trim(), total: Number(r[2]) || 100, order: Number(r[3]) || 1000 + i };
    }).filter(function (s) { return s.name; });
    let own = rows.filter(function (s) { return s.cls.toLowerCase() === cls.toLowerCase(); });
    if (!own.length) own = rows.filter(function (s) { return !s.cls || s.cls.toLowerCase() === 'all'; });
    own.sort(function (a, b) { return a.order - b.order; });
    return own.map(function (s) { return { name: s.name, total: s.total }; });
  });
}

function grades() {
  return cached('grades', function () {
    const g = readTable(T.grades).map(function (r) { return { min: Number(r[0]) || 0, grade: String(r[1]).trim(), remark: String(r[2]).trim() }; })
      .filter(function (x) { return x.grade; }).sort(function (a, b) { return b.min - a.min; });
    return g.length ? g : DEFAULT_GRADES.map(function (r) { return { min: Number(r[0]), grade: r[1], remark: r[2] }; });
  });
}

function gradeFor(pct) {
  const g = grades();
  for (let i = 0; i < g.length; i++) if (pct >= g[i].min - 1e-9) return g[i];
  return g[g.length - 1];
}

function traits() {
  return readTable(T.traits).filter(function (r) { return String(r[0]).trim() && !/^(no|n|hide|false)$/i.test(String(r[1]).trim()); })
    .map(function (r) { return String(r[0]).trim(); });
}

function ensureStudentIds() {
  const sh = SpreadsheetApp.getActive().getSheetByName(T.students);
  const n = sh.getLastRow() - 1;
  if (n < 1) return;
  const ids = sh.getRange(2, 1, n, 4).getDisplayValues();
  let max = 0;
  ids.forEach(function (r) { const m = String(r[0]).match(/^S(\d+)$/); if (m) max = Math.max(max, Number(m[1])); });
  let changed = false;
  const out = ids.map(function (r) {
    if (!String(r[0]).trim() && String(r[3]).trim()) { changed = true; return ['S' + (++max)]; }
    return [r[0]];
  });
  if (changed) { sh.getRange(2, 1, n, 1).setNumberFormat('@').setValues(out); clearCache('table:' + T.students); }
}

function students() {
  return cached('students', function () {
    ensureStudentIds();
    return readTable(T.students).map(function (r) {
      return {
        id: String(r[0]).trim(), cls: String(r[1]).trim(), roll: String(r[2]).trim(), name: String(r[3]).trim(),
        father: String(r[4]).trim(), gender: String(r[5]).trim().toUpperCase().charAt(0), dob: String(r[6]).trim(),
        active: !/^(no|n|left|false|0)$/i.test(String(r[7]).trim()),
      };
    }).filter(function (s) { return s.id && s.name; });
  });
}

function rollSort(a, b) {
  const na = parseFloat(a.roll), nb = parseFloat(b.roll);
  if (!isNaN(na) && !isNaN(nb) && na !== nb) return na - nb;
  return String(a.roll).localeCompare(String(b.roll)) || a.name.localeCompare(b.name);
}

/** Marks of one session → { '1|S4': { English: '78', ... } } (with sheet row numbers). */
function marksIndex(session) {
  return cached('marks:' + session, function () {
    const idx = {};
    readTable(T.marks).forEach(function (r, i) {
      if (String(r[M.session - 1]).trim() !== session) return;
      const sem = String(r[M.sem - 1]).indexOf('2') === 0 ? '2' : '1';
      const k = sem + '|' + String(r[M.sid - 1]).trim();
      (idx[k] = idx[k] || {})[String(r[M.subject - 1]).trim()] = { v: String(r[M.obt - 1]).trim(), row: i + 2 };
    });
    return idx;
  });
}

function resultsIndex() {
  return cached('results', function () {
    const idx = {};
    readTable(T.results).forEach(function (r, i) { if (r[0]) idx[String(r[0]).trim()] = { r: r, row: i + 2 }; });
    return idx;
  });
}

function sessionsList() {
  const set = {};
  set[settings().session] = true;
  readTable(T.marks).forEach(function (r) { const s = String(r[M.session - 1]).trim(); if (s) set[s] = true; });
  return Object.keys(set).sort().reverse();
}

/* =====================================================================
   Results maths (same rules as the website)
   ===================================================================== */

function markValue(v) {
  v = String(v == null ? '' : v).trim();
  if (!v) return null;
  if (/^(a|ab|abs|absent)$/i.test(v)) return 0;
  const n = Number(v);
  return isNaN(n) ? null : n;
}

/** Totals for one student and term. */
function termResult(subs, marks) {
  let obt = 0, total = 0, done = 0;
  subs.forEach(function (s) {
    const m = marks && marks[s.name];
    const v = m ? markValue(m.v) : null;
    total += s.total;
    if (v !== null) { obt += v; done++; }
  });
  const complete = subs.length > 0 && done === subs.length;
  return { obt: obt, total: total, pct: total ? obt * 100 / total : 0, complete: complete, any: done > 0 };
}

/** Standard competition ranking: 1, 2, 2, 4 … */
function rank(list) {
  const done = list.filter(function (x) { return x.res.complete; }).sort(function (a, b) { return b.res.pct - a.res.pct; });
  done.forEach(function (x, i) {
    x.res.pos = (i > 0 && Math.abs(done[i - 1].res.pct - x.res.pct) < 1e-9) ? done[i - 1].res.pos : i + 1;
    x.res.of = done.length;
  });
}

function classResults(session, cls) {
  const subs = subjectsFor(cls);
  const idx = marksIndex(session);
  const list = students().filter(function (s) {
    return s.cls.toLowerCase() === cls.toLowerCase() && (s.active || idx['1|' + s.id] || idx['2|' + s.id]);
  }).sort(rollSort);
  const terms = { 1: [], 2: [], A: [] };
  list.forEach(function (s) {
    const r1 = termResult(subs, idx['1|' + s.id]);
    const r2 = termResult(subs, idx['2|' + s.id]);
    const ra = { obt: r1.obt + r2.obt, total: r1.total + r2.total, complete: r1.complete && r2.complete, any: r1.any && r2.any };
    ra.pct = ra.total ? ra.obt * 100 / ra.total : 0;
    terms[1].push({ s: s, res: r1 });
    terms[2].push({ s: s, res: r2 });
    terms.A.push({ s: s, res: ra });
  });
  rank(terms[1]); rank(terms[2]); rank(terms.A);
  return { subs: subs, list: list, terms: terms, idx: idx };
}

function ordinal(n) {
  const s = ['th', 'st', 'nd', 'rd'], v = n % 100;
  return n + (s[(v - 20) % 10] || s[v] || s[0]);
}

function pct1(p) { return (Math.round(p * 10) / 10).toFixed(1); }

/* =====================================================================
   Data for the website
   ===================================================================== */

function bootstrap(user, session) {
  const st = settings();
  session = String(session || '').trim() || st.session;
  const classes = userClasses(user);
  const allowed = {};
  classes.forEach(function (c) { allowed[c.name.toLowerCase()] = true; });
  const idx = marksIndex(session);
  const ridx = resultsIndex();

  const list = students().filter(function (s) {
    return allowed[s.cls.toLowerCase()] && (s.active || idx['1|' + s.id] || idx['2|' + s.id]);
  }).sort(rollSort);

  const marks = {}, extra = {};
  list.forEach(function (s) {
    ['1', '2'].forEach(function (sem) {
      const k = sem + '|' + s.id;
      if (idx[k]) {
        marks[k] = {};
        Object.keys(idx[k]).forEach(function (sub) { marks[k][sub] = idx[k][sub].v; });
      }
      const rr = ridx[session + '|' + sem + '|' + s.id];
      if (rr) {
        extra[k] = {
          traits: String(rr.r[R.traits - 1]).split(',').map(function (x) { return x.trim(); }).filter(String),
          attendance: String(rr.r[R.att - 1]).trim(),
          comment: String(rr.r[R.comment - 1]),
        };
      }
    });
  });

  const subjects = {};
  classes.forEach(function (c) { subjects[c.name] = subjectsFor(c.name); });

  return {
    user: { name: user.name, username: user.username, role: user.role },
    settings: st,
    session: session,
    sessions: sessionsList(),
    classes: classes.map(function (c) { return { name: c.name, teacher: c.teacher }; }),
    subjects: subjects,
    grades: grades(),
    traits: traits(),
    students: list.map(function (s) {
      return { id: s.id, cls: s.cls, roll: s.roll, name: s.name, father: s.father, gender: s.gender, dob: s.dob, active: s.active };
    }),
    marks: marks,
    extra: extra,
  };
}

/* =====================================================================
   Saving one student's marks
   ===================================================================== */

function saveStudent(user, req) {
  const session = String(req.session || '').trim() || settings().session;
  const sem = String(req.sem) === '2' ? '2' : '1';
  const cls = checkClass(user, req.cls);
  const s = students().filter(function (x) { return x.id === String(req.sid); })[0];
  if (!s || s.cls.toLowerCase() !== cls.toLowerCase()) throw new Error('Student not found in class ' + cls + '. Please refresh.');
  const subs = subjectsFor(cls);
  const marks = req.marks || {};
  subs.forEach(function (sub) {
    const raw = String(marks[sub.name] == null ? '' : marks[sub.name]).trim();
    if (!raw) return;
    const v = markValue(raw);
    if (v === null || v < 0 || v > sub.total) throw new Error(sub.name + ': marks must be between 0 and ' + sub.total + ' (or A for absent).');
  });
  const traitList = (req.traits || []).map(String).join(', ');
  const att = String(req.attendance || '').trim();
  const comment = String(req.comment || '').trim();
  const stamp = now();

  withLock(function () {
    clearCache('table:'); clearCache('marks'); clearCache('results');
    writeMarks(session, sem, cls, s, subs, marks, user.name, stamp);
    clearCache('table:' + T.marks); clearCache('marks');
    writeResults(session, cls, { sid: s.id, sem: sem, traits: traitList, att: att, comment: comment, by: user.name, at: stamp });
  });

  try { refreshViewIf(session, cls); } catch (e) { /* the view is only a convenience */ }
  return { ok: true, savedAt: stamp };
}

function writeMarks(session, sem, cls, s, subs, marks, by, stamp) {
  const sh = SpreadsheetApp.getActive().getSheetByName(T.marks);
  const existing = marksIndex(session)[sem + '|' + s.id] || {};
  const semName = TERM[sem];
  const updates = [], appends = [];
  subs.forEach(function (sub) {
    const raw = String(marks[sub.name] == null ? '' : marks[sub.name]).trim();
    const v = /^(a|ab|abs|absent)$/i.test(raw) ? 'A' : raw;
    const row = [session + '|' + sem + '|' + s.id + '|' + sub.name, session, semName, cls, s.id, s.roll, s.name, sub.name, v, String(sub.total), by, stamp];
    const ex = existing[sub.name];
    if (ex) { if (ex.v !== v) updates.push({ row: ex.row, values: row }); }
    else if (v !== '') appends.push(row);
  });
  writeRuns(sh, updates, HEADERS.Marks.length);
  if (appends.length) {
    const start = sh.getLastRow() + 1;
    ensureSize(sh, start + appends.length, HEADERS.Marks.length);
    sh.getRange(start, 1, appends.length, HEADERS.Marks.length).setNumberFormat('@').setValues(appends);
  }
}

/** Recomputes the whole class (positions change for everybody) and writes only rows that changed. */
function writeResults(session, cls, saved) {
  const sh = SpreadsheetApp.getActive().getSheetByName(T.results);
  const cr = classResults(session, cls);
  const ridx = resultsIndex();
  const updates = [], appends = [];
  ['1', '2', 'A'].forEach(function (term) {
    cr.terms[term].forEach(function (x) {
      const key = session + '|' + term + '|' + x.s.id;
      const old = ridx[key];
      const res = x.res;
      if (!res.any && !old) return;
      const isSaved = saved.sid === x.s.id && saved.sem === term;
      const g = res.complete ? gradeFor(res.pct) : null;
      const row = [
        key, session, TERM[term], cls, x.s.id, x.s.roll, x.s.name,
        fmtNum(res.obt), String(res.total), res.complete ? pct1(res.pct) + '%' : 'incomplete',
        g ? g.grade : '', res.pos ? ordinal(res.pos) + ' of ' + res.of : '',
        isSaved ? saved.traits : old ? old.r[R.traits - 1] : '',
        isSaved ? saved.att : old ? old.r[R.att - 1] : '',
        isSaved ? saved.comment : old ? old.r[R.comment - 1] : '',
        isSaved ? saved.by : old ? old.r[R.by - 1] : '',
        isSaved ? saved.at : old ? old.r[R.at - 1] : '',
      ];
      if (old) {
        if (row.join('\u0001') !== old.r.map(String).join('\u0001')) updates.push({ row: old.row, values: row });
      } else appends.push(row);
    });
  });
  writeRuns(sh, updates, HEADERS.Results.length);
  if (appends.length) {
    const start = sh.getLastRow() + 1;
    ensureSize(sh, start + appends.length, HEADERS.Results.length);
    sh.getRange(start, 1, appends.length, HEADERS.Results.length).setNumberFormat('@').setValues(appends);
  }
  clearCache('results'); clearCache('table:' + T.results);
}

/** Writes changed rows, grouping neighbours into one call each. */
function writeRuns(sh, updates, cols) {
  updates.sort(function (a, b) { return a.row - b.row; });
  let i = 0;
  while (i < updates.length) {
    let j = i;
    while (j + 1 < updates.length && updates[j + 1].row === updates[j].row + 1) j++;
    const block = updates.slice(i, j + 1).map(function (u) { return u.values; });
    sh.getRange(updates[i].row, 1, block.length, cols).setNumberFormat('@').setValues(block);
    i = j + 1;
  }
}

function fmtNum(n) { return String(Math.round(n * 100) / 100); }

/** Menu: rebuild every row of the Results tab from the Marks tab (after changing totals or grades). */
function recalcAll() {
  clearCache();
  const combos = {};
  readTable(T.marks).forEach(function (r) {
    const session = String(r[M.session - 1]).trim(), cls = String(r[M.cls - 1]).trim();
    if (session && cls) combos[session + '\u0001' + cls] = [session, cls];
  });
  Object.keys(combos).forEach(function (k) { writeResults(combos[k][0], combos[k][1], {}); });
  refreshView();
}

/* =====================================================================
   "Result Sheet" tab — pick Session, Class and Term from dropdowns
   ===================================================================== */

const V0 = 5; // first row of the table

function termLabels() { return [TERM[1], TERM[2], TERM.A]; }

function ensureView() {
  const ss = SpreadsheetApp.getActive();
  let sh = ss.getSheetByName(T.view);
  const classes = allClasses().map(function (c) { return c.name; });
  const sessions = sessionsList();
  if (!sh) {
    sh = ss.insertSheet(T.view);
    ensureSize(sh, 1005, 30);
    sh.getRange(1, 1, 3, 1).setValues([['Session'], ['Class'], ['Term']]).setFontWeight('bold');
    sh.getRange(1, 2, 3, 1).setNumberFormat('@').setValues([[sessions[0]], [classes[0] || ''], [TERM[1]]]);
    sh.getRange(1, 3).setValue('◀ pick session, class and term — the result sheet below updates by itself').setFontColor('#667085');
    ss.setActiveSheet(sh);
    ss.moveActiveSheet(1);
  }
  sh.getRange(1, 2, 3, 1).setNumberFormat('@').setFontWeight('bold').setBackground('#FFF8DB');
  sh.getRange(1, 2).setDataValidation(SpreadsheetApp.newDataValidation().requireValueInList(sessions, true).build());
  if (classes.length) sh.getRange(2, 2).setDataValidation(SpreadsheetApp.newDataValidation().requireValueInList(classes, true).build());
  sh.getRange(3, 2).setDataValidation(SpreadsheetApp.newDataValidation().requireValueInList(termLabels(), true).build());
  return sh;
}

function viewSelection(sh) {
  const v = sh.getRange(1, 2, 3, 1).getDisplayValues();
  const label = String(v[2][0]).trim();
  const term = label.indexOf('2nd') === 0 ? '2' : label.indexOf('Annual') === 0 ? 'A' : '1';
  return { session: String(v[0][0]).trim() || settings().session, cls: String(v[1][0]).trim(), term: term };
}

function refreshView() {
  clearCache();
  const sh = ensureView();
  renderView(sh, viewSelection(sh));
}

function refreshViewIf(session, cls) {
  const sh = ensureView();
  const sel = viewSelection(sh);
  if (sel.session === session && sel.cls.toLowerCase() === cls.toLowerCase()) renderView(sh, sel);
}

function renderView(sh, sel) {
  const maxR = sh.getMaxRows(), maxC = sh.getMaxColumns();
  sh.getRange(V0, 1, maxR - V0 + 1, maxC).clear();
  if (!sel.cls) { sh.getRange(V0, 1).setValue('Add your classes in the Classes tab first.'); return; }
  const cr = classResults(sel.session, sel.cls);
  const st = settings();
  const idx = cr.idx;
  const head = ['Position', 'Roll No', 'Student'];
  cr.subs.forEach(function (s) { head.push(s.name + ' (' + (sel.term === 'A' ? s.total * 2 : s.total) + ')'); });
  head.push('Obtained', 'Total', 'Percentage', 'Grade');
  const cols = head.length;
  const out = [[st.school + ' — Class ' + sel.cls + ' — ' + TERM[sel.term] + ' — Session ' + sel.session], head];
  cr.terms[sel.term].forEach(function (x) {
    const row = [x.res.pos ? ordinal(x.res.pos) : '', x.s.roll, x.s.name + (x.s.active ? '' : ' (left)')];
    cr.subs.forEach(function (sub) {
      if (sel.term === 'A') {
        const a = idx['1|' + x.s.id] && idx['1|' + x.s.id][sub.name], b = idx['2|' + x.s.id] && idx['2|' + x.s.id][sub.name];
        const va = a ? markValue(a.v) : null, vb = b ? markValue(b.v) : null;
        row.push(va === null || vb === null ? '' : fmtNum(va + vb));
      } else {
        const m = idx[sel.term + '|' + x.s.id] && idx[sel.term + '|' + x.s.id][sub.name];
        row.push(m ? m.v : '');
      }
    });
    const g = x.res.complete ? gradeFor(x.res.pct) : null;
    row.push(x.res.any ? fmtNum(x.res.obt) : '', String(x.res.total), x.res.complete ? pct1(x.res.pct) + '%' : (x.res.any ? 'incomplete' : ''), g ? g.grade : '');
    out.push(row);
  });
  out.push(['']);
  out.push(['Last updated: ' + niceStamp(now()) + '   ·   A = absent (counted as 0)   ·   Positions only count students with all subjects entered']);
  const data = out.map(function (r) { const x = r.slice(0, cols); while (x.length < cols) x.push(''); return x; });
  ensureSize(sh, V0 + data.length + 10, cols);
  sh.getRange(V0, 1, data.length, cols).setNumberFormat('@').setValues(data);
  sh.getRange(V0, 1).setFontWeight('bold').setFontSize(12);
  sh.getRange(V0 + 1, 1, 1, cols).setFontWeight('bold').setBackground('#211E5E').setFontColor('#FFFFFF').setWrap(true);
  sh.getRange(V0 + 2, 1, Math.max(1, data.length - 3), 1).setFontWeight('bold').setFontColor('#A01D22');
  sh.getRange(V0 + 2, 4, Math.max(1, data.length - 3), cols - 3).setHorizontalAlignment('center');
  sh.setFrozenRows(V0 + 1);
  sh.setColumnWidth(1, 75); sh.setColumnWidth(2, 65); sh.setColumnWidth(3, 200);
  sh.setColumnWidths(4, cols - 3, 95);
}

/** Runs by itself when the Session / Class / Term dropdown changes. */
function onEdit(e) {
  if (!e || !e.range) return;
  const sh = e.range.getSheet();
  if (sh.getName() !== T.view || e.range.getRow() > 3 || e.range.getColumn() > 2) return;
  try { clearCache(); renderView(sh, viewSelection(sh)); }
  catch (err) { sh.getRange(V0, 1).setValue('Could not show this result sheet: ' + (err && err.message ? err.message : err)); }
}

/* =====================================================================
   Small helpers
   ===================================================================== */

function ensureSize(sh, rows, cols) {
  const mr = sh.getMaxRows(), mc = sh.getMaxColumns();
  if (mr < rows) sh.insertRowsAfter(mr, rows - mr);
  if (mc < cols) sh.insertColumnsAfter(mc, cols - mc);
}

function now() { return Utilities.formatDate(new Date(), TZ, 'yyyy-MM-dd HH:mm:ss'); }

function niceStamp(s) {
  const m = String(s).match(/^(\d{4})-(\d{2})-(\d{2}) (\d{2}):(\d{2})/);
  if (!m) return s;
  let h = Number(m[4]);
  const ap = h >= 12 ? 'PM' : 'AM';
  h = h % 12 || 12;
  return m[3] + '-' + m[2] + '-' + m[1] + ' ' + (h < 10 ? '0' : '') + h + ':' + m[5] + ' ' + ap;
}
