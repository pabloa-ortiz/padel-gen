/* Pruebas en navegador de Ganancias (1.5.0 · C4). Uso: node ganancias.js <carpeta-con-index.html>
   Usa el mismo Firebase simulado que regresion.js (mock-reg.js). Hace falta Playwright.
   Reloj fijo: jueves 10-12-2026, 10:00. Escenario: Pablo (i1, vinculado a la academia, inst@x.com) tiene el turno c1 los
   jueves 18:00 en s1 con a-3 (40.000 por clase, 5 jueves = 200.000) y el 10-dic lo ayuda Martín (i2, inst2@x.com), que
   además tiene d1 los martes 10:00 en s2 con a-4 (10.000 por clase, 5 martes = 50.000). Costos de cancha: s1 10.000 y
   s2 5.000 por hora; ayudante 30 %; comisión de la academia s1 10 % y s2 20 %. El Editor es pablo@x.com.
   Cuentas esperadas (diciembre, estimado): i1 factura 200.000, cancha 40.000, ayudante 9.000 (neto 30.000 al 30 %) y,
   como vinculado, cobra la comisión de i2 (6.000) → le quedan 157.000. i2 factura 50.000, cancha 20.000, comisión
   (50.000 − 20.000) × 20 % = 6.000 y gana 9.000 como ayudante → le quedan 33.000.
   Cubre: el selector "Alumnos | Canchas | Ganancias", "Todos" (Editor), un instructor, el detalle del ayudante, las marcas
   "Pagado" y "Comisión pagada" (Editor, líder, autónomo; "Antes / ahora"; desmarcar), que el ayudante y el vinculado no
   puedan marcar, la tarjeta Academia sin vincular, el aviso sin porcentajes, el mes anterior, el respaldo de ida y vuelta,
   la copia pública y el celular. */
const { chromium } = require('playwright'); const fs = require('fs'); const path = require('path');
const W = process.argv[2];
if (!W) { console.log('Uso: node ganancias.js <carpeta-con-index.html>'); process.exit(2); }
const M = fs.readFileSync(path.join(__dirname, 'mock-reg.js'), 'utf8');
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json' };
const V = '?v=2.0.0';
let total = 0, fails = 0;
const ok = (n, c, x) => { total++; if (!c) fails++; console.log((c ? 'OK   ' : 'FAIL ') + n + (!c && x !== undefined ? '  → ' + JSON.stringify(x) : '')); };
async function abrir(b, email, ancho = 1280, hoy = '2026-12-10T10:00:00-03:00') {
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
  /* 2.0.0 C0: el CSS nuevo pone botones y títulos en mayúsculas (text-transform) y innerText devuelve el texto ya en mayúsculas; acá se apaga solo en la prueba para comparar el texto real */
  await ctx.addInitScript(() => addEventListener('DOMContentLoaded', () => { const e = document.createElement('style'); e.textContent = '*{text-transform:none!important}'; document.head.append(e); }));
  const p = await ctx.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message));
  await p.clock.setFixedTime(new Date(hoy));
  await p.goto('http://app.test/index.html'); await p.waitForTimeout(700);
  await p.waitForFunction(() => !document.querySelector('#bv.saliendo'), null, { timeout: 4000 }).catch(() => {}); // 2.0 detalles: la pelota ya llegó
  return { ctx, p, errs };
}
const tramo = p => [{ desde: '07:00', hasta: '23:00', p }];
const PRECIOS = [{ desde: '2026-11', desc: [10, 15, 20], sedes: { s1: tramo([40000, 20000, 15000, 10000]), s2: tramo([10000, 8000, 6000, 5000]) } }];
const PRIVADO = { canchas: [{ desde: '2026-11', ayudante: 30, comisiones: { s1: 10, s2: 20 },
  sedes: { s1: [{ desde: '07:00', hasta: '23:00', c: 10000 }], s2: [{ desde: '07:00', hasta: '23:00', c: 5000 }] } }] };
