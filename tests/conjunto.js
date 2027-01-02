/* Pruebas en navegador de las clases en conjunto (1.5.0 · C1). Uso: node conjunto.js <carpeta-con-index.html>
   Usa el mismo Firebase simulado que regresion.js (mock-reg.js). Hace falta Playwright.
   Reloj fijo: domingo 20-12-2026, 10:00 (o jueves 24-12-2026, 10:00 en la vista del ayudante). Los jueves 24 y 31 son
   a venir. Pablo (i1) es el líder: su clase c1 es los jueves a las 18:00 en la sede s1. Martín (i2) tiene d1 a las 15:00
   y d2 y d3 a las 21:00. Sofía (i3) se crea en cada prueba y no tiene clases. La academia se vincula a Pablo (i1).
   Cubre: Ajustes (vincular, "Ninguno", borrar al vinculado), la fila "Ayudante" del diálogo (quién la ve), agregar y
   quitar un ayudante, ocupados deshabilitados, los choques que bloquean (el ayudante crea un turno propio, cambio de hora
   del líder), la vista del ayudante (marca, estadísticas, "Tus próximas clases", ficha de solo lectura), Disponibles,
   el respaldo y el vínculo cambiado después. */
const { chromium } = require('playwright'); const fs = require('fs'); const path = require('path');
const W = process.argv[2];
if (!W) { console.log('Uso: node conjunto.js <carpeta-con-index.html>'); process.exit(2); }
const M = fs.readFileSync(path.join(__dirname, 'mock-reg.js'), 'utf8');
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json' };
const V = '?v=2.3.0';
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
  /* 2.0.0 C0: el CSS nuevo pone botones y títulos en mayúsculas (text-transform) y innerText devuelve el texto ya en mayúsculas; acá se apaga solo en la prueba para comparar el texto real */
  await ctx.addInitScript(() => addEventListener('DOMContentLoaded', () => { const e = document.createElement('style'); e.textContent = '*{text-transform:none!important}'; document.head.append(e); }));
  const p = await ctx.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message));
  await p.clock.setFixedTime(new Date(hoy));
  await p.goto('http://app.test/index.html'); await p.waitForTimeout(700);
  await p.waitForFunction(() => !document.querySelector('#bv.saliendo'), null, { timeout: 4000 }).catch(() => {}); // 2.0 detalles: la pelota ya llegó
  return { ctx, p, errs };
}
/* datos de las pruebas: Sofía (i3) sin clases, academia vinculada a Pablo, y Martín con una franja que cubre las 18:00 */
const preparar = (p, extra) => p.evaluate(e => {
  const D = window.__DB;
  D['instructores/i3'] = { nombre: 'Sofía', telefono: '', franjas: [] };
  D['agendas/i3'] = { clases: {}, exc: {} };
  D['publico/i3'] = { clases: {}, exc: {} };
  D['config/main'].academiaInst = 'i1';
  D['instructores/i2'].franjas.push({ dia: 3, desde: 17, hasta: 20, sede: '' });
  if (e) e(D);
  window.__fire();
}, extra ? null : null);
const poner = (p, js) => p.evaluate(x => { const D = window.__DB; new Function('D', x)(D); window.__fire(); }, js);
const ir = async (p, h) => { await p.evaluate(x => { location.hash = x; }, h); await p.waitForTimeout(700); };
const abrirClase = async (p, inst, idClase, fecha, hora) => {
  /* si el diálogo anterior se está cerrando, se espera a que termine: abrir otro en ese instante no es algo que haga una persona */
  await p.waitForFunction(() => !document.querySelector('#dlg[open]')).catch(() => {});
  await p.waitForTimeout(150);
  await p.evaluate(async ([i, c, f, h, v]) => { const d = await import('/js/dialogo-clase.js' + v); d.abrirClase({ vista: 'editar', idInstructor: i, idClase: c, fechaTexto: f, hora: h }); }, [inst, idClase, fecha, hora, V]);
  await p.waitForTimeout(200);
};
const guardar = async p => { for (let i = 0; i < 3 && await p.locator('#dlg[open]').count(); i++) { await p.evaluate(() => document.querySelector('#df').requestSubmit()); await p.waitForTimeout(300);
  /* 2.1.0: sin alumnos pregunta antes de guardar */
  if (await p.locator('[data-x=vacioGuardar]').count()) { await p.click('[data-x=vacioGuardar]'); await p.waitForTimeout(300); } } await p.waitForTimeout(250); };
