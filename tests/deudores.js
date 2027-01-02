/* Pruebas en navegador de los deudores (1.4.0 · C5). Uso: node deudores.js <carpeta-con-index.html>
   Usa el mismo Firebase simulado que regresion.js (mock-reg.js). Hace falta Playwright.
   Reloj fijo: miércoles 2-12-2026, 10:00 (salvo donde se dice). Con membresía: Ana (a-1), Luis (a-3) y Zoe (a-4).
   Cubre: la casilla Adeuda, el filtro Solo deudores, la tarjeta Adeudan, el paso a por clase después del 10, "Volver a
   membresía", la deuda anterior, la copia pública sin recuperaciones de quien debe, el aviso del diálogo y el celular.
   Precios: sede s1 07–15 / 15–23 y sede s2 07–23. */
const { chromium } = require('playwright'); const fs = require('fs'); const path = require('path');
const W = process.argv[2];
if (!W) { console.log('Uso: node deudores.js <carpeta-con-index.html>'); process.exit(2); }
const M = fs.readFileSync(path.join(__dirname, 'mock-reg.js'), 'utf8');
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json' };
let total = 0, fails = 0;
const ok = (n, c, x) => { total++; if (!c) fails++; console.log((c ? 'OK   ' : 'FAIL ') + n + (!c && x !== undefined ? '  → ' + JSON.stringify(x) : '')); };
async function abrir(b, email, ancho = 1280, hoy = '2026-12-02T10:00:00-03:00') {
  const ctx = await b.newContext({ viewport: { width: ancho, height: 900 }, timezoneId: 'America/Argentina/Buenos_Aires', acceptDownloads: true });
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
  await p.clock.setFixedTime(new Date(hoy));
  await p.goto('http://app.test/index.html'); await p.waitForTimeout(700);
  await p.waitForFunction(() => !document.querySelector('#bv.saliendo'), null, { timeout: 4000 }).catch(() => {}); // 2.0 detalles: la pelota ya llegó
  return { ctx, p, errs };
}
/* precios y membresías (el mock no los trae) */
const preparar = p => p.evaluate(() => {
  const D = window.__DB;
  D['config/main'].precios = [{ desde: '2026-12', desc: [10, 15, 20], sedes: {
    s1: [{ desde: '07:00', hasta: '15:00', p: [20000, 15000, 12000, 10000] }, { desde: '15:00', hasta: '23:00', p: [22000, 16000, 13000, 11000] }],
    s2: [{ desde: '07:00', hasta: '23:00', p: [18000, 14000, 11000, 9000] }] } }];
  for (const id of ['a-1', 'a-3', 'a-4']) D['alumnos/' + id].membresias = [{ desde: '2026-11-01', hasta: '' }];
  window.__fire();
});
const ir = async (p, h) => { await p.evaluate(x => { location.hash = x; }, h); await p.waitForTimeout(700); };
const abrirClase = async (p, inst, idClase, fecha) => {
  await p.evaluate(async ([i, c, f]) => { const d = await import('/js/dialogo-clase.js?v=2.3.0'); d.abrirClase({ vista: 'editar', idInstructor: i, idClase: c, fechaTexto: f }); }, [inst, idClase, fecha]);
  await p.waitForTimeout(150);
};
const guardar = async p => { for (let i = 0; i < 3 && await p.locator('#dlg[open]').count(); i++) { await p.evaluate(() => document.querySelector('#df').requestSubmit()); await p.waitForTimeout(300); } };
const enviar1 = async p => { await p.evaluate(() => document.querySelector('#df').requestSubmit()); await p.waitForTimeout(300); };
const db = (p, ruta) => p.evaluate(r => JSON.parse(JSON.stringify(window.__DB[r] ?? null)), ruta);
const exc = (p, inst, clave) => p.evaluate(([i, c]) => JSON.parse(JSON.stringify(window.__DB['agendas/' + i].exc[c] ?? null)), [inst, clave]);
const pubExc = (p, inst, clave) => p.evaluate(([i, c]) => JSON.parse(JSON.stringify(window.__DB['publico/' + i].exc[c] ?? null)), [inst, clave]);
const cuotaDe = (p, inst, mes, alumno) => p.evaluate(([i, m, a]) => JSON.parse(JSON.stringify(window.__DB['agendas/' + i].cobros?.[m]?.cuotas?.[a] ?? null)), [inst, mes, alumno]);
const info = (p, id, hoy = '2026-12-02') => p.evaluate(async ([x, h]) => { const r = await import('/js/reglas.js?v=2.3.0'); const i = r.recuperacionesDe(x, h); return { d: i.disponibles.map(e => e.origen), u: i.usadas.length, v: i.vencidas.length, s: i.sinRespaldo.length }; }, [id, hoy]);
const ocurr = (p, fecha, idClase) => p.evaluate(async ([f, c]) => { const r = await import('/js/reglas.js?v=2.3.0'); const o = r.clasesDelDia(f).find(x => x.idClase === c); return o && { cantidad: o.cantidad, esporadicos: o.esporadicos, reemplazos: o.reemplazos, ausentesExtra: o.ausentesExtra, faltaExtra: o.faltaExtra }; }, [fecha, idClase]);
const { filas, filaDe, deudores, tocar, abrirDetalle, tarjetas, cerrarDetalle, guardarDetalle, detalle } = require('./cobros-filas.js');
const dinero = t => +String(t).replace(/[^\d]/g, '');

