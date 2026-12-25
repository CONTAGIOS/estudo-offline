// Utilidades de tela: html seguro, faixa de avisos, topo, leitura de arquivos.
import { escapeHtml } from '../text.js';

export const esc = escapeHtml;
export const $ = (sel, root = document) => root.querySelector(sel);
export const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];

export function top(title, sub = '', back = '#/') {
  return `<div class="top">${back ? `<a class="back" href="${back}" aria-label="Voltar">‹</a>` : ''}<div class="grow"><h1>${esc(title)}</h1>${sub ? `<div class="mut small">${esc(sub)}</div>` : ''}</div></div>`;
}

let toastTimer = null;
export function toast(msg, kind = '', action = null, ms = 4500) {
  let el = document.getElementById('toast');
  if (el) el.remove();
  el = document.createElement('div');
  el.id = 'toast';
  el.className = 'toast ' + kind;
  if (!ms) el.dataset.sticky = '1';
  el.setAttribute('role', kind === 'bad' ? 'alert' : 'status');
  el.innerHTML = `<div class="grow">${esc(msg)}</div>`;
  if (action) {
    const b = document.createElement('button');
    b.className = 'btn';
    b.textContent = action.label;
    b.onclick = () => { el.remove(); action.run(); };
    el.append(b);
  }
  const x = document.createElement('button');
  x.className = 'btn ghost'; x.textContent = '✕'; x.setAttribute('aria-label', 'Fechar aviso');
  x.onclick = () => el.remove();
  el.append(x);
  document.body.append(el);
  clearTimeout(toastTimer);
  if (ms) toastTimer = setTimeout(() => el.remove(), ms);
}

export function pickFile(accept) {
  return new Promise(resolve => {
    const i = document.createElement('input');
    i.type = 'file'; i.accept = accept; i.style.display = 'none';
    i.onchange = () => { resolve(i.files && i.files[0] ? i.files[0] : null); i.remove(); };
    document.body.append(i);
    i.click();
  });
}

export async function readJson(file) {
  const text = await file.text();
  try { return JSON.parse(text); }
  catch (_) { throw new Error('O arquivo não é um JSON válido.'); }
}

export async function saveJson(obj, name) {
  const blob = new Blob([JSON.stringify(obj)], { type: 'application/json' });
  const file = new File([blob], name, { type: 'application/json' });
  if (navigator.canShare && navigator.canShare({ files: [file] })) {
    try { await navigator.share({ files: [file], title: name }); return 'shared'; }
    catch (e) { if (e && e.name === 'AbortError') return 'cancel'; }
  }
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = name;
  document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  return 'downloaded';
}

export const loading = () => '<div class="spinner" role="status" aria-label="Carregando"></div>';

export function fmtDate(iso) {
  if (!iso) return '—';
  const d = new Date(iso);
  return d.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric' });
}

export function shuffle(arr, rnd = Math.random) {
  const a = arr.slice();
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}

// Confirmação dentro da página (sem alert/confirm do navegador).
export function confirmBox(root, { title, text, ok = 'Confirmar', danger = false, typeWord = null }) {
  return new Promise(resolve => {
    const box = document.createElement('div');
    box.className = 'card accent';
    box.setAttribute('role', 'dialog');
    box.innerHTML = `<h3>${esc(title)}</h3><p class="mut">${esc(text)}</p>${typeWord ? `<label class="f" for="cw">Digite ${esc(typeWord)} para confirmar</label><input id="cw" type="text" autocomplete="off">` : ''}<div class="grid2" style="margin-top:12px"><button class="btn" data-a="no">Cancelar</button><button class="btn ${danger ? 'bad' : 'primary'}" data-a="yes">${esc(ok)}</button></div>`;
    root.prepend(box);
    box.scrollIntoView({ block: 'start', behavior: 'smooth' });
    const yes = box.querySelector('[data-a=yes]');
    if (typeWord) {
      yes.disabled = true;
      box.querySelector('#cw').addEventListener('input', e => { yes.disabled = e.target.value.trim().toUpperCase() !== typeWord; });
    }
    box.addEventListener('click', e => {
      const a = e.target.closest('[data-a]')?.dataset.a;
      if (!a) return;
      box.remove();
      resolve(a === 'yes');
    });
  });
}
