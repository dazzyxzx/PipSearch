import { mountPage, esc, toast } from '../ui.js';
import { api, can } from '../auth.js';
import { STATUS, PRIORITY } from '../mock-data/investigations.js';
mountPage({ active: 'investigations.html', title: 'Investigação', perm: 'investigation:read', async render(el, user) {
  const id = new URLSearchParams(location.search).get('id'), write = can(user.role, 'investigation:write');
  if (!id) { el.innerHTML = '<p class="empty">Nenhuma investigação selecionada. <a href="investigations.html">Voltar à lista</a></p>'; return; }
  const evs = (await api('/evidences')).filter(e => e.inv === id), opt = (o, s) => Object.entries(o).map(([k, v]) => `<option value="${k}" ${k === s ? 'selected' : ''}>${v}</option>`).join('');
  const draw = async () => { const i = await api('/investigations/' + encodeURIComponent(id));
    el.innerHTML = `<h1>${esc(i.id)} · ${esc(i.name)}</h1><p class="crumb">Responsável: ${esc(i.owner)} · Tipo: ${esc(i.type)} · Sensibilidade: ${esc(i.sensitivity)} · Início: ${esc(i.start)}${i.due ? ' · Prazo: ' + esc(i.due) : ''} · Tags: ${i.tags.map(esc).join(', ') || '—'}</p>
    <div class="grid"><section class="card"><h2>Descrição</h2><p>${esc(i.description) || '—'}</p><h2>Objetivo</h2><p>${esc(i.objective) || '—'}</p>${i.internal ? `<h2>Observações internas</h2><p>${esc(i.internal)}</p>` : ''}</section>
    <section class="card"><h2>Situação</h2><label>Status<select id="st" ${write ? '' : 'disabled'}>${opt(STATUS, i.status)}</select></label><label>Prioridade<select id="pr" ${write ? '' : 'disabled'}>${opt(PRIORITY, i.priority)}</select></label><p class="row" style="margin-top:12px"><a class="btn" href="search.html">Nova busca</a><a class="btn ghost" href="evidences.html">Evidências</a></p></section></div>
    <section class="card" style="margin-bottom:14px"><h2>Observações</h2>${i.notes.map(n => `<p><b>${esc(n.author)}</b> (${esc(n.at)}): ${esc(n.text)}</p>`).join('') || '<p class="crumb">Nenhuma observação ainda.</p>'}${write ? '<form id="nf" class="row"><label style="flex:1">Nova observação<input id="nt" required maxlength="1000"></label><button class="btn ghost">Adicionar</button></form>' : ''}</section>
    <section class="card scroll"><h2>Evidências (${evs.length})</h2>${evs.length ? `<table><thead><tr><th>ID</th><th>Nome</th><th>Status</th><th>Coleta</th></tr></thead><tbody>${evs.map(e => `<tr><td>${esc(e.id)}</td><td>${esc(e.name)}</td><td>${esc(e.status)}</td><td>${esc(e.collected)}</td></tr>`).join('')}</tbody></table>` : '<p class="empty">Nenhuma evidência vinculada.</p>'}</section>`;
    const patch = b => api('/investigations/' + i.id, { method: 'PATCH', body: b }).then(() => { toast('Atualizado.'); draw(); }).catch(e => toast(e.message, 'err'));
    if (write) { el.querySelector('#st').onchange = e => patch({ status: e.target.value }); el.querySelector('#pr').onchange = e => patch({ priority: e.target.value });
      el.querySelector('#nf').onsubmit = e => { e.preventDefault(); api(`/investigations/${i.id}/notes`, { method: 'POST', body: { text: el.querySelector('#nt').value } }).then(draw).catch(x => toast(x.message, 'err')); }; } };
  await draw();
} });