const marca = (p, inst, mes) => p.evaluate(([i, m]) => JSON.parse(JSON.stringify(window.__DB['agendas/' + i].cobros?.[m] ?? null)), [inst, mes]);
const subtotal = async (p, inst = 'i1') => (await p.locator(`#cobm [data-rueda="sub-${inst}"]`).first().textContent()).trim();
const prepararDeudas = p => p.evaluate(() => {
  const D = window.__DB;
  D['config/main'].precios = [{ desde: '2026-12', desc: [10, 15, 20], sedes: {
    s1: [{ desde: '07:00', hasta: '15:00', p: [20000, 15000, 12000, 10000] }, { desde: '15:00', hasta: '23:00', p: [22000, 16000, 13000, 11000] }],
    s2: [{ desde: '07:00', hasta: '23:00', p: [18000, 14000, 11000, 9000] }] } }];
  for (const id of ['a-1', 'a-3', 'a-4']) D['alumnos/' + id].membresias = [{ desde: '2026-11-01', hasta: '' }];
  window.__fire();
});

/* Editor, antes del día 10 (2-12-2026) */
async function editor(b) {
  const { ctx, p, errs } = await abrir(b, 'pablo@x.com');
  try {
    await prepararDeudas(p);
    await ir(p, 'cobros');
    ok('Editor 1 no está la tabla "Todos los alumnos": solo figuran los que deben', await p.locator('#main table').count() === 0 && (await deudores(p)).length === 0);
    const t0 = await tarjetas(p);
    ok('Editor 1 tarjeta Adeudan en cero y sin marcas "Adeuda"', /^\$0 0 alumnos adeudan$/.test(t0[3]) && (await filas(p)).every(f => !/Adeuda/.test(f[0])), t0);
    await p.click('[data-a=cobAyuda]'); await p.waitForTimeout(300);
    const ayuda = await p.locator('dialog[open]').innerText();
    ok('Editor 1 la ayuda ("?") explica "Adeuda" y "Volver a membresía"', /Adeuda/i.test(ayuda) && /Volver a membresía/.test(ayuda), ayuda);
    await p.keyboard.press('Escape'); await p.waitForTimeout(250);
    // marcar a Ana
    await tocar(p, 'Ana Gómez');
    let m = await marca(p, 'i1', '2026-12');
    ok('Editor 1 marcar a Ana guarda cobros["2026-12"].adeuda["a-1"] en la agenda', m?.adeuda?.['a-1'] === true && !m.porClase, m);
    ok('Editor 1 conserva las cuotas del mes', Object.keys(m.cuotas || {}).length === 3, Object.keys(m.cuotas || {}));
    ok('Editor 1 publico/ no lleva la marca ni cobros', !JSON.stringify(await db(p, 'publico/i1')).includes('adeuda') && !JSON.stringify(await db(p, 'publico/i1')).includes('cobros'));
    ok('Editor 1 Ana queda marcada y aparece su tarjeta en "Lo que deben"', (await filaDe(p, 'Ana Gómez')).marcada && (await deudores(p)).join() === 'Ana Gómez', await deudores(p));
    const t1 = await tarjetas(p);
    ok('Editor 1 tarjeta Adeudan: $548.000, 1 alumno adeuda (la cuota entera, el día 5 todavía con descuento)', t1[3] === '$548.000 1 alumno adeuda', t1);
    await abrirDetalle(p, 'Ana Gómez');
    const d1 = await detalle(p);
    ok('Editor 1 detalle: "Adeuda $548.000 de este mes" y sin "Pasó a por clase"', (await subtotal(p)) === '$548.000' && !/Pasó a por clase/.test(d1) && /Debe hasta hoy/.test(d1) && !/A la fecha/.test(d1), d1);
    await cerrarDetalle(p);
    
    
    // recuperación en espera
    await p.evaluate(() => { window.__DB['agendas/i1'].exc['c3|2026-12-03'] = { ausentes: ['a-1'], recup: ['a-1'] }; window.__fire(); });
    await p.waitForTimeout(250);
    await abrirDetalle(p, 'Ana Gómez');
    ok('Editor 1 detalle: "1 recuperación en espera hasta que pague"', (await detalle(p)).includes('1 recuperación en espera hasta que pague'), await detalle(p));
    ok('Editor 1 recuperacionesDe: en espera, no disponible', JSON.stringify(await p.evaluate(async () => { const r = (await import('/js/reglas.js?v=2.3.0')).recuperacionesDe('a-1', '2026-12-05'); return [r.disponibles.length, r.enEspera.length]; })) === '[0,1]');
    await cerrarDetalle(p);
    // sacar la marca
    await tocar(p, 'Ana Gómez');
    m = await marca(p, 'i1', '2026-12');
    ok('Editor 1 sacar la marca borra "adeuda" (no queda vacío) y las cuotas siguen', m && !('adeuda' in m) && !('porClase' in m) && Object.keys(m.cuotas).length === 3, m);
    ok('Editor 1 sin marca, la recuperación vuelve a estar disponible', JSON.stringify(await p.evaluate(async () => { const r = (await import('/js/reglas.js?v=2.3.0')).recuperacionesDe('a-1', '2026-12-05'); return [r.disponibles.length, r.enEspera.length]; })) === '[1,0]');
    // quien paga por clase (Juan, a-2) también se marca
    await tocar(p, /Juan Pérez.*Pablo/s);
    m = await marca(p, 'i1', '2026-12');
    ok('Editor 1 también se marca a quien paga por clase (Juan)', m?.adeuda?.['a-2'] === true, m);
    const juan = (await filas(p)).find(f => /Juan Pérez.*Pablo/.test(f[0]));
    ok('Editor 1 Juan: la fila muestra su total y marca Adeuda', juan && dinero(juan[5]) > 0 && /Adeuda/.test(juan[0]), juan);
    await tocar(p, /Juan Pérez.*Pablo/s);
    // mes siguiente: no se puede marcar
    await p.click('button[data-a=cobMes][data-p="1"]'); await p.waitForTimeout(400);
    const antesDeEnero = JSON.stringify(await db(p, 'agendas/i1'));
    await tocar(p, 'Ana Gómez');
    ok('Editor 1 en el mes que viene no se puede marcar', JSON.stringify(await db(p, 'agendas/i1')) === antesDeEnero);
    await p.click('button[data-a=cobMes][data-p="-1"]'); await p.waitForTimeout(400);
    await tocar(p, /Juan Pérez.*Martín/s);
    ok('Editor 1 puede marcar en la agenda de otro instructor (Juan con Martín)', (await marca(p, 'i2', '2026-12'))?.adeuda?.['a-2'] === true, await marca(p, 'i2', '2026-12'));
    ok('Editor 1 sin errores de página', errs.length === 0, errs);
  } catch (er) { ok('Editor flujo', false, String(er.message).split('\n')[0]); }
  await ctx.close();
}

