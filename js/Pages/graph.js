// Grafo em SVG puro. Entidades e conexões automáticas vêm das evidências; as manuais ficam salvas na investigação.
import { mountPage, esc, toast, confirmModal } from '../ui.js';
import { api, can } from '../auth.js';
const TYPES = { inv: ['Investigação', '#2563eb'], person: ['Pessoa', '#3b82f6'], org: ['Organização', '#0891b2'], domain: ['Domínio', '#7c3aed'], email: ['E-mail', '#d97706'], phone: ['Telefone', '#db2777'], user: ['Usuário', '#0284c7'], ip: ['IP', '#64748b'], evidence: ['Evidência', '#16a34a'], source: ['Fonte', '#6b7280'] };
const MANUAL = ['person', 'org', 'domain', 'email', 'phone', 'user', 'ip'];
function auto(inv, evs) {
  const nodes = [{ id: 'inv:' + inv.id, type: 'inv', label: `${inv.id} · ${inv.name}`, note: inv.objective || inv.description || '' }], edges = [], seen = new Set([nodes[0].id]), add = n => { if (!seen.has(n.id)) { seen.add(n.id); nodes.push(n); } };
  evs.forEach(e => { add({ id: 'ev:' + e.id, type: 'evidence', label: `${e.id} ${e.name.slice(0, 22)}`, note: e.desc || e.type }); edges.push({ from: 'ev:' + e.id, to: 'inv:' + inv.id, label: 'integra', confirmed: true, auto: true });
    add({ id: 'src:' + e.origin, type: 'source', label: e.origin, note: 'Fonte de coleta' }); edges.push({ from: 'src:' + e.origin, to: 'ev:' + e.id, label: 'origem de', confirmed: true, auto: true });
    let h = ''; try { h = new URL(e.url).hostname; } catch { } if (h) { add({ id: 'dom:' + h, type: 'domain', label: h, note: 'Domínio citado na URL da fonte' }); edges.push({ from: 'ev:' + e.id, to: 'dom:' + h, label: 'cita', confirmed: true, auto: true }); } });
  return { nodes, edges };
}
mountPage({ active: 'graph.html', title: 'Grafo de conexões', perm: 'investigation:read', async render(el, user) {
  const write = can(user.role, 'investigation:write'), invs = await api('/investigations'), allEv = await api('/evidences');
  if (!invs.length) { el.innerHTML = '<h1>Grafo de conexões</h1><p class="empty">Crie uma investigação para montar o grafo.</p>'; return; }
  const $ = s => el.querySelector(s), hidden = new Set(); let inv, man, nodes, edges, pos, sel = null, k = 1, drag = null;
  el.innerHTML = `<h1>Grafo de conexões</h1><div class="row"><label>Investigação<select id="iv">${invs.map(i => `<option value="${esc(i.id)}">${esc(i.id)} · ${esc(i.name)}</option>`).join('')}</select></label>${Object.entries(TYPES).map(([t, [l, c]]) => `<label style="display:flex;flex-direction:row;gap:6px;align-items:center;font-weight:400"><input type="checkbox" data-t="${t}" checked><span aria-hidden="true" style="width:12px;height:12px;border-radius:50%;background:${c}"></span>${l}</label>`).join('')}<button class="btn ghost" id="zi" aria-label="Aproximar">+</button><button class="btn ghost" id="zo" aria-label="Afastar">−</button></div>
  <p class="crumb">Linha sólida: confirmada. Tracejada: possível e <b>não confirmada</b> (hipótese, não fato). Arraste os nós para reorganizar.</p><div class="split"><div class="card" style="padding:0"><svg id="g" viewBox="0 0 800 520" role="group" aria-label="Grafo de relacionamentos" style="width:100%;touch-action:none"></svg></div><aside class="card" id="d" aria-live="polite"></aside></div>`;
  const g = $('#g'), d = $('#d'), vis = n => !hidden.has(n.type), by = id => nodes.find(n => n.id === id);
  const rebuild = () => { const a = auto(inv, allEv.filter(e => e.inv === inv.id)); nodes = [...a.nodes, ...man.nodes.map(n => ({ ...n }))]; const ids = new Set(nodes.map(n => n.id)); edges = [...a.edges, ...man.edges].filter(e => ids.has(e.from) && ids.has(e.to));
    nodes.forEach((n, i) => { if (!pos[n.id]) { const t = 6.283 * (i - 1) / Math.max(1, nodes.length - 1); pos[n.id] = i === 0 ? { x: 400, y: 260 } : { x: 400 + 300 * Math.cos(t), y: 260 + 190 * Math.sin(t) }; } }); };
  const save = () => api('/investigations/' + inv.id, { method: 'PATCH', body: { graph: man } }).then(() => toast('Grafo salvo.')).catch(e => toast(e.message, 'err'));
  const draw = () => { const es = edges.filter(e => vis(by(e.from)) && vis(by(e.to))), P = id => pos[id];
    g.innerHTML = `<g id="w" transform="translate(400 260) scale(${k}) translate(-400 -260)">${es.map(e => { const a = P(e.from), b = P(e.to); return `<line x1="${a.x}" y1="${a.y}" x2="${b.x}" y2="${b.y}" stroke="${e.confirmed ? '#8fa3c7' : '#fbbf24'}" stroke-width="2" ${e.confirmed ? '' : 'stroke-dasharray="6 5"'}/><text x="${(a.x + b.x) / 2}" y="${(a.y + b.y) / 2 - 5}" font-size="10" text-anchor="middle">${esc(e.label)}${e.confirmed ? '' : ' (não confirmado)'}</text>`; }).join('')}${nodes.filter(vis).map(n => { const p = P(n.id); return `<g data-id="${esc(n.id)}" tabindex="0" role="button" aria-label="${esc(TYPES[n.type][0] + ': ' + n.label)}" style="cursor:grab"><circle cx="${p.x}" cy="${p.y}" r="20" fill="${TYPES[n.type][1]}" stroke="${n.id === sel ? '#f5a524' : '#5b7bb8'}" stroke-width="4"/><text x="${p.x}" y="${p.y + 4}" font-size="12" text-anchor="middle" pointer-events="none">${TYPES[n.type][0][0]}</text><text x="${p.x}" y="${p.y + 38}" font-size="11" text-anchor="middle" pointer-events="none">${esc(n.label)}</text></g>`; }).join('')}</g>`; };
  const panel = () => {
    let h = write ? `<h3>Nova entidade</h3><form id="nn" class="row"><label>Tipo<select id="nt">${MANUAL.map(t => `<option value="${t}">${TYPES[t][0]}</option>`).join('')}</select></label><label>Nome<input id="nl" required maxlength="80"></label><button class="btn ghost">Adicionar</button></form>` : '';
    if (!sel || !by(sel)) { d.innerHTML = '<p class="empty">Clique em um nó para ver os detalhes.</p>' + h; } else {
      const n = by(sel), rel = edges.filter(e => e.from === sel || e.to === sel), isM = sel.startsWith('m:');
      d.innerHTML = `<h2>${esc(n.label)}</h2><p><span class="badge">${TYPES[n.type][0]}</span></p><p>${esc(n.note || '')}</p><h3>Conexões</h3>${rel.map(e => `<p>${esc(e.label)}: ${esc(by(e.from === sel ? e.to : e.from).label)} <span class="badge ${e.confirmed ? 'ok' : 'warn'}">${e.confirmed ? 'Confirmada' : 'Não confirmada'}</span>${write && !e.auto ? ` <button class="btn ghost" data-rm="${edges.indexOf(e)}">Remover</button>` : ''}</p>`).join('') || '<p>Sem conexões.</p>'}
      ${write ? `<form id="af" class="row"><label>Conectar a<select id="to">${nodes.filter(x => x.id !== sel).map(x => `<option value="${esc(x.id)}">${esc(x.label)}</option>`).join('')}</select></label><label>Relação<input id="rl" required maxlength="40"></label><label style="display:flex;flex-direction:row;gap:6px;font-weight:400"><input type="checkbox" id="cf"> Confirmada</label><button class="btn">Adicionar</button></form>${isM ? '<p><button class="btn danger" id="dn">Remover entidade</button></p>' : ''}` : '<p class="crumb">Seu perfil só pode visualizar.</p>'}` + h;
    }
    d.querySelectorAll('[data-rm]').forEach(b => b.onclick = async () => { if (await confirmModal('Remover esta conexão?')) { man.edges.splice(man.edges.indexOf(edges[+b.dataset.rm]), 1); rebuild(); draw(); panel(); save(); } });
    const af = d.querySelector('#af'); if (af) af.onsubmit = e => { e.preventDefault(); man.edges.push({ from: sel, to: d.querySelector('#to').value, label: d.querySelector('#rl').value.trim(), confirmed: d.querySelector('#cf').checked }); rebuild(); draw(); panel(); save(); };
    const nn = d.querySelector('#nn'); if (nn) nn.onsubmit = e => { e.preventDefault(); const id = 'm:' + Date.now().toString(36); man.nodes.push({ id, type: d.querySelector('#nt').value, label: d.querySelector('#nl').value.trim(), note: '' }); sel = id; rebuild(); draw(); panel(); save(); };
    const dn = d.querySelector('#dn'); if (dn) dn.onclick = async () => { if (await confirmModal('Remover esta entidade e as conexões manuais dela?')) { man.nodes = man.nodes.filter(x => x.id !== sel); man.edges = man.edges.filter(e => e.from !== sel && e.to !== sel); sel = null; rebuild(); draw(); panel(); save(); } };
  };
  const load = async id => { inv = await api('/investigations/' + encodeURIComponent(id)); man = { nodes: [...((inv.graph || {}).nodes || [])], edges: [...((inv.graph || {}).edges || [])] }; pos = {}; sel = null; rebuild(); draw(); panel(); };
  const pick = id => { sel = id; draw(); panel(); g.querySelector(`[data-id="${CSS.escape(id)}"]`)?.focus(); };
  g.onpointerdown = e => { const t = e.target.closest('[data-id]'); if (t) { drag = t.dataset.id; g.setPointerCapture(e.pointerId); pick(drag); } };
  g.onpointermove = e => { if (!drag) return; const p = g.createSVGPoint(); p.x = e.clientX; p.y = e.clientY; const q = p.matrixTransform(g.querySelector('#w').getScreenCTM().inverse()); pos[drag] = { x: q.x, y: q.y }; draw(); };
  g.onpointerup = () => { drag = null; };
  g.onkeydown = e => { const t = e.target.closest?.('[data-id]'); if (t && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); pick(t.dataset.id); } };
  g.onwheel = e => { e.preventDefault(); k = Math.min(2.5, Math.max(.5, k + (e.deltaY < 0 ? .1 : -.1))); draw(); };
  $('#zi').onclick = () => { k = Math.min(2.5, k + .2); draw(); }; $('#zo').onclick = () => { k = Math.max(.5, k - .2); draw(); };
  el.querySelectorAll('[data-t]').forEach(c => c.onchange = () => { c.checked ? hidden.delete(c.dataset.t) : hidden.add(c.dataset.t); draw(); });
  $('#iv').onchange = e => load(e.target.value); const q = new URLSearchParams(location.search).get('id'); if (q && invs.some(i => i.id === q)) $('#iv').value = q; await load($('#iv').value);
} });
