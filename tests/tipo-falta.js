/* Pruebas en navegador del tipo de falta (1.4.0 · C1). Uso: node tipo-falta.js <carpeta-con-index.html>
   Usa el mismo Firebase simulado que regresion.js (mock-reg.js). Hace falta Playwright. */
const { chromium } = require('playwright'); const fs = require('fs'); const path = require('path');
const W = process.argv[2];
if (!W) { console.log('Uso: node tipo-falta.js <carpeta-con-index.html>'); process.exit(2); }
const M = fs.readFileSync(path.join(__dirname, 'mock-reg.js'), 'utf8');
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json' };
let total = 0, fails = 0;
const ok = (n, c, x) => { total++; if (!c) fails++; console.log((c ? 'OK   ' : 'FAIL ') + n + (!c && x !== undefined ? '  → ' + JSON.stringify(x) : '')); };
async function abrir(b, email, hora) {
  const ctx = await b.newContext({ viewport: { width: 1280, height: 900 }, timezoneId: 'America/Argentina/Buenos_Aires' });
  ctx.setDefaultTimeout(4000);
  await ctx.addInitScript(e => { if (e && !sessionStorage.getItem('init')) { localStorage.setItem('mockEmail', e); sessionStorage.setItem('init', '1'); } }, email);
  await ctx.route('**/*', async q => {
    const u = q.request().url();
    if (u.includes('gstatic.com/firebasejs')) return q.fulfill({ body: M, contentType: 'text/javascript' });
    if (u.startsWith('http://app.test/')) {
      const f = u.slice(16).split('?')[0].split('#')[0] || 'index.html';
      if (f === 'config.js') return q.fulfill({ contentType: 'text/javascript', body: "export const FIREBASE_CONFIG={apiKey:'x'};export const ADMIN_EMAILS=['pablo@x.com'];" });
      try { return q.fulfill({ body: fs.readFileSync(path.join(W, f)), contentType: MIME[path.extname(f)] || 'text/plain' }); } catch { return q.fulfill({ status: 404 }); }
    }
    return q.abort();
  });
  const p = await ctx.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message));
  await p.clock.setFixedTime(new Date(hora));
  await p.goto('http://app.test/index.html'); await p.waitForTimeout(700);
  await p.waitForFunction(() => !document.querySelector('#bv.saliendo'), null, { timeout: 4000 }).catch(() => {}); // 2.0 detalles: la pelota ya llegó
  return { ctx, p, errs };
}
const abrirClase = async (p, idClase) => {
  await p.evaluate(async id => { const d = await import('/js/dialogo-clase.js?v=1.5.0'); d.abrirClase({ vista: 'editar', idInstructor: 'i1', idClase: id, fechaTexto: '2026-12-03' }); }, idClase);
  await p.waitForTimeout(150);
};
/* la cancelación de la fecha ya no se marca en el formulario de Editar sino en el detalle ("Cancelar esta fecha"); estas
   pruebas revisan la lógica de guardado, así que mueven el mismo campo del formulario sin pasar por el detalle */
