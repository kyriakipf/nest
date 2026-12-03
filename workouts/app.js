/* Nest Workouts: your weekly routine that slowly gets harder, plus levels, badges and a monthly duel. */
(() => {
'use strict';
const CFG = window.NEST_CONFIG;
const sb = window.supabase.createClient(CFG.url, CFG.key);
const I = Object.assign({}, window.NEST_ICONS, {
  dumbbell: 'M20.57 14.86 22 13.43 20.57 12 17 15.57 8.43 7 12 3.43 10.57 2 9.14 3.43 7.71 2 5.57 4.14 4.14 2.71 2.71 4.14l1.43 1.43L2 7.71l1.43 1.43L2 10.57 3.43 12 7 8.43 15.57 17 12 20.57 13.43 22l1.43-1.43L16.29 22l2.14-2.14 1.43 1.43 1.43-1.43-1.43-1.43L22 16.29z',
  run: 'M13.5 5.5c1.09 0 2-.91 2-2s-.91-2-2-2-2 .91-2 2 .91 2 2 2M9.89 19.38l1-4.38L13 17v6h2v-7.5l-2.11-2 .61-3A7.3 7.3 0 0 0 19 13v-2c-1.91 0-3.5-1-4.31-2.42l-1-1.58c-.4-.62-1-1-1.69-1-.31 0-.5.08-.81.08L6 8.28V13h2V9.58l1.79-.7L8.19 17l-4.9-1-.4 2z',
  timer: 'M12 20a7 7 0 0 1-7-7 7 7 0 0 1 7-7 7 7 0 0 1 7 7 7 7 0 0 1-7 7m7.03-12.61 1.42-1.42c-.45-.51-.9-.97-1.41-1.41L17.62 5c-1.55-1.26-3.5-2-5.62-2a9 9 0 0 0-9 9 9 9 0 0 0 9 9c5 0 9-4.03 9-9 0-2.12-.74-4.07-1.97-5.61M11 14h2V8h-2m4-7H9v2h6z',
  up: 'M13 20h-2V8l-5.5 5.5-1.42-1.42L12 4.16l7.92 7.92-1.42 1.42L13 8z',
  fire: 'M17.66 11.2c-.23-.3-.51-.56-.77-.82-.67-.6-1.43-1.03-2.07-1.66C13.33 7.26 13 4.85 13.95 3c-.95.23-1.78.75-2.49 1.32-2.59 2.08-3.61 5.75-2.39 8.9.04.1.08.2.08.33 0 .22-.15.42-.35.5-.23.1-.47.04-.66-.12a.6.6 0 0 1-.14-.17c-1.13-1.43-1.31-3.48-.55-5.12C5.78 10 4.87 12.3 5 14.47c.06.5.12 1 .29 1.5.14.6.41 1.2.71 1.73 1.08 1.73 2.95 2.97 4.96 3.22 2.14.27 4.43-.12 6.07-1.6 1.83-1.66 2.47-4.32 1.53-6.6l-.13-.26c-.21-.46-.77-1.26-.77-1.26m-3.16 6.3c-.28.24-.74.5-1.1.6-1.12.4-2.24-.16-2.9-.82 1.19-.28 1.9-1.16 2.11-2.05.17-.8-.15-1.46-.28-2.23-.12-.74-.1-1.37.17-2.06.19.38.39.76.63 1.06.77 1 1.98 1.44 2.24 2.8.04.14.06.28.06.43.03.82-.33 1.72-.93 2.27',
  trophy: 'M18 2c-.9 0-2 1-2 2H8c0-1-1.1-2-2-2H2v9c0 1 1 2 2 2h2.2c.4 2 1.7 3.7 4.8 4v2.08C8 19.54 8 22 8 22h8s0-2.46-3-2.92V17c3.1-.3 4.4-2 4.8-4H20c1 0 2-1 2-2V2zM6 11H4V4h2zm14 0h-2V4h2z',
  crown: 'M5 16 3 5l5.5 5L12 4l3.5 6L21 5l-2 11zm14 3c0 .6-.4 1-1 1H6c-.6 0-1-.4-1-1v-1h14z',
  bolt: 'M11 15H6l7-14v8h5l-7 14z',
  flag: 'M14.4 6 14 4H5v17h2v-7h5.6l.4 2h7V6z',
  swords: 'M6.2 2.44 18.1 14.34l1.41-1.41 1.42 1.41-2.48 2.48 2.83 2.83c.39.39.39 1.02 0 1.41l-.71.71a.996.996 0 0 1-1.41 0L16.33 19l-2.48 2.48-1.41-1.42 1.41-1.41L1.95 6.76V2.44zM15.89 10l4.19-4.19V2.44h-4.31l-4.12 4.11z'
});
const ic = n => `<svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><path d="${I[n] || ''}"/></svg>`;
const $ = s => document.querySelector(s);
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const pad = n => String(n).padStart(2, '0');
const ymd = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const addDays = (d, n) => { const x = new Date(d); x.setDate(x.getDate() + n); return x; };
const monday = d => { const x = new Date(d.getFullYear(), d.getMonth(), d.getDate()); return addDays(x, -((x.getDay() + 6) % 7)); };
const DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
const KINDS = { sets: ['dumbbell', 'Sets & reps'], km: ['run', 'Distance'], time: ['timer', 'Time'] };
// what can go up for each kind of move
const FIELDS = { sets: [['sets', 'set', 'sets'], ['reps', 'rep', 'reps'], ['kg', 'kg', 'kg']], km: [['km', 'km', 'km']], time: [['secs', 'sec', 'secs']] };

/* ---------- data ---------- */
// Each of us has our own routine and ticks. The other person's routine is never shown: only the scores are compared.
const D = { start: ymd(new Date()), bet: null, people: { me: { name: '', moves: [], done: {} }, them: { name: '', moves: [], done: {} } } };
const S = { loaded: false, view: 'week', off: 0, user: null, hid: null };
const P = () => D.people.me;
const num0 = v => v == null || v === '' ? null : +v;
async function load() {
  const [mem, mv, dn, bt] = await Promise.all([
    sb.from('members').select('user_id,display_name').eq('household_id', S.hid),
    sb.from('workouts_moves').select('*').eq('household_id', S.hid).order('created_at', { ascending: true }),
    sb.from('workouts_done').select('user_id,move_id,day').eq('household_id', S.hid),
    sb.from('workouts_bets').select('*').eq('household_id', S.hid).eq('month', ymd(new Date()).slice(0, 7)).maybeSingle()]);
  if (mv.error || dn.error) { toast('Could not load your workouts'); return; }
  const people = mem.data || [], other = people.find(m => m.user_id !== S.user.id);
  const mk = (uid, name) => ({ name, moves: [], done: {}, uid });
  D.people.me = mk(S.user.id, (people.find(m => m.user_id === S.user.id) || {}).display_name || 'You');
  D.people.them = mk(other && other.user_id, (other && other.display_name) || 'Your partner');
  const who = u => u === S.user.id ? D.people.me : D.people.them.uid === u ? D.people.them : null;
  (mv.data || []).forEach(r => { const p = who(r.user_id); if (p) p.moves.push({ ...r, days: (r.days || []).map(Number), sets: num0(r.sets), reps: num0(r.reps), kg: num0(r.kg), km: num0(r.km), secs: num0(r.secs) }); });
  (dn.data || []).forEach(r => { const p = who(r.user_id); if (p) p.done[r.day + '|' + r.move_id] = 1; });
  const starts = (mv.data || []).map(r => r.starts_on).filter(Boolean).sort();
  D.start = starts[0] || ymd(new Date());
  D.bet = bt.data ? { month: bt.data.month, text: bt.data.text } : null;
  const first = !S.loaded; S.loaded = true;
  if (!document.querySelector('#sheet-wrap.on')) { const y = window.scrollY; render(); if (first) requestAnimationFrame(toToday); else window.scrollTo(0, y); }
}
// is this move planned on this date? (only from the day it was added, and not after it was removed)
const due = (m, d) => d >= (m.starts_on || '') && (!m.archived_on || d < m.archived_on);
const live = m => !m.archived_on;

/* ---------- weeks, targets, streaks ---------- */
const START = () => monday(new Date(D.start + 'T00:00'));
const weekNo = wk => Math.round((wk - START()) / 6048e5);
const nowNo = () => weekNo(monday(new Date()));
const wkOf = i => addDays(START(), i * 7);
const sessions = (m, i) => m.days.map(wd => ymd(addDays(wkOf(i), wd))).filter(d => due(m, d));
const didMove = (p, m, i) => { const s = sessions(m, i); return s.length > 0 && s.every(d => p.done[d + '|' + m.id]); };
// A move only gets harder after weeks you actually did it (every time it was planned that week).
// Weeks that haven't finished yet are counted as if you'll do them, so next week shows what's coming.
function trained(p, m, i) { let n = 0; const now = nowNo(); for (let k = 0; k < i; k++) if (k >= now || didMove(p, m, k)) n++; return n; }
function target(m, wk, p = P()) {
  const t = { sets: m.sets, reps: m.reps, kg: m.kg, km: m.km, secs: m.secs };
  const i = m.inc;
  if (i && i.every > 0) {
    let v = (+t[i.field] || 0) + Math.floor(trained(p, m, Math.max(0, weekNo(wk))) / i.every) * i.by;
    if (i.max) v = Math.min(v, i.max);
    t[i.field] = Math.round(v * 100) / 100;
  }
  return t;
}
const perfect = (p, i) => { let n = 0; for (const m of p.moves) { const s = sessions(m, i); n += s.length; if (s.some(d => !p.done[d + '|' + m.id])) return false; } return n > 0; };
function streak(p) { const now = nowNo(); let i = perfect(p, now) ? now : now - 1, n = 0; while (i >= 0 && perfect(p, i)) { n++; i--; } return n; }
function bestStreak(p) { let best = 0, run = 0; for (let i = 0; i <= nowNo(); i++) { if (perfect(p, i)) best = Math.max(best, ++run); else if (i < nowNo()) run = 0; } return best; }
const num = n => String(n).replace('.', ',');
const fmtSecs = s => s < 120 ? `${s} s` : s % 60 ? `${Math.floor(s / 60)}:${pad(s % 60)} min` : `${s / 60} min`;
function show(m, t) {
  if (m.kind === 'km') return `${num(t.km)} km`;
  if (m.kind === 'time') return fmtSecs(t.secs);
  return `${t.sets} × ${t.reps}${t.kg ? ` · ${num(t.kg)} kg` : ''}`;
}
function unitWord(m, n) { const f = FIELDS[m.kind].find(x => x[0] === m.inc.field); return n === 1 ? f[1] : f[2]; }
function incText(m) {
  const i = m.inc; if (!i) return '';
  const by = i.field === 'secs' ? fmtSecs(i.by) : `${num(i.by)} ${unitWord(m, i.by)}`;
  const max = i.max ? `, up to ${i.field === 'secs' ? fmtSecs(i.max) : num(i.max) + ' ' + unitWord(m, i.max)}` : '';
  return `+${by} every ${i.every === 1 ? 'week' : i.every + ' weeks'} you do it${max}`;
}
function upText(m, wk) {
  if (!m.inc || weekNo(wk) <= 0) return '';
  const a = target(m, addDays(wk, -7))[m.inc.field], b = target(m, wk)[m.inc.field];
  if (b === a) return '';
  const d = Math.round((b - a) * 100) / 100;
  return `+${m.inc.field === 'secs' ? fmtSecs(d) : num(d) + ' ' + unitWord(m, d)}`;
}

/* ---------- views ---------- */
const app = $('#app');
document.documentElement.classList.add('arcade-on'); // the whole app uses the retro game look
function render() {
  app.innerHTML = S.view === 'week' ? viewWeek() : S.view === 'us' ? viewUs() : viewRoutine();
  document.documentElement.classList.add('arcade-on');
  paintPixels(app);
  const bar = app.querySelector('.xpbar2 i');
  if (bar && S.anim) { S.anim = null; requestAnimationFrame(() => requestAnimationFrame(() => { bar.style.width = bar.dataset.to + '%'; })); }
}
// "+10 XP" floating up from the box you ticked
function floatXp(rect, text, cls = '', delay = 0) {
  setTimeout(() => { const e = document.createElement('div'); e.className = 'xpfloat ' + cls; e.textContent = text;
    e.style.left = Math.min(rect.left + 8, innerWidth - 190) + 'px'; e.style.top = (rect.top + window.scrollY - 4) + 'px';
    document.body.appendChild(e); setTimeout(() => e.remove(), 1400); }, delay);
}
function afterTick(before, on, btn) {
  const rect = btn && btn.getBoundingClientRect(), x1 = xp(D.people.me), l0 = level(before.xp), l1 = level(x1), gain = x1 - before.xp, up = l1.n > l0.n;
  S.anim = { from: l0.pct, to: up ? 100 : l1.n < l0.n ? 0 : l1.pct };
  const y = window.scrollY; render(); window.scrollTo(0, y);
  if (rect) {
    if (on) { floatXp(rect, '+10 XP'); if (gain > 10) floatXp(rect, '+50 PERFECT WEEK', 'gold', 350); }
    else floatXp(rect, `${gain} XP`, 'neg');
  }
  if (up) setTimeout(() => { S.anim = { from: 0, to: l1.pct }; const yy = window.scrollY; render(); window.scrollTo(0, yy); celebrate(before); }, 900);
  else if (on) setTimeout(() => celebrate(before), 500);
}
// the pixel font has to be there before the medals are drawn
if (document.fonts) document.fonts.load('10px "Press Start 2P"').then(() => { document.querySelectorAll('canvas[data-px]').forEach(c => c.removeAttribute('data-done')); paintPixels(); });
const mon = d => d.toLocaleDateString('en-GB', { month: 'short' });
function viewWeek() {
  const p = P(), wk = addDays(monday(new Date()), S.off * 7), today = ymd(new Date());
  const label = S.off === 0 ? 'This week' : S.off === -1 ? 'Last week' : S.off === 1 ? 'Next week'
    : `${wk.getDate()} ${mon(wk)} – ${addDays(wk, 6).getDate()} ${mon(addDays(wk, 6))}`;
  let total = 0, done = 0;
  const days = DAYS.map((name, wd) => {
    const date = addDays(wk, wd), key = ymd(date), moves = p.moves.filter(m => m.days.includes(wd) && due(m, key));
    const rows = moves.map(m => {
      const on = !!p.done[key + '|' + m.id], up = upText(m, wk); total++; if (on) done++;
      return `<button class="mv ${on ? 'on' : ''}" data-tick="${key}|${m.id}" ${key > today ? 'disabled' : ''}><span class="box">${ic('check')}</span>
        <span class="nm">${esc(m.name)}</span><span class="tg">${show(m, target(m, wk))}</span>${up ? `<span class="up">${ic('up')}${up}</span>` : ''}</button>`;
    }).join('');
    return `<section class="day ${key === today ? 'today' : ''} ${moves.length ? '' : 'rest'}">
      <div class="dh"><b>${name}</b><span>${date.getDate()} ${mon(date)}</span>${moves.length ? '' : '<em>Rest</em>'}</div>${rows}</section>`;
  }).join('');
  const st = streak(p), lv = level(xp(D.people.me));
  return `<div class="weeknav"><button data-act="prev" aria-label="Earlier">${ic('chev-left')}</button><h1>${label}</h1>
      <button data-act="next" aria-label="Later">${ic('chev-right')}</button>${S.off ? '<button data-act="this-week" hidden></button>' : ''}</div>
    <div class="wrap"><div class="head">
    <div class="tools"><button class="chip" data-act="us">${ic('trophy')} Trophies</button>
      <button class="chip" data-act="routine">${ic('pencil')} Routine</button></div>
    <button class="lvbar" data-act="us"><span class="lvtop"><b class="pxf">LV ${two(lv.n)}</b><span class="lvname">${titleOf(lv.n)[1]}</span><span class="sp"></span>
      ${st ? `<span class="streak">${ic('fire')} ${st}</span>` : ''}<span class="xpn">${lv.max ? 'MAX' : `${lv.into}/${lv.need} XP`}</span></span>
      <span class="xpbar2"><i style="width:${S.anim ? S.anim.from : lv.pct}%" data-to="${S.anim ? S.anim.to : lv.pct}"></i></span></button></div>
    ${p.moves.some(live) ? days : '<p class="msg">No routine yet. Tap <b>Routine</b> to add your first move.</p>'}</div>`;
}
function viewRoutine() {
  const days = DAYS.map((name, wd) => {
    const moves = D.people.me.moves.filter(m => live(m) && m.days.includes(wd));
    return `<section class="day ${moves.length ? '' : 'rest'}"><div class="dh"><b>${name}</b>${moves.length ? '' : '<em>Rest</em>'}</div>
      ${moves.map(m => `<button class="rm" data-edit="${m.id}"><span class="ki">${ic(KINDS[m.kind][0])}</span>
        <span class="tx"><span class="nm">${esc(m.name)} <span class="tg">${show(m, m)}</span></span>${m.inc ? `<span class="inc">${incText(m)}</span>` : ''}</span></button>`).join('')}</section>`;
  }).join('');
  return `<div class="toprow"><button data-act="back" aria-label="Back">${ic('chev-left')}</button><h1>Routine</h1>
      <button class="add" data-act="add">${ic('plus')} Add move</button></div><div class="wrap">${days}</div>`;
}

/* ---------- trophies: levels, badges and the monthly duel ---------- */
const kmOf = (p, m, d) => m.kind === 'km' ? target(m, monday(new Date(d + 'T00:00')), p).km : 0;
function stats(p, from, to) {
  let sessions = 0, km = 0;
  Object.keys(p.done).forEach(k => { const [d, id] = k.split('|'); if (d < from || d > to) return; const m = p.moves.find(x => x.id === id); if (!m) return;
    sessions++; km += kmOf(p, m, d); });
  return { sessions, km: Math.round(km * 10) / 10 };
}
function perfectIn(p, from, to) { let n = 0; for (let i = 0; i < nowNo(); i++) { const s = ymd(wkOf(i)); if (s >= from && s <= to && perfect(p, i)) n++; } return n; }
// XP: 10 for every workout, 50 for every perfect week. Level 2 needs 100 XP, then each level needs 50 more than the last. Max level 30.
const MAX = 30;
function xp(p) { let n = Object.keys(p.done).length * 10; for (let i = 0; i <= nowNo(); i++) if (perfect(p, i)) n += 50; return n; }
function level(x) {
  let n = 1, need = 100, base = 0; while (n < MAX && x >= base + need) { base += need; n++; need += 50; }
  return n === MAX ? { n, max: true, into: x - base, need: 0, pct: 100 } : { n, into: x - base, need, pct: Math.round((x - base) / need * 100) };
}
// A title and a ring colour every 5 levels
const TITLES = [[1, 'Rookie', '#B3AAA2'], [5, 'Mover', '#C07A3E'], [10, 'Athlete', '#8E9AA6'], [15, 'Beast', '#D9A62E'], [20, 'Legend', '#7E5CC4'], [25, 'Titan', '#D9487A'], [30, 'Myth', 'rainbow']];
const titleOf = n => TITLES.filter(t => n >= t[0]).pop();
const ring = c => c === 'rainbow' ? 'conic-gradient(#E0457B,#F2B544,#5CB87A,#4C8DDB,#9A6BE0,#E0457B)' : c;

const monthsDone = () => { const out = [], s = new Date(D.start + 'T00:00'), now = new Date();
  for (let d = new Date(s.getFullYear(), s.getMonth(), 1); d < new Date(now.getFullYear(), now.getMonth(), 1); d = new Date(d.getFullYear(), d.getMonth() + 1, 1))
    out.push([ymd(d), ymd(new Date(d.getFullYear(), d.getMonth() + 1, 0))]); return out; };
// Everything the badges need: the date each was won, and how far along you are
function progress(p, rival) {
  const at = {}, now = { w: 0, k: 0, run: 0, s: 0, kw: 0, up: 0, ww: 0, year: 0, duel: 0, sweep: 0, photo: 0, bounce: 0, back: 0, sec: 0 };
  const set = (k, d) => { if (!at[k]) at[k] = d; };
  Object.keys(p.done).sort().forEach(key => {
    const [d, id] = key.split('|'), m = p.moves.find(x => x.id === id); now.w++;
    const km = m ? kmOf(p, m, d) : 0; now.k += km; now.run = Math.max(now.run, km);
    [1, 10, 50, 100].forEach(n => now.w >= n && set('w' + n, d));
    [25, 100, 250].forEach(n => now.k >= n && set('k' + n, d));
    if (km >= 5) set('r5', d); if (km >= 10) set('r10', d); if (km >= 21.1) set('r21', d);
    if (d.slice(5) === '01-01') set('ny', d); if (d.slice(5) === '12-25') set('xmas', d);
  });
  const first = Object.keys(p.done).sort()[0];
  if (first) { const y = ymd(addDays(new Date(first.split('|')[0] + 'T00:00'), 365)); now.year = Math.min(365, Math.round((new Date() - new Date(first.split('|')[0] + 'T00:00')) / 864e5)); if (y <= ymd(new Date())) set('year', y); }
  let run = 0, missed = false, wkRun = 0;
  for (let i = 0; i <= nowNo(); i++) {
    const end = ymd(addDays(wkOf(i), 6)), over = i < nowNo();
    // how many times your numbers have gone up so far
    const ups = p.moves.reduce((a, m) => { const n = m.inc && m.inc.every ? Math.floor(trained(p, m, i) / m.inc.every) : 0;
      const cap = m.inc && m.inc.max ? Math.max(0, Math.ceil((m.inc.max - (+m[m.inc.field] || 0)) / m.inc.by)) : Infinity; return a + Math.min(n, cap); }, 0);
    now.up = ups; if (ups >= 10) set('up10', ymd(wkOf(i)));
    if (!over) break;
    if (perfect(p, i)) { run++; now.s = Math.max(now.s, run); [1, 4, 8, 12].forEach(n => run >= n && set('s' + n, end)); if (missed) { set('back', end); now.back = 1; } missed = false;
      if (perfect(rival, i)) set('twins', end); }
    else { run = 0; missed = true; }
    const we = p.moves.flatMap(m => m.days.filter(wd => wd >= 5).map(wd => [m, ymd(addDays(wkOf(i), wd))])).filter(([m, d]) => due(m, d));
    if (we.length) { wkRun = we.every(([m, d]) => p.done[d + '|' + m.id]) ? wkRun + 1 : 0; now.ww = Math.max(now.ww, wkRun); if (wkRun >= 4) set('ww4', end); }
    const wkKm = p.moves.reduce((a, m) => a + m.days.filter(wd => p.done[ymd(addDays(wkOf(i), wd)) + '|' + m.id]).length * kmOf(p, m, ymd(wkOf(i))), 0);
    now.kw = Math.max(now.kw, wkKm); if (wkKm >= 15) set('kw15', end);
  }
  now.s = Math.max(now.s, streak(p));
  let lostLast = false;
  monthsDone().forEach(([f, t]) => {
    const a = stats(p, f, t), b = stats(rival, f, t), pa = perfectIn(p, f, t), pb = perfectIn(rival, f, t);
    if (a.sessions > b.sessions) {
      now.duel++; set('duel', t); if (now.duel >= 3) set('duel3', t);
      if (a.km > b.km && pa > pb) { set('sweep', t); now.sweep = 1; }
      if (a.sessions - b.sessions === 1) { set('photo', t); now.photo = 1; }
      if (lostLast) { set('bounce', t); now.bounce = 1; }
    }
    lostLast = b.sessions > a.sessions;
  });
  return { at, now };
}
// [key, name, what to do, icon, tier, progress field, goal, group, secret]
const BADGES = [
  ['w1', 'First sweat', 'Tick your first workout', 'bolt', 'b', 'w', 1, 'Workouts'],
  ['w10', 'Warming up', '10 workouts', 'dumbbell', 'b', 'w', 10, 'Workouts'],
  ['w50', 'Regular', '50 workouts', 'dumbbell', 's', 'w', 50, 'Workouts'],
  ['w100', 'Centurion', '100 workouts', 'dumbbell', 'g', 'w', 100, 'Workouts'],
  ['up10', 'Getting stronger', 'Your numbers go up 10 times', 'up', 's', 'up', 10, 'Workouts'],
  ['s1', 'Perfect week', 'Tick everything in one week', 'star', 'b', 's', 1, 'Consistency'],
  ['back', 'Comeback', 'A perfect week right after missing one', 'up', 'b', 'back', 1, 'Consistency'],
  ['s4', 'On fire', '4 perfect weeks in a row', 'fire', 's', 's', 4, 'Consistency'],
  ['ww4', 'Weekend warrior', 'Every weekend workout done, 4 weekends in a row', 'sun', 's', 'ww', 4, 'Consistency'],
  ['s8', 'Unstoppable', '8 perfect weeks in a row', 'fire', 'g', 's', 8, 'Consistency'],
  ['s12', 'Iron will', '12 perfect weeks in a row', 'fire', 'g', 's', 12, 'Consistency'],
  ['year', 'Year one', 'Still training a year after your first workout', 'calendar', 'g', 'year', 365, 'Consistency'],
  ['r5', 'First 5K', 'Run 5 km in one go', 'run', 'b', 'run', 5, 'Running'],
  ['r10', 'First 10K', 'Run 10 km in one go', 'run', 's', 'run', 10, 'Running'],
  ['r21', 'Half marathon', 'Run 21,1 km in one go', 'run', 'g', 'run', 21.1, 'Running'],
  ['kw15', 'Big week', 'Run 15 km in one week', 'flag', 's', 'kw', 15, 'Running'],
  ['k25', 'Off the couch', 'Run 25 km in total', 'run', 'b', 'k', 25, 'Running'],
  ['k100', 'Road runner', 'Run 100 km in total', 'run', 's', 'k', 100, 'Running'],
  ['k250', 'Marathoner', 'Run 250 km in total', 'run', 'g', 'k', 250, 'Running'],
  ['duel', 'Rival', 'Win a month: more workouts than the other', 'swords', 'b', 'duel', 1, 'Head to head'],
  ['photo', 'Photo finish', 'Win a month by a single workout', 'flag', 's', 'photo', 1, 'Head to head'],
  ['bounce', 'Bounce back', 'Win a month right after losing one', 'up', 's', 'bounce', 1, 'Head to head'],
  ['sweep', 'Clean sweep', 'Win workouts, km and perfect weeks in the same month', 'trophy', 'g', 'sweep', 1, 'Head to head'],
  ['duel3', 'Champion', 'Win 3 months', 'crown', 'g', 'duel', 3, 'Head to head'],
  ['twins', 'Power couple', 'You both have a perfect week, the same week', 'star', 'g', 'sec', 1, 'Secret', 1],
  ['ny', 'Fresh start', 'Work out on New Year’s Day', 'bolt', 's', 'sec', 1, 'Secret', 1],
  ['xmas', 'Santa’s helper', 'Work out on Christmas Day', 'star', 's', 'sec', 1, 'Secret', 1],
];
const fmtD = d => { const x = new Date(d + 'T00:00'); return `${x.getDate()} ${mon(x)}`; };
const earnedSet = () => { const p = progress(D.people.me, D.people.them); return BADGES.filter(b => p.at[b[0]]).map(b => b[0]); };
/* ---------- the retro look: pixel medals drawn on tiny canvases and blown up ---------- */
const PX = { b: ['#F7B04B', '#B5601C'], s: ['#D5E1EE', '#7D90A8'], g: ['#FFE066', '#D39A0E'], l: ['#2E3A5C', '#222C49'],
  me: ['#C4A8F5', '#7E5CC4'], them: ['#7FD0F0', '#3E8FB0'] };
const hex = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
function paintPixels(root = document) {
  root.querySelectorAll('canvas[data-px]:not([data-done])').forEach(cv => {
    const [icon, tier, glyph] = cv.dataset.px.split('|'), N = 28, c = cv.getContext('2d'); cv.width = cv.height = N; cv.dataset.done = 1;
    const [hi, lo] = PX[tier] || tier.split(','), locked = tier === 'l';
    const m = document.createElement('canvas'); m.width = m.height = N; const mc = m.getContext('2d');
    if (glyph) { mc.font = '10px "Press Start 2P", monospace'; mc.textAlign = 'center'; mc.textBaseline = 'middle'; mc.fillText(glyph, N / 2 + .5, N / 2 + 1); }
    else { mc.translate(7, 7); mc.scale(14 / 24, 14 / 24); mc.fill(new Path2D(I[icon] || '')); }
    const mask = mc.getImageData(0, 0, N, N).data, img = c.createImageData(N, N), on = (x, y) => x >= 0 && y >= 0 && x < N && y < N && mask[(y * N + x) * 4 + 3] > 110;
    const put = (x, y, col) => img.data.set([...hex(col), 255], (y * N + x) * 4);
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      const dx = x + .5 - N / 2, dy = y + .5 - N / 2, r = Math.hypot(dx, dy);
      if (r > 13.6) continue;
      if (r > 12.6) put(x, y, '#060B19');
      else if (r > 10.4) put(x, y, dx + dy < -6 && (x * 7 + y * 3) % 13 === 0 ? '#FFFFFF' : dx + dy < -2 ? hi : lo);
      else if (r > 9.6) put(x, y, '#060B19');
      else if (on(x, y)) put(x, y, locked ? '#46537A' : dy < 0 ? hi : lo);
      else if (on(x - 1, y - 1)) put(x, y, '#070D1F');
      else put(x, y, locked ? '#0F1730' : '#16224A');
    }
    c.putImageData(img, 0, 0);
  });
}
const pxc = (icon, tier, glyph = '', cls = '') => `<canvas class="px ${cls}" data-px="${icon}|${tier}|${glyph}"></canvas>`;
const blocks = (n, on, cls = '') => `<span class="blocks ${cls}">${Array.from({ length: n }, (_, i) => `<i class="${i < on ? 'on' : ''}"></i>`).join('')}</span>`;
const two = n => String(n).padStart(2, '0');
function viewUs() {
  const A = D.people.me, B = D.people.them, now = new Date();
  const from = ymd(new Date(now.getFullYear(), now.getMonth(), 1)), to = ymd(now);
  const la = level(xp(A)), lb = level(xp(B)), pa = progress(A, B), pb = progress(B, A);
  const a = stats(A, from, to), b = stats(B, from, to);
  const duel = [['Workouts', a.sessions, b.sessions], ['Km run', a.km, b.km], ['Perfect weeks', perfectIn(A, from, to), perfectIn(B, from, to)]];
  const score = duel.reduce((s, [, x, y]) => s + (x > y ? 1 : x < y ? -1 : 0), 0);
  const lead = score > 0 ? 'me' : score < 0 ? 'them' : '';
  const player = (p, l, k, st) => { const t = titleOf(l.n), col = t[2] === 'rainbow' ? '#FF7AB6,#7E5CC4' : t[2] + ',' + t[2];
    return `<div class="pl ${k} ${lead === k ? 'lead' : ''}">${lead === k ? `<span class="crown">${pxc('crown', 'g', '', 'mini')}</span>` : ''}
      ${pxc('', col, esc(p.name[0]).toUpperCase(), 'avatar ' + k)}<b>${k === 'me' ? 'You' : esc(p.name)}</b>
      <span class="mono">LV ${two(l.n)} · ${t[1].toUpperCase()}</span>${blocks(10, Math.round(l.pct / 10), k)}
      <span class="mono dim">${l.max ? 'MAX LEVEL' : `${l.into}/${l.need} XP`}</span>${st ? `<span class="mono fire">${ic('fire')} ${st}</span>` : ''}</div>`; };
  const vs = ([l, x, y]) => { const t = x + y, n = t ? Math.round(x / t * 16) : 8;
    return `<div class="duel"><div class="dl"><b class="${x > y ? 'win' : ''}">${num(x)}</b><span class="mono">${l.toUpperCase()}</span><b class="${y > x ? 'win' : ''}">${num(y)}</b></div>
      <span class="blocks tug">${Array.from({ length: 16 }, (_, i) => `<i class="${i < n ? 'me' : 'them'}"></i>`).join('')}</span></div>`; };
  const bet = D.bet && D.bet.month === to.slice(0, 7) && D.bet.text;
  const node = ([k, name, , icon, tier, key, goal, , secret]) => {
    const d = pa.at[k], o = pb.at[k];
    if (secret && !d && !o) return `<button class="node locked" data-badge="${k}"><span class="tick"></span>${pxc('', 'l', '?')}
      <span class="nt"><b>Secret</b><span class="mono">??? · KEEP TRAINING</span></span></button>`;
    const first = d && o && d <= o, pct = Math.min(100, Math.round(pa.now[key] / goal * 100));
    return `<button class="node ${d ? 'won' : 'locked'}" data-badge="${k}"><span class="tick">${d ? ic('check') : ''}</span>${pxc(icon, d ? tier : 'l')}
      <span class="nt"><b>${name}${o ? `<span class="rv">${esc(B.name[0])}</span>` : ''}</b>
      <span class="mono">${d ? `${TIERS[tier].toUpperCase()} · ${fmtD(d).toUpperCase()}${first ? ' · FIRST!' : ''}` : `${TIERS[tier].toUpperCase()} · ${num(Math.round(pa.now[key] * 10) / 10)}/${num(goal)}`}</span>
      ${d ? '' : blocks(10, Math.round(pct / 10), 'me small')}</span></button>`;
  };
  const got = BADGES.filter(x => pa.at[x[0]]).length;
  return `<div class="toprow"><button data-act="back" aria-label="Back">${ic('chev-left')}</button><h1>Trophies</h1></div>
    <div class="arcade">
      <div class="players">${player(A, la, 'me', streak(A))}<span class="vs">VS</span>${player(B, lb, 'them', streak(B))}</div>
      <h2 class="ah">${now.toLocaleDateString('en-GB', { month: 'long' }).toUpperCase()} DUEL <span>${lead === 'me' ? 'YOU LEAD' : lead ? `${esc(B.name).toUpperCase()} LEADS` : 'ALL SQUARE'}</span></h2>
      <div class="abox"><button class="bet" data-act="bet"><span class="mono">&gt; THE BET:</span> ${bet ? esc(bet) : '<span class="dim">tap to set one</span>'}</button>${duel.map(vs).join('')}</div>
      <h2 class="ah">BADGES <span>${got}/${BADGES.length}</span></h2>
      <div class="path">${[...BADGES.filter(x => pa.at[x[0]]), ...BADGES.filter(x => !pa.at[x[0]])].map(node).join('')}</div>
    </div>`;
}
function badgeSheet(k) {
  const x = BADGES.find(b => b[0] === k); if (!x) return;
  const [, name, desc, icon, tier, key, goal, , secret] = x, A = D.people.me, B = D.people.them, pa = progress(A, B), pb = progress(B, A);
  if (secret && !pa.at[k] && !pb.at[k]) return openSheet(`<div class="bsheet">${pxc('', 'l', '?', 'big')}<h2>Secret badge</h2><p class="mono dim">NOBODY HAS FOUND THIS ONE YET</p></div>`, true);
  const line = (who, p) => { const d = p.at[k]; return `<div class="sr2"><span>${who}</span>${d ? `<b>${ic('check')} ${fmtD(d)}</b>` : secret ? '<span class="mono dim">NOT YET</span>' : `<span class="mono dim">${num(Math.round(p.now[key] * 10) / 10)}/${num(goal)}</span>`}</div>`; };
  const da = pa.at[k], db = pb.at[k], first = da && db ? (da <= db ? 'You got it first' : `${esc(B.name)} got it first`) : '';
  openSheet(`<div class="bsheet">${pxc(icon, da ? tier : 'l', '', 'big')}<h2>${name}</h2>
    <p class="mono dim">${desc.toUpperCase()} · ${TIERS[tier].toUpperCase()}</p>${first ? `<p class="mono gold">${ic('crown')} ${first.toUpperCase()}</p>` : ''}
    <div class="abox">${line('You', pa)}${line(esc(B.name), pb)}</div></div>`, true);
}
const TIERS = { b: 'Bronze', s: 'Silver', g: 'Gold' };
function betSheet() {
  const cur = D.bet && D.bet.month === ymd(new Date()).slice(0, 7) ? D.bet.text : '';
  openSheet(`<form id="bf" class="stack"><h2>This month's bet</h2><input class="inp" name="t" value="${esc(cur)}" placeholder="e.g. Whoever loses cooks for a week" autocomplete="off">
    <button class="btn">Save</button></form>`);
  $('#bf').onsubmit = async e => { e.preventDefault(); D.bet = { month: ymd(new Date()).slice(0, 7), text: e.target.t.value.trim() }; closeSheet(); render();
    const { error } = await sb.from('workouts_bets').upsert({ household_id: S.hid, month: D.bet.month, text: D.bet.text, updated_by: S.user.id, updated_at: new Date().toISOString() }, { onConflict: 'household_id,month' });
    if (error) toast('Could not save the bet'); };
}
// a little party when you level up or win a badge
function celebrate(before) {
  const lv = level(xp(D.people.me)).n, now = earnedSet(), fresh = now.filter(k => !before.badges.includes(k));
  const up = lv > before.lvl, t = titleOf(lv), newTitle = up && t[0] === lv;
  if (!up && !fresh.length) return;
  const b = fresh.length && BADGES.find(x => x[0] === fresh[0]);
  const conf = Array.from({ length: 22 }, (_, i) => `<i style="--x:${Math.round(Math.random() * 100)}%;--d:${(Math.random() * .6).toFixed(2)}s;--c:${['#C4A8F5', '#FFE066', '#F7B04B', '#7FD0F0', '#7EE08A'][i % 5]}"></i>`).join('');
  openSheet(`<div class="party">${conf}</div><div class="bsheet">
    ${up ? `${pxc('', 'me', String(lv), 'big')}<h2 class="pixel">LEVEL UP!</h2><p class="mono">YOU REACHED LEVEL ${two(lv)}</p>${newTitle ? `<p class="mono gold">NEW TITLE: ${t[1].toUpperCase()}</p>` : ''}${b ? `<p class="mono dim">+ BADGE: ${b[1].toUpperCase()}</p>` : ''}`
      : `${pxc(b[3], b[4], '', 'big')}<h2 class="pixel">BADGE GET!</h2><p class="mono">${b[1].toUpperCase()}</p><p class="mono dim">${b[2].toUpperCase()}</p>`}
    <button class="pbtn" data-act="closesheet">NICE!</button></div>`, true);
}

/* ---------- add / edit a move ---------- */
function form(m) {
  m = m || { name: '', days: [], kind: 'sets', sets: 3, reps: 10, inc: null };
  const i = m.inc || { every: 2, field: FIELDS[m.kind][0][0], by: 1, max: '' };
  const f = (n, label, v, step = 'any') => `<label class="f"><span>${label}</span><input name="${n}" type="number" inputmode="decimal" step="${step}" min="0" value="${v ?? ''}"></label>`;
  openSheet(`<form id="mf" data-id="${m.id || ''}">
    <h2>${m.id ? 'Edit move' : 'New move'}</h2>
    <input class="inp big" name="name" placeholder="e.g. Squats" value="${esc(m.name)}" required autocomplete="off">
    <div class="days">${DAYS.map((d, wd) => `<label><input type="checkbox" name="day" value="${wd}" ${m.days.includes(wd) ? 'checked' : ''}><span>${d.slice(0, 2)}</span></label>`).join('')}</div>
    <div class="seg kinds">${Object.entries(KINDS).map(([k, [icon, label]]) => `<label><input type="radio" name="kind" value="${k}" ${m.kind === k ? 'checked' : ''}><span>${ic(icon)} ${label}</span></label>`).join('')}</div>
    <div class="row k-sets">${f('sets', 'Sets', m.sets, 1)}${f('reps', 'Reps', m.reps, 1)}${f('kg', 'Weight (kg)', m.kg)}</div>
    <div class="row k-km">${f('km', 'Kilometres', m.km)}</div>
    <div class="row k-time">${f('secs', 'Seconds', m.secs, 1)}</div>
    <label class="tog"><input type="checkbox" name="grow" ${m.inc ? 'checked' : ''}><span>Make it harder over time</span></label>
    <div class="grow">
      <div class="sentence">Every ${`<input name="every" type="number" inputmode="numeric" min="1" step="1" value="${i.every}">`} weeks add
        <input name="by" type="number" inputmode="decimal" min="0" step="any" value="${i.by}">
        <select name="field">${Object.values(FIELDS).flat().map(([k, , pl]) => `<option value="${k}" ${i.field === k ? 'selected' : ''}>${pl}</option>`).join('')}</select></div>
      <label class="f"><span>Stop at (optional)</span><input name="max" type="number" inputmode="decimal" min="0" step="any" value="${i.max ?? ''}"></label>
    </div>
    <button class="btn">Save</button>
    ${m.id ? '<button type="button" class="btn soft danger" data-act="del">Delete move</button>' : ''}
  </form>`);
  const el = $('#mf');
  const sync = () => {
    const k = el.kind.value; el.dataset.kind = k;
    [...el.field.options].forEach(o => { o.hidden = !FIELDS[k].some(x => x[0] === o.value); });
    if (el.field.selectedOptions[0]?.hidden) el.field.value = FIELDS[k][0][0];
    el.classList.toggle('growing', el.grow.checked);
  };
  el.addEventListener('change', sync); sync();
  el.onsubmit = e => {
    e.preventDefault();
    const days = [...el.querySelectorAll('[name=day]:checked')].map(x => +x.value);
    if (!el.name.value.trim()) return toast('Give it a name');
    if (!days.length) return toast('Pick at least one day');
    const n = k => { const v = parseFloat(String(el[k].value).replace(',', '.')); return isNaN(v) ? null : v; };
    const k = el.kind.value;
    const row = { name: el.name.value.trim(), days, kind: k,
      sets: k === 'sets' ? n('sets') : null, reps: k === 'sets' ? n('reps') : null, kg: k === 'sets' ? n('kg') : null,
      km: k === 'km' ? n('km') : null, secs: k === 'time' ? n('secs') : null,
      inc: el.grow.checked && n('every') && n('by') ? { every: n('every'), by: n('by'), field: el.field.value, max: n('max') } : null };
    const id = el.dataset.id;
    el.querySelector('.btn').disabled = true;
    (id ? sb.from('workouts_moves').update(row).eq('id', id) : sb.from('workouts_moves').insert({ ...row, household_id: S.hid, user_id: S.user.id, starts_on: ymd(new Date()) }))
      .then(async ({ error }) => { if (error) { el.querySelector('.btn').disabled = false; return toast('Could not save'); } closeSheet(); await load(); toast('Saved'); });
  };
}
function openSheet(html, retro) { const sh = $('#sheet'); sh.innerHTML = '<div class="grab"></div>' + html; sh.classList.add('retro'); paintPixels(sh); $('#sheet-wrap').hidden = false; requestAnimationFrame(() => $('#sheet-wrap').classList.add('on')); }
function closeSheet() { $('#sheet-wrap').classList.remove('on'); setTimeout(() => { $('#sheet-wrap').hidden = true; }, 200); }
let tt; function toast(t) { const e = $('#toast'); e.textContent = t; e.hidden = false; clearTimeout(tt); tt = setTimeout(() => e.hidden = true, 1800); }

/* ---------- taps ---------- */
document.addEventListener('click', e => {
  const t = e.target.closest('[data-tick]');
  if (t) { tick(t.dataset.tick); return; }
  const bd = e.target.closest('[data-badge]'); if (bd) { badgeSheet(bd.dataset.badge); return; }
  const ed = e.target.closest('[data-edit]'); if (ed) { form(D.people.me.moves.find(m => m.id === ed.dataset.edit)); return; }
  if (e.target.closest('#scrim')) { closeSheet(); return; }
  const a = e.target.closest('[data-act]'); if (!a) return;
  const act = a.dataset.act;
  if (act === 'prev') S.off--; else if (act === 'next') S.off++; else if (act === 'this-week') S.off = 0;
  else if (act === 'routine') S.view = 'routine'; else if (act === 'back') S.view = 'week';
  else if (act === 'add') return form();
  else if (act === 'bet') return betSheet();
  else if (act === 'closesheet') return closeSheet();
  else if (act === 'us') S.view = 'us';
  else if (act === 'del') return removeMove($('#mf').dataset.id);
  render(); toToday();
});
async function tick(k) {
  const dn = D.people.me.done, [day, move_id] = k.split('|'), on = !dn[k];
  const before = { lvl: level(xp(D.people.me)).n, badges: earnedSet(), xp: xp(D.people.me) };
  if (on) dn[k] = 1; else delete dn[k];
  if (navigator.vibrate) navigator.vibrate(8);
  afterTick(before, on, document.querySelector(`[data-tick="${k}"]`));
  const { error } = on ? await sb.from('workouts_done').insert({ household_id: S.hid, user_id: S.user.id, move_id, day })
    : await sb.from('workouts_done').delete().eq('move_id', move_id).eq('day', day);
  if (error && !/duplicate/i.test(error.message || '')) { if (on) delete dn[k]; else dn[k] = 1; render(); toast('Could not save'); }
}
// A move you already did stays in your history (so your XP and badges don't vanish); otherwise it's deleted.
async function removeMove(id) {
  const used = Object.keys(D.people.me.done).some(k => k.endsWith('|' + id));
  const { error } = used ? await sb.from('workouts_moves').update({ archived_on: ymd(new Date()) }).eq('id', id) : await sb.from('workouts_moves').delete().eq('id', id);
  if (error) return toast('Could not delete');
  closeSheet(); await load();
}
// open on today: scroll so today's card sits at the top
function toToday() {
  const t = S.view === 'week' && S.off === 0 && document.querySelector('.day.today');
  const h = document.querySelector('.head'), off = (h ? h.offsetHeight : 0) + 10;
  window.scrollTo(0, t ? Math.max(0, t.getBoundingClientRect().top + window.scrollY - off) : 0);
}

// what the Nest home screen shows: today's moves and whether they're ticked
function todayList() {
  const p = D.people.me, now = new Date(), t = ymd(now), wd = (now.getDay() + 6) % 7, wk = monday(now);
  return p.moves.filter(m => m.days.includes(wd) && due(m, t)).map(m => ({ name: m.name, what: show(m, target(m, wk, p)), done: !!p.done[t + '|' + m.id] }));
}
window.__wk = { S, today: todayList, reset: () => { closeSheet(); S.view = 'week'; S.off = 0; if (S.loaded) render(); setTimeout(toToday, 30); } };

/* ---------- start ---------- */
async function boot() {
  const { data } = await sb.auth.getSession();
  S.user = data.session && data.session.user;
  if (!S.user) { app.innerHTML = '<p class="msg">Sign in from the Nest home screen</p>'; return; }
  const { data: m } = await sb.from('members').select('household_id').eq('user_id', S.user.id).limit(1);
  S.hid = m && m[0] && m[0].household_id;
  if (!S.hid) { app.innerHTML = '<p class="msg">No household found for this account</p>'; return; }
  await load();
  let rt; const again = () => { clearTimeout(rt); rt = setTimeout(load, 500); };
  const ch = sb.channel('workouts-' + S.hid);
  ['workouts_moves', 'workouts_done', 'workouts_bets'].forEach(t => ch.on('postgres_changes', { event: '*', schema: 'public', table: t, filter: 'household_id=eq.' + S.hid }, again));
  ch.subscribe();
}
app.innerHTML = '<p class="msg">Loading…</p>';
boot();
})();
