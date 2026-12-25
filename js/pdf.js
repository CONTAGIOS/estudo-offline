// Importação, extração de texto e renderização de PDF com o pdf.js local.
import * as pdfjs from '../vendor/pdfjs/pdf.min.mjs';

pdfjs.GlobalWorkerOptions.workerSrc = new URL('../vendor/pdfjs/pdf.worker.min.mjs', import.meta.url).href;

export async function sha256(buffer) {
  const h = await crypto.subtle.digest('SHA-256', buffer);
  return [...new Uint8Array(h)].map(b => b.toString(16).padStart(2, '0')).join('');
}

export async function extractPages(buffer, onProgress) {
  const task = pdfjs.getDocument({ data: new Uint8Array(buffer.slice(0)), isEvalSupported: false });
  const doc = await task.promise;
  const pages = [];
  for (let n = 1; n <= doc.numPages; n++) {
    const pg = await doc.getPage(n);
    const tc = await pg.getTextContent();
    pages.push(tc.items.map(i => i.str + (i.hasEOL ? '\n' : '')).join(''));
    pg.cleanup();
    if (onProgress) onProgress(n, doc.numPages);
  }
  await task.destroy();
  return pages;
}

// Documento aberto em memória para o leitor (um por vez).
let current = { bookId: null, doc: null, task: null };

export async function openBook(bookId, blob) {
  if (current.bookId === bookId && current.doc) return current.doc;
  if (current.task) { try { await current.task.destroy(); } catch (_) {} }
  const buf = await blob.arrayBuffer();
  const task = pdfjs.getDocument({ data: new Uint8Array(buf), isEvalSupported: false });
  const doc = await task.promise;
  current = { bookId, doc, task };
  return doc;
}

let renderTask = null;

export async function renderPage(doc, pageNumber, canvas, cssWidth) {
  if (renderTask) { try { renderTask.cancel(); } catch (_) {} }
  const page = await doc.getPage(pageNumber);
  const base = page.getViewport({ scale: 1 });
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const scale = (cssWidth / base.width) * dpr;
  const vp = page.getViewport({ scale });
  canvas.width = Math.floor(vp.width);
  canvas.height = Math.floor(vp.height);
  canvas.style.width = cssWidth + 'px';
  canvas.style.height = Math.floor(vp.height / dpr) + 'px';
  const ctx = canvas.getContext('2d');
  renderTask = page.render({ canvasContext: ctx, viewport: vp });
  try { await renderTask.promise; }
  catch (e) { if (e && e.name === 'RenderingCancelledException') return false; throw e; }
  finally { renderTask = null; }
  page.cleanup();
  return true;
}

// Identifica a apostila pelo texto da capa.
export function identify(pages) {
  const cover = (pages[0] || '') + ' ' + (pages[1] || '');
  const flat = cover.replace(/\s+/g, '');
  if (/Autoel[ée]trica/i.test(flat)) return { id: 'autoeletrica', titulo: 'Autoelétrica Profissional', accent: 'amber' };
  if (/THALVEXIQ/i.test(flat) || /Intelig[êe]nciaArtificial/i.test(flat)) return { id: 'ia', titulo: 'Inteligência Artificial', accent: 'violet' };
  const first = (pages[0] || '').split('\n').map(s => s.trim()).find(s => s.length > 3) || 'Apostila';
  const id = first.normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 30) || 'apostila';
  return { id, titulo: first.slice(0, 60), accent: 'teal' };
}
