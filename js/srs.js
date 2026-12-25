// Repetição espaçada com degraus fixos: 1, 3, 7, 15 e 30 dias.
export const INTERVALS = [1, 3, 7, 15, 30];

export function today(d = new Date()) {
  const y = d.getFullYear(), m = String(d.getMonth() + 1).padStart(2, '0'), day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function addDays(iso, n) {
  const [y, m, d] = iso.split('-').map(Number);
  const dt = new Date(y, m - 1, d + n);
  return today(dt);
}

// Avaliações do cartão. Errei volta ao primeiro degrau; Difícil mantém o degrau;
// Bom sobe um; Fácil sobe dois. Sempre dentro de 1, 3, 7, 15 e 30 dias.
export const RATING = { ERREI: 0, DIFICIL: 1, BOM: 2, FACIL: 3 };

// estado: { itemId, level (-1 novo .. 4), due, reps, lapses, last }
// rating: 0..3 (aceita true/false das versões antigas: true = Bom, false = Errei)
export function grade(state, rating, day, itemId) {
  if (rating === true) rating = RATING.BOM;
  if (rating === false) rating = RATING.ERREI;
  const s = state ? { ...state } : { itemId, level: -1, due: day, reps: 0, lapses: 0, last: null };
  const top = INTERVALS.length - 1;
  if (rating === RATING.ERREI) { s.level = 0; s.lapses += 1; }
  else if (rating === RATING.DIFICIL) { s.level = Math.max(0, s.level); s.reps += 1; }
  else if (rating === RATING.FACIL) { s.level = Math.min(top, s.level + 2); s.reps += 1; }
  else { s.level = Math.min(top, s.level + 1); s.reps += 1; }
  s.due = addDays(day, INTERVALS[s.level]);
  s.last = day;
  return s;
}

export function isDue(state, day) {
  return !!state && state.due <= day;
}

// Monta a sessão: primeiro os vencidos (mais antigos antes), depois os novos.
export function buildSession(items, states, day, newLimit = 20, newDoneToday = 0) {
  const due = [];
  const fresh = [];
  for (const it of items) {
    const st = states.get(it.id);
    if (st) { if (st.due <= day) due.push({ it, st }); }
    else fresh.push(it);
  }
  due.sort((a, b) => (a.st.due < b.st.due ? -1 : a.st.due > b.st.due ? 1 : 0));
  const room = Math.max(0, newLimit - newDoneToday);
  return { due: due.map(x => x.it), fresh: fresh.slice(0, room), totalNew: fresh.length };
}

export function stats(items, states, day) {
  let novos = 0, vencidos = 0, dominados = 0, aprendendo = 0;
  for (const it of items) {
    const st = states.get(it.id);
    if (!st) { novos++; continue; }
    if (st.due <= day) vencidos++;
    if (st.level >= 3) dominados++; else aprendendo++;
  }
  return { novos, vencidos, dominados, aprendendo, total: items.length };
}
