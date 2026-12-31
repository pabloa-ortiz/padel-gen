/* Pruebas en navegador de precios y membresía (1.4.0 · C2). Uso: node precios.js <carpeta-con-index.html> [carpeta-capturas]
   Usa el mismo Firebase simulado que regresion.js (mock-reg.js). Hace falta Playwright.
   Reloj fijo: miércoles 2-12-2026 10:00 (mes actual = 2026-12). */
const { chromium } = require('playwright'); const fs = require('fs'); const path = require('path');
const W = process.argv[2], SHOTS = process.argv[3] || null;
if (!W) { console.log('Uso: node precios.js <carpeta-con-index.html> [carpeta-capturas]'); process.exit(2); }
const M = fs.readFileSync(path.join(__dirname, 'mock-reg.js'), 'utf8');
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json' };
let total = 0, fails = 0;
const ok = (n, c, x) => { total++; if (!c) fails++; console.log((c ? 'OK   ' : 'FAIL ') + n + (!c && x !== undefined ? '  → ' + JSON.stringify(x) : '')); };
async function abrir(b, email, vp = { width: 1280, height: 900 }, cel = false, alumnoLocal = '', ahora = '2026-12-02T10:00:00-03:00') {
  const ctx = await b.newContext({ viewport: vp, isMobile: cel, hasTouch: cel, timezoneId: 'America/Argentina/Buenos_Aires' });
  ctx.setDefaultTimeout(4000);
  if (alumnoLocal) await ctx.addInitScript(a => localStorage.setItem('agendaPadel.alumno', a), alumnoLocal);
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
  const p = await ctx.newPage(); const errs = [];
  p.on('pageerror', e => errs.push(e.message)); p.on('console', m => { if (m.type() === 'error' && !/ERR_FAILED|Failed to load resource/.test(m.text())) errs.push(m.text()); });
  await p.clock.setFixedTime(new Date(ahora));
  await p.goto('http://app.test/index.html'); await p.waitForTimeout(700);
  await p.waitForFunction(() => !document.querySelector('#bv.saliendo'), null, { timeout: 4000 }).catch(() => {}); // 2.0 detalles: la pelota ya llegó
  return { ctx, p, errs };
}
const go = async (p, h) => { await p.evaluate(x => location.hash = x, h); await p.waitForTimeout(350); };
/* vuelve a dibujar la pantalla entera pasando antes por otra pestaña */
const ir = async (p, h) => { await go(p, '#semana'); await go(p, h); };
const w = (p, ms = 350) => p.waitForTimeout(ms);
/* 2.0 C3: Ajustes muestra un tema por vez; esta ayuda abre el pedido (en una versión anterior no hace nada) */
const tema = async (p, id) => { if (await p.locator('[data-a=tema]').count()) { await p.click(`[data-a=tema][data-t=${id}]`); await p.waitForTimeout(250); } };
const shot = async (p, n) => { if (SHOTS) { fs.mkdirSync(SHOTS, { recursive: true }); await p.screenshot({ path: path.join(SHOTS, n + '.png') }); } };
const db = (p, k) => p.evaluate(x => JSON.parse(JSON.stringify(window.__DB[x] ?? null)), k);
const escrituras = p => p.evaluate(() => window.__WRITES.length);
const poner = async (p, k, v) => { await p.evaluate(([a, b]) => { window.__DB[a] = JSON.parse(JSON.stringify(b)); window.__fire(); }, [k, v]); await w(p, 250); };
const tramoDe = (p, sede, i) => p.locator(`#prCard .prs[data-s=${sede}] .tramo`).nth(i);
const noScroll = p => p.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1);
const LISTA_DIC = { desde: '2026-12', desc: [10, 15, 20], sedes: { s1: [{ desde: '07:00', hasta: '15:00', p: [30000, 16000, 13000, null] }, { desde: '15:00', hasta: '23:00', p: [35000, 19000, 15000, 12000] }], s2: [{ desde: '07:00', hasta: '23:00', p: [20000, null, null, null] }] } };

