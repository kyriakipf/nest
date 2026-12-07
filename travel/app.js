/* Nest Travel: plan a trip day by day, see what's left to book, keep the places you want to go. */
(() => {
'use strict';
const CFG = window.NEST_CONFIG;
const sb = window.supabase.createClient(CFG.url, CFG.key);
const I = window.TRAVEL_ICONS || {};
const ic = n => `<svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><path d="${I[n] || ''}"/></svg>`;
const $ = s => document.querySelector(s);
const $$ = s => [...document.querySelectorAll(s)];
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const pad = n => String(n).padStart(2, '0');
const ymd = (d = new Date()) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const addDays = (s, n) => { const d = new Date(s + 'T12:00'); d.setDate(d.getDate() + n); return ymd(d); };
const daysTo = s => Math.round((new Date(s + 'T00:00') - new Date(ymd() + 'T00:00')) / 864e5);
const daysBetween = (a, b) => Math.round((new Date(b + 'T12:00') - new Date(a + 'T12:00')) / 864e5);
const S = { user: null, hid: null, trips: [], items: [], loaded: false, trip: null, tab: 'plan', mapOpen: true };

/* ---------- time zones ---------- */
const HOME_TZ = Intl.DateTimeFormat().resolvedOptions().timeZone || 'Europe/Athens';
const ZONES = (Intl.supportedValuesOf ? Intl.supportedValuesOf('timeZone') : [HOME_TZ]);
const tzName = tz => (tz || '').split('/').pop().replace(/_/g, ' ');
function tzOffset(tz, ms) {
  try {
    const p = Object.fromEntries(new Intl.DateTimeFormat('en-US', { timeZone: tz, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit' })
      .formatToParts(new Date(ms)).map(x => [x.type, x.value]));
    return (Date.UTC(+p.year, p.month - 1, +p.day, +p.hour % 24, +p.minute, +p.second) - ms) / 6e4;
  } catch (e) { return 0; }
}
function toUTC(date, time, tz) {
  if (!date) return null;
  const [y, m, d] = date.split('-').map(Number), [hh, mm] = (time || '00:00').split(':').map(Number);
  const z = tz || HOME_TZ, guess = Date.UTC(y, m - 1, d, hh, mm), t = guess - tzOffset(z, guess) * 6e4;
  return t - (tzOffset(z, t) - tzOffset(z, guess)) * 6e4;
}
const dur = ms => { const m = Math.round(ms / 6e4); return m < 60 ? `${m}m` : `${Math.floor(m / 60)}h${m % 60 ? ' ' + (m % 60) + 'm' : ''}`; };
const fmtDay = s => s ? new Date(s + 'T12:00').toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' }) : '';
const fmtShort = s => s ? new Date(s + 'T12:00').toLocaleDateString('en-GB', { day: 'numeric', month: 'short' }) : '';
const code3 = s => { const m = String(s || '').match(/\(([A-Za-z]{3})\)/); return (m ? m[1] : String(s || '').replace(/[^\p{L}]/gu, '').slice(0, 3)).toUpperCase() || '···'; };
const cityOnly = s => String(s || '').replace(/\s*\([A-Za-z]{3}\)\s*/, '').trim();
const same = (a, b) => cityOnly(a).toLowerCase() === cityOnly(b).toLowerCase();

/* ---------- kinds ---------- */
const MODES = { plane: 'Plane', train: 'Train', bus: 'Bus', ferry: 'Ferry', car: 'Car' };
const ACTS = { tour: ['Tour', 'walk'], sight: ['Sight', 'sight'], food: ['Food', 'food'], event: ['Ticket', 'ticket'], other: ['Other', 'pin'] };
const PLACES = { food: ['Food', 'food'], sight: ['Sight', 'sight'], bar: ['Bar', 'bar'], shop: ['Shop', 'shop'], nature: ['Nature', 'tree'], other: ['Other', 'pin'] };
const VIA = { booking: 'Booking.com', airbnb: 'Airbnb', direct: 'Direct', other: 'Other' };
const itemIcon = i => i.kind === 'transport' ? (i.data.mode || 'plane') : i.kind === 'stay' ? 'bed' : i.kind === 'activity' ? (ACTS[i.data.type] || ACTS.other)[1] : i.kind === 'place' ? (PLACES[i.data.cat] || PLACES.other)[1] : 'circle';
const startUTC = i => i.kind === 'transport' ? toUTC(i.data.dep_date, i.data.dep_time, i.data.dep_tz) : i.kind === 'stay' ? toUTC(i.data.in_date, i.data.in_time || '15:00', i.data.in_tz) : toUTC(i.data.date, i.data.time || '23:59', i.data.tz);

const tripItems = (id = S.trip) => S.items.filter(i => i.trip_id === id);
const trip = (id = S.trip) => S.trips.find(t => t.id === id);

/* ---------- the plan: where you sleep each night, and day trips ---------- */
// plan = { segments: [{ city, nights }], daytrips: [{ date, city }] }; you leave from and return to trip.from_city
const planOf = t => {
  const p = t.plan && t.plan.segments && t.plan.segments.length ? t.plan : { segments: (t.cities && t.cities.length ? t.cities : [t.country || 'Somewhere']).map((c, k, a) => ({ city: c, nights: k === a.length - 1 ? Math.max(1, daysBetween(t.start_date, t.end_date || t.start_date) - (a.length - 1)) : 1 })), daytrips: [] };
  return { segments: p.segments.map(s => ({ ...s })), daytrips: (p.daytrips || []).map(d => ({ ...d })) };
};
const nightsOf = p => p.segments.reduce((a, s) => a + (+s.nights || 0), 0);
function days(t) { // one entry per calendar day of the trip
  const p = planOf(t), out = [], total = nightsOf(p);
  let n = 0;
  p.segments.forEach((s, si) => { for (let k = 0; k < s.nights; k++) out.push({ date: addDays(t.start_date, n++), city: s.city, seg: si, first: k === 0 }); });
  out.push({ date: addDays(t.start_date, total), city: p.segments[p.segments.length - 1].city, seg: p.segments.length - 1, last: true });
  out.forEach((d, k) => {
    d.n = k + 1;
    const prev = k ? out[k - 1].city : t.from_city;
    d.arrive = k === 0 || !same(prev, d.city) ? prev : null;
    d.daytrip = p.daytrips.filter(x => x.date === d.date).map(x => x.city);
  });
  return out;
}
const citiesOf = p => p.segments.map(s => s.city).filter((c, k, a) => a.findIndex(x => same(x, c)) === k);
function legsNeeded(t) { // what has to be booked for this plan
  const p = planOf(t), out = [], seen = {};
  const key = k => { seen[k] = (seen[k] || 0) + 1; return `${k}#${seen[k]}`; };
  let date = t.start_date, from = t.from_city;
  p.segments.forEach((s, si) => {
    if (!same(from, s.city)) out.push({ kind: 'transport', auto: key(`t:${cityOnly(from)}>${cityOnly(s.city)}`), title: `${cityOnly(from)} → ${cityOnly(s.city)}`, data: { from, to: s.city, dep_date: date, arr_date: date, mode: si === 0 ? 'plane' : 'train' } });
    out.push({ kind: 'stay', auto: key(`s:${cityOnly(s.city)}:${date}`), title: `Stay in ${cityOnly(s.city)}`, data: { city: s.city, in_date: date, out_date: addDays(date, s.nights) } });
    date = addDays(date, s.nights); from = s.city;
  });
  if (!same(from, t.from_city)) out.push({ kind: 'transport', auto: key(`t:${cityOnly(from)}>${cityOnly(t.from_city)}`), title: `${cityOnly(from)} → ${cityOnly(t.from_city)}`, data: { from, to: t.from_city, dep_date: date, arr_date: date, mode: 'plane' } });
  const ds = days(t);
  p.daytrips.forEach(dt => { const base = (ds.find(d => d.date === dt.date) || {}).city || from;
    out.push({ kind: 'transport', auto: key(`d:${dt.date}:${cityOnly(dt.city)}:go`), title: `${cityOnly(base)} → ${cityOnly(dt.city)}`, data: { from: base, to: dt.city, dep_date: dt.date, arr_date: dt.date, mode: 'train', daytrip: true } });
    out.push({ kind: 'transport', auto: key(`d:${dt.date}:${cityOnly(dt.city)}:back`), title: `${cityOnly(dt.city)} → ${cityOnly(base)}`, data: { from: dt.city, to: base, dep_date: dt.date, arr_date: dt.date, mode: 'train', daytrip: true } }); });
  return out;
}
// bring the to-book list in line with the plan: add what's new, drop what's no longer needed (never anything already booked)
async function syncPlan(t) {
  const need = legsNeeded(t), have = tripItems(t.id).filter(i => i.data && i.data.auto);
  const add = [], upd = [], del = [];
  need.forEach((n, k) => { const ex = have.find(i => i.data.auto === n.auto);
    if (!ex) add.push({ kind: n.kind, title: n.title, status: 'todo', data: { ...n.data, auto: n.auto }, sort: k, trip_id: t.id, household_id: S.hid });
    else if (ex.status === 'todo') { Object.assign(ex, { title: n.title, sort: k, data: { ...ex.data, ...n.data, auto: n.auto } }); upd.push(ex); } else ex.sort = k; });
  have.forEach(i => { if (i.status === 'todo' && !need.some(n => n.auto === i.data.auto)) del.push(i.id); });
  S.items = S.items.filter(i => !del.includes(i.id));
  if (del.length) await sb.from('travel_items').delete().in('id', del);
  for (const i of upd) await sb.from('travel_items').update({ title: i.title, data: i.data, sort: i.sort }).eq('id', i.id);
  if (add.length) { const { data } = await sb.from('travel_items').insert(add).select(); S.items.push(...(data || [])); }
}
async function savePlan(t, p) {
  t.plan = p; t.cities = citiesOf(p); t.end_date = addDays(t.start_date, nightsOf(p));
  render();
  await sb.from('travel_trips').update({ plan: p, cities: t.cities, end_date: t.end_date }).eq('id', t.id);
  await syncPlan(t); render();
}

function tripStats(t) {
  const it = tripItems(t.id), toBook = it.filter(i => (i.kind === 'transport' || i.kind === 'stay') && i.status === 'todo').length;
  const todos = it.filter(i => i.kind === 'todo'), open = todos.filter(i => i.status !== 'done').length;
  const done = it.filter(i => ((i.kind === 'transport' || i.kind === 'stay') && i.status === 'booked') || (i.kind === 'todo' && i.status === 'done')).length;
  const total = it.filter(i => i.kind === 'transport' || i.kind === 'stay' || i.kind === 'todo').length;
  return { toBook, open, done, total, places: it.filter(i => i.kind === 'place').length };
}
const when = t => { const a = daysTo(t.start_date), b = daysTo(t.end_date || t.start_date);
  return a > 1 ? `in ${a} days` : a === 1 ? 'tomorrow' : a === 0 ? 'today!' : b >= 0 ? 'happening now' : 'been there'; };

/* ---------- views ---------- */
function render() {
  const app = $('#app');
  if (S.map) { try { S.map.remove(); } catch (e) {} S.map = null; }
  if (!S.loaded) { app.innerHTML = ''; return; }
  if (!S.trip || !trip()) { S.trip = null; app.innerHTML = listView(); return; }
  app.innerHTML = tripView();
}

function pass(t, big) {
  const st = tripStats(t), p = planOf(t), nights = nightsOf(p);
  const route = [t.from_city, ...p.segments.map(s => s.city)].filter((c, k, a) => !k || !same(c, a[k - 1]));
  return `<div class="passwrap ${big ? 'big' : ''} ${daysTo(t.end_date || t.start_date) < 0 ? 'past' : ''}">
    <${big ? 'div' : 'button'} class="pass" ${big ? '' : `data-open="${t.id}"`}>
      <div class="p-top">
        <div class="p-row"><span class="p-label">${esc(t.country || `${nights + 1} days`)}</span><span class="p-label">${fmtShort(t.start_date)} – ${fmtShort(t.end_date)}</span></div>
        <div class="p-route">${route.slice(0, 4).map((c, i) => `${i ? `<span class="p-plane">${ic(i === 1 ? 'plane' : 'arrow')}</span>` : ''}<span class="p-code"><b>${esc(code3(c))}</b><small>${esc(cityOnly(c))}</small></span>`).join('')}${route.length > 4 ? '<span class="p-more">…</span>' : ''}</div>
        ${t.name ? `<div class="p-name">${esc(t.name)}</div>` : ''}
      </div>
      <div class="p-perf"></div>
      <div class="p-stub">
        <span><b>${esc(when(t))}</b></span>
        <span>${st.toBook ? `<b class="warn">${st.toBook} to book</b>` : st.total ? `<b class="ok">${ic('check')} all booked</b>` : ''}</span>
        <span>${big ? `<button class="editpass" data-act="edit-trip" aria-label="Edit trip">${ic('pencil')}</button>` : `${nights + 1} days`}</span>
      </div>
    </${big ? 'div' : 'button'}>
  </div>`;
}

function listView() {
  const up = S.trips.filter(t => daysTo(t.end_date || t.start_date) >= 0).sort((a, b) => a.start_date < b.start_date ? -1 : 1);
  const past = S.trips.filter(t => daysTo(t.end_date || t.start_date) < 0).sort((a, b) => a.start_date > b.start_date ? -1 : 1);
  return `<div class="wrap">
    <div class="toprow"><h1>Trips</h1><button class="addbtn" data-act="new-trip">${ic('plus')} New trip</button></div>
    ${up.length ? up.map(t => pass(t)).join('') : `<div class="empty"><div class="em-ic">${ic('suitcase')}</div><b>No trips yet</b><span>Where to next?</span><button class="primary" data-act="new-trip">${ic('plus')} Plan a trip</button></div>`}
    ${past.length ? `<div class="lbl">Past trips</div>${past.map(t => pass(t)).join('')}` : ''}
  </div>`;
}

function tripView() {
  const t = trip(), st = tripStats(t);
  const tabs = [['plan', 'Plan'], ['todo', 'To do', st.toBook + st.open], ['places', 'Places']];
  return `<div class="wrap">
    <div class="toprow"><button class="back" data-act="back">${ic('back')} Trips</button></div>
    ${pass(t, true)}
    <div class="tabs">${tabs.map(([k, l, n]) => `<button class="${S.tab === k ? 'on' : ''}" data-tab="${k}" data-label="${l}" data-count="${n || ''}">${l}${n ? `<span class="cnt">${n}</span>` : ''}</button>`).join('')}</div>
    ${S.tab === 'plan' ? planView(t) : S.tab === 'todo' ? todoView(t, st) : placesView(t)}
  </div>`;
}

/* the route strip and the days */
function planView(t) {
  const p = planOf(t), ds = days(t), it = tripItems();
  const strip = `<div class="route">
    <span class="stop home">${ic('home')}<b>${esc(cityOnly(t.from_city))}</b></span>
    ${p.segments.map((s, k) => `<span class="hop">${ic(k ? 'arrow' : 'plane')}</span><button class="stop" data-seg="${k}"><b>${esc(cityOnly(s.city))}</b><small>${s.nights}${ic('moon')}</small></button>`).join('')}
    <span class="hop">${ic('plane')}</span><span class="stop home">${ic('home')}<b>${esc(cityOnly(t.from_city))}</b></span>
  </div>`;
  // the whole trip as one printed itinerary: days separated by tear lines
  return strip + `<div class="itin">${ds.map((d, k) => {
    const on = it.filter(i => onDay(i, d.date)).sort((a, b) => (startUTC(a) || 0) - (startUTC(b) || 0));
    const head = d.last ? `${ic('flag')} Home to ${esc(cityOnly(t.from_city))}` : d.arrive ? `${ic(d.n === 1 ? 'plane' : 'arrow')} To ${esc(cityOnly(d.city))}` : esc(cityOnly(d.city));
    return `${k ? '<div class="tear"></div>' : ''}<section class="iday ${daysTo(d.date) === 0 ? 'today' : ''}">
      <div class="dayhead"><span class="dd"><span class="dlab">DAY ${String(d.n).padStart(2, '0')} · ${esc(fmtDay(d.date).toUpperCase())}${daysTo(d.date) === 0 ? ' · TODAY' : ''}</span><b>${head}</b></span>
        <button class="dayadd" data-addday="${d.date}" aria-label="Add to this day">${ic('plus')}</button></div>
      ${d.daytrip.map(c => `<div class="dtrip">${ic('daytrip')} Day trip to <b>${esc(cityOnly(c))}</b><button class="x" data-rmdt="${d.date}|${esc(c)}" aria-label="Remove day trip">${ic('close')}</button></div>`).join('')}
      ${on.map(i => dayRow(i, d.date)).join('') || '<div class="free">FREE DAY</div>'}
    </section>`;
  }).join('')}<div class="tear"></div>${barcode(t)}</div>`;
}
// a barcode and booking code at the foot of the itinerary, like a real ticket
const barcode = t => { const code = `NST-${code3(t.country || t.name || 'TRP')}-${(t.start_date || '').slice(5).replace('-', '')}`;
  let x = 0; for (const ch of code + t.id) x = (x * 31 + ch.charCodeAt(0)) >>> 0;
  const bars = Array.from({ length: 46 }, (_, i) => { x = (x * 1103515245 + 12345) >>> 0; return `<i style="width:${1 + (x >> 7) % 3}px"></i>`; }).join('');
  return `<div class="barcode"><span class="bars">${bars}</span><span class="bcode">${esc(code)}</span></div>`; };
function onDay(i, date) {
  const d = i.data || {};
  if (i.kind === 'transport') return d.dep_date === date;
  if (i.kind === 'stay') return d.in_date === date || (d.out_date === date && i.status === 'booked');
  if (i.kind === 'activity') return d.date === date;
  if (i.kind === 'place') return d.day === date;
  return false;
}
function dayRow(i, date) {
  const d = i.data, todo = (i.kind === 'transport' || i.kind === 'stay') && i.status === 'todo';
  let title = esc(i.title), sub = '';
  if (i.kind === 'transport') sub = todo ? 'Not booked yet' : [`${d.dep_time || ''}${d.arr_time ? ' → ' + d.arr_time : ''}`, esc(d.company || ''), esc(d.number || '')].filter(Boolean).join(' · ');
  if (i.kind === 'stay') { const out = d.out_date === date && d.in_date !== date; title = todo ? title : esc(d.name || i.title); sub = todo ? 'Not booked yet' : out ? `Check out ${d.out_time || ''}` : `Check in ${d.in_time || ''}`; }
  if (i.kind === 'activity') sub = `${d.time || ''}${d.address ? (d.time ? ' · ' : '') + esc(d.address) : ''}`;
  if (i.kind === 'place') sub = (PLACES[d.cat] || PLACES.other)[0];
  const tm = i.kind === 'transport' ? d.dep_time : i.kind === 'stay' ? (d.out_date === date && d.in_date !== date ? d.out_time : d.in_time) : i.kind === 'activity' ? d.time : '';
  return `<div class="drow ${todo ? 'todo' : ''} ${i.kind}" data-edit="${i.id}"><span class="tm">${todo ? '--:--' : esc(tm || '')}</span><span class="dic">${ic(itemIcon(i))}</span><span class="grow"><b>${title}</b>${sub ? `<small>${sub}</small>` : ''}</span>
    ${!todo && (i.kind === 'place' || d.address || isLink(d.link) && i.kind === 'place') ? `<a class="calmini" href="${esc(i.kind === 'place' ? mapsUrl(i) : `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(d.address)}`)}" target="_blank" rel="noopener" aria-label="Open in Google Maps">${ic('map')}</a>` : ''}
    ${todo ? `<button class="book" data-book="${i.id}">Book</button>` : calLinks(i).length ? `<button class="calmini" data-cal="${i.id}" aria-label="Add to family calendar">${ic('calplus')}</button>` : ''}</div>`;
}

function todoView(t, st) {
  const it = tripItems();
  const legs = it.filter(i => i.kind === 'transport' || i.kind === 'stay').sort((a, b) => (a.data.dep_date || a.data.in_date || '') < (b.data.dep_date || b.data.in_date || '') ? -1 : (a.data.dep_date || a.data.in_date || '') > (b.data.dep_date || b.data.in_date || '') ? 1 : a.sort - b.sort);
  const todos = it.filter(i => i.kind === 'todo').sort((a, b) => a.sort - b.sort);
  const pct = st.total ? Math.round(st.done / st.total * 100) : 0;
  return `
    <div class="progress"><div class="bar"><i style="width:${pct}%"></i></div><span>${st.done} of ${st.total} done</span></div>
    <div class="lbl">Travel &amp; stays</div>
    <div class="card list">${legs.length ? legs.map(i => {
      const booked = i.status === 'booked', d = i.data;
      const sub = booked ? (i.kind === 'transport' ? `${fmtDay(d.dep_date)}${d.dep_time ? ' · ' + d.dep_time : ''}${d.company ? ' · ' + esc(d.company) : ''}${d.number ? ' · ' + esc(d.number) : ''}` : `${fmtShort(d.in_date)} → ${fmtShort(d.out_date)}${d.name ? ' · ' + esc(d.name) : ''}`)
        : (i.kind === 'transport' ? fmtDay(d.dep_date) + (d.daytrip ? ' · day trip' : '') : `${fmtShort(d.in_date)} → ${fmtShort(d.out_date)}`);
      const tags = booked && i.kind === 'stay' ? stayTags(d) : '';
      return `<div class="row ${booked ? 'booked' : ''}" data-edit="${i.id}">
        <span class="dot ${booked ? 'ok' : ''}">${ic(itemIcon(i))}</span>
        <span class="grow"><b>${esc(i.title)}</b><small>${sub}</small>${tags ? `<span class="tags">${tags}</span>` : ''}</span>
        ${booked ? `${calLinks(i).length ? `<button class="calmini" data-cal="${i.id}" aria-label="Add to family calendar">${ic('calplus')}</button>` : ''}<span class="tick">${ic('checkc')}</span>` : `<button class="book" data-book="${i.id}">Book</button>`}
      </div>`; }).join('') : '<div class="row muted">Nothing to book</div>'}
      <button class="row addleg" data-act="add-leg">${ic('plus')}<span class="grow"><b>Add travel or a stay</b></span></button>
    </div>
    <div class="lbl">Other things to do</div>
    <div class="card list">${todos.map(i => `<div class="row todo ${i.status === 'done' ? 'done' : ''}" data-check="${i.id}">
        <span class="cb">${hole(i)}</span><span class="grow"><b>${esc(i.title)}</b></span>${i.status === 'done' ? stamp(i, 'DONE') : ''}
        <button class="x" data-del="${i.id}" aria-label="Remove">${ic('close')}</button></div>`).join('')}
      <form class="row addtodo" id="add-todo">${ic('plus')}<input id="todo-in" placeholder="Travel insurance, exchange money…" autocomplete="off" enterkeyhint="next"></form>
    </div>`;
}
const stayTags = d => `${d.pay === 'later' ? `<span class="tag warn">${ic('card')} Pay ${esc(d.pay_amount || '')}${d.pay_by ? ' by ' + fmtShort(d.pay_by) : ''}</span>` : ''}${d.cancel_until ? `<span class="tag ${daysTo(d.cancel_until) < 0 ? '' : 'soft'}">${ic('hourglass')} ${daysTo(d.cancel_until) < 0 ? 'No longer free to cancel' : 'Free cancel until ' + fmtShort(d.cancel_until)}</span>` : ''}`;

function placesView(t) {
  const all = tripItems().filter(i => i.kind === 'place');
  // filter by type first; then the tags used by places of that type show up underneath
  const cats = [...new Set(all.map(p => p.data.cat || 'other'))];
  if (S.pcat && !cats.includes(S.pcat)) S.pcat = '';
  const inCat = all.filter(p => !S.pcat || (p.data.cat || 'other') === S.pcat);
  const tags = S.pcat ? [...new Set(inCat.flatMap(p => p.data.tags || []))].sort() : [];
  if (S.ptg && !tags.includes(S.ptg)) S.ptg = '';
  const pl = inCat.filter(p => !S.ptg || (p.data.tags || []).includes(S.ptg));
  const byCity = {}; pl.forEach(p => (byCity[cityOnly(p.data.city) || 'Anywhere'] ||= []).push(p));
  const filt = all.length ? `<div class="pbar"><div class="ptabs">${[['list', 'List'], ['map', 'Map']].map(([k, l]) => `<button class="${(S.pview || 'list') === k ? 'on' : ''}" data-pview="${k}">${l}</button>`).join('')}</div>
      <button class="chipbtn" data-act="add-place">${ic('plus')} Place</button></div>
    ${cats.length > 1 || S.pcat ? `<div class="tagbar">${cats.map(c => `<button class="tagf ${S.pcat === c ? 'on' : ''}" data-pcat="${c}">${ic((PLACES[c] || PLACES.other)[1])} ${(PLACES[c] || PLACES.other)[0]}</button>`).join('')}</div>` : ''}
    ${tags.length ? `<div class="tagbar sub">${tags.map(g => `<button class="tagf ${S.ptg === g ? 'on' : ''}" data-ptg="${esc(g)}">${esc(g)}</button>`).join('')}</div>` : ''}` : '';
  if (!all.length) return `<div class="bk-actions"><button class="chipbtn" data-act="add-place">${ic('pin')} Add a place</button></div>
    <div class="empty small"><div class="em-ic">${ic('pin')}</div><b>No places yet</b><span>Restaurants, sights, bars… anything you want to see.</span></div>`;
  if (S.pview === 'map') {
    const books = S.pcat ? [] : tripItems().filter(i => (i.kind === 'stay' && i.status === 'booked' || i.kind === 'activity') && (i.data.address || i.data.lat != null));
    setTimeout(() => drawMap([...books, ...pl]), 0);
    const kinds = [['stay', 'Stay'], ['activity', 'Booked'], ...cats.map(c => [c, (PLACES[c] || PLACES.other)[0]])];
    return `${filt}<div class="mapwrap"><div id="tmap"></div></div>
      <div class="legend">${kinds.map(([k, l]) => `<span><i style="background:${PIN[k] || PIN.other}"></i>${l}</span>`).join('')}</div><div class="ticketline" id="mapcount"></div>`; }
  return `${filt}${Object.entries(byCity).map(([c, list]) => `<div class="lbl">${esc(c)}${list.length > 1 ? `<a class="mapall" href="${mapAll(list)}" target="_blank" rel="noopener">${ic('map')} All on Google Maps</a>` : ''}</div><div class="card list">${list.map(p => {
      const [lab, icn] = PLACES[p.data.cat] || PLACES.other, tg = p.data.tags || [];
      return `<div class="row place ${p.status === 'done' ? 'been' : ''}" data-edit="${p.id}"><span class="dot pl">${ic(icn)}</span>
        <span class="grow"><b>${esc(p.title)}</b><small>${lab}${p.data.day ? ' · ' + fmtDay(p.data.day) : ''}${p.data.address ? ' · ' + esc(p.data.address) : ''}${p.data.notes ? ' · ' + esc(p.data.notes) : ''}</small>${tg.length ? `<span class="ptags">${tg.map(g => `<i>${esc(g)}</i>`).join('')}</span>` : ''}</span>
        <a class="mapbtn" href="${mapsUrl(p)}" target="_blank" rel="noopener" aria-label="Open in Maps">${ic('map')}</a>
        ${p.status === 'done' ? stamp(p, 'BEEN') : ''}<button class="been-btn" data-been="${p.id}" aria-label="Been there">${hole(p)}</button></div>`; }).join('')}</div>`).join('') || '<div class="free" style="text-align:center;padding:30px 0">NOTHING WITH THAT TAG</div>'}`;
}

/* ---------- the map: every place as a pin, found from its address (or the coordinates in a full Google Maps link) ---------- */
function loadLeaflet() {
  if (window.L) return Promise.resolve();
  if (S.leaflet) return S.leaflet;
  return (S.leaflet = new Promise((ok, no) => {
    const css = document.createElement('link'); css.rel = 'stylesheet'; css.href = 'https://unpkg.com/leaflet@1.9.4/dist/leaflet.css'; document.head.appendChild(css);
    const js = document.createElement('script'); js.src = 'https://unpkg.com/leaflet@1.9.4/dist/leaflet.js'; js.onload = ok; js.onerror = () => { S.leaflet = null; no(); }; document.head.appendChild(js);
  }));
}
const PIN = { stay: '#4A5BD0', activity: '#E0A11B', food: '#E0623F', sight: '#2E9C94', bar: '#8E5CC4', shop: '#D9487A', nature: '#4E9A51', other: '#756E68' };
const pinKind = i => i.kind === 'place' ? (PLACES[i.data.cat] ? i.data.cat : 'other') : i.kind;
const pinLabel = i => i.kind === 'stay' ? `Stay · ${fmtShort(i.data.in_date)} → ${fmtShort(i.data.out_date)}` : i.kind === 'activity' ? `Booked · ${fmtShort(i.data.date)}${i.data.time ? ' ' + i.data.time : ''}`
  : `${(PLACES[i.data.cat] || PLACES.other)[0]}${(i.data.tags || []).length ? ' · ' + i.data.tags.map(esc).join(', ') : ''}`;
const coordsFromLink = u => { const m = String(u || '').match(/@(-?\d+\.\d+),(-?\d+\.\d+)/) || String(u || '').match(/!3d(-?\d+\.\d+)!4d(-?\d+\.\d+)/) || String(u || '').match(/[?&](?:q|query|ll|destination)=(-?\d+\.\d+),\s*(-?\d+\.\d+)/);
  return m ? [+m[1], +m[2]] : null; };
async function geocode(q) {
  try { const r = await fetch(`https://nominatim.openstreetmap.org/search?format=json&limit=1&q=${encodeURIComponent(q)}`, { headers: { 'Accept-Language': 'en' } });
    const j = await r.json(); return j && j[0] ? [+j[0].lat, +j[0].lon] : null; } catch (e) { return null; }
}
async function drawMap(list) {
  const el = $('#tmap'); if (!el) return;
  if (S.map) { try { S.map.remove(); } catch (e) {} S.map = null; }
  try { await loadLeaflet(); } catch (e) { el.innerHTML = '<p class="free" style="padding:40px 16px;text-align:center">THE MAP COULDN’T LOAD. CHECK YOUR CONNECTION.</p>'; return; }
  if (!$('#tmap')) return;
  const map = S.map = L.map(el, { zoomControl: false, attributionControl: true });
  L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19, attribution: '&copy; OpenStreetMap' }).addTo(map);
  const pts = [], count = () => { const c = $('#mapcount'); if (c) c.innerHTML = `<span>${pts.length} / ${list.length} ON THE MAP</span>`; };
  const nm = i => i.kind === 'stay' ? (i.data.name || i.title) : i.title;
  const pin = (p, ll) => {
    const icn = itemIcon(p), col = p.kind === 'place' && p.status === 'done' ? '#A39C95' : PIN[pinKind(p)];
    L.marker(ll, { icon: L.divIcon({ className: 'tpin', html: `<span style="background:${col}">${ic(icn)}</span>`, iconSize: [32, 38], iconAnchor: [16, 36], popupAnchor: [0, -32] }) })
      .bindPopup(`<b>${esc(nm(p))}</b><small>${pinLabel(p)}</small><a href="${p.kind === 'place' ? mapsUrl(p) : `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(p.data.address || p.data.lat + ',' + p.data.lng)}`}" target="_blank" rel="noopener">Open in Google Maps</a>`).addTo(map);
    pts.push(ll); map.fitBounds(pts, { padding: [40, 40], maxZoom: 15 }); count();
  };
  const todo = [];
  // remembered spots are reused only if the address hasn't changed since
  const geoQ = p => p.data.address || `${p.title}, ${cityOnly(p.data.city || '')}`;
  list.forEach(p => { const d = p.data, ll = d.lat != null && (!d.geo_q || d.geo_q === geoQ(p)) ? [d.lat, d.lng] : p.kind === 'place' && coordsFromLink(d.link); if (ll) pin(p, ll); else todo.push(p); });
  if (!pts.length) { const city = list[0] && (list[0].data.city || trip().country); const c = city && await geocode(city); map.setView(c || [38, 23.7], c ? 12 : 4); }
  count();
  // find the rest one by one (the free map search allows about one a second), and remember them so it only happens once
  for (const p of todo) {
    if (S.map !== map) return;
    const d = p.data, q = geoQ(p);
    const ll = await geocode(q) || (d.address || p.kind !== 'place' ? null : await geocode(`${p.title} ${trip().country || ''}`));
    if (ll && S.map === map) { pin(p, ll); p.data = { ...p.data, lat: ll[0], lng: ll[1], geo_q: q }; sb.from('travel_items').update({ data: p.data }).eq('id', p.id); }
    await new Promise(r => setTimeout(r, 1100));
  }
}

// all of a city's places as stops on one Google Maps route (Google allows up to 10)
const mapAll = list => 'https://www.google.com/maps/dir/' + list.slice(0, 10).map(p => { const d = p.data || {};
  return encodeURIComponent(d.address || (d.lat != null ? `${d.lat},${d.lng}` : `${p.title} ${cityOnly(d.city || '')}`)); }).join('/');
// ticking something punches a hole in the ticket, like a train conductor would
const hole = i => `<span class="hole ${i.status === 'done' ? 'on' : ''} ${S.punched === i.id ? 'just' : ''}">${S.punched === i.id && i.status === 'done' ? '<i class="chad"></i>' : ''}</span>`;
const stamp = (i, w) => `<span class="stamp ${S.punched === i.id ? 'just' : ''}">${w}</span>`;
function punch(i) { i.status = i.status === 'done' ? 'todo' : 'done'; if (i.status === 'done' && navigator.vibrate) navigator.vibrate([10, 30, 14]);
  const y = window.scrollY; S.punched = i.id; render(); S.punched = null; window.scrollTo(0, y); }
// open in Google Maps: the link you pasted, else the address, else the name and city
const isLink = s => /^https?:\/\//i.test(String(s || '').trim());
const mapsUrl = p => { const d = p.data || {};
  if (isLink(d.link)) return d.link;
  if (d.address) return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(d.address)}`;
  if (d.lat != null) return `https://www.google.com/maps/search/?api=1&query=${d.lat},${d.lng}`;
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(p.title + ' ' + cityOnly(d.city || ''))}`; };

/* ---------- sheets ---------- */
function sheet(html) { $('#sheet').innerHTML = `<div class="grab"></div>${html}`; $('#sheet-wrap').hidden = false; $('#sheet').scrollTop = 0; }
function closeSheet() { $('#sheet-wrap').hidden = true; $('#sheet').innerHTML = ''; S.wiz = null; }
const field = (id, label, val = '', attrs = '') => `<label class="f"><span>${label}</span><input class="inp" id="${id}" value="${esc(val)}" ${attrs}></label>`;
const tzList = () => `<datalist id="tzs">${ZONES.map(z => `<option value="${z}">`).join('')}</datalist>`;
function guessTz(city) {
  const n = cityOnly(city).toLowerCase(); if (!n) return null;
  const z = ZONES.find(z => tzName(z).toLowerCase() === n); if (z) return z;
  for (const i of tripItems()) { const d = i.data || {};
    if (same(d.to, n) && d.arr_tz) return d.arr_tz;
    if (same(d.from, n) && d.dep_tz) return d.dep_tz;
    if (same(d.city, n) && d.in_tz) return d.in_tz; }
  const t = trip(); if (!t) return null;
  for (const c of citiesOf(planOf(t))) { if (same(c, t.from_city)) continue; const z2 = ZONES.find(z => tzName(z).toLowerCase() === cityOnly(c).toLowerCase()); if (z2) return z2; }
  return null;
}
const when2 = (p, label, d, t, z) => `<div class="f"><span>${label}</span><div class="when"><input class="inp" type="date" id="${p}-date" value="${esc(d || '')}"><input class="inp" type="time" id="${p}-time" value="${esc(t || '')}"></div>
  <button type="button" class="tzline" data-tzp="${p}">${ic('globe')} <span id="${p}-tzl">${esc(tzName(z || HOME_TZ))} time</span> · change</button><input class="inp tz" id="${p}-tz" list="tzs" value="${esc(z || HOME_TZ)}" hidden></div>`;
const chips = (name, opts, val) => `<div class="chips" data-name="${name}">${Object.entries(opts).map(([k, v]) => { const icn = Array.isArray(v) ? v[1] : k; return `<button type="button" class="chip ${val === k ? 'on' : ''}" data-v="${k}">${I[icn] ? ic(icn) : ''} ${Array.isArray(v) ? v[0] : v}</button>`; }).join('')}</div>`;
const chipVal = name => { const c = $(`.chips[data-name="${name}"] .chip.on`); return c && c.dataset.v; };
const v = id => ($('#' + id) || {}).value?.trim() || '';
const stepper = (id, val, min = 1, max = 60, unit = '') => `<div class="stepper" data-min="${min}" data-max="${max}"><button type="button" data-step="-1" aria-label="Less">${ic('minus')}</button><b id="${id}" data-v="${val}">${val}</b><span>${unit}</span><button type="button" data-step="1" aria-label="More">${ic('plus')}</button></div>`;
const num = id => +($('#' + id) || {}).dataset?.v || 0;

/* step-by-step forms: one small group at a time; you can skip any step, or save whenever you like */
function wizard(title, steps, onSave, extra = '') {
  S.wiz = { steps, k: 0, onSave };
  sheet(`<div class="wiz-head"><h2>${title}</h2><button class="savenow" data-act="wiz-save">Save</button></div>
    <div class="wiz-dots">${steps.map((s, k) => `<button type="button" class="wdot ${k ? '' : 'on'}" data-wstep="${k}">${ic(s.icon)}<span>${s.label}</span></button>`).join('')}</div>
    ${steps.map((s, k) => `<div class="wstep" data-k="${k}" ${k ? 'hidden' : ''}>${s.html}</div>`).join('')}
    ${extra}<div class="btns wiz-btns"></div>`);
  wizGo(0);
}
function wizGo(k) {
  const W = S.wiz; if (!W) return; W.k = k;
  $$('.wstep').forEach(el => el.hidden = +el.dataset.k !== k);
  $$('.wdot').forEach((el, j) => { el.classList.toggle('on', j === k); el.classList.toggle('past', j < k); });
  const last = k === W.steps.length - 1;
  $('.wiz-btns').innerHTML = `${W.steps[k].del ? W.steps[k].del : ''}${k ? `<button class="ghost" data-act="wiz-back">${ic('back')}</button>` : ''}
    ${last ? '' : `<button class="ghost grow" data-act="wiz-next">Skip</button>`}<button class="primary grow" data-act="${last ? 'wiz-save' : 'wiz-next'}">${last ? 'Done' : 'Next'}</button>`;
  $('#sheet').scrollTop = 0;
}

/* new trip: just from, to, when and how long. Everything else gets built on the Plan. */
function tripSheet(t) {
  const p = t ? planOf(t) : null;
  if (!t) {
    sheet(`<h2>New trip</h2>
      <div class="ft"><span class="ft-from">${ic('home')}<input class="inp bare" id="t-from" value="${esc(localStorage.getItem('trvHome') || 'Athens')}" aria-label="Leaving from"></span>
        <span class="ft-arrow">${ic('plane')}</span><input class="inp" id="t-to" placeholder="Where to?" autocomplete="off"></div>
      <div class="when two">${field('t-start', 'From', '', 'type="date"')}${field('t-end', 'To', '', 'type="date"')}</div>
      <p class="note">You can add more cities, day trips and plans day by day afterwards.</p>
      <div class="btns"><button class="primary grow" data-act="save-trip">${ic('plus')} Create trip</button></div>`);
    setTimeout(() => $('#t-to') && $('#t-to').focus(), 250);
    return;
  }
  sheet(`<h2>Trip</h2>
    ${field('t-name', 'Name', t.name, 'placeholder="Optional, e.g. Anniversary trip"')}${field('t-country', 'Country', t.country, 'placeholder="Optional"')}
    <div class="when two">${field('t-start', 'From', t.start_date, 'type="date"')}${field('t-end', 'To', addDays(t.start_date, nightsOf(p)), 'type="date"')}</div>
    ${field('t-from', 'Leaving from', t.from_city)}
    <div class="btns"><button class="danger" data-act="del-trip">${ic('trash')}</button><button class="primary grow" data-act="save-trip">Save</button></div>`);
}
async function saveTrip() {
  const t = trip(S.editTrip), from = v('t-from') || 'Athens', start = v('t-start'), end = v('t-end');
  if (!start) { toast('When are you leaving?'); return; }
  if (!end || end <= start) { toast(end ? 'The trip has to end after it starts' : 'When are you coming back?'); return; }
  const nDays = daysBetween(start, end) + 1;
  try { localStorage.setItem('trvHome', from); } catch (e) {}
  if (t) {
    const p = planOf(t), diff = (nDays - 1) - nightsOf(p);
    const last = p.segments[p.segments.length - 1]; last.nights = Math.max(1, last.nights + diff);
    Object.assign(t, { name: v('t-name') || null, country: v('t-country') || null, start_date: start, from_city: from });
    closeSheet();
    await sb.from('travel_trips').update({ name: t.name, country: t.country, start_date: t.start_date, from_city: from }).eq('id', t.id);
    await savePlan(t, p); return;
  }
  const to = v('t-to'); if (!to) { toast('Where to?'); return; }
  const plan = { segments: [{ city: to, nights: nDays - 1 }], daytrips: [] };
  closeSheet();
  const row = { household_id: S.hid, name: null, country: null, from_city: from, start_date: start, end_date: addDays(start, nDays - 1), cities: [to], plan };
  const { data, error } = await sb.from('travel_trips').insert(row).select().single();
  if (error) { toast('Could not save the trip'); return; }
  S.trips.push(data); S.trip = data.id; S.tab = 'plan';
  await syncPlan(data); render();
}

/* change the plan from a day: a day trip, or stay somewhere else for a while */
function daySheet(date) {
  const t = trip(), d = days(t).find(x => x.date === date);
  sheet(`<h2>${fmtDay(date)} · ${esc(cityOnly(d.city))}</h2>
    <div class="pick three">
      <button data-dayact="add" data-date="${date}">${ic('ticket')}<b>Plan something</b></button>
      <button data-dayact="daytrip" data-date="${date}">${ic('daytrip')}<b>Day trip</b></button>
      <button data-dayact="move" data-date="${date}">${ic('city')}<b>Go somewhere else</b></button>
    </div>`);
}
function daytripSheet(date) {
  const t = trip(), ds = days(t), base = ds.find(x => x.date === date).city;
  const pick = ds.filter(x => !x.last && same(x.city, base));
  sheet(`<h2>${ic('daytrip')} Day trip from ${esc(cityOnly(base))}</h2>
    <input class="inp" id="dt-city" placeholder="To where? e.g. Florence" autocomplete="off">
    <div class="f"><span>Which days</span><div class="chips" id="dt-days">${pick.map(x => `<button type="button" class="chip multi ${x.date === date ? 'on' : ''}" data-v="${x.date}">${fmtShort(x.date)}</button>`).join('')}</div></div>
    <div class="btns"><button class="primary grow" data-act="save-daytrip">Add day trip</button></div>`);
  setTimeout(() => $('#dt-city') && $('#dt-city').focus(), 250);
}
function moveSheet(date) {
  const t = trip(), ds = days(t), d = ds.find(x => x.date === date), left = ds.filter(x => x.date >= date && !x.last).length;
  sheet(`<h2>${ic('city')} From ${fmtShort(date)}</h2>
    <input class="inp" id="mv-city" placeholder="Which city? e.g. Naples" autocomplete="off">
    <div class="f"><span>For</span>${stepper('mv-nights', Math.min(3, left), 1, left, 'nights')}</div>
    <div class="f"><span>Then</span><div class="seg wide" data-name="then"><button type="button" class="on" data-v="back">${ic('undo')} Back to ${esc(cityOnly(d.city))}</button><button type="button" data-v="home">${ic('flag')} Home from there</button></div></div>
    <div class="btns"><button class="primary grow" data-act="save-move" data-date="${date}">Add</button></div>`);
  setTimeout(() => $('#mv-city') && $('#mv-city').focus(), 250);
}
async function saveMove(date) {
  const t = trip(), city = v('mv-city'); if (!city) { toast('Which city?'); return; }
  const n = num('mv-nights'), home = ($('.seg[data-name="then"] .on') || {}).dataset?.v === 'home';
  const p = planOf(t), out = []; let cur = t.start_date;
  const total = nightsOf(p), idx = daysBetween(t.start_date, date); // nights before this day stay as they are
  // flatten to one city per night, swap in the new city, then glue back together
  const nightsArr = []; p.segments.forEach(s => { for (let k = 0; k < s.nights; k++) nightsArr.push(s.city); });
  if (home) nightsArr.splice(idx, nightsArr.length - idx, ...Array(n).fill(city));
  else for (let k = idx; k < Math.min(idx + n, total); k++) nightsArr[k] = city;
  nightsArr.forEach(c => { const l = out[out.length - 1]; if (l && same(l.city, c)) l.nights++; else out.push({ city: c, nights: 1 }); });
  p.segments = out; p.daytrips = p.daytrips.filter(x => x.date < addDays(t.start_date, nightsArr.length));
  closeSheet(); await savePlan(t, p);
}
function segSheet(k) {
  const t = trip(), p = planOf(t), s = p.segments[k];
  sheet(`<h2>${esc(cityOnly(s.city))}</h2>
    ${field('sg-city', 'City', s.city)}
    <div class="f"><span>Nights</span>${stepper('sg-nights', s.nights, 1, 60, 'nights')}</div>
    <p class="note">Changing nights makes the whole trip longer or shorter.</p>
    <div class="btns">${p.segments.length > 1 ? `<button class="danger" data-act="del-seg" data-k="${k}">${ic('trash')}</button>` : ''}<button class="primary grow" data-act="save-seg" data-k="${k}">Save</button></div>`);
}

/* the booking forms, in small steps */
function legSheet(i, kind, pre) {
  const d = (i && i.data) || pre || {}; kind = i ? i.kind : kind;
  if (!kind) { sheet(`<h2>Add…</h2><div class="pick"><button data-pick="transport">${ic('plane')}<b>Travel</b><small>Plane, train, bus…</small></button><button data-pick="stay">${ic('bed')}<b>A stay</b><small>Hotel, apartment…</small></button></div>`); return; }
  S.editKind = kind;
  const del = i ? `<button class="danger" data-act="del-item">${ic('trash')}</button>` : '';
  if (kind === 'transport') {
    const dz = d.dep_tz || guessTz(d.from) || HOME_TZ, az = d.arr_tz || guessTz(d.to) || dz;
    wizard(`${esc(cityOnly(d.from) || 'From')} <span class="arrow">→</span> ${esc(cityOnly(d.to) || 'To')}`, [
      { icon: 'clock', label: 'When', del, html: `${chips('mode', MODES, d.mode || 'plane')}${when2('dep', 'Leaves', d.dep_date, d.dep_time, dz)}${when2('arr', 'Arrives', d.arr_date, d.arr_time, az)}
        <div class="when two">${field('l-from', 'From', d.from)}${field('l-to', 'To', d.to)}</div>` },
      { icon: 'ticket', label: 'Booking', html: `${field('l-company', 'Airline / company', d.company, 'placeholder="e.g. Aegean, Ryanair, Trenitalia"')}${field('l-number', 'Flight / train no.', d.number, 'placeholder="e.g. A3 602"')}${field('l-code', 'Booking ref', d.code)}${field('l-link', 'Link', d.link, 'type="url" placeholder="https://"')}${field('l-notes', 'Notes', d.notes)}` }
    ], saveLeg, tzList());
  } else {
    const cities = citiesOf(planOf(trip())), z = d.in_tz || guessTz(d.city || cities[0]) || HOME_TZ;
    wizard(esc(i ? i.title : 'A stay'), [
      { icon: 'bed', label: 'Where', del, html: `${field('l-name', 'Where', d.name, 'placeholder="Hotel or apartment"')}
        <div class="f"><span>Nights</span><div class="when"><input class="inp" type="date" id="in-date" value="${esc(d.in_date || '')}" aria-label="Check in"><span class="to">→</span><input class="inp" type="date" id="out-date" value="${esc(d.out_date || '')}" aria-label="Check out"></div></div>
        ${field('l-address', 'Address', d.address, 'placeholder="Street, number"')}
        ${field('l-city', 'City', d.city || cities[0] || '', 'list="trip-cities"')}<datalist id="trip-cities">${cities.map(c => `<option value="${esc(c)}">`).join('')}</datalist>` },
      { icon: 'clock', label: 'Check in', html: `<div class="when two">${field('in-time', 'Check in from', d.in_time || '15:00', 'type="time"')}${field('out-time', 'Check out by', d.out_time || '11:00', 'type="time"')}</div>
        <div class="f"><span>Time zone</span><input class="inp" id="in-tz" list="tzs" value="${esc(z)}"></div>` },
      { icon: 'card', label: 'Payment', html: `<div class="seg wide" data-name="pay"><button type="button" class="${d.pay !== 'later' ? 'on' : ''}" data-v="paid">${ic('check')} Paid</button><button type="button" class="${d.pay === 'later' ? 'on' : ''}" data-v="later">${ic('card')} Pay later</button></div>
        <div class="paylater" ${d.pay === 'later' ? '' : 'hidden'}><div class="when two">${field('l-amount', 'How much', d.pay_amount, 'placeholder="€320"')}${field('l-payby', 'Pay by', d.pay_by, 'type="date"')}</div></div>
        <label class="check"><input type="checkbox" id="l-freecancel" ${d.cancel_until ? 'checked' : ''}> Free cancellation</label>
        <div class="cancelrow" ${d.cancel_until ? '' : 'hidden'}>${field('l-cancel', 'Until', d.cancel_until, 'type="date"')}</div>` },
      { icon: 'ticket', label: 'Booking', html: `<div class="f"><span>Booked on</span>${chips('via', VIA, d.via || '')}</div>${field('l-code', 'Booking ref', d.code)}${field('l-link', 'Link', d.link, 'type="url" placeholder="https://"')}${field('l-notes', 'Notes', d.notes)}` }
    ], saveLeg, tzList());
  }
}
async function saveLeg() {
  const i = S.items.find(x => x.id === S.editItem), kind = S.editKind, old = (i && i.data) || {};
  let data;
  if (kind === 'transport') {
    data = { ...old, mode: chipVal('mode') || 'plane', from: v('l-from'), to: v('l-to'), dep_date: v('dep-date'), dep_time: v('dep-time'), dep_tz: v('dep-tz') || HOME_TZ, arr_date: v('arr-date') || v('dep-date'), arr_time: v('arr-time'), arr_tz: v('arr-tz') || HOME_TZ, company: v('l-company'), number: v('l-number'), code: v('l-code'), link: v('l-link'), notes: v('l-notes') };
  } else {
    const later = ($('.seg[data-name="pay"] .on') || {}).dataset?.v === 'later', tz = v('in-tz') || HOME_TZ;
    data = { ...old, name: v('l-name'), city: v('l-city'), address: v('l-address'), in_date: v('in-date'), in_time: v('in-time'), in_tz: tz, out_date: v('out-date'), out_time: v('out-time'), out_tz: tz,
      via: chipVal('via') || '', pay: later ? 'later' : 'paid', pay_amount: later ? v('l-amount') : '', pay_by: later ? v('l-payby') : '', cancel_until: $('#l-freecancel').checked ? v('l-cancel') : '',
      code: v('l-code'), link: v('l-link'), notes: v('l-notes') };
  }
  const title = kind === 'transport' ? `${cityOnly(data.from) || '?'} → ${cityOnly(data.to) || '?'}` : `Stay in ${cityOnly(data.city) || '…'}`;
  closeSheet();
  if (i) { Object.assign(i, { data, title, status: 'booked' }); render(); await sb.from('travel_items').update({ data, title, status: 'booked' }).eq('id', i.id); return; }
  await insertItem({ kind, title, data, status: 'booked' });
}
function actSheet(i, date) {
  const d = (i && i.data) || {}, t = trip(), dd = days(t).find(x => x.date === (d.date || date));
  const z = d.tz || guessTz(dd ? dd.city : '') || HOME_TZ;
  wizard(i ? esc(i.title) : 'Plan something', [
    { icon: 'ticket', label: 'What', del: i ? `<button class="danger" data-act="del-item">${ic('trash')}</button>` : '', html: `${chips('type', ACTS, d.type || 'sight')}
      ${field('a-title', 'What', i?.title, 'placeholder="Colosseum, food tour, dinner…"')}${when2('a', 'When', d.date || date, d.time, z)}` },
    { icon: 'pin', label: 'Where', html: `${field('a-address', 'Address / meeting point', d.address)}${field('a-notes', 'Notes', d.notes)}` },
    { icon: 'card', label: 'Booking', html: `${field('a-code', 'Booking ref', d.code)}${field('a-link', 'Link', d.link, 'type="url" placeholder="https://"')}` }
  ], saveAct, tzList());
  setTimeout(() => { if (!i && $('#a-title')) $('#a-title').focus(); }, 250);
}
async function saveAct() {
  const i = S.items.find(x => x.id === S.editItem), title = v('a-title'); if (!title) { wizGo(0); toast('What is it?'); return; }
  const data = { ...((i && i.data) || {}), type: chipVal('type') || 'other', date: v('a-date'), time: v('a-time'), tz: v('a-tz') || HOME_TZ, address: v('a-address'), code: v('a-code'), link: v('a-link'), notes: v('a-notes') };
  closeSheet();
  if (i) { Object.assign(i, { data, title }); render(); await sb.from('travel_items').update({ data, title }).eq('id', i.id); return; }
  await insertItem({ kind: 'activity', title, data, status: 'booked' });
}
function placeSheet(i, day) {
  const d = (i && i.data) || {}, t = trip(), cities = citiesOf(planOf(t)), ds = days(t).filter(x => !x.last);
  wizard(i ? esc(i.title) : 'A place to go', [
    { icon: 'pin', label: 'What', del: i ? `<button class="danger" data-act="del-item">${ic('trash')}</button>` : '', html: `${chips('cat', PLACES, d.cat || 'food')}${field('p-name', 'Name', i?.title, 'placeholder="Trattoria da Enzo"')}
      ${field('p-city', 'City', d.city || (ds.find(x => x.date === day) || {}).city || cities[0] || '', 'list="trip-cities"')}<datalist id="trip-cities">${cities.map(c => `<option value="${esc(c)}">`).join('')}</datalist>
      <div class="f"><span>Tags</span><div class="chips tagpick">${tagChoices(d.tags || []).map(g => `<button type="button" class="chip multi ${(d.tags || []).includes(g) ? 'on' : ''}" data-tag="${esc(g)}">${esc(g)}</button>`).join('')}<input class="taginp" id="p-tag" placeholder="+ new tag" autocomplete="off" enterkeyhint="done"></div></div>` },
    { icon: 'map', label: 'Map', html: `${field('p-where', 'Google Maps link or address', d.link || d.address || '', 'placeholder="Paste a link, or type the address"')}
      <p class="hint">The map button next to the place opens it in Google Maps.</p>` },
    { icon: 'cal', label: 'Day', html: `<div class="chips" data-name="day"><button type="button" class="chip ${!(d.day || day) ? 'on' : ''}" data-v="">Any day</button>${ds.map(x => `<button type="button" class="chip ${(d.day || day) === x.date ? 'on' : ''}" data-v="${x.date}">${fmtShort(x.date)}</button>`).join('')}</div>
      ${field('p-notes', 'Notes', d.notes, 'placeholder="Book a table"')}` }
  ], savePlace);
}
// suggested tags, plus every tag you've used before on any trip
const TAG_IDEAS = ['dessert', 'cocktails', 'coffee', 'brunch', 'street food', 'wine', 'museum'];
const tagChoices = mine => [...new Set([...mine, ...S.items.flatMap(i => i.kind === 'place' ? i.data.tags || [] : []), ...TAG_IDEAS])];
function addTag(inp) { const g = inp.value.trim().replace(/^#/, '').toLowerCase(); inp.value = ''; if (!g) return;
  let c = [...inp.parentElement.querySelectorAll('[data-tag]')].find(x => x.dataset.tag === g);
  if (!c) { c = document.createElement('button'); c.type = 'button'; c.className = 'chip multi'; c.dataset.tag = g; c.textContent = g; inp.before(c); }
  c.classList.add('on'); }
async function savePlace() {
  const i = S.items.find(x => x.id === S.editItem), title = v('p-name'); if (!title) { wizGo(0); toast('Give it a name'); return; }
  const where = v('p-where'), old = (i && i.data) || {};
  const tin = $('#p-tag'); if (tin && tin.value.trim()) addTag(tin);
  const data = { ...old, cat: chipVal('cat') || 'other', city: v('p-city'), day: chipVal('day') || '', notes: v('p-notes'), link: isLink(where) ? where : '', address: isLink(where) ? '' : where,
    tags: $$('.tagpick [data-tag].on').map(x => x.dataset.tag) };
  // moved somewhere else? then it has to be found on the map again
  if (where !== (old.link || old.address || '') || title !== (i && i.title) || data.city !== old.city) { delete data.lat; delete data.lng; }
  delete data.label;
  closeSheet();
  if (i) { Object.assign(i, { data, title }); render(); await sb.from('travel_items').update({ data, title }).eq('id', i.id); return; }
  await insertItem({ kind: 'place', title, data, status: 'todo' });
}
function addToDay(date) {
  const free = tripItems().filter(i => i.kind === 'place' && !i.data.day), dd = days(trip()).find(x => x.date === date) || {};
  sheet(`<h2>${fmtDay(date)}${dd.city ? ' · ' + esc(cityOnly(dd.city)) : ''}</h2>
    <div class="pick four"><button data-dayact="add" data-date="${date}">${ic('ticket')}<b>Plan something</b><small>A sight, tour, dinner…</small></button><button data-dayact="place" data-date="${date}">${ic('pin')}<b>A place</b><small>New, or from your list</small></button>
      <button data-dayact="transport" data-date="${date}">${ic('plane')}<b>Travel</b><small>Flight, train, bus, ferry</small></button>${dd.last ? '' : `<button data-dayact="stay" data-date="${date}">${ic('bed')}<b>A stay</b><small>Hotel, apartment</small></button>`}
      ${dd.last ? '' : `<button data-dayact="daytrip" data-date="${date}">${ic('daytrip')}<b>Day trip</b><small>Out and back the same day</small></button><button data-dayact="move" data-date="${date}">${ic('city')}<b>Go somewhere else</b><small>Change city from here</small></button>`}</div>
    ${free.length ? `<div class="lbl">From your places</div><div class="card list">${free.map(p => `<button class="row" data-assign="${p.id}" data-date="${date}"><span class="dot pl">${ic(itemIcon(p))}</span><span class="grow"><b>${esc(p.title)}</b><small>${esc(cityOnly(p.data.city))}</small></span>${ic('plus')}</button>`).join('')}</div>` : ''}`);
}
async function insertItem(row) {
  const sort = tripItems().length;
  const { data, error } = await sb.from('travel_items').insert({ ...row, sort, trip_id: S.trip, household_id: S.hid }).select().single();
  if (error) { toast('Could not save'); return; }
  S.items.push(data); render();
}
async function delItem(id) { S.items = S.items.filter(i => i.id !== id); closeSheet(); render(); await sb.from('travel_items').delete().eq('id', id); }

/* ---------- family calendar: each event starts with a small icon ---------- */
const gcal = (title, s, e, details, allDay) => {
  const f = ms => new Date(ms).toISOString().replace(/[-:]/g, '').replace(/\.\d+/, '');
  const dates = allDay ? `${s.replaceAll('-', '')}/${(e || s).replaceAll('-', '')}` : `${f(s)}/${f(e)}`;
  return `https://calendar.google.com/calendar/render?action=TEMPLATE&text=${encodeURIComponent(title)}&dates=${dates}&details=${encodeURIComponent((details || '') + '\n(from Nest)')}`;
};
function calLinks(i) {
  const d = i.data || {}, out = [], ref = d.code ? `\nBooking ref: ${d.code}` : '', link = d.link ? `\n${d.link}` : '';
  if (i.status === 'todo' && i.kind !== 'place') return out;
  if (i.kind === 'transport' && d.dep_date && d.dep_time) {
    const a = toUTC(d.dep_date, d.dep_time, d.dep_tz), b = d.arr_time ? toUTC(d.arr_date || d.dep_date, d.arr_time, d.arr_tz) : a + 36e5;
    const em = { plane: '✈️', train: '🚆', bus: '🚌', ferry: '⛴️', car: '🚗' }[d.mode] || '✈️';
    out.push(['The journey', gcal(`${em} ${cityOnly(d.from)} → ${cityOnly(d.to)}${d.number ? ' · ' + d.number : ''}`, a, Math.max(b, a + 30 * 6e4), `${MODES[d.mode] || 'Plane'}${d.company ? ' · ' + d.company : ''}${ref}${link}`)]);
  }
  if (i.kind === 'stay') {
    if (d.in_date) out.push(['The stay', gcal(`🏨 ${d.name || i.title}`, d.in_date, d.out_date || addDays(d.in_date, 1), `${d.address || cityOnly(d.city) || ''}${d.via ? '\nBooked on ' + (VIA[d.via] || d.via) : ''}${ref}${link}`, true)]);
    if (d.pay === 'later' && d.pay_by) out.push(['Payment reminder', gcal(`💳 Pay ${d.name || i.title}${d.pay_amount ? ' · ' + d.pay_amount : ''}`, d.pay_by, addDays(d.pay_by, 1), `${ref}${link}`, true)]);
    if (d.cancel_until) out.push(['Free cancellation ends', gcal(`⏳ Last day to cancel ${d.name || i.title} for free`, d.cancel_until, addDays(d.cancel_until, 1), `${ref}${link}`, true)]);
  }
  if (i.kind === 'activity' && d.date) {
    const a = toUTC(d.date, d.time || '10:00', d.tz);
    out.push(['Add to calendar', d.time ? gcal(`🎟️ ${i.title}`, a, a + 2 * 36e5, `${d.address || ''}${ref}${link}`) : gcal(`🎟️ ${i.title}`, d.date, addDays(d.date, 1), `${d.address || ''}${ref}${link}`, true)]);
  }
  return out;
}
function calSheet(i) {
  const L = calLinks(i);
  if (L.length === 1) { window.open(L[0][1], '_blank', 'noopener'); return; }
  sheet(`<h2>Add to the family calendar</h2><div class="card list">${L.map(([t, u]) => `<a class="row callink" href="${esc(u)}" target="_blank" rel="noopener"><span class="dot ok">${ic('calplus')}</span><span class="grow"><b>${t}</b></span>${ic('link')}</a>`).join('')}</div>
    <p class="note">Pick the family calendar when Google Calendar opens, then Save.</p>`);
}

