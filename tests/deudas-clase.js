/* Pruebas en navegador de las deudas por clase (1.4.0 · C6). Uso: node deudas-clase.js <carpeta-con-index.html>
   Usa el mismo Firebase simulado que regresion.js (mock-reg.js). Hace falta Playwright.
   Reloj fijo: domingo 20-12-2026, 10:00 (los jueves 3, 10 y 17 ya pasaron; el 24 y el 31 son a venir).
   Juan Pérez (a-2, paga por clase) tiene 4 turnos los jueves con Pablo (i1: c1 18:00, c2 19:30, c3 10:00, c4 12:00)
   y 1 con Martín (i2: d1 15:00, d2 y d3 21:00 en la sede s2). Precios: ver prepararDeudas.
   Cubre: la casilla "Adeuda" de cada clase en el detalle de Cobros (guarda en agendas, no en publico; sacarla no deja
   vacíos), la nota "2 clases" de la tabla, la etiqueta Adeuda y la tarjeta Adeudan, el mes marcado que gana (casillas
   grises), la marca huérfana, fechas a venir y mes futuro, Instructor (solo lo suyo) y Editor (todos), el alumno y el
   celular. */
const { chromium } = require('playwright'); const fs = require('fs'); const path = require('path');
const W = process.argv[2];
if (!W) { console.log('Uso: node deudas-clase.js <carpeta-con-index.html>'); process.exit(2); }
const M = fs.readFileSync(path.join(__dirname, 'mock-reg.js'), 'utf8');
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json' };
let total = 0, fails = 0;
const ok = (n, c, x) => { total++; if (!c) fails++; console.log((c ? 'OK   ' : 'FAIL ') + n + (!c && x !== undefined ? '  → ' + JSON.stringify(x) : '')); };
async function abrir(b, email, ancho = 1280, hoy = '2026-12-20T10:00:00-03:00') {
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
  await p.evaluate(async ([i, c, f]) => { const d = await import('/js/dialogo-clase.js?v=1.5.0'); d.abrirClase({ vista: 'editar', idInstructor: i, idClase: c, fechaTexto: f }); }, [inst, idClase, fecha]);
  await p.waitForTimeout(150);
};
const guardar = async p => { for (let i = 0; i < 3 && await p.locator('#dlg[open]').count(); i++) { await p.evaluate(() => document.querySelector('#df').requestSubmit()); await p.waitForTimeout(300); } };
const enviar1 = async p => { await p.evaluate(() => document.querySelector('#df').requestSubmit()); await p.waitForTimeout(300); };
const db = (p, ruta) => p.evaluate(r => JSON.parse(JSON.stringify(window.__DB[r] ?? null)), ruta);
const exc = (p, inst, clave) => p.evaluate(([i, c]) => JSON.parse(JSON.stringify(window.__DB['agendas/' + i].exc[c] ?? null)), [inst, clave]);
const pubExc = (p, inst, clave) => p.evaluate(([i, c]) => JSON.parse(JSON.stringify(window.__DB['publico/' + i].exc[c] ?? null)), [inst, clave]);
const cuotaDe = (p, inst, mes, alumno) => p.evaluate(([i, m, a]) => JSON.parse(JSON.stringify(window.__DB['agendas/' + i].cobros?.[m]?.cuotas?.[a] ?? null)), [inst, mes, alumno]);
const info = (p, id, hoy = '2026-12-20') => p.evaluate(async ([x, h]) => { const r = await import('/js/reglas.js?v=1.5.0'); const i = r.recuperacionesDe(x, h); return { d: i.disponibles.map(e => e.origen), u: i.usadas.length, v: i.vencidas.length, s: i.sinRespaldo.length }; }, [id, hoy]);
const ocurr = (p, fecha, idClase) => p.evaluate(async ([f, c]) => { const r = await import('/js/reglas.js?v=1.5.0'); const o = r.clasesDelDia(f).find(x => x.idClase === c); return o && { cantidad: o.cantidad, esporadicos: o.esporadicos, reemplazos: o.reemplazos, ausentesExtra: o.ausentesExtra, faltaExtra: o.faltaExtra }; }, [fecha, idClase]);
const filas = p => p.$$eval('#cobBody tr', r => r.map(x => [...x.cells].map(c => c.innerText.replace(/\s+/g, ' ').trim())));
const dinero = t => +String(t).replace(/[^\d]/g, '');