const enviar1 = async p => { await p.evaluate(() => document.querySelector('#df').requestSubmit()); await p.waitForTimeout(300); };
const db = (p, ruta) => p.evaluate(r => JSON.parse(JSON.stringify(window.__DB[r] ?? null)), ruta);
const exc = (p, inst, clave) => p.evaluate(([i, c]) => JSON.parse(JSON.stringify(window.__DB['agendas/' + i].exc[c] ?? null)), [inst, clave]);
const opciones = p => p.$$eval('select[name=ayu] option', os => os.map(o => ({ v: o.value, t: o.textContent, d: o.disabled })));
const filaAyudante = p => p.locator('select[name=ayu]').count();
const aviso = async p => (await p.locator('#df .warn').count()) ? (await p.locator('#df .warn').innerText()) : '';
const escrituras = p => p.evaluate(() => window.__WRITES.length);

/* 1. Ajustes: vincular la academia, "Ninguno" y borrar al instructor vinculado */
async function ajustes(b) {
  const { ctx, p, errs } = await abrir(b, 'pablo@x.com');
  try {
    await preparar(p); await poner(p, "delete D['config/main'].academiaInst");
    await ir(p, 'ajustes');
    const opts = await p.$$eval('#aV option', os => os.map(o => o.textContent));
    ok('Ajustes: el selector tiene "Ninguno" y los instructores por nombre', opts[0] === 'Ninguno' && opts.length === 4 && opts.slice(1).join('|') === 'Martín|Pablo Alejandro Ortiz Fernández|Sofía', opts);
    ok('Ajustes: muestra el texto de ayuda', /Solo las clases de este instructor pueden tener ayudante\./.test(await p.locator('#main').innerText()));
    await p.selectOption('#aV', 'i1'); await p.click('[data-a=saveAcad]'); await p.waitForTimeout(500);
    ok('Ajustes: vincular guarda config/main.academiaInst', (await db(p, 'config/main')).academiaInst === 'i1');
    ok('Ajustes: al volver a dibujar el selector sigue en el instructor vinculado', await p.inputValue('#aV') === 'i1');
    await p.selectOption('#aV', ''); await p.click('[data-a=saveAcad]'); await p.waitForTimeout(500);
    ok('Ajustes: "Ninguno" no escribe el campo', !('academiaInst' in (await db(p, 'config/main'))), await db(p, 'config/main'));
    await p.selectOption('#aV', 'i3'); await p.click('[data-a=saveAcad]'); await p.waitForTimeout(500);
    /* 2.0 C3: los instructores están en el tema Equipo */
    if (await p.locator('[data-a=tema]').count()) { await p.click('[data-a=tema][data-t=equipo]'); await p.waitForTimeout(300); }
    await p.click('.ihead[data-id=i3]'); await p.waitForTimeout(300);
    await p.click('button[data-a=delInst]'); await p.waitForTimeout(300);
    await p.click('button[data-a=delInst]'); await p.waitForTimeout(500);
    const cfg = await db(p, 'config/main');
    ok('Ajustes: al borrar al instructor vinculado se limpia el vínculo', (await db(p, 'instructores/i3')) === null && !('academiaInst' in cfg) && cfg.academia === 'CM', cfg);
    ok('Ajustes: sin errores de página', errs.length === 0, errs);
  } catch (er) { ok('Ajustes flujo', false, String(er.message).split('\n')[0]); }
  await ctx.close();
}