/* Instructor: solo lo suyo */
async function instructor(b) {
  const { ctx, p, errs } = await abrir(b, 'inst@x.com');
  try {
    await prepararDeudas(p);
    await ir(p, 'cobros');
    await tocar(p, 'Luis Díaz');
    const m = await marca(p, 'i1', '2026-12');
    ok('Instructor marca "Adeuda" en SU agenda', m?.adeuda?.['a-3'] === true, m);
    ok('Instructor no escribe nada en la agenda de otro', !(await db(p, 'agendas/i2')).cobros);
    ok('Instructor sin errores de página', errs.length === 0, errs);
  } catch (er) { ok('Instructor flujo', false, String(er.message).split('\n')[0]); }
  await ctx.close();
}

/* Editor el día 11: pasa a por clase; volver a membresía */
async function dia11(b) {
  const { ctx, p, errs } = await abrir(b, 'pablo@x.com', 1280, '2026-12-11T10:00:00-03:00');
  try {
    await prepararDeudas(p);
    await ir(p, 'cobros');
    const antes = (await filas(p)).find(f => /Ana Gómez/.test(f[0]));
    ok('Dia 11 sin marca: Ana sigue con su cuota ($548.000)', dinero(antes[2]) === 548000 && dinero(antes[5]) === 548000, antes);
    await tocar(p, 'Ana Gómez');
    let m = await marca(p, 'i1', '2026-12');
    ok('Dia 11 marcar Adeuda anota también porClase["a-1"] = 2026-12-11', m?.adeuda?.['a-1'] === true && m?.porClase?.['a-1'] === '2026-12-11', m);
    let ana = (await filas(p)).find(f => /Ana Gómez/.test(f[0]));
    ok('Dia 11 la fila dice "Por clase desde el 11" en Cuota y el total ya no es la cuota', /Por clase desde el 11/.test(ana[2]) && dinero(ana[5]) !== 548000 && dinero(ana[5]) > 0, ana);
    const tj = await tarjetas(p);
    ok('Dia 11 la tarjeta Adeudan suma lo que debe hasta hoy (no el mes entero)', /1 alumno adeuda/.test(tj[3]) && dinero(tj[3].split(' ')[0]) === dinero(ana[6]) && dinero(ana[6]) < dinero(ana[5]), [tj[3], ana]);
    await abrirDetalle(p, 'Ana Gómez');
    let d = await detalle(p);
    ok('Dia 11 detalle: "Pasó a por clase el 11/12 (no pagó la membresía)" y sin bloque Membresía ni Recalcular', d.includes('Pasó a por clase el 11/12 (no pagó la membresía)') && !/Recalcular/.test(d) && (await p.locator('#cobm h4', { hasText: /^Membresía( \(estimada\))?$/i }).count()) === 0 && /Por clase/i.test(d), d);
    ok('Dia 11 mientras adeuda no se ofrece "Volver a membresía"', await p.locator('#cobm [data-mc=volverAMembresia]').count() === 0);
    await cerrarDetalle(p);
    // sacar la marca: sigue por clase
    await tocar(p, 'Ana Gómez');
    m = await marca(p, 'i1', '2026-12');
    ok('Dia 11 sacar la marca conserva porClase (queda pagado por clase) y borra adeuda', m && !('adeuda' in m) && m.porClase?.['a-1'] === '2026-12-11', m);
    ana = (await filas(p)).find(f => /Ana Gómez/.test(f[0]));
    ok('Dia 11 sigue "Por clase desde el 11" aunque ya no deba', /Por clase desde el 11/.test(ana[2]) && !/Adeuda/.test(ana[0]), ana);
    await abrirDetalle(p, 'Ana Gómez');
    d = await detalle(p);
    ok('Dia 11 detalle: "Pagado por clase, Pasó a por clase el 11/12" y botón "Volver a membresía"', d.includes('Pagado por clase. Pasó a por clase el 11/12') && await p.locator('#cobm [data-mc=volverAMembresia]').count() === 1, d);
    const pregunta = p.locator('#cobm .salida');
    await p.click('#cobm [data-mc=volverAMembresia]'); await p.waitForTimeout(200);
    ok('Dia 11 "Volver a membresía": pide confirmar y no cambia nada', /¿Seguro\?/.test(await pregunta.innerText()) && (await marca(p, 'i1', '2026-12')).porClase?.['a-1'] === '2026-12-11');
    await pregunta.locator('button', { hasText: 'Cancelar' }).click(); await p.waitForTimeout(200);
    ok('Dia 11 "Cancelar" deja todo igual', (await pregunta.count()) === 0 && (await marca(p, 'i1', '2026-12')).porClase?.['a-1'] === '2026-12-11');
    await p.click('#cobm [data-mc=volverAMembresia]'); await p.waitForTimeout(150);
    await pregunta.locator('button', { hasText: 'Sí' }).click(); await p.waitForTimeout(250);
    ok('Dia 11 confirmado, todavía no escribe (falta "Guardar cambios")', (await marca(p, 'i1', '2026-12')).porClase?.['a-1'] === '2026-12-11');
    await guardarDetalle(p);
    m = await marca(p, 'i1', '2026-12');
    ok('Dia 11 al guardar borra porClase (no queda vacío) y conserva las cuotas', m && !('porClase' in m) && !('adeuda' in m) && Object.keys(m.cuotas).length === 3, m);
    ana = (await filas(p)).find(f => /Ana Gómez/.test(f[0]));
    ok('Dia 11 Ana vuelve a pagar la cuota ($548.000)', dinero(ana[2]) === 548000 && dinero(ana[5]) === 548000 && !/Por clase/.test(ana[2]), ana);
    // marca puesta antes (por otro lado) sin porClase: al abrir Cobros se anota sola
    await p.evaluate(() => { window.__DB['agendas/i1'].cobros['2026-12'].adeuda = { 'a-3': true }; window.__fire(); });
    await ir(p, 'semana'); await ir(p, 'cobros');
    m = await marca(p, 'i1', '2026-12');
    ok('Dia 11 abrir Cobros anota porClase de quien ya estaba marcado (Luis)', m?.porClase?.['a-3'] === '2026-12-11' && m?.adeuda?.['a-3'] === true, m);
    // el diálogo: una recuperación retenida
    await p.evaluate(() => { const D = window.__DB; D['agendas/i1'].exc['c3|2026-12-03'] = { ausentes: ['a-3'], recup: ['a-3'] }; D['agendas/i1'].exc['c1|2026-12-10'] = { extra: ['a-3'], usaRecup: { 'a-3': 'i1|c3|2026-12-03' } }; window.__fire(); });
    await abrirClase(p, 'i1', 'c1', '2026-12-10');
    ok('Dia 11 diálogo: "Recuperación perdida: el mes pasó a por clase" cuando el mes pasó a por clase', /Recuperación perdida: el mes pasó a por clase/.test(await p.locator('#df').innerText()), await p.locator('#df').innerText());
    await p.keyboard.press('Escape'); await p.waitForTimeout(250);
    ok('Dia 11 sin errores de página', errs.length === 0, errs);
  } catch (er) { ok('Dia 11 flujo', false, String(er.message).split('\n')[0]); }
  await ctx.close();
}

