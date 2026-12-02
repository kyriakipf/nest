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
if (S.household) render();