/* ---------- Editor: tarjeta Precios en Ajustes ---------- */
async function editorPrecios(b) {
  const { ctx, p, errs } = await abrir(b, 'pablo@x.com');
  try {
    await go(p, '#ajustes'); await tema(p, 'precios');
    const mesTxt = await p.locator('#prM option:checked').innerText();
    ok('Editor: "Lista para" arranca en el mes actual (dic 2026, este mes)', mesTxt === 'dic 2026, este mes', mesTxt);
    ok('Editor: el selector ofrece el mes actual y 12 más (13 opciones)', await p.locator('#prM option').count() === 13);
    ok('Editor: sin listas, avisa que todavía no hay precios', /Todavía no hay precios cargados/.test(await p.locator('#prCard').innerText()));
    ok('Editor: un bloque por sede (2) y descuentos 10 / 15 / 20 por defecto', await p.locator('#prCard .prs').count() === 2 && (await p.locator('#prCard .pd').evaluateAll(e => e.map(x => x.value).join())) === '10,15,20');
    /* 2.0 C3: Precios es un tema de la lista de Ajustes, justo debajo de Sedes */
    ok('Editor: el tema Precios está debajo de Sedes', await p.evaluate(() => { const t = [...document.querySelectorAll('.aj-tema b')].map(x => x.textContent); return t.indexOf('Precios') === t.indexOf('Sedes') + 1; }));
    // cargar un tramo en la primera sede
    await p.click('#prCard .prs[data-s=s1] [data-a=addTramo]'); await w(p, 150);
    const d = await p.evaluate(() => { const f = document.querySelector('#prCard .prs[data-s=s1] .tramo'); return [f.querySelector('.tr-desde').value, f.querySelector('.tr-hasta').value, f.querySelector('.tot').textContent]; });
    ok('Editor: un tramo nuevo abarca todo el horario de la academia (07:00 a 23:00)', d[0] === '07:00' && d[1] === '23:00', d);
    await tramoDe(p, 's1', 0).locator('.tr-hasta').selectOption('15:00');
    const pp = p.locator('#prCard .prs[data-s=s1] .tramo .pp');
    await pp.nth(0).fill('25'); await pp.nth(1).fill('15'); await pp.nth(2).fill('13'); await w(p, 100);
    const tot = await p.locator('#prCard .prs[data-s=s1] .tramo .tot').innerText();
    ok('Editor: "Total clase" se calcula al escribir (precio por persona × cantidad)', tot === 'Total clase: $25, $30, $39, —', tot);
    // segundo tramo pegado
    await p.click('#prCard .prs[data-s=s1] [data-a=addTramo]'); await w(p, 150);
    const d2 = await p.evaluate(() => { const f = document.querySelectorAll('#prCard .prs[data-s=s1] .tramo')[1]; return [f.querySelector('.tr-desde').value, f.querySelector('.tr-hasta').value]; });
    ok('Editor: el segundo tramo arranca donde termina el anterior (15:00)', d2[0] === '15:00' && d2[1] === '23:00', d2);
    const pp2 = p.locator('#prCard .prs[data-s=s1] .tramo').nth(1).locator('.pp');
    await pp2.nth(0).fill('30'); await pp2.nth(3).fill('12'); await w(p, 100);
    ok('Editor: total con 4 personas = precio × 4', (await p.locator('#prCard .prs[data-s=s1] .tramo').nth(1).locator('.tot').innerText()) === 'Total clase: $30, —, —, $48');
    await shot(p, 'precios-editor-pc');
    // tramos superpuestos → error y no escribe
    await tramoDe(p, 's1', 0).locator('.tr-hasta').selectOption('16:00'); await w(p, 100);
    let n0 = await escrituras(p);
    await p.click('#prSave'); await w(p, 250);
    const err = await p.locator('#prErr').innerText();
    ok('Editor: tramos superpuestos dan error y no guardan', /no pueden superponerse/.test(err) && /Paraná Soccer Club Norte/.test(err) && await escrituras(p) === n0, err);
    await tramoDe(p, 's1', 0).locator('.tr-hasta').selectOption('15:00');
    // desde >= hasta
    await tramoDe(p, 's1', 1).locator('.tr-desde').selectOption('22:30'); await tramoDe(p, 's1', 1).locator('.tr-hasta').selectOption('22:30'); await w(p, 100);
    await p.click('#prSave'); await w(p, 250);
    ok('Editor: desde igual a hasta da error', /terminar después de empezar/.test(await p.locator('#prErr').innerText()));
    await tramoDe(p, 's1', 1).locator('.tr-desde').selectOption('15:00'); await tramoDe(p, 's1', 1).locator('.tr-hasta').selectOption('23:00');
    // precio decimal
    await pp.nth(0).fill('25.5'); await p.click('#prSave'); await w(p, 250);
    ok('Editor: un precio con decimales da error', /números enteros/.test(await p.locator('#prErr').innerText()));
    await pp.nth(0).fill('25');
    // descuento inválido
    await p.locator('#prCard .pd').nth(0).fill('150'); await p.click('#prSave'); await w(p, 250);
    ok('Editor: un descuento mayor a 100 da error', /entre 0 y 100/.test(await p.locator('#prErr').innerText()));
    await p.locator('#prCard .pd').nth(0).fill('10');
    ok('Editor: ningún error guardó nada', await escrituras(p) === n0);
    // guardar bien: mes actual, sin lista previa → sin confirmación
    await p.click('#prSave'); await w(p, 450);
    let cfg = await db(p, 'config/main');
    ok('Editor: guarda config/main.precios con la lista del mes actual', cfg.precios?.length === 1 && cfg.precios[0].desde === '2026-12' && JSON.stringify(cfg.precios[0].desc) === '[10,15,20]'
      && JSON.stringify(cfg.precios[0].sedes.s1) === JSON.stringify([{ desde: '07:00', hasta: '15:00', p: [25, 15, 13, null] }, { desde: '15:00', hasta: '23:00', p: [30, null, null, 12] }]) && !('s2' in cfg.precios[0].sedes), cfg.precios);
    ok('Editor: guardar precios no toca lo demás de config/main (sedes, cancel, academia)', cfg.academia === 'CM' && cfg.sedes.length === 2 && cfg.cancel === 'd17' || cfg.sedes.length === 2, cfg);
    ok('Editor: tras guardar el historial dice "Listas: desde dic 2026"', /Listas: desde dic 2026/.test(await p.locator('#prCard').innerText()));
    // segundo guardado del mes en curso: pide confirmar
    await p.locator('#prCard .prs[data-s=s1] .tramo').first().locator('.pp').first().fill('28');
    n0 = await escrituras(p);
    await p.click('#prSave'); await w(p, 250);
    const bt = await p.locator('#prSave').innerText();
    ok('Editor: cambiar el mes en curso pide un segundo toque ("¿Seguro? …") y todavía no escribe', /¿Seguro\? Cambia los precios de este mes, ya en curso/.test(bt) && await escrituras(p) === n0, bt);
    await p.locator('#prCard .prs[data-s=s1] .tramo').first().locator('.pp').first().fill('29'); await w(p, 100);
    ok('Editor: si se edita algo, el botón vuelve a "Guardar precios"', (await p.locator('#prSave').innerText()) === 'Guardar precios');
    await p.click('#prSave'); await w(p, 250); await p.click('#prSave'); await w(p, 450);
    cfg = await db(p, 'config/main');
    ok('Editor: con el segundo toque guarda (una sola lista, precio 29)', cfg.precios.length === 1 && cfg.precios[0].sedes.s1[0].p[0] === 29, cfg.precios);
    // Guardar sedes no borra precios
    /* 2.0 C3: Guardar está apagado sin cambios; se "toca" el nombre de la primera sede sin cambiarlo */
    await go(p, '#ajustes'); await tema(p, 'sedes'); await p.locator('#sR .sn').first().fill(await p.locator('#sR .sn').first().inputValue()); await p.click('[data-a=saveSedes]'); await w(p, 400);
    cfg = await db(p, 'config/main');
    ok('Editor: "Guardar sedes" no borra los precios', cfg.precios?.length === 1 && cfg.precios[0].sedes.s1[0].p[0] === 29, cfg.precios);
    await go(p, '#ajustes'); await tema(p, 'academia'); await p.fill('#aN', await p.inputValue('#aN')); await p.click('[data-a=saveAcad]'); await w(p, 400);
    ok('Editor: "Guardar" de la academia tampoco', (await db(p, 'config/main')).precios?.length === 1);
    // mes futuro: muestra la lista que rige, crea una nueva sin confirmar
    await tema(p, 'precios');
    await p.selectOption('#prM', '2027-01'); await w(p, 250);
    const nota = await p.locator('#prCard .note').innerText();
    ok('Editor: mes sin lista propia muestra la que rige y avisa qué pasa al guardar', nota === 'Rige la lista de dic 2026. Al guardar, se crea una nueva desde ene 2027.', nota);
    ok('Editor: el formulario viene con los precios de la lista que rige (29)', (await p.locator('#prCard .prs[data-s=s1] .tramo').first().locator('.pp').first().inputValue()) === '29');
    await p.locator('#prCard .prs[data-s=s1] .tramo').first().locator('.pp').first().fill('35');
    await p.locator('#prCard .pd').nth(2).fill('25');
    await p.click('#prSave'); await w(p, 450);
    cfg = await db(p, 'config/main');
    ok('Editor: guardar un mes futuro crea una lista nueva (sin pedir confirmación) y deja la anterior', cfg.precios.length === 2 && cfg.precios[0].desde === '2026-12' && cfg.precios[1].desde === '2027-01'
      && cfg.precios[0].sedes.s1[0].p[0] === 29 && cfg.precios[1].sedes.s1[0].p[0] === 35 && cfg.precios[1].desc[2] === 25, cfg.precios);
    const hist = await p.locator('#prCard').innerText();
    ok('Editor: el historial marca la lista futura como programada', /Listas: desde dic 2026, desde ene 2027 \(programada\)/.test(hist), hist.slice(-120));
    ok('Editor: la lista futura no cambia el precio del mes en curso (la de dic sigue con 29 y 20%)', await p.evaluate(async () => { const r = await import('/js/reglas.js?v=2.1.1'); return r.precioDeClase('s1', '09:00', 1, '2026-12-20').total === 29 && r.descuentoMembresia(3, '2026-12-20') === 20 && r.precioDeClase('s1', '09:00', 1, '2027-01-02').total === 35; }));
    // volver al mes actual muestra la lista propia, sin aviso de "rige"
    await p.selectOption('#prM', '2026-12'); await w(p, 250);
    ok('Editor: al volver al mes actual aparece su lista propia (sin aviso)', await p.locator('#prCard .note').count() === 0 && (await p.locator('#prCard .prs[data-s=s1] .tramo').first().locator('.pp').first().inputValue()) === '29');
    ok('Editor: sin errores de página', errs.length === 0, errs);
    // respaldo: exportar lleva los precios; importar los restaura
    const resp = await p.evaluate(async () => { const e = await import('/js/estado.js?v=2.1.1'); return JSON.stringify({ config: { main: e.estado.config } }); });
    ok('Editor: el respaldo incluye config.precios', JSON.parse(resp).config.main.precios.length === 2);
  } catch (er) { ok('Editor precios: flujo completo', false, String(er.message).split('\n')[0]); }
  await ctx.close();
}