/* Diálogo con la recuperación en espera (antes del 10) */
async function dialogo(b) {
  const { ctx, p, errs } = await abrir(b, 'pablo@x.com');
  try {
    await prepararDeudas(p);
    await p.evaluate(() => {
      const D = window.__DB;
      D['agendas/i1'].exc['c3|2026-12-03'] = { ausentes: ['a-3'], recup: ['a-3'] };
      D['agendas/i1'].exc['c1|2026-12-10'] = { extra: ['a-3'], usaRecup: { 'a-3': 'i1|c3|2026-12-03' } };
      D['agendas/i1'].cobros = { '2026-12': { creada: '2026-12-02', adeuda: { 'a-3': true } } };
      window.__fire();
    });
    await abrirClase(p, 'i1', 'c1', '2026-12-10');
    ok('Diálogo: "Recuperación en espera: adeuda la cuota, se cobra aparte"', /Recuperación en espera: adeuda la cuota, se cobra aparte/.test(await p.locator('#df').innerText()), await p.locator('#df').innerText());
    await p.keyboard.press('Escape'); await p.waitForTimeout(250);
    await p.evaluate(() => { delete window.__DB['agendas/i1'].cobros['2026-12'].adeuda; window.__fire(); });
    await abrirClase(p, 'i1', 'c1', '2026-12-10');
    ok('Diálogo: sin deuda vuelve la ficha "Usa recuperación" y desaparece el aviso', await p.locator('#df button[data-x=recup]').count() === 1 && !/en espera/.test(await p.locator('#df').innerText()));
    await p.keyboard.press('Escape'); await p.waitForTimeout(250);
    // la ficha del alumno (Alumnos): con la deuda, la recuperación está en espera y la clase donde se usaría se cobra aparte
    await p.evaluate(() => { window.__DB['agendas/i1'].cobros['2026-12'].adeuda = { 'a-3': true }; window.__fire(); });
    await p.waitForTimeout(250);
    await p.evaluate(() => { location.hash = '#alumnos'; }); await p.waitForTimeout(400);
    await p.click('button[data-a=aluVer][data-id="a-3"]'); await p.waitForTimeout(300);
    const ficha = (await p.locator('#aluVer').innerText()).replace(/\s+/g, ' ');
    ok('Ficha del alumno: "⚠ Clase del 10/12: recuperación en espera (adeuda la cuota), se cobra aparte"', ficha.includes('Clase del 10/12: recuperación en espera (adeuda la cuota), se cobra aparte'), ficha.slice(-260));
    await p.evaluate(() => { delete window.__DB['agendas/i1'].cobros['2026-12'].adeuda; delete window.__DB['agendas/i1'].exc['c1|2026-12-10']; window.__fire(); });
    await p.waitForTimeout(300);
    const ficha2 = (await p.locator('#aluVer').innerText()).replace(/\s+/g, ' ');
    ok('Ficha del alumno: sin deuda aparece la recuperación "Disponible"', ficha2.includes('Disponible, vence el 18/12'), ficha2.slice(-200));
    await p.evaluate(() => { window.__DB['agendas/i1'].cobros['2026-12'].adeuda = { 'a-3': true }; window.__fire(); });
    await p.waitForTimeout(300);
    ok('Ficha del alumno: con deuda dice "En espera hasta que pague la cuota"', (await p.locator('#aluVer').innerText()).includes('En espera hasta que pague la cuota'));
    ok('Diálogo sin errores de página', errs.length === 0, errs);
  } catch (er) { ok('Diálogo flujo', false, String(er.message).split('\n')[0]); }
  await ctx.close();
}

