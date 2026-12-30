import { today, shift, ofMonth, summary, budgetsFor, monthlyNeed } from './logic.js';
const total = list => list.reduce((a, t) => a + t.cents, 0);
export function addMonths(date, n) {
  const month = shift(date.slice(0, 7), n);
  const [y, m] = month.split('-').map(Number);
  return `${month}-${String(Math.min(Number(date.slice(8)), new Date(y, m, 0).getDate())).padStart(2, '0')}`;
}
export function bills(data) {
  const now = today();
  return data.tx.filter(t => t.recurring && t.type === 'expense').map(t => {
    let due = addMonths(t.date, 0);
    for (let i = 1; due < now; i++) due = addMonths(t.date, i);
    return { ...t, due, days: Math.round((Date.parse(due) - Date.parse(now)) / 864e5) };
  }).sort((a, b) => a.days - b.days);
}
export function future(data) {
  return [1, 2, 3, 4, 5, 6].map(i => {
    const month = shift(today().slice(0, 7), i);
    const fixed = total(bills(data).filter(t => t.date.slice(0, 7) <= month));
    return { month, cents: fixed + total(ofMonth(data, month).filter(t => t.inst && t.type === 'expense')) };
  });
}
export function trend(data, month) {
  return [-5, -4, -3, -2, -1, 0].map(i => {
    const m = shift(month, i);
    const s = summary(data, m);
    return { month: m, income: s.income, spent: s.spent };
  });
}
export function reserve(data) {
  const months = [0, -1, -2].map(i => total(ofMonth(data, shift(today().slice(0, 7), i)).filter(t => t.type === 'expense' && t.tags.includes('Indispensável')))).filter(Boolean);
  const average = months.length ? total(months.map(cents => ({ cents }))) / months.length : 0;
  return { value: data.reserve || 0, cover: average ? (data.reserve || 0) / average : null };
}
export function insights(data, month, money) {
  const s = summary(data, month);
  const before = summary(data, shift(month, -1));
  const out = [];
  const soon = bills(data).filter(b => b.days <= 3).length;
  if (soon) out.push(`${soon} conta(s) fixa(s) vencem nos próximos 3 dias.`);
  Object.entries(budgetsFor(data, month)).forEach(([name, cap]) => {
    const used = s.ranking.find(c => c.name === name)?.cents || 0;
    if (cap && used > cap) out.push(`${name} estourou o teto em ${money(used - cap)}.`);
  });
  s.ranking.forEach(c => {
    const old = before.ranking.find(o => o.name === c.name)?.cents;
    if (old && c.cents > old * 1.2) out.push(`Você gastou ${Math.round((c.cents / old - 1) * 100)}% a mais em ${c.name} que no mês anterior.`);
  });
  const extra = (s.byTag.find(t => t.tag === 'Reduzível')?.cents || 0) * 0.15;
  data.goals.forEach(g => {
    const need = monthlyNeed(g);
    const left = g.target - g.current;
    if (!need || !extra) return;
    const gain = Math.ceil(left / need) - Math.ceil(left / (need + extra));
    if (gain > 0) out.push(`Cortando 15% dos Reduzíveis, você bate a meta ${g.name} ${gain} mês(es) antes.`);
  });
  return out;
}
