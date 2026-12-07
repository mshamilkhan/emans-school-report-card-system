// Tiny global store (no extra libraries) + API calls + background save queue.
import { useSyncExternalStore } from 'react';

const CFG = window.APP_CONFIG || {};
const LS = {
  get(k, d) { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch { return d; } },
  set(k, v) { try { v == null ? localStorage.removeItem(k) : localStorage.setItem(k, JSON.stringify(v)); } catch { /* storage full */ } },
};

let state = {
  auth: LS.get('rc-auth', null),          // { username, pin }
  sem: LS.get('rc-sem', '1'),             // '1' | '2'
  session: LS.get('rc-session', ''),      // '2026-2027' ('' = current)
  data: null,
  loading: false,
  error: '',
  queue: LS.get('rc-queue', []),          // saves waiting to reach Google
  failed: '',
  toast: null,
};
const subs = new Set();
function set(patch) {
  state = { ...state, ...patch };
  subs.forEach((f) => f());
}
export const getState = () => state;
export function useStore(sel) {
  return useSyncExternalStore((f) => { subs.add(f); return () => subs.delete(f); }, () => sel(state));
}

/* ---------------- API ---------------- */
async function call(body, attempt = 0) {
  if (!CFG.apiUrl || CFG.apiUrl.indexOf('PASTE_') === 0) throw new Error('Not connected yet. Put your Web app URL in config.js.');
  let res;
  try {
    const r = await fetch(CFG.apiUrl, { method: 'POST', body: JSON.stringify(body) });
    if (!r.ok) throw new Error('Server error (' + r.status + ')');
    res = await r.json();
  } catch (e) {
    if (attempt < 2) { await sleep(1200 * (attempt + 1)); return call(body, attempt + 1); }
    throw new Error(/Server error/.test(e.message) ? e.message : 'No internet connection.');
  }
  if (res && res.error) {
    if (/^BUSY|Lock timeout|too many/i.test(res.error) && attempt < 3) { await sleep(1500 * (attempt + 1)); return call(body, attempt + 1); }
    const err = new Error(res.error.replace(/^BUSY:\s*/, ''));
    err.auth = /Wrong username or PIN|enter your username/.test(res.error);
    throw err;
  }
  return res;
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/* ---------------- data ---------------- */
const cacheKey = (auth, session) => 'rc-data-' + (auth ? auth.username : '') + '-' + (session || 'current');

function withQueue(data) {
  // re-apply saves that have not reached Google yet, so nothing typed is ever lost
  if (!data) return data;
  const marks = { ...data.marks }, extra = { ...data.extra };
  state.queue.filter((q) => q.session === data.session).forEach((q) => {
    marks[q.sem + '|' + q.sid] = q.marks;
    extra[q.sem + '|' + q.sid] = { traits: q.traits, attendance: q.attendance, comment: q.comment };
  });
  return { ...data, marks, extra };
}

export async function login(username, pin) {
  const auth = { username: username.trim().toLowerCase(), pin: pin.trim() };
  const data = await call({ action: 'data', ...auth, session: '' });
  LS.set('rc-auth', auth);
  LS.set('rc-session', '');
  LS.set(cacheKey(auth, ''), data);
  set({ auth, data: withQueue(data), session: '', error: '' });
}

export function logout() {
  LS.set('rc-auth', null);
  set({ auth: null, data: null });
}

/** Shows cached data instantly, then refreshes from Google in the background. */
export async function load(force) {
  const { auth, session } = state;
  if (!auth) return;
  const cached = LS.get(cacheKey(auth, session), null);
  if (cached && !state.data) set({ data: withQueue(cached) });
  if (state.loading && !force) return;
  set({ loading: true, error: '' });
  try {
    const data = await call({ action: 'data', ...auth, session });
    LS.set(cacheKey(auth, session), data);
    set({ data: withQueue(data), loading: false });
  } catch (e) {
    if (e.auth) { logout(); set({ loading: false, error: e.message }); return; }
    set({ loading: false, error: state.data ? '' : e.message });
    if (state.data) toast('Could not refresh: ' + e.message, 'warn');
  }
}

export function setSem(sem) { LS.set('rc-sem', sem); set({ sem }); }
export function setSession(session) {
  LS.set('rc-session', session);
  set({ session, data: null });
  load(true);
}

/* ---------------- saving (optimistic + queue) ---------------- */
export function saveStudent(item) {
  const q = { ...item, session: state.data.session, id: Date.now() + Math.random() };
  const k = q.sem + '|' + q.sid;
  const data = {
    ...state.data,
    marks: { ...state.data.marks, [k]: q.marks },
    extra: { ...state.data.extra, [k]: { traits: q.traits, attendance: q.attendance, comment: q.comment } },
  };
  // a newer save of the same student replaces an older one still waiting
  const queue = state.queue.filter((x) => !(x.session === q.session && x.sem === q.sem && x.sid === q.sid)).concat(q);
  LS.set('rc-queue', queue);
  LS.set(cacheKey(state.auth, state.session), { ...data, marks: data.marks, extra: data.extra });
  set({ data, queue, failed: '' });
  pump();
}

let pumping = false;
export async function pump() {
  if (pumping || !state.auth) return;
  pumping = true;
  try {
    while (state.queue.length) {
      const q = state.queue[0];
      try {
        await call({ action: 'save', ...state.auth, session: q.session, sem: q.sem, cls: q.cls, sid: q.sid,
          marks: q.marks, traits: q.traits, attendance: q.attendance, comment: q.comment });
        const queue = state.queue.filter((x) => x.id !== q.id);
        LS.set('rc-queue', queue);
        set({ queue });
      } catch (e) {
        if (e.message === 'No internet connection.') { set({ failed: 'offline' }); break; }
        // a real problem with this save (e.g. marks out of range): drop it and tell the teacher
        const queue = state.queue.filter((x) => x.id !== q.id);
        LS.set('rc-queue', queue);
        set({ queue, failed: q.name + ': ' + e.message });
        toast('Not saved — ' + q.name + ': ' + e.message, 'error', 8000);
        if (e.auth) { logout(); break; }
        load(true);
      }
    }
  } finally { pumping = false; }
}
window.addEventListener('online', () => pump());
setInterval(() => { if (state.queue.length) pump(); }, 20000);

/* ---------------- toast ---------------- */
let toastTimer;
export function toast(text, kind = 'ok', ms = 2600) {
  clearTimeout(toastTimer);
  set({ toast: { text, kind, id: Date.now() } });
  toastTimer = setTimeout(() => set({ toast: null }), ms);
}