/* Deuda anterior (enero 2027) */
async function anterior(b) {
  const { ctx, p, errs } = await abrir(b, 'pablo@x.com', 1280, '2027-01-12T10:00:00-03:00');
  try {
    await prepararDeudas(p);
    await p.evaluate(() => { window.__DB['agendas/i1'].cobros = { '2026-12': { creada: '2026-12-02', adeuda: { 'a-3': true } } }; window.__fire(); });
    await ir(p, 'cobros');
    const luis = (await filas(p)).find(f => /Luis Díaz/.test(f[0]));
    const calculado = await p.evaluate(async () => (await import('/js/cobros.js?v=2.3.0')).deudaAnterior('i1', 'a-3', '2027-01', '2027-01-12'));
    ok('Anterior: Luis muestra la deuda anterior de diciembre en su fila', calculado > 0 && dinero(luis[7]) === calculado && /Adeuda/.test(luis[0]), [luis, calculado]);
    ok('Anterior: no tiene la marca del mes (casilla sin tildar)', !((await filaDe(p, 'Luis Díaz')).marcada));
    const t = await tarjetas(p);
    ok('Anterior: la tarjeta Adeudan suma la deuda anterior', t[3] === '$' + String(calculado).replace(/\B(?=(\d{3})+$)/g, '.') + ' 1 alumno adeuda', [t[3], calculado]);
    
    ok('Anterior: Luis tiene su tarjeta en "Lo que deben"', (await deudores(p)).join() === 'Luis Díaz', await deudores(p));
    
    await abrirDetalle(p, 'Luis Díaz');
    const viejo = await p.locator('#cobm .mk-mes[data-k="2026-12"]').innerText();
    ok('Anterior: la cuenta muestra la deuda de diciembre con su monto', /Diciembre/i.test(viejo) && dinero(viejo.split('$')[1]) === calculado, viejo);
    await cerrarDetalle(p);
    // diciembre ya pasó: la casilla de diciembre sigue habilitada y la deuda no se muestra como anterior en diciembre
    await p.click('button[data-a=cobMes][data-p="-1"]'); await p.waitForTimeout(400);
    const dic = (await filas(p)).find(f => /Luis Díaz/.test(f[0]));
    ok('Anterior: en diciembre (mes pasado) la casilla está tildada y se puede sacar; sin deuda anterior', (await filaDe(p, 'Luis Díaz')).marcada && dic[7] === '', dic);
    await tocar(p, 'Luis Díaz');
    ok('Anterior: sacar la marca de diciembre borra la deuda', JSON.stringify((await marca(p, 'i1', '2026-12')).adeuda ?? null) === 'null');
    await p.click('button[data-a=cobMes][data-p="1"]'); await p.waitForTimeout(400);
    ok('Anterior: ya no hay deuda anterior en enero', (await filas(p)).every(f => f[7] === ''));
    ok('Anterior sin errores de página', errs.length === 0, errs);
  } catch (er) { ok('Anterior flujo', false, String(er.message).split('\n')[0]); }
  await ctx.close();
}

