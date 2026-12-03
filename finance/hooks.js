/* Nest: small additions to Finance, kept separate so Finance's own code stays unchanged. */
TABS[0][1] = 'target'; TABS[0][2] = 'Budget';   // "Home" would look like the Nest home
window.__nestFinance = { get S() { return S; }, render: () => render() };
// A short summary for the Nest home screen (always the current period).
window.__nestFinance.summary = () => {
  if (!S.household) return null;
  const keep = { period: S.period, month: S.month };
  S.period = 0; S.month = monthKey(new Date());
  try {
    const Rg = homeRange();
    const ex = S.exp.filter(e => e.paid_by === uid() && e.spent_on >= Rg.from && e.spent_on <= Rg.to);
    const left = myBudgetTotal() - sum(spendOnly(ex));
    const t = catTotals(ex.filter(e => !e.recurring_id));
    const cats = S.cats.filter(c => !isSavingCat(c)).map(c => ({ name: c.name, spent: t[c.id] || 0, budget: budgetOf(c.id) })).filter(r => r.budget);
    const bills = S.recurring.filter(r => !isFixed(r) && !paidNow(r)).map(r => ({ name: r.name, min: +r.min_amount || 0, max: +r.max_amount || 0 }));
    return { left, daysLeft: Rg.daysLeft, cats, bills };
  } catch (e) { console.error(e); return null; } finally { S.period = keep.period; S.month = keep.month; }
};
// Stats: one plain sentence instead of three big numbers at the top
if (typeof viewStats === 'function' && typeof statsRanges === 'function') {
  const statsBase = viewStats;
  viewStats = function () {
    const html = statsBase(), R = statsRanges();
    const spent = sum(spendOnly(rangeExp(R.cur))), prevSpent = sum(spendOnly(rangeExp(R.prev))), diff = spent - prevSpent;
    const line = `<div class="card"><p class="statline">You've spent <b>${eur0(spent)}</b> since ${esc(R.cur.label.split(' – ')[0])}, about <b>${eur0(spent / R.days)}</b> a day.${prevSpent ? ` That's <b class="${diff > 0 ? 'neg' : 'pos'}">${eur0(Math.abs(diff))} ${diff > 0 ? 'more' : 'less'}</b> than ${R.prevWord}.` : ''}</p></div>`;
    return html.replace(/<div class="card"><div class="grid3" style="margin-top:0">[\s\S]*?<\/div><\/div>/, line);
  };
}
// Savings from a bonus (Christmas, Easter, summer): it goes into the account,
// but it isn't part of that pay period's savings budget.
const BONUS = { xmas: ['tree', 'Christmas'], easter: ['egg', 'Easter'], summer: ['sun', 'Summer'] };
if (typeof savedInto === 'function') {
  const savedBase = savedInto;
  savedInto = function (...a) {
    const all = S.sav; S.sav = all.filter(s => !s.bonus);
    try { return savedBase(...a); } finally { S.sav = all; }
  };
}
if (typeof savingForm === 'function') {
  const formBase = savingForm;
  savingForm = function (s = {}, kind = 'in') {
    const b = s.bonus || '';
    const seg = `<div class="bonuspick"><div class="muted">Where is it from?</div>
      <div class="seg"><label><input type="radio" name="bonus" value="" ${b ? '' : 'checked'}><span>Pay</span></label>
      ${Object.entries(BONUS).map(([k, [icon, name]]) => `<label><input type="radio" name="bonus" value="${k}" ${b === k ? 'checked' : ''}><span>${ic(icon, 14)} ${name}</span></label>`).join('')}</div>
      <small class="muted">A bonus goes into the account but doesn't count toward this pay period's savings budget.</small></div>`;
    return formBase(s, kind).replace('<input class="amount', seg + '<input class="amount');
  };
}
FORMS.saving = async fd => {
  const amount = num(fd.get('amount'));
  if (!(amount > 0)) return toast('Enter an amount');
  const out = fd.get('kind') === 'out', bonus = !out && BONUS[fd.get('bonus')] ? fd.get('bonus') : null;
  const row = {
    household_id: S.household.id,
    amount: Math.round(amount * 100) / 100 * (out ? -1 : 1),
    note: fd.get('note').trim() || (bonus ? `${BONUS[bonus][1]} bonus` : null), saved_on: fd.get('saved_on'), bonus,
    account: ['joint', 'child'].includes(fd.get('account')) && (fd.get('account') !== 'child' || hasChild()) ? fd.get('account') : 'personal'
  };
  const id = fd.get('id');
  if (row.account !== 'joint' || !id) row.saved_by = uid();
  if (id) await q(sb.from('savings').update(row).eq('id', id));
  else await q(sb.from('savings').insert(row));
  closeSheet();
  S.calc = null;
  await refresh(row.amount > 0 ? 'Saved' : 'Withdrawal logged');
};
if (S.household) render();
