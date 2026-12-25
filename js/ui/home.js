import * as store from '../store.js';
import { buildSession, today } from '../srs.js';
import { label, chapterOf } from '../chapters.js';
import { esc, loading } from './common.js';
import { icon } from './icons.js';

const BADGE = { autoeletrica: 'AE', ia: 'IA' };
const greet = () => { const h = new Date().getHours(); return h < 12 ? 'Bom dia' : h < 18 ? 'Boa tarde' : 'Boa noite'; };

export function tipHtml(key, title, text) {
  return `<div class="tip" data-tip="${key}"><span class="mascot" aria-hidden="true"></span><div class="grow"><b>${esc(title)}</b><p>${esc(text)}</p></div><button class="x" aria-label="Dispensar dica">✕</button></div>`;
}
export function wireTips(root) {
  root.querySelectorAll('.tip .x').forEach(b => b.onclick = async () => { const t = b.closest('.tip'); await store.dismissTip(t.dataset.tip); t.remove(); });
}

function onboarding() {
  return `<div class="card onb"><span class="mascot lg" aria-hidden="true"></span>
    <h1>Bem-vindo!</h1>
    <p class="mut" style="margin-top:6px">Estude suas apostilas no celular, mesmo sem internet. Sem cadastro.</p>
    <ol>
      <li><div><b>Importe o PDF</b><span>Em Ajustes, escolha o arquivo da apostila. Ele fica só no seu celular.</span></div></li>
      <li><div><b>Leia e crie cartões</b><span>No leitor, transforme um trecho da página em pergunta e resposta.</span></div></li>
      <li><div><b>Teste sua memória</b><span>Flashcards e quiz mostram de onde veio cada resposta, com a página.</span></div></li>
      <li><div><b>Revise no dia certo</b><span>O app traz cada cartão de volta em 1, 3, 7, 15 ou 30 dias. Errou? Ele volta amanhã.</span></div></li>
    </ol>
    <a class="btn primary big" href="#/ajustes">${icon('page')} Importar minha apostila</a></div>`;
}

export async function render(root) {
  root.innerHTML = loading();
  const list = await store.books();
  if (!list.length) { root.innerHTML = onboarding(); return; }

  const day = today();
  const states = await store.srsMap();
  const s = await store.settings();
  const newDone = await store.newDoneToday();
  const ov = await store.overview();
  const last = await store.lastBackup();

  // próximo passo: a apostila com mais cartões para hoje; senão, continuar a leitura
  let best = null;
  for (const b of list) {
    const cards = await store.studyItems(b.id, 'flashcard', null);
    const ses = buildSession(cards, states, day, s.newPerDay, newDone);
    const n = ses.due.length + ses.fresh.length;
    if (n && (!best || n > best.n)) best = { b, n, due: ses.due.length, fresh: ses.fresh.length };
  }
  const readings = await Promise.all(list.map(b => store.reading(b.id)));
  const lastRead = list.map((b, i) => ({ b, r: readings[i] })).sort((x, y) => (y.r.pagesSeen.length - x.r.pagesSeen.length))[0];

  let hero;
  if (best) {
    const parts = [best.due ? `${best.due} para revisar` : '', best.fresh ? `${best.fresh} novos` : ''].filter(Boolean).join(' e ');
    hero = `<div class="hero"><div class="kicker">Seu próximo passo</div><h2>Revisar ${best.n} cartões</h2><p>${esc(best.b.titulo)} · ${esc(parts)}. Leva poucos minutos.</p>
      <a class="btn big" href="#/cards/${best.b.id}">${icon('play')} Continuar estudando</a></div>`;
  } else {
    const b = lastRead.b, pg = lastRead.r.lastPage || 1, ch = chapterOf(b.chapters, pg);
    hero = `<div class="hero"><div class="kicker">Revisões em dia</div><h2>Continue a leitura</h2><p>${esc(b.titulo)} · página ${pg}${ch ? ' · ' + esc(label(ch)) : ''}</p>
      <a class="btn big" href="#/ler/${b.id}/${pg}">${icon('book')} Continuar lendo</a></div>`;
  }

  const pct = ov.total ? Math.round((ov.dominados / ov.total) * 100) : 0;
  let html = `<div class="top"><div class="grow"><h1>${greet()}!</h1><div class="mut small">O que vamos estudar agora?</div></div></div>`;
  html += hero;

  html += `<div class="card progress-card" aria-label="Progresso geral">
    <div class="ring" style="--p:${pct}" role="img" aria-label="${pct}% dominado"><b>${pct}%</b></div>
    <div class="grow"><b>${ov.dominados} de ${ov.total} cartões dominados</b>
    <div class="small mut">${ov.vencidos} revisões vencidas · ${ov.novos} cartões ainda não vistos</div>
    <div class="small mut">Dominado = acertou com intervalo de 15 dias ou mais.</div></div></div>`;

  if (!(await store.tipSeen('srs'))) html += tipHtml('srs', 'Por que revisar em dias diferentes?', 'Lembrar depois de um tempo fixa o conteúdo na memória. O app escolhe o dia certo de cada cartão para você.');
  const daysSince = last ? Math.floor((Date.now() - Date.parse(last)) / 864e5) : null;
  if (daysSince === null || daysSince >= 7) {
    html += `<div class="tip" style="background:var(--card);border-color:color-mix(in srgb,var(--warn) 45%,var(--line))"><div class="grow"><b>Faça um backup</b><p>${daysSince === null ? 'Você ainda não fez nenhum backup.' : `Último backup há ${daysSince} dias.`} Leva 10 segundos.</p></div><a class="btn" href="#/ajustes">Fazer</a></div>`;
  }

  html += `<div class="sec"><h2>Minhas apostilas</h2><a href="#/ajustes">+ Importar</a></div>`;
  for (let i = 0; i < list.length; i++) {
    const b = list[i], st = ov.per.find(p => p.book.id === b.id), r = readings[i];
    const dom = st && st.total ? Math.round((st.dominados / st.total) * 100) : 0;
    const read = Math.round((r.pagesSeen.length / b.pages) * 100);
    html += `<a class="mat" data-accent="${esc(b.accent)}" href="#/apostila/${b.id}" aria-label="${esc(b.titulo)}">
      <span class="badge">${esc(BADGE[b.id] || b.titulo.slice(0, 2).toUpperCase())}</span>
      <span class="grow"><b>${esc(b.titulo)}</b><span class="small mut">${st && st.total ? `${dom}% dominado · ${st.vencidos} para hoje` : 'Sem cartões ainda'} · leu ${read}%</span>
      <span class="bar" aria-hidden="true"><i style="width:${dom}%"></i></span></span><span class="chev" aria-hidden="true">›</span></a>`;
  }

  const first = (best && best.b) || list[0];
  html += `<div class="sec"><h2>Acesso rápido</h2></div><div class="quick">
    <a href="#/estudar?b=${first.id}">${icon('cards')}<b>Flashcards</b><span>Lembre a resposta antes de virar</span></a>
    <a href="#/quiz/${first.id}" class="ai">${icon('quiz')}<b>Quiz</b><span>10 perguntas com explicação</span></a></div>`;
  root.innerHTML = html;
  wireTips(root);
}
