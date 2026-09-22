import { mountPage, toast } from '../ui.js';
import { api } from '../auth.js';
import { PRIORITY } from '../mock-data/investigations.js';
mountPage({ active: 'investigations.html', title: 'Nova investigação', perm: 'investigation:write', render(el) {
  const f = (id, l, x = '') => `<label>${l}<input id="${id}" ${x}></label>`;
  el.innerHTML = `<h1>Nova investigação</h1><div class="note">Utilize esta plataforma apenas para pesquisas autorizadas, legais e baseadas em fontes públicas ou devidamente consentidas.</div>
  <form id="f" class="card" style="display:grid;gap:12px;max-width:640px">${f('name', 'Nome', 'required maxlength="100"')}<label>Descrição<textarea id="description" maxlength="1000"></textarea></label><label>Objetivo<textarea id="objective" maxlength="500"></textarea></label>
  ${f('type', 'Tipo de investigação', 'maxlength="40" placeholder="Ex.: Fraude, Domínio, Marca"')}<label>Prioridade<select id="priority">${Object.entries(PRIORITY).map(([k, v]) => `<option value="${k}" ${k === 'mid' ? 'selected' : ''}>${v}</option>`).join('')}</select></label>
  <label>Classificação de sensibilidade<select id="sensitivity"><option>Pública</option><option selected>Interna</option><option>Restrita</option></select></label>${f('tags', 'Tags (separadas por vírgula)')}${f('start', 'Data de início', 'type="date"')}${f('due', 'Prazo (opcional)', 'type="date"')}<label>Observações internas<textarea id="internal" maxlength="1000"></textarea></label>
  <label style="display:flex;flex-direction:row;gap:8px;font-weight:400"><input type="checkbox" id="authorized" required> Confirmo que o uso é autorizado e legítimo</label><p id="err" class="alert-err" role="alert" hidden></p><div class="row"><button class="btn" id="go">Criar investigação</button><a class="btn ghost" href="investigations.html">Cancelar</a></div></form>`;
  const $ = s => el.querySelector(s); $('#start').value = new Date().toISOString().slice(0, 10);
  $('#f').onsubmit = async e => { e.preventDefault(); $('#go').disabled = true; $('#err').hidden = true;
    try { const b = Object.fromEntries(['name', 'description', 'objective', 'type', 'priority', 'sensitivity', 'start', 'due', 'internal'].map(k => [k, $('#' + k).value])); b.tags = $('#tags').value.split(','); b.authorized = $('#authorized').checked;
      const i = await api('/investigations', { method: 'POST', body: b }); toast('Investigação criada.'); location.href = 'investigation.html?id=' + i.id; }
    catch (x) { $('#err').textContent = x.message; $('#err').hidden = false; $('#go').disabled = false; } };
} });