/* el escenario descrito arriba (con la academia vinculada a i1; vinculado = false la desvincula) */
const escenario = (p, vinculado = true) => p.evaluate(([pr, priv, vinc]) => {
  const D = window.__DB;
  D['config/main'].precios = pr;
  if (vinc) D['config/main'].academiaInst = 'i1'; else delete D['config/main'].academiaInst;
  D['agendas/i1'] = { clases: { c1: { dia: 3, desde: '2026-11-30', hora: '18:00', sede: 's1', cupo: 4, alumnos: ['a-3'], notas: '' } }, exc: { 'c1|2026-12-10': { ausentes: [], extra: [], ayudante: 'i2' } } };
  D['agendas/i2'] = { clases: { d1: { dia: 1, desde: '2026-11-30', hora: '10:00', sede: 's2', cupo: 4, alumnos: ['a-4'], notas: '' } }, exc: {} };
  D['privado/main'] = priv;
  window.__fire();
}, [PRECIOS, PRIVADO, vinculado]);
const poner = (p, js) => p.evaluate(x => { const D = window.__DB; new Function('D', x)(D); window.__fire(); }, js);
const ir = async (p, h) => { await p.evaluate(x => { location.hash = x; }, h); await p.waitForTimeout(700); };
const irAGanancias = async p => { await ir(p, 'cobros'); await p.click('[data-a=cobVista][data-v=ganancias]'); await p.waitForTimeout(400); };
const db = (p, ruta) => p.evaluate(r => JSON.parse(JSON.stringify(window.__DB[r] ?? null)), ruta);
const texto = (p, sel) => p.locator(sel).innerText();
/* ¿la marca "Pagado" / "Pagada" lleva el ícono de listo? (2.0 C9: antes era el signo ✓ en el texto) */
const conIcono = async lugar => (await lugar.locator('svg').count()) > 0;
const escrituras = p => p.evaluate(() => window.__WRITES.length);
const botonAyu = p => p.locator('[data-a=ganPagoAyu][data-k="i1|i2"]');
const botonCom = (p, id) => p.locator(`[data-a=ganPagoCom][data-k="${id}"]`);