const marca = (p, inst, mes) => p.evaluate(([i, m]) => JSON.parse(JSON.stringify(window.__DB['agendas/' + i].cobros?.[m] ?? null)), [inst, mes]);
/* 2.0 C6: las cuatro "tarjetas" de 1.5.0 (Total del mes, Hasta hoy, alumnos, Adeudan) ahora son #cobTot, #cobAlf, #cobAlu y la
   tarjeta "Lo que deben" (#cobDeb y #cobDebN). Se arma el mismo texto de antes con esos datos: los números no cambian. */
const tarjetas = async p => {
  const txt = async id => (await p.locator(id).innerText()).replace(/\s+/g, ' ').trim(),
    n = +((await txt('#cobDebN')).match(/^(\d+) alumno/) || [0, 0])[1],
    cuantos = +((await txt('#cobAlu')).match(/^(\d+)/) || [0, 0])[1];
  return [`${await txt('#cobTot')} Total del mes`, `${await txt('#cobAlf')} Hasta hoy`, `${cuantos} alumnos`, `${await txt('#cobDeb')} ${n} ${n === 1 ? 'alumno adeuda' : 'alumnos adeudan'}`];
};
const casilla = (p, texto) => p.locator('#cobBody tr', { hasText: texto }).locator('input[data-a=cobAde]');
const filaDe = (p, texto) => p.locator('#cobBody tr', { hasText: texto });
const detalle = async p => (await p.locator('#cobDet').innerText()).replace(/\s+/g, ' ');
const abrirDetalle = async (p, texto) => { await p.locator('#cobBody tr', { hasText: texto }).locator('button[data-a=cobVer]').click(); await p.waitForTimeout(250); };
const tocar = async (p, texto) => { await casilla(p, texto).click(); await p.waitForTimeout(350); };
const prepararDeudas = p => p.evaluate(() => {
  const D = window.__DB;
  D['config/main'].precios = [{ desde: '2026-12', desc: [10, 15, 20], sedes: {
    s1: [{ desde: '07:00', hasta: '15:00', p: [20000, 15000, 12000, 10000] }, { desde: '15:00', hasta: '23:00', p: [22000, 16000, 13000, 11000] }],
    s2: [{ desde: '07:00', hasta: '23:00', p: [18000, 14000, 11000, 9000] }] } }];
  for (const id of ['a-1', 'a-3', 'a-4']) D['alumnos/' + id].membresias = [{ desde: '2026-11-01', hasta: '' }];
  window.__fire();
});

const casillasClase = p => p.locator('#cobDet input[data-a=cobAdeClase]');
const lineaDe = (p, texto) => p.locator('#cobDet .cob-lineas li', { hasText: texto });
const tocarClase = async (p, texto) => { await lineaDe(p, texto).locator('input[data-a=cobAdeClase]').click(); await p.waitForTimeout(350); };
const JUAN = /Juan Pérez.*Pablo/s;
const L3 = /jue 3\/12 · Jue 18:00/, L10 = /jue 10\/12 · Jue 18:00/, L24 = /jue 24\/12 · Jue 18:00/;
const deudaClases = (p, inst, mes, alumno) => p.evaluate(([i, m, a]) => JSON.parse(JSON.stringify(window.__DB['agendas/' + i].cobros?.[m]?.adeudaClase?.[a] ?? null)), [inst, mes, alumno]);

