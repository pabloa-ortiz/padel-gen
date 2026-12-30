/* Pruebas en navegador del pago de canchas (1.5.0 · C3). Uso: node pago-canchas.js <carpeta-con-index.html>
   Usa el mismo Firebase simulado que regresion.js (mock-reg.js). Hace falta Playwright.
   Reloj fijo: jueves 10-12-2026, 10:00. Pablo (i1, pablo@x.com es el Editor, inst@x.com es i1) tiene turnos los jueves y
   el miércoles (sedes s1 y s2); Martín (i2, inst2@x.com) tiene d1, d2 y d3. Costos de cancha cargados en privado/main:
   s1 = $10.000 y s2 = $5.000 por hora desde noviembre; s1 = $20.000 desde enero. Cada semana de diciembre del instructor i1
   da 8 clases en s1 ($80.000) y 2 en s2 ($10.000).
   Cubre: el selector "Alumnos | Canchas", las tarjetas y las filas, el detalle, el mes anterior, el toggle "Pagado" (Editor e
   instructor), "Antes / ahora" al cancelar en una semana pagada, la fila "Cancha: se paga / no se paga" del diálogo
   (sugerido antes y después del plazo, lo elegido se respeta), la cancelación rápida con "Deshacer", que otro instructor no
   pueda marcar, el aviso sin costos, el respaldo de ida y vuelta, la copia pública y el celular. */
const { chromium } = require('playwright'); const fs = require('fs'); const path = require('path');
const W = process.argv[2];
if (!W) { console.log('Uso: node pago-canchas.js <carpeta-con-index.html>'); process.exit(2); }
const M = fs.readFileSync(path.join(__dirname, 'mock-reg.js'), 'utf8');
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json' };
const V = '?v=2.0.0';
let total = 0, fails = 0;
const ok = (n, c, x) => { total++; if (!c) fails++; console.log((c ? 'OK   ' : 'FAIL ') + n + (!c && x !== undefined ? '  → ' + JSON.stringify(x) : '')); };
/* lo que cuesta la cancha de una semana de Pablo, según el cálculo (la fila de una semana que no empezó no lo muestra) */
const montoDe = (p, lunes, sede) => p.evaluate(async ([l, s]) => (await import('/js/canchas.js?v=2.0.0')).canchasDelMes('i1', l.slice(0, 7)).find(f => f.lunes === l && f.idSede === s)?.total, [lunes, sede]);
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
/* costos de cancha en privado/main (s1 = 10.000 y s2 = 5.000 desde noviembre; s1 = 20.000 desde enero) */
const PRIVADO = { canchas: [
  { desde: '2026-11', ayudante: 30, comisiones: {}, sedes: { s1: [{ desde: '07:00', hasta: '23:00', c: 10000 }], s2: [{ desde: '07:00', hasta: '23:00', c: 5000 }] } },
  { desde: '2027-01', ayudante: 30, comisiones: {}, sedes: { s1: [{ desde: '07:00', hasta: '23:00', c: 20000 }], s2: [{ desde: '07:00', hasta: '23:00', c: 5000 }] } }
] };
const preparar = p => p.evaluate(priv => { window.__DB['privado/main'] = priv; window.__fire(); }, PRIVADO);
const poner = (p, js) => p.evaluate(x => { const D = window.__DB; new Function('D', x)(D); window.__fire(); }, js);
const ir = async (p, h) => { await p.evaluate(x => { location.hash = x; }, h); await p.waitForTimeout(700); };
const irACanchas = async p => { await ir(p, 'cobros'); await p.click('[data-a=cobVista][data-v=canchas]'); await p.waitForTimeout(400); };
const abrirClase = async (p, inst, idClase, fecha, hora) => {
  await p.evaluate(async ([i, c, f, h, v]) => { const d = await import('/js/dialogo-clase.js' + v); d.abrirClase({ vista: 'editar', idInstructor: i, idClase: c, fechaTexto: f, hora: h }); }, [inst, idClase, fecha, hora, V]);
  await p.waitForTimeout(200);
};
/* la cancelación de la fecha ya no se marca en el formulario de Editar sino en el detalle ("Cancelar esta fecha"); estas
   pruebas revisan la lógica de guardado, así que mueven el mismo campo del formulario sin pasar por el detalle */
