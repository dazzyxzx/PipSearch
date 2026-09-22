import { mountPage, esc } from '../ui.js';
import { api } from '../auth.js';
import { buildEvents } from '../events.js';
mountPage({ active: 'timeline.html', title: 'Linha do tempo', perm: 'investigation:read', async render(el) {
  const [invs, evs] = await Promise.all([api('/investigations'), api('/evidences')]), all = buildEvents(invs, evs), types = [...new Set(all.map(e => e.type))];
  el.innerHTML = `<h1>Linha do tempo</h1><div class="row"><label>Investigação<select id="i"><option value="">Todas</option>${invs.map(i => `<option value="${esc(i.id)}">${esc(i.id)} · ${esc(i.name)}</option>`).join('')}</select></label><label>Tipo de evento<select id="t"><option value="">Todos</option>${types.map(t => `<option>${esc(t)}</option>`).join('')}</select></label><label>De<input type="date" id="a"></label><label>Até<input type="date" id="b"></label></div><ol class="tl" id="l" aria-live="polite"></ol>`;
  const draw = () => { const v = s => el.querySelector(s).value, l = all.filter(e => (!v('#i') || e.inv === v('#i')) && (!v('#t') || e.type === v('#t')) && (!v('#a') || e.date >= v('#a')) && (!v('#b') || e.date <= v('#b')));
    el.querySelector('#l').innerHTML = l.map(e => `<li><time datetime="${esc(e.date)}"><b>${esc(e.date)}</b></time> <span class="badge">${esc(e.type)}</span>${e.conf ? ` <span class="badge ${e.conf[1]}" title="Derivada do status de validação da evidência">Confiança ${e.conf[0]}</span>` : ''}<h2 style="margin-top:6px">${esc(e.title)}</h2><p class="crumb">Fonte: ${esc(e.source)} · Autor: ${esc(e.author)} · Investigação ${esc(e.inv)}${e.tags.length ? ' · Tags: ' + e.tags.map(esc).join(', ') : ''}${e.evidence ? ' · Evidência ' + esc(e.evidence) : ''}</p></li>`).join('') || '<li class="empty">Nenhum evento neste filtro.</li>'; };
  el.querySelectorAll('select,input').forEach(i => i.oninput = draw); draw();
} });