/* 2 a 5, 10 y 11. Editor: diálogo, agregar, quitar, ocupados, respaldo y vínculo cambiado */
async function editor(b) {
  const { ctx, p, errs } = await abrir(b, 'pablo@x.com');
  try {
    await preparar(p);
    await abrirClase(p, 'i1', 'c1', '2026-12-24');
    ok('Diálogo: la fila "Ayudante (solo el …)" aparece en la clase del instructor vinculado', await filaAyudante(p) === 1 && /Ayudante \(solo el /.test(await p.locator('.ayu-fila').innerText()));
    let o = await opciones(p);
    ok('Diálogo: "Ninguno" más los otros instructores (no el líder), por nombre', o.map(x => x.t).join('|') === 'Ninguno|Martín|Sofía', o);
    ok('Diálogo: la fila no pide que el ayudante tenga franja (Sofía no tiene ninguna)', o.find(x => x.v === 'i3' && !x.d) !== undefined);
    await p.evaluate(() => document.querySelector('#df [data-x=close]').click());
    await abrirClase(p, 'i2', 'd1', '2026-12-24');
    ok('Diálogo: no aparece en una clase de un instructor que no es el vinculado', await filaAyudante(p) === 0);
    await p.evaluate(() => document.querySelector('#df [data-x=close]').click());
    await abrirClase(p, 'i1', null, '2026-12-24', '12:00');
    ok('Diálogo: no aparece en una clase nueva', await filaAyudante(p) === 0);
    await p.evaluate(() => document.querySelector('#df [data-x=close]').click());
    await poner(p, "D['agendas/i1'].exc['c1|2026-12-31']={cancelada:true,ausentes:[],extra:[]}");
    await abrirClase(p, 'i1', 'c1', '2026-12-31');
    ok('Diálogo: no aparece si la fecha está cancelada', await filaAyudante(p) === 0);
    await p.evaluate(() => document.querySelector('#df [data-x=close]').click());
    await poner(p, "delete D['agendas/i1'].exc['c1|2026-12-31']");

    /* 3. agregar un ayudante solo en esa fecha */
    await abrirClase(p, 'i1', 'c1', '2026-12-24');
    await p.selectOption('select[name=ayu]', 'i3'); await guardar(p);
    const e1 = await exc(p, 'i1', 'c1|2026-12-24');
    ok('Agregar: se guarda en exc[cid|fecha].ayudante', e1 && e1.ayudante === 'i3', e1);
    ok('Agregar: las otras fechas del turno no lo tienen', (await exc(p, 'i1', 'c1|2026-12-31')) === null && (await exc(p, 'i1', 'c1|2027-01-07')) === null);
    const pub = JSON.stringify(await db(p, 'publico/i1'));
    ok('Agregar: la copia pública no tiene al ayudante', !/ayudante|"i3"/.test(pub) && (await db(p, 'publico/i1')).exc['c1|2026-12-24'] !== undefined, pub.slice(0, 200));
    ok('Agregar: el turno sigue como estaba (hora, alumnos)', (await db(p, 'agendas/i1')).clases.c1.hora === '18:00' && (await db(p, 'agendas/i1')).clases.c1.alumnos.join() === 'a-1,a-2');

    /* 4. quitar */
    await abrirClase(p, 'i1', 'c1', '2026-12-24');
    ok('Quitar: el diálogo muestra al ayudante elegido', await p.inputValue('select[name=ayu]') === 'i3');
    await p.selectOption('select[name=ayu]', ''); await guardar(p);
    ok('Quitar: la excepción que quedó vacía se borra', (await exc(p, 'i1', 'c1|2026-12-24')) === null);
    await abrirClase(p, 'i1', 'c1', '2026-12-24');
    await p.selectOption('select[name=ayu]', 'i3'); await guardar(p);
    await poner(p, "D['agendas/i1'].exc['c1|2026-12-24'].ausentes=['a-2']");
    await abrirClase(p, 'i1', 'c1', '2026-12-24');
    await p.selectOption('select[name=ayu]', ''); await guardar(p);
    const e2 = await exc(p, 'i1', 'c1|2026-12-24');
    ok('Quitar: si la excepción tiene otros datos, solo se borra la clave "ayudante"', e2 && !('ayudante' in e2) && e2.ausentes.join() === 'a-2', e2);
    await poner(p, "delete D['agendas/i1'].exc['c1|2026-12-24']");

    /* 5. ocupados */
    await poner(p, `D['agendas/i2'].clases.d9={dia:3,desde:'2026-11-30',hora:'18:30',sede:'s1',cupo:4,alumnos:[],notas:''};
      D['agendas/i1'].clases.c10={dia:3,desde:'2026-11-30',hora:'18:30',sede:'s1',cupo:4,alumnos:['a-3'],notas:''};
      D['agendas/i1'].exc['c10|2026-12-24']={ausentes:[],extra:[],cancelada:false,ayudante:'i3'}`);
    await abrirClase(p, 'i1', 'c1', '2026-12-24');
    o = await opciones(p);
    ok('Ocupados: Martín (clase propia superpuesta) y Sofía (ya es ayudante) salen deshabilitados con "(ocupado)"', o.filter(x => x.v).every(x => x.d && /\(ocupado\)$/.test(x.t)) && o.length === 3, o);
    await p.evaluate(() => document.querySelector('#df [data-x=close]').click());
    await abrirClase(p, 'i1', 'c1', '2026-12-31');
    o = await opciones(p);
    ok('Ocupados: solo cuenta esa fecha (el 31 Sofía está libre; Martín sigue ocupado por su clase semanal)', o.find(x => x.v === 'i3' && !x.d) && o.find(x => x.v === 'i2' && x.d), o);
    await p.evaluate(() => document.querySelector('#df [data-x=close]').click());
    await poner(p, `D['agendas/i1'].exc['c10|2026-12-24'].cancelada=true;D['agendas/i2'].exc['d9|2026-12-24']={ausentes:[],extra:[],cancelada:true}`);
    await abrirClase(p, 'i1', 'c1', '2026-12-24');
    o = await opciones(p);
    ok('Ocupados: una clase cancelada no ocupa a nadie', o.filter(x => x.v).every(x => !x.d), o);
    /* el ayudante se ocupa después de abrir el diálogo: al guardar se vuelve a controlar */
    await p.selectOption('select[name=ayu]', 'i2');
    await poner(p, `D['agendas/i2'].exc['d9|2026-12-24'].cancelada=false`);
    await enviar1(p);
    const msg = await aviso(p);
    ok('Ocupados: si se ocupó mientras tanto, al guardar bloquea con un mensaje claro y no guarda', /^Martín ya tiene otra clase el jueves 24\/12 a las 18:30\.$/.test(msg) && (await exc(p, 'i1', 'c1|2026-12-24')) === null, msg);
    ok('Ocupados: el botón no pasa a "Guardar igual" (es un bloqueo)', await p.locator('#df footer .pri').innerText() === 'Guardar');
    await p.evaluate(() => document.querySelector('#df [data-x=close]').click());
    await poner(p, `delete D['agendas/i2'].clases.d9;delete D['agendas/i2'].exc['d9|2026-12-24'];delete D['agendas/i1'].clases.c10;delete D['agendas/i1'].exc['c10|2026-12-24']`);

    /* 11. el vínculo cambia después: la fecha con ayudante viejo lo muestra y solo permite dejarlo o quitarlo */
    await poner(p, `D['agendas/i1'].exc['c1|2026-12-24']={ausentes:[],extra:[],cancelada:false,ayudante:'i3'};D['config/main'].academiaInst='i2'`);
    await abrirClase(p, 'i1', 'c1', '2026-12-24');
    o = await opciones(p);
    ok('Vínculo cambiado: la fecha con ayudante viejo muestra la fila con solo "Ninguno" y ese ayudante', o.map(x => x.v).join('|') === '|i3' && await p.inputValue('select[name=ayu]') === 'i3', o);
    await p.evaluate(() => document.querySelector('#df [data-x=close]').click());
    await abrirClase(p, 'i1', 'c1', '2026-12-31');
    ok('Vínculo cambiado: una fecha sin ayudante ya no muestra la fila', await filaAyudante(p) === 0);
    await p.evaluate(() => document.querySelector('#df [data-x=close]').click());
    await abrirClase(p, 'i1', 'c1', '2026-12-24');
    await p.selectOption('select[name=ayu]', ''); await guardar(p);
    ok('Vínculo cambiado: se puede quitar el ayudante viejo', (await exc(p, 'i1', 'c1|2026-12-24')) === null);
    ok('Editor: sin errores de página', errs.length === 0, errs);
  } catch (er) { ok('Editor flujo', false, String(er.message).split('\n')[0]); }
  await ctx.close();
}

/* 2 (instructor líder / otro instructor), 8 y 9. Instructores */
async function instructores(b) {
  let { ctx, p, errs } = await abrir(b, 'inst@x.com');
  try {
    await preparar(p);
    await abrirClase(p, 'i1', 'c1', '2026-12-24');
    ok('Instructor líder: ve la fila "Ayudante" en su clase', await filaAyudante(p) === 1);
    await p.selectOption('select[name=ayu]', 'i2'); await guardar(p);
    ok('Instructor líder: puede agregar un ayudante', (await exc(p, 'i1', 'c1|2026-12-24'))?.ayudante === 'i2');
    ok('Instructor líder: sin errores de página', errs.length === 0, errs);
  } catch (er) { ok('Instructor líder flujo', false, String(er.message).split('\n')[0]); }
  await ctx.close();

  ({ ctx, p, errs } = await abrir(b, 'inst2@x.com', 1280, '2026-12-24T10:00:00-03:00'));
  try {
    await preparar(p);
    await poner(p, `D['agendas/i1'].exc['c1|2026-12-24']={ausentes:['a-2'],extra:[],cancelada:false,ayudante:'i2',reemp:{},aviso:{}}`);
    await abrirClase(p, 'i1', 'c1', '2026-12-24');
    ok('Ayudante: no puede abrir el diálogo de edición de la clase del líder', await p.locator('#dlg[open]').count() === 0);
    await ir(p, 'semana');
    const marca = p.locator('.ev .chip.ayc');
    ok('Ayudante: la grilla muestra la clase con la marca "Ayudante"', await marca.count() === 1 && /ayudante/i.test(await marca.innerText()), await marca.count());
    /* las estadísticas y las clases de hoy viven en el Inicio (C5 las sacó del Calendario, C7 las rehízo) */
    await ir(p, 'inicio');
    const stats = await p.$$eval('#iniNumHoy b, #iniNumAlu b', es => es.map(e => e.innerText));
    ok('Ayudante: la clase no suma a sus estadísticas (3 clases hoy y 3 alumnos: solo las propias)', stats[0] === '3' && stats[1] === '3', stats);
    const fila = await p.locator('.ini-fila', { hasText: '18:00' }).innerText();
    ok('Ayudante: aparece en "Clases de hoy" con "(ayudante)"', /\(ayudante\)/i.test(fila) && /18:00/.test(fila), fila);
    await ir(p, 'semana');
    const antes = await escrituras(p);
    await marca.click(); await p.waitForTimeout(300);
    const ficha = await p.locator('#cdet').innerText();
    ok('Ayudante: tocar la tarjeta abre la ficha de solo lectura "Clase de [líder]"', await p.locator('#cdet[open]').count() === 1 && /Clase de Pablo Alejandro Ortiz Fernández/.test(ficha) && await p.locator('#dlg[open]').count() === 0, ficha);
    ok('Ayudante: la ficha muestra fecha, hora, sede, alumnos con su falta, cupo', /jueves 24\/12/.test(ficha) && /18:00/.test(ficha) && /Paraná Soccer Club Norte/.test(ficha) && /Ana Gómez/.test(ficha) && /Juan Pérez \(falta\)/.test(ficha) && /Cupo: 4 lugares/.test(ficha), ficha);
    ok('Ayudante: la ficha solo tiene el botón "Cerrar" y no escribe nada', await p.locator('#cdet button').count() === 1 && /Cerrar/.test(await p.locator('#cdet button').innerText()) && await escrituras(p) === antes);
    await p.click('#cdet [data-cdet=x]'); await p.waitForTimeout(200);
    ok('Ayudante: "Cerrar" cierra la ficha', await p.locator('#cdet[open]').count() === 0);
    /* otro instructor mirando al líder: ve "con Martín" y no la marca Ayudante */
    await p.evaluate(async v => { const e = await import('/js/estado.js' + v); e.estado.filtros.instructor = 'i1'; }, V);
    await ir(p, 'semana'); await p.evaluate(() => window.__fire()); await p.waitForTimeout(300);
    const chipLider = await p.locator('.ev .chip').allInnerTexts();
    ok('Filtro = líder: la tarjeta del líder muestra "con Martín" y no la marca "Ayudante"', chipLider.some(t => /con Martín/.test(t)) && await p.locator('.chip.ayc').count() === 0, chipLider);
    /* 9. Disponibles: filtrado por el ayudante no muestra la clase del líder */
    const disp = await p.evaluate(async v => {
      const e = await import('/js/estado.js' + v), d = await import('/js/vistas/disponibles.js' + v);
      e.estado.filtros.instructor = 'i2'; const a = d.lugaresDisponibles('2026-12-31').filter(x => x.kind === 'cupo').map(x => x.idInstructor + x.h);
      e.estado.filtros.instructor = 'i1'; const c = d.lugaresDisponibles('2026-12-31').filter(x => x.kind === 'cupo').map(x => x.idInstructor + x.h);
      return { a, c };
    }, V);
    ok('Disponibles: filtrado por el ayudante no muestra la clase del líder', !disp.a.includes('i118:00') && disp.c.includes('i118:00'), disp);
    const antesFiltro = await p.evaluate(async v => {
      const e = await import('/js/estado.js' + v), r = await import('/js/reglas.js' + v);
      e.estado.filtros.instructor = 'i2';
      const o = r.clasesDelDia('2026-12-24').find(x => x.idClase === 'c1');
      return { pasa: r.pasaFiltros(o), semana: r.pasaFiltrosSemana(o) };
    }, V);
    ok('Filtros: pasaFiltros no deja pasar al ayudante y pasaFiltrosSemana sí', antesFiltro.pasa === false && antesFiltro.semana === true, antesFiltro);
    ok('Ayudante: sin errores de página', errs.length === 0, errs);
  } catch (er) { ok('Ayudante flujo', false, String(er.message).split('\n')[0]); }
  await ctx.close();
}

/* 6 y 7. Choques que bloquean */
async function choques(b) {
  let { ctx, p, errs } = await abrir(b, 'inst2@x.com');
  try {
    await preparar(p);
    await poner(p, `D['agendas/i1'].exc['c1|2026-12-24']={ausentes:[],extra:[],cancelada:false,ayudante:'i2'}`);
    await abrirClase(p, 'i2', null, '2026-12-24', '18:00');
    const n0 = (await db(p, 'agendas/i2')).clases;
    await enviar1(p);
    const msg = await aviso(p);
    ok('Choque inverso: el ayudante no puede crear un turno propio a la hora en que ayuda', /^Ese día sos ayudante de Pablo Alejandro Ortiz Fernández a las 18:00 \(jueves 24\/12\)\.$/.test(msg), msg);
    ok('Choque inverso: no se guardó nada', JSON.stringify((await db(p, 'agendas/i2')).clases) === JSON.stringify(n0));
    await p.evaluate(() => document.querySelector('#df [data-x=close]').click());
    /* una fecha de ayuda dentro de las 8 semanas siguientes también bloquea; una más lejana no */
    await poner(p, `delete D['agendas/i1'].exc['c1|2026-12-24'];D['agendas/i1'].exc['c1|2027-01-14']={ausentes:[],extra:[],cancelada:false,ayudante:'i2'}`);
    await abrirClase(p, 'i2', null, '2026-12-24', '18:00');
    await enviar1(p);
    ok('Choque inverso: mira las 8 semanas siguientes (ayuda el 14 de enero)', /14\/1/.test(await aviso(p)), await aviso(p));
    await p.evaluate(() => document.querySelector('#df [data-x=close]').click());
    await poner(p, `delete D['agendas/i1'].exc['c1|2027-01-14'];D['agendas/i1'].exc['c1|2027-03-04']={ausentes:[],extra:[],cancelada:false,ayudante:'i2'}`);
    await abrirClase(p, 'i2', null, '2026-12-24', '18:00');
    await guardar(p);
    ok('Choque inverso: una ayuda de más de 8 semanas después no bloquea', Object.keys((await db(p, 'agendas/i2')).clases).length === Object.keys(n0).length + 1);
    ok('Choque inverso (ayudante): sin errores de página', errs.length === 0, errs);
  } catch (er) { ok('Choque inverso flujo', false, String(er.message).split('\n')[0]); }
  await ctx.close();

  ({ ctx, p, errs } = await abrir(b, 'pablo@x.com'));
  try {
    await preparar(p);
    await poner(p, `D['agendas/i1'].exc['c1|2026-12-24']={ausentes:[],extra:[],cancelada:false,ayudante:'i2'}`);
    await abrirClase(p, 'i2', null, '2026-12-24', '18:00');
    await enviar1(p);
    ok('Choque inverso: el Editor tampoco puede crearlo por él ("Martín es ayudante de Pablo…")', /^Martín es ayudante de Pablo Alejandro Ortiz Fernández a las 18:00/.test(await aviso(p)), await aviso(p));
    await p.evaluate(() => document.querySelector('#df [data-x=close]').click());
    /* mover un turno propio del ayudante a esa hora también bloquea */
    await abrirClase(p, 'i2', 'd1', '2026-12-24');
    await p.selectOption('#df select[name=hora]', '18:00'); await enviar1(p);
    ok('Choque inverso: mover un turno propio a esa hora también bloquea', /es ayudante de Pablo/.test(await aviso(p)), await aviso(p));
    await p.evaluate(() => document.querySelector('#df [data-x=close]').click());

    /* 7. el líder cambia la hora del turno y un ayudante de una fecha siguiente quedaría ocupado */
    await poner(p, `delete D['agendas/i1'].exc['c1|2026-12-24'];D['agendas/i1'].exc['c1|2026-12-31']={ausentes:[],extra:[],cancelada:false,ayudante:'i2'}`);
    await abrirClase(p, 'i1', 'c1', '2026-12-24');
    await p.selectOption('#df select[name=hora]', '15:30'); await enviar1(p);
    const msg = await aviso(p);
    ok('Cambio de hora: bloquea si un ayudante de una fecha siguiente pasa a estar ocupado, y nombra al ayudante y la fecha', /^Martín es ayudante de esta clase el jueves 31\/12 y a las 15:30 ya tiene otra clase/.test(msg), msg);
    ok('Cambio de hora: no guardó el cambio', (await db(p, 'agendas/i1')).clases.c1.hora === '18:00');
    await p.evaluate(() => document.querySelector('#df [data-x=close]').click());
    await abrirClase(p, 'i1', 'c1', '2026-12-24');
    await p.selectOption('#df select[name=hora]', '17:00'); await guardar(p);
    /* 2.1.1: cambiar la hora divide el turno; lo que sigue (con su ayudante) queda en un turno nuevo desde esa fecha */
    const sigue = async () => Object.entries((await db(p, 'agendas/i1')).clases).find(([id, c]) => id !== 'c1' && c.desde === '2026-12-24');
    const [idNuevo, nueva] = (await sigue()) || [];
    ok('Cambio de hora: a una hora donde el ayudante está libre se guarda', nueva?.hora === '17:00' && (await exc(p, 'i1', idNuevo + '|2026-12-31'))?.ayudante === 'i2');
    /* sin ayudantes en fechas siguientes se puede cambiar la hora a lo que sea (mismo comportamiento de siempre) */
    await poner(p, `delete D['agendas/i1'].exc['${idNuevo}|2026-12-31']`);
    await abrirClase(p, 'i1', idNuevo, '2026-12-24');
    await p.selectOption('#df select[name=hora]', '15:30'); await guardar(p);
    ok('Cambio de hora: sin ayudantes siguientes no hay nada que controlar', (await db(p, 'agendas/i1')).clases[idNuevo]?.hora === '15:30');
    /* pasar el turno a otro instructor con ayudante cargado */
    await poner(p, `D['agendas/i1'].exc['c1|2027-01-07']={ausentes:[],extra:[],cancelada:false,ayudante:'i3'}`);
    await abrirClase(p, 'i1', 'c1', '2026-12-24');
    await p.selectOption('#df select[name=inst]', 'i3'); await enviar1(p);
    ok('Pasar el turno a otro instructor con ayudantes cargados bloquea', /sacalos antes de pasarlo a otro instructor/.test(await aviso(p)), await aviso(p));
    ok('Editor (choques): sin errores de página', errs.length === 0, errs);
  } catch (er) { ok('Choques flujo', false, String(er.message).split('\n')[0]); }
  await ctx.close();
}

/* 10. el respaldo exporta e importa academiaInst y ayudante */
async function respaldo(b) {
  const { ctx, p, errs } = await abrir(b, 'pablo@x.com');
  try {
    await preparar(p);
    await poner(p, `D['agendas/i1'].exc['c1|2026-12-24']={ausentes:[],extra:[],cancelada:false,ayudante:'i3'}`);
    await ir(p, 'ajustes');
    const [dl] = await Promise.all([p.waitForEvent('download'), p.evaluate(async v => { const a = await import('/js/vistas/ajustes.js' + v); a.exportar(); }, V)]);
    const json = JSON.parse(fs.readFileSync(await dl.path(), 'utf8'));
    ok('Respaldo: exporta config.main.academiaInst y el ayudante de la agenda', json.config.main.academiaInst === 'i1' && json.agendas.i1.exc['c1|2026-12-24'].ayudante === 'i3');
    await poner(p, `delete D['config/main'].academiaInst;delete D['agendas/i1'].exc['c1|2026-12-24']`);
    await p.evaluate(async ([j, v]) => { const e = await import('/js/estado.js' + v), a = await import('/js/vistas/ajustes.js' + v); e.estado.confirmarImportacion = { data: j }; await a.importar(); }, [json, V]);
    await p.waitForTimeout(500);
    ok('Respaldo: al importar vuelven academiaInst y el ayudante', (await db(p, 'config/main')).academiaInst === 'i1' && (await exc(p, 'i1', 'c1|2026-12-24'))?.ayudante === 'i3');
    ok('Respaldo: la copia pública importada no tiene al ayudante', !/ayudante/.test(JSON.stringify(await db(p, 'publico/i1'))));
    ok('Respaldo: sin errores de página', errs.length === 0, errs);
  } catch (er) { ok('Respaldo flujo', false, String(er.message).split('\n')[0]); }
  await ctx.close();
}

/* el alumno no ve nada del ayudante */
async function alumno(b) {
  const { ctx, p, errs } = await abrir(b, null, 375);
  try {
    await preparar(p);
    await poner(p, `D['agendas/i1'].exc['c1|2026-12-24']={ausentes:[],extra:[],cancelada:false,ayudante:'i3'}`);
    await ir(p, 'semana');
    const html = await p.evaluate(() => document.body.innerHTML);
    ok('Alumno: no ve al ayudante ni la marca (celular)', !/Ayudante|Sofía/.test(html.replace(/<script[\s\S]*?<\/script>/g, '')), 'hay texto del ayudante');
    ok('Alumno: sin errores de página', errs.length === 0, errs);
  } catch (er) { ok('Alumno flujo', false, String(er.message).split('\n')[0]); }
  await ctx.close();
}

(async () => {
  const b = await chromium.launch();
  await ajustes(b);
  await editor(b);
  await instructores(b);
  await choques(b);
  await respaldo(b);
  await alumno(b);
  await b.close();
  console.log(`\n${total - fails}/${total} OK`);
  process.exit(fails ? 1 : 0);
})();