/* 1. Editor: "Todos", un instructor y el detalle del ayudante */
async function editor(b) {
  const { ctx, p, errs } = await abrir(b, 'pablo@x.com');
  try {
    await escenario(p); await ir(p, 'cobros');
    ok('Selector: aparece "Alumnos | Cancha | Comisiones"', (await p.locator('.cob-vista button').allTextContents()).join('|') === 'Alumnos|Cancha|Comisiones');
    await p.click('[data-a=cobVista][data-v=ganancias]'); await p.waitForTimeout(400);
    ok('Ganancias: Ganancias queda activo y las otras vistas no se dibujan', await p.getAttribute('[data-v=ganancias]', 'aria-pressed') === 'true' && await p.locator('#cobDeb').count() === 0 && await p.locator('#canBody').count() === 0);
    ok('Todos: el Editor ve el selector de instructor y una fila por instructor', await p.locator('select[data-ci]').count() === 1 && await p.locator('[data-a=ganInst]').count() === 2);
    const [fac, can, com, ayu, que, queEt] = [await texto(p, '#ganFac'), await texto(p, '#ganCan'), await texto(p, '#ganCom'), await texto(p, '#ganAyu'), await texto(p, '#ganQue'), await texto(p, '#ganQueEt')];
    ok('Todos: tarjetas Facturado $250.000, Cancha $60.000, Comisiones $6.000, Ayudantes $9.000, Queda $190.000', [fac, can, com, ayu, que].join('|') === '$250.000|$60.000|$6.000|$9.000|$190.000', [fac, can, com, ayu, que]);
    ok('Todos: el mes en curso se marca "estimado"', /estimada/.test(queEt), queEt);
    const f1 = await texto(p, '.gan-sede:has([data-k=i1][data-a=ganInst])'), f2 = await texto(p, '.gan-sede:has([data-k=i2][data-a=ganInst])');
    ok('Todos: fila de Pablo (vinculado) = 200.000, 40.000, +6.000, 9.000, 157.000', /\$200\.000/.test(f1) && /\$40\.000/.test(f1) && /\+ \$6\.000/.test(f1) && /\$9\.000/.test(f1) && /\$157\.000/.test(f1), f1);
    ok('Todos: fila de Martín (autónomo) = 50.000, 20.000, 6.000, 0, 33.000', /\$50\.000/.test(f2) && /\$20\.000/.test(f2) && /\$6\.000/.test(f2) && /\$33\.000/.test(f2), f2);
    ok('Todos: con la academia vinculada no hay tarjeta "Academia"', !/Academia/.test(await texto(p, '#ganCont')));
    /* un instructor: tocar su nombre */
    await p.click('[data-a=ganInst][data-k=i1]'); await p.waitForTimeout(300);
    ok('Un instructor: tocar la fila elige a ese instructor en el selector', await p.locator('select[data-ci]').inputValue() === 'i1');
    const [f, c, ce, a, q] = [await texto(p, '#ganFac'), await texto(p, '#ganCan'), await texto(p, '#ganComEt'), await texto(p, '#ganAyu'), await texto(p, '#ganQue')];
    ok('Un instructor (vinculado): Facturado $200.000, Cancha $40.000, "Lo que recibís", Ayudantes $9.000, Queda $157.000', [f, c, ce, a, q].join('|') === '$200.000|$40.000|Lo que recibís|$9.000|$157.000', [f, c, ce, a, q]);
    const sedes = await texto(p, '#ganCont');
    ok('Un instructor: la tabla por sede muestra s1 con facturado y cancha, y no tiene columna de comisión propia', /Sede 1|Paraná Soccer Club Norte/.test(sedes) && /\$160\.000/.test(sedes) && !/Comisión del mes/.test(sedes), sedes);
    ok('Un instructor (vinculado): lista la comisión de Martín ($6.000, sin pagar)', /Comisiones que cobrás/.test(sedes) && /Martín/.test(sedes) && /Sin pagar/.test(sedes));
    ok('Un instructor: el bloque Ayudantes lista a Martín con 1 clase y $9.000', /Ayudantes/.test(sedes) && /1 clase/.test(sedes) && /\$9\.000/.test(sedes));
    /* detalle del ayudante */
    await p.click('[data-a=ganVer][data-k="i1|i2"]'); await p.waitForTimeout(250);
    const det = await texto(p, '#ganDet');
    ok('Detalle: la clase del 10-dic con valor $40.000 − cancha $10.000 = $30.000 (30%) y monto $9.000', /jue 10\/12, 18:00/.test(det) && /Clase \$40\.000 − cancha \$10\.000 = \$30\.000 \(30%\)/.test(det) && /\$9\.000/.test(det), det);
    await p.click('[data-a=ganCerrar]'); await p.waitForTimeout(200);
    ok('Detalle: "Cerrar" lo cierra', await p.locator('#ganDet').count() === 0);
    ok('Ganancias: sin errores de página', errs.length === 0, errs);
  } catch (er) { ok('Editor flujo', false, String(er.message).split('\n')[0]); }
  await ctx.close();
}

