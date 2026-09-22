import { mountPage, esc, toast, confirmModal } from '../ui.js';
import { api, can } from '../auth.js';
import { STATUS, PRIORITY } from '../mock-data/investigations.js';
const SIZE = 8, st = { q: '', status: '', prio: '', sort: 'created', page: 1 };
mountPage({ active: 'investigations.html', title: 'Investigações', perm: 'investigation:read', async render(el, user) {
  const write = can(user.role, 'investigation:write'), opt = o => Object.entries(o).map(([k, v]) => `<option value="${k}">${v}</option>`).join(''); let all = await api('/investigations');
  el.innerHTML = `<h1>Central de investigações</h1><div class="row"><label>Buscar<input id="q" type="search"></label><label>Status<select id="s"><option value="">Todos</option>${opt(STATUS)}</select></label><label>Prioridade<select id="p"><option value="">Todas</option>${opt(PRIORITY)}</select></label><label>Ordenar por<select id="o"><option value="created">Data</option><option value="name">Nome</option><option value="priority">Prioridade</option></select></label>${write ? '<a class="btn" href="new-investigation.html">Nova investigação</a>' : ''}</div><div class="card scroll" id="t"></div><div class="row" id="pg" style="margin-top:12px"></div>`;
  const run = async f => { try { await f(); all = await api('/investigations'); draw(); } catch (e) { toast(e.message, 'err'); } };
  const draw = () => {
    let l = all.filter(i => (!st.q || (i.name + i.id + i.tags.join(' ')).toLowerCase().includes(st.q)) && (!st.status || i.status === st.status) && (!st.prio || i.priority === st.prio));
    const rank = { high: 0, mid: 1, low: 2 }; l.sort((a, b) => st.sort === 'name' ? a.name.localeCompare(b.name) : st.sort === 'priority' ? rank[a.priority] - rank[b.priority] : b.created.localeCompare(a.created) || b.id.localeCompare(a.id));
    const pages = Math.max(1, Math.ceil(l.length / SIZE)); st.page = Math.min(st.page, pages);
    el.querySelector('#t').innerHTML = l.length ? `<table><thead><tr><th>ID</th><th>Nome</th><th>Responsável</th><th>Status</th><th>Prioridade</th><th>Criada</th><th>Atualizada</th><th>Tags</th><th>Ações</th></tr></thead><tbody>${l.slice((st.page - 1) * SIZE, st.page * SIZE).map(i => `<tr><td>${esc(i.id)}</td><td>${esc(i.name)}</td><td>${esc(i.owner)}</td><td><span class="badge ${i.status === 'done' ? 'ok' : ''}">${STATUS[i.status]}</span></td><td><span class="badge ${i.priority === 'high' ? 'err' : ''}">${PRIORITY[i.priority]}</span></td><td>${esc(i.created)}</td><td>${esc(i.updated)}</td><td>${i.tags.map(esc).join(', ')}</td><td><a class="btn ghost" href="investigation.html?id=${encodeURIComponent(i.id)}">Abrir</a>${write ? `<button class="btn ghost" data-d="${i.id}">Duplicar</button>${i.status !== 'archived' ? `<button class="btn ghost" data-x="${i.id}">Arquivar</button>` : ''}` : ''}</td></tr>`).join('')}</tbody></table>` : `<p class="empty">${all.length ? 'Nenhuma investigação com esses filtros.' : 'Nenhuma investigação ainda.' + (write ? ' Crie a primeira em "Nova investigação".' : '')}</p>`;
    el.querySelector('#pg').innerHTML = `<button class="btn ghost" id="pv" ${st.page < 2 ? 'disabled' : ''}>Anterior</button><span>Página ${st.page} de ${pages}</span><button class="btn ghost" id="nx" ${st.page >= pages ? 'disabled' : ''}>Próxima</button>`;
    el.querySelector('#pv').onclick = () => { st.page--; draw(); }; el.querySelector('#nx').onclick = () => { st.page++; draw(); };
    el.querySelectorAll('[data-d]').forEach(b => b.onclick = () => run(async () => { await api(`/investigations/${b.dataset.d}/duplicate`, { method: 'POST', body: {} }); toast('Investigação duplicada.'); }));
    el.querySelectorAll('[data-x]').forEach(b => b.onclick = async () => { if (await confirmModal(`Arquivar ${b.dataset.x}?`)) run(async () => { await api('/investigations/' + b.dataset.x, { method: 'PATCH', body: { status: 'archived' } }); toast('Investigação arquivada.'); }); });
  };
  const bind = (id, k, f = v => v) => el.querySelector(id).oninput = e => { st[k] = f(e.target.value); st.page = 1; draw(); };
  bind('#q', 'q', v => v.toLowerCase()); bind('#s', 'status'); bind('#p', 'prio'); bind('#o', 'sort'); draw();
} });
