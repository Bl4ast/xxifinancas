const KEY = 'xxi-data';
const cats = [['Moradia','Indispensável','Alta'],['Alimentação','Indispensável','Alta'],['Transporte','Indispensável','Média'],['Saúde','Indispensável','Alta'],['Lazer','Reduzível','Baixa'],['Assinaturas','Reduzível','Baixa'],['Outros','Reduzível','Média'],['Receitas']];
const fresh = () => ({ updatedAt: 0, opening: 0, bank: null, tx: [], removed: [], goals: [], budgets: {}, tags: ['Indispensável','Reduzível','Alta','Média','Baixa'], categories: cats.map(([name, ...tags]) => ({ name, tags })) });
const listeners = [];
export let data = { ...fresh(), ...JSON.parse(localStorage.getItem(KEY) || '{}') };
export const onChange = fn => listeners.push(fn);
const persist = () => localStorage.setItem(KEY, JSON.stringify(data));
export function commit(mutate) {
  mutate(data);
  data.updatedAt = Date.now();
  persist();
  listeners.forEach(fn => fn());
}
export function merge(remote) {
  const [older, newer] = remote.updatedAt > data.updatedAt ? [data, remote] : [remote, data];
  const removed = [...new Set([...older.removed, ...newer.removed])];
  const union = key => [...new Map([...older[key], ...newer[key]].map(i => [i.id, i])).values()].filter(i => !removed.includes(i.id));
  data = { ...newer, removed, tx: union('tx'), goals: union('goals') };
  persist();
}
export function addMany(list) {
  let count = 0;
  commit(d => {
    const known = new Set([...d.tx.map(t => t.id), ...d.removed]);
    list.filter(t => !known.has(t.id)).forEach(t => {
      d.tx.push({ ...t, tags: d.categories.find(c => c.name === t.category)?.tags || [] });
      count++;
    });
  });
  return count;
}
