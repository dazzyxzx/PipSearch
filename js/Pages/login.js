import { particles } from '../particles.js';
particles(1);
import { login, api } from '../auth.js';
import { logo } from '../../components/logo.js';
api('/me').then(() => location.replace('dashboard.html')).catch(() => {});
const expired = new URLSearchParams(location.search).has('expired');
const ic = (d, s = 16) => `<svg width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
const EYE = ic('<path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>'), OFF = ic('<path d="M3 3l18 18"/><path d="M10.6 6.1A10 10 0 0 1 12 5c6.5 0 10 7 10 7a17 17 0 0 1-3.2 4M6.5 6.6C3.8 8.4 2 12 2 12s3.5 7 10 7c1.6 0 3-.4 4.3-1"/>');
const feats = [['Acesso por credenciamento', 'Contas criadas e aprovadas por um administrador.', '<path d="M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z"/><path d="M9 12l2 2 4-4"/>'], ['Uso responsável e LGPD', 'Pesquisas autorizadas, em fontes públicas e com finalidade definida.', '<path d="M12 3v18M5 7h14M7 7l-3 7a3 3 0 0 0 6 0zM17 7l-3 7a3 3 0 0 0 6 0z"/>'], ['Auditoria completa', 'Cada ação fica registrada no histórico de atividades.', '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>']];
document.getElementById('root').innerHTML = `<main class="auth"><div class="auth-wrap">${logo().replace('width="26" height="26"', 'width="40" height="40"')}
<h1>Pesquisa OSINT com <span>método, ética e rastreabilidade.</span></h1><p>Consultas em fontes públicas, evidências organizadas e relatórios para analistas autorizados.</p>
<ul class="feat">${feats.map(([t, s, d]) => `<li><i>${ic(d)}</i><span><b>${t}</b><small>${s}</small></span></li>`).join('')}</ul>
<form class="card" id="f" novalidate><h2>Entrar</h2><p>Acesse sua conta para continuar</p>
${expired ? '<p class="alert-err" role="alert">Sua sessão expirou. Entre novamente.</p>' : ''}
<label>Usuário<span class="fld">${ic('<circle cx="12" cy="8" r="4"/><path d="M4 21c1-4 4-6 8-6s7 2 8 6"/>')}<input id="u" autocomplete="username" placeholder="Digite seu usuário" required></span></label>
<label>Senha<span class="fld">${ic('<rect x="4" y="11" width="16" height="10" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>')}<input id="p" type="password" autocomplete="current-password" placeholder="Digite sua senha" required><button type="button" class="eye" id="sh" aria-label="Mostrar senha" aria-pressed="false">${EYE}</button></span></label>
<label style="display:flex;gap:8px;align-items:center;font-weight:400;flex-direction:row"><input type="checkbox" id="r"> Lembrar de mim</label>
<p id="err" class="alert-err" role="alert" hidden></p><button class="btn-go" id="go">Entrar →</button>
<small class="help">Problemas para acessar? Fale com o administrador da sua conta.</small></form>
<p class="warn-foot">${ic('<path d="M12 3l10 18H2z"/><path d="M12 10v5M12 18h.01"/>', 14)} O uso indevido desta plataforma pode caracterizar crime.</p></div></main>`;
const $ = id => document.getElementById(id);
$('sh').onclick = () => { const s = $('p').type === 'password'; $('p').type = s ? 'text' : 'password'; $('sh').innerHTML = s ? OFF : EYE; $('sh').setAttribute('aria-label', s ? 'Ocultar senha' : 'Mostrar senha'); $('sh').setAttribute('aria-pressed', s); };
$('f').onsubmit = async e => {
  e.preventDefault(); $('err').hidden = true; $('go').disabled = true; $('go').textContent = 'Entrando…';
  try { await login($('u').value, $('p').value, $('r').checked); location.replace('dashboard.html'); }
  catch (x) { $('err').textContent = x.message; $('err').hidden = false; $('go').disabled = false; $('go').textContent = 'Entrar →'; }
};
