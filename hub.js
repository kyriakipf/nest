/* Nest — the household hub: sign-in, home screen, and the apps */
(() => {
'use strict';
const CFG = window.NEST_CONFIG;
const sb = window.supabase.createClient(CFG.url, CFG.key, { auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true } });
const VERSION = (() => { try { return localStorage.getItem('appVersion') || '0'; } catch (e) { return '0'; } })();
const I = window.NEST_ICONS || {};
I.dumbbell = I.dumbbell || 'M20.57 14.86 22 13.43 20.57 12 17 15.57 8.43 7 12 3.43 10.57 2 9.14 3.43 7.71 2 5.57 4.14 4.14 2.71 2.71 4.14l1.43 1.43L2 7.71l1.43 1.43L2 10.57 3.43 12 7 8.43 15.57 17 12 20.57 13.43 22l1.43-1.43L16.29 22l2.14-2.14 1.43 1.43 1.43-1.43-1.43-1.43L22 16.29z';
const ic = n => `<svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><path d="${I[n] || ''}"/></svg>`;
const $ = s => document.querySelector(s);
const $$ = s => [...document.querySelectorAll(s)];
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const pad = n => String(n).padStart(2, '0');
const ymd = (d = new Date()) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const daysTo = s => Math.round((new Date(s + 'T00:00') - new Date(ymd() + 'T00:00')) / 864e5);
const euro = n => new Intl.NumberFormat('el-GR', { style: 'currency', currency: 'EUR', maximumFractionDigits: 0 }).format(Math.round(n));

const ALL_APPS = [
  { k: 'finance', name: 'Finance', icon: 'wallet', c: 'var(--fin)', tint: 'var(--fin-t)', src: 'finance/index.html' },
  { k: 'pets', name: 'Pets', icon: 'paw', c: 'var(--pet)', tint: 'var(--pet-t)', src: 'pets/index.html' },
  { k: 'groceries', name: 'Groceries', icon: 'cart', c: 'var(--gro)', tint: 'var(--gro-t)', src: 'groceries/index.html' },
  { k: 'travel', name: 'Travel', icon: 'plane', c: 'var(--trv)', tint: 'var(--trv-t)', src: 'travel/index.html' },
  { k: 'workouts', name: 'Workouts', icon: 'dumbbell', c: 'var(--wk)', tint: 'var(--wk-t)', src: 'workouts/index.html' },
  { k: 'glow', name: 'Glow-up', icon: 'star', c: '#c4506b', tint: 'color-mix(in srgb, #c4506b 18%, transparent)', src: 'glow/index.html', only: ['kyriaki.pf@gmail.com'] },
];
let APPS = ALL_APPS.filter(a => !a.only);
const app = k => APPS.find(a => a.k === k);
const isSoon = a => !!a.soon || (!!a.beta && !a.beta.includes(((user && user.email) || '').toLowerCase()));
let favs; try { favs = JSON.parse(localStorage.getItem('hubFavs')) || ['finance', 'pets']; } catch (e) { favs = ['finance', 'pets']; }
let current = 'home', user = null;

document.querySelectorAll('[data-i]').forEach(e => e.innerHTML = ic(e.dataset.i));

/* ---------- what each app wants you to know (read from the running apps) ---------- */
const frames = {};
const appState = k => { try { return frames[k] && frames[k].contentWindow; } catch (e) { return null; } };

function petsInfo() {
  const w = appState('pets'), C = w && w.__cat;
  if (!C || !C.S.loaded) return { items: [], glance: 'Waking up…' };
  const D = C.S, t = ymd(), now = new Date(), hm = `${pad(now.getHours())}:${pad(now.getMinutes())}`;
  const cats = D.cats, nm = id => (cats.find(c => c.id === id) || {}).name;
  const names = ids => ids.length === cats.length && ids.length > 1 ? 'All cats' : ids.map(nm).join(' & ');
  const items = []; let next = null;
  [['midday', '13:30', 'Midday'], ['evening', '19:30', 'Evening']].forEach(([k, time, label]) => {
    const missing = cats.filter(c => !D.meals.some(m => m.cat_id === c.id && m.day === t && m.slot === k)).map(c => c.id);
    if (!missing.length) return;
    if (hm >= time) items.push({ app: 'pets', urgent: true, icon: 'paw', t: `${label} meal is due`, s: `${names(missing)} · ${time}` });
    else if (!next) next = `${label} meal at ${time}`;
  });
  D.meds.filter(m => m.active && m.kind !== 'as_needed' && m.start_date <= t && (!m.end_date || m.end_date >= t) &&
    Math.round((Date.parse(t) - Date.parse(m.start_date)) / 864e5) % (Number(m.every_days) || 1) === 0).forEach(m => {
    (m.times && m.times.length ? m.times : ['day']).forEach(k => {
      if (k !== 'day' && k > hm) return;
      const given = D.events.some(e => e.kind === 'med_given' && e.ref_id === m.id && e.label === k && ymd(new Date(e.at)) === t);
      if (!given) items.push({ app: 'pets', urgent: true, icon: 'pill', t: `${m.name} for ${nm(m.cat_id)}`, s: k === 'day' ? 'Any time today' : `Due at ${k}` });
    });
  });
  const latest = {}, groups = {};
  D.health.forEach(r => { const key = `${r.cat_id}|${r.kind}|${r.title.trim().toLowerCase()}`; if (!latest[key] || r.on_date > latest[key].on_date) latest[key] = r; });
  D.health.forEach(r => { if (r.kind === 'vet' && r.on_date >= t && !r.done_at) latest['v' + r.id] = r; });
  Object.values(latest).forEach(r => {
    if (r.kind === 'vet') { if (r.on_date >= t && !r.done_at && daysTo(r.on_date) <= 3) (groups['v' + r.title + r.on_date] ||= { r, d: daysTo(r.on_date), ids: [], vet: true }).ids.push(r.cat_id); return; }
    if (r.next_due && daysTo(r.next_due) <= 7) (groups[r.title + r.next_due] ||= { r, d: daysTo(r.next_due), ids: [] }).ids.push(r.cat_id);
  });
  Object.values(groups).sort((a, b) => a.d - b.d).forEach(g => {
    const ids = [...new Set(g.ids)];
    const when = g.d < 0 ? `${-g.d} days overdue` : g.d === 0 ? 'today' : g.d === 1 ? 'tomorrow' : `in ${g.d} days`;
    items.push(g.vet ? { app: 'pets', urgent: g.d <= 0, icon: 'cat', t: `Vet: ${g.r.title} ${when}`, s: `${names(ids)}${g.r.appt_time ? ' · ' + g.r.appt_time : ''}` }
      : { app: 'pets', urgent: g.d <= 0, icon: 'vaccine', t: `${g.r.title} ${g.d < 0 ? 'is overdue' : 'due ' + when}`, s: `${names(ids)}${g.d < 0 ? ' · ' + when : ''}` });
  });
  const due = items.find(i => /meal is due/.test(i.t));
  const glance = due ? `<b>${esc(due.t.replace(' is due', ''))}</b> is due` : items.length ? `<b>${items.length} thing${items.length > 1 ? 's' : ''}</b> need${items.length > 1 ? '' : 's'} you` : next ? `Next: <b>${esc(next)}</b>` : '<b>All fed</b> and happy';
  return { items, glance, D };
}
function financeInfo() {
  const w = appState('finance'), F = w && w.__nestFinance;
  const sum = F && F.summary && F.summary();
  if (!sum) return { items: [], glance: 'Waking up…' };
  const items = [];
  sum.cats.forEach(c => {
    if (c.spent / c.budget >= .85) items.push({ app: 'finance', urgent: c.spent > c.budget, icon: 'wallet',
      t: c.spent > c.budget ? `${c.name}: ${euro(c.spent - c.budget)} over budget` : `${c.name}: only ${euro(c.budget - c.spent)} left`, s: `${Math.round(c.spent / c.budget * 100)}% of your budget used` });
  });
  sum.bills.forEach(b => items.push({ app: 'finance', icon: 'receipt', t: `${b.name} bill to log`, s: b.max ? `Usually ${euro(b.min)}–${euro(b.max)}` : 'Waiting for the amount' }));
  return { items, rest: sum.left, glance: `<b>${euro(sum.left)}</b> left · ${sum.daysLeft} day${sum.daysLeft === 1 ? '' : 's'} to go` };
}
function groceriesInfo() {
  const w = appState('groceries'), G = w && w.__groc;
  if (!G || !G.S.loaded) return { items: [], glance: 'Waking up…' };
  const todo = G.S.items.filter(i => !i.done), open = todo.length;
  const names = todo.slice(0, 3).map(i => i.name).join(', ') + (open > 3 ? ` +${open - 3} more` : '');
  const items = open ? [{ app: 'groceries', icon: 'cart', t: `${open} thing${open > 1 ? 's' : ''} on the shopping list`, s: '' }] : [];
  return { items, open, glance: open ? `<b>${open} thing${open > 1 ? 's' : ''}</b> to get` : G.S.items.length ? '<b>All crossed off</b>' : 'The list is empty' };
}

function travelInfo() {
  const w = appState('travel'), T = w && w.__trv;
  if (!T || !T.S.loaded) return { items: [], glance: 'Waking up…' };
  const up = T.S.trips.filter(t => daysTo(t.end_date || t.start_date) >= 0).sort((a, b) => a.start_date < b.start_date ? -1 : 1), t = up[0];
  if (!t) return { items: [], glance: 'No trips planned' };
  const d = daysTo(t.start_date), name = t.name || (t.cities || [])[0] || t.country, st = T.tripStats(t);
  const whenTxt = d > 1 ? `in ${d} days` : d === 1 ? 'tomorrow' : d === 0 ? 'today' : 'now';
  const items = d <= 30 ? [{ app: 'travel', icon: 'plane', urgent: d <= 7 && st.toBook > 0, t: `${name} ${whenTxt}`, s: st.toBook ? `${st.toBook} still to book` : st.open ? `${st.open} thing${st.open > 1 ? 's' : ''} to do` : 'All booked' }] : [];
  // money and deadlines on any trip: payments due within a week, free cancellation ending within 3 days
  T.S.items.filter(i => i.kind === 'stay' && i.status === 'booked').forEach(i => {
    const x = i.data || {}, nm = x.name || i.title;
    if (x.pay === 'later' && x.pay_by) { const p = daysTo(x.pay_by); if (p <= 7) items.push({ app: 'travel', icon: 'wallet', urgent: p <= 2, t: `Pay ${nm}${x.pay_amount ? ' · ' + x.pay_amount : ''}`, s: p < 0 ? `${-p} days overdue` : p === 0 ? 'Due today' : p === 1 ? 'Due tomorrow' : `Due in ${p} days` }); }
    if (x.cancel_until) { const c = daysTo(x.cancel_until); if (c >= 0 && c <= 3) items.push({ app: 'travel', icon: 'plane', urgent: c <= 1, t: `Free cancellation ends ${c === 0 ? 'today' : c === 1 ? 'tomorrow' : `in ${c} days`}`, s: nm }); }
  });
  return { items, glance: `<b>${esc(name)}</b> ${whenTxt}` };
}

function workoutsInfo() {
  const w = appState('workouts'), W = w && w.__wk;
  if (!W || !W.S.loaded) return { items: [], glance: 'Waking up…' };
  const list = W.today(), left = list.filter(m => !m.done);
  if (!list.length) return { items: [], glance: '<b>Rest day</b>' };
  const items = left.length ? [{ app: 'workouts', icon: 'dumbbell', t: `${left.length} move${left.length > 1 ? 's' : ''} left today`, s: '' }] : [];
  return { items, glance: left.length ? `<b>${list.length - left.length} of ${list.length}</b> done today` : '<b>All done</b> today' };
}

/* ---------- the bird's little remarks ---------- */
const GENERAL = ['Tweet!', 'Chirp chirp', 'Everything’s cosy in here', 'Home sweet nest', 'I’d make you tea if I had hands',
  'Small bird, big plans', 'Saving up for that house!',
  'Wanted level: ★★★★★ (a cat knocked a glass over)', 'GTA or chores? …Chores first'];
let lastLine = '';
const pick = a => a[Math.floor(Math.random() * a.length)];
function birdContext() {
  const out = [], now = new Date(), h = now.getHours(), dow = now.getDay(), t = ymd();
  const p = petsInfo(), P = p.D;
  if (P) {
    const nm = id => (P.cats.find(c => c.id === id) || {}).name;
    const due = p.items.find(i => /meal is due/.test(i.t));
    if (due) out.push('Vice City can wait. The cats can’t', 'Someone’s tummy is rumbling…', `Psst, it’s ${due.t.split(' ')[0].toLowerCase()} meal o’clock`, 'The cats are staring at their bowls');
    const todays = P.meals.filter(m => m.day === t);
    const everyCatAte = P.cats.length && P.cats.every(c => todays.some(m => m.cat_id === c.id));
    if (everyCatAte && !due) out.push('All cats fed. You’re a great cat parent', 'Bowls empty, hearts full');
    if (everyCatAte && todays.every(m => m.amount === 'all')) out.push('Clean bowls all round!');
    if (!todays.length && h >= 9) out.push('Have you fed the cats?');
    const med = p.items.find(i => i.icon === 'pill'); if (med) out.push(`Don’t forget: ${med.t}`);
    const over = p.items.find(i => /overdue/.test(i.t) && i.icon === 'vaccine'); if (over) out.push(`${over.t.replace(' is overdue', '')} is overdue. The fleas are taking notes`);
    const vet = p.items.find(i => /^Vet:/.test(i.t)); if (vet) out.push(/today|tomorrow/.test(vet.t) ? 'Vet trip coming up. Hide the carrier!' : 'A vet visit is on the calendar');
    const puke = P.events.find(e => e.kind === 'vomit' && ymd(new Date(e.at)) === t); if (puke) out.push(`Rough day for ${nm(puke.cat_id)}. Extra cuddles?`);
  }
  if (h >= 5 && h < 10) out.push('Coffee first, then cats');
  if (h >= 23 || h < 5) out.push('The nest is sleeping. Shh…', 'Wasted? No, just sleepy', 'One more mission, then bed');
  if (dow === 5) out.push('Happy Friday!');
  if (dow === 0 || dow === 6) out.push('Lazy weekend vibes', 'Weekend plan: Leonida and cat naps');
  if (!p.items.some(i => i.urgent)) out.push('All quiet in the nest', 'Nothing to do. Put your feet up');
  return out;
}
function birdLine() {
  const ctx = birdContext(); let line, n = 0;
  do { line = ctx.length && Math.random() < .7 ? pick(ctx) : pick(GENERAL); } while (line === lastLine && n++ < 8);
  return (lastLine = line);
}

/* ---------- home ---------- */
function drawHome() {
  if (!user) return;
  const h = new Date().getHours();
  $('#greet').textContent = h < 5 ? 'Still up?' : h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening';
  const p = petsInfo(), f = financeInfo(), g = groceriesInfo(), tr = isSoon(app('travel')) ? { items: [], glance: '' } : travelInfo(), wo = workoutsInfo();
  // money stays inside Finance: no budget rows or numbers on the home screen
  const all = [...p.items, ...g.items, ...tr.items, ...wo.items], byUrgency = (a, b) => (b.urgent ? 1 : 0) - (a.urgent ? 1 : 0);
  // urgent first; every app with something to say gets a row early on. Shown 3 at a time.
  const sorted = [...all].sort(byUrgency);
  const seen = new Map(); sorted.forEach(i => { if (!seen.has(i.app)) seen.set(i.app, i); });
  const items = [...seen.values(), ...sorted.filter(i => ![...seen.values()].includes(i))].slice(0, 12).sort(byUrgency);
  const n = all.filter(i => i.urgent).length;
  $('#date').textContent = new Date().toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' }) + ' · ' +
    (n === 0 ? 'all quiet in the nest' : n === 1 ? 'one thing needs you' : `${n} things need you`);
  const row = i => { const a = app(i.app); return `<button class="trow ${i.urgent ? 'urgent' : ''}" data-open="${i.app}">
      <span class="dot" style="background:${a.tint};color:${a.c}">${ic(i.icon)}</span><span><div class="t">${esc(i.t)}</div><div class="s">${a.name}${i.s ? ' · ' + esc(i.s) : ''}</div></span><span class="go">${ic('chev-right')}</span></button>`; };
  const pages = []; for (let k = 0; k < items.length; k += 3) pages.push(items.slice(k, k + 3));
  feedPages = pages.length; if (feedPage >= feedPages) feedPage = 0;
  $('#feed').innerHTML = items.length ? `<div class="pages" id="pages">${pages.map(pg => `<div class="pg">${pg.map(row).join('')}</div>`).join('')}</div>
      ${pages.length > 1 ? `<div class="dots">${pages.map((_, k) => `<i class="${k === feedPage ? 'on' : ''}"></i>`).join('')}</div>` : ''}`
    : `<div class="calm"><span class="dot">${ic('leaf')}</span>Nothing needs you right now. Put the kettle on.</div>`;
  const pg = $('#pages'); if (pg && feedPage) pg.scrollLeft = feedPage * pg.clientWidth;
  const gl = { pets: p.glance, finance: '', groceries: g.glance, travel: tr.glance, workouts: wo.glance,
    glow: (appState('glow') && appState('glow').__glow && appState('glow').__glow.glance()) || '' };
  $('#grid').innerHTML = APPS.map(a => isSoon(a)
    ? `<div class="tile soon"><span class="head"><span class="blob">${ic(a.icon)}</span><span class="name">${a.name}</span></span><span class="egg">Hatching soon</span></div>`
    : `<button class="tile" style="--c:${a.c}" data-open="${a.k}"><span class="head"><span class="blob" style="background:${a.c}">${ic(a.icon)}</span><span class="name">${a.name}</span></span>
        <span class="glance">${gl[a.k]}</span><span class="mark" aria-hidden="true"></span>
        ${favs.includes(a.k) ? `<span class="fav on" aria-label="Pinned">${ic('star')}</span>` : ''}</button>`).join('');
}
/* the "today" list: 3 rows a page, swipe or wait for the next page */
let feedPage = 0, feedPages = 0, feedTouched = 0;
document.addEventListener('scroll', e => {
  if (e.target.id !== 'pages') return;
  const pg = e.target, k = Math.round(pg.scrollLeft / pg.clientWidth);
  if (k !== feedPage) { feedPage = k; $$('#feed .dots i').forEach((d, j) => d.classList.toggle('on', j === k)); }
}, true);
document.addEventListener('pointerdown', e => { if (e.target.closest('#pages')) feedTouched = Date.now(); }, true);
setInterval(() => {
  const pg = $('#pages'); if (current !== 'home' || !pg || feedPages < 2 || Date.now() - feedTouched < 8000 || document.hidden) return;
  pg.scrollTo({ left: ((feedPage + 1) % feedPages) * pg.clientWidth, behavior: 'smooth' });
}, 5000);
let homeTimer;
const drawHomeSoon = () => { clearTimeout(homeTimer); homeTimer = setTimeout(() => { if (current === 'home') drawHome(); }, 250); };

/* ---------- apps ---------- */
function frame(k) {
  if (frames[k]) return frames[k];
  const f = document.createElement('iframe');
  f.src = app(k).src + '?v=' + encodeURIComponent(VERSION); f.title = app(k).name; f.className = 'off';
  f.addEventListener('load', () => setTimeout(drawHomeSoon, 600));
  $('#frames').appendChild(f); frames[k] = f;
  return f;
}
function dropFrames() { Object.values(frames).forEach(f => f.remove()); Object.keys(frames).forEach(k => delete frames[k]); }
const pickers = {};
function drawPicker() {
  const p = pickers[current], el = $('#picker');
  if (!p || (p.kind === 'none' && !p.back)) { el.hidden = true; return; }
  el.hidden = false;
  el.classList.toggle('isseg', p.kind !== 'picker');
  const back = p.back ? `<button class="pk-back" data-bridge="back" aria-label="Back">${ic('chev-left')}</button>` : '';
  if (p.kind === 'action') { el.innerHTML = back + `<button class="sg act" data-bridge="action">${ic('plus')} ${esc(p.label)}</button>`; return; }
  if (p.kind === 'seg') { el.innerHTML = back + p.options.map((o, i) => `<button class="sg ${o.on ? 'on' : ''}" data-seg="${i}">${esc(o.label)}${o.count ? `<i class="cnt">${esc(o.count)}</i>` : ''}</button>`).join(''); return; }
  if (p.kind === 'none') { el.innerHTML = back; return; }
  el.innerHTML = `<button data-pick="prev" ${p.prev ? '' : 'disabled'} aria-label="Earlier">${ic('chev-left')}</button>
    <button class="pl ${p.today ? 'jump' : ''}" data-pick="today" ${p.today ? 'aria-label="Back to today"' : 'disabled style="opacity:1"'}>${esc(p.label)}</button>
    <button data-pick="next" ${p.next ? '' : 'disabled'} aria-label="Later">${ic('chev-right')}</button>`;
}
window.addEventListener('message', e => {
  const d = e.data || {}; if (d.nest === 'quick-ok') { quickDone = d.what; return; } if (d.nest !== 'header') return;
  const k = Object.keys(frames).find(key => frames[key].contentWindow === e.source); if (!k) return;
  pickers[k] = d; if (k === current) drawPicker(); else drawHomeSoon();
  if (k === current) { $('#s-app').classList.toggle('arcade', d.tone === 'arcade'); $('#s-app').classList.toggle('ticket', d.tone === 'ticket'); syncBack(Date.now() - lastPop > 800); }
});
function open(k) {
  closeSheet();
  if (k === current) return;
  if (k === 'home') { $('#s-app').classList.add('hidden'); $('#s-home').classList.remove('hidden'); current = 'home'; drawHome(); syncBack(true); return; }
  const a = app(k); if (!a || isSoon(a)) return;
  frame(k);
  Object.entries(frames).forEach(([key, f]) => f.classList.toggle('off', key !== k));
  $('#pill').innerHTML = `${a.name}<span class="chev">${ic('chev-down')}</span>`;
  $('#s-home').classList.add('hidden'); $('#s-app').classList.remove('hidden'); current = k;
  $('#s-app').classList.toggle('arcade', (pickers[k] || {}).tone === 'arcade'); $('#s-app').classList.toggle('ticket', (pickers[k] || {}).tone === 'ticket');
  drawPicker(); try { frames[k].contentWindow.postMessage({ nest: 'reset' }, '*'); } catch (e) {}
  syncBack(true);
}
/* ---------- the phone's back button: closes what's open, goes back inside an app, then to the Nest home
   screen. Only from the home screen does it leave Nest. Each level (an app, a sheet, a page inside an app)
   gets one history entry, added while you tap, so Android's back button never skips over it. ---------- */
let pushed = 0, skip = 0, lastPop = 0;
const hubSheet = () => $('#sheet').classList.contains('on');
function wantDepth() {
  const p = current === 'home' ? {} : pickers[current] || {};
  return (current === 'home' ? 0 : 1) + (hubSheet() ? 1 : 0) + (p.sheet ? 1 : 0) + (p.back ? 1 : 0);
}
function syncBack(up) {
  const want = wantDepth();
  if (up) while (pushed < want) { try { history.pushState({ nest: ++pushed }, ''); } catch (e) { break; } }
  if (pushed > want) { const n = pushed - want; pushed = want; skip++; history.go(-n); }
}
// after a reload the page may sit on one of our old entries: step back to the start
if (history.state && history.state.nest > 0) { skip++; history.go(-history.state.nest); }
window.addEventListener('popstate', e => {
  if (skip) { skip--; return; }
  const n = (e.state && e.state.nest) || 0;
  if (n >= pushed) return;
  pushed = n; lastPop = Date.now();
  if (hubSheet()) { closeSheet(); return; }
  if (current === 'home') return;
  const p = pickers[current] || {};
  if (p.sheet) { try { frames[current].contentWindow.postMessage({ nest: 'hwback' }, '*'); } catch (er) {} return; }
  if (p.back) { try { frames[current].contentWindow.postMessage({ nest: 'back' }, '*'); } catch (er) {} return; }
  open('home');
});

/* ---------- sheets ---------- */
function openSheet(html) { $('#sheet').innerHTML = `<div class="grab"></div>` + html; $('#scrim').classList.add('on'); $('#sheet').classList.add('on'); syncBack(true); }
function closeSheet() { $('#scrim').classList.remove('on'); $('#sheet').classList.remove('on'); syncBack(false); }
function switcher() {
  const pinned = APPS.filter(a => favs.includes(a.k) && !isSoon(a)), others = APPS.filter(a => !favs.includes(a.k) || isSoon(a));
  openSheet(`<h2>Where to?</h2>
    ${pinned.length ? `<div class="favrow">${pinned.map(a => `<button class="fv ${current === a.k ? 'cur' : ''}" data-open="${a.k}"><span class="blob" style="background:${a.c}">${ic(a.icon)}</span>${a.name}</button>`).join('')}</div>` : ''}
    ${others.length ? `<div class="lbl" style="margin-top:${pinned.length ? 14 : 0}px">${pinned.length ? 'More apps' : 'All apps'}</div><div class="list">${others.map(a => isSoon(a)
      ? `<div class="li soon"><span class="dot">${ic(a.icon)}</span>${a.name}<span class="muted">Hatching soon</span></div>`
      : `<button class="li" data-open="${a.k}"><span class="dot" style="background:${a.c}">${ic(a.icon)}</span>${a.name}</button>`).join('')}</div>` : ''}`);
}
function settings() {
  openSheet(`<h2>Nest</h2>
    <div class="list"><div class="li">${ic('cat')} <span>Signed in as<br><span style="font-weight:600;color:var(--muted)">${esc(user?.email)}</span></span></div>
      <div class="li">${ic('moon')} Appearance<div class="seg3" id="st-theme">${[['auto', 'Auto'], ['light', 'Light'], ['dark', 'Dark']].map(([k, t]) => `<button data-th="${k}" class="${(window.NEST_THEME ? NEST_THEME.get() : 'auto') === k ? 'on' : ''}">${t}</button>`).join('')}</div></div>
      <button class="li" id="st-update">${ic('refresh')} Check for updates<span class="muted">v${esc(VERSION)}</span></button>
      <button class="li" id="st-out" style="color:var(--bad)">${ic('logout')} Sign out</button></div>`);
  $('#st-theme').onclick = e => { const k = e.target.closest('[data-th]')?.dataset.th; if (!k || !window.NEST_THEME) return;
    NEST_THEME.set(k); $$('#st-theme button').forEach(x => x.classList.toggle('on', x.dataset.th === k));
    $$('#frames iframe').forEach(f => { try { f.contentWindow.NEST_THEME && f.contentWindow.NEST_THEME.apply(); } catch (err) {} }); };
  $('#st-update').onclick = async () => { closeSheet(); if (!(await checkVersion(true))) toast('You have the newest version'); };
  $('#st-out').onclick = async () => { closeSheet(); await sb.auth.signOut(); };
}
let tt; function toast(t) { const e = $('#toast'); e.textContent = t; e.classList.add('on'); clearTimeout(tt); tt = setTimeout(() => e.classList.remove('on'), 2000); }

/* ---------- sign in ---------- */
function showLogin(msg) {
  $('#s-login').classList.remove('hidden'); $('#s-home').classList.add('hidden'); $('#s-app').classList.add('hidden');
  $('#lg-err').textContent = msg || '';
}
$('#login-form').onsubmit = async e => {
  e.preventDefault();
  const btn = $('#lg-btn'); btn.disabled = true; $('#lg-err').textContent = '';
  const { error } = await sb.auth.signInWithPassword({ email: $('#lg-email').value.trim(), password: $('#lg-pass').value });
  btn.disabled = false;
  if (error) $('#lg-err').textContent = error.message === 'Invalid login credentials' ? 'Wrong email or password.' : error.message;
};
$('#lg-forgot').onclick = async () => {
  const email = $('#lg-email').value.trim();
  if (!email) { $('#lg-err').textContent = 'Type your email first.'; return; }
  const { error } = await sb.auth.resetPasswordForEmail(email, { redirectTo: location.origin + location.pathname });
  $('#lg-err').textContent = error ? error.message : 'Check your email for a reset link.';
};
function newPassword() {
  openSheet(`<h2>Set a new password</h2><label class="f"><span>New password</span><input class="inp" type="password" id="np" autocomplete="new-password"></label>
    <button class="btn" id="np-save">Save password</button><div class="err" id="np-err"></div>`);
  $('#np-save').onclick = async () => {
    const p = $('#np').value; if (p.length < 6) { $('#np-err').textContent = 'At least 6 characters'; return; }
    const { error } = await sb.auth.updateUser({ password: p });
    if (error) { $('#np-err').textContent = error.message; return; }
    closeSheet(); toast('Password updated');
  };
}
function signedIn(u) {
  user = u;
  APPS = ALL_APPS.filter(a => !a.only || a.only.includes((u.email || '').toLowerCase()));
  $('#s-login').classList.add('hidden'); $('#boot').hidden = true;
  current = 'app-none'; open('home');
  setTimeout(runQuick, 0);
  APPS.filter(a => !isSoon(a)).forEach(a => frame(a.k)); // warm the apps up in the background
}
/* ---------- shortcut on the Nest icon (hold it): scan a receipt ---------- */
const QUICK = { scan: 'finance' };
let quick = new URLSearchParams(location.search).get('quick'), quickDone = null;
if (!QUICK[quick]) quick = null; else try { history.replaceState(null, '', location.pathname); } catch (e) {}
function runQuick() {
  if (!quick || !user) return;
  const what = quick, k = QUICK[what]; quick = null;
  if (isSoon(app(k))) return;
  open(k); let n = 0;
  const t = setInterval(() => { if (++n > 80 || quickDone === what) { clearInterval(t); return; } try { frames[k].contentWindow.postMessage({ nest: 'quick', what }, '*'); } catch (e) {} }, 250);
}
sb.auth.onAuthStateChange((event, session) => {
  if (event === 'PASSWORD_RECOVERY') setTimeout(newPassword, 300);
  const u = session?.user || null;
  if ((u?.id || null) === (user?.id || null)) return;
  if (u) signedIn(u);
  else { user = null; APPS = ALL_APPS.filter(a => !a.only); dropFrames(); $('#boot').hidden = true; showLogin(); }
});
sb.auth.getSession().then(({ data }) => { if (!data.session) { $('#boot').hidden = true; showLogin(); } });

/* ---------- taps ---------- */
document.addEventListener('click', e => {
  if (held) { held = false; e.preventDefault(); return; }
  if (e.target.closest('#pinhint')) { toast('Pinned apps show first in “Where to?”'); return; }
  const o = e.target.closest('[data-open]'); if (o) { open(o.dataset.open); return; }
  const sg = e.target.closest('[data-seg]');
  if (sg) { frames[current]?.contentWindow.postMessage({ nest: 'seg', i: +sg.dataset.seg }, '*'); return; }
  const br = e.target.closest('[data-bridge]');
  if (br) { frames[current]?.contentWindow.postMessage({ nest: br.dataset.bridge }, '*'); return; }
  const pk = e.target.closest('[data-pick]');
  if (pk) { if (!pk.disabled) frames[current]?.contentWindow.postMessage({ nest: 'pick', dir: pk.dataset.pick }, '*'); return; }
  if (e.target.closest('#homebtn')) { open('home'); return; }
  if (e.target.closest('#pill')) { switcher(); return; }
  if (e.target.closest('#gear')) { settings(); return; }
  if (e.target.closest('#scrim')) { closeSheet(); return; }
  if (e.target.closest('#bird')) { const b = $('#bird .ic'); b.style.animation = 'none'; void b.offsetWidth; b.style.animation = 'wiggle .5s'; setTimeout(() => b.style.animation = '', 600); toast(birdLine()); }
});
/* ---------- hold an app to pin it ---------- */
let held = false, holdT = null, holdXY = null;
function pin(k) {
  favs = favs.includes(k) ? favs.filter(x => x !== k) : [...favs, k];
  try { localStorage.setItem('hubFavs', JSON.stringify(favs)); } catch (er) {}
  if (navigator.vibrate) navigator.vibrate(12);
  drawHome();
  const t = document.querySelector(`.tile[data-open="${k}"]`); if (t) t.classList.add(favs.includes(k) ? 'pinned-now' : 'unpinned-now');
  toast(favs.includes(k) ? `${app(k).name} pinned` : `${app(k).name} unpinned`);
}
document.addEventListener('pointerdown', e => {
  held = false;
  const t = e.target.closest('.tile[data-open]'); if (!t) return;
  holdXY = [e.clientX, e.clientY]; t.classList.add('holding');
  holdT = setTimeout(() => { holdT = null; held = true; t.classList.remove('holding'); pin(t.dataset.open); }, 480);
});
const stopHold = () => { clearTimeout(holdT); holdT = null; document.querySelectorAll('.tile.holding').forEach(x => x.classList.remove('holding')); };
document.addEventListener('pointermove', e => { if (holdT && holdXY && Math.hypot(e.clientX - holdXY[0], e.clientY - holdXY[1]) > 8) stopHold(); });
['pointerup', 'pointercancel', 'scroll'].forEach(ev => document.addEventListener(ev, stopHold, true));
document.addEventListener('contextmenu', e => { if (e.target.closest('.tile')) e.preventDefault(); });
setInterval(() => { if (current === 'home') drawHome(); }, 60000);
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') { drawHomeSoon(); checkVersion(); } });

/* ---------- new version ---------- */
let updateShown = false;
async function checkVersion(force) {
  if (updateShown && !force) return true;
  try {
    const v = (await (await fetch('version.txt?t=' + Date.now(), { cache: 'no-store' })).text()).trim();
    if (v && v > VERSION && /^[\w.-]{1,40}$/.test(v)) { showUpdate(); return true; }
  } catch (e) {}
  return false;
}
function showUpdate() {
  if (updateShown) return; updateShown = true;
  const bar = document.createElement('div'); bar.id = 'update-bar';
  bar.innerHTML = `<span>A new version is ready</span><button>Update</button>`;
  bar.querySelector('button').onclick = async () => {
    bar.querySelector('button').textContent = 'Updating…';
    try { const reg = await navigator.serviceWorker?.getRegistration(); if (reg) await reg.update(); if (window.caches) for (const k of await caches.keys()) await caches.delete(k); } catch (e) {}
    location.reload();
  };
  document.body.appendChild(bar);
}
setInterval(checkVersion, 5 * 60000);
checkVersion();
if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(() => {});
window.__nest = { frames, drawHome, birdContext, sb };
})();
