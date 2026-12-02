/* Nest Groceries: one shared paper list. Write what you need, tap it once it's in the basket. */
(() => {
'use strict';
const CFG = window.NEST_CONFIG;
const sb = window.supabase.createClient(CFG.url, CFG.key);
const T = 'groceries_items';
const S = { user: null, hid: null, items: [], loaded: false, editing: null };
const $ = s => document.querySelector(s);
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

/* "milk x2" (or χ2 on a Greek keyboard), "flour x500g", "x1.5kg chicken", "water x6l", "2 milk", "500g flour", "bread" → { name, qty } */
const UNIT = '(?:kg|g|gr|l|lt|ml)';
function parse(text) {
  let t = text.trim().replace(/\s+/g, ' '), qty = '', m;
  if ((m = t.match(new RegExp(`(?:^|\\s)[x×χΧ]\\s?(\\d+(?:[.,]\\d+)?)\\s?(${UNIT})?(?=\\s|$)`, 'i')))) {
    qty = m[1] + (m[2] || '').toLowerCase(); t = (t.slice(0, m.index) + ' ' + t.slice(m.index + m[0].length)).trim();
  } else if ((m = t.match(new RegExp(`^(\\d+(?:[.,]\\d+)?)\\s?(${UNIT}|pcs|pack|packs)?\\s+(.+)$`, 'i')))) {
    qty = m[1] + (m[2] || '').toLowerCase(); t = m[3];
  }
  t = t.replace(/\s+/g, ' ').trim();
  return { name: t.charAt(0).toUpperCase() + t.slice(1), qty };
}

/* hand-drawn scribbles: the word decides the style, and longer words get more strokes */
const hash = s => [...String(s).toLowerCase()].reduce((a, c) => (a * 31 + c.charCodeAt(0)) % 233280, 7);
function scribble(word) {
  let s = hash(word); const r = () => { s = (s * 9301 + 49297) % 233280; return s / 233280; };
  const n = Math.max(3, Math.round(String(word).length * .9)), w = 100 / n, f = v => v.toFixed(1);
  let d = '';
  switch (hash(word) % 5) {
    case 0: // zig-zag back and forth
      d = `M -2 ${f(11 + r() * 3)}`;
      for (let i = 0; i <= n * 2; i++) d += ` L ${f(-2 + i * w / 2 + r() * 2)} ${f(i % 2 ? 2 + r() * 5 : 13 + r() * 5)}`;
      break;
    case 1: // loopy, like a row of cursive e's
      d = `M -2 ${f(12 + r() * 2)}`;
      for (let i = 0; i < n; i++) { const x = i * w; d += ` C ${f(x + w * .9)} ${f(12 + r() * 3)} ${f(x + w * 1.1)} ${f(2 + r() * 3)} ${f(x + w * .55)} ${f(3 + r() * 2)} S ${f(x + w * .2)} ${f(14 + r() * 3)} ${f(x + w)} ${f(12 + r() * 3)}`; }
      break;
    case 2: // two quick strokes, one slightly wavy
      d = `M -3 ${f(8 + r() * 2)} Q 50 ${f(5 + r() * 4)} 103 ${f(8 + r() * 3)} M -2 ${f(13 + r() * 2)} Q 30 ${f(15 + r() * 3)} 55 ${f(12 + r() * 2)} T 102 ${f(11 + r() * 3)}`;
      break;
    case 3: // tight wavy squiggle
      d = `M -2 ${f(10 + r() * 2)}`;
      for (let i = 0; i < n * 2; i++) d += ` Q ${f(i * w / 2 + w / 4)} ${f(i % 2 ? 17 + r() * 3 : 3 - r() * 3)} ${f((i + 1) * w / 2)} ${f(9 + r() * 3)}`;
      break;
    default: // one confident line, then a hurried zig-zag back over it
      d = `M -3 ${f(12 + r() * 2)} L 103 ${f(7 + r() * 3)} L ${f(94 - r() * 4)} ${f(12 + r() * 3)}`;
      for (let x = 92; x > 0; x -= w * 1.4) d += ` L ${f(x - w * .7)} ${f(4 + r() * 4)} L ${f(x - w * 1.4)} ${f(13 + r() * 4)}`;
  }
  return `<svg class="scr" viewBox="0 0 100 20" preserveAspectRatio="none" aria-hidden="true"><path d="${d}"/></svg>`;
}

const itemHtml = i => `<li class="item ${i.done ? 'done' : ''}" data-id="${esc(i.id)}">
    <span class="qty">${esc(i.qty || '')}</span>
    <span class="txt"><span class="w">${esc(i.name)}${scribble(i.name)}</span></span>
  </li>`;

function render() {
  const open = S.items.filter(i => !i.done).length, done = S.items.length - open;
  $('#app').innerHTML = `
    <div class="pad">
      <div class="binding"></div>
      <div class="sheet" id="sheet">
        <div class="head"><h1>Shopping list</h1><span class="count">${S.items.length ? (open ? `${open} to get` : 'all done!') : ''}</span></div>
        <ul class="lines" id="lines">
          ${S.items.map(itemHtml).join('')}
          <li class="add"><span class="qty"></span><form id="add"><input id="new" autocomplete="off" enterkeyhint="next" placeholder="${S.items.length ? 'add more…' : 'what do we need?'}" maxlength="60"></form></li>
          ${'<li class="blank"></li>'.repeat(S.items.length ? 3 : 7)}
        </ul>
        <p class="hint">${S.items.length ? 'Tap to cross off · hold to change' : 'Tip: add amounts like “milk x2” or “flour x500g”'}</p>
      </div>
      ${S.items.length ? `<div class="actions">
        ${done ? `<button class="pen" data-act="clear-done">Erase crossed off</button>` : ''}
        <button class="pen tear" data-act="clear-all">Tear off page</button>
      </div>` : ''}
    </div>`;
  if (S.focus) { const n = $('#new'); n.focus(); S.focus = false; }
}

/* ---------- data ---------- */
async function load() {
  const { data, error } = await sb.from(T).select('*').eq('household_id', S.hid).order('created_at', { ascending: true });
  if (error) { toast('Could not load the list'); return; }
  S.items = data || []; S.loaded = true; render();
}
async function add(text) {
  const p = parse(text); if (!p.name) return;
  const tmp = { id: 'tmp' + Date.now(), household_id: S.hid, name: p.name, qty: p.qty, done: false, created_at: new Date().toISOString() };
  const first = !S.items.length; S.items.push(tmp);
  if (first) { S.focus = true; render(); }
  else { // write it on the next line and keep the pen (and keyboard) where it is
    $('.add').insertAdjacentHTML('beforebegin', itemHtml(tmp)); $('#new').value = '';
    const open = S.items.filter(i => !i.done).length; $('.count').textContent = open ? `${open} to get` : 'all done!';
  }
  const { data, error } = await sb.from(T).insert({ household_id: S.hid, name: p.name, qty: p.qty || null, done: false, by_user: S.user.id }).select().single();
  if (error) { toast('Could not save'); S.items = S.items.filter(i => i !== tmp); render(); return; }
  const li = document.querySelector(`[data-id="${tmp.id}"]`);
  Object.assign(tmp, data); if (li) li.dataset.id = tmp.id;
}
async function toggle(id) {
  const it = S.items.find(i => i.id === id); if (!it) return;
  it.done = !it.done;
  const li = document.querySelector(`[data-id="${CSS.escape(id)}"]`);
  if (li) { li.classList.toggle('done', it.done); li.classList.add('anim'); setTimeout(() => li.classList.remove('anim'), 500); }
  const c = $('.count'); const open = S.items.filter(i => !i.done).length; if (c) c.textContent = open ? `${open} to get` : 'all done!';
  if (navigator.vibrate) navigator.vibrate(8);
  await sb.from(T).update({ done: it.done }).eq('id', id);
  if (!document.querySelector('[data-act="clear-done"]') !== !S.items.some(i => i.done)) render();
}
async function save(id, name, qty) {
  const it = S.items.find(i => i.id === id); if (!it) return;
  it.name = name; it.qty = qty; render();
  await sb.from(T).update({ name, qty: qty || null }).eq('id', id);
}
async function erase(id) {
  S.items = S.items.filter(i => i.id !== id); render();
  await sb.from(T).delete().eq('id', id);
}
async function clearDone() {
  document.querySelectorAll('.item.done').forEach(li => li.classList.add('rubbed'));
  setTimeout(async () => {
    const ids = S.items.filter(i => i.done).map(i => i.id);
    S.items = S.items.filter(i => !i.done); render();
    if (ids.length) await sb.from(T).delete().in('id', ids);
  }, 380);
}
async function clearAll() {
  const sh = $('#sheet'); if (!sh) return;
  // a ragged rip along the top, and a few torn scraps left under the binding
  let top = [], bot = [];
  for (let x = 0; x <= 100; x += 2.5 + Math.random() * 2.5) { const y = (Math.random() * 7).toFixed(1); top.push(`${x.toFixed(1)}% ${y}px`); bot.push(`${x.toFixed(1)}% calc(100% - ${(7 - y).toFixed(1)}px)`); }
  // the torn page is a copy lifted off the pad; the fresh page is already underneath
  const pad0 = $('.pad').getBoundingClientRect(), r = sh.getBoundingClientRect();
  const ghost = sh.cloneNode(true); ghost.removeAttribute('id');
  ghost.style.cssText = `position:absolute;left:${r.left - pad0.left}px;top:${r.top - pad0.top}px;width:${r.width}px;margin:0;clip-path:polygon(${top.join(',')}, 100% 0, 100% 100%, 0 100%)`;
  document.documentElement.classList.add('tearing');
  S.items = []; render();
  const stub = document.createElement('div'); stub.className = 'stub'; stub.style.clipPath = `polygon(0 0, 100% 0, ${bot.reverse().join(',')})`;
  $('.binding').after(stub);
  $('.pad').appendChild(ghost);
  requestAnimationFrame(() => ghost.classList.add('torn'));
  setTimeout(() => { ghost.remove(); document.documentElement.classList.remove('tearing'); }, 1050);
  await sb.from(T).delete().eq('household_id', S.hid);
}

/* ---------- little sheets ---------- */
function popup(html) {
  close();
  const w = document.createElement('div'); w.id = 'pop'; w.innerHTML = `<div class="scrim"></div><div class="note">${html}</div>`;
  document.body.appendChild(w); w.querySelector('.scrim').onclick = close;
  return w;
}
function close() { const w = $('#pop'); if (w) w.remove(); }
function editItem(id) {
  const it = S.items.find(i => i.id === id); if (!it) return;
  const w = popup(`<h2>Change it</h2>
    <label>What<input id="e-name" value="${esc(it.name)}" maxlength="60"></label>
    <label>How much<div class="step"><button data-d="-1" aria-label="Less">−</button><input id="e-qty" value="${esc(it.qty || '')}" placeholder="—" maxlength="12"><button data-d="1" aria-label="More">+</button></div></label>
    <div class="row"><button class="ghost" id="e-del">Erase</button><button class="ink" id="e-ok">Done</button></div>`);
  w.querySelectorAll('[data-d]').forEach(b => b.onclick = () => {
    const q = $('#e-qty'), m = q.value.match(/^(\d+)(.*)$/), n = m ? +m[1] : 0, n2 = Math.max(0, n + +b.dataset.d);
    q.value = n2 ? n2 + (m ? m[2] : '') : '';
  });
  $('#e-ok').onclick = () => { const n = $('#e-name').value.trim(); if (n) save(id, n, $('#e-qty').value.trim()); close(); };
  $('#e-del').onclick = () => { close(); erase(id); };
}
function confirmTear() {
  popup(`<h2>Tear off this page?</h2><p>Everything on the list goes, crossed off or not.</p>
    <div class="row"><button class="ghost" id="c-no">Keep it</button><button class="ink" id="c-yes">Tear it off</button></div>`);
  $('#c-no').onclick = close; $('#c-yes').onclick = () => { close(); clearAll(); };
}
let tt; function toast(t) { const e = $('#toast'); e.textContent = t; e.hidden = false; clearTimeout(tt); tt = setTimeout(() => e.hidden = true, 2200); }

/* ---------- taps ---------- */
let pressT = null, pressed = null, longDone = false;
document.addEventListener('pointerdown', e => {
  const li = e.target.closest('.item'); if (!li) return;
  pressed = li; longDone = false;
  pressT = setTimeout(() => { longDone = true; if (navigator.vibrate) navigator.vibrate(15); editItem(li.dataset.id); }, 480);
});
['pointerup', 'pointercancel', 'pointerleave'].forEach(t => document.addEventListener(t, () => clearTimeout(pressT)));
document.addEventListener('scroll', () => clearTimeout(pressT), true);
document.addEventListener('contextmenu', e => { if (e.target.closest('.item')) e.preventDefault(); });
document.addEventListener('click', e => {
  const li = e.target.closest('.item');
  if (li) { if (!longDone && li === pressed) toggle(li.dataset.id); return; }
  const a = e.target.closest('[data-act]'); if (!a) return;
  if (a.dataset.act === 'clear-done') clearDone();
  if (a.dataset.act === 'clear-all') confirmTear();
});
document.addEventListener('submit', e => {
  if (e.target.id !== 'add') return;
  e.preventDefault(); const v = $('#new').value; if (v.trim()) add(v);
});

/* ---------- start ---------- */
async function boot() {
  const { data } = await sb.auth.getSession();
  S.user = data.session && data.session.user;
  if (!S.user) { $('#app').innerHTML = '<p class="hint" style="text-align:center;margin-top:30vh">Sign in from the Nest home screen</p>'; return; }
  const { data: m } = await sb.from('members').select('household_id').eq('user_id', S.user.id).limit(1);
  S.hid = m && m[0] && m[0].household_id;
  if (!S.hid) { $('#app').innerHTML = '<p class="hint" style="text-align:center;margin-top:30vh">No household found for this account</p>'; return; }
  await load();
  sb.channel('groceries-' + S.hid).on('postgres_changes', { event: '*', schema: 'public', table: T, filter: 'household_id=eq.' + S.hid }, () => {
    clearTimeout(S.rt); S.rt = setTimeout(() => { if (!$('#pop') && document.activeElement !== $('#new')) load(); }, 400);
  }).subscribe();
}
window.__groc = { S, reset: () => { close(); window.scrollTo(0, 0); } };
render(); boot();
})();
