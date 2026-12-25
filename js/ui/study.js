import * as store from '../store.js';
import { buildSession, stats, today } from '../srs.js';
import { label } from '../chapters.js';
import { esc, top, loading, shuffle, toast } from './common.js';
import { icon } from './icons.js';
import { RATING } from '../srs.js';

const chParam = params => {
  const c = params.get('c');
  return c ? c.split(',').map(Number).filter(n => Number.isInteger(n)) : null;
};

// ---------- Escolha do que estudar ----------
export async function renderPick(root, params) {
  root.innerHTML = loading();
  const list = await store.books();
  if (!list.length) { root.innerHTML = top('Estudar', '', '') + '<div class="empty"><b>Nenhuma apostila ainda</b>Importe os PDFs em Ajustes.</div><a class="btn primary block" href="#/ajustes">Ir para Ajustes</a>'; return; }
  const bid = params.get('b') && list.some(b => b.id === params.get('b')) ? params.get('b') : list[0].id;
  const b = list.find(x => x.id === bid);
  const all = (await store.items(bid)).filter(i => i.status === 'verificado');
  const states = await store.srsMap();
  const day = today();
  const chosen = chParam(params);
  root.dataset.accent = b.accent;

  let html = top('Estudar', 'Só entram cartões conferidos com o PDF', '');
  if (list.length > 1) {
    html += `<div class="grid2" style="margin-bottom:16px">${list.map(x => `<a class="btn ${x.id === bid ? 'primary' : ''}" data-accent="${esc(x.accent)}" href="#/estudar?b=${x.id}">${esc(x.titulo)}</a>`).join('')}</div>`;
  }
  if (!all.length) {
    const any = (await store.items(bid)).length;
    html += `<div class="card"><div class="empty"><b>${any ? 'Nenhum item verificado' : 'Sem pacote de estudo'}</b>${any ? 'Os itens desta apostila não passaram na verificação. Veja o motivo em Ajustes → Verificação.' : 'Importe o pacote de estudo desta apostila em Ajustes.'}</div><a class="btn block" href="#/ajustes">Ir para Ajustes</a></div>`;
    root.innerHTML = html;
    return;
  }
  const chs = b.chapters.filter(c => all.some(i => i.chapterK === c.k));
  const sel = new Set(chosen || chs.map(c => c.k));
  const cards = all.filter(i => i.tipo === 'flashcard' && sel.has(i.chapterK));
  const quiz = all.filter(i => i.tipo === 'quiz' && sel.has(i.chapterK));
  const st = stats(cards, states, day);
  const ses = buildSession(cards, states, day, (await store.settings()).newPerDay, await store.newDoneToday());

  html += `<div class="card accent"><div class="stats">
      <div class="stat"><b>${ses.due.length}</b><span>para revisar</span></div>
      <div class="stat"><b>${ses.fresh.length}</b><span>novos hoje</span></div>
      <div class="stat"><b>${st.dominados}</b><span>dominados</span></div></div>
    <div class="grid2">
      <button class="btn primary" id="goCards" ${ses.due.length + ses.fresh.length ? '' : 'disabled'}>${icon('cards')} Flashcards</button>
      <button class="btn" id="goQuiz" ${quiz.length ? '' : 'disabled'}>${icon('quiz')} Quiz (${Math.min(10, quiz.length)})</button>
    </div>
    ${ses.due.length + ses.fresh.length ? '' : `<p class="small mut" style="margin:12px 0 0">Tudo em dia nestas partes. Volte amanhã ou escolha outras partes.</p>`}
  </div>
  <div class="card"><div class="row" style="margin-bottom:8px"><h3 class="grow" style="margin:0">Partes</h3><button class="btn ghost small" id="all">Todas</button><button class="btn ghost small" id="none">Nenhuma</button></div>
  ${chs.map(c => {
    const n = all.filter(i => i.chapterK === c.k).length;
    return `<label class="check"><input type="checkbox" value="${c.k}" ${sel.has(c.k) ? 'checked' : ''}><span class="grow">${esc(label(c))} <span class="small mut">· ${n}</span></span></label>`;
  }).join('')}</div>`;
  root.innerHTML = html;

  const go = ks => { location.hash = `#/estudar?b=${bid}${ks.length === chs.length ? '' : '&c=' + (ks.length ? ks.join(',') : '-1')}`; };
  root.querySelectorAll('input[type=checkbox]').forEach(cb => cb.addEventListener('change', () => go([...root.querySelectorAll('input[type=checkbox]:checked')].map(x => Number(x.value)))));
  root.querySelector('#all').onclick = () => go(chs.map(c => c.k));
  root.querySelector('#none').onclick = () => go([]);
  const cq = chosen ? '&c=' + [...sel].join(',') : '';
  root.querySelector('#goCards').onclick = () => { location.hash = `#/cards/${bid}?${cq.slice(1)}`; };
  root.querySelector('#goQuiz').onclick = () => { location.hash = `#/quiz/${bid}?${cq.slice(1)}`; };
}

