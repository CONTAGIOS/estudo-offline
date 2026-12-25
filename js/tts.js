// Leitura em voz alta com a voz do próprio Android, em blocos curtos.
const synth = () => (typeof window !== 'undefined' && 'speechSynthesis' in window ? window.speechSynthesis : null);
let token = 0;

export function available() {
  return !!synth() && typeof SpeechSynthesisUtterance !== 'undefined';
}

export function ptVoices() {
  const s = synth();
  if (!s) return [];
  return s.getVoices().filter(v => /^pt[-_]BR/i.test(v.lang) || /^pt/i.test(v.lang));
}

// Divide em frases de até max caracteres (o Android corta falas longas).
export function chunks(text, max = 180) {
  const clean = String(text || '').replace(/\s+/g, ' ').trim();
  if (!clean) return [];
  const sentences = clean.match(/[^.!?;:]+[.!?;:]*\s*/g) || [clean];
  const out = [];
  let buf = '';
  const flush = () => { if (buf.trim()) out.push(buf.trim()); buf = ''; };
  for (let s of sentences) {
    while (s.length > max) {
      let cut = s.lastIndexOf(' ', max);
      if (cut < max * 0.5) cut = max;
      if (buf) flush();
      out.push(s.slice(0, cut).trim());
      s = s.slice(cut);
    }
    if ((buf + s).length > max) flush();
    buf += s;
  }
  flush();
  return out;
}

export function stop() {
  token++;
  const s = synth();
  if (s) s.cancel();
}

// Fala os blocos em sequência. onChunk(i, total) a cada bloco. Resolve ao terminar ou parar.
export function speak(text, { rate = 1, onChunk, onEnd } = {}) {
  const s = synth();
  if (!s) return Promise.resolve(false);
  stop();
  const my = ++token;
  const parts = chunks(text);
  const voice = ptVoices().find(v => /pt[-_]BR/i.test(v.lang)) || ptVoices()[0] || null;
  return new Promise(resolve => {
    let i = 0;
    const next = () => {
      if (my !== token) { resolve(false); return; }
      if (i >= parts.length) { if (onEnd) onEnd(); resolve(true); return; }
      const u = new SpeechSynthesisUtterance(parts[i]);
      u.lang = 'pt-BR';
      u.rate = rate;
      if (voice) u.voice = voice;
      let finished = false;
      const fin = () => { if (finished) return; finished = true; i++; next(); };
      u.onend = fin;
      u.onerror = fin;
      setTimeout(fin, Math.max(6000, parts[i].length * 140));
      if (onChunk) onChunk(i, parts.length);
      s.speak(u);
    };
    next();
  });
}