/* Editor: marcar, sacar, mes marcado, huérfana */
async function editor(b) {
  const { ctx, p, errs } = await abrir(b, 'pablo@x.com');
  try {
    await prepararDeudas(p);
    await ir(p, 'cobros');
    await abrirDetalle(p, JUAN);
    ok('Editor: el detalle tiene casillas "Adeuda" por clase', await casillasClase(p).count() > 0, await casillasClase(p).count());
    ok('Editor: la clase a venir (24/12) no tiene casilla', await lineaDe(p, L24).count() === 1 && await lineaDe(p, L24).locator('input').count() === 0);
    ok('Editor: la clase pasada (3/12) sí y sin tildar', await lineaDe(p, L3).locator('input[data-a=cobAdeClase]:not(:checked):not(:disabled)').count() === 1);
    ok('Editor: sin marcas no hay "Adeuda $…" ni etiqueta', !/Adeuda \$/.test(await detalle(p)) && await p.locator('.tag-deuda').count() === 0);
    await tocarClase(p, L3);
    await tocarClase(p, L10);
    const m = await deudaClases(p, 'i1', '2026-12', 'a-2');
    ok('Editor: tocar 2 casillas guarda cobros[mes].adeudaClase[alumno] en la agenda', m && m['c1|2026-12-03'] === true && m['c1|2026-12-10'] === true && Object.keys(m).length === 2, m);
    ok('Editor: publico/ no lleva adeudaClase ni cobros', !/adeudaClase|cobros/.test(JSON.stringify(await db(p, 'publico/i1'))));
    ok('Editor: el detalle sigue abierto tras guardar', await p.locator('#cobDet').count() === 1);
    const d = await detalle(p);
    ok('Editor: "Adeuda $32.000 de este mes · 2 clases"', d.includes('Adeuda $32.000 de este mes · 2 clases'), d);
    ok('Editor: las clases marcadas quedan tildadas y con el importe en rojo', await casillasClase(p).evaluateAll(c => c.filter(x => x.checked).length) === 2 && await lineaDe(p, L3).evaluate(li => li.classList.contains('marcada')));
    const fila = (await filas(p)).find(f => JUAN.test(f[0]));
    ok('Editor: la fila muestra "2 clases" en Adeuda y la etiqueta roja', fila && /2 clases/.test(fila[1]) && /Adeuda/.test(fila[0]), fila);
    ok('Editor: la casilla del mes sigue sin tildar', !(await casilla(p, JUAN).isChecked()));
    const t = await tarjetas(p);
    ok('Editor: la tarjeta Adeudan suma $32.000 · 1 alumno', t[3] === '$32.000 1 alumno adeuda', t);
    await p.locator('#cobDet button[data-a=cobCerrar]').click(); await p.waitForTimeout(200);
    await p.click('button[data-a=cobSoloDeudores]'); await p.waitForTimeout(250);
    ok('Editor: "Solo deudores" deja a Juan', (await filas(p)).length === 1 && JUAN.test((await filas(p))[0][0]), await filas(p));
    await p.click('button[data-a=cobSoloDeudores]'); await p.waitForTimeout(250);
    /* sin tocar la recuperación: la marca de clase no cambia el paso a por clase ni lo que se publica */
    ok('Editor: la marca de clase no anota porClase', !(await marca(p, 'i1', '2026-12')).porClase);
    /* mes marcado gana */
    await tocar(p, JUAN);
    await abrirDetalle(p, JUAN);
    const dm = await detalle(p);
    ok('Editor: con el mes marcado las clases marcadas quedan grises, tildadas y con la nota', await casillasClase(p).evaluateAll(c => c.filter(x => x.checked && x.disabled).length) === 2 && (dm.match(/Incluida en el mes adeudado/g) || []).length === 2, dm);
    ok('Editor: con el mes marcado no se puede marcar otra clase', await casillasClase(p).evaluateAll(c => c.every(x => x.disabled)));
    ok('Editor: el mes marcado debe lo mismo que antes ("Hasta hoy"), sin duplicar las clases', /Adeuda \$\d/.test(dm) && !/ · 2 clases/.test(dm.split('Total del mes')[0]), dm.slice(0, 200));
    await p.locator('#cobDet button[data-a=cobCerrar]').click(); await p.waitForTimeout(200);
    await tocar(p, JUAN);
    await abrirDetalle(p, JUAN);
    ok('Editor: al sacar la marca del mes las clases vuelven a valer y a poder tocarse', (await detalle(p)).includes('Adeuda $32.000 de este mes · 2 clases') && await lineaDe(p, L3).locator('input:not(:disabled)').count() === 1);
    /* sacar marcas: no quedan vacíos */
    await tocarClase(p, L3);
    ok('Editor: sacar una clase deja la otra', JSON.stringify(await deudaClases(p, 'i1', '2026-12', 'a-2')) === '{"c1|2026-12-10":true}');
    await tocarClase(p, L10);
    const m2 = await marca(p, 'i1', '2026-12');
    ok('Editor: sacar todas borra adeudaClase (no queda vacío) y las cuotas siguen', m2 && !('adeudaClase' in m2) && Object.keys(m2.cuotas || {}).length === 3, m2);
    /* "Pagó el mes": borra la marca del mes y todas las clases de una vez */
    await tocarClase(p, L3); await tocarClase(p, L10);
    await p.evaluate(() => { window.__DB['agendas/i1'].cobros['2026-12'].adeudaClase['a-2']['c9|2026-12-09'] = true; window.__fire(); });
    await p.waitForTimeout(300);
    ok('Pagó el mes: con clases marcadas el detalle muestra el botón', await p.locator('#cobDet button[data-a=cobPagoMes]').count() === 1);
    await p.locator('#cobDet button[data-a=cobPagoMes]').click(); await p.waitForTimeout(250);
    ok('Pagó el mes: el primer toque pide confirmar (3 clases marcadas) y no guarda', /¿Seguro\? Se saca la marca del mes y 3 clases marcadas/.test(await detalle(p)) && Object.keys(await deudaClases(p, 'i1', '2026-12', 'a-2')).length === 3, await detalle(p));
    await p.locator('#cobDet button[data-a=cobPagoMesNo]').click(); await p.waitForTimeout(250);
    ok('Pagó el mes: "Cancelar" deja todo como estaba', await p.locator('#cobDet button[data-a=cobPagoMes]').count() === 1 && !/¿Seguro/.test(await detalle(p)) && Object.keys(await deudaClases(p, 'i1', '2026-12', 'a-2')).length === 3);
    await p.locator('#cobDet button[data-a=cobPagoMes]').click(); await p.waitForTimeout(250);
    await p.locator('#cobDet button[data-a=cobPagoMes]').click(); await p.waitForTimeout(400);
    const mp = await marca(p, 'i1', '2026-12');
    ok('Pagó el mes: el segundo toque borra adeudaClase del alumno (con la huérfana) y no queda vacío', mp && !('adeudaClase' in mp) && !mp.adeuda && Object.keys(mp.cuotas || {}).length === 3, mp);
    ok('Pagó el mes: el detalle sigue abierto, sin deuda y sin botón; la fila ya no figura como deudor', await p.locator('#cobDet').count() === 1 && await p.locator('#cobDet button[data-a=cobPagoMes]').count() === 0 && !/Adeuda \$/.test(await detalle(p)) && await p.locator('#cobBody tr', { hasText: JUAN }).locator('.tag-deuda').count() === 0);
    /* con la marca del mes puesta también aparece, y saca la marca del mes */
    await tocar(p, JUAN);
    ok('Pagó el mes: con el mes marcado también está el botón', await p.locator('#cobDet button[data-a=cobPagoMes]').count() === 1);
    await p.locator('#cobDet button[data-a=cobPagoMes]').click(); await p.waitForTimeout(250);
    await p.locator('#cobDet button[data-a=cobPagoMes]').click(); await p.waitForTimeout(400);
    ok('Pagó el mes: saca también la marca del mes (hoy 20/12, Juan paga por clase: no anota paso a por clase)', !(await marca(p, 'i1', '2026-12')).adeuda && !(await marca(p, 'i1', '2026-12')).porClase, await marca(p, 'i1', '2026-12'));
    /* huérfana */
    await p.evaluate(() => { const c = window.__DB['agendas/i1'].cobros['2026-12']; c.adeudaClase = { 'a-2': { 'c9|2026-12-09': true } }; window.__fire(); });
    await p.waitForTimeout(300);
    const dh = await detalle(p);
    ok('Editor: la marca huérfana se muestra "Clase marcada que ya no figura (9/12)" con su casilla tildada', dh.includes('Clase marcada que ya no figura (9/12)') && await p.locator('#cobDet li.huerfana input:checked').count() === 1, dh);
    const th = await tarjetas(p);
    ok('Editor: la huérfana no suma ($0) pero cuenta como deudor y figura la etiqueta', th[3] === '$0 1 alumno adeuda' && await p.locator('#cobBody tr', { hasText: JUAN }).locator('.tag-deuda').count() === 1, th);
    await p.locator('#cobDet li.huerfana input').click(); await p.waitForTimeout(350);
    ok('Editor: sacar la huérfana la borra', !('adeudaClase' in (await marca(p, 'i1', '2026-12'))) && await p.locator('#cobDet li.huerfana').count() === 0);
    /* línea que pasó a $0 (falta a tiempo) sigue mostrada y tildada */
    await tocarClase(p, L10);
    await p.evaluate(() => { window.__DB['agendas/i1'].exc['c1|2026-12-10'] = { ausentes: ['a-2'] }; window.__fire(); });
    await p.waitForTimeout(300);
    ok('Editor: la clase marcada que pasó a $0 (falta a tiempo) sigue en su lugar, tildada y habilitada', await lineaDe(p, L10).locator('input:checked:not(:disabled)').count() === 1);
    ok('Editor: ya no suma ni cuenta como "clase" en la tabla', !/clase/.test((await filas(p)).find(f => JUAN.test(f[0]))[1]));
    await tocarClase(p, L10);
    await p.evaluate(() => { delete window.__DB['agendas/i1'].exc['c1|2026-12-10']; window.__fire(); });
    await p.waitForTimeout(250);
    /* fecha a venir con marca a mano: no suma */
    /* mes que viene: ninguna casilla de clase */
    await p.click('button[data-a=cobMes][data-p="1"]'); await p.waitForTimeout(400);
    await abrirDetalle(p, JUAN);
    ok('Editor: en el mes que viene (todo a venir) no hay casillas de clase', await casillasClase(p).count() === 0);
    await p.click('button[data-a=cobMes][data-p="-1"]'); await p.waitForTimeout(400);
    /* Todos: marcar en la agenda de otro instructor */
    const todos = await filas(p);
    ok('Editor: con "Todos" Juan aparece con Pablo y con Martín', todos.filter(f => /Juan Pérez/.test(f[0])).length === 2, todos.map(f => f[0]));
    await abrirDetalle(p, /Juan Pérez.*Martín/s);
    await lineaDe(p, /jue 10\/12 · Jue 15:00/).locator('input[data-a=cobAdeClase]').click(); await p.waitForTimeout(350);
    ok('Editor: marca una clase en la agenda de otro instructor (Martín)', (await deudaClases(p, 'i2', '2026-12', 'a-2'))?.['d1|2026-12-10'] === true, await db(p, 'agendas/i2'));
    ok('Editor: Pablo no recibe esa marca', !(await deudaClases(p, 'i1', '2026-12', 'a-2')));
    ok('Editor: sin errores de página', errs.length === 0, errs);
  } catch (er) { ok('Editor flujo', false, String(er.message).split('\n')[0]); }
  await ctx.close();
}