/* 2. marcas: Pagado al ayudante y Comisión pagada, "Antes / ahora" y desmarcar */
async function marcas(b) {
  const { ctx, p, errs } = await abrir(b, 'pablo@x.com');
  try {
    await escenario(p); await irAGanancias(p); await p.selectOption('select[data-ci]', 'i1'); await p.waitForTimeout(300);
    const antes = await escrituras(p);
    await botonAyu(p).click(); await p.waitForTimeout(500);
    ok('Pagado al ayudante (Editor): guarda pagoAyudante["2026-12|i2"] = { m: 9000 } en la agenda del líder', JSON.stringify((await db(p, 'agendas/i1')).pagoAyudante) === JSON.stringify({ '2026-12|i2': { m: 9000 } }), (await db(p, 'agendas/i1')).pagoAyudante);
    ok('Pagado al ayudante: escribió una sola vez (agenda privada y pública)', await escrituras(p) === antes + 2, await escrituras(p) - antes);
    ok('Pagado al ayudante: la copia pública no lleva pagoAyudante ni pagoComision', !/pagoAyudante|pagoComision|2026-12\|i2/.test(JSON.stringify(await db(p, 'publico/i1'))));
    ok('Pagado al ayudante: el botón queda "✓ Pagado" y los datos de la agenda se conservan', /Pagado/.test(await botonAyu(p).innerText()) && await conIcono(botonAyu(p)) && !!(await db(p, 'agendas/i1')).clases.c1 && !!(await db(p, 'agendas/i1')).exc['c1|2026-12-10']);
    /* cambia el costo de cancha: 9.000 pasa a 8.400 */
    await poner(p, "D['privado/main'].canchas[0].sedes.s1[0].c=12000");
    const fAyu = await texto(p, '.gan-sede:has([data-a=ganPagoAyu])');
    ok('Antes/ahora: "Antes $9.000, ahora $8.400" y sigue marcado', /Antes \$9\.000, ahora \$8\.400/.test(fAyu) && /Pagado/.test(fAyu) && await conIcono(botonAyu(p)), fAyu);
    await botonAyu(p).click(); await p.waitForTimeout(500);
    ok('Desmarcar: tocar de nuevo lo saca y sin marcas el campo no queda en la agenda', !('pagoAyudante' in (await db(p, 'agendas/i1'))), (await db(p, 'agendas/i1')).pagoAyudante);
    await botonAyu(p).click(); await p.waitForTimeout(500);
    ok('Marcar otra vez guarda el monto nuevo (8.400) y sin aviso de cambio', (await db(p, 'agendas/i1')).pagoAyudante['2026-12|i2'].m === 8400 && !/Antes/.test(await texto(p, '.gan-sede:has([data-a=ganPagoAyu])')));
    await poner(p, "D['privado/main'].canchas[0].sedes.s1[0].c=10000");
    /* comisión de Martín */
    await p.selectOption('select[data-ci]', 'i2'); await p.waitForTimeout(300);
    const cont = await texto(p, '#ganCont');
    ok('Autónomo: la tabla por sede trae % y comisión (s2: 50.000 − 20.000 = 30.000 × 20 % = $6.000)', /20%/.test(cont) && /\$30\.000/.test(cont) && /Comisión del mes/.test(cont) && /\$6\.000/.test(cont), cont);
    ok('Autónomo: no ve "Comisiones que cobrás" y ve "Como ayudante" de Pablo (marcado con $8.400, ahora $9.000)', !/Comisiones que cobrás/.test(cont) && /Como ayudante/.test(cont) && /Pablo/.test(cont) && /\$8\.400/.test(cont), cont);
    ok('Autónomo: Facturado $50.000, Cancha $20.000, Comisión $6.000, Como ayudante, Queda $33.000', [await texto(p, '#ganFac'), await texto(p, '#ganCan'), await texto(p, '#ganCom'), await texto(p, '#ganAyuEt'), await texto(p, '#ganQue')].join('|') === '$50.000|$20.000|$6.000|Como ayudante|$33.000', [await texto(p, '#ganFac'), await texto(p, '#ganCan'), await texto(p, '#ganCom'), await texto(p, '#ganAyuEt'), await texto(p, '#ganQue')]);
    await botonCom(p, 'i2').click(); await p.waitForTimeout(500);
    ok('Comisión pagada (Editor): guarda pagoComision["2026-12"] = { m: 6000 } en la agenda de Martín', JSON.stringify((await db(p, 'agendas/i2')).pagoComision) === JSON.stringify({ '2026-12': { m: 6000 } }), (await db(p, 'agendas/i2')).pagoComision);
    ok('Comisión pagada: la copia pública de Martín no la lleva', !/pagoComision/.test(JSON.stringify(await db(p, 'publico/i2'))));
    ok('Comisión pagada: el botón queda "✓ Comisión pagada" y la marca de i1 no cambió', /Comisión pagada/.test(await botonCom(p, 'i2').innerText()) && await conIcono(botonCom(p, 'i2')) && !('pagoComision' in (await db(p, 'agendas/i1'))));
    await poner(p, "D['privado/main'].canchas[0].comisiones.s2=30");
    ok('Comisión pagada: si cambia el %, avisa "Antes $6.000, ahora $9.000"', /Antes \$6\.000, ahora \$9\.000/.test(await texto(p, '#ganCont')), await texto(p, '#ganCont'));
    await poner(p, "D['privado/main'].canchas[0].comisiones.s2=20");
    await botonCom(p, 'i2').click(); await p.waitForTimeout(500);
    ok('Comisión pagada: tocar de nuevo la desmarca (sin campo en la agenda)', !('pagoComision' in (await db(p, 'agendas/i2'))));
    await botonCom(p, 'i2').click(); await p.waitForTimeout(500);
    /* el vinculado ve la comisión de Martín como pagada */
    await p.selectOption('select[data-ci]', 'i1'); await p.waitForTimeout(300);
    ok('Vinculado: la comisión de Martín figura "✓ Pagada" (solo lectura, sin botón)', /Pagada\./.test(await texto(p, '#ganCont')) && await conIcono(p.locator('#ganCont .pagado-ok')) && await p.locator('[data-a=ganPagoCom]').count() === 0);
    ok('Marcas: sin errores de página', errs.length === 0, errs);
  } catch (er) { ok('Marcas flujo', false, String(er.message).split('\n')[0]); }
  await ctx.close();
}

