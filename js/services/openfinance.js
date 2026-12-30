import { CONFIG } from '../config.js';
export async function pull(itemId, secret) {
  if (!CONFIG.PROXY_URL) throw new Error('Preencha PROXY_URL em js/config.js.');
  const res = await fetch(CONFIG.PROXY_URL, { method: 'POST', body: JSON.stringify({ itemId, secret }) });
  const json = await res.json();
  if (json.error) throw new Error(json.error);
  const banks = json.accounts.filter(a => a.type === 'BANK');
  return {
    balance: banks.length ? Math.round(banks.reduce((s, a) => s + a.balance, 0) * 100) : null,
    transactions: json.transactions.filter(t => t.category !== 'Credit card payment').map(t => ({
      id: `pl:${t.id}`,
      date: t.date.slice(0, 10),
      note: t.description,
      cents: Math.round(Math.abs(t.amount) * 100),
      type: t.type === 'CREDIT' ? 'income' : 'expense',
      category: t.type === 'CREDIT' ? 'Receitas' : 'Outros'
    }))
  };
}
