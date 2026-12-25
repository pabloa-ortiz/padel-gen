/* Pruebas en navegador de los cobros (1.4.0 · C4). Uso: node cobros.js <carpeta-con-index.html>
   Usa el mismo Firebase simulado que regresion.js (mock-reg.js). Hace falta Playwright.
   Reloj fijo: miércoles 2-12-2026, 10:00 (salvo donde se dice). Con membresía: Ana (a-1), Luis (a-3) y Zoe (a-4).
   Precios: sede s1 07–15 / 15–23 y sede s2 07–23. */
const { chromium } = require('playwright'); const fs = require('fs'); const path = require('path');
const W = process.argv[2];
if (!W) { console.log('Uso: node cobros.js <carpeta-con-index.html>'); process.exit(2); }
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
  await p.evaluate(async ([i, c, f]) => { const d = await import('/js/dialogo-clase.js?v=1.5.0'); d.abrirClase({ vista: 'editar', idInstructor: i, idClase: c, fechaTexto: f }); }, [inst, idClase, fecha]);
  await p.waitForTimeout(150);
};
/* la cancelación de la fecha ya no se marca en el formulario de Editar sino en el detalle ("Cancelar esta fecha"); estas
   pruebas revisan la lógica de guardado, así que mueven el mismo campo del formulario sin pasar por el detalle */
const cancelarFecha = (p, on) => p.evaluate(on => { const e = document.querySelector('#df [name=cancD]'); e.checked = on; e.dispatchEvent(new Event('change', { bubbles: true })); }, on);
const elegirCancha = (p, v) => p.evaluate(v => { const e = document.querySelector(`#df [name=pagaCancha][value=${v}]`); e.checked = true; e.dispatchEvent(new Event('change', { bubbles: true })); }, v);
const guardar = async p => { for (let i = 0; i < 3 && await p.locator('#dlg[open]').count(); i++) { await p.evaluate(() => document.querySelector('#df').requestSubmit()); await p.waitForTimeout(300); } };
const enviar1 = async p => { await p.evaluate(() => document.querySelector('#df').requestSubmit()); await p.waitForTimeout(300); };
const db = (p, ruta) => p.evaluate(r => JSON.parse(JSON.stringify(window.__DB[r] ?? null)), ruta);
const exc = (p, inst, clave) => p.evaluate(([i, c]) => JSON.parse(JSON.stringify(window.__DB['agendas/' + i].exc[c] ?? null)), [inst, clave]);
const pubExc = (p, inst, clave) => p.evaluate(([i, c]) => JSON.parse(JSON.stringify(window.__DB['publico/' + i].exc[c] ?? null)), [inst, clave]);
const cuotaDe = (p, inst, mes, alumno) => p.evaluate(([i, m, a]) => JSON.parse(JSON.stringify(window.__DB['agendas/' + i].cobros?.[m]?.cuotas?.[a] ?? null)), [inst, mes, alumno]);
const info = (p, id, hoy = '2026-12-02') => p.evaluate(async ([x, h]) => { const r = await import('/js/reglas.js?v=1.5.0'); const i = r.recuperacionesDe(x, h); return { d: i.disponibles.map(e => e.origen), u: i.usadas.length, v: i.vencidas.length, s: i.sinRespaldo.length }; }, [id, hoy]);
const ocurr = (p, fecha, idClase) => p.evaluate(async ([f, c]) => { const r = await import('/js/reglas.js?v=1.5.0'); const o = r.clasesDelDia(f).find(x => x.idClase === c); return o && { cantidad: o.cantidad, esporadicos: o.esporadicos, reemplazos: o.reemplazos, ausentesExtra: o.ausentesExtra, faltaExtra: o.faltaExtra }; }, [fecha, idClase]);
const filas = p => p.$$eval('#cobBody tr', r => r.map(x => [...x.cells].map(c => c.innerText.replace(/\s+/g, ' ').trim())));
const dinero = t => +String(t).replace(/[^\d]/g, '');

