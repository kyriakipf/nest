/* Moves this app's page header (date picker, page switches, titles) into the Nest hub's top bar. */
(function () {
  if (window.parent === window) return;
  const CFG = window.NEST_HEADER; // { hide: [css], picker: {...}, seg: {...} }
  document.documentElement.classList.add('embedded');
  const st = document.createElement('style');
  st.textContent = CFG.hide.map(s => `.embedded ${s}`).join(',') + '{display:none!important}';
  document.head.appendChild(st);
  const visible = el => el && el.getClientRects().length > 0 || (el && el.offsetParent !== null);
  let last = '';
  // an open sheet or pop-up, and what closes it (for the phone's back button)
  const SHEETS = [['#scanner', '#scanx'], ['#sheet.open', '#sheet .backdrop'], ['#sheet-wrap:not([hidden])', '#scrim'], ['#pop', '#pop .scrim']];
  const openSheet = () => !CFG.ownBack && SHEETS.find(([o]) => document.querySelector(o));
  function state() {
    const P = CFG.picker, r = P && document.querySelector(P.root);
    if (r) {
      const p = r.querySelector(P.prev), n = r.querySelector(P.next), t = P.today && r.querySelector(P.today);
      return { kind: 'picker', label: P.label(r), prev: !!p && !p.disabled, next: !!n && !n.disabled, today: !!t };
    }
    const back = !!(CFG.back && document.querySelector(CFG.back));
    const G = CFG.seg, g = G && document.querySelector(G.root);
    if (g) return { kind: 'seg', back, options: [...g.querySelectorAll(G.option)].map(o => ({ label: (o.dataset.label || o.textContent).trim(), count: o.dataset.count || '', on: G.isOn(o) })) };
    const A = CFG.action, a = A && document.querySelector(A.root);
    if (a) return { kind: 'action', back, label: A.label };
    return { kind: 'none', back };
  }
  function post() {
    const msg = { nest: 'header', ...state(), sheet: !!openSheet(), tone: document.documentElement.classList.contains('arcade-on') ? 'arcade' : document.documentElement.classList.contains('ticket-on') ? 'ticket' : '' }, s = JSON.stringify(msg);
    if (s !== last) { last = s; window.parent.postMessage(msg, '*'); }
  }
  let tm;
  new MutationObserver(() => { clearTimeout(tm); tm = setTimeout(post, 30); })
    .observe(document.documentElement, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ['disabled', 'checked', 'class', 'hidden'] });
  document.addEventListener('change', () => setTimeout(post, 30), true);
  window.addEventListener('message', e => {
    const d = e.data || {};
    if (d.nest === 'hello') { last = ''; post(); }
    if (d.nest === 'quick' && CFG.quick) { let ok = false; try { ok = CFG.quick(d.what); } catch (er) { console.error(er); } if (ok) window.parent.postMessage({ nest: 'quick-ok', what: d.what }, '*'); }
    if (d.nest === 'reset' && CFG.reset) { try { CFG.reset(); } catch (er) { console.error(er); } window.scrollTo(0, 0); setTimeout(() => { last = ''; post(); }, 60); }
    if (d.nest === 'pick' && CFG.picker) {
      const r = document.querySelector(CFG.picker.root); if (!r) return;
      const b = r.querySelector(d.dir === 'prev' ? CFG.picker.prev : d.dir === 'next' ? CFG.picker.next : CFG.picker.today);
      if (b && !b.disabled) b.click();
    }
    if (d.nest === 'hwback') { const s = openSheet(), c = s && document.querySelector(s[1]); if (c) c.click(); }
    if (d.nest === 'back' && CFG.back) { const el = document.querySelector(CFG.back); if (el) el.click(); }
    if (d.nest === 'action' && CFG.action) { const el = document.querySelector(CFG.action.root); if (el) el.click(); }
    if (d.nest === 'seg' && CFG.seg) {
      const g = document.querySelector(CFG.seg.root); if (!g) return;
      const o = g.querySelectorAll(CFG.seg.option)[d.i]; if (o) { o.click(); setTimeout(() => { last = ''; post(); }, 60); }
    }
  });
  setTimeout(post, 300);
})();