/* "Pagó el mes" con un miembro pasado el día 10: sigue por clase y marca las clases pagadas */
async function pagoMiembro(b) {
  const { ctx, p, errs } = await abrir(b, 'pablo@x.com');
  try {
    await prepararDeudas(p);
    await ir(p, 'cobros');
    await tocar(p, 'Ana Gómez');
    await abrirDetalle(p, 'Ana Gómez');
    ok('Pagó el mes (miembro): se anotó que pasó a por clase el 11', (await marca(p, 'i1', '2026-12')).porClase?.['a-1'] === '2026-12-11' && (await marca(p, 'i1', '2026-12')).adeuda?.['a-1'] === true, await marca(p, 'i1', '2026-12'));
    await p.locator('#cobDet button[data-a=cobPagoMes]').click(); await p.waitForTimeout(250);
    await p.locator('#cobDet button[data-a=cobPagoMes]').click(); await p.waitForTimeout(400);
    const m = await marca(p, 'i1', '2026-12');
    ok('Pagó el mes (miembro): saca la marca, queda "por clase" y no vuelve solo a la cuota', !m.adeuda && m.porClase?.['a-1'] === '2026-12-11' && /Pagado por clase/.test(await detalle(p)), [m, (await detalle(p)).slice(0, 200)]);
    ok('Pagó el mes (miembro): sin errores de página', errs.length === 0, errs);
  } catch (er) { ok('Pagó el mes (miembro) flujo', false, String(er.message).split('\n')[0]); }
  await ctx.close();
}

