import * as store from '../store.js';
import { label } from '../chapters.js';
import { esc, top, loading } from './common.js';

export async function render(root, id, params) {
  root.innerHTML = loading();
  const b = await store.book(id);
  if (!b) { location.hash = '#/'; return; }
  const k = Number(params.get('k') ?? NaN);
  root.dataset.accent = b.accent;
  if (!Number.isInteger(k)) {
    const all = await store.notes(id);
    const map = new Map(all.map(n => [n.chapter, n]));
    root.innerHTML = top('Anotações', b.titulo) + `<div class="card"><ul class="list">${b.chapters.map(c => {
      const n = map.get(c.k);
      const prev = n && n.text.trim() ? n.text.trim().slice(0, 80) : '';
      return `<li><a href="#/notas/${id}?k=${c.k}"><span class="num">${prev ? '📝' : c.n ?? '•'}</span><span class="grow">${esc(label(c))}${prev ? `<br><span class="small mut">${esc(prev)}${n.text.trim().length > 80 ? '…' : ''}</span>` : ''}</span></a></li>`;
    }).join('')}</ul></div>`;
    return;
  }
  const c = b.chapters.find(x => x.k === k) || b.chapters[0];
  const text = await store.note(id, c.k);
  root.innerHTML = top('Anotação', label(c), `#/notas/${id}`) + `
    <div class="card"><label class="f" for="t" style="margin-top:0">Suas anotações desta parte</label>
    <textarea id="t" class="notes" placeholder="Escreva aqui. Salva sozinho.">${esc(text)}</textarea>
    <div class="row" style="margin-top:8px"><span class="small mut grow" id="st" role="status">${text ? 'Salvo' : ''}</span><a class="btn" href="#/ler/${id}/${c.start}">Abrir a parte</a></div></div>`;
  const ta = root.querySelector('#t');
  const st = root.querySelector('#st');
  let timer = null, pending = false;
  const save = async () => { pending = false; await store.saveNote(id, c.k, ta.value); if (st.isConnected) st.textContent = 'Salvo ✓'; };
  ta.addEventListener('input', () => { pending = true; st.textContent = 'Digitando…'; clearTimeout(timer); timer = setTimeout(save, 1000); });
  const flush = () => { if (pending) { clearTimeout(timer); save(); } };
  window.addEventListener('hashchange', flush, { once: true });
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') flush(); });
}