/* Copia pública: sin recuperaciones de quien debe */
async function copiaPublica(b) {
  const { ctx, p, errs } = await abrir(b, 'pablo@x.com');
  try {
    const r = await p.evaluate(async () => {
      const { copiaPublica } = await import('/js/firebase.js?v=2.3.0');
      const base = cobros => ({ clases: { c1: { dia: 3, desde: '2026-11-30', hora: '18:00', sede: 's1', cupo: 4, alumnos: ['a-1', 'a-2'] } },
        exc: { 'c1|2026-12-03': { ausentes: ['a-1', 'a-2'], recup: ['a-1', 'a-2'] } }, cobros });
      const rc = a => copiaPublica(a).exc['c1|2026-12-03'].rc;
      return {
        sin: rc(base({})),
        adeuda: rc(base({ '2026-12': { adeuda: { 'a-1': true } } })),
        porClase: rc(base({ '2026-12': { porClase: { 'a-2': '2026-12-11' } } })),
        ambos: rc(base({ '2026-12': { adeuda: { 'a-1': true }, porClase: { 'a-2': '2026-12-11' } } })),
        otroMes: rc(base({ '2027-01': { adeuda: { 'a-1': true } } })),
        texto: JSON.stringify(copiaPublica(base({ '2026-12': { adeuda: { 'a-1': true } } })))
      };
    });
    ok('Copia pública: sin deuda se publican las dos recuperaciones', JSON.stringify(r.sin) === '["a-1","a-2"]', r.sin);
    ok('Copia pública: quien adeuda no figura en rc', JSON.stringify(r.adeuda) === '["a-2"]', r.adeuda);
    ok('Copia pública: quien pasó a por clase tampoco', JSON.stringify(r.porClase) === '["a-1"]', r.porClase);
    ok('Copia pública: si los dos deben, rc no se escribe (nunca vacío)', r.ambos === undefined, r.ambos);
    ok('Copia pública: la deuda de otro mes no toca esta recuperación', JSON.stringify(r.otroMes) === '["a-1","a-2"]', r.otroMes);
    ok('Copia pública: no publica "adeuda" ni "cobros"', !/adeuda|porClase|cobros/.test(r.texto), r.texto);
    ok('Copia pública sin errores de página', errs.length === 0, errs);
  } catch (er) { ok('Copia pública flujo', false, String(er.message).split('\n')[0]); }
  await ctx.close();
}

