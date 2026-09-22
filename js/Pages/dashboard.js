import { mountPage, esc } from '../ui.js';
import { api, can } from '../auth.js';
import { STATUS } from '../mock-data/investigations.js';
mountPage({ active: 'dashboard.html', title: 'Dashboard', async render(el, user) {
  const [inv, evs, stats] = await Promise.all([api('/investigations'), api('/evidences'), api('/stats')]), write = can(user.role, 'investigation:write'), today = new Date().toISOString().slice(0, 10);
  const n = s => inv.filter(i => s.includes(i.status)).length;
  const months = [...Array(6)].map((_, k) => { const d = new Date(); d.setDate(1); d.setMonth(d.getMonth() - 5 + k); const key = d.toISOString().slice(0, 7); return [d.toLocaleString('pt-BR', { month: 'short' }).replace('.', ''), inv.filter(i => i.created.startsWith(key)).length]; });
  const max = Math.max(1, ...months.map(m => m[1])), types = Object.entries(inv.reduce((a, i) => (a[i.type] = (a[i.type] || 0) + 1, a), {}));
  const alerts = [...inv.filter(i => i.due && i.due < today && !['done', 'archived'].includes(i.status)).map(i => `Prazo vencido: ${i.id} · ${i.name}`), ...(evs.filter(e => e.status === 'Pendente').length ? [`${evs.filter(e => e.status === 'Pendente').length} evidência(s) aguardando validação`] : [])];
  const kpi = (v, l) => `<div class="card kpi"><b>${v}</b><span>${l}</span></div>`;
  el.innerHTML = `<h1>Visão geral</h1><div class="grid">${kpi(n(['draft', 'analysis', 'review']), 'Investigações ativas')}${kpi(n(['done']), 'Concluídas')}${kpi(stats.queries, 'Consultas realizadas')}${kpi(evs.length, 'Evidências coletadas')}</div>
  <div class="row">${write ? '<a class="btn" href="new-investigation.html">Nova investigação</a>' : ''}<a class="btn ghost" href="search.html">Nova busca</a><a class="btn ghost" href="evidences.html">Importar evidência</a><a class="btn ghost" href="reports.html">Gerar relatório</a></div>
  <div class="grid"><section class="card"><h2>Investigações por mês</h2><svg viewBox="0 0 300 130" role="img" aria-label="Gráfico de barras: ${months.map(m => m.join(' ')).join(', ')}">${months.map(([m, v], i) => `<rect x="${i * 48 + 10}" y="${105 - v / max * 90}" width="32" height="${v / max * 90}" rx="4" fill="#3b82f6"/><text x="${i * 48 + 26}" y="122" font-size="11" text-anchor="middle">${esc(m)}</text><text x="${i * 48 + 26}" y="${100 - v / max * 90}" font-size="11" text-anchor="middle">${v}</text>`).join('')}</svg></section>
  <section class="card"><h2>Por tipo</h2>${types.length ? `<div class="bars">${types.map(([t, c]) => `<div class="bar"><span>${esc(t)}</span><i style="width:${c / inv.length * 100}%"></i><b>${c}</b></div>`).join('')}</div>` : '<p class="empty">Sem dados ainda.</p>'}</section></div>
  <div class="grid"><section class="card"><h2>Alertas recentes</h2>${alerts.length ? alerts.map(a => `<p><span class="badge warn">Alerta</span> ${esc(a)}</p>`).join('') : '<p class="empty">Nenhum alerta por enquanto.</p>'}</section>
  <section class="card"><h2>Recentes</h2>${inv.length ? [...inv].reverse().slice(0, 4).map(i => `<p><a href="investigation.html?id=${encodeURIComponent(i.id)}">${esc(i.name)}</a> <span class="badge">${STATUS[i.status]}</span></p>`).join('') : '<p class="empty">Nenhuma investigação ainda.</p>'}</section></div>`;
} });