async function editor(b) {
  const { ctx, p, errs } = await abrir(b, 'pablo@x.com');
  try {
    await preparar(p);
    // ---- 1. abrir Cobros congela las cuotas (solo en la agenda privada)
    const tabs = await p.evaluate(() => [...document.querySelectorAll('[data-tab]')].filter(a => !a.hidden).map(a => a.dataset.tab));
    // 2.0 C1: la barra trae Inicio, Calendario, Alumnos y Cobros; Ajustes se abre desde el menú ⋯
    ok('Editor 1 la pestaña Cobros está después de Alumnos', tabs.join() === 'inicio,semana,alumnos,cobros', tabs);
    await ir(p, 'cobros');
    let cuotaAna = await cuotaDe(p, 'i1', '2026-12', 'a-1');
    ok('Editor 1 abrir Cobros congela la cuota de Ana en agendas/i1.cobros["2026-12"]', cuotaAna && cuotaAna.desde === '2026-12-01' && cuotaAna.desc === 20 && cuotaAna.creada === '2026-12-02' && Object.keys(cuotaAna.clases).length === 8, cuotaAna);
    ok('Editor 1 también las de Luis y Zoe, y ninguna de quien no tiene membresía', !!(await cuotaDe(p, 'i1', '2026-12', 'a-3')) && !!(await cuotaDe(p, 'i1', '2026-12', 'a-4')) && !(await cuotaDe(p, 'i1', '2026-12', 'a-2')));
    ok('Editor 1 publico/ NO lleva cobros ni precios de cuotas', !JSON.stringify(await db(p, 'publico/i1')).includes('cobros') && !('cobros' in (await db(p, 'publico/i1'))));
    ok('Editor 1 la agenda de Martín (sin miembros) no recibe cobros', !('cobros' in (await db(p, 'agendas/i2'))));
    const tab = await filas(p);
    ok('Editor 1 la tabla lista a Ana con la marca M', tab.some(f => /^Ana Gómez M/.test(f[0])), tab);
    const anaFila = tab.find(f => /^Ana Gómez/.test(f[0]));
    ok('Editor 1 el total de Ana = su cuota (los miembros pagan solo la cuota)', anaFila && anaFila[2] === anaFila[5] && dinero(anaFila[2]) > 0, anaFila);
    /* 2.0 C6: las "tarjetas" de 1.5.0 ahora son #cobTot, #cobAlf, #cobAlu y "Lo que deben" (#cobDeb, #cobDebN) */
    const txt = async id => (await p.locator(id).innerText()).replace(/\s+/g, ' ').trim(),
      nDeben = +((await txt('#cobDebN')).match(/^(\d+) alumno/) || [0, 0])[1],
      tarjetas = [`${await txt('#cobTot')} Total del mes`, `${await txt('#cobAlf')} Hasta hoy`, (await txt('#cobAlu')).replace(/^1 alumno$/, '1 alumnos'), `${await txt('#cobDeb')} ${nDeben} ${nDeben === 1 ? 'alumno adeuda' : 'alumnos adeudan'}`];
    ok('Editor 1 tarjetas: Total del mes, Hasta hoy, alumnos y Adeudan', /^\$[\d.]+ Total del mes$/.test(tarjetas[0]) && /^\$[\d.]+ Hasta hoy$/.test(tarjetas[1]) && /^\d+ alumnos$/.test(tarjetas[2]) && /^\$ ?0 0 alumnos adeudan$/.test(tarjetas[3]), tarjetas);
    ok('Editor 1 dice "Cuotas congeladas el 2/12"', (await p.locator('#cobEstado').innerText()).includes('Cuotas congeladas el 2/12'), await p.locator('#cobEstado').innerText());

    // ---- 2. la cuota congelada no cambia sola; "Recalcular" pide 2 toques
    await p.evaluate(() => { window.__DB['agendas/i1'].clases.c1.alumnos.push('a-5'); window.__fire(); });
    await p.waitForTimeout(300);
    ok('Editor 2 cambia el grupo del turno y la cuota de Ana NO cambia', JSON.stringify(await cuotaDe(p, 'i1', '2026-12', 'a-1')) === JSON.stringify(cuotaAna));
    await p.click('button[data-a=cobVer][data-k="i1|a-1"]'); await p.waitForTimeout(300);
    const det = (await p.locator('#cobDet').innerText()).replace(/\s+/g, ' ');
    ok('Editor 2 el detalle muestra membresía, descuento, turnos, fechas y formas de pago', /Membresía/.test(det) && /−20%/.test(det) && /vence el 10\/12/.test(det) && /En la cuota/.test(det) && /Formas de pago/.test(det) && /Resto del mes sin descuento/.test(det) && /Por clase ·/.test(det), det.slice(0, 600));
    await p.click('#cobDet button[data-a=cobRecalcular]'); await p.waitForTimeout(250);
    ok('Editor 2 el primer toque de Recalcular pide confirmar y no cambia nada', (await p.locator('#cobDet .warn').innerText()).includes('¿Seguro? Si ya pagó') && JSON.stringify(await cuotaDe(p, 'i1', '2026-12', 'a-1')) === JSON.stringify(cuotaAna));
    await p.click('#cobDet button[data-a=cobRecalcNo]'); await p.waitForTimeout(250);
    ok('Editor 2 "Cancelar" saca la pregunta y deja el detalle abierto', await p.locator('#cobDet').count() === 1 && await p.locator('#cobDet .warn').count() === 0);
    await p.click('#cobDet button[data-a=cobRecalcular]'); await p.waitForTimeout(250);
    await p.click('#cobDet button.dang[data-a=cobRecalcular]'); await p.waitForTimeout(400);
    const recalculada = await cuotaDe(p, 'i1', '2026-12', 'a-1');
    ok('Editor 2 el segundo toque la vuelve a congelar con los datos de hoy (c1 ahora con 3 fijos) y conserva el "desde"', recalculada.clases.c1.n === 3 && recalculada.clases.c1.pp === 13000 && recalculada.desde === cuotaAna.desde, recalculada.clases.c1);
    await p.evaluate(() => { window.__DB['agendas/i1'].clases.c1.alumnos.pop(); window.__fire(); }); await p.waitForTimeout(200);

    // ---- 3. buscar, ordenar, filtro de instructor y meses
    await p.fill('#cq', 'Juan'); await p.waitForTimeout(250);
    const buscados = await filas(p);
    ok('Editor 3 buscar "Juan": una fila por instructor con el que tiene clases (Martín y Pablo)', buscados.length === 2 && buscados.every(f => /^Juan Pérez/.test(f[0])) && /Martín/.test(buscados[0][0] + buscados[1][0]) && /Pablo/.test(buscados[0][0] + buscados[1][0]), buscados);
    await p.fill('#cq', ''); await p.waitForTimeout(200);
    await p.click('#cobHead [data-c=tot]'); await p.waitForTimeout(250);
    const porTotal = (await filas(p)).map(f => dinero(f[4]));
    ok('Editor 3 ordenar por Total (mayor primero)', porTotal.every((v, i) => i === 0 || porTotal[i - 1] >= v), porTotal);
    await p.click('#cobHead [data-c=tot]'); await p.waitForTimeout(250);
    const porTotal2 = (await filas(p)).map(f => dinero(f[4]));
    ok('Editor 3 el mismo toque invierte el orden', porTotal2.every((v, i) => i === 0 || porTotal2[i - 1] <= v), porTotal2);
    await p.selectOption('select[data-ci]', 'i2'); await p.waitForTimeout(400);
    const deMartin = await filas(p);
    ok('Editor 3 filtro Instructor = Martín: solo sus alumnos, sin la columna de instructor repetida', deMartin.length >= 1 && deMartin.every(f => !/Pablo/.test(f[0])), deMartin);
    await p.selectOption('select[data-ci]', ''); await p.waitForTimeout(300);
    await p.click('button[data-a=cobMes][data-p="1"]'); await p.waitForTimeout(400);
    ok('Editor 3 mes siguiente: "Estimado: todavía no empezó el mes" y no se guarda nada', (await p.locator('#cobEstado').innerText()).includes('Estimado: todavía no empezó el mes') && !(await db(p, 'agendas/i1')).cobros?.['2027-01']);
    ok('Editor 3 no se puede ir más allá del mes que viene', await p.locator('button[data-a=cobMes][data-p="1"]').isDisabled());
    await p.click('button[data-a=cobMes][data-p="-1"]'); await p.waitForTimeout(300);
    await p.click('button[data-a=cobMes][data-p="-1"]'); await p.waitForTimeout(400);
    ok('Editor 3 mes anterior (nov): sin precios no se congela nada y el mes se muestra', /nov 2026/i.test(await p.locator('.mes-actual').innerText()) && !(await db(p, 'agendas/i1')).cobros?.['2026-11']);
    await p.click('button[data-a=cobMes][data-p="1"]'); await p.waitForTimeout(300);

    // ---- 4. guardar una clase después conserva cobros; el respaldo los incluye y los restaura
    await abrirClase(p, 'i1', 'c5', '2026-12-10');
    await p.fill('#df [name=al0]', 'Bruno Vega'); await guardar(p);
    ok('Editor 4 guardar una clase conserva agendas/i1.cobros', !!(await cuotaDe(p, 'i1', '2026-12', 'a-1')) && !('cobros' in (await db(p, 'publico/i1'))));
    const [descarga] = await Promise.all([p.waitForEvent('download'), p.evaluate(async () => { (await import('/js/vistas/ajustes.js?v=1.5.0')).exportar(); })]);
    const respaldo = JSON.parse(fs.readFileSync(await descarga.path(), 'utf8'));
    ok('Editor 4 el respaldo descargado incluye las cuotas (agendas.i1.cobros) y no las pone donde no hay', !!respaldo.agendas.i1.cobros?.['2026-12']?.cuotas?.['a-1'] && !('cobros' in respaldo.agendas.i2));
    await p.evaluate(() => { delete window.__DB['agendas/i1'].cobros; window.__fire(); });
    await p.evaluate(async r => { const { estado } = await import('/js/estado.js?v=1.5.0'); estado.confirmarImportacion = { name: 'x', data: r }; await (await import('/js/vistas/ajustes.js?v=1.5.0')).importar(); }, respaldo);
    await p.waitForTimeout(500);
    ok('Editor 4 importar el respaldo restaura las cuotas', !!(await cuotaDe(p, 'i1', '2026-12', 'a-1')));
    await p.evaluate(() => { const a = window.__DB['agendas/i1']; delete a.clases.c5.alumnos[0]; a.clases.c5.alumnos = []; delete a.exc['c5|2026-12-10']; window.__fire(); });

    // ---- 5. cancelar una fecha de la cuota da recuperación; se ve en la ficha y en publico
    await abrirClase(p, 'i1', 'c9', '2026-12-09');
    await cancelarFecha(p, true); await guardar(p);
    let e = await exc(p, 'i1', 'c9|2026-12-09');
    ok('Editor 5 cancelar el 9/12 (en la cuota de Ana): recup [a-1]', e.cancelada === true && JSON.stringify(e.recup) === '["a-1"]', e);
    let pe = await pubExc(p, 'i1', 'c9|2026-12-09');
    ok('Editor 5 publico/ lleva cancelada y rc, sin nombres', pe.cancelada === true && JSON.stringify(pe.rc) === '["a-1"]' && !/Ana|G[óo]mez/.test(JSON.stringify(pe)), pe);
    let r = await info(p, 'a-1');
    ok('Editor 5 Ana tiene la recuperación disponible (vence 24/12)', r.d.join() === 'i1|c9|2026-12-09', r);
    await ir(p, 'alumnos'); await p.click('button[data-a=aluVer][data-id="a-1"]'); await p.waitForTimeout(300);
    ok('Editor 5 la ficha de Ana la muestra', /Recuperaciones/.test(await p.locator('#aluVer').innerText()) && /9\/12/.test(await p.locator('#aluVer').innerText()));
    await abrirClase(p, 'i1', 'c9', '2026-12-09');
    await cancelarFecha(p, false); await guardar(p);
    e = await exc(p, 'i1', 'c9|2026-12-09');
    ok('Editor 5 reactivar la fecha: sin recup (como en C3, nadie faltó)', e === null || (!e.cancelada && !('recup' in e)), e);
    // cancelación rápida de una clase con cuota
    await abrirClase(p, 'i1', 'c9', '2026-12-16');
    await cancelarFecha(p, true); await guardar(p);
    ok('Editor 5 y el 16/12 también', JSON.stringify((await exc(p, 'i1', 'c9|2026-12-16')).recup) === '["a-1"]');
    // una fecha cancelada ANTES de congelar no está en la cuota (c6|12-03 viene cancelada en el mock)
    ok('Editor 5 la fecha cancelada antes de congelar (c6, 3/12) no entró en la cuota', !(await cuotaDe(p, 'i1', '2026-12', 'a-1')).clases.c6.fechas.includes('2026-12-03'));
    // ---- 6. un uso de recuperación en una fecha cancelada vuelve a quedar libre
    await abrirClase(p, 'i1', 'c5', '2026-12-10');
    await p.fill('#df [name=al0]', 'Ana Gómez'); await p.waitForTimeout(200);
    ok('Editor 6 Ana (esporádica en otra clase) ve su recuperación marcada', (await p.locator('#df [data-rc="al|0"] button').getAttribute('aria-pressed')) === 'true');
    await guardar(p);
    ok('Editor 6 queda usada', (await info(p, 'a-1')).u === 1);
    await abrirClase(p, 'i1', 'c5', '2026-12-10');
    await cancelarFecha(p, true); await guardar(p);
    r = await info(p, 'a-1');
    ok('Editor 6 si se cancela la clase donde se usaba, la recuperación vuelve a estar libre', r.d.join() === 'i1|c9|2026-12-16' && r.u === 0 && r.s === 0, r);
    await p.evaluate(() => { const a = window.__DB['agendas/i1']; delete a.exc['c5|2026-12-10']; window.__fire(); });

    // ---- 7. dar de baja el turno: recuperaciones por las fechas que ya pagó; eliminar un turno con cuota no se puede
    await abrirClase(p, 'i1', 'c7', '2026-12-17');
    await p.click('#df button[data-x=fin]'); await p.waitForTimeout(500);
    ok('Editor 7 dar de baja desde el 17/12: el turno termina el 16/12', (await db(p, 'agendas/i1')).clases.c7.hasta === '2026-12-16');
    const baja = [await exc(p, 'i1', 'c7|2026-12-17'), await exc(p, 'i1', 'c7|2026-12-24'), await exc(p, 'i1', 'c7|2026-12-31')];
    ok('Editor 7 cada fecha de la cuota que ya no se da queda cancelada con recup [a-1]', baja.every(x => x && x.cancelada === true && JSON.stringify(x.recup) === '["a-1"]' && !x.ausentes.length && !x.extra.length), baja);
    r = await info(p, 'a-1');
    ok('Editor 7 Ana suma las recuperaciones (3 por la baja + 1 del 16/12)', r.d.length === 4 && r.d.filter(x => x.startsWith('i1|c7|')).length === 3, r);
    ok('Editor 7 esas fechas (fuera de vigencia) no se ven en la grilla', !(await ocurr(p, '2026-12-24', 'c7')));
    ok('Editor 7 publico/ lleva las fechas dadas de baja con rc', JSON.stringify((await pubExc(p, 'i1', 'c7|2026-12-24')).rc) === '["a-1"]');
    await abrirClase(p, 'i1', 'c8', '2026-12-10');
    await p.click('#df button[data-x=del]'); await p.waitForTimeout(250);
    ok('Editor 7 eliminar un turno con cuotas por dar se bloquea con mensaje (sin pedir confirmar)', (await p.locator('#df .warn').innerText()).includes('Este turno tiene cuotas del mes: usá "Dar de baja desde esta fecha"') && !!(await db(p, 'agendas/i1')).clases.c8, await p.locator('#df .warn').count());
    await p.keyboard.press('Escape');
    await abrirClase(p, 'i1', 'c8', '2026-12-10');
    await p.selectOption('#df select[name=inst]', 'i2'); await enviar1(p);
    ok('Editor 7 pasar un turno con cuotas a otro instructor se bloquea', (await p.locator('#df .warn').innerText()).includes('no se puede pasar a otro instructor') && !!(await db(p, 'agendas/i1')).clases.c8 && !(await db(p, 'agendas/i2')).clases.c8);
    await p.keyboard.press('Escape');

    // ---- 8. falta de esporádicos
    await abrirClase(p, 'i1', 'c5', '2026-12-17');
    await p.fill('#df [name=al0]', 'Juan Pérez'); await guardar(p);
    await abrirClase(p, 'i1', 'c5', '2026-12-17');
    ok('Editor 8 el esporádico tiene botón Falta (y el cerrado no)', await p.locator('#df button[data-x=faltaE][data-f=al][data-i="0"]').count() === 1 && await p.locator('#df button[data-x=faltaE][data-i="1"]').count() === 0);
    await p.click('#df button[data-x=faltaE][data-f=al][data-i="0"]'); await p.waitForTimeout(150);
    ok('Editor 8 al marcarla aparecen las 3 fichas con "A tiempo" sugerida (faltan 15 días)', await p.locator('#df button[data-x=avisoE][data-i="0"]').count() === 3 && (await p.locator('#df button[data-x=avisoE][data-t=ok]').getAttribute('aria-pressed')) === 'true' && /Sugerido: A tiempo/.test(await p.locator('#df .tf-motivo').innerText()));
    ok('Editor 8 el nombre queda tachado y bloqueado', await p.locator('#df .slot.aus [name=al0][disabled]').count() === 1);
    await guardar(p);
    e = await exc(p, 'i1', 'c5|2026-12-17');
    ok('Editor 8 guarda faltaExtra {a-2: "ok"} (el id sigue en extra)', JSON.stringify(e.faltaExtra) === '{"a-2":"ok"}' && JSON.stringify(e.extra) === '["a-2"]', e);
    pe = await pubExc(p, 'i1', 'c5|2026-12-17');
    ok('Editor 8 publico/: ae ["a-2"], sin extra ni cantidad de ese esporádico, sin tipo ni nombres', JSON.stringify(pe.ae) === '["a-2"]' && pe.n === 0 && !pe.extra.length && !('faltaExtra' in pe) && !/Juan|P[ée]rez/.test(JSON.stringify(pe)), pe);
    let o = await ocurr(p, '2026-12-17', 'c5');
    ok('Editor 8 la grilla: el lugar queda libre (cantidad 0) y no cuenta como esporádico', o.cantidad === 0 && !o.esporadicos.length && JSON.stringify(o.ausentesExtra) === '["a-2"]', o);
    await abrirClase(p, 'i1', 'c5', '2026-12-17');
    ok('Editor 8 reabrir: la falta sigue marcada', await p.locator('#df button[data-x=faltaE][data-f=al][aria-pressed=true]').count() === 1 && (await p.locator('#df button[data-x=avisoE][data-t=ok]').getAttribute('aria-pressed')) === 'true');
    await p.click('#df button[data-x=avisoE][data-t=tarde]'); await guardar(p);
    e = await exc(p, 'i1', 'c5|2026-12-17');
    ok('Editor 8 cambiar a Tarde guarda "tarde" y mantiene ae en publico', e.faltaExtra['a-2'] === 'tarde' && JSON.stringify((await pubExc(p, 'i1', 'c5|2026-12-17')).ae) === '["a-2"]');
    await abrirClase(p, 'i1', 'c5', '2026-12-17');
    ok('Editor 8 la etiqueta "Tarde 50%" acompaña al nombre', /Tarde 50%/.test(await p.locator('#df .slot').first().innerText()));
    await p.click('#df button[data-x=faltaE][data-f=al][data-i="0"]'); await guardar(p);
    e = await exc(p, 'i1', 'c5|2026-12-17');
    ok('Editor 8 desmarcar la falta borra la clave (vuelve a ser un esporádico normal)', e && !('faltaExtra' in e) && JSON.stringify(e.extra) === '["a-2"]' && !('ae' in (await pubExc(p, 'i1', 'c5|2026-12-17'))), e);
    // faltas de un reemplazo
    await abrirClase(p, 'i1', 'c3', '2026-12-03');
    await p.fill('#df [name=rep2]', 'Bruno Vega'); await guardar(p);
    await abrirClase(p, 'i1', 'c3', '2026-12-03');
    ok('Editor 8 el reemplazo tiene "Falta del reemplazo"', await p.locator('#df button[data-x=faltaE][data-f=rep][data-i="2"]').count() === 1);
    await p.click('#df button[data-x=faltaE][data-f=rep][data-i="2"]'); await p.waitForTimeout(150);
    await p.click('#df button[data-x=avisoE][data-f=rep][data-t=sin]'); await guardar(p);
    e = await exc(p, 'i1', 'c3|2026-12-03');
    ok('Editor 8 la falta del reemplazo (sin aviso) se guarda con reemp intacto', e.faltaExtra['a-5'] === 'sin' && e.reemp['a-5'] === 'a-3' && e.extra.includes('a-5'), e);
    o = await ocurr(p, '2026-12-03', 'c3');
    ok('Editor 8 el reemplazo que falta ya no figura entre los que van', !o.reemplazos.includes('a-5') && o.ausentesExtra.includes('a-5'), o);
    // falta de un esporádico con recuperación: tarde la pierde, a tiempo la libera
    await p.evaluate(() => { window.__DB['agendas/i1'].exc['c9|2026-12-02'] = { ausentes: ['a-4'], recup: ['a-4'] }; window.__fire(); });
    await abrirClase(p, 'i1', 'c5', '2026-12-10');
    await p.fill('#df [name=al0]', 'Zoe Acosta'); await p.waitForTimeout(150);
    await guardar(p);
    ok('Editor 8 (recup) Zoe usa su recuperación en c5', (await info(p, 'a-4')).u === 1);
    await abrirClase(p, 'i1', 'c5', '2026-12-10');
    await p.click('#df button[data-x=faltaE][data-f=al][data-i="0"]'); await p.waitForTimeout(100);
    await p.click('#df button[data-x=avisoE][data-t=tarde]'); await guardar(p);
    e = await exc(p, 'i1', 'c5|2026-12-10');
    ok('Editor 8 (recup) falta TARDE: conserva usaRecup (la pierde: sigue usada)', e.faltaExtra['a-4'] === 'tarde' && !!e.usaRecup && (await info(p, 'a-4')).u === 1, e);
    await abrirClase(p, 'i1', 'c5', '2026-12-10');
    await p.click('#df button[data-x=avisoE][data-t=ok]'); await guardar(p);
    e = await exc(p, 'i1', 'c5|2026-12-10');
    r = await info(p, 'a-4');
    ok('Editor 8 (recup) falta A TIEMPO: se borra usaRecup y la recuperación vuelve a estar libre', e.faltaExtra['a-4'] === 'ok' && !('usaRecup' in e) && r.u === 0 && r.d.length === 1, [e, r]);
    ok('Editor 8 (recup) no se ofrece usar la recuperación mientras la falta es a tiempo', await (async () => { await abrirClase(p, 'i1', 'c5', '2026-12-10'); const n = await p.locator('#df [data-rc="al|0"] button').count(); await p.keyboard.press('Escape'); return n === 0; })());

    // ---- 9. Cobros con esas faltas
    await ir(p, 'cobros'); await p.fill('#cq', 'Zoe'); await p.waitForTimeout(250);
    await p.click('button[data-a=cobVer][data-k="i1|a-4"]'); await p.waitForTimeout(250);
    const detZ = (await p.locator('#cobDet').innerText()).replace(/\s+/g, ' ');
    ok('Editor 9 el detalle de Zoe muestra la falta a tiempo de la esporádica ($0) en esa fecha', /jue 10\/12/.test(detZ) && /Falta a tiempo/.test(detZ), detZ.slice(0, 500));
    ok('Editor 9 sin errores de página', errs.length === 0, errs);
  } catch (er) { ok('Editor flujo completo', false, String(er.message).split('\n')[0]); }
  await ctx.close();
}

