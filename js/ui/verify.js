import * as store from '../store.js';
import { label } from '../chapters.js';
import { esc, top, loading } from './common.js';

export async function render(root, id) {
  root.innerHTML = loading();
  const b = await store.book(id);
  const items = await store.items(id);
  const title = b ? b.titulo : id;
  if (b) root.dataset.accent = b.accent;
  const ok = items.filter(i => i.status === 'verificado');
  const bad = items.filter(i => i.status === 'nao_verificado');
  const wait = items.filter(i => i.status === 'aguardando');
  let html = top('Verificação', title, '#/ajustes') + `
    <div class="card accent"><div class="stats">
      <div class="stat"><b style="color:var(--ok)">${ok.length}</b><span>verificados</span></div>
      <div class="stat"><b style="color:var(--bad)">${bad.length}</b><span>não verificados</span></div>
      <div class="stat"><b style="color:var(--warn)">${wait.length}</b><span>aguardando PDF</span></div></div>
    <p class="small mut" style="margin:0">Verificado = a citação foi encontrada, palavra por palavra, na página indicada do seu PDF, e os números da resposta também estão nessa página. Só esses itens entram no estudo.</p></div>`;
  const group = (list, kind, titleTxt) => list.length ? `<div class="card"><h3>${titleTxt}</h3>${list.map(it => {
    const ch = b && it.chapterK != null ? b.chapters.find(c => c.k === it.chapterK) : null;
    return `<div class="res"><span class="pill ${kind}">${it.tipo === 'quiz' ? 'Quiz' : 'Flashcard'} · p. ${it.pagina}</span>${it.origem === 'usuario' ? ' <span class="pill ai">criado por você</span>' : ''} <span class="small mut">${esc(ch ? label(ch) : '')}</span>
      <div style="margin-top:6px"><b>${esc(it.tipo === 'quiz' ? it.pergunta : it.frente)}</b></div>
      ${it.motivo ? `<div class="small" style="color:var(--bad)">${esc(it.motivo)}</div>` : ''}
      <div class="cite">“${esc(it.citacao)}”</div>
      <div class="row">${b ? `<a class="small grow" href="#/ler/${id}/${it.pagina}?modo=texto">Conferir na página ${it.pagina} ›</a>` : ''}${it.origem === 'usuario' ? `<button class="btn ghost small" data-del="${esc(it.id)}">Apagar cartão</button>` : ''}</div></div>`;
  }).join('')}</div>` : '';
  html += group(bad, 'bad', 'Não verificados');
  html += group(wait, 'warn', 'Aguardando o PDF');
  html += `<details class="card"><summary><b>Ver os ${ok.length} verificados</b></summary>${group(ok, 'ok', '')}</details>`;
  root.innerHTML = html;
  root.querySelectorAll('[data-del]').forEach(x => x.onclick = async () => { await store.deleteItem(x.dataset.del); render(root, id); });
}