const cancelarFecha = (p, on) => p.evaluate(on => { const e = document.querySelector('#df [name=cancD]'); e.checked = on; e.dispatchEvent(new Event('change', { bubbles: true })); }, on);
const elegirCancha = (p, v) => p.evaluate(v => { const e = document.querySelector(`#df [name=pagaCancha][value=${v}]`); e.checked = true; e.dispatchEvent(new Event('change', { bubbles: true })); }, v);
const guardar = async p => { for (let i = 0; i < 3 && await p.locator('#dlg[open]').count(); i++) { await p.evaluate(() => document.querySelector('#df').requestSubmit()); await p.waitForTimeout(300); } await p.waitForTimeout(250); };
const cerrarDlg = async p => {
  await p.evaluate(() => document.querySelector('#df [data-x=close]')?.click());
  await p.waitForFunction(() => !document.querySelector('#dlg')?.open, null, { timeout: 3000 }).catch(() => {}); // espera a que se cierre de verdad
};
const db = (p, ruta) => p.evaluate(r => JSON.parse(JSON.stringify(window.__DB[r] ?? null)), ruta);
const exc = (p, inst, clave) => p.evaluate(([i, c]) => JSON.parse(JSON.stringify(window.__DB['agendas/' + i].exc[c] ?? null)), [inst, clave]);
const texto = (p, sel) => p.locator(sel).innerText();
const escrituras = p => p.evaluate(() => window.__WRITES.length);
const fila = (p, lunes, sede) => p.locator('#canBody .can-fila', { has: p.locator(`[data-k="i1|${lunes}|${sede}"]`) }).first();
const radio = (p, valor) => p.locator(`input[name=pagaCancha][value=${valor}]`);

