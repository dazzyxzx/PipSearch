import { particles } from './particles.js';
import { requireAuth, logout, can, ROLE_LABEL } from './auth.js';
import { logo } from '../components/logo.js';
// Escape obrigatório para qualquer texto renderizado via innerHTML (prevenção de XSS na apresentação; o backend também deve sanitizar).
export const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export function toast(msg, kind = '') {
  let w = document.querySelector('.toasts'); if (!w) { w = document.body.appendChild(Object.assign(document.createElement('div'), { className: 'toasts' })); w.setAttribute('role', 'status'); }
  const t = Object.assign(document.createElement('div'), { className: 'toast ' + kind, textContent: msg }); w.append(t); setTimeout(() => t.remove(), 4000);
}
export const confirmModal = msg => new Promise(res => {
  const d = document.createElement('dialog'); d.setAttribute('aria-label', 'Confirmação');
  d.innerHTML = `<form method="dialog"><p>${esc(msg)}</p><div class="row"><button class="btn ghost" value="no">Cancelar</button><button class="btn danger" value="yes">Confirmar</button></div></form>`;
  document.body.append(d); d.showModal(); d.addEventListener('close', () => { res(d.returnValue === 'yes'); d.remove(); });
});
const NAV = [['dashboard.html', 'Dashboard', '▦', null], ['investigations.html', 'Investigações', '▤', 'investigation:read'], ['search.html', 'Busca OSINT', '⌕', 'search:run'], ['graph.html', 'Grafo', '◎', 'investigation:read'], ['timeline.html', 'Linha do tempo', '≡', 'investigation:read'], ['evidences.html', 'Evidências', '▧', 'investigation:read'], ['reports.html', 'Relatórios', '▣', 'investigation:read'], ['audit.html', 'Atividades', '☰', 'audit:read'], ['admin.html', 'Usuários', '☺', 'users:manage']];
export async function mountPage({ active, title, perm, render }) {
  const user = await requireAuth(); if (!user) return;
  document.title = `${title} · PipSearch`; particles(.6);
  const links = NAV.filter(([, , , p]) => !p || can(user.role, p)).map(([h, l, i]) => `<a href="${h}" ${h === active ? 'aria-current="page"' : ''}><span aria-hidden="true">${i}</span><span class="lbl">${l}</span></a>`).join('');
  document.getElementById('root').innerHTML = `<div class="shell" id="shell"><aside class="side">${logo()}<nav aria-label="Principal">${links}</nav></aside><div>
  <header class="top"><button class="btn ghost" id="tg" aria-label="Recolher menu lateral" title="Recolher menu">☰</button>
  <form role="search" id="gs"><input id="gq" type="search" aria-label="Busca global" placeholder="Buscar ( / )"></form><span class="grow"></span>
  <span>${esc(user.name)} (${ROLE_LABEL[user.role]})</span><button class="btn ghost" id="out">Sair</button></header>
  <main><nav class="crumb" aria-label="Breadcrumb">PipSearch / ${esc(title)}</nav><div id="page"><div class="card skel"></div></div></main></div></div>`;
  const $ = s => document.querySelector(s), page = $('#page');
  $('#tg').onclick = () => $('#shell').classList.toggle('collapsed'); $('#out').onclick = logout;
  $('#gs').onsubmit = e => { e.preventDefault(); location.href = 'search.html?q=' + encodeURIComponent($('#gq').value); };
  addEventListener('keydown', e => { if (e.key === '/' && !/INPUT|SELECT|TEXTAREA/.test(document.activeElement.tagName)) { e.preventDefault(); $('#gq').focus(); } });
  addEventListener('offline', () => toast('Você está offline.', 'err')); addEventListener('online', () => toast('Conexão restabelecida.'));
  if (perm && !can(user.role, perm)) { page.innerHTML = `<div class="card empty"><h1>Acesso negado</h1><p>Sua função (${ROLE_LABEL[user.role]}) não tem permissão para esta área. Peça acesso a um administrador.</p><a class="btn" href="dashboard.html">Voltar ao dashboard</a></div>`; return; }
  try { await new Promise(r => setTimeout(r, 250)); page.innerHTML = ''; await render(page, user); }
  catch { page.innerHTML = '<div class="card empty"><h2>Não foi possível carregar</h2><p>Tente novamente em instantes.</p></div>'; }
}
  
