// Operações do app sobre o banco: importar, verificar, estudar, anotar, backup.
import * as db from './db.js';
import { norm } from './text.js';
import { fromSummary, fallback, byNumber, chapterOf } from './chapters.js';
import { validatePack } from './pack.js';
import { verifyItem, STATUS } from './verify.js';
import { grade, today, stats } from './srs.js';
import { makeBackup, validateBackup, summarize, TABLES } from './backup.js';

export const APP_VERSION = '1.1.0';
const normCache = new Map();

export async function pagesNorm(bookId) {
  if (normCache.has(bookId)) return normCache.get(bookId);
  const rows = await db.getByBook('pages', bookId);
  if (!rows.length) return null;
  rows.sort((a, b) => a.page - b.page);
  const arr = rows.map(r => r.norm);
  normCache.set(bookId, arr);
  return arr;
}

export async function pagesText(bookId) {
  const rows = await db.getByBook('pages', bookId);
  rows.sort((a, b) => a.page - b.page);
  return rows.map(r => r.text);
}

export async function books() {
  const list = await db.getAll('books');
  const order = { autoeletrica: 0, ia: 1 };
  return list.sort((a, b) => (order[a.id] ?? 9) - (order[b.id] ?? 9) || a.titulo.localeCompare(b.titulo));
}

export const book = id => db.get('books', id);
export const pdfBlob = async id => (await db.get('pdfs', id))?.blob || null;

// ---------- Importar PDF ----------
export async function importPdf(file, { extract, sha256, identify }, onProgress) {
  const buffer = await file.arrayBuffer();
  if (new Uint8Array(buffer.slice(0, 5)).join(',') !== '37,80,68,70,45') throw new Error('O arquivo escolhido não é um PDF.');
  const hash = await sha256(buffer);
  const pages = await extract(buffer, onProgress);
  if (!pages.length) throw new Error('O PDF não tem páginas.');
  const textChars = pages.join('').replace(/\s/g, '').length;
  if (textChars < pages.length * 20) throw new Error('Este PDF parece ser só imagem (sem texto). A busca e a verificação não funcionariam.');
  const who = identify(pages);
  const existing = await db.get('books', who.id);
  const chapters = fromSummary(pages) || fallback(pages.length);
  const rec = {
    id: who.id,
    titulo: existing?.titulo || who.titulo,
    accent: who.accent,
    pages: pages.length,
    sha256: hash,
    chapters,
    chaptersFrom: fromSummary(pages) ? 'sumario' : 'blocos',
    fileName: file.name,
    importedAt: new Date().toISOString(),
  };
  await db.tx(['books', 'pdfs', 'pages'], 'readwrite', t => {
    t.objectStore('books').put(rec);
    t.objectStore('pdfs').put({ bookId: who.id, blob: new Blob([buffer], { type: 'application/pdf' }) });
    const ps = t.objectStore('pages');
    pages.forEach((text, i) => ps.put({ bookId: who.id, page: i + 1, text, norm: norm(text) }));
    // PDF novo com menos páginas que o anterior: apaga as páginas que sobraram
    for (let n = pages.length + 1; n <= (existing?.pages || 0); n++) ps.delete([who.id, n]);
  });
  normCache.delete(who.id);
  const v = await reverify(who.id);
  return { book: rec, replaced: !!existing, sameFile: existing?.sha256 === hash, verify: v };
}

// ---------- Pacote de estudo ----------
export async function importPack(obj) {
  const res = validatePack(obj);
  if (!res.ok) throw new Error('Pacote inválido: ' + res.errors.join('; '));
  const b = await db.get('books', res.book.id);
  const pn = b ? await pagesNorm(b.id) : null;
  const chapters = b?.chapters || [];
  const rows = res.items.map(it => {
    const ch = byNumber(chapters, it.capitulo);
    const v = pn ? verifyItem(it, pn) : { status: STATUS.WAIT, motivo: 'PDF da apostila ainda não importado' };
    return { ...it, chapterK: ch ? ch.k : null, status: v.status, motivo: v.motivo };
  });
  const old = await db.getByBook('items', res.book.id);
  const keep = new Set(rows.map(r => r.id));
  await db.tx(['items', 'meta'], 'readwrite', t => {
    const s = t.objectStore('items');
    for (const o of old) if (!keep.has(o.id) && o.origem !== 'usuario') s.delete(o.id);
    for (const r of rows) s.put(r);
    t.objectStore('meta').put({ key: 'pack:' + res.book.id, value: { titulo: res.book.titulo, sha256: res.book.sha256, importedAt: new Date().toISOString(), total: rows.length } });
  });
  return {
    bookId: res.book.id,
    titulo: res.book.titulo,
    total: rows.length,
    verificados: rows.filter(r => r.status === STATUS.OK).length,
    naoVerificados: rows.filter(r => r.status === STATUS.FAIL).length,
    aguardando: rows.filter(r => r.status === STATUS.WAIT).length,
    recusados: res.rejected,
    pdfFaltando: !b,
    hashDiferente: !!(b && res.book.sha256 && res.book.sha256 !== b.sha256),
  };
}