/* 1. Editor: pantalla, tarjetas, filas, detalle, mes anterior y selector */
async function pantalla(b) {
  const { ctx, p, errs } = await abrir(b, 'pablo@x.com');
  try {
    await preparar(p); await ir(p, 'cobros');
    ok('Selector: aparece "Alumnos | Cancha | Comisiones" con Alumnos activo', (await p.locator('.cob-vista button').allTextContents()).join('|') === 'Alumnos|Cancha|Comisiones' && await p.getAttribute('[data-v=alumnos]', 'aria-pressed') === 'true');
    ok('Selector: la vista Alumnos muestra "Lo que deben"', await p.locator('#cobDeb').count() === 1 && await p.locator('#canBody').count() === 0);
    await p.click('[data-a=cobVista][data-v=canchas]'); await p.waitForTimeout(400);
    ok('Canchas: se ve la tabla de canchas y Canchas queda activo', await p.locator('#canBody').count() === 1 && await p.getAttribute('[data-v=canchas]', 'aria-pressed') === 'true');
    ok('Canchas: el Editor ve el selector de instructor (Todos)', await p.locator('select[data-ci]').count() === 1);
    await p.selectOption('select[data-ci]', 'i1'); await p.waitForTimeout(300);
    ok('Canchas: elegir el instructor mantiene la vista Canchas', await p.locator('#canBody').count() === 1);
    const filas = await p.locator('#canBody .can-fila').count();
    ok('Canchas: diciembre = 4 semanas × 2 sedes (s1 y s2)', filas === 8, filas);
    const f7 = await texto(fila(p, '2026-12-07', 's1'), ':scope');
    ok('Canchas: semana 7–13 dic, sede, 8 clases, $80.000', /Del 7 al 13/.test(f7) && /8 horas/.test(f7) && /\$80\.000/.test(f7), f7);
    const f7b = await texto(fila(p, '2026-12-07', 's2'), ':scope');
    ok('Canchas: la sede s2 (turno vacío y clase dada) = 2 clases, $10.000', /2 horas/.test(f7b) && /\$10\.000/.test(f7b), f7b);
    const f28 = await texto(fila(p, '2026-12-28', 's1'), ':scope');
    ok('Canchas: la semana 28 dic–3 ene va entera a diciembre (8 clases, $80.000)', /Del 28 al 31/.test(f28) && /Todavía no empezó/.test(f28) && !/\$/.test(f28) && (await montoDe(p, '2026-12-28', 's1')) === 80000, [f28, await montoDe(p, '2026-12-28', 's1')]);
    await poner(p, "D['agendas/i1'].clases.kF={dia:4,desde:'2026-11-30',hora:'12:30',sede:'s1',cupo:4,alumnos:['a-1'],notas:''}");
    const [f21, f28b] = [await montoDe(p, '2026-12-21', 's1'), await montoDe(p, '2026-12-28', 's1')];
    ok('Canchas: cada clase usa el costo del mes de su fecha (viernes 25-dic $10.000; viernes 1-ene $20.000)', f21 === 90000 && f28b === 100000, [f21, f28b]);
    await poner(p, "delete D['agendas/i1'].clases.kF");
    const tot = await texto(p, '#canTot'), pag = await texto(p, '#canPag'), fal = await texto(p, '#canFal');
    ok('Tarjetas: Total = Falta pagar y Pagado = $0', pag === '$0' && tot === fal && /^\$\d/.test(tot), [tot, pag, fal]);
    ok('Canchas: sin aviso de costos (están cargados)', await p.locator('#canAviso').isHidden());
    /* detalle */
    await p.click('[data-a=canVer][data-k="i1|2026-12-07|s1"]'); await p.waitForTimeout(200);
    const det = await texto(p, '#canDet');
    ok('Detalle: lista cada clase con día, hora, motivo y costo', await p.locator('#canDet li').count() === 8 && /jue 10\/12, 18:00, Clase dada/.test(det) && /mié 9\/12, 18:00/.test(det) && /\$10\.000/.test(det), det);
    await p.click('[data-a=canCerrar]'); await p.waitForTimeout(200);
    ok('Detalle: "Cerrar" lo cierra', await p.locator('#canDet').count() === 0);
    /* mes anterior: la semana del 30-nov (lunes de noviembre) trae la cancelada del 3-dic sin pagar cancha */
    await p.click('[data-a=cobMes][data-p="-1"]'); await p.waitForTimeout(300);
    const nov = await texto(p, '#canBody');
    ok('Mes anterior: la semana 30 nov–6 dic va a noviembre y la clase cancelada con tiempo no paga', /El 30/.test(nov) && /7 horas/.test(nov) && /cancelada con tiempo/i.test(nov) && /\$70\.000/.test(nov), nov);
    await p.click('[data-a=canVer][data-k="i1|2026-11-30|s1"]'); await p.waitForTimeout(200);
    ok('Mes anterior: el detalle muestra "Cancelada con tiempo" y "No paga"', /Cancelada con tiempo/.test(await texto(p, '#canDet')) && /No paga/.test(await texto(p, '#canDet')));
    await p.click('[data-a=cobMes][data-p="1"]'); await p.waitForTimeout(300);
    ok('Canchas: volver al mes actual cierra el detalle', await p.locator('#canDet').count() === 0);
    /* Alumnos y Canchas comparten mes: pasar a Alumnos mantiene diciembre */
    await p.click('[data-a=cobVista][data-v=alumnos]'); await p.waitForTimeout(300);
    ok('Selector: volver a Alumnos dibuja "Lo que deben"', await p.locator('#cobDeb').count() === 1 && /dic 2026/i.test(await texto(p, '.mes-actual')));
    ok('Canchas: sin errores de página', errs.length === 0, errs);
  } catch (er) { ok('Pantalla flujo', false, String(er.message).split('\n')[0]); }
  await ctx.close();
}