async function instructor(b) {
  const { ctx, p, errs } = await abrir(b, 'inst@x.com');
  try {
    await preparar(p);
    const tabs = await p.evaluate(() => [...document.querySelectorAll('[data-tab]')].filter(a => !a.hidden).map(a => a.dataset.tab));
    // 2.0 C1: Mi perfil se abre desde el menú del perfil ("Mis datos"), ya no está en la barra
    ok('Instructor la pestaña Cobros está después de Alumnos', tabs.join() === 'inicio,semana,alumnos,cobros', tabs);
    await ir(p, 'cobros');
    ok('Instructor sin filtro de instructor (ve solo lo suyo)', await p.locator('select[data-ci]').count() === 0);
    const tab = await filas(p);
    ok('Instructor ve a sus alumnos, sin la fila de Juan con Martín', tab.length >= 4 && tab.every(f => !/Martín/.test(f[0])), tab.map(f => f[0]));
    ok('Instructor congela las cuotas de SU agenda', !!(await cuotaDe(p, 'i1', '2026-12', 'a-1')) && !('cobros' in (await db(p, 'agendas/i2'))));
    await p.click('button[data-a=cobVer][data-k="i1|a-1"]'); await p.waitForTimeout(250);
    ok('Instructor puede recalcular (su agenda)', await p.locator('#cobDet button[data-a=cobRecalcular]').count() === 1);
    ok('Instructor sin errores de página', errs.length === 0, errs);
  } catch (er) { ok('Instructor flujo', false, String(er.message).split('\n')[0]); }
  await ctx.close();
}

