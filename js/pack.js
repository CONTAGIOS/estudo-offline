// Validação da estrutura do pacote de estudo (trava 1).
export const PACK_FORMAT = 'estudo-offline/pacote';

const str = v => typeof v === 'string' && v.trim().length > 0;

export function validateItem(it, pages, chapterNumbers) {
  const errs = [];
  if (!it || typeof it !== 'object') return ['item inválido'];
  if (!str(it.id) || !/^[a-z0-9-]{3,40}$/.test(it.id)) errs.push('id inválido');
  if (it.tipo !== 'flashcard' && it.tipo !== 'quiz') errs.push('tipo deve ser flashcard ou quiz');
  if (!Number.isInteger(it.capitulo) || (chapterNumbers && !chapterNumbers.has(it.capitulo))) errs.push('capítulo inexistente');
  if (!Number.isInteger(it.pagina) || it.pagina < 1 || (pages && it.pagina > pages)) errs.push('página fora da apostila');
  if (!str(it.citacao)) errs.push('citação ausente');
  else {
    const len = it.citacao.trim().length;
    if (len < 25 || len > 300) errs.push('citação deve ter entre 25 e 300 caracteres');
  }
  if (it.tipo === 'flashcard') {
    if (!str(it.frente)) errs.push('frente ausente');
    if (!str(it.verso)) errs.push('verso ausente');
  }
  if (it.tipo === 'quiz') {
    if (!str(it.pergunta)) errs.push('pergunta ausente');
    if (!Array.isArray(it.opcoes) || it.opcoes.length !== 4 || !it.opcoes.every(str)) errs.push('quiz precisa de 4 opções');
    else if (new Set(it.opcoes.map(o => o.trim().toLowerCase())).size !== 4) errs.push('opções repetidas');
    if (!Number.isInteger(it.correta) || it.correta < 0 || it.correta > 3) errs.push('correta deve ser de 0 a 3');
    if (!str(it.explicacao)) errs.push('explicação ausente');
  }
  return errs;
}

export function validatePack(obj) {
  const errors = [];
  if (!obj || typeof obj !== 'object') return { ok: false, errors: ['arquivo não é um pacote'], items: [] };
  if (obj.formato !== PACK_FORMAT) errors.push('formato desconhecido');
  if (obj.versao !== 1) errors.push('versão de pacote não suportada');
  const b = obj.apostila || {};
  if (!str(b.id) || !/^[a-z0-9-]{2,40}$/.test(b.id)) errors.push('apostila.id inválido');
  if (!str(b.titulo)) errors.push('apostila.titulo ausente');
  if (!Number.isInteger(b.paginas) || b.paginas < 1) errors.push('apostila.paginas inválido');
  if (!Array.isArray(obj.capitulos) || !obj.capitulos.length) errors.push('capitulos ausente');
  if (!Array.isArray(obj.itens)) errors.push('itens ausente');
  if (errors.length) return { ok: false, errors, items: [] };

  const chapterNumbers = new Set(obj.capitulos.map(c => c.n));
  const seen = new Set();
  const items = [];
  const rejected = [];
  for (const it of obj.itens) {
    const e = validateItem(it, b.paginas, chapterNumbers);
    if (it && seen.has(it.id)) e.push('id repetido');
    if (e.length) { rejected.push({ id: it && it.id, errors: e }); continue; }
    seen.add(it.id);
    items.push({ ...it, bookId: b.id });
  }
  return {
    ok: true,
    errors: [],
    book: { id: b.id, titulo: b.titulo, paginas: b.paginas, sha256: b.sha256 || null },
    chapters: obj.capitulos,
    items,
    rejected,
  };
}
