import { brl, today, shift, summary, ofMonth, budgetsFor, monthlyNeed } from './logic.js';
import { bills, future, trend, reserve, insights } from './insights.js';
import { CONFIG } from './config.js';
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const count = (key, value, kind = 'brl') => `<span class="num" data-key="${esc(key)}" data-count="${value}" data-kind="${kind}"></span>`;
const bar = ratio => `<div class="bar"><span style="width:${Math.min(ratio * 100, 100)}%"></span></div>`;
const btn = (act, label, id = '') => `<button class="ghost" data-act="${act}" data-id="${esc(id)}">${label}</button>`;
const head = (n, title, extra = '') => `<div class="head"><h2><i>XXI·${n}</i>${title}</h2>${extra}</div>`;
const empty = (title, text, action) => `<div class="card empty"><b>XXI</b><h3>${title}</h3><p class="mute">${text}</p>${action}</div>`;
const list = items => `<div class="list">${items.join('')}</div>`;
const date = d => d.split('-').reverse().join('/');
const row = t => `<div class="line" data-act="new" data-id="${esc(t.id)}"><span><b>${esc(t.note || t.category)}</b><br><small>${date(t.date)}${t.date > today() ? ' (previsto)' : ''} · ${esc(t.category)}</small><br>${t.tags.map(x => `<span class="tag">${esc(x)}</span>`).join('')}</span><span class="num">${t.type === 'expense' ? '−' : '+'}${brl(t.cents)}</span></div>`;
const money = v => `<span class="num">${brl(v)}</span>`;
const month3 = m => new Date(`${m}-15`).toLocaleDateString('pt-BR', { month: 'short' });
const dayName = d => d === today() ? 'Hoje' : d === new Date(Date.now() - 864e5).toLocaleDateString('sv') ? 'Ontem' : new Date(`${d}T12:00`).toLocaleDateString('pt-BR', { day: 'numeric', month: 'short' });
const chips = (act, options, on) => `<div class="chips">${options.map(([id, label]) => `<button class="${id === on ? 'on' : ''}" data-act="${act}" data-id="${id}">${label}</button>`).join('')}</div>`;
const card = (title, html) => `<div class="card"><h3>${title}</h3>${html}</div>`;
const origin = t => t.id.startsWith('pl:') ? 'Bancos' : /^(csv|ofx):/.test(t.id) ? 'Arquivos' : 'Manual';
const tests = { Tudo: () => true, Entradas: t => t.type === 'income', Saídas: t => t.type === 'expense', Indispensável: t => t.tags.includes('Indispensável'), Reduzível: t => t.tags.includes('Reduzível'), Bancos: t => origin(t) === 'Bancos', Arquivos: t => origin(t) === 'Arquivos', Manual: t => origin(t) === 'Manual' };
const billRow = b => `<div class="line" data-act="new" data-id="${esc(b.id)}"><span><b>${esc(b.note || b.category)}</b><br><small>vence ${date(b.due)} · ${b.days ? `em ${b.days} dia(s)` : 'hoje'}</small></span>${money(b.cents)}</div>`;
export function render(data, month, ui) {
  const s = summary(data, month);
  const before = summary(data, shift(month, -1));
  const all = ofMonth(data, month).sort((a, b) => b.date.localeCompare(a.date));
  const none = empty('Nada por aqui neste mês', 'Lance um gasto ou importe um extrato.', '<button data-act="new">Novo lançamento</button>');
  const ranking = s.ranking.map(c => {
    const old = before.ranking.find(o => o.name === c.name)?.cents;
    return `<div class="line" data-act="filter" data-id="${esc(c.name)}"><b>${esc(c.name)}</b><span>${count(c.name, c.cents)} · ${(c.cents / s.spent * 100).toFixed(0)}%</span>${bar(c.cents / s.spent)}<small>${old ? `${c.cents >= old ? '+' : ''}${((c.cents / old - 1) * 100).toFixed(0)}% vs. mês anterior` : 'sem gasto no mês anterior'}</small></div>`;
  });
  const [must, cut] = ['Indispensável', 'Reduzível'].map(tag => s.byTag.find(t => t.tag === tag)?.cents || 0);
  const sum = must + cut || 1;
  const split = card('Indispensável x Reduzível', `<div class="split"><span style="width:${must / sum * 100}%"></span><span style="width:${cut / sum * 100}%"></span></div><p>Indispensável ${count('must', must)}<br>Reduzível ${count('cut', cut)}</p>`);
  const stat = (key, label, value) => `<div class="card stat"><small>${label}</small>${count(key, value)}</div>`;
  const upcoming = bills(data);
  const views = [
    () => `<div class="card hero"><small>Saldo atual</small><strong>${count('balance', s.balance)}</strong>${btn('opening', 'Ajustar saldo')}</div>
<div class="grid">${stat('income', 'Entradas', s.income)}${stat('spent', 'Saídas', s.spent)}${stat('left', 'Sobra prevista', s.left)}</div>
<p class="mute">${s.delta === null ? 'Sem gastos no mês anterior para comparar.' : `Saídas ${s.delta > 0 ? '+' : ''}${s.delta.toFixed(1)}% vs. mês anterior.`}</p>
<div class="cols"><div>${head('I', 'Avisos')}${list(insights(data, month, brl).slice(0, 2).map(t => `<div class="line">${esc(t).replace(/R\$\s?[\d.,]*\d/g, '<span class="num">$&</span>')}</div>`)) }</div><div>${head('I', 'Próximas contas')}${upcoming.length ? list(upcoming.slice(0, 3).map(billRow)) : '<p class="mute">Marque um gasto como mensal para vê-lo aqui.</p>'}</div></div>
<div class="cols"><div>${head('II', 'Onde mais gastou')}${ranking.length ? list(ranking.slice(0, 4)) : none}</div><div>${head('II', 'Prioridades')}${split}</div></div>
<div>${head('III', 'Últimos lançamentos', btn('tab', 'Ver tudo', 1))}${list(all.slice(0, 5).map(row))}</div>`,
    () => {
      const shown = all.filter(t => tests[ui.chip](t) && (!ui.filter || t.category === ui.filter));
      const days = [...new Set(shown.map(t => t.date))];
      return `<div>${head('II', 'Extrato', btn('sync', 'Importar CSV/OFX'))}<input type="search" id="search" placeholder="Buscar por nome">${chips('chip', Object.keys(tests).map(k => [k, k]), ui.chip)}<select id="filter" aria-label="Categoria"><option value="">Todas as categorias</option>${data.categories.map(c => `<option ${c.name === ui.filter ? 'selected' : ''}>${esc(c.name)}</option>`).join('')}</select></div>${days.length ? days.map(d => `<div class="day"><h3>${dayName(d)}</h3>${shown.filter(t => t.date === d).map(t => `<div data-q="${esc(`${t.note} ${t.category}`.toLowerCase())}">${row(t)}</div>`).join('')}</div>`).join('') : none}`;
    },
    () => {
      const months = trend(data, month);
      const max = Math.max(...months.flatMap(m => [m.income, m.spent]), 1);
      return `<div>${head('III', 'Categorias')}${ranking.length ? list(ranking) : none}</div>
<div>${head('III', 'Prioridades')}${split}${list(s.byTag.map(t => `<div class="line"><span>${esc(t.tag)}</span>${money(t.cents)}${bar(s.spent ? t.cents / s.spent : 0)}</div>`))}${card('Economia possível nos Reduzíveis', [10, 20, 30].map(p => `<p>Cortando ${p}%: ${money(cut * p / 100)} por mês</p>`).join(''))}</div>
<div class="card"><h3>Últimos 6 meses</h3><p class="mute">Cinza: entradas. Vermelho: saídas.</p><div class="chart">${months.map(m => `<div><div><i style="height:${m.income / max * 100}%"></i><i style="height:${m.spent / max * 100}%"></i></div>${month3(m.month)}</div>`).join('')}</div></div>`;
    },
    () => {
      const top = chips('seg', [['0', 'Orçamento'], ['1', 'Metas'], ['2', 'Fixas e parcelas']], ui.seg);
      if (ui.seg === '0') {
        const caps = Object.entries(budgetsFor(data, month)).filter(([, cap]) => cap).map(([name, cap]) => {
          const used = s.ranking.find(c => c.name === name)?.cents || 0;
          const ratio = used / cap;
          const css = ratio >= 1 ? 'over' : ratio >= CONFIG.ALERT_AT ? 'warn' : '';
          return `<div class="line ${css}" data-act="budget" data-id="${esc(name)}"><b>${esc(name)}</b><span>${money(used)} / ${money(cap)}</span>${bar(ratio)}<small>${ratio >= 1 ? 'Estourado' : css ? 'Atenção' : 'Dentro do teto'} · ${Math.round(ratio * 100)}%</small></div>`;
        });
        return `<div>${top}${head('IV', 'Orçamento', btn('budget', 'Definir teto'))}${caps.length ? list(caps) : empty('Sem tetos definidos', 'Escolha um limite por categoria.', '<button data-act="budget">Definir teto</button>')}</div>`;
      }
      if (ui.seg === '1') {
        const r = reserve(data);
        return `<div>${top}<div class="card goal"><h3>Reserva de emergência</h3>${count('reserve', r.value)}<p>${r.cover === null ? 'Lance gastos indispensáveis para calcular a cobertura.' : `Cobre <b class="num">${r.cover.toLocaleString('pt-BR', { maximumFractionDigits: 1 })} meses</b> de gastos indispensáveis.`}</p>${btn('reserve', 'Atualizar reserva')}</div>${head('IV', 'Metas', btn('goal', 'Nova meta'))}<div class="grid">${data.goals.map(g => `<article class="card goal"><h3>${esc(g.name)}</h3>${count(g.id, g.current)} <small>de ${money(g.target)}</small>${bar(g.current / g.target)}<p>Faltam ${money(Math.max(g.target - g.current, 0))}. Guarde ${money(monthlyNeed(g))} por mês até ${date(g.deadline)}.</p><button data-act="deposit" data-id="${esc(g.id)}">Aporte rápido</button> ${btn('goal', 'Editar', g.id)} ${btn('remove', 'Excluir', g.id)}</article>`).join('')}</div></div>`;
      }
      const next = future(data);
      return `<div>${top}<div class="card"><h3>Já comprometido no próximo mês</h3>${count('next', next[0].cents)}<p class="mute">${s.income ? `${Math.round(next[0].cents / s.income * 100)}% das entradas deste mês` : 'Sem entradas neste mês para comparar'}</p></div>${head('IV', 'Contas fixas')}${list(upcoming.map(billRow))}${head('IV', 'Próximos meses')}${list(next.map(n => `<div class="line"><span>${month3(n.month)} ${n.month.slice(0, 4)}</span>${money(n.cents)}</div>`))}</div>`;
    },
    () => `<div>${head('V', 'Conexões e ajustes')}${list([
      card('Google Drive', `<p class="mute">Último envio: ${esc(localStorage.getItem('xxi-synced') || 'nunca')}</p>${btn('drive', 'Conectar ou sincronizar')} ${btn('disconnect', 'Desconectar')}`),
      card('Open Finance e extratos', `<p class="mute">Pluggy via proxy, ou arquivo CSV/OFX.</p>${btn('sync', 'Sincronizar ou importar')}`),
      card('Categorias e prioridades', `${btn('category', 'Criar ou editar categoria')} ${btn('tag', 'Nova prioridade')}`),
      card('Backup', `${btn('export', 'Baixar JSON')} ${btn('csv', 'Baixar CSV')} ${btn('restore', 'Restaurar JSON')}`)
    ])}</div>`
  ];
  return views[ui.tab]();
}
export const field = (label, name, value = '', type = 'text', extra = '') => `<label>${label}<input name="${name}" type="${type}" value="${esc(value)}" ${extra}></label>`;
export const select = (label, name, options, value) => `<label>${label}<select name="${name}">${options.map(o => `<option ${o === value ? 'selected' : ''}>${esc(o)}</option>`).join('')}</select></label>`;
export const checks = (tags, on) => `<p>${tags.map(t => `<label class="chip"><input type="checkbox" name="tags" value="${esc(t)}" ${on.includes(t) ? 'checked' : ''}>${esc(t)}</label>`).join('')}</p>`;
export function open(title, body, onSave) {
  const dlg = document.querySelector('#dlg');
  dlg.innerHTML = `<form method="dialog"><h2>${title}</h2><br>${body}<div class="row"><button value="ok">Salvar</button><button class="ghost" value="no" formnovalidate>Fechar</button></div></form>`;
  dlg.onclose = () => dlg.returnValue === 'ok' && onSave(new FormData(dlg.querySelector('form')));
  dlg.returnValue = '';
  dlg.showModal();
  return dlg;
}