async function estimadas(b) {
  /* un Editor-instructor en vista Instructor solo ve lo suyo; y un instructor ve "estimada" la cuota de una agenda que no es la suya */
  const { ctx, p, errs } = await abrir(b, 'pablo@x.com');
  try {
    await preparar(p);
    await p.evaluate(() => { window.__DB['staff/pablo@x.com'] = { instId: 'i1' }; window.__fire(); }); await p.waitForTimeout(300);
    await p.evaluate(async () => { const { estado } = await import('/js/estado.js?v=1.5.0'); estado.miIdInstructor = 'i2'; });
    await ir(p, 'cobros');
    ok('Editor con ficha de instructor (i2) en vista Editor: ve todos y congela todos los que puede', !!(await cuotaDe(p, 'i1', '2026-12', 'a-1')));
    ok('sin errores de página (estimadas)', errs.length === 0, errs);
  } catch (er) { ok('estimadas flujo', false, String(er.message).split('\n')[0]); }
  await ctx.close();
}

async function vencida(b) {
  const { ctx, p, errs } = await abrir(b, 'pablo@x.com', 1280, '2026-12-11T10:00:00-03:00');
  try {
    await preparar(p);
    await ir(p, 'cobros');
    await p.click('button[data-a=cobVer][data-k="i1|a-1"]'); await p.waitForTimeout(250);
    const det = (await p.locator('#cobDet').innerText()).replace(/\s+/g, ' ');
    ok('Vencida el día 11: la membresía se muestra "vencida (vencía el 10)"', /vencida \(vencía el 10\)/.test(det), det.slice(0, 300));
    ok('Vencida: el "Debe hasta hoy" incluye las clases sueltas hasta hoy', /Debe hasta hoy/.test(det));
    ok('Vencida: formas de pago con el resto del mes sin descuento', /Resto del mes sin descuento · \d+ clases/.test(det));
    ok('Vencida sin errores de página', errs.length === 0, errs);
  } catch (er) { ok('vencida flujo', false, String(er.message).split('\n')[0]); }
  await ctx.close();
}

