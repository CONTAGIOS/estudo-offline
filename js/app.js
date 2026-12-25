// Inicialização, roteador por hash, tema e service worker.
import * as store from './store.js';
import { toast } from './ui/common.js';
import * as home from './ui/home.js';
import * as bookView from './ui/book.js';
import * as reader from './ui/reader.js';
import * as study from './ui/study.js';
import * as search from './ui/search.js';
import * as notesView from './ui/notes.js';
import * as verifyView from './ui/verify.js';
import * as settingsView from './ui/settings.js';
import { stop as stopSpeech } from './tts.js';

const root = document.getElementById('app');

const routes = [
  [/^#?\/?$/, () => home.render(root), 'inicio'],
  [/^#\/apostila\/([\w-]+)$/, m => bookView.render(root, m[1]), 'inicio'],
  [/^#\/ler\/([\w-]+)\/(\d+)(?:\?(.*))?$/, m => reader.render(root, m[1], Number(m[2]), new URLSearchParams(m[3] || '')), 'inicio'],
  [/^#\/estudar(?:\?(.*))?$/, m => study.renderPick(root, new URLSearchParams(m[1] || '')), 'estudar'],
  [/^#\/cards\/([\w-]+)(?:\?(.*))?$/, m => study.renderCards(root, m[1], new URLSearchParams(m[2] || '')), 'estudar'],
  [/^#\/quiz\/([\w-]+)(?:\?(.*))?$/, m => study.renderQuiz(root, m[1], new URLSearchParams(m[2] || '')), 'estudar'],
  [/^#\/buscar(?:\?(.*))?$/, m => search.render(root, new URLSearchParams(m[1] || '')), 'buscar'],
  [/^#\/notas\/([\w-]+)(?:\?(.*))?$/, m => notesView.render(root, m[1], new URLSearchParams(m[2] || '')), 'inicio'],
  [/^#\/verificacao\/([\w-]+)$/, m => verifyView.render(root, m[1]), 'ajustes'],
  [/^#\/ajustes$/, () => settingsView.render(root), 'ajustes'],
];

let busy = 0;
async function route() {
  stopSpeech();
  const t = document.getElementById('toast');
  if (t && !t.dataset.sticky) t.remove();
  const h = location.hash || '#/';
  const my = ++busy;
  delete root.dataset.accent;
  for (const [re, fn, tab] of routes) {
    const m = h.match(re);
    if (!m) continue;
    document.querySelectorAll('nav.tabs a').forEach(a => { if (a.dataset.tab === tab) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current'); });
    try {
      await fn(m);
      if (my === busy) { root.focus({ preventScroll: true }); window.scrollTo(0, 0); }
    } catch (e) {
      console.error(e);
      root.innerHTML = `<div class="card"><h2>Algo deu errado</h2><p class="mut">${String(e.message || e).replace(/</g, '&lt;')}</p><a class="btn primary" href="#/">Voltar ao início</a></div>`;
    }
    return;
  }
  location.hash = '#/';
}

export async function applySettings(s) {
  s = s || await store.settings();
  document.documentElement.dataset.theme = s.theme;
  document.documentElement.style.setProperty('--read', s.fontSize + 'px');
}

window.addEventListener('hashchange', route);

// Service worker: offline e aviso de nova versão.
if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost' || location.hostname === '127.0.0.1')) {
  navigator.serviceWorker.register('sw.js').then(reg => {
    const offer = w => toast('Nova versão pronta.', 'ok', { label: 'Atualizar', run: () => { window.__swUpdating = true; w.postMessage('skip'); } }, 0);
    if (reg.waiting && navigator.serviceWorker.controller) offer(reg.waiting);
    reg.addEventListener('updatefound', () => {
      const w = reg.installing;
      w && w.addEventListener('statechange', () => { if (w.state === 'installed' && navigator.serviceWorker.controller) offer(w); });
    });
  }).catch(() => {});
  let reloaded = false;
  navigator.serviceWorker.addEventListener('controllerchange', () => { if (reloaded) return; if (window.__swUpdating) { reloaded = true; location.reload(); } });
}

applySettings().then(route, route);
