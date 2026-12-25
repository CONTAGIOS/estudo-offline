import * as store from '../store.js';
import { chapterOf, label } from '../chapters.js';
import { snippet, soft } from '../text.js';
import { esc, top, loading } from './common.js';

const MAX = 50;

export async function render(root, params) {
  root.innerHTML = loading();
  const list = await store.books();
  const q = params.get('q') || '';
  const only = params.get('b') || '';
  let html = top('Buscar', 'Procura nas apostilas, sem diferenciar acentos', '');
  if (!list.length) { root.innerHTML = html + '<div class="empty"><b>Nada para buscar ainda</b>Importe os PDFs em Ajustes.</div>'; return; }
  html += `<form id="f" class="card" role="search">
    <label class="f" for="q" style="margin-top:0">Palavra ou frase</label>
    <input id="q" type="search" value="${esc(q)}" placeholder="ex.: corrente parasita" autocomplete="off" enterkeyhint="search">
    <label class="f" for="b">Onde</label>
    <select id="b"><option value="">Todas as apostilas</option>${list.map(b => `<option value="${b.id}" ${b.id === only ? 'selected' : ''}>${esc(b.titulo)}</option>`).join('')}</select>
    <button class="btn primary block" style="margin-top:12px">Buscar</button></form><div id="out"></div>`;
  root.innerHTML = html;
  root.querySelector('#f').onsubmit = e => {
    e.preventDefault();
    const nq = root.querySelector('#q').value.trim();
    const nb = root.querySelector('#b').value;
    location.hash = `#/buscar?${new URLSearchParams({ ...(nq ? { q: nq } : {}), ...(nb ? { b: nb } : {}) })}`;
  };
  if (!q) { root.querySelector('#q').focus(); return; }
  const term = soft(q);
  if (term.length < 2) { root.querySelector('#out').innerHTML = '<p class="mut">Digite pelo menos 2 letras.</p>'; return; }
  const results = [];
  let total = 0;
  for (const b of list) {
    if (only && b.id !== only) continue;
    const texts = await store.pagesText(b.id);
    texts.forEach((t, i) => {
      const flat = soft(t);
      let pos = flat.indexOf(term), count = 0;
      while (pos >= 0) { count++; pos = flat.indexOf(term, pos + term.length); }
      if (!count) return;
      total += count;
      if (results.length < MAX) results.push({ b, page: i + 1, count, snip: snippet(t, q), ch: chapterOf(b.chapters, i + 1) });
    });
  }
  const out = root.querySelector('#out');
  if (!results.length) { out.innerHTML = `<div class="empty"><b>Nada encontrado</b>Tente outra palavra ou só o começo dela.</div>`; return; }
  out.innerHTML = `<p class="mut small">${total} ocorrência${total > 1 ? 's' : ''} em ${results.length}${results.length === MAX ? '+' : ''} página${results.length > 1 ? 's' : ''}</p>
    <div class="card">${results.map(r => `<div class="res"><a href="#/ler/${r.b.id}/${r.page}?q=${encodeURIComponent(q)}&modo=texto">
      <div class="small mut">${esc(r.b.titulo)} · página ${r.page}${r.ch ? ' · ' + esc(label(r.ch)) : ''}${r.count > 1 ? ` · ${r.count}×` : ''}</div>
      <div>${r.snip ? esc(r.snip.before) + '<mark>' + esc(r.snip.match) + '</mark>' + esc(r.snip.after) : ''}</div></a></div>`).join('')}</div>`;
}
