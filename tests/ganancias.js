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
const V = '?v=2.3.0';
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
const texto = async (p, sel) => (await p.locator(sel).textContent()).replace(/\s+/g, ' ').trim();
const escrituras = p => p.evaluate(() => window.__WRITES.length);
/* 2.2.0: cada comisión o pago es una tarjeta que abre su cuenta; se marca la fila y se guarda con "Guardar cambios" */
const tarjeta = (p, clave) => p.locator(`#ganCont .ctar[data-k="${clave}"]`);
const textoDeTarjeta = async (p, clave) => (await tarjeta(p, clave).textContent()).replace(/\s+/g, ' ');
const abrirCuenta = async (p, clave) => {
  await p.click(`#ganCont .ctar[data-k="${clave}"] .ctar-abre`, { position: { x: 20, y: 20 } });
  await p.waitForTimeout(350);
};
const filaDePago = p => p.locator('#cobm .mk-fila');
const textoDeCuenta = async p => (await p.locator('#cobm').innerText()).replace(/\s+/g, ' ');
const cerrarCuenta = async p => { await p.click('#cobm [data-mc=cerrar]'); await p.waitForTimeout(300); };
/* toca la fila y guarda (la ventana se cierra) */
const marcar = async (p, clave) => {
  await abrirCuenta(p, clave);
  await filaDePago(p).click();
  await p.click('#cobm [data-mc=guardar]');
  await p.waitForTimeout(500);
};
const verTotal = async p => { await p.click('.cnum-abre'); await p.waitForTimeout(350); };
const numeros = async (p, ids) => Promise.all(ids.map(id => texto(p, id)));