/* deuda anterior: clases marcadas de un mes pasado */
async function anterior(b) {
  const { ctx, p, errs } = await abrir(b, 'pablo@x.com', 1280, '2027-01-15T10:00:00-03:00');
  try {
    await prepararDeudas(p);
    await p.evaluate(() => { window.__DB['agendas/i1'].cobros = { '2026-12': { creada: '2026-12-02', adeudaClase: { 'a-2': { 'c1|2026-12-03': true, 'c2|2026-12-10': true } } } }; window.__fire(); });
    await ir(p, 'cobros');
    const fila = (await filas(p)).find(f => JUAN.test(f[0]));
    ok('Deuda anterior: las clases marcadas de diciembre suman a "Deuda anterior" en enero ($32.000 + $32.000... c2 = 2 fijos a $16.000)', fila && dinero(fila[7]) === 32000, fila);
    ok('Deuda anterior: la fila lleva la etiqueta Adeuda aunque la casilla del mes no esté tildada', fila && /Adeuda/.test(fila[0]) && !(await casilla(p, JUAN).isChecked()), fila);
    ok('Deuda anterior: la tarjeta Adeudan la incluye', (await tarjetas(p))[3].startsWith('$32.000'), await tarjetas(p));
    await p.click('button[data-a=cobMes][data-p="-1"]'); await p.waitForTimeout(500);
    await abrirDetalle(p, JUAN);
    ok('Deuda anterior: en diciembre el detalle sigue mostrando las 2 clases tildadas', await casillasClase(p).evaluateAll(c => c.filter(x => x.checked).length) === 2);
    ok('Deuda anterior: sin errores de página', errs.length === 0, errs);
  } catch (er) { ok('Anterior flujo', false, String(er.message).split('\n')[0]); }
  await ctx.close();
}

