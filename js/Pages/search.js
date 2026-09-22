import { mountPage, esc, toast } from '../ui.js';
import { api, can } from '../auth.js';
const history = [];
const MODS = [
  { t: 'Domínio', b: 'ANÁLISE DE DOMÍNIO', c: 'Infraestrutura', d: 'Registro oficial, DNS, certificados e subdomínios.', s: 'DNS · RDAP · Certificados · Web', ph: 'exemplo.com', h: [212, 225], ic: '<circle cx="32" cy="32" r="20"/><path d="M12 32h40M32 12c-8 8-8 32 0 40M32 12c8 8 8 32 0 40"/>' },
  { t: 'IP', b: 'ANÁLISE DE IP', c: 'Infraestrutura', d: 'DNS reverso e registro oficial do bloco de IP.', s: 'DNS reverso · RDAP · Web', ph: '8.8.8.8', h: [200, 215], ic: '<circle cx="32" cy="14" r="6"/><circle cx="14" cy="48" r="6"/><circle cx="50" cy="48" r="6"/><path d="M29 19L17 43M35 19l12 24M20 48h24"/>' },
  { t: 'URL', b: 'ANÁLISE DE URL', c: 'Infraestrutura', d: 'DNS do domínio, cópia arquivada e menções na web.', s: 'DNS · RDAP · Internet Archive · Web', ph: 'https://exemplo.com/pagina', h: [215, 230], ic: '<path d="M27 37a9 9 0 0 0 13 0l8-8a9 9 0 0 0-13-13l-3 3"/><path d="M37 27a9 9 0 0 0-13 0l-8 8a9 9 0 0 0 13 13l3-3"/>' },
  { t: 'E-mail', b: 'BUSCA DE E-MAIL', c: 'Contato', d: 'Valida o formato, confere o servidor de e-mail do domínio e procura menções públicas.', s: 'DNS · Web', ph: 'nome@empresa.com', h: [222, 235], ic: '<rect x="10" y="16" width="44" height="32" rx="5"/><path d="M12 20l20 16 20-16"/>' },
  { t: 'Telefone', b: 'BUSCA POR TELEFONE', c: 'Contato', d: 'Menções públicas do número na web.', s: 'Web', ph: '+55 11 99999-9999', h: [195, 210], ic: '<rect x="20" y="8" width="24" height="48" rx="5"/><path d="M28 14h8M30 50h4M26 30l5 5 8-9"/>' },
  { t: 'Username', b: 'BUSCA DE USERNAME', c: 'Pessoas e empresas', d: 'Verifica o mesmo usuário em 20+ plataformas públicas e na web.', s: 'GitHub · GitLab · 20 plataformas · Web', ph: 'usuario', h: [230, 245], ic: '<circle cx="32" cy="32" r="8"/><path d="M40 32v4a6 6 0 0 0 12 0v-4a20 20 0 1 0-8 16"/>' },
  { t: 'Pessoa', b: 'BUSCA DE PESSOA', c: 'Pessoas e empresas', d: 'Busca por nome em fontes públicas e na web.', s: 'Wikipedia · Web', ph: 'Nome completo', h: [205, 220], ic: '<circle cx="28" cy="22" r="9"/><path d="M10 52c1-12 8-18 18-18 5 0 9 1.5 12 4"/><circle cx="46" cy="44" r="7"/><path d="M51 49l6 6"/>' },
  { t: 'Organização', b: 'BUSCA DE ORGANIZAÇÃO', c: 'Pessoas e empresas', d: 'Artigos e menções públicas sobre a organização.', s: 'Wikipedia · Web', ph: 'Nome da organização', h: [200, 222], ic: '<rect x="16" y="10" width="32" height="44" rx="3"/><path d="M24 20h4M36 20h4M24 30h4M36 30h4M24 40h4M36 40h4M28 54v-8h8v8"/>' },
  { t: 'Palavra-chave', b: 'PALAVRA-CHAVE', c: 'Web', d: 'Busca aberta em fontes públicas e na web.', s: 'Wikipedia · Web', ph: 'termo ou frase', h: [220, 238], ic: '<circle cx="28" cy="28" r="14"/><path d="M38 38l14 14M22 24h12M22 30h8"/>' },
];
mountPage({ active: 'search.html', title: 'Módulos de pesquisa', perm: 'search:run', async render(el, user) {
  const write = can(user.role, 'evidence:write'), invs = write ? (await api('/investigations')).filter(i => i.status !== 'archived') : [], $ = s => el.querySelector(s), params = new URLSearchParams(location.search);
  let stats = await api('/stats'); const use = t => (stats.usage || {})[t] || 0, CATS = ['Todos', ...new Set(MODS.map(m => m.c))], icon = m => `<svg class="mod-ic" viewBox="0 0 64 64" aria-hidden="true">${m.ic}</svg>`;
  const catalog = () => {
    let cat = 'Todos', q = ''; const max = Math.max(1, ...MODS.map(m => use(m.t))), top = MODS.filter(m => use(m.t) > 0).sort((a, b) => use(b.t) - use(a.t)).slice(0, 3).map(m => m.t);
    el.innerHTML = `<h1>Módulos de pesquisa</h1><p class="crumb">Escolha um módulo para consultar fontes públicas. Use apenas em pesquisas autorizadas e legais.</p><div class="row"><label style="flex:1;min-width:220px">Buscar módulos<input id="ms" type="search" placeholder="Ex.: domínio, e-mail, telefone…"></label></div><div class="chips" role="group" aria-label="Filtrar por categoria">${CATS.map(c => `<button class="chip" data-c="${c}" aria-pressed="${c === 'Todos'}">${c}</button>`).join('')}</div><div id="mods"></div>`;
    const card = (m, badge) => `<button class="mod" data-m="${m.t}" style="--a:${m.h[0]};--b:${m.h[1]}"><span class="mod-banner">${icon(m)}<b>${m.b}</b></span><span class="mod-body"><strong>${m.t}${badge ? '<i class="tag">Mais usado</i>' : ''}</strong><span>${m.d}</span><small>${m.s}</small><span class="meter"><i style="width:${use(m.t) / max * 100}%"></i></span><small>${use(m.t)} consulta(s) realizada(s)</small></span></button>`;
    const draw = () => { const l = MODS.filter(m => (cat === 'Todos' || m.c === cat) && (!q || (m.t + m.d + m.s + m.c).toLowerCase().includes(q))), feat = !q && cat === 'Todos' ? l.filter(m => top.includes(m.t)) : [];
      $('#mods').innerHTML = (feat.length ? `<h2>Mais utilizados</h2><div class="mods">${feat.map(m => card(m, true)).join('')}</div><h2>Todos os módulos</h2>` : '') + (l.length ? `<div class="mods">${l.map(m => card(m, false)).join('')}</div>` : '<p class="empty">Nenhum módulo encontrado.</p>');
      el.querySelectorAll('[data-m]').forEach(b => b.onclick = () => openMod(b.dataset.m)); };
    $('#ms').oninput = e => { q = e.target.value.toLowerCase(); draw(); };
    el.querySelectorAll('[data-c]').forEach(b => b.onclick = () => { cat = b.dataset.c; el.querySelectorAll('[data-c]').forEach(x => x.setAttribute('aria-pressed', x === b)); draw(); });
    draw();
  };
  const openMod = t => {
    const m = MODS.find(x => x.t === t) || MODS[0];
    el.innerHTML = `<p><button class="btn ghost" id="bk">← Módulos</button></p><div class="hero mod-banner" style="--a:${m.h[0]};--b:${m.h[1]}">${icon(m)}<b>${m.b}</b></div><div class="card" style="margin-bottom:16px"><h2>${m.t}</h2><p>${m.d}</p>
    <form id="f" class="row"><label style="flex:1;min-width:220px">Consulta<input id="q" required maxlength="253" placeholder="${esc(m.ph)}"></label><label style="display:flex;flex-direction:row;align-items:center;font-weight:400"><input type="checkbox" id="e"> Busca exata</label>${invs.length ? `<label>Investigação de destino<select id="iv">${invs.map(i => `<option value="${esc(i.id)}">${esc(i.id)} · ${esc(i.name)}</option>`).join('')}</select></label>` : ''}<button class="btn">Buscar</button></form>${write && !invs.length ? '<p class="crumb">Para salvar resultados, <a href="new-investigation.html">crie uma investigação</a>.</p>' : ''}</div>
    <div id="res" aria-live="polite"></div><div class="card" style="margin-top:16px"><h2>Histórico desta sessão</h2><div id="h"></div></div>`;
    const hist = () => { $('#h').innerHTML = history.slice(0, 5).map(h => `<p>${esc(h)}</p>`).join('') || '<p class="empty">Nenhuma consulta ainda.</p>'; };
    hist(); $('#q').value = params.get('q') || ''; params.delete('q'); $('#q').focus();
    $('#bk').onclick = async () => { try { stats = await api('/stats'); } catch { } catalog(); };
    $('#f').onsubmit = async ev => {
      ev.preventDefault(); const res = $('#res'); res.innerHTML = '<div class="card skel"></div><p class="crumb">Consultando as fontes, isso pode levar alguns segundos…</p>';
      try {
        const r = await api('/search', { method: 'POST', body: { query: $('#q').value, type: m.t, exact: $('#e').checked } });
        history.unshift(`${m.t}: ${$('#q').value}`); hist();
        const auto = x => x.reliability !== 'Não avaliada', groups = new Map(); r.forEach((x, i) => { if (!groups.has(x.source)) groups.set(x.source, []); groups.get(x.source).push([x, i]); });
        res.innerHTML = (invs.length && r.some(auto) ? '<p><button class="btn" id="all">Salvar tudo o que foi encontrado como evidência</button></p>' : '') + [...groups].map(([src, its]) => `<section class="card" style="margin-bottom:12px"><h2>${esc(src)}</h2>${its.map(([x, i]) => `<div style="padding:8px 0;border-top:1px solid var(--line)"><b>${esc(x.title)}</b><p class="crumb" style="margin:2px 0">${esc(x.detail)}</p><p style="margin:2px 0">Confiabilidade: <span class="badge">${esc(x.reliability)}</span> · ${esc(x.checked)}${x.url ? ` · <a href="${esc(x.url)}" rel="noopener noreferrer" target="_blank">Abrir fonte</a>` : ''}</p>${invs.length && auto(x) ? `<div class="row" style="margin:6px 0 0"><button class="btn ghost" data-n="${i}">Adicionar à investigação</button><button class="btn ghost" data-e="${i}">Salvar como evidência</button></div>` : ''}</div>`).join('')}</section>`).join('');
        const iv = () => $('#iv').value, act = f => f().then(() => toast('Salvo.')).catch(e => toast(e.message, 'err'));
        res.querySelectorAll('[data-n]').forEach(b => b.onclick = () => { const x = r[b.dataset.n]; act(() => api(`/investigations/${iv()}/notes`, { method: 'POST', body: { text: `${x.source}: ${x.title}. ${x.detail} (verificado em ${x.checked})` } })); });
        res.querySelectorAll('[data-e]').forEach(b => b.onclick = () => { const x = r[b.dataset.e]; act(() => api('/evidences', { method: 'POST', body: { name: x.title.slice(0, 100), type: 'Consulta OSINT', origin: x.source, url: x.url.startsWith('https://') ? x.url : '', desc: x.detail, inv: iv(), sens: 'Interna', content: JSON.stringify(x, null, 2), authorized: true } })); });
        $('#all')?.addEventListener('click', () => act(() => { const f = r.filter(auto); return api('/evidences', { method: 'POST', body: { name: `Busca ${m.t}: ${$('#q').value}`.slice(0, 100), type: 'Consulta OSINT', origin: 'Busca automática', desc: `${f.length} resultado(s) de fontes automáticas`, inv: iv(), sens: 'Interna', content: JSON.stringify(f, null, 2), authorized: true } }); }));
      } catch (e) { res.innerHTML = ''; toast(e.message, 'err'); }
    };
  };
  params.get('m') || params.get('q') ? openMod(params.get('m') || 'Palavra-chave') : catalog();
} });

