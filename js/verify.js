// Verificação anti-invenção (travas 2 e 3).
// pagesNorm: array com o texto normalizado de cada página (índice 0 = página 1).
import { norm, numbers } from './text.js';

export const STATUS = { OK: 'verificado', FAIL: 'nao_verificado', WAIT: 'aguardando' };

function factualText(item) {
  if (item.tipo === 'flashcard') return [item.frente, item.verso].join(' ');
  return [item.pergunta, item.opcoes?.[item.correta], item.explicacao].join(' ');
}

export function verifyItem(item, pagesNorm) {
  if (!pagesNorm || !pagesNorm.length) return { status: STATUS.WAIT, motivo: 'PDF da apostila ainda não importado' };
  const q = norm(item.citacao);
  if (q.length < 20) return { status: STATUS.FAIL, motivo: 'Citação curta demais para conferir' };
  const page = pagesNorm[item.pagina - 1];
  if (page == null) return { status: STATUS.FAIL, motivo: `Página ${item.pagina} não existe no PDF` };
  if (!page.includes(q)) {
    const other = pagesNorm.findIndex(p => p.includes(q));
    if (other >= 0) return { status: STATUS.FAIL, motivo: `A citação está na página ${other + 1}, não na ${item.pagina}` };
    return { status: STATUS.FAIL, motivo: 'Citação não encontrada no PDF' };
  }
  const missing = numbers(factualText(item)).filter(n => !page.includes(n));
  if (missing.length) return { status: STATUS.FAIL, motivo: `Número não encontrado na página: ${missing.join(', ')}` };
  return { status: STATUS.OK, motivo: '' };
}

export function verifyAll(items, pagesNormByBook) {
  return items.map(it => ({ ...it, ...verifyItem(it, pagesNormByBook[it.bookId]) }));
}
