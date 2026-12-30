import { data, commit, merge, addMany, onChange } from './state.js';
import { recurring, today, toCents, budgetsFor, brl, shift } from './logic.js';
import { render, open, field, select, checks } from './ui.js';
import { addMonths } from './insights.js';
import * as drive from './services/drive.js';
import { pull } from './services/openfinance.js';
import { readStatement } from './services/importer.js';
const $ = q => document.querySelector(q);
let filter = '';
let timer;
$('#month').value = today().slice(0, 7);
const status = text => $('#status').textContent = text;
let tab = 0;
let chip = 'Tudo';
let seg = '0';
let query = '';
const search = () => {
  const box = $('#search');
  if (box) box.value = query;
  document.querySelectorAll('[data-q]').forEach(el => el.hidden = !el.dataset.q.includes(query.toLowerCase()));
  document.querySelectorAll('.day').forEach(el => el.hidden = !el.querySelector('[data-q]:not([hidden])'));
};
const synced = () => {
  localStorage.setItem('xxi-synced', new Date().toLocaleString('pt-BR'));
  status('Salvo no Drive');
};
const privacy = on => {
  document.body.classList.toggle('private', on);
  localStorage.setItem('xxi-private', on ? '1' : '');
  $('#eye').textContent = on ? 'Mostrar' : 'Ocultar';
};
const download = (name, text, type) => {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([text], { type }));
  a.download = name;
  a.click();
  URL.revokeObjectURL(a.href);
};
const preview = items => open(`${items.length} lançamentos no arquivo`, items.slice(0, 8).map(t => `<p>${t.date} · ${String(t.note).replace(/</g, '&lt;')} · <span class="num">${t.type === 'expense' ? '−' : '+'}${brl(t.cents)}</span></p>`).join('') + '<p class="mute">Salvar importa todos. Repetidos são ignorados.</p>', () => toast(`${addMany(items)} lançamentos novos`));
const step = n => {
  $('#month').value = shift($('#month').value, n);
  draw(true);
};
let note = '';
let seen = {};
let toastTimer;
const still = matchMedia('(prefers-reduced-motion: reduce)');
const toast = text => {
  $('#toast').textContent = text;
  $('#toast').classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => $('#toast').classList.remove('show'), 2600);
};
const formats = {
  brl: v => brl(Math.round(v)),
  pct: v => `${v.toFixed(0)}%`,
  delta: v => `${v > 0 ? '+' : ''}${v.toFixed(1)}%`
};
function animate(el) {
  const { key, kind } = el.dataset;
  const to = Number(el.dataset.count);
  const from = still.matches ? to : seen[key] ?? 0;
  seen[key] = to;
  el.textContent = formats[kind](from);
  if (from === to) return;
  const start = performance.now();
  const step = now => {
    const p = Math.min(Math.max((now - start) / 800, 0), 1);
    el.textContent = formats[kind](from + (to - from) * (1 - (1 - p) ** 3));
    if (p < 1 && el.isConnected) requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
}
const draw = enter => {
  const app = $('#app');
  if (enter) seen = {};
  app.classList.toggle('enter', Boolean(enter));
  app.innerHTML = render(data, $('#month').value, { tab, filter, chip, seg });
  search();
  app.querySelectorAll('[data-count]').forEach(animate);
  $('#tabs').style.setProperty('--i', tab);
  document.querySelectorAll('#tabs button').forEach((b, i) => b.toggleAttribute('aria-current', i === tab));
};
const fail = e => toast(e.message);
const money = c => (c / 100).toFixed(2).replace('.', ',');
const names = () => data.categories.map(c => c.name);
const remove = id => (note = 'Excluído') && commit(d => {
  d.removed.push(id);
  d.tx = d.tx.filter(t => t.id !== id);
  d.goals = d.goals.filter(g => g.id !== id);
});
onChange(() => {
  draw();
  toast(note || 'Salvo');
  note = '';
  if (!drive.connected()) return;
  clearTimeout(timer);
  timer = setTimeout(() => drive.save(data).then(() => synced()).catch(fail), 800);
});
const actions = {
  filter: id => { filter = id; tab = 1; draw(true); },
  chip: id => { chip = id; draw(true); },
  seg: id => { seg = id; draw(true); },
  prev: () => step(-1),
  next: () => step(1),
  eye: () => privacy(!document.body.classList.contains('private')),
  reserve: () => open('Reserva de emergência', field('Saldo reservado (R$)', 'v', money(data.reserve || 0)), f => commit(d => d.reserve = toCents(f.get('v')))),
  deposit: id => open('Aporte rápido', field('Valor (R$)', 'v', '', 'text', 'required inputmode="decimal"'), f => commit(d => d.goals.find(g => g.id === id).current += toCents(f.get('v')))),
  disconnect: () => { drive.signOut(); status('Modo local'); toast('Drive desconectado'); },
  export: () => download('xxi-backup.json', JSON.stringify(data), 'application/json'),
  csv: () => download('xxi-lancamentos.csv', '\ufeff' + [['data', 'tipo', 'categoria', 'prioridades', 'valor', 'observacao'], ...data.tx.map(t => [t.date, t.type === 'income' ? 'entrada' : 'saida', t.category, t.tags.join(' | '), money(t.cents), t.note])].map(row => row.map(v => `"${String(v ?? '').replace(/^[=+@-]/, "'$&").replace(/"/g, '""')}"`).join(';')).join('\n'), 'text/csv'),
  restore: () => open('Restaurar backup', '<label>Arquivo JSON<input type="file" name="file" accept=".json"></label><p class="mute">Substitui os dados atuais.</p>', async f => {
    try {
      const copy = JSON.parse(await f.get('file').text());
      if (![copy.tx, copy.categories, copy.goals, copy.tags, copy.removed].every(Array.isArray)) throw new Error('Arquivo de backup inválido');
      commit(d => Object.assign(d, copy));
    } catch (e) { fail(e); }
  }),
  tab: id => { tab = Number(id); filter = ''; draw(true); scrollTo({ top: 0 }); },
  remove: id => confirm('Excluir?') && remove(id),
  new: id => {
    const t = data.tx.find(x => x.id === id) || { type: 'expense', date: today(), category: 'Outros', tags: [], cents: 0 };
    const dlg = open(id ? 'Editar lançamento' : 'Novo lançamento',
      select('Tipo', 'type', ['Despesa', 'Receita'], t.type === 'income' ? 'Receita' : 'Despesa') +
      field('Valor (R$)', 'value', t.cents ? money(t.cents) : '', 'text', 'required inputmode="decimal"') +
      field('Data', 'date', t.date, 'date', 'required') +
      (id ? '' : field('Parcelas (o valor acima é o de cada uma)', 'parts', 1, 'number', 'min="1" max="72"')) +
      select('Categoria', 'category', names(), t.category) +
      checks(data.tags, t.tags) +
      `<label><input type="checkbox" name="recurring" ${t.recurring ? 'checked' : ''}> Repete todo mês</label>` +
      field('Observação', 'note', t.note) +
      (id ? '<button type="button" class="ghost" onclick="this.closest(\'dialog\').close(\'del\')">Excluir lançamento</button>' : ''),
      f => commit(d => {
        const tags = f.getAll('tags');
        const next = { ...(id ? t : {}), id: id || crypto.randomUUID(), type: f.get('type') === 'Receita' ? 'income' : 'expense', cents: Math.abs(toCents(f.get('value'))), date: f.get('date'), category: f.get('category'), tags: (!id && !tags.length) || (id && f.get('category') !== t.category && String([...tags].sort()) === String([...t.tags].sort())) ? d.categories.find(c => c.name === f.get('category'))?.tags || [] : tags, recurring: f.has('recurring'), note: f.get('note') };
        d.tx = [...d.tx.filter(x => x.id !== next.id), next];
        const parts = Number(f.get('parts')) || 1;
        if (parts > 1) d.tx.splice(-1, 1, ...Array.from({ length: parts }, (_, i) => ({ ...next, id: crypto.randomUUID(), recurring: false, inst: true, date: addMonths(next.date, i), note: `${next.note || next.category} (${i + 1}/${parts})` })));
        d.tx.push(...recurring(d));
      }));
    dlg.addEventListener('close', () => dlg.returnValue === 'del' && remove(id), { once: true });
  },
  opening: () => open('Saldo inicial', field('Valor antes do primeiro lançamento', 'v', money(data.opening)), f => commit(d => { d.opening = toCents(f.get('v')); d.bank = null; })),
  tag: () => open('Nova tag de prioridade', field('Nome', 'name', '', 'text', 'required'), f => commit(d => { if (!d.tags.includes(f.get('name'))) d.tags.push(f.get('name')); })),
  category: () => open('Categoria e tags', field('Nome (novo ou existente)', 'name', '', 'text', 'required list="cats"') + `<datalist id="cats">${names().map(n => `<option value="${n.replace(/"/g, '&quot;')}">`).join('')}</datalist>` + checks(data.tags, []), f => commit(d => {
    const name = f.get('name');
    const tags = f.getAll('tags');
    const found = d.categories.find(c => c.name === name);
    found ? found.tags = tags : d.categories.push({ name, tags });
    d.tx.filter(t => t.category === name).forEach(t => t.tags = tags);
  })),
  budget: name => open('Teto mensal', select('Categoria', 'name', names().filter(n => n !== 'Receitas'), name) + field('Teto (R$, 0 remove)', 'v', '', 'text', 'required'), f => commit(d => {
    const m = $('#month').value;
    d.budgets[m] = { ...budgetsFor(d, m), [f.get('name')]: toCents(f.get('v')) };
  })),
  goal: id => {
    const g = data.goals.find(x => x.id === id) || { name: '', target: 0, current: 0, deadline: '' };
    open('Meta', field('Nome', 'name', g.name, 'text', 'required') + field('Valor-alvo', 'target', g.target ? money(g.target) : '', 'text', 'required') + field('Já acumulado', 'current', money(g.current)) + field('Prazo', 'deadline', g.deadline, 'date', 'required'), f => commit(d => {
      const next = { id: id || crypto.randomUUID(), name: f.get('name'), target: toCents(f.get('target')) || 1, current: toCents(f.get('current')), deadline: f.get('deadline') };
      d.goals = [...d.goals.filter(x => x.id !== next.id), next];
    }));
  },
  sync: () => {
    const dlg = open('Banco e extratos', '<label>Extrato .csv ou .ofx<input type="file" name="file" accept=".csv,.ofx"></label><label><input type="checkbox" name="card"> CSV de fatura (valor positivo é gasto)</label>' + field('Item ID da Pluggy', 'item', localStorage.getItem('xxi-item') || '') + field('Senha do proxy', 'secret', localStorage.getItem('xxi-secret') || '', 'password'), async f => {
      try {
        const file = f.get('file');
        let count = 0;
        if (file.size) preview(await readStatement(file, f.has('card')));
        if (f.get('item')) {
          localStorage.setItem('xxi-item', f.get('item'));
          localStorage.setItem('xxi-secret', f.get('secret'));
          const bank = await pull(f.get('item'), f.get('secret'));
          count += addMany(bank.transactions);
          commit(d => d.bank = bank.balance);
          status('Sincronizado com o banco');
        }
        toast(`${count} lançamentos novos`);
      } catch (e) { fail(e); }
    });
    return dlg;
  },
  drive: async () => {
    if (!drive.configured()) return toast('Modo de desenvolvimento: dados em localStorage. Preencha GOOGLE_CLIENT_ID em js/config.js.');
    try {
      await drive.signIn();
      const remote = await drive.load();
      if (remote) merge(remote);
      commit(d => d.tx.push(...recurring(d)));
      synced();
    } catch (e) { fail(e); }
  }
};
document.addEventListener('click', e => {
  const el = e.target.closest('[data-act]');
  if (el) actions[el.dataset.act](el.dataset.id);
});
$('#month').addEventListener('change', () => draw(true));
$('#app').addEventListener('input', e => {
  if (e.target.id !== 'search') return;
  query = e.target.value;
  search();
});
$('#app').addEventListener('change', e => {
  if (e.target.id !== 'filter') return;
  filter = e.target.value;
  draw(true);
});
const due = recurring(data);
if (due.length) commit(d => d.tx.push(...due));
privacy(Boolean(localStorage.getItem('xxi-private')));
draw(true);
status(drive.configured() ? 'Drive desconectado' : 'Modo local');