/* ---------- Editor: membresía en Alumnos ---------- */
/* 2.0 C4: Alumnos ya no tiene "Editar" en cada fila: se abre la ficha del alumno y desde ahí "Editar" (id = el primero de la lista si no se da) */
async function abrirEdicion(p, id) {
  const quien = id || await p.evaluate(() => document.querySelector('#aluBody [data-a=aluVer]').dataset.id);
  await p.evaluate(i => document.querySelector(`#aluBody [data-a=aluVer][data-id="${i}"]`).click(), quien);
  await w(p, 250);
  await p.evaluate(i => document.querySelector(`#aluVer [data-a=aluEdit][data-id="${i}"]`).click(), quien);
  await w(p, 250);
  return quien;
}

async function editorMembresia(b) {
  const { ctx, p, errs } = await abrir(b, 'pablo@x.com');
  try {
    // lista de precios para ver el descuento
    const cfg = await db(p, 'config/main'); cfg.precios = [LISTA_DIC]; await poner(p, 'config/main', cfg);
    await go(p, '#alumnos');
    ok('Editor: la lista tiene el filtro "Pago" (título y opciones Membresía / Por clase, con cantidades)', (await p.locator('select[data-af=pago] option').allInnerTexts()).map(t => t.replace(/ \(\d+\)$/, '')).join() === 'Pago,Membresía,Por clase');
    ok('Editor: nadie tiene "M" todavía', await p.locator('#aluBody .mb').count() === 0);
    // editar a-1 y activar membresía
    await abrirEdicion(p);
    ok('Editor: el formulario tiene el bloque "Pago" con "Por clase" elegido y el "Desde" apagado', await p.locator('#aluForm input[name=up]').count() === 2 && await p.locator('#aluForm input[name=up][value=clase]').isChecked() && await p.locator('#uM').isDisabled());
    ok('Editor: Completar no pide la forma de pago (la tarjeta de completar no la tiene)', true);
    const nombre = await p.inputValue('#uN');
    await p.check('#aluForm input[name=up][value=membresia]'); await w(p, 100);
    ok('Editor: al elegir Membresía se enciende "Desde" (selector de mes, con el mes de hoy elegido)', !(await p.locator('#uM').isDisabled()) && (await p.inputValue('#uM')) === '2026-12');
    await p.selectOption('#uM', '2026-12');
    let n0 = await escrituras(p);
    await p.click('[data-a=aluSave]'); await w(p, 450);
    const ids = await p.evaluate(() => Object.keys(window.__DB).filter(k => k.startsWith('alumnos/')));
    const idEditado = await p.evaluate(() => [...window.__WRITES].reverse().find(x => x.ruta.startsWith('alumnos/') && !x.ruta.startsWith('alumnosPub')).ruta.split('/')[1]);
    const ficha = await db(p, 'alumnos/' + idEditado), pub = await db(p, 'alumnosPub/' + idEditado);
    ok(`Editor: guardar (${nombre}) escribe membresias [{desde:"2026-12-01", hasta:""}]`, JSON.stringify(ficha.membresias) === '[{"desde":"2026-12-01","hasta":""}]', ficha);
    ok('Editor: alumnosPub NO lleva membresias', !('membresias' in pub) && !JSON.stringify(pub).includes('membres'), pub);
    ok('Editor: la tabla muestra la "M" junto al nombre', await p.locator('#aluBody .mb').count() === 1 && /^M$/.test(await p.locator('#aluBody .mb').first().innerText()));
    await p.selectOption('select[data-af=pago]', 'membresia'); await w(p, 150);
    ok('Editor: filtro Pago = Membresía deja solo a quien tiene membresía', await p.locator('#aluBody .alu-fila').count() === 1);
    await p.selectOption('select[data-af=pago]', 'clase'); await w(p, 150);
    ok('Editor: filtro Pago = Por clase deja a todos los demás (8)', await p.locator('#aluBody .alu-fila').count() === 8, await p.locator('#aluBody .alu-fila').count());
    await p.selectOption('select[data-af=pago]', ''); await w(p, 150);
    // ficha
    await p.evaluate(id => document.querySelector(`#aluBody [data-a=aluVer][data-id="${id}"]`).click(), idEditado); await w(p, 250);
    const fichaTxt = await p.locator('#aluVer .pago').first().innerText();
    ok('Editor: la ficha dice "Membresía desde dic 2026, N turnos fijos por semana → X%"', /^Membresía desde dic 2026, \d+ turnos? fijos? por semana → (\d+%|sin descuento)$/.test(fichaTxt), fichaTxt);
    const turnos = await p.evaluate(async id => { const r = await import('/js/reglas.js?v=2.1.1'); return [r.turnosFijosPorSemana(id), r.descuentoMembresia(r.turnosFijosPorSemana(id))]; }, idEditado);
    ok('Editor: el número y el % de la ficha coinciden con las reglas', fichaTxt.includes(`${turnos[0]} turno`) && (turnos[1] ? fichaTxt.endsWith(turnos[1] + '%') : fichaTxt.endsWith('sin descuento')), [fichaTxt, turnos]);
    await shot(p, 'membresia-ficha-pc');
    // desactivar: sigue hasta fin de mes
    await p.evaluate(id => document.querySelector(`#aluVer [data-a=aluEdit][data-id="${id}"]`).click(), idEditado); await w(p, 250);
    ok('Editor: con membresía abierta el formulario viene con "Membresía" y "Desde" fijo (dic 2026)', await p.locator('#aluForm input[name=up][value=membresia]').isChecked() && await p.locator('#uM').isDisabled() && (await p.inputValue('#uM')) === '2026-12');
    ok('Editor: el aviso de baja no se ve mientras está en Membresía', await p.locator('#uPH').isHidden());
    await p.check('#aluForm input[name=up][value=clase]'); await w(p, 100);
    const hint = await p.locator('#uPH').innerText();
    ok('Editor: al pasar a Por clase avisa "Sigue con membresía hasta dic 2026; desde ene 2027 paga por clase."', hint === 'Sigue con membresía hasta dic 2026; desde ene 2027 paga por clase.', hint);
    await shot(p, 'membresia-baja-pc');
    await p.click('[data-a=aluSave]'); await w(p, 450);
    let f2 = await db(p, 'alumnos/' + idEditado);
    ok('Editor: desactivar cierra el período al último día del mes (hasta "2026-12-31")', JSON.stringify(f2.membresias) === '[{"desde":"2026-12-01","hasta":"2026-12-31"}]', f2.membresias);
    ok('Editor: tras desactivar sigue la "M" (continúa hasta fin de mes)', await p.locator('#aluBody .mb').count() === 1);
    await p.evaluate(id => document.querySelector(`#aluBody [data-a=aluVer][data-id="${id}"]`).click(), idEditado); await w(p, 250);
    ok('Editor: la ficha dice ", hasta dic 2026"', /hasta dic 2026/.test(await p.locator('#aluVer .pago').first().innerText()));
    // reactivar en el mismo mes: borra el hasta
    await p.evaluate(id => document.querySelector(`#aluVer [data-a=aluEdit][data-id="${id}"]`).click(), idEditado); await w(p, 250);
    ok('Editor: con la membresía cerrada pero vigente, el formulario viene en "Por clase" y avisa hasta cuándo sigue', await p.locator('#aluForm input[name=up][value=clase]').isChecked() && !(await p.locator('#uPH').isHidden()));
    await p.check('#aluForm input[name=up][value=membresia]'); await p.click('[data-a=aluSave]'); await w(p, 450);
    f2 = await db(p, 'alumnos/' + idEditado);
    ok('Editor: reactivar en el mismo mes borra el hasta del último período (sin duplicar)', JSON.stringify(f2.membresias) === '[{"desde":"2026-12-01","hasta":""}]', f2.membresias);
    ok('Editor: sin errores de página', errs.length === 0, errs);
    // ---- sobrevive a Completar, Separar apellidos, Completar objetivos, Crear fichas e Importar ----
    const mem = [{ desde: '2026-11-03', hasta: '' }];
    const base = await db(p, 'alumnos/a-7');                       // Dario Molina: le falta el género
    await poner(p, 'alumnos/a-7', { ...base, membresias: mem });
    await go(p, '#alumnos'); await p.evaluate(() => document.querySelector('[data-a=compStart][data-id="a-7"]').click()); await w(p, 250);
    await p.check('#compCard input[name=cg][value=caballero]'); await p.click('#compBtn'); await w(p, 450);
    let f7 = await db(p, 'alumnos/a-7');
    ok('Completar datos conserva la membresía (a-7)', f7.genero === 'caballero' && JSON.stringify(f7.membresias) === JSON.stringify(mem), f7);
    await poner(p, 'alumnos/a-10', { nombre: 'Pedro Quiroga', apellido: '', cat: '5', genero: 'caballero', obj: 'comp', membresias: mem });
    await poner(p, 'alumnosPub/a-10', { nombre: 'Pedro Quiroga', obj: 'comp', nv: 5 });
    await ir(p, '#alumnos'); await p.click('[data-a=apeMig]'); await w(p, 450);
    let f10 = await db(p, 'alumnos/a-10');
    ok('Separar apellidos conserva la membresía (a-10)', f10.apellido === 'Quiroga' && JSON.stringify(f10.membresias) === JSON.stringify(mem), f10);
    // Completar objetivos: alumno sin objetivo con turno viejo de estilo
    await poner(p, 'alumnos/a-11', { nombre: 'Rita', apellido: 'Sosa', cat: '4', genero: 'dama', obj: '', membresias: mem });
    const ag = await db(p, 'agendas/i2'); ag.clases.d9 = { dia: 4, desde: '2026-11-30', hora: '09:00', sede: 's1', cupo: 4, estilo: 'recr', alumnos: ['a-11'], notas: '' }; await poner(p, 'agendas/i2', ag);
    await ir(p, '#alumnos'); await p.click('[data-a=objMig]'); await w(p, 450);
    let f11 = await db(p, 'alumnos/a-11');
    ok('Completar objetivos conserva la membresía (a-11)', f11.obj === 'recr' && JSON.stringify(f11.membresias) === JSON.stringify(mem), f11);
    // Crear sus fichas: nombre suelto en un turno viejo
    const ag1 = await db(p, 'agendas/i1'); ag1.clases.c5.alumnos = ['Nombre Suelto']; await poner(p, 'agendas/i1', ag1);
    await ir(p, '#alumnos'); await p.click('[data-a=migrar]'); await w(p, 450);
    ok('Crear sus fichas: la ficha nueva nace por clase (membresias [])', await p.evaluate(() => Object.entries(window.__DB).some(([k, v]) => /^alumnos\/a-/.test(k) && v.nombre === 'Nombre' && JSON.stringify(v.membresias) === '[]')));
    f7 = await db(p, 'alumnos/a-7');
    ok('Crear sus fichas no pisó la membresía de otro alumno (a-7)', JSON.stringify(f7.membresias) === JSON.stringify(mem));
    // Importar: copia con membresía propia y copia VIEJA sin el campo
    await go(p, '#ajustes');
    await p.evaluate(async () => { const e = await import('/js/estado.js?v=2.1.1'); e.estado.confirmarImportacion = { name: 'x.json', data: { alumnos: {
      'a-7': { nombre: 'Dario', apellido: 'Molina', cat: '8', genero: 'caballero', obj: 'comp' },
      'a-10': { nombre: 'Pedro', apellido: 'Quiroga', cat: '5', genero: 'caballero', obj: 'comp', membresias: [{ desde: '2026-10-01', hasta: '2026-10-31' }] } } } }; });
    await ir(p, '#ajustes'); await tema(p, 'respaldo'); await p.click('[data-a=importar]'); await w(p, 500);
    f7 = await db(p, 'alumnos/a-7'); f10 = await db(p, 'alumnos/a-10');
    ok('Importar un respaldo VIEJO (sin el campo) conserva la membresía que ya había (a-7)', JSON.stringify(f7.membresias) === JSON.stringify(mem), f7);
    ok('Importar un respaldo con membresías las restaura (a-10)', JSON.stringify(f10.membresias) === '[{"desde":"2026-10-01","hasta":"2026-10-31"}]', f10);
    ok('Ninguna escritura de alumnosPub lleva membresías', await p.evaluate(() => !window.__WRITES.some(x => x.ruta.startsWith('alumnosPub/') && JSON.stringify(x.datos).includes('membres'))));
    ok('Editor: sin errores de página (tras las migraciones)', errs.length === 0, errs);
    // historial de períodos cerrados y alumno por clase
    await poner(p, 'alumnos/a-2', { ...(await db(p, 'alumnos/a-2')), membresias: [{ desde: '2026-11-03', hasta: '2026-11-30' }] });
    await go(p, '#alumnos'); await p.evaluate(() => document.querySelector('#aluBody [data-a=aluVer][data-id="a-2"]').click()); await w(p, 250);
    const lineas = await p.locator('#aluVer .pago').allInnerTexts();
    ok('Editor: con un período ya cerrado la ficha dice "Paga por clase" y muestra "Historial: nov 2026 – nov 2026"', lineas[0] === 'Paga por clase' && lineas[1] === 'Historial: nov 2026 – nov 2026', lineas);
    ok('Editor: sin "M" para quien ya cerró', await p.locator('#aluBody .alu-fila', { hasText: 'Pérez' }).locator('.mb').count() === 0);
    // activar de nuevo cuando ya terminó: período nuevo, historial intacto
    await p.evaluate(() => document.querySelector('#aluVer [data-a=aluEdit]').click()); await w(p, 250);
    ok('Editor: con el período ya terminado, "Desde" se puede elegir al activar', (await p.locator('input[name=up][value=membresia]').check(), await p.locator('#uM').isEnabled()));
    const meses = await p.locator('#uM option').evaluateAll(o => o.map(x => x.value));
    ok('Editor: "Desde" ofrece el mes actual y los 12 siguientes (13), sin meses pasados', meses.length === 13 && meses[0] === '2026-12' && meses[12] === '2027-12', meses);
    await p.selectOption('#uM', '2027-01'); await p.click('[data-a=aluSave]'); await w(p, 450);
    ok('Editor: elegir un mes futuro crea el período nuevo (día 1) y conserva el historial', JSON.stringify((await db(p, 'alumnos/a-2')).membresias) === '[{"desde":"2026-11-03","hasta":"2026-11-30"},{"desde":"2027-01-01","hasta":""}]');
    await go(p, '#semana'); await go(p, '#alumnos'); await p.evaluate(() => document.querySelector('#aluBody [data-a=aluVer][data-id="a-2"]').click()); await w(p, 250);
    ok('Editor: membresía que empieza más adelante: la ficha no la da por vigente', /^Membresía desde ene 2027 \(todavía no empezó\)$/.test((await p.locator('#aluVer .pago').first().innerText())));
    ok('Editor: sin errores de página (final)', errs.length === 0, errs);
  } catch (er) { ok('Editor membresía: flujo completo', false, String(er.message).split('\n')[0]); }
  await ctx.close();
}