function confirmSheet(title, text, yes, fn) {
  sheet(`<h2>${title}</h2><p class="note">${text}</p><div class="btns"><button class="ghost grow" data-act="close">Keep it</button><button class="danger wide" id="yes">${yes}</button></div>`);
  $('#yes').onclick = () => { closeSheet(); fn(); };
}
let tt; function toast(t) { const e = $('#toast'); e.textContent = t; e.hidden = false; clearTimeout(tt); tt = setTimeout(() => e.hidden = true, 2200); }

/* ---------- taps ---------- */
document.addEventListener('click', async e => {
  const t = e.target;
  if (t.closest('#scrim')) { closeSheet(); return; }
  const pv = t.closest('[data-pview]'); if (pv) { S.pview = pv.dataset.pview; render(); return; }
  const pc = t.closest('[data-pcat]'); if (pc) { S.pcat = S.pcat === pc.dataset.pcat ? '' : pc.dataset.pcat; S.ptg = ''; render(); return; }
  const ptg = t.closest('[data-ptg]'); if (ptg) { S.ptg = S.ptg === ptg.dataset.ptg ? '' : ptg.dataset.ptg; render(); return; }
  const chip = t.closest('.chip');
  if (chip) { if (chip.classList.contains('multi')) chip.classList.toggle('on'); else chip.parentElement.querySelectorAll('.chip').forEach(c => c.classList.toggle('on', c === chip)); return; }
  const st = t.closest('[data-step]');
  if (st) { const box = st.closest('.stepper'), b = box.querySelector('b'), nv = Math.max(+box.dataset.min, Math.min(+box.dataset.max, +b.dataset.v + +st.dataset.step)); b.dataset.v = nv; b.textContent = nv; return; }
  const op = t.closest('[data-open]'); if (op) { S.trip = op.dataset.open; S.tab = 'plan'; window.scrollTo(0, 0); render(); return; }
  const tb = t.closest('[data-tab]'); if (tb) { S.tab = tb.dataset.tab; render(); return; }
  if (t.closest('a')) return;
  const cb = t.closest('[data-cal]'); if (cb) { calSheet(S.items.find(x => x.id === cb.dataset.cal)); return; }
  const tzb = t.closest('[data-tzp]'); if (tzb) { const inp = $('#' + tzb.dataset.tzp + '-tz'); inp.hidden = false; tzb.hidden = true; inp.select(); return; }
  const sg = t.closest('.seg button'); if (sg) { sg.parentElement.querySelectorAll('button').forEach(b => b.classList.toggle('on', b === sg)); const pl = $('.paylater'); if (pl && sg.closest('[data-name="pay"]')) pl.hidden = sg.dataset.v !== 'later'; return; }
  const ws = t.closest('[data-wstep]'); if (ws) { wizGo(+ws.dataset.wstep); return; }
  const bk = t.closest('[data-book]'); if (bk) { const i = S.items.find(x => x.id === bk.dataset.book); S.editItem = i.id; legSheet(i); return; }
  const ck = t.closest('[data-check]');
  if (ck && !t.closest('[data-del]')) { const i = S.items.find(x => x.id === ck.dataset.check); punch(i); await sb.from('travel_items').update({ status: i.status }).eq('id', i.id); return; }
  const dl = t.closest('[data-del]'); if (dl) { delItem(dl.dataset.del); return; }
  const bn = t.closest('[data-been]'); if (bn) { const i = S.items.find(x => x.id === bn.dataset.been); punch(i); await sb.from('travel_items').update({ status: i.status }).eq('id', i.id); return; }
  const pk = t.closest('[data-pick]'); if (pk) { S.editItem = null; legSheet(null, pk.dataset.pick); return; }
  const dm = t.closest('[data-day]'); if (dm) { daySheet(dm.dataset.day); return; }
  const da = t.closest('[data-addday]'); if (da) { addToDay(da.dataset.addday); return; }
  const dact = t.closest('[data-dayact]');
  if (dact) { const date = dact.dataset.date, k = dact.dataset.dayact; S.editItem = null;
    if (k === 'transport' || k === 'stay') { const dd = days(trip()).find(x => x.date === date) || {};
      legSheet(null, k, k === 'transport' ? { dep_date: date, arr_date: date, from: dd.city || '' } : { in_date: date, out_date: addDays(date, 1), city: dd.city || '' }); return; }
    if (k === 'add') actSheet(null, date); if (k === 'daytrip') daytripSheet(date); if (k === 'move') moveSheet(date); if (k === 'place') placeSheet(null, date); return; }
  const as = t.closest('[data-assign]'); if (as) { const i = S.items.find(x => x.id === as.dataset.assign); i.data = { ...i.data, day: as.dataset.date }; closeSheet(); render(); await sb.from('travel_items').update({ data: i.data }).eq('id', i.id); return; }
  const rdt = t.closest('[data-rmdt]'); if (rdt) { const [date, city] = rdt.dataset.rmdt.split('|'), tr = trip(), p = planOf(tr); p.daytrips = p.daytrips.filter(x => !(x.date === date && x.city === city)); await savePlan(tr, p); return; }
  const sgb = t.closest('[data-seg]'); if (sgb && sgb.classList.contains('stop')) { segSheet(+sgb.dataset.seg); return; }
  const ed = t.closest('[data-edit]');
  if (ed) { const i = S.items.find(x => x.id === ed.dataset.edit); if (!i) return; S.editItem = i.id;
    if (i.kind === 'place') placeSheet(i); else if (i.kind === 'activity') actSheet(i); else legSheet(i); return; }
  const a = t.closest('[data-act]'); if (!a) return;
  const act = a.dataset.act;
  if (act === 'wiz-next') wizGo(Math.min(S.wiz.k + 1, S.wiz.steps.length - 1));
  if (act === 'wiz-back') wizGo(Math.max(S.wiz.k - 1, 0));
  if (act === 'wiz-save') S.wiz && S.wiz.onSave();
  if (act === 'new-trip') { S.editTrip = null; tripSheet(null); }
  if (act === 'edit-trip') { S.editTrip = S.trip; tripSheet(trip()); }
  if (act === 'save-trip') saveTrip();
  if (act === 'del-trip') confirmSheet('Delete this trip?', 'Its bookings, to-dos and places go too.', 'Delete trip', async () => {
    const id = S.editTrip; S.trips = S.trips.filter(x => x.id !== id); S.items = S.items.filter(x => x.trip_id !== id); S.trip = null; render();
    await sb.from('travel_items').delete().eq('trip_id', id); await sb.from('travel_trips').delete().eq('id', id); });
  if (act === 'back') { S.trip = null; render(); window.scrollTo(0, 0); }
  if (act === 'add-place') { S.editItem = null; placeSheet(null); }
  if (act === 'add-leg') { S.editItem = null; legSheet(null); }
  if (act === 'save-daytrip') { const city = v('dt-city'); if (!city) { toast('To where?'); return; }
    const dates = $$('#dt-days .chip.on').map(c => c.dataset.v); if (!dates.length) { toast('Pick a day'); return; }
    const tr = trip(), p = planOf(tr); dates.forEach(date => { if (!p.daytrips.some(x => x.date === date && same(x.city, city))) p.daytrips.push({ date, city }); });
    closeSheet(); await savePlan(tr, p); }
  if (act === 'save-move') saveMove(a.dataset.date);
  if (act === 'save-seg') { const tr = trip(), p = planOf(tr), s = p.segments[+a.dataset.k]; s.city = v('sg-city') || s.city; s.nights = num('sg-nights');
    const merged = []; p.segments.forEach(x => { const l = merged[merged.length - 1]; if (l && same(l.city, x.city)) l.nights += x.nights; else merged.push(x); }); p.segments = merged;
    closeSheet(); await savePlan(tr, p); }
  if (act === 'del-seg') { const tr = trip(), p = planOf(tr), k = +a.dataset.k, gone = p.segments.splice(k, 1)[0];
    (p.segments[k - 1] || p.segments[0]).nights += gone.nights;
    const merged = []; p.segments.forEach(x => { const l = merged[merged.length - 1]; if (l && same(l.city, x.city)) l.nights += x.nights; else merged.push(x); }); p.segments = merged;
    closeSheet(); await savePlan(tr, p); }
  if (act === 'del-item') { const id = S.editItem; confirmSheet('Remove this?', 'It will be gone from the trip.', 'Remove', () => delItem(id)); }
  if (act === 'close') closeSheet();
});
document.addEventListener('change', e => {
  if (e.target.id === 't-start' && $('#t-end')) { const en = $('#t-end'); en.min = e.target.value; if (!en.value || en.value <= e.target.value) en.value = addDays(e.target.value, 7); }
  if (e.target.id === 'l-freecancel') { const r = $('.cancelrow'); r.hidden = !e.target.checked; }
});
document.addEventListener('input', e => {
  const p = { 'l-from': 'dep', 'l-to': 'arr' }[e.target.id]; if (!p) return;
  const inp = $('#' + p + '-tz'); if (!inp || !inp.hidden) return; const z = guessTz(e.target.value); if (!z) return;
  inp.value = z; $('#' + p + '-tzl').textContent = tzName(z) + ' time';
});
document.addEventListener('keydown', e => { if (e.key === 'Enter' && e.target.id === 't-to') { e.preventDefault(); saveTrip(); }
  if (e.target.id === 'p-tag' && (e.key === 'Enter' || e.key === ',')) { e.preventDefault(); addTag(e.target); } });