/* 3. instructores: el líder marca al ayudante; el ayudante y el vinculado no pueden marcar lo que no es suyo */
async function instructores(b) {
  const a = await abrir(b, 'inst@x.com');
  try {
    await escenario(a.p); await irAGanancias(a.p);
    ok('Pablo (instructor vinculado): sin selector de instructor y ve lo suyo', await a.p.locator('select[data-ci]').count() === 0 && await texto(a.p, '#ganFac') === '$200.000' && await texto(a.p, '#ganQue') === '$157.000', [await texto(a.p, '#ganFac'), await texto(a.p, '#ganQue')]);
    ok('Pablo: el botón "Pagado" al ayudante está habilitado (el líder paga)', await botonAyu(a.p).isEnabled());
    await botonAyu(a.p).click(); await a.p.waitForTimeout(500);
    ok('Pablo: marca "Pagado" al ayudante en su agenda', (await db(a.p, 'agendas/i1')).pagoAyudante?.['2026-12|i2']?.m === 9000, (await db(a.p, 'agendas/i1')).pagoAyudante);
    ok('Pablo: no ve el botón "Comisión pagada" (es el vinculado, no paga comisión)', await a.p.locator('[data-a=ganPagoCom]').count() === 0);
    const antes = await escrituras(a.p);
    await a.p.evaluate(async v => { const g = await import('/js/vistas/cobros-ganancias.js' + v); g.alternarPagoComision('i2'); }, V);
    await a.p.waitForTimeout(400);
    ok('Pablo (vinculado): no puede marcar la comisión de Martín (no escribe nada)', await escrituras(a.p) === antes && !('pagoComision' in (await db(a.p, 'agendas/i2'))));
    ok('Pablo: sin errores de página', a.errs.length === 0, a.errs);
  } catch (er) { ok('Líder flujo', false, String(er.message).split('\n')[0]); }
  await a.ctx.close();
  const o = await abrir(b, 'inst2@x.com');
  try {
    await escenario(o.p); await poner(o.p, "D['agendas/i1'].pagoAyudante={'2026-12|i2':{m:9000}}");
    await irAGanancias(o.p);
    ok('Martín (autónomo): ve lo suyo (Facturado $50.000, Queda $33.000) sin selector', await o.p.locator('select[data-ci]').count() === 0 && await texto(o.p, '#ganFac') === '$50.000' && await texto(o.p, '#ganQue') === '$33.000', [await texto(o.p, '#ganFac'), await texto(o.p, '#ganQue')]);
    ok('Martín: "Como ayudante" de Pablo figura "✓ Pagado" y no tiene botón', /Pagado\./.test(await texto(o.p, '#ganCont')) && await conIcono(o.p.locator('#ganCont .pagado-ok')) && await o.p.locator('[data-a=ganPagoAyu]').count() === 0);
    ok('Martín: puede marcar su propia "Comisión pagada"', await botonCom(o.p, 'i2').isEnabled());
    await botonCom(o.p, 'i2').click(); await o.p.waitForTimeout(500);
    ok('Martín: la marca queda en su agenda', (await db(o.p, 'agendas/i2')).pagoComision?.['2026-12']?.m === 6000, (await db(o.p, 'agendas/i2')).pagoComision);
    const antes = await escrituras(o.p);
    await o.p.evaluate(async v => { const g = await import('/js/vistas/cobros-ganancias.js' + v); g.alternarPagoAyudante('i1|i2'); }, V);
    await o.p.waitForTimeout(400);
    ok('Martín: no puede desmarcar lo que le paga Pablo (no escribe nada)', await escrituras(o.p) === antes && !!(await db(o.p, 'agendas/i1')).pagoAyudante?.['2026-12|i2']);
    ok('Martín: sin errores de página', o.errs.length === 0, o.errs);
  } catch (er) { ok('Ayudante flujo', false, String(er.message).split('\n')[0]); }
  await o.ctx.close();
}