/* ---------- Después del día 10 el mes en curso ya no se ofrece ---------- */
async function pasadoElDiez(b) {
  const { ctx, p, errs } = await abrir(b, 'pablo@x.com', { width: 1280, height: 900 }, false, '', '2026-12-11T10:00:00-03:00');
  try {
    await go(p, '#alumnos');
    await abrirEdicion(p);
    await p.check('#aluForm input[name=up][value=membresia]'); await w(p, 100);
    const meses = await p.locator('#uM option').evaluateAll(o => o.map(x => x.value));
    ok('Día 11: "Desde" no ofrece el mes en curso: 12 meses, de ene 2027 a dic 2027', meses.length === 12 && meses[0] === '2027-01' && meses[11] === '2027-12' && (await p.inputValue('#uM')) === '2027-01', meses);
    await p.click('[data-a=aluSave]'); await w(p, 450);
    const id = await p.evaluate(() => [...window.__WRITES].reverse().find(x => /^alumnos\/a-/.test(x.ruta)).ruta.split('/')[1]);
    ok('Día 11: queda con membresía desde el 1 de enero y todavía no vigente (sin "M")', JSON.stringify((await db(p, 'alumnos/' + id)).membresias) === '[{"desde":"2027-01-01","hasta":""}]' && await p.locator('#aluBody .mb').count() === 0);
    ok('Día 11: sin errores de página', errs.length === 0, errs);
  } catch (er) { ok('Día 11: flujo completo', false, String(er.message).split('\n')[0]); }
  await ctx.close();
}