// ---------- utilidades da sessão ----------
const fmtTime = ms => { const m = Math.floor(ms / 60000), s = Math.round((ms % 60000) / 1000); return m ? `${m} min ${s}s` : `${s}s`; };
const chName = (b, k) => { const c = b.chapters.find(x => x.k === k); return c ? label(c) : 'Sem capítulo'; };
function topicsHtml(b, per) {
  const rows = [...per.entries()].map(([k, v]) => ({ k, ...v, pct: v.ok / (v.ok + v.no) })).sort((a, c) => a.pct - c.pct);
  if (!rows.length) return '';
  const weak = rows.filter(r => r.no > 0), strong = rows.filter(r => r.no === 0);
  let h = '';
  if (weak.length) h += `<div class="card"><h3>Precisa revisar</h3>${weak.map(r => `<div class="topic"><span class="pill bad">${r.no} erro${r.no > 1 ? 's' : ''}</span><span class="grow small">${esc(chName(b, r.k))}</span></div>`).join('')}</div>`;
  if (strong.length) h += `<div class="card"><h3>Melhor desempenho</h3>${strong.map(r => `<div class="topic"><span class="pill ok">${r.ok} acerto${r.ok > 1 ? 's' : ''}</span><span class="grow small">${esc(chName(b, r.k))}</span></div>`).join('')}</div>`;
  return h;
}
const citeHtml = (bid, it) => `<div class="cite">“${esc(it.citacao)}”<div class="src"><span>${icon('shield')} Conferido no PDF · página ${it.pagina}</span><a href="#/ler/${bid}/${it.pagina}?modo=texto">Abrir no PDF ›</a></div></div>`;