/* 4. academia sin vincular, sin porcentajes y mes anterior */
async function variantes(b) {
  const { ctx, p, errs } = await abrir(b, 'pablo@x.com');
  try {
    await escenario(p, false); await irAGanancias(p);
    const cont = await texto(p, '#ganCont');
    ok('Sin vincular: cada instructor le paga su comisión a la academia ($16.000 y $6.000)', /le paga a la academia/.test(cont) && /\$16\.000/.test(cont) && /\$6\.000/.test(cont), cont);
    ok('Sin vincular: Comisiones $22.000 (la pagan los dos)', await texto(p, '#ganCom') === '$22.000');
    await p.selectOption('select[data-ci]', 'i1'); await p.waitForTimeout(300);
    ok('Sin vincular: Pablo también paga comisión (s1: (200.000 − 40.000) × 10 % = $16.000) y tiene su botón', /Comisión del mes/.test(await texto(p, '#ganCont')) && await botonCom(p, 'i1').isEnabled() && await texto(p, '#ganQue') === '$135.000', [await texto(p, '#ganQue')]);
    /* sin porcentajes */
    await poner(p, "delete D['privado/main']");
    ok('Sin porcentajes: avisa y la comisión es $0', /No hay porcentajes cargados para este mes \(Ajustes → Canchas y porcentajes\)/.test(await texto(p, '#ganCont')) && await texto(p, '#ganCom') === '$0');
    await escenario(p);
    /* mes anterior (noviembre): sin clases, sin "estimado" */
    await p.selectOption('select[data-ci]', ''); await p.waitForTimeout(250);
    await p.click('[data-a=cobMes][data-p="-1"]'); await p.waitForTimeout(400);
    ok('Mes anterior: muestra noviembre, se dibuja sin errores y ya no dice "estimado"', /nov 2026/i.test(await texto(p, '.mes-actual')) && !/estimado/.test(await texto(p, '#ganQueEt')) && errs.length === 0, [await texto(p, '.mes-actual'), errs]);
    await p.click('[data-a=cobMes][data-p="1"]'); await p.waitForTimeout(300);
    ok('Mes actual: vuelve diciembre con los mismos números', await texto(p, '#ganFac') === '$250.000');
    await p.click('[data-a=cobVista][data-v=alumnos]'); await p.waitForTimeout(300);
    ok('Selector: volver a Alumnos dibuja "Lo que deben"', await p.locator('#cobDeb').count() === 1);
    ok('Variantes: sin errores de página', errs.length === 0, errs);
  } catch (er) { ok('Variantes flujo', false, String(er.message).split('\n')[0]); }
  await ctx.close();
}

