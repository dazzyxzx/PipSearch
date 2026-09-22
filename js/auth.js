// Cliente da API. A sessão real é um cookie HttpOnly gerenciado pelo servidor (o JS nem enxerga o token).
// Aqui guardamos só nome/função (para desenhar a interface) e o token CSRF. can() apenas ESCONDE botões: quem decide é o servidor.
const K = 'pipsearch.me';
export const ROLE_LABEL = { admin: 'Administrador', analyst: 'Analista', viewer: 'Visualizador' };
const PERMS = { admin: ['*'], analyst: ['investigation:read', 'investigation:write', 'search:run', 'evidence:write', 'audit:read'], viewer: ['investigation:read'] };
export const can = (role, perm) => PERMS[role]?.includes('*') || PERMS[role]?.includes(perm) || false;
export async function api(path, { method = 'GET', body } = {}) {
  const me = JSON.parse(sessionStorage.getItem(K) || 'null');
  const r = await fetch('/api' + path, { method, credentials: 'same-origin', headers: { 'Content-Type': 'application/json', ...(me ? { 'x-csrf-token': me.csrf } : {}) }, body: body && JSON.stringify(body) });
  const d = await r.json().catch(() => ({}));
  if (!r.ok) throw Object.assign(new Error(d.error || 'Erro inesperado.'), { status: r.status });
  return d;
}
export async function login(id, password, remember) { const d = await api('/login', { method: 'POST', body: { id, password, remember } }); sessionStorage.setItem(K, JSON.stringify(d)); return d; }
export async function requireAuth() {
  try { const d = await api('/me'); sessionStorage.setItem(K, JSON.stringify(d)); return d; }
  catch (e) {
    if (e.status === 401) { const had = sessionStorage.getItem(K); sessionStorage.removeItem(K); location.replace('login.html' + (had ? '?expired=1' : '')); }
    else document.getElementById('root').innerHTML = '<div class="card empty"><h2>Servidor indisponível</h2><p>Inicie o backend com <code>node server.js</code> e abra http://localhost:8000.</p></div>';
    return null;
  }
}
export async function logout() { try { await api('/logout', { method: 'POST' }); } catch { } sessionStorage.removeItem(K); location.replace('login.html'); }
