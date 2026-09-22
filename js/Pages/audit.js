import { mountPage, esc, toast } from '../ui.js';
import { api } from '../auth.js';
const RC = { Sucesso: 'ok', Negado: 'warn', Falha: 'err' };
mountPage({ active: 'audit.html', title: 'Histórico de atividades', perm: 'audit:read', async render(el) {
  const all = await api('/audit');
  el.innerHTML = `<h1>Histórico de atividades</h1><p class="crumb">Somente leitura. Registros gravados pelo servidor.</p><div class="row"><label>Buscar<input id="q" type="search"></label><label>Resultado<select id="r"><option value="">Todos</option>${Object.keys(RC).map(x => `<option>${x}</option>`).join('')}</select></label><button class="btn ghost" id="ex">Exportar JSON</button></div><div class="card scroll" id="t"></div>`;
  const draw = () => { const q = el.querySelector('#q').value.toLowerCase(), r = el.querySelector('#r').value, l = all.filter(e => (!r || e.result === r) && (!q || (e.user + e.action).toLowerCase().includes(q)));
    el.querySelector('#t').innerHTML = l.length ? `<table><thead><tr><th>Data e hora</th><th>Usuário</th><th>Ação</th><th>IP</th><th>Resultado</th></tr></thead><tbody>${l.map(e => `<tr><td>${esc(e.at)}</td><td>${esc(e.user)}</td><td>${esc(e.action)}</td><td>${esc(e.ip || '')}</td><td><span class="badge ${RC[e.result] || ''}">${esc(e.result)}</span></td></tr>`).join('')}</tbody></table>` : '<p class="empty">Nenhum registro neste filtro.</p>'; };
  el.querySelector('#q').oninput = el.querySelector('#r').onchange = draw; draw();
  el.querySelector('#ex').onclick = () => { const a = Object.assign(document.createElement('a'), { href: URL.createObjectURL(new Blob([JSON.stringify(all, null, 2)], { type: 'application/json' })), download: 'auditoria.json' }); a.click(); URL.revokeObjectURL(a.href); toast('Auditoria exportada.'); };
} });