const cancelarFecha = (p, on) => p.evaluate(on => { const e = document.querySelector('#df [name=cancD]'); e.checked = on; e.dispatchEvent(new Event('change', { bubbles: true })); }, on);
const elegirCancha = (p, v) => p.evaluate(v => { const e = document.querySelector(`#df [name=pagaCancha][value=${v}]`); e.checked = true; e.dispatchEvent(new Event('change', { bubbles: true })); }, v);
const guardar = async p => { for (let i = 0; i < 3 && await p.locator('#dlg[open]').count(); i++) { await p.evaluate(() => document.querySelector('#df').requestSubmit()); await p.waitForTimeout(300); } };
const exc = (p, clave) => p.evaluate(c => JSON.parse(JSON.stringify(window.__DB['agendas/i1'].exc[c] ?? null)), clave);
const fichas = p => p.evaluate(() => [...document.querySelectorAll('#df .tf')].map(b => b.textContent + ':' + b.getAttribute('aria-pressed')));
async function flujo(b, rol, email) {
  // miércoles 2-12 a las 18:12: ya pasó el plazo (17:00) de la clase del jueves 3 a las 18:00 → sugiere "Tarde"
  const { ctx, p, errs } = await abrir(b, email, '2026-12-02T18:12:00-03:00');
  try {
    await abrirClase(p, 'c1');
    ok(`${rol} sin falta marcada no hay fichas de tipo`, await p.locator('#df .tf').count() === 0);
    await p.click('#df button[data-x=falta][data-i="0"]'); await p.waitForTimeout(100);
    ok(`${rol} al marcar Falta aparecen las 3 fichas, "Tarde (50%)" preseleccionada`, JSON.stringify(await fichas(p)) === JSON.stringify(['A tiempo:false', 'Tarde (50%):true', 'Sin aviso (100%):false']), await fichas(p));
    const motivo = await p.locator('#df .tf-motivo').innerText();
    ok(`${rol} el motivo explica el defecto`, motivo === 'Sugerido: Tarde. Son las 18:12 y el plazo vencía a las 17:00 del día anterior.', motivo);
    ok(`${rol} etiqueta "Tarde 50%" junto al nombre`, (await p.locator('#df .tag-falta').innerText()) === 'Tarde 50%');
    await p.click('#df button[data-x=aviso][data-t=sin]'); await p.waitForTimeout(100);
    ok(`${rol} se puede cambiar a "Sin aviso" y la etiqueta cambia`, (await fichas(p))[2] === 'Sin aviso (100%):true' && (await p.locator('#df .tag-falta').innerText()) === 'Sin aviso 100%');
    ok(`${rol} el foco vuelve a la ficha tocada`, await p.evaluate(() => document.activeElement?.dataset?.t) === 'sin');
    await guardar(p);
    let e = await exc(p, 'c1|2026-12-03');
    ok(`${rol} guarda aviso {a-1:'sin'} junto a ausentes`, e && JSON.stringify(e.aviso) === '{"a-1":"sin"}' && e.ausentes.join() === 'a-1', e);
    const pub = await p.evaluate(() => JSON.stringify(window.__DB['publico/i1']));
    ok(`${rol} publico/ no contiene aviso`, !/aviso/.test(pub));
    await abrirClase(p, 'c1');
    ok(`${rol} al reabrir se ve "Sin aviso" elegido, sin línea de motivo y con etiqueta`, (await fichas(p))[2] === 'Sin aviso (100%):true' && await p.locator('#df .tf-motivo').count() === 0 && (await p.locator('#df .tag-falta').innerText()) === 'Sin aviso 100%');
    // cancelar la fecha conserva el aviso
    await cancelarFecha(p, true); await guardar(p);
    e = await exc(p, 'c1|2026-12-03');
    ok(`${rol} cancelar la fecha conserva el aviso`, e && e.cancelada === true && JSON.stringify(e.aviso) === '{"a-1":"sin"}' && e.ausentes.join() === 'a-1', e);
    await abrirClase(p, 'c1'); await cancelarFecha(p, false); await guardar(p);
    e = await exc(p, 'c1|2026-12-03');
    ok(`${rol} reactivar la fecha tampoco lo pierde`, e && !e.cancelada && JSON.stringify(e.aviso) === '{"a-1":"sin"}', e);
    // desmarcar la falta borra la clave (y la excepción entera si queda vacía)
    await abrirClase(p, 'c1'); await p.click('#df button[data-x=falta][data-i="0"]'); await p.waitForTimeout(100);
    ok(`${rol} al desmarcar la falta desaparecen las fichas`, await p.locator('#df .tf').count() === 0);
    await guardar(p);
    e = await exc(p, 'c1|2026-12-03');
    ok(`${rol} desmarcar y guardar borra aviso (y la excepción vacía)`, e === null, e);
    // "A tiempo" no se guarda
    await abrirClase(p, 'c1'); await p.click('#df button[data-x=falta][data-i="0"]'); await p.click('#df button[data-x=aviso][data-t=ok]'); await guardar(p);
    e = await exc(p, 'c1|2026-12-03');
    ok(`${rol} "A tiempo" no escribe el campo aviso`, e && e.ausentes.join() === 'a-1' && !('aviso' in e), e);
    // falta vieja (c4: a-2 ausente sin aviso) = A tiempo
    await abrirClase(p, 'c4');
    ok(`${rol} una falta vieja se ve como "A tiempo"`, (await fichas(p))[0] === 'A tiempo:true' && await p.locator('#df .tag-falta').count() === 0, await fichas(p));
    await p.keyboard.press('Escape');
    ok(`${rol} sin errores de página`, errs.length === 0, errs);
  } catch (er) { ok(`${rol} flujo completo`, false, String(er.message).split('\n')[0]); }
  await ctx.close();
}
async function porHora(b, hora, esperado, fraseMotivo) {
  const { ctx, p } = await abrir(b, 'pablo@x.com', hora);
  try {
    await abrirClase(p, 'c1'); await p.click('#df button[data-x=falta][data-i="0"]'); await p.waitForTimeout(100);
    const f = await fichas(p), m = await p.locator('#df .tf-motivo').innerText();
    ok(`defecto a las ${hora.slice(11, 16)} = ${esperado}`, f.some(x => x.startsWith(esperado) && x.endsWith(':true')) && m.includes(fraseMotivo), [f, m]);
  } catch (er) { ok('defecto ' + hora, false, String(er.message).split('\n')[0]); }
  await ctx.close();
}
(async () => {
  const b = await chromium.launch();
  await flujo(b, 'Editor', 'pablo@x.com');
  await flujo(b, 'Instructor', 'inst@x.com');
  await porHora(b, '2026-12-02T16:30:00-03:00', 'A tiempo', 'dentro del plazo');
  await porHora(b, '2026-12-03T18:30:00-03:00', 'Sin aviso', 'ya empezó');
  await b.close();
  console.log(`\n${total - fails}/${total} OK`);
  process.exit(fails ? 1 : 0);
})();