/* 2. toggle Pagado, Antes/ahora y diálogo de cancelación */
async function pagoYDialogo(b) {
  const { ctx, p, errs } = await abrir(b, 'pablo@x.com');
  try {
    await preparar(p); await irACanchas(p); await p.selectOption('select[data-ci]', 'i1'); await p.waitForTimeout(300);
    const antes = await escrituras(p);
    await p.click('[data-a=canPago][data-k="i1|2026-12-07|s1"]'); await p.waitForTimeout(500);
    const ag = await db(p, 'agendas/i1');
    ok('Pagado (Editor): guarda pagoCanchas["lunes|sede"] = { m: total del momento }', JSON.stringify(ag.pagoCanchas) === JSON.stringify({ '2026-12-07|s1': { m: 80000 } }), ag.pagoCanchas);
    ok('Pagado: escribió una sola vez (agenda privada y pública)', await escrituras(p) === antes + 2, await escrituras(p) - antes);
    ok('Pagado: la copia pública no lleva pagoCanchas ni cancha', !/pagoCanchas|cancha|2026-12-07\|s1/.test(JSON.stringify(await db(p, 'publico/i1'))));
    ok('Pagado: la fila muestra "✓ Pagado" y la tarjeta Pagado suma $80.000', await p.locator('[data-a=canPago][data-k="i1|2026-12-07|s1"]').getAttribute('aria-pressed') === 'true' && await texto(p, '#canPag') === '$80.000');
    ok('Pagado: los datos de la agenda conservan clases y excepciones', Object.keys(ag.clases).length === 10 && !!ag.exc['c3|2026-12-03']);

    /* diálogo: cancelar una clase de la semana pagada */
    await abrirClase(p, 'i1', 'c1', '2026-12-17');
    ok('Diálogo: sin cancelar no aparece la fila de cancha', await p.locator('.cancha-fila').count() === 0);
    await cancelarFecha(p, true); await p.waitForTimeout(200);
    ok('Diálogo: al cancelar con tiempo (17-dic) aparece la fila y lo sugerido es "no se paga"', await p.locator('.cancha-fila').count() === 1 && await radio(p, 'no').isChecked() && !(await radio(p, 'si').isChecked()), await texto(p, '.cancha-fila'));
    ok('Diálogo: muestra "Sugerido según el plazo de cancelación"', /Sugerido según el plazo de cancelación/.test(await texto(p, '.cancha-fila')));
    await guardar(p);
    const e17 = await exc(p, 'i1', 'c1|2026-12-17');
    ok('Diálogo: guarda cancelada y cancha "no"', e17 && e17.cancelada === true && e17.cancha === 'no', e17);
    await abrirClase(p, 'i1', 'c1', '2026-12-10');
    await cancelarFecha(p, true); await p.waitForTimeout(200);
    ok('Diálogo: cancelar pasado el plazo (10-dic 18:00, ya venció) sugiere "se paga"', await radio(p, 'si').isChecked() && !(await radio(p, 'no').isChecked()));
    await elegirCancha(p, 'no'); await p.waitForTimeout(200);
    ok('Diálogo: se puede cambiar la opción', await radio(p, 'no').isChecked());
    await guardar(p);
    ok('Diálogo: guarda lo elegido ("no"), no lo sugerido', (await exc(p, 'i1', 'c1|2026-12-10'))?.cancha === 'no', await exc(p, 'i1', 'c1|2026-12-10'));
    await abrirClase(p, 'i1', 'c1', '2026-12-10');
    ok('Diálogo: al volver a abrir se respeta lo guardado ("no") y no se recalcula', await radio(p, 'no').isChecked() && !(await radio(p, 'si').isChecked()));
    await cancelarFecha(p, false); await p.waitForTimeout(150);
    ok('Diálogo: al destildar la cancelación la fila de cancha desaparece', await p.locator('.cancha-fila').count() === 0);
    await cancelarFecha(p, true); await p.waitForTimeout(150);
    ok('Diálogo: al volver a tildar sigue lo elegido ("no")', await radio(p, 'no').isChecked());
    await cerrarDlg(p);
    await abrirClase(p, 'i1', 'c2', '2026-12-10');
    await cancelarFecha(p, true); await guardar(p);
    ok('Diálogo: si no se toca la sugerencia se guarda "se paga" (después del plazo)', (await exc(p, 'i1', 'c2|2026-12-10'))?.cancha === 'si');
    /* la semana ya pagada cambió: c1 dejó de pagar, c2 sigue pagando */
    const f7 = await texto(fila(p, '2026-12-07', 's1'), ':scope');
    ok('Antes/ahora: la semana ya pagada avisa "Antes $80.000, ahora $70.000" y sigue marcada', /Antes \$80\.000, ahora \$70\.000/.test(f7) && /7 horas/.test(f7) && /cancelada con tiempo/i.test(f7) && await p.locator('[data-a=canPago][data-k="i1|2026-12-07|s1"]').getAttribute('aria-pressed') === 'true', f7);
    await p.click('[data-a=canVer][data-k="i1|2026-12-07|s1"]'); await p.waitForTimeout(200);
    const det = await texto(p, '#canDet');
    ok('Detalle: c1 cancelada "con tiempo" (no paga) y c2 "sobre la hora" (paga $10.000)', /18:00, Cancelada con tiempo/.test(det) && /19:30, Cancelada sobre la hora/.test(det), det);
    await p.click('[data-a=canCerrar]');
    /* volver a tocar desmarca; marcar de nuevo guarda el monto nuevo */
    await p.click('[data-a=canPago][data-k="i1|2026-12-07|s1"]'); await p.waitForTimeout(500);
    ok('Pagado: tocar de nuevo lo desmarca y, sin marcas, el campo no queda en la agenda', !('pagoCanchas' in (await db(p, 'agendas/i1'))), (await db(p, 'agendas/i1')).pagoCanchas);
    await p.click('[data-a=canPago][data-k="i1|2026-12-07|s1"]'); await p.waitForTimeout(500);
    ok('Pagado: marcarlo otra vez guarda el monto nuevo ($70.000) y sin aviso de cambio', (await db(p, 'agendas/i1')).pagoCanchas['2026-12-07|s1'].m === 70000 && !/Antes/.test(await texto(fila(p, '2026-12-07', 's1'), ':scope')));
    /* reactivar la clase vuelve a sumar */
    await abrirClase(p, 'i1', 'c1', '2026-12-10');
    await cancelarFecha(p, false); await guardar(p);
    ok('Reactivar: al sacar la cancelación se borra la excepción (con su cancha)', (await exc(p, 'i1', 'c1|2026-12-10')) === null);
    ok('Reactivar: la fila vuelve a avisar el cambio ("Antes $70.000, ahora $80.000")', /Antes \$70\.000, ahora \$80\.000/.test(await texto(fila(p, '2026-12-07', 's1'), ':scope')));
    /* una cancelación vieja (sin cancha) se muestra "no se paga" */
    await abrirClase(p, 'i1', 'c6', '2026-12-03');
    ok('Cancelación vieja (c6 del 3-dic): "no se paga" marcado', await p.locator('.cancha-fila').count() === 1 && await radio(p, 'no').isChecked() && !(await radio(p, 'si').isChecked()));
    await cerrarDlg(p);
    ok('Pagos: sin errores de página', errs.length === 0, errs);
  } catch (er) { ok('Pago y diálogo flujo', false, String(er.message).split('\n')[0]); }
  await ctx.close();
}