export async function reverify(bookId) {
  const items = await db.getByBook('items', bookId);
  if (!items.length) return { total: 0, verificados: 0 };
  const pn = await pagesNorm(bookId);
  const b = await db.get('books', bookId);
  const rows = items.map(it => {
    const v = verifyItem(it, pn);
    const ch = !b ? null : it.origem === 'usuario' ? chapterOf(b.chapters, it.pagina) : byNumber(b.chapters, it.capitulo);
    return { ...it, chapterK: ch ? ch.k : null, status: v.status, motivo: v.motivo };
  });
  await db.putMany('items', rows);
  return { total: rows.length, verificados: rows.filter(r => r.status === STATUS.OK).length };
}

export const items = bookId => db.getByBook('items', bookId);

export async function studyItems(bookId, tipo, chapterKs) {
  const all = await db.getByBook('items', bookId);
  return all
    .filter(i => i.tipo === tipo && i.status === STATUS.OK && (!chapterKs || chapterKs.includes(i.chapterK)))
    .sort((a, b) => (a.chapterK - b.chapterK) || a.id.localeCompare(b.id));
}

// ---------- Repetição espaçada ----------
export async function srsMap() {
  const all = await db.getAll('srs');
  return new Map(all.map(s => [s.itemId, s]));
}

export async function answerCard(itemId, rating) {
  const day = today();
  const prev = await db.get('srs', itemId);
  const next = grade(prev || null, rating, day, itemId);
  await db.put('srs', next);
  if (!prev) {
    const nt = await db.getMeta('newToday', { day, n: 0 });
    await db.setMeta('newToday', nt.day === day ? { day, n: nt.n + 1 } : { day, n: 1 });
  }
  return next;
}

export async function newDoneToday() {
  const nt = await db.getMeta('newToday', null);
  return nt && nt.day === today() ? nt.n : 0;
}

// ---------- Cartões criados pelo usuário ----------
export async function addUserCard({ bookId, pagina, frente, verso, citacao }) {
  const b = await db.get('books', bookId);
  if (!b) throw new Error('Apostila não encontrada.');
  const f = String(frente || '').trim(), v = String(verso || '').trim(), c = String(citacao || '').replace(/\s+/g, ' ').trim();
  if (!f || !v) throw new Error('Preencha a pergunta e a resposta.');
  if (c.length < 25) throw new Error('Copie um trecho da página com pelo menos 25 letras.');
  if (c.length > 300) throw new Error('O trecho pode ter no máximo 300 letras.');
  const ch = chapterOf(b.chapters, pagina);
  const item = { id: 'u-' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5), origem: 'usuario', bookId, tipo: 'flashcard', capitulo: ch && ch.n != null ? ch.n : -1, chapterK: ch ? ch.k : null, frente: f, verso: v, citacao: c, pagina };
  const pn = await pagesNorm(bookId);
  const r = verifyItem(item, pn);
  item.status = r.status; item.motivo = r.motivo;
  await db.put('items', item);
  return item;
}
export async function deleteItem(id) {
  await db.tx(['items', 'srs'], 'readwrite', t => { t.objectStore('items').delete(id); t.objectStore('srs').delete(id); });
}

// ---------- Progresso geral (domínio, não páginas abertas) ----------
export async function overview() {
  const list = await books();
  const states = await srsMap();
  const day = today();
  const per = [];
  let total = 0, dominados = 0, vencidos = 0, novos = 0;
  for (const b of list) {
    const cards = (await db.getByBook('items', b.id)).filter(i => i.status === STATUS.OK && i.tipo === 'flashcard');
    const st = stats(cards, states, day);
    per.push({ book: b, ...st });
    total += st.total; dominados += st.dominados; vencidos += st.vencidos; novos += st.novos;
  }
  return { per, total, dominados, vencidos, novos };
}