async function alumnoVe(b, ancho, tag) {
  const { ctx, p, errs } = await abrir(b, null, ancho);
  try {
    await p.click('[data-w=alumno]'); await p.fill('#wb input', 'Ana'); await p.waitForTimeout(300); await p.click('[data-w=pick]'); await p.waitForTimeout(500);
    const tabs = await p.evaluate(() => [...document.querySelectorAll('[data-tab]')].filter(a => !a.hidden).map(a => a.dataset.tab));
    ok(`${tag} el alumno NO ve la pestaña Cobros`, !tabs.includes('cobros'), tabs);
    await ir(p, 'cobros');
    ok(`${tag} y si escribe #cobros lo manda a otra pantalla`, await p.locator('#cobBody').count() === 0);
    await p.evaluate(() => {
      window.__DB['publico/i1'].exc['c5|2026-12-03'] = { cancelada: false, n: 0, aus: [], extra: [], rep: [], ae: ['a-1'] };
      window.__fire();
    });
    await ir(p, 'mis');
    const t = (await p.locator('#main').innerText()).replace(/\s+/g, ' ');
    ok(`${tag} Mis horarios: "Avisaste que faltás" cuando figura en ae`, t.includes('Avisaste que faltás'), t.slice(0, 400));
    ok(`${tag} sin scroll horizontal`, await p.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1));
    ok(`${tag} sin errores de página`, errs.length === 0, errs);
  } catch (er) { ok(`${tag} flujo`, false, String(er.message).split('\n')[0]); }
  await ctx.close();
}