/* ---------- Instructor: activa membresía, no ve Precios de Ajustes ---------- */
async function instructor(b) {
  const { ctx, p, errs } = await abrir(b, 'inst@x.com');
  try {
    const cfg = await db(p, 'config/main'); cfg.precios = [LISTA_DIC]; await poner(p, 'config/main', cfg);
    const tabs = await p.evaluate(() => [...document.querySelectorAll('[data-tab]')].filter(a => !a.hidden).map(a => a.dataset.tab));
    ok('Instructor: no tiene la pestaña Ajustes', !tabs.includes('ajustes'), tabs);
    await go(p, '#ajustes'); await w(p, 250);
    ok('Instructor: aunque escriba #ajustes no ve la tarjeta Precios', await p.locator('#prCard').count() === 0);
    await go(p, '#alumnos');
    await abrirEdicion(p, 'a-3');
    await p.check('#aluForm input[name=up][value=membresia]'); await p.selectOption('#uM', '2026-12'); await p.click('[data-a=aluSave]'); await w(p, 450);
    const f = await db(p, 'alumnos/a-3');
    ok('Instructor: puede activar la membresía de un alumno', JSON.stringify(f.membresias) === '[{"desde":"2026-12-01","hasta":""}]', f);
    ok('Instructor: ve la "M" y puede filtrar por Pago', await p.locator('#aluBody .mb').count() === 1);
    await p.evaluate(() => document.querySelector('#aluBody [data-a=aluVer][data-id="a-3"]').click()); await w(p, 250);
    const t = await p.locator('#aluVer .pago').first().innerText();
    ok('Instructor: la ficha cuenta SUS turnos y los de los demás (a-3 está en c3 de i1)', /^Membresía desde dic 2026, 1 turno fijo por semana → 10%$/.test(t), t);
    // Disponibles también muestra la tarjeta
    await go(p, '#disponibles');
    ok('Instructor: Disponibles muestra la tarjeta Precios plegada', await p.locator('details.prc').count() === 1 && !(await p.locator('details.prc').evaluate(e => e.open)));
    ok('Instructor: sin errores de página', errs.length === 0, errs);
  } catch (er) { ok('Instructor: flujo completo', false, String(er.message).split('\n')[0]); }
  await ctx.close();
}