/* Alumno: no ve la recuperación mientras debe, ni deudas */
async function alumno(b, ancho, tag) {
  const { ctx, p, errs } = await abrir(b, null, ancho);
  try {
    await p.click('[data-w=alumno]'); await p.fill('#wb input', 'Ana'); await p.waitForTimeout(300); await p.click('[data-w=pick]'); await p.waitForTimeout(500);
    await p.evaluate(() => { window.__DB['publico/i1'].exc['c1|2026-11-26'] = { n: 1, aus: ['a-1'], rc: ['a-1'] }; window.__fire(); });
    await p.waitForTimeout(300);
    ok(`${tag} con la recuperación publicada (sin deuda) la ve`, await p.locator('#recuperaciones').count() === 1);
    await p.evaluate(() => { delete window.__DB['publico/i1'].exc['c1|2026-11-26'].rc; window.__fire(); });
    await p.waitForTimeout(300);
    ok(`${tag} si no está publicada (debe la cuota) no ve la tarjeta de recuperaciones`, await p.locator('#recuperaciones').count() === 0);
    const tabs = await p.evaluate(() => [...document.querySelectorAll('[data-tab]')].filter(a => !a.hidden).map(a => a.dataset.tab));
    ok(`${tag} no tiene la pestaña Cobros y no ve la palabra "Adeuda"`, !tabs.includes('cobros') && !/Adeuda|Deuda/.test(await p.locator('body').innerText()), tabs);
    ok(`${tag} sin errores de página`, errs.length === 0, errs);
  } catch (er) { ok(`${tag} flujo`, false, String(er.message).split('\n')[0]); }
  await ctx.close();
}

