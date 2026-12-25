// Normalização de texto usada na busca e na verificação dos cartões.
// Tira acentos, passa para minúsculas e remove tudo que não é letra ou número.
export function norm(s) {
  return String(s || '')
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '');
}

// Versão "legível" para busca: sem acentos, minúscula, espaços únicos.
export function soft(s) {
  return String(s || '')
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

// Números presentes num texto, já normalizados (sem pontos e vírgulas).
export function numbers(s) {
  const out = [];
  const re = /\d+(?:[.,]\d+)*/g;
  let m;
  while ((m = re.exec(String(s || '')))) out.push(m[0].replace(/[.,]/g, ''));
  return [...new Set(out)];
}

// Junta letras espaçadas de títulos ("P A R T E" -> "PARTE") para exibição.
export function tidy(s) {
  return String(s || '')
    .replace(/\b(?:[A-ZÀ-Ý] ){2,}[A-ZÀ-Ý]\b/g, m => m.replace(/ /g, ''))
    .replace(/[ \t]+/g, ' ')
    .trim();
}

// Trecho de texto em volta do termo buscado (busca sem acento e sem maiúscula).
export function snippet(text, term, radius = 60) {
  const t = String(text || '').replace(/\s+/g, ' ').trim();
  const s = soft(t);
  const q = soft(term);
  if (!q) return '';
  const i = s.indexOf(q);
  if (i < 0) return '';
  const a = Math.max(0, i - radius);
  const b = Math.min(t.length, i + q.length + radius);
  return { before: (a > 0 ? '…' : '') + t.slice(a, i), match: t.slice(i, i + q.length), after: t.slice(i + q.length, b) + (b < t.length ? '…' : '') };
}

export function escapeHtml(s) {
  return String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}