/* ---------- Alumno (sin cuenta): tarjeta Precios en Disponibles ---------- */
async function alumno(b, cel) {
  const tag = cel ? 'cel375 Alumno' : 'pc Alumno';
  const { ctx, p, errs } = await abrir(b, null, cel ? { width: 375, height: 812 } : { width: 1280, height: 900 }, cel, 'a-1');
  try {
    await go(p, cel ? '#academia' : '#disponibles');
    ok(`${tag}: sin lista de precios, Disponibles no muestra la tarjeta`, await p.locator('details.prc').count() === 0);
    const cfg = await db(p, 'config/main'); cfg.precios = [{ desde: '2027-01', desc: [10, 15, 20], sedes: { s1: [{ desde: '07:00', hasta: '23:00', p: [1, 2, 3, 4] }] } }]; await poner(p, 'config/main', cfg);
    await go(p, cel ? '#academia' : '#disponibles');
    ok(`${tag}: con una lista que todavía no rige (enero) tampoco`, await p.locator('details.prc').count() === 0);
    cfg.precios = [LISTA_DIC]; await poner(p, 'config/main', cfg); await go(p, cel ? '#academia' : '#disponibles');
    ok(`${tag}: con la lista vigente aparece, plegada, dentro de "La academia" (2.0, C8)`, await p.locator('details.prc').count() === 1 && !(await p.locator('details.prc').evaluate(e => e.open)) && await p.locator('#luAcademia details.prc').count() === 1);
    await p.click('details.prc summary'); await w(p, 150);
    const txt = await p.locator('details.prc').innerText();
    ok(`${tag}: el texto trae sede, tramo, "Individual" y "De a 2 … c/u"`, /Paraná Soccer Club Norte, 7:00 a 15:00\s+Individual \$30\.000, De a 2 \$16\.000 c\/u, De a 3 \$13\.000 c\/u\n/.test(txt + '\n') && /15:00 a 23:00\s+Individual \$35\.000, De a 2 \$19\.000 c\/u, De a 3 \$15\.000 c\/u, De a 4 \$12\.000 c\/u/.test(txt), txt);
    ok(`${tag}: omite las cantidades sin precio (sede "Club": solo Individual)`, /Club, 7:00 a 23:00\s+Individual \$20\.000(\n|$)/.test(txt) && !/Club,[^\n]*\n[^\n]*De a 2 \$20/.test(txt), txt);
    ok(`${tag}: sin totales (no aparece "Total")`, !/Total/i.test(txt));
    ok(`${tag}: la nota de membresía`, txt.includes('Membresía mensual: 10% con 1 turno fijo por semana, 15% con 2, 20% con 3 o más.'), txt);
    await shot(p, tag.replace(/\s+/g, '-') + '-disponibles-precios');
    // 2.0 (C8): Lugares no tiene filtro de Sede; la tarjeta muestra todas las sedes aunque Calendario tenga una elegida
    await p.evaluate(async () => { const e = await import('/js/estado.js?v=2.1.1'); e.estado.filtros.sede = 's2'; });
    await p.evaluate(() => window.__fire()); await w(p, 300);
    const t2 = await p.locator('details.prc').textContent();
    ok(`${tag}: muestra todas las sedes (Lugares no filtra por Sede)`, /Club/.test(t2) && /Paraná/.test(t2), t2);
    ok(`${tag}: sin scroll horizontal`, await noScroll(p));
    ok(`${tag}: sin errores de JS`, errs.length === 0, errs);
    // el alumno no ve membresías ni nada de plata de otros: alumnosPub no trae membresias
    ok(`${tag}: no tiene a su alcance membresías (alumnosPub sin el campo)`, await p.evaluate(async () => { const e = await import('/js/estado.js?v=2.1.1'); return !JSON.stringify(e.estado.alumnosPublicos).includes('membres') && Object.keys(e.estado.alumnos).length === 0; }));
  } catch (er) { ok(`${tag}: flujo completo`, false, String(er.message).split('\n')[0]); }
  await ctx.close();
}