/* Celular */
async function celular(b) {
  const { ctx, p, errs } = await abrir(b, 'pablo@x.com', 375);
  try {
    await prepararDeudas(p);
    await ir(p, 'cobros');
    await tocar(p, 'Ana Gómez');
    const caja = await p.locator('#cobLista .ctar').first().boundingBox();
    ok('Celular: la tarjeta de Ana entra en la pantalla y es fácil de tocar (≥ 44 px)', caja && caja.x >= 0 && caja.x + caja.width <= 376 && caja.height >= 44, caja);
    ok('Celular: la marca se guardó', (await marca(p, 'i1', '2026-12'))?.adeuda?.['a-1'] === true);
    ok('Celular: sin scroll horizontal con la marca "Adeuda" en la fila', await p.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1));
    await abrirDetalle(p, 'Ana Gómez');
    const cd = await p.locator('#cobm .cobm-hoja').boundingBox();
    ok('Celular: el detalle con deuda entra en la pantalla', cd && cd.x >= 0 && cd.x + cd.width <= 376 && await p.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1), cd);
    ok('Celular sin errores de página', errs.length === 0, errs);
  } catch (er) { ok('Celular flujo', false, String(er.message).split('\n')[0]); }
  await ctx.close();
}

(async () => {
  const b = await chromium.launch();
  await editor(b);
  await instructor(b);
  await dia11(b);
  await dialogo(b);
  await anterior(b);
  await copiaPublica(b);
  await alumno(b, 1280, 'Alumno compu');
  await alumno(b, 375, 'Alumno celular');
  await celular(b);
  await b.close();
  console.log(`\n${total - fails}/${total} OK`);
  process.exit(fails ? 1 : 0);
})();
