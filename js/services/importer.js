import { toCents } from '../logic.js';
const entry = (id, date, note, value) => ({ id, date, note, cents: Math.abs(value), type: value < 0 ? 'expense' : 'income', category: value < 0 ? 'Outros' : 'Receitas' });
function ofx(text) {
  return text.split(/<STMTTRN>/i).slice(1).map(block => {
    const get = tag => block.match(new RegExp(`<${tag}>([^<\\r\\n]*)`, 'i'))?.[1].trim() || '';
    const d = get('DTPOSTED');
    const date = `${d.slice(0, 4)}-${d.slice(4, 6)}-${d.slice(6, 8)}`;
    return entry(`ofx:${get('FITID')}:${date}:${get('TRNAMT')}`, date, get('MEMO') || get('NAME'), toCents(get('TRNAMT')));
  });
}
function csv(text, card) {
  const lines = text.trim().split(/\r?\n/);
  const sep = lines[0].includes(';') ? ';' : ',';
  const split = line => line.split(new RegExp(`${sep}(?=(?:[^"]*"[^"]*")*[^"]*$)`)).map(c => c.replace(/^"|"$/g, '').trim());
  const head = split(lines[0]).map(h => h.toLowerCase());
  const col = re => head.findIndex(h => re.test(h));
  const [d, n, v] = [col(/data|date/), col(/descri|title|hist|lan[cç]/), col(/valor|amount/)];
  if (d < 0 || v < 0) throw new Error('O CSV precisa de colunas de data e valor.');
  const seen = {};
  return lines.slice(1).map(split).filter(c => c[d] && c[v]).map(c => {
    const date = c[d].includes('/') ? c[d].split('/').reverse().join('-') : c[d];
    const value = toCents(c[v]) * (card ? -1 : 1);
    const base = `csv:${date}:${c[n]}:${value}`;
    seen[base] = (seen[base] || 0) + 1;
    return entry(`${base}:${seen[base]}`, date, c[n] || '', value);
  });
}
export async function readStatement(file, card) {
  const buffer = await file.arrayBuffer();
  let text = new TextDecoder().decode(buffer);
  if (text.includes('\uFFFD')) text = new TextDecoder('windows-1252').decode(buffer);
  return /\.ofx$/i.test(file.name) ? ofx(text) : csv(text, card);
}
