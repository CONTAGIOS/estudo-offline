import * as store from '../store.js';
import { chapterOf, label } from '../chapters.js';
import * as tts from '../tts.js';
import { soft, norm } from '../text.js';
import { esc, loading, toast } from './common.js';
import { icon } from './icons.js';
import { tipHtml, wireTips } from './home.js';

let pdfMod = null;
const loadPdf = async () => (pdfMod ||= await import('../pdf.js'));

function highlight(text, q) {
  const safe = esc(text);
  if (!q) return safe;
  const plain = text;
  const flat = soft(plain.replace(/\s/g, ' '));
  const term = soft(q);
  if (flat.length !== plain.length || !term) return safe;
  let out = '', i = 0, j;
  while ((j = flat.indexOf(term, i)) >= 0) {
    out += esc(plain.slice(i, j)) + '<mark>' + esc(plain.slice(j, j + term.length)) + '</mark>';
    i = j + term.length;
  }
  return out + esc(plain.slice(i));
}

function cardForm(page, mode, selected) {
  return `<div class="card accent" id="mkcard" data-accent="violet" role="dialog" aria-labelledby="mk-t">
    <div class="row" style="margin-bottom:4px"><h2 id="mk-t" class="grow" style="margin:0">Criar cartão da página ${page}</h2><button class="ibtn" id="mk-x" aria-label="Fechar">✕</button></div>
    <p class="small mut" style="margin:0">O trecho precisa existir nesta página. Assim o cartão sempre mostra de onde veio.</p>
    <label class="f" for="mk-q">Pergunta (frente)</label><textarea id="mk-q" rows="2" placeholder="Ex.: Para que serve o relé auxiliar de partida?"></textarea>
    <label class="f" for="mk-a">Resposta (verso)</label><textarea id="mk-a" rows="2" placeholder="Com suas palavras, curta e direta."></textarea>
    <label class="f" for="mk-c">Trecho da página que comprova a resposta</label><textarea id="mk-c" rows="3" placeholder="${mode === 'texto' ? 'Selecione um trecho no texto acima e toque em Usar seleção, ou cole aqui.' : 'Toque em Texto (no topo) para selecionar um trecho, ou cole aqui.'}">${esc(selected || '')}</textarea>
    <div class="row" style="margin-top:8px"><span class="small grow" id="mk-st" role="status"></span>${mode === 'texto' ? '<button class="btn" id="mk-sel" type="button">Usar seleção</button>' : ''}</div>
    <button class="btn primary big" id="mk-save" style="margin-top:12px">${icon('cardplus')} Salvar cartão</button></div>`;
}