// ---------- Flashcards ----------
export async function renderCards(root, bid, params) {
  root.innerHTML = loading();
  const b = await store.book(bid);
  if (!b) { location.hash = '#/estudar'; return; }
  const ks = chParam(params);
  const cards = await store.studyItems(bid, 'flashcard', ks);
  const states = await store.srsMap();
  const s = await store.settings();
  const ses = buildSession(cards, states, today(), s.newPerDay, await store.newDoneToday());
  const queue = [...ses.due, ...ses.fresh].map(it => ({ it, retry: false }));
  const total = queue.length;
  const t0 = Date.now();
  let done = 0;
  const count = [0, 0, 0, 0];
  const per = new Map();
  const wrong = [];
  root.dataset.accent = b.accent;
  const back = `#/estudar?b=${bid}${ks ? '&c=' + ks.join(',') : ''}`;

  if (!queue.length) { root.innerHTML = top('Flashcards', b.titulo, back) + `<div class="card"><div class="empty"><span class="mascot lg" aria-hidden="true"></span><b>Tudo em dia!</b>Nenhum cartão para hoje nestas partes. Volte amanhã ou escolha outras partes.</div></div>`; return; }

  const header = retry => top('Flashcards', `${Math.min(done + 1, total)} de ${total}${retry ? ' · repetindo os errados' : ''}`, back) + `<div class="bar" style="margin-bottom:16px" role="progressbar" aria-valuenow="${done}" aria-valuemax="${total}" aria-label="Progresso da sessão"><i style="width:${Math.round((done / total) * 100)}%"></i></div>`;

  const show = () => {
    if (!queue.length) return finish();
    const { it, retry } = queue[0];
    const meta = `<div class="meta"><span class="pill">${esc(chName(b, it.chapterK))}</span>${it.origem === 'usuario' ? '<span class="pill ai">criado por você</span>' : ''}</div>`;
    root.innerHTML = header(retry) + `${meta}
      <div class="card accent flash" id="front" role="button" tabindex="0" aria-label="Mostrar resposta"><div class="q">${esc(it.frente)}</div><div class="hint">${icon('brain')} Pense na resposta e toque para conferir</div></div>`;
    const reveal = () => {
      root.innerHTML = header(retry) + `${meta}
        <div class="card accent">
          <p class="mut small" style="margin-bottom:6px">${esc(it.frente)}</p>
          <div class="answer">${esc(it.verso)}</div>
          ${citeHtml(bid, it)}
        </div>
        <p class="small mut" style="text-align:center;margin:0 0 8px">Como foi lembrar?</p>
        <div class="rate">
          <button class="btn r0" data-r="0">Errei<small>amanhã</small></button>
          <button class="btn r1" data-r="1">Difícil<small>${retry ? '—' : 'mantém'}</small></button>
          <button class="btn r2" data-r="2">Bom<small>${retry ? '—' : 'avança'}</small></button>
          <button class="btn r3" data-r="3">Fácil<small>${retry ? '—' : 'pula 1'}</small></button>
        </div>
        ${retry ? '<p class="small mut" style="margin-top:8px">Repetição da sessão: não muda a data da próxima revisão.</p>' : ''}`;
      root.querySelectorAll('.rate .btn').forEach(x => x.onclick = () => grade(Number(x.dataset.r)));
    };
    const front = root.querySelector('#front');
    front.onclick = reveal;
    front.onkeydown = e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); reveal(); } };
  };

  const grade = async rating => {
    const cur = queue.shift();
    if (!cur.retry) {
      await store.answerCard(cur.it.id, rating);
      done++;
      count[rating]++;
      const p = per.get(cur.it.chapterK) || { ok: 0, no: 0 };
      if (rating === RATING.ERREI) { p.no++; wrong.push(cur.it); } else p.ok++;
      per.set(cur.it.chapterK, p);
    }
    if (rating === RATING.ERREI) queue.push({ it: cur.it, retry: true });
    show();
  };

  const finish = () => {
    const right = total - count[0];
    const pct = total ? Math.round((right / total) * 100) : 0;
    root.innerHTML = top('Sessão concluída', b.titulo, back) + `
      <div class="card accent"><div class="result"><div class="ring" style="--p:${pct}" role="img" aria-label="${pct}% lembrados"><b>${pct}%</b></div>
        <div class="grow"><h2 style="margin:0">${pct >= 80 ? 'Ótima memória!' : pct >= 50 ? 'Bom treino!' : 'Treino que vale ouro.'}</h2><p class="small mut" style="margin:4px 0 0">${pct >= 50 ? 'Os cartões que você lembrou voltam mais tarde.' : 'Errar agora é o que faz lembrar na prova. Os errados voltam amanhã.'}</p></div></div>
        <div class="kv"><div><b style="color:var(--ok)">${right}</b><span>lembrou</span></div><div><b style="color:var(--bad)">${count[0]}</b><span>errou</span></div><div><b>${fmtTime(Date.now() - t0)}</b><span>de estudo</span></div></div>
        <p class="small mut" style="margin:12px 0 0">Fácil ${count[3]} · Bom ${count[2]} · Difícil ${count[1]} · Errei ${count[0]}</p></div>
      ${topicsHtml(b, per)}
      ${wrong.length ? `<div class="card"><h3>Revise os que errou</h3>${wrong.map(w => `<div class="res"><a href="#/ler/${bid}/${w.pagina}?modo=texto"><b>${esc(w.frente)}</b><br><span class="small">${esc(w.verso)}</span><br><span class="small mut">Abrir página ${w.pagina} ›</span></a></div>`).join('')}</div>` : ''}
      <div class="grid2"><a class="btn" href="#/">Encerrar</a><a class="btn primary" href="#/quiz/${bid}${ks ? '?c=' + ks.join(',') : ''}">${icon('quiz')} Fazer um quiz</a></div>`;
  };
  show();
}