async function celular(b) {
  const { ctx, p, errs } = await abrir(b, 'pablo@x.com', 375);
  try {
    await preparar(p);
    await ir(p, 'cobros');
    const vis = await p.evaluate(() => [...document.querySelectorAll('#cobBody tr:first-child td')].map(c => [c.dataset.l, getComputedStyle(c).display !== 'none']));
    ok('celular la tabla se reduce a Alumno, Adeuda y Total del mes', vis.filter(([, v]) => v).map(([l]) => l).join() === 'Alumno,Adeuda,Total del mes', vis);
    ok('celular sin scroll horizontal en Cobros', await p.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1));
    await p.selectOption('select[data-cs]', 'tot'); await p.waitForTimeout(250);
    ok('celular se puede ordenar con el selector', await p.locator('select[data-cs]').inputValue() === 'tot');
    await p.click('#cobBody button[data-a=cobVer]'); await p.waitForTimeout(300);
    const caja = await p.locator('#cobDet').boundingBox();
    ok('celular el detalle entra en la pantalla', caja && caja.x >= 0 && caja.x + caja.width <= 376 && await p.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1), caja);
    await abrirClase(p, 'i1', 'c5', '2026-12-17');
    await p.fill('#df [name=al0]', 'Juan Pérez'); await guardar(p);
    await abrirClase(p, 'i1', 'c5', '2026-12-17');
    await p.click('#df button[data-x=faltaE][data-f=al][data-i="0"]'); await p.waitForTimeout(150);
    const f = await p.locator('#df .tipos-falta button').first().boundingBox();
    ok('celular las fichas de tipo de falta del esporádico se tocan fácil (alto ≥ 40) y entran', f && f.height >= 40 && f.x >= 0 && f.x + f.width <= 375, f);
    ok('celular el diálogo no se desborda', await p.evaluate(() => { const x = document.querySelector('#df'); return x.scrollWidth <= x.clientWidth + 1; }));
    ok('celular sin errores de página', errs.length === 0, errs);
  } catch (er) { ok('celular flujo', false, String(er.message).split('\n')[0]); }
  await ctx.close();
}

(async () => {
  const b = await chromium.launch();
  await editor(b);
  await instructor(b);
  await estimadas(b);
  await vencida(b);
  await alumnoVe(b, 1280, 'Alumno compu');
  await alumnoVe(b, 375, 'Alumno celular');
  await celular(b);
  await b.close();
  console.log(`\n${total - fails}/${total} OK`);
  process.exit(fails ? 1 : 0);
})();