/* Instructor: solo lo suyo */
async function instructor(b) {
  const { ctx, p, errs } = await abrir(b, 'inst@x.com');
  try {
    await prepararDeudas(p);
    await ir(p, 'cobros');
    await abrirDetalle(p, 'Juan Pérez');
    await tocarClase(p, L3);
    ok('Instructor marca una clase en SU agenda', (await deudaClases(p, 'i1', '2026-12', 'a-2'))?.['c1|2026-12-03'] === true);
    ok('Instructor no escribe nada en la agenda de otro', !(await db(p, 'agendas/i2')).cobros);
    ok('Instructor solo ve sus propias clases en el detalle (nada de Martín)', !/15:00/.test(await detalle(p)));
    ok('Instructor sin errores de página', errs.length === 0, errs);
  } catch (er) { ok('Instructor flujo', false, String(er.message).split('\n')[0]); }
  await ctx.close();
}

/* Alumno: no ve nada de deudas */
async function alumno(b, ancho, tag) {
  const { ctx, p, errs } = await abrir(b, null, ancho);
  try {
    await p.click('[data-w=alumno]'); await p.fill('#wb input', 'Juan'); await p.waitForTimeout(300); await p.click('[data-w=pick]'); await p.waitForTimeout(500);
    const tabs = await p.evaluate(() => [...document.querySelectorAll('[data-tab]')].filter(a => !a.hidden).map(a => a.dataset.tab));
    ok(`${tag} no tiene la pestaña Cobros ni ve "Adeuda"`, !tabs.includes('cobros') && !/Adeuda|Deuda/.test(await p.locator('body').innerText()), tabs);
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
    await abrirDetalle(p, JUAN);
    await tocarClase(p, L3);
    await tocarClase(p, L10);
    const caja = await lineaDe(p, L3).locator('label.cob-adeuda').boundingBox();
    ok('Celular: la casilla de la clase es fácil de tocar (≥ 32 px) y entra en la pantalla', caja && caja.x >= 0 && caja.x + caja.width <= 376 && caja.height >= 32 && caja.width >= 32, caja);
    const cd = await p.locator('#cobDet').boundingBox();
    ok('Celular: el detalle con clases marcadas entra en la pantalla, sin scroll horizontal', cd && cd.x >= 0 && cd.x + cd.width <= 376 && await p.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1), cd);
    const texto = await p.locator('#cobBody tr', { hasText: JUAN }).locator('td.ade').innerText();
    ok('Celular: la fila muestra "2 clases" junto a la casilla', /2 clases/.test(texto), texto);
    ok('Celular: sin errores de página', errs.length === 0, errs);
  } catch (er) { ok('Celular flujo', false, String(er.message).split('\n')[0]); }
  await ctx.close();
}

(async () => {
  const b = await chromium.launch();
  await editor(b);
  await pagoMiembro(b);
  await anterior(b);
  await instructor(b);
  await alumno(b, 1280, 'Alumno compu');
  await alumno(b, 375, 'Alumno celular');
  await celular(b);
  await b.close();
  console.log(`\n${total - fails}/${total} OK`);
  process.exit(fails ? 1 : 0);
})();