// ---------- Quiz ----------
export async function renderQuiz(root, bid, params) {
  root.innerHTML = loading();
  const b = await store.book(bid);
  if (!b) { location.hash = '#/estudar'; return; }
  const ks = chParam(params);
  const pool = await store.studyItems(bid, 'quiz', ks);
  const back = `#/estudar?b=${bid}${ks ? '&c=' + ks.join(',') : ''}`;
  root.dataset.accent = b.accent;
  if (!pool.length) { root.innerHTML = top('Quiz', b.titulo, back) + '<div class="card"><div class="empty"><b>Sem perguntas verificadas</b>Escolha outras partes.</div></div>'; return; }
  const qs = shuffle(pool).slice(0, 10).map(it => {
    const order = shuffle([0, 1, 2, 3]);
    return { it, order, right: order.indexOf(it.correta) };
  });
  const t0 = Date.now();
  let i = 0, correct = 0, sel = null;
  const wrongs = [];
  const per = new Map();

  const show = () => {
    if (i >= qs.length) return finish();
    sel = null;
    const { it, order } = qs[i];
    root.innerHTML = top('Quiz', `Pergunta ${i + 1} de ${qs.length}`, back) + `
      <div class="bar" style="margin-bottom:16px" role="progressbar" aria-valuenow="${i}" aria-valuemax="${qs.length}" aria-label="Progresso do quiz"><i style="width:${Math.round((i / qs.length) * 100)}%"></i></div>
      <div class="meta"><span class="pill">${esc(chName(b, it.chapterK))}</span></div>
      <div class="card accent"><div class="qtext">${esc(it.pergunta)}</div></div>
      <div id="opts" role="radiogroup" aria-label="Alternativas">${order.map((o, j) => `<button class="opt" role="radio" aria-checked="false" data-j="${j}"><span class="l">${'ABCD'[j]}</span><span>${esc(it.opcoes[o])}</span></button>`).join('')}</div>
      <div id="fb"><button class="btn primary big" id="confirm" disabled>Responder</button></div>`;
    root.querySelectorAll('.opt').forEach(btn => btn.onclick = () => {
      sel = Number(btn.dataset.j);
      root.querySelectorAll('.opt').forEach(o => { const on = Number(o.dataset.j) === sel; o.classList.toggle('sel', on); o.setAttribute('aria-checked', on); });
      root.querySelector('#confirm').disabled = false;
    });
    root.querySelector('#confirm').onclick = () => { if (sel != null) answer(sel); };
  };

  const answer = j => {
    const q = qs[i];
    const ok = j === q.right;
    const p = per.get(q.it.chapterK) || { ok: 0, no: 0 };
    if (ok) { correct++; p.ok++; } else { wrongs.push(q.it); p.no++; }
    per.set(q.it.chapterK, p);
    root.querySelectorAll('.opt').forEach(btn => {
      const k = Number(btn.dataset.j);
      btn.disabled = true;
      btn.classList.remove('sel');
      if (k === q.right) btn.classList.add('right');
      else if (k === j) btn.classList.add('wrong');
    });
    root.querySelector('#fb').innerHTML = `
      <div class="feedback ${ok ? 'good' : 'miss'}" role="status"><div class="head">${ok ? '✓ Isso mesmo!' : '✗ Ainda não. A certa é a ' + 'ABCD'[q.right] + '.'}</div>
      <p style="margin:0">${esc(q.it.explicacao)}</p>${citeHtml(bid, q.it)}</div>
      <button class="btn primary big" id="next">${i + 1 < qs.length ? 'Próxima pergunta' : 'Ver resultado'}</button>`;
    const nx = root.querySelector('#next');
    nx.onclick = () => { i++; show(); };
    nx.focus({ preventScroll: true });
    root.querySelector('#fb').scrollIntoView({ block: 'center' });
  };

  const finish = async () => {
    await store.logQuiz(bid, qs.length, correct, wrongs.map(w => w.id));
    const pct = Math.round((correct / qs.length) * 100);
    root.innerHTML = top('Resultado do quiz', b.titulo, back) + `
      <div class="card accent"><div class="result"><div class="ring" style="--p:${pct}" role="img" aria-label="${pct}% de acertos"><b>${pct}%</b></div>
        <div class="grow"><h2 style="margin:0">${correct} de ${qs.length} certas</h2><p class="small mut" style="margin:4px 0 0">${pct >= 70 ? 'Você domina bem estas partes.' : 'Veja abaixo o que revisar. Errar aqui ajuda a lembrar depois.'}</p></div></div>
        <div class="kv"><div><b style="color:var(--ok)">${correct}</b><span>certas</span></div><div><b style="color:var(--bad)">${qs.length - correct}</b><span>erradas</span></div><div><b>${fmtTime(Date.now() - t0)}</b><span>de quiz</span></div></div></div>
      ${topicsHtml(b, per)}
      ${wrongs.length ? `<div class="card"><h3>Revise os erros</h3>${wrongs.map(w => `<div class="res"><a href="#/ler/${bid}/${w.pagina}?modo=texto"><b>${esc(w.pergunta)}</b><br><span class="small">Resposta: ${esc(w.opcoes[w.correta])}</span><br><span class="small mut">Abrir página ${w.pagina} ›</span></a></div>`).join('')}</div>` : ''}
      <div class="grid2"><a class="btn" href="#/">Encerrar</a><button class="btn primary" id="again">Novo quiz</button></div>`;
    root.querySelector('#again').onclick = () => renderQuiz(root, bid, params);
  };
  show();
}