document.addEventListener('submit', async e => {
  if (e.target.id !== 'add-todo') return;
  e.preventDefault(); const inp = $('#todo-in'), title = inp.value.trim(); if (!title) return;
  inp.value = '';
  const { data, error } = await sb.from('travel_items').insert({ kind: 'todo', title, status: 'todo', data: {}, sort: tripItems().length, trip_id: S.trip, household_id: S.hid }).select().single();
  if (error) { toast('Could not save'); return; }
  S.items.push(data); render(); const n = $('#todo-in'); if (n) n.focus();
});

/* ---------- start ---------- */
async function load() {
  const [a, b] = await Promise.all([
    sb.from('travel_trips').select('*').eq('household_id', S.hid),
    sb.from('travel_items').select('*').eq('household_id', S.hid)]);
  if (a.error || b.error) { toast('Could not load trips'); return; }
  S.trips = a.data || []; S.items = (b.data || []).map(i => ({ ...i, data: i.data || {} })); S.loaded = true;
  if ($('#sheet-wrap').hidden) render();
}
async function boot() {
  const { data } = await sb.auth.getSession();
  S.user = data.session && data.session.user;
  if (!S.user) { $('#app').innerHTML = '<p class="note center">Sign in from the Nest home screen</p>'; return; }
  const { data: m } = await sb.from('members').select('household_id').eq('user_id', S.user.id).limit(1);
  S.hid = m && m[0] && m[0].household_id;
  if (!S.hid) { $('#app').innerHTML = '<p class="note center">No household found for this account</p>'; return; }
  await load();
  sb.channel('travel-' + S.hid)
    .on('postgres_changes', { event: '*', schema: 'public', table: 'travel_trips', filter: 'household_id=eq.' + S.hid }, () => { clearTimeout(S.rt); S.rt = setTimeout(load, 600); })
    .on('postgres_changes', { event: '*', schema: 'public', table: 'travel_items', filter: 'household_id=eq.' + S.hid }, () => { clearTimeout(S.rt); S.rt = setTimeout(load, 600); })
    .subscribe();
}
window.__trv = { S, tripStats, reset: () => { closeSheet(); S.trip = null; S.tab = 'plan'; render(); window.scrollTo(0, 0); } };
render(); boot();
})();
