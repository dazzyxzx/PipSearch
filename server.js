'use strict';
// PipSearch backend SEM dependências (Node 18+). Rode: node server.js  -> http://localhost:8000
// Faz NO SERVIDOR: hash de senha (scrypt), sessão em cookie HttpOnly, CSRF, RBAC, rate limit, auditoria e headers de segurança.
// Produção: HTTPS via proxy reverso, NODE_ENV=production, banco real no lugar do JSON, IP real via proxy confiável.
const http = require('http'), fs = require('fs'), path = require('path'), crypto = require('crypto'), dns = require('dns').promises, net = require('net');
// Lê o arquivo .env (chaves de API) sem dependências. O .env NUNCA é servido ao navegador nem deve ir para o Git.
try { for (const l of require('fs').readFileSync(require('path').join(__dirname, '.env'), 'utf8').split(/\r?\n/)) { const m = /^\s*([A-Z0-9_]+)\s*=\s*(.*?)\s*$/.exec(l); if (m && !(m[1] in process.env)) process.env[m[1]] = m[2].replace(/^["']|["']$/g, ''); } } catch { }
const PORT = +process.env.PORT || 8000, HOST = process.env.HOST || '127.0.0.1', ROOT = __dirname, DB = path.join(ROOT, 'data', 'db.json'), TTL = 30 * 60e3, PROD = process.env.NODE_ENV === 'production';
const PERMS = { admin: ['*'], analyst: ['investigation:read', 'investigation:write', 'search:run', 'evidence:write', 'audit:read'], viewer: ['investigation:read'] };
const can = (r, p) => !!PERMS[r] && (PERMS[r].includes('*') || PERMS[r].includes(p));
const hash = pw => { const s = crypto.randomBytes(16); return s.toString('hex') + ':' + crypto.scryptSync(pw, s, 64).toString('hex'); };
const verify = (pw, h) => { const [s, k] = h.split(':'); return crypto.timingSafeEqual(crypto.scryptSync(pw, Buffer.from(s, 'hex'), 64), Buffer.from(k, 'hex')); };
const DUMMY = hash('x');
let db; try { db = JSON.parse(fs.readFileSync(DB, 'utf8')); } catch { db = { users: [], audit: [] }; }
db.investigations = db.investigations || []; db.evidences = db.evidences || []; db.queries = db.queries || 0; db.usage = db.usage || {};
const save = () => { fs.mkdirSync(path.dirname(DB), { recursive: true }); fs.writeFileSync(DB + '.tmp', JSON.stringify(db)); fs.renameSync(DB + '.tmp', DB); };
if (!db.users.length) {
  const pw = process.env.ADMIN_PASSWORD || crypto.randomBytes(9).toString('base64url');
  db.users.push({ id: crypto.randomUUID(), name: 'Administrador', email: 'admin@pipsearch.local', username: 'admin', role: 'admin', active: true, pass: hash(pw), last: null }); save();
  console.log(`\n[PipSearch] Admin criado. Usuário: admin | Senha: ${pw}\n(exibida só agora; guarde e troque depois)\n`);
}
const audit = (user, action, result, ip) => { db.audit.unshift({ at: new Date().toISOString().slice(0, 19).replace('T', ' '), user: user || '—', action, result, ip }); db.audit.length = Math.min(db.audit.length, 5000); save(); };
const SEC = { 'Content-Security-Policy': "default-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; base-uri 'none'; frame-ancestors 'none'; form-action 'self'", 'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'no-referrer', ...(PROD ? { 'Strict-Transport-Security': 'max-age=31536000' } : {}) };
const send = (res, code, obj, h = {}) => { res.writeHead(code, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', ...SEC, ...h }); res.end(JSON.stringify(obj)); };
const sessions = new Map(), hits = new Map(), fails = new Map();
const recent = (m, k, win) => (m.get(k) || []).filter(t => Date.now() - t < win);
const cookies = r => Object.fromEntries((r.headers.cookie || '').split(';').map(c => c.trim().split('=')).filter(a => a[0]));
const body = req => new Promise((ok, no) => { let d = ''; req.on('data', c => { d += c; if (d.length > 6e4) { no(new Error('big')); req.destroy(); } }); req.on('end', () => { try { ok(d ? JSON.parse(d) : {}); } catch (e) { no(e); } }); });
const pub = u => ({ id: u.id, name: u.name, email: u.email, role: u.role, active: u.active, last: u.last });
const revoke = id => { for (const [t, s] of sessions) if (s.uid === id) sessions.delete(t); };
const temp = () => crypto.randomBytes(9).toString('base64url');

async function api(req, res, url) {
  const ip = req.socket.remoteAddress, route = req.method + ' ' + url.pathname;
  const h = recent(hits, ip, 60e3); h.push(Date.now()); hits.set(ip, h);
  if (h.length > 120) return send(res, 429, { error: 'Muitas requisições. Aguarde um minuto.' });
  const b = req.method === 'GET' ? {} : await body(req).catch(() => null);
  if (b === null) return send(res, 400, { error: 'Requisição inválida.' });
  if (route === 'POST /api/login') {
    const f = recent(fails, ip, 15 * 60e3); if (f.length >= 5) return send(res, 429, { error: 'Muitas tentativas. Tente novamente em 15 minutos.' });
    const id = String(b.id || '').trim().toLowerCase(), u = db.users.find(x => x.email === id || x.username === id);
    const ok = verify(String(b.password || ''), u ? u.pass : DUMMY) && u && u.active; // mesma resposta para qualquer falha
    if (!ok) { fails.set(ip, [...f, Date.now()]); audit(u ? u.name : id.slice(0, 40), 'Login', 'Falha', ip); return send(res, 401, { error: 'Usuário ou senha incorretos.' }); }
    fails.delete(ip); const token = crypto.randomBytes(32).toString('base64url'), csrf = crypto.randomBytes(16).toString('hex');
    sessions.set(token, { uid: u.id, csrf, remember: !!b.remember, exp: Date.now() + (b.remember ? 7 * 864e5 : TTL) }); u.last = new Date().toISOString().slice(0, 16).replace('T', ' '); audit(u.name, 'Login', 'Sucesso', ip);
    return send(res, 200, { name: u.name, role: u.role, csrf }, { 'Set-Cookie': `sid=${token}; HttpOnly; SameSite=Strict; Path=/${b.remember ? '; Max-Age=604800' : ''}${PROD ? '; Secure' : ''}` });
  }
  const tok = cookies(req).sid, s = sessions.get(tok), user = s && s.exp > Date.now() && db.users.find(u => u.id === s.uid && u.active);
  if (!user) { sessions.delete(tok); return send(res, 401, { error: 'Sessão ausente ou expirada.' }); }
  if (!s.remember) s.exp = Date.now() + TTL; // expira por inatividade
  if (req.method !== 'GET' && req.headers['x-csrf-token'] !== s.csrf) return send(res, 403, { error: 'Token CSRF inválido.' });
  const need = p => can(user.role, p) || (audit(user.name, `Acesso negado: ${route}`, 'Negado', ip), send(res, 403, { error: 'Acesso negado.' }), false);
  if (route === 'GET /api/me') return send(res, 200, { name: user.name, role: user.role, csrf: s.csrf });
  if (route === 'POST /api/logout') { sessions.delete(tok); audit(user.name, 'Logout', 'Sucesso', ip); return send(res, 200, { ok: true }, { 'Set-Cookie': 'sid=; HttpOnly; SameSite=Strict; Path=/; Max-Age=0' }); }
  if (route === 'POST /api/password') {
    if (!verify(String(b.current || ''), user.pass)) return send(res, 400, { error: 'Senha atual incorreta.' });
    if (String(b.next || '').length < 10) return send(res, 400, { error: 'A nova senha precisa de 10+ caracteres.' });
    user.pass = hash(String(b.next)); audit(user.name, 'Alterou a própria senha', 'Sucesso', ip); return send(res, 200, { ok: true });
  }
  if (route === 'GET /api/audit') { if (!need('audit:read')) return; return send(res, 200, db.audit.slice(0, 500)); }
  if (route === 'GET /api/users') { if (!need('users:manage')) return; return send(res, 200, db.users.map(u => ({ ...pub(u), self: u.id === user.id }))); }
  if (route === 'POST /api/users') {
    if (!need('users:manage')) return;
    const name = String(b.name || '').trim().slice(0, 60), email = String(b.email || '').trim().toLowerCase();
    if (!name || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || !PERMS[b.role]) return send(res, 400, { error: 'Dados inválidos.' });
    if (db.users.some(u => u.email === email)) return send(res, 409, { error: 'E-mail já cadastrado.' });
    const pw = temp(), u = { id: crypto.randomUUID(), name, email, username: email.split('@')[0], role: b.role, active: true, pass: hash(pw), last: null };
    db.users.push(u); audit(user.name, `Criou usuário ${email} (${b.role})`, 'Sucesso', ip); return send(res, 201, { user: pub(u), tempPassword: pw });
  }
  const m = url.pathname.match(/^\/api\/users\/([\w-]+)$/);
  if (m) {
    if (!need('users:manage')) return; const u = db.users.find(x => x.id === m[1]);
    if (!u) return send(res, 404, { error: 'Usuário não encontrado.' });
    if (u.id === user.id) return send(res, 400, { error: 'Você não pode alterar a própria conta aqui.' });
    if (req.method === 'DELETE') { db.users = db.users.filter(x => x !== u); revoke(u.id); audit(user.name, `Excluiu usuário ${u.email}`, 'Sucesso', ip); return send(res, 200, { ok: true }); }
    if (req.method === 'PATCH') {
      const out = { ok: true };
      if (b.role !== undefined) { if (!PERMS[b.role]) return send(res, 400, { error: 'Função inválida.' }); u.role = b.role; audit(user.name, `Alterou função de ${u.email} para ${b.role}`, 'Sucesso', ip); }
      if (typeof b.active === 'boolean') { u.active = b.active; if (!b.active) revoke(u.id); audit(user.name, `${b.active ? 'Ativou' : 'Bloqueou'} ${u.email}`, 'Sucesso', ip); }
      if (b.reset) { out.tempPassword = temp(); u.pass = hash(out.tempPassword); revoke(u.id); audit(user.name, `Redefiniu a senha de ${u.email}`, 'Sucesso', ip); }
      return send(res, 200, out);
    }
  }
  // ---- Busca, investigações e evidências (dados reais persistidos em data/db.json) ----
  const str = (x, n) => String(x == null ? '' : x).trim().slice(0, n), today = () => new Date().toISOString().slice(0, 10), entry = t => `${today()} · ${user.name}: ${t}`;
  const nid = (a, p) => p + '-' + String(a.reduce((m, x) => Math.max(m, +x.id.split('-')[1]), 0) + 1).padStart(3, '0');
  const ST = ['draft', 'analysis', 'review', 'done', 'archived'], PR = ['high', 'mid', 'low'], SE = ['Pública', 'Interna', 'Restrita'], VS = ['Validada', 'Pendente', 'Rejeitada'];
  if (route === 'GET /api/stats') { if (!need('investigation:read')) return; return send(res, 200, { queries: db.queries, usage: db.usage }); }
  if (route === 'POST /api/search') {
    if (!need('search:run')) return; const q = str(b.query, 253), type = str(b.type, 20); if (!q) return send(res, 400, { error: 'Digite uma consulta.' }); if (!['Pessoa', 'E-mail', 'Username', 'Domínio', 'IP', 'Telefone', 'URL', 'Organização', 'Palavra-chave'].includes(type)) return send(res, 400, { error: 'Módulo inválido.' });
    db.queries++; db.usage[type] = (db.usage[type] || 0) + 1; audit(user.name, `Busca (${type}): ${q}`, 'Sucesso', ip); return send(res, 200, await lookup(q, type, !!b.exact));
  }
  if (route === 'GET /api/investigations') { if (!need('investigation:read')) return; return send(res, 200, db.investigations); }
  if (route === 'POST /api/investigations') {
    if (!need('investigation:write')) return; if (b.authorized !== true) return send(res, 400, { error: 'Confirme que o uso é autorizado e legítimo.' });
    const name = str(b.name, 100); if (!name) return send(res, 400, { error: 'Informe o nome da investigação.' });
    const t = today(), i = { id: nid(db.investigations, 'INV'), name, description: str(b.description, 1000), objective: str(b.objective, 500), type: str(b.type, 40) || 'Geral', sensitivity: SE.includes(b.sensitivity) ? b.sensitivity : 'Interna', tags: (Array.isArray(b.tags) ? b.tags : []).map(x => str(x, 30)).filter(Boolean).slice(0, 10), owner: user.name, status: 'draft', priority: PR.includes(b.priority) ? b.priority : 'mid', start: str(b.start, 10) || t, due: str(b.due, 10), internal: str(b.internal, 1000), notes: [], created: t, updated: t };
    db.investigations.push(i); audit(user.name, `Criou investigação ${i.id}`, 'Sucesso', ip); return send(res, 201, i);
  }
  if (route === 'GET /api/evidences') { if (!need('investigation:read')) return; return send(res, 200, db.evidences.map(({ content, ...e }) => e)); }
  if (route === 'POST /api/evidences') {
    if (!need('evidence:write')) return; const inv = db.investigations.find(x => x.id === b.inv), name = str(b.name, 100), u = str(b.url, 500);
    if (!inv) return send(res, 400, { error: 'Escolha uma investigação existente.' }); if (!name) return send(res, 400, { error: 'Informe o nome da evidência.' });
    if (u && !/^https:\/\//.test(u)) return send(res, 400, { error: 'A URL precisa começar com https://' }); if (b.authorized !== true) return send(res, 400, { error: 'Confirme que a coleta é legal e autorizada.' });
    const content = str(b.content, 20000), t = today(), e = { id: nid(db.evidences, 'EV'), name, type: str(b.type, 40) || 'Documento', origin: str(b.origin, 80) || 'Cadastro manual', url: u, collected: t, hash: 'sha256:' + crypto.createHash('sha256').update(content || name + u).digest('hex'), desc: str(b.desc, 300), inv: inv.id, sens: SE.includes(b.sens) ? b.sens : 'Interna', author: user.name, status: 'Pendente', comments: [], log: [entry('evidência registrada')], content };
    db.evidences.push(e); audit(user.name, `Registrou evidência ${e.id} em ${inv.id}`, 'Sucesso', ip); return send(res, 201, { ...e, content: undefined });
  }
  const m2 = url.pathname.match(/^\/api\/(investigations|evidences)\/([\w-]+)(?:\/(\w+))?$/);
  if (m2) {
    const [, kind, id, sub] = m2, it = db[kind].find(x => x.id === id); if (!it) return send(res, 404, { error: 'Não encontrado.' });
    if (req.method === 'GET' && !sub) { if (!need('investigation:read')) return; if (url.searchParams.get('dl') && kind === 'evidences') audit(user.name, `Baixou evidência ${id}`, 'Sucesso', ip); return send(res, 200, it); }
    if (kind === 'investigations') {
      if (!need('investigation:write')) return;
      if (req.method === 'PATCH' && !sub) {
        if (b.status !== undefined) { if (!ST.includes(b.status)) return send(res, 400, { error: 'Status inválido.' }); it.status = b.status; }
        if (b.priority !== undefined) { if (!PR.includes(b.priority)) return send(res, 400, { error: 'Prioridade inválida.' }); it.priority = b.priority; }
        for (const k of ['name', 'description', 'objective', 'internal']) if (b[k] !== undefined) it[k] = str(b[k], k === 'name' ? 100 : 1000);
        if (b.graph !== undefined) { const g = b.graph || {}; it.graph = { nodes: (Array.isArray(g.nodes) ? g.nodes : []).slice(0, 100).map(n => ({ id: str(n.id, 40), type: str(n.type, 20), label: str(n.label, 80), note: str(n.note, 300) })).filter(n => n.id && n.label), edges: (Array.isArray(g.edges) ? g.edges : []).slice(0, 300).map(e => ({ from: str(e.from, 40), to: str(e.to, 40), label: str(e.label, 40), confirmed: e.confirmed === true })).filter(e => e.from && e.to && e.label) }; }
        if (b.report !== undefined) { const r = b.report || {}; it.report = Object.fromEntries(['summary', 'method', 'limits', 'conclusion', 'review'].map(k => [k, str(r[k], 3000)])); }
        it.updated = today(); audit(user.name, `Atualizou investigação ${id}`, 'Sucesso', ip); return send(res, 200, it);
      }
      if (req.method === 'POST' && sub === 'notes') { const t = str(b.text, 1000); if (!t) return send(res, 400, { error: 'Escreva a observação.' }); it.notes.push({ at: today(), author: user.name, text: t }); it.updated = today(); audit(user.name, `Adicionou observação em ${id}`, 'Sucesso', ip); return send(res, 201, it); }
      if (req.method === 'POST' && sub === 'duplicate') { const c = { ...it, tags: [...it.tags], notes: [], id: nid(db.investigations, 'INV'), name: it.name + ' (cópia)', status: 'draft', owner: user.name, created: today(), updated: today() }; db.investigations.push(c); audit(user.name, `Duplicou ${id} em ${c.id}`, 'Sucesso', ip); return send(res, 201, c); }
    } else if (req.method === 'PATCH') {
      if (!need('evidence:write')) return;
      if (b.status !== undefined) { if (!VS.includes(b.status)) return send(res, 400, { error: 'Status inválido.' }); it.log.push(entry(`validação de ${it.status} para ${b.status}`)); it.status = b.status; }
      if (b.comment) { it.comments.push({ a: user.name, t: str(b.comment, 300) }); it.log.push(entry('comentário adicionado')); }
      audit(user.name, `Atualizou evidência ${id}`, 'Sucesso', ip); const { content, ...pubE } = it; return send(res, 200, pubE);
    }
  }
  send(res, 404, { error: 'Rota não encontrada.' });
}
// Consultas AUTOMÁTICAS feitas pelo servidor em fontes públicas e oficiais. O alvo nunca é contatado (sem HTTP no alvo, sem e-mail).
// Fontes embutidas (sem chave): DNS, RDAP (registro oficial de domínios/IPs), Certificate Transparency (crt.sh), Internet Archive,
// perfis públicos (GitHub, GitLab, Hacker News) e Wikipedia. Outras APIs (inclusive pagas): configure em providers.json (veja providers.example.json).
// Chaves ficam SEMPRE em variáveis de ambiente do servidor, nunca no frontend.
const PRIV = /^(10\.|127\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.|169\.254\.|0\.)|^(::1|fe80|fc|fd)/i;
async function get(url, ms = 10000, headers = {}, init = {}) {
  const r = await fetch(url, { ...init, headers: { 'User-Agent': 'PipSearch/0.3 (pesquisa OSINT autorizada)', Accept: 'application/json', ...headers }, signal: AbortSignal.timeout(ms) });
  const t = (await r.text()).slice(0, 3e6); let json = null; try { json = JSON.parse(t); } catch { }
  return { status: r.status, json };
}
const ok = (r, what) => { if (r.status >= 400 || r.json === null) throw new Error(`${what} respondeu ${r.status}`); return r.json; };
function customProviders(q, type) {
  let list; try { list = JSON.parse(fs.readFileSync(path.join(ROOT, 'providers.json'), 'utf8')); } catch { return []; }
  return (Array.isArray(list) ? list : []).filter(p => p && Array.isArray(p.types) && p.types.includes(type) && /^https:\/\//.test(p.url || '')).map(p => [p.name || 'Provedor', async () => {
    const env = s => String(s).replace(/\$\{(\w+)\}/g, (_, k) => { if (!process.env[k]) throw new Error(`variável de ambiente ${k} não definida`); return process.env[k]; });
    const h = Object.fromEntries(Object.entries(p.headers || {}).map(([k, v]) => [k, env(v)]));
    let v = ok(await get(env(p.url).replace('{q}', encodeURIComponent(q)), 15000, h), p.name); for (const k of String(p.pick || '').split('.').filter(Boolean)) v = v == null ? v : v[k];
    const arr = Array.isArray(v) ? v : v != null ? [v] : [], at = new Date().toISOString().slice(0, 10);
    return arr.length ? arr.slice(0, 5).map(x => ({ source: p.name, title: `Resultado de ${p.name}`, detail: JSON.stringify(x).slice(0, 500), reliability: p.reliability || 'Média', checked: at, url: '' })) : [{ source: p.name, title: 'Sem resultados', detail: '', reliability: p.reliability || 'Média', checked: at, url: '' }];
  }]);
}
async function probe(url) { try { const r = await fetch(url, { ...init, headers: { 'User-Agent': 'PipSearch/0.3 (pesquisa OSINT autorizada)' }, signal: AbortSignal.timeout(8000) }); if (r.body) r.body.cancel().catch(() => { }); return r.status; } catch { return 0; } }
async function lookup(q, type, exact) {
  const at = new Date().toISOString().slice(0, 10), r = [], T = async f => { try { return await f(); } catch { return null; } };
  const item = (source, title, detail, reliability, url = '') => ({ source, title, detail, reliability, checked: at, url });
  const dn = q.toLowerCase().replace(/^https?:\/\//, '').split(/[\/?#]/)[0], dom = /^(?=.{1,253}$)([a-z0-9-]+\.)+[a-z]{2,}$/.test(dn) ? dn : null, tasks = [], enc = encodeURIComponent(q);
  if ((type === 'Domínio' || type === 'URL') && dom) {
    for (const [rt, label] of [['A', 'Endereços IPv4 (A)'], ['AAAA', 'Endereços IPv6 (AAAA)'], ['MX', 'Servidores de e-mail (MX)'], ['NS', 'Servidores de nomes (NS)'], ['TXT', 'Registros TXT']]) {
      const v = await T(() => dns.resolve(dom, rt)); if (v && v.length) r.push(item('DNS público', `${label} de ${dom}`, JSON.stringify(v).slice(0, 400), 'Alta'));
    }
    if (!r.length) r.push(item('DNS público', `Sem registros encontrados para ${dom}`, 'Domínio inexistente ou sem resposta do resolvedor.', 'Alta'));
    tasks.push(['RDAP (registro oficial)', async () => {
      const d = ok(await get(`https://rdap.org/domain/${dom}`), 'RDAP'), ev = k => ((d.events || []).find(e => e.eventAction === k) || {}).eventDate, reg = (d.entities || []).find(e => (e.roles || []).includes('registrar')), fn = reg && reg.vcardArray && (reg.vcardArray[1].find(x => x[0] === 'fn') || [])[3];
      return item('RDAP (registro oficial)', `Registro de ${dom}`, `Criado: ${(ev('registration') || '?').slice(0, 10)} · Expira: ${(ev('expiration') || '?').slice(0, 10)} · Atualizado: ${(ev('last changed') || '?').slice(0, 10)} · Status: ${(d.status || []).join(', ') || '?'} · Registrador: ${fn || '?'} · NS: ${(d.nameservers || []).map(n => n.ldhName).join(', ') || '?'}`, 'Alta', `https://rdap.org/domain/${dom}`);
    }], ['Certificate Transparency (crt.sh)', async () => {
      const c = ok(await get(`https://crt.sh/?q=%25.${encodeURIComponent(dom)}&output=json`, 20000), 'crt.sh'), names = [...new Set(c.flatMap(x => String(x.name_value).split('\n')))].filter(n => !n.startsWith('*')).slice(0, 40);
      return item('Certificate Transparency (crt.sh)', `${c.length} certificado(s) e ${names.length} nome(s) (subdomínios)`, names.join(', ') || 'Nenhum', 'Alta', `https://crt.sh/?q=${encodeURIComponent(dom)}`);
    }]);
  }
  if (type === 'URL') tasks.push(['Internet Archive', async () => { const s = ok(await get(`https://archive.org/wayback/available?url=${enc}`), 'Wayback').archived_snapshots.closest; return s ? item('Internet Archive', 'Cópia arquivada encontrada', `Registrada em ${s.timestamp}`, 'Alta', s.url) : item('Internet Archive', 'Nenhuma cópia arquivada', '', 'Alta'); }]);
  if (type === 'IP' && net.isIP(q)) {
    if (PRIV.test(q)) r.push(item('DNS reverso', 'IP privado ou reservado: não consultado', 'Por segurança, só IPs públicos são consultados.', 'Alta'));
    else {
      const v = await T(() => dns.reverse(q)); r.push(item('DNS reverso', v && v.length ? `Reverse DNS: ${v.join(', ')}` : 'Sem reverse DNS', `IPv${net.isIP(q)}`, 'Alta'));
      tasks.push(['RDAP (registro oficial)', async () => { const d = ok(await get(`https://rdap.org/ip/${q}`), 'RDAP'); return item('RDAP (registro oficial)', `${d.name || 'Bloco'} · país ${d.country || '?'}`, `Faixa: ${d.startAddress}–${d.endAddress} · Tipo: ${d.type || '?'} · Handle: ${d.handle || '?'}`, 'Alta', `https://rdap.org/ip/${q}`); }]);
    }
  }
  if (type === 'E-mail') {
    const m = /^[^\s@]+@([^\s@]+\.[^\s@]+)$/.exec(q);
    if (!m) r.push(item('Validação de formato', 'Formato de e-mail inválido', '', 'Alta'));
    else { const mx = await T(() => dns.resolve(m[1].toLowerCase(), 'MX')); r.push(item('Validação passiva', `Formato válido; ${m[1]} ${mx && mx.length ? 'possui' : 'não possui'} servidor de e-mail (MX)`, 'Nenhum e-mail foi enviado e a caixa não foi testada.', 'Alta')); }
  }
  if (type === 'Username' && /^[\w.-]{1,39}$/.test(q)) tasks.push(
    ['GitHub', async () => { const x = await get(`https://api.github.com/users/${enc}`); if (x.status === 404) return item('GitHub', 'Perfil não encontrado', '', 'Alta'); const d = ok(x, 'GitHub'); return item('GitHub', `Perfil encontrado: ${d.login}`, `Nome: ${d.name || '—'} · repositórios públicos: ${d.public_repos} · seguidores: ${d.followers} · criado em ${String(d.created_at).slice(0, 10)}${d.bio ? ' · bio: ' + String(d.bio).slice(0, 120) : ''}`, 'Média', d.html_url); }],
    ['GitLab', async () => { const a = ok(await get(`https://gitlab.com/api/v4/users?username=${enc}`), 'GitLab'); return a.length ? item('GitLab', `Perfil encontrado: ${a[0].username}`, `Nome: ${a[0].name || '—'}`, 'Média', a[0].web_url) : item('GitLab', 'Perfil não encontrado', '', 'Alta'); }],
    ['Hacker News', async () => { const x = await get(`https://hacker-news.firebaseio.com/v0/user/${enc}.json`); return x.json ? item('Hacker News', `Perfil encontrado: ${x.json.id}`, `Karma: ${x.json.karma} · criado em ${new Date(x.json.created * 1000).toISOString().slice(0, 10)}`, 'Média', `https://news.ycombinator.com/user?id=${enc}`) : item('Hacker News', 'Perfil não encontrado', '', 'Alta'); }]);
  if (type === 'Username' && /^[\w.-]{1,39}$/.test(q)) tasks.push(['Perfis públicos (verificação por URL)', async () => {
    const P = [['dev.to', `https://dev.to/${enc}`], ['Medium', `https://medium.com/@${enc}`], ['Replit', `https://replit.com/@${enc}`], ['SoundCloud', `https://soundcloud.com/${enc}`], ['Pinterest', `https://www.pinterest.com/${enc}/`], ['YouTube', `https://www.youtube.com/@${enc}`],
      ['Chess.com', `https://api.chess.com/pub/player/${enc.toLowerCase()}`, `https://www.chess.com/member/${enc}`], ['Lichess', `https://lichess.org/api/user/${enc}`, `https://lichess.org/@/${enc}`], ['Keybase', `https://keybase.io/${enc}`], ['Gravatar', `https://gravatar.com/${enc}`],
      ['Reddit', `https://www.reddit.com/user/${enc}/about.json`, `https://www.reddit.com/user/${enc}`], ['Vimeo', `https://vimeo.com/${enc}`], ['Linktree', `https://linktr.ee/${enc}`], ['About.me', `https://about.me/${enc}`], ['Scratch', `https://scratch.mit.edu/users/${enc}/`],
      ['Pastebin', `https://pastebin.com/u/${enc}`], ['Bitbucket', `https://bitbucket.org/${enc}/`], ['Codeberg', `https://codeberg.org/${enc}`], ['Mastodon.social', `https://mastodon.social/@${enc}`], ['Bluesky', `https://public.api.bsky.app/xrpc/app.bsky.actor.getProfile?actor=${enc}.bsky.social`, `https://bsky.app/profile/${enc}.bsky.social`]];
    const res = await Promise.all(P.map(async p => [p[0], p[2] || p[1], await probe(p[1])])), nf = x => x[1] === 404 || (x[0] === 'Bluesky' && x[2] === 400);
    const found = res.filter(x => x[2] === 200), no = res.filter(x => x[2] === 404 || (x[0] === 'Bluesky' && x[2] === 400)), inc = res.filter(x => x[2] !== 200 && !no.includes(x));
    return [item('Perfis públicos (verificação por URL)', `${found.length} perfil(is) encontrado(s) em ${res.length} plataformas`, `Não encontrado: ${no.map(x => x[0]).join(', ') || '—'}. Inconclusivo (bloqueio ou erro): ${inc.map(x => x[0]).join(', ') || '—'}.`, 'Média'),
      ...found.map(x => item(x[0], `Perfil com este usuário encontrado em ${x[0]}`, 'Nome de usuário igual não prova que é a mesma pessoa: abra o perfil e confira o conteúdo.', 'Baixa', x[1]))];
  }]);
  const wq = exact ? `"${q}"` : q, hasG = process.env.GOOGLE_API_KEY && process.env.GOOGLE_CX;
  if (process.env.BRAVE_API_KEY) tasks.push(['Brave Search (web)', async () => {
    const d = ok(await get(`https://api.search.brave.com/res/v1/web/search?q=${encodeURIComponent(wq)}&count=10`, 12000, { 'X-Subscription-Token': process.env.BRAVE_API_KEY }), 'Brave Search'), rs = (d.web && d.web.results) || [];
    return rs.length ? rs.map(x => item('Brave Search (web)', String(x.title).replace(/<[^>]+>/g, '').slice(0, 120), String(x.description || '').replace(/<[^>]+>/g, '').replace(/&quot;/g, '"').slice(0, 300), 'Baixa', x.url)) : item('Brave Search (web)', 'Nenhum resultado na web', '', 'Baixa');
  }]);
  if (hasG) tasks.push(['Google (busca programável)', async () => {
    const rs = ok(await get(`https://www.googleapis.com/customsearch/v1?key=${encodeURIComponent(process.env.GOOGLE_API_KEY)}&cx=${encodeURIComponent(process.env.GOOGLE_CX)}&num=10&q=${encodeURIComponent(wq)}`, 12000), 'Google').items || [];
    return rs.length ? rs.map(x => item('Google (busca programável)', String(x.title).slice(0, 120), String(x.snippet || '').slice(0, 300), 'Baixa', x.link)) : item('Google (busca programável)', 'Nenhum resultado na web', '', 'Baixa');
  }]);
  if (process.env.SERPER_API_KEY) tasks.push(['Google (via Serper)', async () => {
    const rs = ok(await get('https://google.serper.dev/search', 15000, { 'X-API-KEY': process.env.SERPER_API_KEY, 'Content-Type': 'application/json' }, { method: 'POST', body: JSON.stringify({ q: wq, num: 10, gl: 'br', hl: 'pt-br' }) }), 'Serper').organic || [];
    return rs.length ? rs.map(x => item('Google (via Serper)', String(x.title).slice(0, 120), String(x.snippet || '').slice(0, 300), 'Baixa', x.link)) : item('Google (via Serper)', 'Nenhum resultado na web', '', 'Baixa');
  }]);
  if (process.env.SEARXNG_URL) tasks.push(['SearXNG (web)', async () => {
    const rs = ok(await get(`${process.env.SEARXNG_URL.replace(/\/+$/, '')}/search?q=${encodeURIComponent(wq)}&format=json`, 15000), 'SearXNG').results || [];
    return rs.length ? rs.slice(0, 10).map(x => item('SearXNG (web)', String(x.title).slice(0, 120), String(x.content || '').slice(0, 300), 'Baixa', x.url)) : item('SearXNG (web)', 'Nenhum resultado na web', '', 'Baixa');
  }]);
  if (!(process.env.BRAVE_API_KEY || hasG || process.env.SERPER_API_KEY || process.env.SEARXNG_URL)) r.push(item('Busca na web', 'Busca na web indisponível no momento', '', 'Não avaliada'));
  if (['Pessoa', 'Organização', 'Palavra-chave'].includes(type)) tasks.push(['Wikipedia (pt)', async () => {
    const s = ok(await get(`https://pt.wikipedia.org/w/api.php?action=query&list=search&srsearch=${enc}&format=json&srlimit=3&origin=*`), 'Wikipedia').query.search;
    return s.length ? s.map(x => item('Wikipedia (pt)', `Artigo: ${x.title}`, String(x.snippet).replace(/<[^>]+>/g, '').replace(/&quot;/g, '"').slice(0, 300), 'Média', `https://pt.wikipedia.org/wiki/${encodeURIComponent(x.title.replace(/ /g, '_'))}`)) : item('Wikipedia (pt)', 'Nenhum artigo encontrado', '', 'Média');
  }]);
  tasks.push(...customProviders(q, type));
  (await Promise.allSettled(tasks.map(t => t[1]()))).forEach((s, i) => { if (s.status === 'fulfilled') r.push(...[].concat(s.value)); else r.push(item(tasks[i][0], 'Fonte indisponível', String((s.reason && s.reason.message) || s.reason).slice(0, 160), 'Não avaliada')); });
  if (!r.length) r.push(item('Sem fonte automática', `Nenhuma fonte automática disponível para "${type}"`, '', 'Não avaliada'));
  const e = encodeURIComponent(exact ? `"${q}"` : q), d = 'Link extra para conferência manual. Nada foi coletado daqui.';
  r.push(item('DuckDuckGo (conferência manual)', `Buscar "${q}"`, d, 'Não avaliada', `https://duckduckgo.com/?q=${e}`));
  return r;
}
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml' };
function serve(req, res, url) {
  let p = decodeURIComponent(url.pathname); if (p === '/') p = '/login.html';
  const f = path.normalize(path.join(ROOT, p)), rel = path.relative(ROOT, f); // só pastas/arquivos públicos: nunca data/ nem server.js
  if (!(/^(css|js|components|assets)[\\/]/.test(rel) || /^[\w-]+\.html$/.test(rel)) || !fs.existsSync(f) || !fs.statSync(f).isFile()) { res.writeHead(404, SEC); return res.end('Não encontrado'); }
  res.writeHead(200, { 'Content-Type': MIME[path.extname(f)] || 'application/octet-stream', ...SEC }); fs.createReadStream(f).pipe(res);
}
http.createServer(async (req, res) => {
  try { const url = new URL(req.url, 'http://x'); if (url.pathname.startsWith('/api/')) await api(req, res, url); else if (req.method === 'GET') serve(req, res, url); else { res.writeHead(405, SEC); res.end(); } }
  catch (e) { console.error(e); if (!res.headersSent) send(res, 500, { error: 'Erro interno.' }); }
}).listen(PORT, HOST, () => { console.log(`[PipSearch] http://localhost:${PORT}`); if (!(process.env.SERPER_API_KEY || process.env.BRAVE_API_KEY || process.env.SEARXNG_URL || (process.env.GOOGLE_API_KEY && process.env.GOOGLE_CX))) console.warn('[PipSearch] Busca na web desativada: defina SERPER_API_KEY (tem cota gratuita), BRAVE_API_KEY ou SEARXNG_URL no arquivo .env'); });
