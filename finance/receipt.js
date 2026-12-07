/* Finance: scan the QR code on a receipt and fill in the expense (amount, date, shop).
   The shop and its category are remembered by the shop's tax number (ΑΦΜ), and a receipt
   that's already logged is spotted. Hooks into app.js without changing it. */
(() => {
'use strict';
ICONS.scan = '<path d="M3 8V5a2 2 0 0 1 2-2h3"/><path d="M16 3h3a2 2 0 0 1 2 2v3"/><path d="M21 16v3a2 2 0 0 1-2 2h-3"/><path d="M8 21H5a2 2 0 0 1-2-2v-3"/><path d="M7 12h10"/>';
const SAMPLE_RECEIPT = 'https://mydatapi.aade.gr/myDATA/TimologioQR/QRInfo?q=Rv3NTgL0qxKHaDlC3K08uOMOoyleOnuNaBa3EXOicOOzEn0EOTVm8akifx3zqngOQQLzUyDcV2R%2fXwDNWaNhEWPoGtGN6Pwkv3q7KWkQEhU%3d';

// the new-expense form gets a "Scan receipt" button and two hidden fields for the receipt
const baseForm = expenseForm;
expenseForm = function (e = {}) {
  let h = baseForm(e);
  if (e.id) return h;
  h = h.replace(/(<div class="sheet-head"><h3>New expense<\/h3>)(<button type="button" class="x"[^>]*>[\s\S]*?<\/button>)/,
    `$1<span class="headbtns"><button type="button" class="scanbtn" data-act="scanReceipt">${ic('scan', 16)} Scan receipt</button>$2</span>`);
  return h.replace('<input type="hidden" name="id" value="">',
    `<input type="hidden" name="id" value=""><input type="hidden" name="r_mark" value="${esc(e.r_mark || '')}"><input type="hidden" name="r_afm" value="${esc(e.r_afm || '')}">`);
};
ACTIONS.scanReceipt = () => openScanner();

// after a scanned expense is saved, remember the receipt (and through it the shop's name and category)
const baseSave = FORMS.expense;
FORMS.expense = async (fd, ...rest) => {
  const r = { mark: fd.get('r_mark') || null, afm: fd.get('r_afm') || null, name: (fd.get('note') || '').trim() || null, category_id: fd.get('category_id') || null, amount: num(fd.get('amount')) || null };
  const out = await baseSave(fd, ...rest);
  const saved = !document.getElementById('sheet').classList.contains('open');
  if (saved && !fd.get('id') && (r.mark || r.afm)) await sb.from('receipts').insert({ household_id: S.household.id, ...r });
  return out;
};

const loadScript = src => new Promise((ok, no) => { const s = document.createElement('script'); s.src = src; s.onload = ok; s.onerror = no; document.head.appendChild(s); });
window.openScanner = async function openScanner() {
  closeSheet();
  const box = document.createElement('div'); box.id = 'scanner';
  box.innerHTML = `<video playsinline muted></video><div class="scanframe"><i></i><i></i><i></i><i></i></div>
    <div class="scanbar"><span id="scanmsg">Point at the QR code</span>
      <div class="scanbtns">${window.__fakeReqs ? '<button type="button" class="btn" id="scandemo">Use a sample receipt</button>' : ''}<button type="button" class="btn" id="scanx">Type it instead</button></div></div>`;
  document.body.appendChild(box);
  const video = box.querySelector('video'), msg = t => { const m = box.querySelector('#scanmsg'); if (m) m.textContent = t; };
  let stream = null, done = false, timer;
  const stop = () => { done = true; clearTimeout(timer); if (stream) stream.getTracks().forEach(t => t.stop()); box.remove(); };
  box.querySelector('#scanx').onclick = () => { stop(); openSheet(expenseForm()); };
  const demo = box.querySelector('#scandemo'); if (demo) demo.onclick = () => { stop(); readReceipt(SAMPLE_RECEIPT); };
  try { stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' }, audio: false }); }
  catch { msg('The camera is off. Allow camera access for Nest in Chrome, then try again.'); return; }
  if (done) { stream.getTracks().forEach(t => t.stop()); return; }
  video.srcObject = stream; try { await video.play(); } catch {}
  let detect;
  if ('BarcodeDetector' in window) { const bd = new BarcodeDetector({ formats: ['qr_code'] }); detect = async () => ((await bd.detect(video))[0] || {}).rawValue; }
  else {
    try { await loadScript('https://cdn.jsdelivr.net/npm/jsqr@1.4.0/dist/jsQR.js'); } catch { msg('Could not start the scanner'); return; }
    const c = document.createElement('canvas'), x = c.getContext('2d', { willReadFrequently: true });
    detect = async () => { const w = video.videoWidth, h = video.videoHeight; if (!w) return null; c.width = w; c.height = h; x.drawImage(video, 0, 0, w, h); const r = window.jsQR(x.getImageData(0, 0, w, h).data, w, h); return r && r.data; };
  }
  const loop = async () => {
    if (done) return;
    let v = null; try { v = await detect(); } catch {}
    if (v) { if (navigator.vibrate) navigator.vibrate(30); stop(); readReceipt(v); return; }
    timer = setTimeout(loop, 180);
  };
  loop();
};

// a receipt that's already logged: ask before adding it a second time
function askAgain(prev) {
  return new Promise(done => {
    const when = new Date(prev.created_at).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
    openSheet(`<div class="stack"><div class="sheet-head"><h3>Already logged</h3><button type="button" class="x" id="dup-x">${ic('x', 16)}</button></div>
      <p class="muted" style="margin:0">You added this receipt${prev.amount != null ? ' (' + eur(+prev.amount) + ')' : ''} on ${when}.</p>
      <button type="button" class="btn primary" id="dup-no">Don't add it</button><button type="button" class="btn" id="dup-yes">Add it again</button></div>`);
    const panel = document.getElementById('sheet');
    panel.querySelector('#dup-yes').onclick = () => done(true);
    panel.querySelector('#dup-no').onclick = panel.querySelector('#dup-x').onclick = () => { closeSheet(); done(false); };
  });
}
async function readReceipt(text) {
  if (!/^https?:\/\//i.test(text || '')) { toast("That QR code isn't a receipt"); return openSheet(expenseForm()); }
  toast('Reading the receipt…');
  let r = null;
  try { const { data, error } = await sb.functions.invoke('receipt', { body: { url: text } }); if (!error) r = data; } catch {}
  if (!r || r.error || (r.total == null && !r.date && !r.afm)) { toast("Couldn't read this receipt. Type it in instead."); return openSheet(expenseForm()); }
  const hid = S.household.id;
  // the receipt's AADE number, or failing that the QR code itself, tells a receipt apart
  r.mark = r.mark || 'QR ' + text.slice(0, 300);
  if (r.mark) {
    const { data: dup } = await sb.from('receipts').select('amount, created_at').eq('household_id', hid).eq('mark', r.mark).order('created_at', { ascending: false }).limit(1);
    if (dup && dup.length && !(await askAgain(dup[0]))) return;
  }
  let shop = null;
  if (r.afm) { const { data } = await sb.from('receipts').select('name, category_id').eq('household_id', hid).eq('afm', r.afm).order('created_at', { ascending: false }).limit(1); shop = (data || [])[0] || null; }
  openSheet(expenseForm({ amount: r.total ?? undefined, spent_on: r.date || todayStr(), note: (shop && shop.name) || r.name || '',
    category_id: (shop && S.cats.some(c => c.id === shop.category_id) && shop.category_id) || undefined, r_mark: r.mark || '', r_afm: r.afm || '' }));
  if (r.total == null) toast("Couldn't find the total. Type it in.");
}
})();