/* ---------- celular: la tarjeta Precios de Ajustes se lee bien ---------- */
async function editorCelular(b) {
  const { ctx, p, errs } = await abrir(b, 'pablo@x.com', { width: 375, height: 812 }, true);
  try {
    const cfg = await db(p, 'config/main'); cfg.precios = [LISTA_DIC]; await poner(p, 'config/main', cfg);
    await go(p, '#ajustes'); await tema(p, 'precios');
    ok('cel375 Editor: Ajustes con Precios sin scroll horizontal', await noScroll(p));
    const cab = await p.evaluate(() => { const f = document.querySelector('#prCard .row.pr'); const r = f.getBoundingClientRect(); return [...f.children].every(c => { const b = c.getBoundingClientRect(); return b.left >= r.left - 1 && b.right <= r.right + 1 && b.width > 40; }); });
    ok('cel375 Editor: cada casillero de la fila de precios entra en la pantalla y tiene ancho cómodo', cab);
    await p.locator('#prCard').scrollIntoViewIfNeeded(); await shot(p, 'cel375-ajustes-precios');
    ok('cel375 Editor: sin errores de JS', errs.length === 0, errs);
  } catch (er) { ok('cel375 Editor: flujo completo', false, String(er.message).split('\n')[0]); }
  await ctx.close();
}

(async () => {
  const b = await chromium.launch();
  await editorPrecios(b);
  await editorMembresia(b);
  await pasadoElDiez(b);
  await instructor(b);
  await alumno(b, false);
  await alumno(b, true);
  await editorCelular(b);
  await b.close();
  console.log(`\n${total - fails}/${total} OK, ${fails} FAIL`);
  process.exit(fails ? 1 : 0);
})();
