// Backup: gerar, validar e resumir. Sem acesso a banco nem tela.
export const BACKUP_FORMAT = 'estudo-offline/backup';
export const TABLES = ['books', 'items', 'srs', 'quizlog', 'notes', 'reading', 'meta'];

export function makeBackup(tables, appVersion, now = new Date()) {
  const dados = {};
  for (const t of TABLES) dados[t] = Array.isArray(tables[t]) ? tables[t] : [];
  return { formato: BACKUP_FORMAT, versao: 1, criadoEm: now.toISOString(), app: appVersion, dados };
}

const KEY_OF = {
  books: r => typeof r.id === 'string',
  items: r => typeof r.id === 'string' && typeof r.bookId === 'string',
  srs: r => typeof r.itemId === 'string' && typeof r.due === 'string' && Number.isInteger(r.level),
  quizlog: r => typeof r.bookId === 'string' && Number.isInteger(r.total),
  notes: r => typeof r.bookId === 'string' && Number.isInteger(r.chapter) && typeof r.text === 'string',
  reading: r => typeof r.bookId === 'string',
  meta: r => typeof r.key === 'string',
};

export function validateBackup(obj) {
  const errors = [];
  if (!obj || typeof obj !== 'object') return { ok: false, errors: ['arquivo não é um backup'] };
  if (obj.formato !== BACKUP_FORMAT) errors.push('não é um backup do Estudo Offline');
  if (obj.versao !== 1) errors.push('versão de backup não suportada');
  if (!obj.dados || typeof obj.dados !== 'object') errors.push('dados ausentes');
  if (errors.length) return { ok: false, errors };
  for (const t of TABLES) {
    const rows = obj.dados[t];
    if (!Array.isArray(rows)) { errors.push(`tabela ${t} ausente`); continue; }
    const bad = rows.findIndex(r => !r || typeof r !== 'object' || !KEY_OF[t](r));
    if (bad >= 0) errors.push(`tabela ${t}: registro ${bad + 1} inválido`);
  }
  return { ok: errors.length === 0, errors };
}

export function summarize(obj) {
  const d = obj.dados;
  return {
    criadoEm: obj.criadoEm,
    apostilas: d.books.map(b => b.titulo || b.id),
    itens: d.items.length,
    revisoes: d.srs.length,
    quizzes: d.quizlog.length,
    notas: d.notes.filter(n => n.text.trim()).length,
  };
}

export function fileName(now = new Date(), tag = '') {
  const p = n => String(n).padStart(2, '0');
  return `estudo-backup${tag ? '-' + tag : ''}-${now.getFullYear()}-${p(now.getMonth() + 1)}-${p(now.getDate())}.json`;
}
