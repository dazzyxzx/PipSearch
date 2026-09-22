// Todas as ações chamam a API real: o servidor valida permissão, registra auditoria e revoga sessões.
import { mountPage, esc, toast, confirmModal } from '../ui.js';
import { api, ROLE_LABEL } from '../auth.js';
mountPage({ active: 'admin.html', title: 'Administração', perm: 'users:manage', async render(el) {
  const $ = s => el.querySelector(s), roles = sel => Object.entries(ROLE_LABEL).map(([k, v]) => `<option value="${k}" ${k === sel ? 'selected' : ''}>${v}</option>`).join('');
  let us = [];
  el.innerHTML = `<h1>Gerenciamento de usuários</h1><div class="row"><button class="btn" id="nw">Criar usuário</button></div><div class="card scroll" id="t"></div><p class="crumb">A sessão expira após 30 min de inatividade (definido no servidor). Autenticação de dois fatores: opção futura.</p>`;
  const showPw = (title, pwd) => { const d = document.createElement('dialog'); d.setAttribute('aria-label', title); d.innerHTML = `<form method="dialog"><h2>${esc(title)}</h2><p>Senha temporária, exibida só agora. Repasse por canal seguro:</p><p><code style="font-size:1.1rem">${esc(pwd)}</code></p><button class="btn">Fechar</button></form>`; document.body.append(d); d.showModal(); d.onclose = () => d.remove(); };
  const run = async f => { try { await f(); } catch (e) { toast(e.message, 'err'); } await load(); };
  const draw = () => { $('#t').innerHTML = `<table><thead><tr><th>Nome</th><th>E-mail</th><th>Função</th><th>Status</th><th>Último acesso</th><th>Ações</th></tr></thead><tbody>${us.map(u => `<tr><td>${esc(u.name)}</td><td>${esc(u.email)}</td><td><select data-r="${u.id}" aria-label="Função de ${esc(u.name)}" ${u.self ? 'disabled' : ''}>${roles(u.role)}</select></td><td><span class="badge ${u.active ? 'ok' : 'err'}">${u.active ? 'Ativo' : 'Bloqueado'}</span></td><td>${esc(u.last || 'Nunca')}</td><td>${u.self ? '<span class="crumb">Sua conta</span>' : `<button class="btn ghost" data-p="${u.id}">Redefinir senha</button><button class="btn ghost" data-b="${u.id}">${u.active ? 'Bloquear' : 'Ativar'}</button><button class="btn ghost" data-x="${u.id}">Excluir</button>`}</td></tr>`).join('')}</tbody></table>`;
    const get = id => us.find(u => u.id === id), patch = (id, body) => api('/users/' + id, { method: 'PATCH', body });
    el.querySelectorAll('[data-r]').forEach(s => s.onchange = () => run(async () => { await patch(s.dataset.r, { role: s.value }); toast('Função alterada.'); }));
    el.querySelectorAll('[data-p]').forEach(b => b.onclick = async () => { const u = get(b.dataset.p); if (await confirmModal(`Redefinir a senha de ${u.name}? As sessões dele serão encerradas.`)) run(async () => showPw('Senha redefinida', (await patch(u.id, { reset: true })).tempPassword)); });
    el.querySelectorAll('[data-b]').forEach(b => b.onclick = async () => { const u = get(b.dataset.b); if (await confirmModal(`${u.active ? 'Bloquear' : 'Ativar'} ${u.name}?`)) run(async () => { await patch(u.id, { active: !u.active }); toast('Status alterado.'); }); });
    el.querySelectorAll('[data-x]').forEach(b => b.onclick = async () => { const u = get(b.dataset.x); if (await confirmModal(`Excluir ${u.name}? Esta ação não pode ser desfeita.`)) run(async () => { await api('/users/' + u.id, { method: 'DELETE' }); toast('Usuário excluído.'); }); }); };
  const load = async () => { us = await api('/users'); draw(); };
  $('#nw').onclick = () => { const d = document.createElement('dialog'); d.setAttribute('aria-label', 'Criar usuário');
    d.innerHTML = `<form id="nf" style="display:grid;gap:10px;min-width:min(320px,80vw)"><h2>Criar usuário</h2><label>Nome<input id="n" required maxlength="60"></label><label>E-mail<input id="e" type="email" required></label><label>Função<select id="f">${roles('viewer')}</select></label><p class="crumb">Uma senha temporária será gerada e exibida uma única vez.</p><div class="row"><button type="button" class="btn ghost" id="cx">Cancelar</button><button class="btn">Criar</button></div></form>`;
    document.body.append(d); d.showModal(); d.querySelector('#cx').onclick = () => { d.close(); d.remove(); };
    d.querySelector('#nf').onsubmit = e => { e.preventDefault(); const g = s => d.querySelector(s).value.trim(); run(async () => { const r = await api('/users', { method: 'POST', body: { name: g('#n'), email: g('#e'), role: g('#f') } }); d.close(); d.remove(); showPw('Usuário criado', r.tempPassword); }); }; };
  await load();
} });