/* 1. Editor: "Todos", un instructor y el detalle del ayudante */
async function editor(b) {
  const { ctx, p, errs } = await abrir(b, 'pablo@x.com');
  try {
    await escenario(p); await ir(p, 'cobros');
    ok('Selector: aparece "Alumnos | Cancha | Comisiones"', (await p.locator('.cob-vista button').allTextContents()).join('|') === 'Alumnos|Cancha|Comisiones');
    await p.click('[data-a=cobVista][data-v=ganancias]'); await p.waitForTimeout(400);
    ok('Ganancias: Ganancias queda activo y las otras vistas no se dibujan', await p.getAttribute('[data-v=ganancias]', 'aria-pressed') === 'true' && await p.locator('#cobDeb').count() === 0 && await p.locator('#canBody').count() === 0);
    ok('Academia: el Editor ve el selector de instructor, con una tarjeta de comisión y una de ayudante', await p.locator('select[data-ci]').count() === 1 && await tarjeta(p, 'com|i2').count() === 1 && await tarjeta(p, 'ayu|i1|i2').count() === 1);
    const todos = await numeros(p, ['#ganFac', '#ganCan', '#ganQue']);
    ok('Academia: Facturado $250.000, Cancha − $60.000, Ganancia neta $190.000', todos.join('|') === '$250.000|− $60.000|$190.000', todos);
    ok('Academia: comisión de Martín $6.000 y pago al ayudante $9.000', /\$6\.000/.test(await textoDeTarjeta(p, 'com|i2')) && /\$9\.000/.test(await textoDeTarjeta(p, 'ayu|i1|i2')));
    ok('Academia: el mes en curso se marca "estimado"', /Estimad/.test(await texto(p, '#ganQueN')));
    await verTotal(p);
    const todosLosBloques = await p.locator('#cobm .cobm-bloque').allTextContents(),
      bloques = ['Pablo', 'Martín'].map(n => todosLosBloques.find(t => t.startsWith(n)) || '');
    ok('Academia (total): Pablo (vinculado) suma 157.000, con +6.000 de comisiones y 9.000 de ayudantes', /Pablo/.test(bloques[0]) && /\$157\.000/.test(bloques[0]) && /\+ \$6\.000/.test(bloques[0]) && /\$9\.000/.test(bloques[0]), bloques[0]);
    ok('Academia (total): Martín (autónomo) suma 33.000, con −6.000 de comisión y +9.000 como ayudante', /Martín/.test(bloques[1]) && /\$33\.000/.test(bloques[1]) && /− \$6\.000/.test(bloques[1]) && /\+ \$9\.000/.test(bloques[1]), bloques[1]);
    await cerrarCuenta(p);
    /* un instructor, con el selector */
    await p.selectOption('select[data-ci]', 'i1'); await p.waitForTimeout(300);
    const uno = await numeros(p, ['#ganFac', '#ganCan', '#ganCom', '#ganAyu', '#ganQue']);
    ok('Un instructor (vinculado): Facturado $200.000, Cancha − $40.000, Comisiones + $6.000, Ayudantes − $9.000, total $157.000', uno.join('|') === '$200.000|− $40.000|+ $6.000|− $9.000|$157.000', uno);
    await verTotal(p);
    const sedes = await textoDeCuenta(p);
    ok('Un instructor: el total muestra la sede con facturado y cancha, y las comisiones que cobra de Martín', /Sede 1|Paraná Soccer Club Norte/.test(sedes) && /\$200\.000/.test(sedes) && /− \$40\.000/.test(sedes) && /Comisiones/.test(sedes) && /Martín/.test(sedes), sedes);
    await cerrarCuenta(p);
    ok('Un instructor (vinculado): la comisión de Martín está sin pagar ($6.000, estimada)', /Martín/.test(await textoDeTarjeta(p, 'com|i2')) && /Estimado/.test(await textoDeTarjeta(p, 'com|i2')));
    ok('Un instructor: la tarjeta del ayudante dice 1 clase y $9.000', /1 clase/.test(await textoDeTarjeta(p, 'ayu|i1|i2')) && /\$9\.000/.test(await textoDeTarjeta(p, 'ayu|i1|i2')));
    /* detalle del ayudante */
    await abrirCuenta(p, 'ayu|i1|i2');
    const det = await textoDeCuenta(p);
    ok('Detalle: la clase del 10-dic con valor $40.000, cancha $10.000, 30% de $30.000 y monto $9.000', /Jueves 10, 18:00/i.test(det) && /Clase \$40\.000, cancha \$10\.000/.test(det) && /30% de \$30\.000/.test(det) && /\$9\.000/.test(det), det);
    await cerrarCuenta(p);
    ok('Detalle: la cruz lo cierra', await p.locator('#cobm[open]').count() === 0);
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
    await abrirCuenta(p, 'ayu|i1|i2');
    await filaDePago(p).click(); await p.waitForTimeout(300);
    ok('Pagado al ayudante: tocar la fila todavía no escribe', await escrituras(p) === antes);
    await p.click('#cobm [data-mc=guardar]'); await p.waitForTimeout(500);
    ok('Pagado al ayudante (Editor): guarda pagoAyudante["2026-12|i2"] = { m: 9000 } en la agenda del líder', JSON.stringify((await db(p, 'agendas/i1')).pagoAyudante) === JSON.stringify({ '2026-12|i2': { m: 9000 } }), (await db(p, 'agendas/i1')).pagoAyudante);
    ok('Pagado al ayudante: escribió una sola vez (agenda privada y pública)', await escrituras(p) === antes + 2, await escrituras(p) - antes);
    ok('Pagado al ayudante: la copia pública no lleva pagoAyudante ni pagoComision', !/pagoAyudante|pagoComision|2026-12\|i2/.test(JSON.stringify(await db(p, 'publico/i1'))));
    ok('Pagado al ayudante: la tarjeta queda "Pagado" y los datos de la agenda se conservan', /Pagado/.test(await textoDeTarjeta(p, 'ayu|i1|i2')) && !!(await db(p, 'agendas/i1')).clases.c1 && !!(await db(p, 'agendas/i1')).exc['c1|2026-12-10']);
    /* cambia el costo de cancha: 9.000 pasa a 8.400 */
    await poner(p, "D['privado/main'].canchas[0].sedes.s1[0].c=12000");
    await abrirCuenta(p, 'ayu|i1|i2');
    const fAyu = await textoDeCuenta(p);
    ok('Antes/ahora: "Antes $9.000, ahora $8.400" y sigue marcado', /Antes \$9\.000, ahora \$8\.400/.test(fAyu) && (await filaDePago(p).getAttribute('aria-pressed')) === 'true', fAyu);
    await cerrarCuenta(p);
    await marcar(p, 'ayu|i1|i2');
    ok('Desmarcar: tocar de nuevo lo saca y sin marcas el campo no queda en la agenda', !('pagoAyudante' in (await db(p, 'agendas/i1'))), (await db(p, 'agendas/i1')).pagoAyudante);
    await marcar(p, 'ayu|i1|i2');
    await abrirCuenta(p, 'ayu|i1|i2');
    ok('Marcar otra vez guarda el monto nuevo (8.400) y sin aviso de cambio', (await db(p, 'agendas/i1')).pagoAyudante['2026-12|i2'].m === 8400 && !/Antes/.test(await textoDeCuenta(p)));
    await cerrarCuenta(p);
    await poner(p, "D['privado/main'].canchas[0].sedes.s1[0].c=10000");
    /* comisión de Martín */
    await p.selectOption('select[data-ci]', 'i2'); await p.waitForTimeout(300);
    await abrirCuenta(p, 'com|i2');
    const cont = await textoDeCuenta(p);
    ok('Autónomo: la comisión trae % y monto (s2: 50.000 − 20.000 = 30.000 × 20 % = $6.000)', /20%/.test(cont) && /\$30\.000/.test(cont) && /Comisión de diciembre/i.test(cont) && /\$6\.000/.test(cont), cont);
    await cerrarCuenta(p);
    ok('Autónomo: ve "Como ayudante" de Pablo (marcado con $8.400, ahora $9.000)', /Pagado/.test(await textoDeTarjeta(p, 'como|i1|i2')) && /\$9\.000/.test(await textoDeTarjeta(p, 'como|i1|i2')));
    await abrirCuenta(p, 'como|i1|i2');
    ok('Autónomo: "Como ayudante" es de solo lectura y avisa "Antes $8.400, ahora $9.000"', await filaDePago(p).isDisabled() && /Antes \$8\.400, ahora \$9\.000/.test(await textoDeCuenta(p)));
    await cerrarCuenta(p);
    const auto = await numeros(p, ['#ganFac', '#ganCan', '#ganCom', '#ganComo', '#ganQue']);
    ok('Autónomo: Facturado $50.000, Cancha − $20.000, Comisiones − $6.000, Como ayudante + $9.000, total $33.000', auto.join('|') === '$50.000|− $20.000|− $6.000|+ $9.000|$33.000', auto);
    await marcar(p, 'com|i2');
    ok('Comisión pagada (Editor): guarda pagoComision["2026-12"] = { m: 6000 } en la agenda de Martín', JSON.stringify((await db(p, 'agendas/i2')).pagoComision) === JSON.stringify({ '2026-12': { m: 6000 } }), (await db(p, 'agendas/i2')).pagoComision);
    ok('Comisión pagada: la copia pública de Martín no la lleva', !/pagoComision/.test(JSON.stringify(await db(p, 'publico/i2'))));
    ok('Comisión pagada: la tarjeta queda "Pagada" y la marca de i1 no cambió', /Pagada/.test(await textoDeTarjeta(p, 'com|i2')) && !('pagoComision' in (await db(p, 'agendas/i1'))));
    await poner(p, "D['privado/main'].canchas[0].comisiones.s2=30");
    await abrirCuenta(p, 'com|i2');
    ok('Comisión pagada: si cambia el %, avisa "Antes $6.000, ahora $9.000"', /Antes \$6\.000, ahora \$9\.000/.test(await textoDeCuenta(p)), await textoDeCuenta(p));
    await cerrarCuenta(p);
    await poner(p, "D['privado/main'].canchas[0].comisiones.s2=20");
    await marcar(p, 'com|i2');
    ok('Comisión pagada: tocar de nuevo la desmarca (sin campo en la agenda)', !('pagoComision' in (await db(p, 'agendas/i2'))));
    await marcar(p, 'com|i2');
    /* el vinculado ve la comisión de Martín como pagada */
    await p.selectOption('select[data-ci]', 'i1'); await p.waitForTimeout(300);
    ok('Vinculado: la comisión de Martín figura "Pagada"', /Pagada/.test(await textoDeTarjeta(p, 'com|i2')));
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
    await abrirCuenta(a.p, 'ayu|i1|i2');
    ok('Pablo: puede marcar el pago al ayudante (el líder paga)', await filaDePago(a.p).isEnabled());
    await filaDePago(a.p).click(); await a.p.click('#cobm [data-mc=guardar]'); await a.p.waitForTimeout(500);
    ok('Pablo: marca "Pagado" al ayudante en su agenda', (await db(a.p, 'agendas/i1')).pagoAyudante?.['2026-12|i2']?.m === 9000, (await db(a.p, 'agendas/i1')).pagoAyudante);
    const antes = await escrituras(a.p);
    await abrirCuenta(a.p, 'com|i2');
    ok('Pablo (vinculado): no puede marcar la comisión de Martín (fila apagada, sin "Guardar", no escribe nada)', await filaDePago(a.p).isDisabled() && !(await a.p.locator('#cobm [data-mc=guardar]').isVisible()) && await escrituras(a.p) === antes && !('pagoComision' in (await db(a.p, 'agendas/i2'))));
    await cerrarCuenta(a.p);
    ok('Pablo: sin errores de página', a.errs.length === 0, a.errs);
  } catch (er) { ok('Líder flujo', false, String(er.message).split('\n')[0]); }
  await a.ctx.close();
  const o = await abrir(b, 'inst2@x.com');
  try {
    await escenario(o.p); await poner(o.p, "D['agendas/i1'].pagoAyudante={'2026-12|i2':{m:9000}}");
    await irAGanancias(o.p);
    ok('Martín (autónomo): ve lo suyo (Facturado $50.000, total $33.000) sin selector', await o.p.locator('select[data-ci]').count() === 0 && await texto(o.p, '#ganFac') === '$50.000' && await texto(o.p, '#ganQue') === '$33.000', [await texto(o.p, '#ganFac'), await texto(o.p, '#ganQue')]);
    ok('Martín: "Como ayudante" de Pablo figura "Pagado"', /Pagado/.test(await textoDeTarjeta(o.p, 'como|i1|i2')));
    const antes = await escrituras(o.p);
    await abrirCuenta(o.p, 'como|i1|i2');
    ok('Martín: no puede desmarcar lo que le paga Pablo (fila apagada, no escribe nada)', await filaDePago(o.p).isDisabled() && await escrituras(o.p) === antes && !!(await db(o.p, 'agendas/i1')).pagoAyudante?.['2026-12|i2']);
    await cerrarCuenta(o.p);
    await abrirCuenta(o.p, 'com|i2');
    ok('Martín: puede marcar su propia comisión', await filaDePago(o.p).isEnabled());
    await filaDePago(o.p).click(); await o.p.click('#cobm [data-mc=guardar]'); await o.p.waitForTimeout(500);
    ok('Martín: la marca queda en su agenda', (await db(o.p, 'agendas/i2')).pagoComision?.['2026-12']?.m === 6000, (await db(o.p, 'agendas/i2')).pagoComision);
    ok('Martín: sin errores de página', o.errs.length === 0, o.errs);
  } catch (er) { ok('Ayudante flujo', false, String(er.message).split('\n')[0]); }
  await o.ctx.close();
}

