import * as store from '../store.js';
import * as tts from '../tts.js';
import { fileName } from '../backup.js';
import { applySettings } from '../app.js';
import { esc, top, loading, toast, pickFile, readJson, saveJson, fmtDate, confirmBox } from './common.js';
import { icon } from './icons.js';

const mb = n => (n == null ? '—' : (n / 1048576).toFixed(1) + ' MB');

const here = () => location.hash === '#/ajustes';
const again = root => { if (here()) render(root); };

export async function render(root) {
  root.innerHTML = loading();
  delete root.dataset.accent;
  const list = await store.books();
  const s = await store.settings();
  const last = await store.lastBackup();
  const sto = await store.storageInfo();
  const rows = [];
  for (const b of list) {
    const items = await store.items(b.id);
    const ok = items.filter(i => i.status === 'verificado').length;
    rows.push({ b, total: items.length, ok });
  }

  root.innerHTML = top('Ajustes', 'Importar, backup e preferências', '') + `
  <section class="card" aria-labelledby="h-imp"><h2 id="h-imp">Apostilas</h2>
    ${rows.length ? `<ul class="list">${rows.map(r => `<li><div class="row" style="padding:10px 0"><div class="grow"><b>${esc(r.b.titulo)}</b><br><span class="small mut">${r.b.pages} páginas · importado em ${fmtDate(r.b.importedAt)}</span><br>
      ${r.total ? `<span class="pill ${r.ok === r.total ? 'ok' : 'warn'}">${r.ok} de ${r.total} itens verificados</span>` : '<span class="pill">sem pacote de estudo</span>'}</div>
      ${r.total ? `<a class="btn ghost" href="#/verificacao/${r.b.id}">Ver</a>` : ''}</div></li>`).join('')}</ul>` : '<p class="mut">Nenhuma apostila importada ainda.</p>'}
    <div class="grid2" style="margin-top:12px"><button class="btn primary" id="impPdf">${icon('page')} Importar PDF</button><button class="btn" id="impPack">${icon('cards')} Importar pacote</button></div>
    <div id="prog" class="small mut" role="status" style="margin-top:8px"></div>
  </section>

  <section class="card" aria-labelledby="h-bk"><h2 id="h-bk">Backup</h2>
    <p class="small mut">Último backup: <b>${last ? fmtDate(last) : 'nunca'}</b>. O backup guarda progresso, revisões, quizzes, anotações e cartões. Os PDFs ficam de fora: em outro celular, importe-os de novo.</p>
    <div class="grid2"><button class="btn primary" id="exp">Exportar</button><button class="btn" id="imp">Restaurar</button></div>
    <div id="restoreBox"></div>
  </section>

  <section class="card" aria-labelledby="h-ap"><h2 id="h-ap">Aparência e estudo</h2>
    <label class="f" for="theme">Tema</label>
    <select id="theme"><option value="auto">Igual ao celular</option><option value="dark">Escuro</option><option value="light">Claro</option></select>
    <label class="f" for="fs">Tamanho do texto no modo texto: <b id="fsv">${s.fontSize}</b> px</label>
    <input id="fs" type="range" min="15" max="24" step="1" value="${s.fontSize}">
    <label class="f" for="npd">Cartões novos por dia: <b id="npdv">${s.newPerDay}</b></label>
    <input id="npd" type="range" min="5" max="50" step="5" value="${s.newPerDay}">
  </section>

  <section class="card" aria-labelledby="h-voz"><h2 id="h-voz">Voz</h2>
    <label class="f" for="rate">Velocidade: <b id="ratev">${s.rate.toFixed(1)}</b>×</label>
    <input id="rate" type="range" min="0.6" max="1.5" step="0.1" value="${s.rate}">
    <p class="small mut" id="voices"></p>
    <button class="btn block" id="testv">${icon('speaker')} Testar voz</button>
    <p class="small mut" style="margin-top:8px">Para ouvir sem internet: Configurações do Android → Gerenciamento geral → Conversão de texto em voz → mecanismo do Google → Instalar dados de voz → Português (Brasil).</p>
  </section>

  <section class="card" aria-labelledby="h-sto"><h2 id="h-sto">Armazenamento</h2>
    <p class="small mut">Em uso: <b>${mb(sto.usage)}</b> · Proteção contra limpeza automática: <b>${sto.persisted === true ? 'ativa' : sto.persisted === false ? 'não concedida' : 'indisponível'}</b></p>
    ${sto.persisted === false ? '<button class="btn block" id="persist">Pedir proteção</button>' : ''}
    <div id="wipeBox"></div>
    <button class="btn bad block" id="wipe" style="margin-top:8px">Apagar tudo deste celular</button>
  </section>

  <section class="card" aria-labelledby="h-priv"><h2 id="h-priv">Privacidade</h2>
    <p class="small mut">Tudo fica neste celular. O app não tem conta, não envia seus PDFs, anotações nem progresso para nenhum servidor e não usa propaganda nem rastreamento. Da internet, ele só baixa o próprio aplicativo na primeira abertura e nas atualizações.</p>
    <p class="small mut" style="margin:0">Estudo Offline ${store.APP_VERSION} · leitor de PDF: pdf.js (Apache 2.0)</p>
  </section>`;

  const $ = sel => root.querySelector(sel);
  $('#theme').value = s.theme;
  const prog = $('#prog');

  $('#impPdf').onclick = async () => {
    const f = await pickFile('application/pdf,.pdf');
    if (!f) return;
    $('#impPdf').disabled = true;
    prog.textContent = 'Abrindo o PDF…';
    try {
      const pdf = await import('../pdf.js');
      const res = await store.importPdf(f, { extract: pdf.extractPages, sha256: pdf.sha256, identify: pdf.identify }, (n, t) => { prog.textContent = `Lendo página ${n} de ${t}…`; });
      await store.askPersist();
      const v = res.verify.total ? ` ${res.verify.verificados} de ${res.verify.total} itens verificados.` : '';
      toast(`${res.book.titulo}: ${res.book.pages} páginas e ${res.book.chapters.length} partes importadas.${v}`, 'ok', null, 7000);
      again(root);
    } catch (e) {
      console.error(e);
      prog.textContent = '';
      $('#impPdf').disabled = false;
      toast(e.message || 'Não consegui importar o PDF.', 'bad', null, 8000);
    }
  };

  $('#impPack').onclick = async () => {
    const f = await pickFile('application/json,.json');
    if (!f) return;
    try {
      const obj = await readJson(f);
      const r = await store.importPack(obj);
      let msg = `${r.titulo}: ${r.total} itens, ${r.verificados} verificados.`;
      if (r.naoVerificados) msg += ` ${r.naoVerificados} não verificados (veja o motivo).`;
      if (r.pdfFaltando) msg += ' Importe o PDF desta apostila para verificar os itens.';
      if (r.recusados.length) msg += ` ${r.recusados.length} itens recusados por erro de estrutura.`;
      toast(msg, r.naoVerificados || r.pdfFaltando ? '' : 'ok', null, 9000);
      again(root);
    } catch (e) { toast(e.message, 'bad', null, 8000); }
  };

  $('#exp').onclick = async () => {
    try {
      const b = await store.exportBackup();
      const how = await saveJson(b, fileName());
      if (how !== 'cancel') toast(how === 'shared' ? 'Backup pronto para enviar.' : 'Backup salvo em Downloads.', 'ok');
      again(root);
    } catch (e) { toast('Não consegui gerar o backup: ' + e.message, 'bad'); }
  };

  $('#imp').onclick = async () => {
    const f = await pickFile('application/json,.json');
    if (!f) return;
    try {
      const obj = await readJson(f);
      const sum = await store.readBackup(obj);
      const ok = await confirmBox($('#restoreBox'), {
        title: 'Restaurar este backup?',
        text: `Backup de ${fmtDate(sum.criadoEm)}: ${sum.itens} itens, ${sum.revisoes} revisões, ${sum.quizzes} quizzes e ${sum.notas} anotações. O progresso atual deste celular será substituído. Antes, o app baixa uma cópia do estado atual.`,
        ok: 'Restaurar',
      });
      if (!ok) return;
      const before = await store.exportBackup();
      await saveJson(before, fileName(new Date(), 'antes-de-restaurar'));
      const r = await store.restoreBackup(obj);
      await applySettings();
      toast(r.missing.length ? `Backup restaurado. Importe o PDF de: ${r.missing.join(', ')}.` : 'Backup restaurado.', 'ok', null, 8000);
      again(root);
    } catch (e) { toast(e.message, 'bad', null, 8000); }
  };

  $('#theme').onchange = async e => applySettings(await store.saveSettings({ theme: e.target.value }));
  $('#fs').oninput = e => { $('#fsv').textContent = e.target.value; };
  $('#fs').onchange = async e => applySettings(await store.saveSettings({ fontSize: Number(e.target.value) }));
  $('#npd').oninput = e => { $('#npdv').textContent = e.target.value; };
  $('#npd').onchange = async e => store.saveSettings({ newPerDay: Number(e.target.value) });
  $('#rate').oninput = e => { $('#ratev').textContent = Number(e.target.value).toFixed(1); };
  $('#rate').onchange = async e => store.saveSettings({ rate: Number(e.target.value) });

  const showVoices = () => {
    const el = $('#voices');
    if (!el) return;
    if (!tts.available()) { el.textContent = 'Este navegador não tem leitura em voz alta.'; return; }
    const v = tts.ptVoices();
    el.textContent = v.length ? `Vozes em português: ${v.length} (${v.some(x => x.localService) ? 'há voz instalada no aparelho' : 'podem precisar de internet'}).` : 'Nenhuma voz em português encontrada ainda.';
  };
  showVoices();
  if (tts.available()) speechSynthesis.onvoiceschanged = showVoices;
  $('#testv').onclick = () => tts.speak('Olá, Adriano! Esta é a voz que vai ler as suas apostilas.', { rate: Number($('#rate').value) });

  const persist = $('#persist');
  if (persist) persist.onclick = async () => { const ok = await store.askPersist(); toast(ok ? 'Proteção ativada.' : 'O Chrome não concedeu agora. Ela costuma ser liberada com o app instalado e usado com frequência.', ok ? 'ok' : ''); again(root); };

  $('#wipe').onclick = async () => {
    const ok = await confirmBox($('#wipeBox'), { title: 'Apagar tudo?', text: 'Remove PDFs, cartões, progresso e anotações deste celular. Não dá para desfazer sem um backup.', ok: 'Apagar', danger: true, typeWord: 'APAGAR' });
    if (!ok) return;
    await store.wipeAll();
    toast('Tudo apagado.', 'ok');
    location.hash = '#/';
  };
}