/* 3. cancelación rápida (la cruz de un turno vacío en Semana) y Deshacer */
async function rapida(b) {
  const { ctx, p, errs } = await abrir(b, 'pablo@x.com');
  try {
    await preparar(p); await ir(p, 'semana');
    const cx = p.locator('.cx[data-c=c5][data-d="2026-12-10"]');
    ok('Rápida: el turno vacío c5 del 10-dic tiene su cruz', await cx.count() === 1);
    await p.evaluate(() => document.querySelector('.cx[data-c=c5][data-d="2026-12-10"]').click()); await p.waitForTimeout(200);
    await p.evaluate(() => document.querySelector('[data-cxok]').click()); await p.waitForTimeout(500);
    const e = await exc(p, 'i1', 'c5|2026-12-10');
    ok('Rápida: guarda cancelada y cancha sugerida ("si": ya pasó el plazo del 10-dic 09:00)', e && e.cancelada === true && e.cancha === 'si', e);
    await p.click('#toast .tb'); await p.waitForTimeout(500);
    ok('Rápida: "Deshacer" saca la cancelación y la cancha', (await exc(p, 'i1', 'c5|2026-12-10')) === null);
    /* otra fecha con tiempo (17-dic): se simula el cartelito sobre esa fecha */
    await p.evaluate(async v => { const s = await import('/js/vistas/semana.js' + v), e = await import('/js/estado.js' + v); e.estado.cancelacionRapida = { idInstructor: 'i1', idClase: 'c5', fechaTexto: '2026-12-17', h: '09:00' }; s.confirmarCancelacionRapida(); }, V);
    await p.waitForTimeout(500);
    const e2 = await exc(p, 'i1', 'c5|2026-12-17');
    ok('Rápida: con tiempo (17-dic) guarda cancha "no"', e2 && e2.cancelada === true && e2.cancha === 'no', e2);
    await p.click('#toast .tb'); await p.waitForTimeout(500);
    ok('Rápida: "Deshacer" también la saca', (await exc(p, 'i1', 'c5|2026-12-17')) === null);
    /* la rápida sobre una excepción previa la conserva y suma cancha */
    await poner(p, "D['agendas/i1'].exc['c5|2026-12-17']={ausentes:[],extra:[],ayudante:'i2'}");
    await p.evaluate(async v => { const s = await import('/js/vistas/semana.js' + v), e = await import('/js/estado.js' + v); e.estado.cancelacionRapida = { idInstructor: 'i1', idClase: 'c5', fechaTexto: '2026-12-17', h: '09:00' }; s.confirmarCancelacionRapida(); }, V);
    await p.waitForTimeout(500);
    const e3 = await exc(p, 'i1', 'c5|2026-12-17');
    ok('Rápida: si la fecha ya tenía datos (ayudante), los conserva y agrega cancha', e3 && e3.ayudante === 'i2' && e3.cancelada && e3.cancha === 'no', e3);
    await p.click('#toast .tb'); await p.waitForTimeout(500);
    const e4 = await exc(p, 'i1', 'c5|2026-12-17');
    ok('Rápida: "Deshacer" devuelve la excepción como estaba antes (sin cancha)', e4 && e4.ayudante === 'i2' && !e4.cancelada && !('cancha' in e4), e4);
    ok('Rápida: sin errores de página', errs.length === 0, errs);
  } catch (er) { ok('Rápida flujo', false, String(er.message).split('\n')[0]); }
  await ctx.close();
}