/* 4. academia sin vincular, sin porcentajes y mes anterior */
async function variantes(b) {
  const { ctx, p, errs } = await abrir(b, 'pablo@x.com');
  try {
    await escenario(p, false); await irAGanancias(p);
    ok('Sin vincular: cada instructor paga su comisión a la academia ($16.000 y $6.000)', /\$16\.000/.test(await textoDeTarjeta(p, 'com|i1')) && /\$6\.000/.test(await textoDeTarjeta(p, 'com|i2')));
    ok('Sin vincular: Comisiones − $22.000 (la pagan los dos)', await texto(p, '#ganCom') === '− $22.000', await texto(p, '#ganCom'));
    await p.selectOption('select[data-ci]', 'i1'); await p.waitForTimeout(300);
    await abrirCuenta(p, 'com|i1');
    ok('Sin vincular: Pablo también paga comisión (s1: (200.000 − 40.000) × 10 % = $16.000) y la puede marcar', /\$16\.000/.test(await textoDeCuenta(p)) && await filaDePago(p).isEnabled() && await texto(p, '#ganQue') === '$135.000', [await texto(p, '#ganQue')]);
    await cerrarCuenta(p);
    /* sin porcentajes */
    await poner(p, "delete D['privado/main']");
    ok('Sin porcentajes: avisa y la comisión es $0', /No hay porcentajes cargados para este mes \(Ajustes, Comisiones\)/.test(await texto(p, '#cobAviso')) && await p.locator('#ganCom').first().isHidden(), await texto(p, '#cobAviso'));
    await escenario(p);
    /* mes anterior (noviembre): sin clases, sin "estimado" */
    await p.selectOption('select[data-ci]', ''); await p.waitForTimeout(250);
    await p.click('[data-a=cobMes][data-p="-1"]'); await p.waitForTimeout(400);
    ok('Mes anterior: muestra noviembre, se dibuja sin errores y ya no dice "estimado"', /nov 2026/i.test(await texto(p, '.mes-actual')) && !/Estimad/.test(await texto(p, '#ganQueN')) && errs.length === 0, [await texto(p, '.mes-actual'), errs]);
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
    await abrirCuenta(p, 'ayu|i1|i2');
    ok('Celular (un instructor): la fila de pago entra en pantalla y no se desborda', await filaDePago(p).isVisible() && await p.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1));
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
