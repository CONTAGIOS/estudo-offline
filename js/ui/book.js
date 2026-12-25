import * as store from '../store.js';
import { label } from '../chapters.js';
import { esc, top, loading } from './common.js';

export async function render(root, id) {
  root.innerHTML = loading();
  const b = await store.book(id);
  if (!b) { root.innerHTML = top('Apostila não encontrada') + '<div class="empty"><b>Essa apostila não está no celular</b>Importe o PDF em Ajustes.</div>'; return; }
  const r = await store.reading(id);
  const notes = await store.notes(id);
  const withNote = new Set(notes.filter(n => n.text.trim()).map(n => n.chapter));
  const items = await store.items(id);
  const perCh = new Map();
  for (const it of items) if (it.status === 'verificado') perCh.set(it.chapterK, (perCh.get(it.chapterK) || 0) + 1);
  root.dataset.accent = b.accent;
  let html = top(b.titulo, `${r.readChapters.length} de ${b.chapters.length} partes lidas`);
  if (b.chaptersFrom === 'blocos') html += `<p class="small mut">Não encontrei o Sumário neste PDF; as partes foram divididas em blocos de 5 páginas.</p>`;
  html += `<div class="card"><ul class="list">`;
  for (const c of b.chapters) {
    const done = r.readChapters.includes(c.k);
    const extra = [`p. ${c.start}${c.end > c.start ? '–' + c.end : ''}`];
    if (perCh.get(c.k)) extra.push(`${perCh.get(c.k)} itens de estudo`);
    if (withNote.has(c.k)) extra.push('📝 nota');
    html += `<li class="${done ? 'done' : ''}"><a href="#/ler/${id}/${c.start}"><span class="num" aria-hidden="true">${done ? '✓' : c.n ?? '•'}</span><span class="grow">${esc(label(c))}<br><span class="small mut">${esc(extra.join(' · '))}</span></span><span class="sr">${done ? 'lido' : ''}</span></a></li>`;
  }
  html += `</ul></div>`;
  root.innerHTML = html;
}