/* 4. instructores: el propio marca; otro no puede */
async function instructores(b) {
  const { ctx, p, errs } = await abrir(b, 'inst@x.com');
  try {
    await preparar(p); await irACanchas(p);
    ok('Instructor: no ve el selector de instructor y solo ve sus filas', await p.locator('select[data-ci]').count() === 0 && await p.locator('#canBody .can-fila').count() === 8);
    await p.click('[data-a=canPago][data-k="i1|2026-12-14|s2"]'); await p.waitForTimeout(500);
    ok('Instructor: marca "Pagado" en su propia semana', (await db(p, 'agendas/i1')).pagoCanchas?.['2026-12-14|s2']?.m === 10000 || (await db(p, 'agendas/i1')).pagoCanchas?.['2026-12-14|s2']?.m === 5000 * 2, (await db(p, 'agendas/i1')).pagoCanchas);
    ok('Instructor: sin errores de página', errs.length === 0, errs);
  } catch (er) { ok('Instructor flujo', false, String(er.message).split('\n')[0]); }
  await ctx.close();
  const o = await abrir(b, 'inst2@x.com');
  try {
    await preparar(o.p); await irACanchas(o.p);
    const filas = await o.p.locator('#canBody .can-fila').count();
    ok('Otro instructor: solo ve las suyas (Martín: 2 sedes × 4 semanas) y ninguna de Pablo', filas === 8 && await o.p.locator('[data-k^="i1|"]').count() === 0, filas);
    const antes = await escrituras(o.p);
    await o.p.evaluate(async v => { const c = await import('/js/vistas/cobros-canchas.js' + v); c.alternarPagoCancha('i1|2026-12-07|s1'); }, V);
    await o.p.waitForTimeout(400);
    ok('Otro instructor: no puede marcar la semana de otro (no escribe nada)', await escrituras(o.p) === antes && !('pagoCanchas' in (await db(o.p, 'agendas/i1'))));
    ok('Otro instructor: sin errores de página', o.errs.length === 0, o.errs);
  } catch (er) { ok('Otro instructor flujo', false, String(er.message).split('\n')[0]); }
  await o.ctx.close();
}

