// Monta a lista de capítulos a partir do Sumário do PDF.
// Cada capítulo: { k: índice, n: número impresso ou null, title, start, end }.
import { tidy } from './text.js';

export function fromSummary(pages) {
  const total = pages.length;
  let sp = -1;
  for (let i = 0; i < Math.min(4, total); i++) {
    if (/^\s*sum[aá]rio\b/i.test(pages[i])) { sp = i; break; }
  }
  if (sp < 0) return null;
  const lines = pages[sp].split(/\n/).map(l => l.trim()).filter(Boolean);
  const entries = [];
  let last = sp + 1;
  for (const line of lines) {
    const m = line.match(/^(?:(\d{1,3})\s+)?(.+?)\s+(\d{1,3})$/);
    if (!m) continue;
    const page = Number(m[3]);
    const title = tidy(m[2]);
    if (/sum[aá]rio/i.test(title)) continue;
    if (page <= sp + 1 || page > total || page < last) continue;
    entries.push({ n: m[1] ? Number(m[1]) : null, title, start: page });
    last = page;
  }
  if (entries.length < 2) return null;
  const chapters = [];
  if (entries[0].start > 1) chapters.push({ n: null, title: 'Capa e sumário', start: 1 });
  chapters.push(...entries);
  return chapters.map((c, k) => ({
    k,
    n: c.n,
    title: c.title,
    start: c.start,
    end: k + 1 < chapters.length ? Math.max(c.start, chapters[k + 1].start - 1) : total,
  }));
}

// Plano B: blocos de 5 páginas.
export function fallback(total, size = 5) {
  const out = [];
  for (let s = 1, k = 0; s <= total; s += size, k++) {
    const e = Math.min(total, s + size - 1);
    out.push({ k, n: null, title: `Páginas ${s} a ${e}`, start: s, end: e });
  }
  return out;
}

export function chapterOf(chapters, page) {
  return chapters.find(c => page >= c.start && page <= c.end) || null;
}

export function byNumber(chapters, n) {
  return chapters.find(c => c.n === n) || null;
}

export function label(c) {
  return c.n != null ? `${c.n}. ${c.title}` : c.title;
}
