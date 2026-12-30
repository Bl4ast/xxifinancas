export const today = () => new Date().toLocaleDateString('sv');
export const brl = cents => (cents / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
export const toCents = value => {
  let s = String(value).replace(/[^\d,.-]/g, '');
  if (s.includes(',')) s = s.replace(/\./g, '').replace(',', '.');
  return Math.round(Number(s) * 100) || 0;
};
export const shift = (month, n) => {
  const [y, m] = month.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1 + n, 1)).toISOString().slice(0, 7);
};
const sum = list => list.reduce((a, t) => a + t.cents, 0);
export const ofMonth = (data, month) => data.tx.filter(t => t.date.startsWith(month));
export function recurring(data) {
  const out = [];
  const now = today().slice(0, 7);
  const known = new Set([...data.tx.map(t => t.id), ...data.removed]);
  data.tx.filter(t => t.recurring).forEach(t => {
    for (let m = shift(t.date.slice(0, 7), 1); m <= now; m = shift(m, 1)) {
      const id = `${t.id}@${m}`;
      const [y, n] = m.split('-').map(Number);
      const day = Math.min(Number(t.date.slice(8)), new Date(y, n, 0).getDate());
      if (!known.has(id)) out.push({ ...t, id, recurring: false, date: `${m}-${String(day).padStart(2, '0')}` });
    }
  });
  return out;
}
export function summary(data, month) {
  const list = ofMonth(data, month);
  const out = list.filter(t => t.type === 'expense');
  const income = sum(list.filter(t => t.type === 'income'));
  const spent = sum(out);
  const before = sum(ofMonth(data, shift(month, -1)).filter(t => t.type === 'expense'));
  const past = data.tx.filter(t => t.date <= today());
  const balance = data.bank ?? data.opening + sum(past.filter(t => t.type === 'income')) - sum(past.filter(t => t.type === 'expense'));
  const ranking = data.categories.map(c => ({ name: c.name, cents: sum(out.filter(t => t.category === c.name)) })).filter(c => c.cents).sort((a, b) => b.cents - a.cents);
  const byTag = data.tags.map(tag => ({ tag, cents: sum(out.filter(t => t.tags.includes(tag))) }));
  return { income, spent, balance, left: income - spent, delta: before ? (spent - before) / before * 100 : null, ranking, byTag };
}
export const budgetsFor = (data, month) => data.budgets[Object.keys(data.budgets).filter(m => m <= month).sort().pop()] || {};
export function monthlyNeed(goal) {
  const [y, m] = today().split('-').map(Number);
  const [gy, gm] = goal.deadline.split('-').map(Number);
  return Math.ceil(Math.max(goal.target - goal.current, 0) / Math.max((gy - y) * 12 + gm - m, 1));
}