/* 5. sin costos: aviso; sin la regla de privado: aviso */
async function sinCostos(b) {
  const { ctx, p, errs } = await abrir(b, 'pablo@x.com');
  try {
    await irACanchas(p); await p.selectOption('select[data-ci]', 'i1'); await p.waitForTimeout(300);
    ok('Sin costos: aviso "No hay costos de cancha cargados para este mes"', await p.locator('#canAviso').isVisible() && /No hay costos de cancha cargados para este mes \(Ajustes, Comisiones\)/.test(await texto(p, '#canAviso')));
    ok('Sin costos: las filas existen, con "sin costo cargado" y total $0', /sin costo cargado/.test(await texto(p, '#canBody')) && await texto(p, '#canTot') === '$0');
    await p.click('[data-a=canVer][data-k="i1|2026-12-07|s1"]'); await p.waitForTimeout(200);
    ok('Sin costos: el detalle marca cada clase "sin costo cargado"', (await texto(p, '#canDet')).match(/sin costo cargado/g)?.length === 8);
    await preparar(p);
    ok('Con costos cargados después: el aviso se va solo', await p.locator('#canAviso').isHidden() && await texto(p, '#canTot') !== '$0');
    ok('Sin costos: sin errores de página', errs.length === 0, errs);
  } catch (er) { ok('Sin costos flujo', false, String(er.message).split('\n')[0]); }
  await ctx.close();
  const o = await abrir(b, 'inst@x.com');
  try {
    await o.p.evaluate(() => localStorage.setItem('mockSinReglaPrivado', '1'));
    await o.p.reload(); await o.p.waitForTimeout(700); await irACanchas(o.p);
    ok('Sin la regla de privado: la pantalla anda y avisa que faltan los costos', await o.p.locator('#canBody .can-fila').count() === 8 && await o.p.locator('#canAviso').isVisible());
  } catch (er) { ok('Sin regla flujo', false, String(er.message).split('\n')[0]); }
  await o.ctx.close();
}