export async function render(root, id, page, params) {
  root.innerHTML = loading();
  const b = await store.book(id);
  if (!b) { location.hash = '#/'; return; }
  page = Math.min(Math.max(1, page), b.pages);
  const s = await store.settings();
  const texts = await store.pagesText(id);
  const ch = chapterOf(b.chapters, page);
  const r = await store.seePage(id, page);
  const q = params.get('q') || '';
  const mode = params.get('modo') || s.readMode;
  const isRead = ch && r.readChapters.includes(ch.k);
  root.dataset.accent = b.accent;
  const link = p => `#/ler/${id}/${p}${q ? '?q=' + encodeURIComponent(q) : ''}`;
  const showTip = !(await store.tipSeen('reader'));

  root.innerHTML = `
    <header class="reader-head">
      <div class="r1">
        <a class="ibtn" href="#/apostila/${id}" aria-label="Voltar para os capítulos">${icon('back')}</a>
        <div class="t"><b>${esc(b.titulo)}</b><span>${esc(ch ? label(ch) : '')}</span></div>
        <a class="ibtn" href="#/buscar?b=${id}" aria-label="Buscar na apostila">${icon('search')}</a>
      </div>
      <div class="r2">
        <a class="ibtn" href="${link(page - 1)}" aria-label="Página anterior" ${page <= 1 ? 'aria-disabled="true"' : ''}>${icon('prev')}</a>
        <div class="pg" aria-live="polite">Página ${page} de ${b.pages}</div>
        <a class="ibtn" href="${link(page + 1)}" aria-label="Próxima página" ${page >= b.pages ? 'aria-disabled="true"' : ''}>${icon('next')}</a>
        <button class="ibtn" id="mode" aria-pressed="${mode === 'texto'}" aria-label="${mode === 'texto' ? 'Ver a página original' : 'Ver só o texto, com letra maior'}">${icon(mode === 'texto' ? 'page' : 'text')}</button>
      </div>
    </header>
    ${showTip ? tipHtml('reader', 'Dica do leitor', 'Deslize para trocar de página. No modo Texto (botão ao lado da página) a letra fica maior e você pode selecionar um trecho para criar um cartão.') : ''}
    <div id="view">${mode === 'texto' ? `<div class="pagetext" id="ptext">${highlight(texts[page - 1] || '', q)}</div>` : `<div class="pagewrap"><canvas id="cv" aria-label="Página ${page} da apostila"></canvas></div>`}</div>
    <div id="formslot"></div>
    <div class="reader-tools">
      <button class="btn" id="speak">${icon('speaker')}Ouvir</button>
      <a class="btn" href="#/notas/${id}?k=${ch ? ch.k : 0}">${icon('note')}Anotar</a>
      <button class="btn mk" id="mkopen">${icon('cardplus')}Criar cartão</button>
      <button class="btn" id="readmark" aria-pressed="${isRead}">${icon('check')}${isRead ? 'Lido ✓' : 'Marcar lido'}</button>
    </div>`;
  wireTips(root);

  if (mode !== 'texto') {
    try {
      const m = await loadPdf();
      const blob = await store.pdfBlob(id);
      const doc = await m.openBook(id, blob);
      const cv = document.getElementById('cv');
      if (cv) await m.renderPage(doc, page, cv, Math.min((root.clientWidth || 390) - 40, 720));
    } catch (e) {
      console.error(e);
      const v = document.getElementById('view');
      if (v) v.innerHTML = `<div class="pagetext">${highlight(texts[page - 1] || '', q)}</div><p class="small mut">Não consegui desenhar a página; mostrando o texto.</p>`;
    }
  }

  document.getElementById('mode').onclick = async () => {
    const next = mode === 'texto' ? 'pagina' : 'texto';
    await store.saveSettings({ readMode: next });
    const p = new URLSearchParams(params); p.delete('modo');
    tts.stop();
    render(root, id, page, p);
  };

  // criar cartão a partir da página
  const pageNorm = norm(texts[page - 1] || '');
  const openForm = () => {
    const slot = document.getElementById('formslot');
    if (document.getElementById('mkcard')) { document.getElementById('mkcard').remove(); return; }
    const sel = mode === 'texto' ? String(window.getSelection() || '').trim() : '';
    slot.innerHTML = cardForm(page, mode, sel.length >= 25 ? sel.slice(0, 300) : '');
    const c = slot.querySelector('#mk-c'), st = slot.querySelector('#mk-st');
    const check = () => {
      const v = c.value.trim();
      if (!v) { st.textContent = ''; st.style.color = ''; return false; }
      const n = norm(v);
      const ok = v.length >= 25 && v.length <= 300 && n.length >= 20 && pageNorm.includes(n);
      st.textContent = ok ? '✓ Trecho encontrado nesta página' : v.length < 25 ? 'Trecho curto: use pelo menos 25 letras.' : v.length > 300 ? 'Trecho longo: no máximo 300 letras.' : '✗ Este trecho não está nesta página';
      st.style.color = ok ? 'var(--ok)' : 'var(--bad)';
      return ok;
    };
    c.addEventListener('input', check); check();
    const selBtn = slot.querySelector('#mk-sel');
    if (selBtn) selBtn.onclick = () => { const t = String(window.getSelection() || '').trim(); if (t) { c.value = t.slice(0, 300); check(); } else toast('Selecione um trecho no texto da página primeiro.'); };
    slot.querySelector('#mk-x').onclick = () => slot.innerHTML = '';
    slot.querySelector('#mk-save').onclick = async () => {
      try {
        const it = await store.addUserCard({ bookId: id, pagina: page, frente: slot.querySelector('#mk-q').value, verso: slot.querySelector('#mk-a').value, citacao: c.value });
        slot.innerHTML = '';
        toast(it.status === 'verificado' ? 'Cartão criado e verificado. Ele entra nas próximas revisões.' : 'Cartão salvo, mas não verificado: ' + it.motivo, it.status === 'verificado' ? 'ok' : 'bad', null, 5000);
      } catch (e) { toast(e.message, 'bad'); }
    };
    slot.querySelector('#mk-q').focus();
    slot.scrollIntoView({ block: 'start' });
  };
  document.getElementById('mkopen').onclick = openForm;

  const sp = document.getElementById('speak');
  let speaking = false;
  sp.onclick = async () => {
    if (speaking) { tts.stop(); return; }
    if (!tts.available()) { toast('Este navegador não tem leitura em voz alta.', 'bad'); return; }
    speaking = true;
    sp.innerHTML = icon('stop') + 'Parar';
    await tts.speak(texts[page - 1] || '', { rate: s.rate });
    speaking = false;
    if (sp.isConnected) sp.innerHTML = icon('speaker') + 'Ouvir';
  };

  document.getElementById('readmark').onclick = async () => {
    if (!ch) return;
    const now = await store.toggleChapterRead(id, ch.k);
    const el = document.getElementById('readmark');
    el.setAttribute('aria-pressed', now);
    el.innerHTML = icon('check') + (now ? 'Lido ✓' : 'Marcar lido');
    toast(now ? 'Parte marcada como lida.' : 'Marcação removida.', 'ok', null, 2000);
  };

  let x0 = null, y0 = null;
  const view = document.getElementById('view');
  view.addEventListener('touchstart', e => { x0 = e.touches[0].clientX; y0 = e.touches[0].clientY; }, { passive: true });
  view.addEventListener('touchend', e => {
    if (x0 == null) return;
    const dx = e.changedTouches[0].clientX - x0, dy = e.changedTouches[0].clientY - y0;
    if (Math.abs(dx) > 70 && Math.abs(dx) > Math.abs(dy) * 1.5 && !String(window.getSelection() || '')) {
      const p = page + (dx < 0 ? 1 : -1);
      if (p >= 1 && p <= b.pages) location.hash = link(p);
    }
    x0 = null;
  }, { passive: true });
}