/* 5. respaldo de ida y vuelta */
async function respaldo(b) {
  const { ctx, p, errs } = await abrir(b, 'pablo@x.com');
  try {
    await escenario(p);
    await poner(p, "D['agendas/i1'].pagoAyudante={'2026-12|i2':{m:9000}};D['agendas/i2'].pagoComision={'2026-12':{m:6000}}");
    await ir(p, 'ajustes');
    const [dl] = await Promise.all([p.waitForEvent('download'), p.evaluate(async v => { const a = await import('/js/vistas/ajustes.js' + v); a.exportar(); }, V)]);
    const json = JSON.parse(fs.readFileSync(await dl.path(), 'utf8'));
    ok('Respaldo: exporta pagoAyudante y pagoComision', json.agendas.i1.pagoAyudante['2026-12|i2'].m === 9000 && json.agendas.i2.pagoComision['2026-12'].m === 6000);
    ok('Respaldo: un instructor sin marcas no lleva los campos', !('pagoComision' in json.agendas.i1) && !('pagoAyudante' in json.agendas.i2));
    await poner(p, "delete D['agendas/i1'].pagoAyudante;delete D['agendas/i2'].pagoComision");
    await p.evaluate(async ([j, v]) => { const e = await import('/js/estado.js' + v), a = await import('/js/vistas/ajustes.js' + v); e.estado.confirmarImportacion = { data: j }; await a.importar(); }, [json, V]);
    await p.waitForTimeout(500);
    ok('Respaldo: al importar vuelven las dos marcas', (await db(p, 'agendas/i1')).pagoAyudante?.['2026-12|i2']?.m === 9000 && (await db(p, 'agendas/i2')).pagoComision?.['2026-12']?.m === 6000);
    ok('Respaldo: las copias públicas importadas no las llevan', !/pagoAyudante|pagoComision/.test(JSON.stringify(await db(p, 'publico/i1')) + JSON.stringify(await db(p, 'publico/i2'))));
    ok('Respaldo: sin errores de página', errs.length === 0, errs);
  } catch (er) { ok('Respaldo flujo', false, String(er.message).split('\n')[0]); }
  await ctx.close();
}

/* 6. celular y alumno */
async function celularYAlumno(b) {
  const { ctx, p, errs } = await abrir(b, 'pablo@x.com', 375);
  try {
    await escenario(p); await irAGanancias(p);
    ok('Celular (Todos): no se desborda hacia los costados', await p.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1));
    await p.selectOption('select[data-ci]', 'i1'); await p.waitForTimeout(300);
    ok('Celular (un instructor): el botón "Pagado" entra en pantalla y no se desborda', await botonAyu(p).isVisible() && await p.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1));
    ok('Celular: sin errores de página', errs.length === 0, errs);
  } catch (er) { ok('Celular flujo', false, String(er.message).split('\n')[0]); }
  await ctx.close();
  const a = await abrir(b, null, 375);
  try {
    await escenario(a.p);
    ok('Alumno: no ve Cobros ni nada de ganancias', await a.p.locator('[data-tab=cobros]:not([hidden])').count() === 0 && !/Ganancias|Facturado/.test(await a.p.locator('body').innerText()));
    ok('Alumno: sin errores de página', a.errs.length === 0, a.errs);
  } catch (er) { ok('Alumno flujo', false, String(er.message).split('\n')[0]); }
  await a.ctx.close();
}

(async () => {
  const b = await chromium.launch();
  for (const f of [editor, marcas, instructores, variantes, respaldo, celularYAlumno]) await f(b);
  await b.close();
  console.log(`\n${total - fails}/${total} OK`);
  process.exit(fails ? 1 : 0);
})();