// ---------- Dicas (podem ser dispensadas) ----------
export async function tipSeen(key) { return !!(await db.getMeta('tip:' + key, false)); }
export async function dismissTip(key) { await db.setMeta('tip:' + key, true); }

// ---------- Quiz ----------
export async function logQuiz(bookId, total, correct, wrongIds) {
  await db.put('quizlog', { bookId, date: new Date().toISOString(), total, correct, wrong: wrongIds });
}
export async function quizHistory(bookId) {
  const r = await db.getByBook('quizlog', bookId);
  return r.sort((a, b) => (a.date < b.date ? 1 : -1));
}

// ---------- Leitura ----------
export async function reading(bookId) {
  return (await db.get('reading', bookId)) || { bookId, lastPage: 1, readChapters: [], pagesSeen: [] };
}
export async function seePage(bookId, page) {
  const r = await reading(bookId);
  r.lastPage = page;
  if (!r.pagesSeen.includes(page)) r.pagesSeen.push(page);
  await db.put('reading', r);
  return r;
}
export async function toggleChapterRead(bookId, k) {
  const r = await reading(bookId);
  const i = r.readChapters.indexOf(k);
  if (i >= 0) r.readChapters.splice(i, 1); else r.readChapters.push(k);
  await db.put('reading', r);
  return r.readChapters.includes(k);
}

// ---------- Anotações ----------
export async function note(bookId, chapter) {
  return (await db.get('notes', [bookId, chapter]))?.text || '';
}
export async function saveNote(bookId, chapter, text) {
  await db.put('notes', { bookId, chapter, text, updated: new Date().toISOString() });
}
export const notes = bookId => db.getByBook('notes', bookId);

// ---------- Ajustes ----------
export const DEFAULTS = { fontSize: 18, theme: 'auto', rate: 1, newPerDay: 20, readMode: 'pagina' };
export async function settings() {
  return { ...DEFAULTS, ...(await db.getMeta('settings', {})) };
}
export async function saveSettings(patch) {
  const s = { ...(await settings()), ...patch };
  await db.setMeta('settings', s);
  return s;
}

// ---------- Backup ----------
export async function exportBackup() {
  const tables = await db.dumpTables(TABLES);
  tables.meta = tables.meta.filter(m => m.key !== 'lastBackup');
  const b = makeBackup(tables, APP_VERSION);
  await db.setMeta('lastBackup', b.criadoEm);
  return b;
}

export async function readBackup(obj) {
  const v = validateBackup(obj);
  if (!v.ok) throw new Error('Backup inválido: ' + v.errors.join('; '));
  return summarize(obj);
}

export async function restoreBackup(obj) {
  const v = validateBackup(obj);
  if (!v.ok) throw new Error('Backup inválido: ' + v.errors.join('; '));
  // Mantém os PDFs e o texto das páginas já importados neste celular.
  const localBooks = await db.getAll('books');
  const dados = { ...obj.dados };
  const merged = new Map(dados.books.map(b => [b.id, b]));
  for (const lb of localBooks) merged.set(lb.id, { ...(merged.get(lb.id) || {}), ...lb });
  dados.books = [...merged.values()];
  const lb = await db.getMeta('lastBackup', null);
  await db.replaceAll(dados, TABLES);
  if (lb) await db.setMeta('lastBackup', lb);
  normCache.clear();
  const missing = [];
  for (const b of dados.books) {
    const hasPdf = await db.get('pdfs', b.id);
    if (hasPdf) await reverify(b.id); else missing.push(b.titulo || b.id);
  }
  return { missing };
}

export async function lastBackup() {
  return db.getMeta('lastBackup', null);
}

export async function storageInfo() {
  const out = { persisted: null, usage: null, quota: null };
  try {
    if (navigator.storage?.persisted) out.persisted = await navigator.storage.persisted();
    if (navigator.storage?.estimate) { const e = await navigator.storage.estimate(); out.usage = e.usage; out.quota = e.quota; }
  } catch (_) {}
  return out;
}

export async function askPersist() {
  try { return navigator.storage?.persist ? await navigator.storage.persist() : false; } catch (_) { return false; }
}

export async function wipeAll() {
  await db.wipe();
  normCache.clear();
}