/* 6. respaldo de ida y vuelta */
async function respaldo(b) {
  const { ctx, p, errs } = await abrir(b, 'pablo@x.com');
  try {
    await preparar(p);
    await poner(p, "D['agendas/i1'].pagoCanchas={'2026-12-07|s1':{m:80000}};D['agendas/i1'].exc['c5|2026-12-17']={ausentes:[],extra:[],cancelada:true,cancha:'si'}");
    await ir(p, 'ajustes');
    const [dl] = await Promise.all([p.waitForEvent('download'), p.evaluate(async v => { const a = await import('/js/vistas/ajustes.js' + v); a.exportar(); }, V)]);
    const json = JSON.parse(fs.readFileSync(await dl.path(), 'utf8'));
    ok('Respaldo: exporta pagoCanchas y la cancha de la excepción', json.agendas.i1.pagoCanchas['2026-12-07|s1'].m === 80000 && json.agendas.i1.exc['c5|2026-12-17'].cancha === 'si');
    ok('Respaldo: un instructor sin marcas no lleva el campo', !('pagoCanchas' in json.agendas.i2));
    await poner(p, "delete D['agendas/i1'].pagoCanchas;delete D['agendas/i1'].exc['c5|2026-12-17']");
    await p.evaluate(async ([j, v]) => { const e = await import('/js/estado.js' + v), a = await import('/js/vistas/ajustes.js' + v); e.estado.confirmarImportacion = { data: j }; await a.importar(); }, [json, V]);
    await p.waitForTimeout(500);
    ok('Respaldo: al importar vuelven pagoCanchas y la cancha', (await db(p, 'agendas/i1')).pagoCanchas?.['2026-12-07|s1']?.m === 80000 && (await exc(p, 'i1', 'c5|2026-12-17'))?.cancha === 'si');
    ok('Respaldo: la copia pública importada no tiene pagoCanchas ni cancha', !/pagoCanchas|cancha/.test(JSON.stringify(await db(p, 'publico/i1'))));
    ok('Respaldo: sin errores de página', errs.length === 0, errs);
  } catch (er) { ok('Respaldo flujo', false, String(er.message).split('\n')[0]); }
  await ctx.close();
}

/* 7. celular y alumno */
async function celularYAlumno(b) {
  const { ctx, p, errs } = await abrir(b, 'pablo@x.com', 375);
  try {
    await preparar(p); await irACanchas(p); await p.selectOption('select[data-ci]', 'i1'); await p.waitForTimeout(300);
    ok('Celular: las tarjetas de canchas se ven (8 filas) y el botón Pagado entra en pantalla', await p.locator('#canBody .can-fila').count() === 8 && await p.locator('[data-a=canPago]').first().isVisible());
    const ancho = await p.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1);
    ok('Celular: la pantalla no se desborda hacia los costados', ancho);
    ok('Celular: sin errores de página', errs.length === 0, errs);
  } catch (er) { ok('Celular flujo', false, String(er.message).split('\n')[0]); }
  await ctx.close();
  const a = await abrir(b, null, 375);
  try {
    await preparar(a.p); await poner(a.p, "D['agendas/i1'].exc['c5|2026-12-17']={ausentes:[],extra:[],cancelada:true,cancha:'si'};D['agendas/i1'].pagoCanchas={'2026-12-07|s1':{m:1}}");
    await ir(a.p, 'semana');
    const html = await a.p.evaluate(() => document.body.innerHTML.replace(/<script[\s\S]*?<\/script>/g, ''));
    ok('Alumno: no ve nada de canchas (ni cobros ni pestaña)', !/Cancha:|pagoCanchas|Pagado|data-v=canchas/.test(html) && await a.p.locator('[data-tab=cobros]').isHidden());
    ok('Alumno: sin errores de página', a.errs.length === 0, a.errs);
  } catch (er) { ok('Alumno flujo', false, String(er.message).split('\n')[0]); }
  await a.ctx.close();
}

(async () => {
  const b = await chromium.launch();
  await pantalla(b);
  await pagoYDialogo(b);
  await rapida(b);
  await instructores(b);
  await sinCostos(b);
  await respaldo(b);
  await celularYAlumno(b);
  await b.close();
  console.log(`\n${total - fails}/${total} OK`);
  process.exit(fails ? 1 : 0);
})();
