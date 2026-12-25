/* Pruebas en navegador de canchas y porcentajes (1.5.0 · C2). Uso: node canchas.js <carpeta-con-index.html> [carpeta-capturas]
   Usa el mismo Firebase simulado que regresion.js (mock-reg.js). Hace falta Playwright.
   Reloj fijo: miércoles 2-12-2026 10:00 (mes actual = 2026-12). */
const { chromium } = require('playwright'); const fs = require('fs'); const path = require('path');
const W = process.argv[2], SHOTS = process.argv[3] || null;
if (!W) { console.log('Uso: node canchas.js <carpeta-con-index.html> [carpeta-capturas]'); process.exit(2); }
const M = fs.readFileSync(path.join(__dirname, 'mock-reg.js'), 'utf8');
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json' };
let total = 0, fails = 0;
const ok = (n, c, x) => { total++; if (!c) fails++; console.log((c ? 'OK   ' : 'FAIL ') + n + (!c && x !== undefined ? '  → ' + JSON.stringify(x) : '')); };
async function abrir(b, email, vp = { width: 1280, height: 900 }, cel = false, alumnoLocal = '', ahora = '2026-12-02T10:00:00-03:00', sinRegla = false) {
  const ctx = await b.newContext({ viewport: vp, isMobile: cel, hasTouch: cel, timezoneId: 'America/Argentina/Buenos_Aires' });
  ctx.setDefaultTimeout(4000);
  if (sinRegla) await ctx.addInitScript(() => localStorage.setItem('mockSinReglaPrivado', '1'));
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
const LISTA_DIC_PRECIOS = { desde: '2026-12', desc: [10, 15, 20], sedes: { s1: [{ desde: '07:00', hasta: '15:00', p: [30000, 16000, 13000, null] }, { desde: '15:00', hasta: '23:00', p: [35000, 19000, 15000, 12000] }], s2: [{ desde: '07:00', hasta: '23:00', p: [20000, null, null, null] }] } };

const CO = sede => `#caCard .prs[data-s=${sede}] .ca-co`;
const cc = (p, sede, i) => p.locator(`#caCard .prs[data-s=${sede}] .tramo`).nth(i);
const card = p => p.locator('#caCard').innerText();
const escribirPrivado = p => p.evaluate(() => window.__WRITES.filter(x => x.ruta === 'privado/main'));
/* captura el respaldo que descarga la app (queda en window.__blob) */
const capturarRespaldo = p => p.evaluate(() => { window.__blob = null; const o = URL.createObjectURL.bind(URL); URL.createObjectURL = b => { b.text().then(t => { window.__blob = t; }); return o(b); }; });
const NUEVE = { desde: '2026-12', ayudante: 30, comisiones: { s1: 10, s2: 0 }, sedes: { s1: [{ desde: '07:00', hasta: '15:00', c: 10000 }, { desde: '15:00', hasta: '23:00', c: 15000 }] } };

/* ---------- Editor: tarjeta Canchas y porcentajes en Ajustes ---------- */
async function editorCanchas(b) {
  const { ctx, p, errs } = await abrir(b, 'pablo@x.com');
  try {
    await go(p, '#ajustes'); await tema(p, 'comisiones');
    /* 2.0 C3: "Canchas y porcentajes" pasó a ser el tema Comisiones, después de Precios y Cancelaciones */
    ok('Editor: el tema Comisiones está después de Precios', await p.evaluate(() => { const t = [...document.querySelectorAll('.aj-tema b')].map(x => x.textContent); return t.indexOf('Comisiones') === t.indexOf('Precios') + 2; }));
    ok('Editor: "Lista para" arranca en el mes actual y ofrece 13 meses', (await p.locator('#caM option:checked').innerText()) === 'dic 2026 · este mes' && await p.locator('#caM option').count() === 13);
    ok('Editor: sin datos avisa que todavía no hay costos ni porcentajes', /Todavía no hay costos ni porcentajes cargados/.test(await card(p)));
    ok('Editor: un bloque por sede (2) y los dos porcentajes con su ayuda', await p.locator('#caCard .prs').count() === 2 && await p.locator('#caCard .ca-ay').count() === 1 && /del neto de la clase, después de la cancha/.test(await card(p)) && /la pagan los instructores no vinculados, sobre lo facturado menos la cancha/.test(await card(p)));
    ok('Editor: la comisión de la academia es una por sede (2 campos) y el ayudante uno general', await p.locator('#caCard .ca-co').count() === 2 && await p.locator('#caCard .ca-ay').count() === 1);
    ok('Editor: los campos dicen "Costo por hora", "Ayudante" y "Comisión de la academia"', await (async () => { await p.click('#caCard .prs[data-s=s1] [data-a=addTramoCancha]'); const t = await card(p); return /Costo por hora/.test(t) && /Ayudante/.test(t) && /Comisión de la academia/.test(t); })());
    const d = await p.evaluate(() => { const f = document.querySelector('#caCard .prs[data-s=s1] .tramo'); return [f.querySelector('.tr-desde').value, f.querySelector('.tr-hasta').value]; });
    ok('Editor: un tramo nuevo abarca todo el horario de la academia (07:00 a 23:00)', d[0] === '07:00' && d[1] === '23:00', d);
    await cc(p, 's1', 0).locator('.tr-hasta').selectOption('15:00'); await cc(p, 's1', 0).locator('.cc').fill('10000');
    await p.click('#caCard .prs[data-s=s1] [data-a=addTramoCancha]'); await w(p, 150);
    const d2 = await p.evaluate(() => { const f = document.querySelectorAll('#caCard .prs[data-s=s1] .tramo')[1]; return [f.querySelector('.tr-desde').value, f.querySelector('.tr-hasta').value]; });
    ok('Editor: el segundo tramo arranca donde termina el anterior (15:00)', d2[0] === '15:00' && d2[1] === '23:00', d2);
    await cc(p, 's1', 1).locator('.cc').fill('15000');
    await p.fill('#caCard .ca-ay', '30'); await p.fill(CO('s1'), '10');
    await shot(p, 'canchas-editor-pc');
    // superpuestos → error y no escribe
    await cc(p, 's1', 0).locator('.tr-hasta').selectOption('16:00'); await w(p, 100);
    let n0 = await escrituras(p);
    await p.click('#caSave'); await w(p, 250);
    const err = await p.locator('#caErr').innerText();
    ok('Editor: tramos superpuestos dan error con el nombre de la sede y no guardan', /no pueden superponerse/.test(err) && /Paraná Soccer Club Norte/.test(err) && await escrituras(p) === n0, err);
    await cc(p, 's1', 0).locator('.tr-hasta').selectOption('15:00');
    // porcentaje fuera de rango
    await p.fill(CO('s1'), '120'); await p.click('#caSave'); await w(p, 250);
    ok('Editor: un porcentaje mayor a 100 da error y no guarda', /entre 0 y 100/.test(await p.locator('#caErr').innerText()) && await escrituras(p) === n0);
    await p.fill(CO('s1'), '10'); await p.fill('#caCard .ca-ay', '12.5'); await p.click('#caSave'); await w(p, 250);
    ok('Editor: un porcentaje con decimales da error y no guarda', /entre 0 y 100/.test(await p.locator('#caErr').innerText()) && await escrituras(p) === n0);
    await p.fill('#caCard .ca-ay', '30');
    await cc(p, 's1', 0).locator('.cc').fill('-5'); await p.click('#caSave'); await w(p, 250);
    ok('Editor: un costo negativo da error y no guarda', /enteros/.test(await p.locator('#caErr').innerText()) && await escrituras(p) === n0);
    await cc(p, 's1', 0).locator('.cc').fill('10000');
    // guardar la primera lista (no hay lista del mes en curso: no pide segundo toque)
    await p.click('#caSave'); await w(p, 450);
    const e1 = await escribirPrivado(p), guardado = await db(p, 'privado/main');
    ok('Editor: guarda la primera lista en privado/main sin pedir confirmación', e1.length === 1 && JSON.stringify(guardado) === JSON.stringify({ canchas: [NUEVE] }), guardado);
    ok('Editor: la tarjeta se redibuja con lo guardado y el historial dice "Listas: desde dic 2026"', /Listas: desde dic 2026/.test(await card(p)) && (await p.locator('#caCard .ca-ay').inputValue()) === '30' && await p.locator('#caCard .tramo').count() === 2);
    ok('Editor: guardar canchas no toca config/main (los precios siguen públicos y aparte)', await p.evaluate(() => !window.__WRITES.some(x => x.ruta === 'config/main')));
    // mes en curso: segundo toque
    await p.fill('#caCard .ca-ay', '35'); await p.click('#caSave'); await w(p, 250);
    ok('Editor: cambiar la lista del mes en curso pide segundo toque ("¿Seguro? …")', /¿Seguro\? Cambia los valores de este mes, ya en curso/.test(await p.locator('#caSave').innerText()) && (await escribirPrivado(p)).length === 1);
    await p.fill('#caCard .ca-ay', '36'); await w(p, 100);
    ok('Editor: tocar un campo anula la confirmación pendiente', (await p.locator('#caSave').innerText()) === 'Guardar canchas y %');
    await p.fill('#caCard .ca-ay', '35'); await p.click('#caSave'); await w(p, 200); await p.click('#caSave'); await w(p, 450);
    const g2 = await db(p, 'privado/main');
    ok('Editor: con el segundo toque guarda (ayudante 35) y no duplica la lista', (await escribirPrivado(p)).length === 2 && g2.canchas.length === 1 && g2.canchas[0].ayudante === 35, g2);
    // otro mes: arranca con lo del mes anterior, crea una lista nueva
    await p.selectOption('#caM', '2027-03'); await w(p, 200);
    const t3 = await card(p);
    ok('Editor: en otro mes avisa "Rige la lista de dic 2026" y trae sus valores', /Rige la lista de dic 2026/.test(t3) && (await p.locator('#caCard .ca-ay').inputValue()) === '35' && await p.locator('#caCard .tramo').count() === 2, t3.slice(0, 200));
    await p.fill(CO('s1'), '20'); await p.click('#caSave'); await w(p, 450);
    const g3 = await db(p, 'privado/main');
    ok('Editor: guardar otro mes crea una segunda lista (dic y mar), sin segundo toque', g3.canchas.length === 2 && g3.canchas[1].desde === '2027-03' && g3.canchas[1].comisiones.s1 === 20 && g3.canchas[0].comisiones.s1 === 10, g3);
    ok('Editor: el historial marca la lista futura como programada', /Listas: desde dic 2026 · desde mar 2027 \(programada\)/.test(await card(p)), (await card(p)).slice(-100));
    // los campos vacíos: costo null, % 0
    await p.selectOption('#caM', '2027-05'); await w(p, 150);
    await p.locator('#caCard .prs[data-s=s2] [data-a=addTramoCancha]').click();
    await p.fill('#caCard .ca-ay', ''); await p.fill(CO('s1'), ''); await p.locator('#caCard .prs[data-s=s2] .tramo .cc').fill('');
    await p.click('#caSave'); await w(p, 450);
    const g4 = (await db(p, 'privado/main')).canchas.find(l => l.desde === '2027-05');
    ok('Editor: costo vacío se guarda como null y los % vacíos como 0', g4 && g4.ayudante === 0 && g4.comisiones.s1 === 0 && g4.comisiones.s2 === 0 && g4.sedes.s2[0].c === null, g4);
    // quitar tramo
    await p.selectOption('#caM', '2026-12'); await w(p, 150);
    await p.locator('#caCard .prs[data-s=s1] [data-a=rmTramoCancha]').first().click();
    ok('Editor: "×" quita el tramo', await p.locator('#caCard .prs[data-s=s1] .tramo').count() === 1);
    ok('Editor: sin errores de JS', errs.length === 0, errs);
  } catch (er) { ok('Editor canchas: flujo completo', false, String(er.message).split('\n')[0]); }
  await ctx.close();
}

/* ---------- Respaldo: descargar e importar ---------- */
async function respaldo(b) {
  const { ctx, p, errs } = await abrir(b, 'pablo@x.com');
  try {
    await go(p, '#ajustes'); await tema(p, 'respaldo'); await capturarRespaldo(p);
    await p.click('[data-a=exportar]'); await w(p, 300);
    ok('Respaldo sin datos privados: no trae el campo "privado"', !('privado' in JSON.parse(await p.evaluate(() => window.__blob))));
    await poner(p, 'privado/main', { canchas: [NUEVE], otro: 1 });
    await ir(p, '#ajustes'); await tema(p, 'respaldo'); await capturarRespaldo(p);
    await p.click('[data-a=exportar]'); await w(p, 300);
    const r = JSON.parse(await p.evaluate(() => window.__blob));
    ok('Respaldo con datos privados: trae privado.main completo', JSON.stringify(r.privado) === JSON.stringify({ main: { canchas: [NUEVE], otro: 1 } }), r.privado);
    // importar un respaldo VIEJO (sin privado): no toca privado/main
    const n0 = (await escribirPrivado(p)).length;
    const imp = async data => { await p.evaluate(async d => { const e = await import('/js/estado.js?v=1.5.0'); e.estado.confirmarImportacion = { name: 'x.json', data: d }; }, data); await ir(p, '#ajustes'); await tema(p, 'respaldo'); await p.click('[data-a=importar]'); await w(p, 500); };
    await imp({ config: { main: { academia: 'CM', horaInicio: 7, horaFin: 23, sedes: [{ id: 's1', nombre: 'Paraná Soccer Club Norte', n: 6 }, { id: 's2', nombre: 'Club', n: 2 }] } } });
    ok('Importar un respaldo VIEJO (sin privado) no toca privado/main', (await escribirPrivado(p)).length === n0 && JSON.stringify((await db(p, 'privado/main')).canchas) === JSON.stringify([NUEVE]));
    // importar uno con privado: lo escribe
    const otra = { canchas: [{ desde: '2027-01', ayudante: 20, comisiones: { s1: 30 }, sedes: {} }] };
    await imp({ config: { main: { academia: 'CM', horaInicio: 7, horaFin: 23, sedes: [{ id: 's1', nombre: 'Paraná Soccer Club Norte', n: 6 }, { id: 's2', nombre: 'Club', n: 2 }] } }, privado: { main: otra } });
    ok('Importar un respaldo con privado.main lo restaura', JSON.stringify(await db(p, 'privado/main')) === JSON.stringify(otra));
    ok('Respaldo: sin errores de JS', errs.length === 0, errs);
  } catch (er) { ok('Respaldo canchas: flujo completo', false, String(er.message).split('\n')[0]); }
  await ctx.close();
}

/* ---------- Instructor: lee, no escribe, y la app no se traba ---------- */
async function instructor(b) {
  const { ctx, p, errs } = await abrir(b, 'inst@x.com');
  try {
    await poner(p, 'privado/main', { canchas: [NUEVE] });
    const tabs = await p.evaluate(() => [...document.querySelectorAll('[data-tab]')].filter(a => !a.hidden).map(a => a.dataset.tab));
    ok('Instructor: la app carga y no tiene la pestaña Ajustes', tabs.includes('semana') && !tabs.includes('ajustes'), tabs);
    await go(p, '#ajustes'); await w(p, 250);
    ok('Instructor: aunque escriba #ajustes no ve la tarjeta de canchas', await p.locator('#caCard').count() === 0);
    await go(p, '#semana');
    ok('Instructor: Semana dibuja la grilla y no hay aviso de error', await p.locator('.gr, .grid, #main').first().isVisible() && !/No hay permiso|conexión|No se pudieron/.test(await p.locator('#main').innerText()));
    // lee: el módulo de reglas ve los datos
    const ve = await p.evaluate(async () => { const r = await import('/js/reglas.js?v=1.5.0'); return [r.costoDeCancha('s1', '16:00', '2026-12-10'), JSON.stringify(r.porcentajes('2026-12-10', 's1'))]; });
    ok('Instructor: lee los costos y los % (privado/main)', ve[0] === 15000 && ve[1] === '{"ayudante":30,"comision":10}', ve);
    // no escribe: el simulador rechaza la escritura
    const res = await p.evaluate(async () => { const f = await import('/js/firebase.js?v=1.5.0'); try { await f.guardarPrivado({ canchas: [] }); return 'guardó'; } catch (e) { return e.code || String(e); } });
    ok('Instructor: no puede escribir privado/main (permission-denied)', res === 'permission-denied' && JSON.stringify((await db(p, 'privado/main')).canchas) === JSON.stringify([NUEVE]), res);
    ok('Instructor: sin errores de JS', errs.length === 0, errs);
  } catch (er) { ok('Instructor canchas: flujo completo', false, String(er.message).split('\n')[0]); }
  await ctx.close();
}

/* ---------- Alumno y cuenta sin vincular: no leen ---------- */
async function alumno(b) {
  const { ctx, p, errs } = await abrir(b, null);
  try {
    await poner(p, 'privado/main', { canchas: [NUEVE] });
    const ve = await p.evaluate(async () => { const r = await import('/js/reglas.js?v=1.5.0'); return [r.costoDeCancha('s1', '16:00', '2026-12-10'), r.porcentajes('2026-12-10')]; });
    ok('Alumno (sin sesión): no lee privado/main (ni siquiera se suscribe)', ve[0] === null && ve[1] === null, ve);
    ok('Alumno: la app carga sin aviso de error ni errores de JS', !/No hay permiso|No se pudieron/.test(await p.locator('body').innerText()) && errs.length === 0, errs);
  } catch (er) { ok('Alumno canchas: flujo completo', false, String(er.message).split('\n')[0]); }
  await ctx.close();
  const o = await abrir(b, 'nadie@x.com');
  try {
    ok('Cuenta de Google sin vincular: la app no se traba ni muestra el aviso de permisos', !/No hay permiso para leer/.test(await o.p.locator('body').innerText()) && o.errs.length === 0, o.errs);
  } catch (er) { ok('Cuenta sin vincular: flujo completo', false, String(er.message).split('\n')[0]); }
  await o.ctx.close();
}

/* ---------- Regla de Firebase sin publicar: la app carga igual ---------- */
async function sinRegla(b) {
  for (const [quien, mail] of [['Editor', 'pablo@x.com'], ['Instructor', 'inst@x.com']]) {
    const { ctx, p, errs } = await abrir(b, mail, undefined, false, '', undefined, true);
    try {
      ok(`${quien} (sin la regla): la app carga igual y no muestra el aviso general de permisos`, !/No hay permiso para leer|No se pudieron/.test(await p.locator('body').innerText()) && await p.locator('[data-tab]:visible').count() > 2);
      if (quien === 'Editor') {
        await go(p, '#ajustes'); await tema(p, 'comisiones');
        const t = await card(p);
        ok('Editor (sin la regla): la tarjeta avisa "Falta publicar la regla de Firebase…" y Guardar está deshabilitado', /Falta publicar la regla de Firebase para estos datos \(ver LEEME\.md\)\./.test(t) && await p.locator('#caSave').isDisabled(), t.slice(0, 160));
        await tema(p, 'precios');
        ok('Editor (sin la regla): el resto de Ajustes sigue andando (Precios)', await p.locator('#prCard .prs').count() === 2);
        await shot(p, 'canchas-sin-regla');
      }
      ok(`${quien} (sin la regla): sin errores de JS`, errs.length === 0, errs);
    } catch (er) { ok(`${quien} sin regla: flujo completo`, false, String(er.message).split('\n')[0]); }
    await ctx.close();
  }
}

/* ---------- Celular ---------- */
async function celular(b) {
  const { ctx, p, errs } = await abrir(b, 'pablo@x.com', { width: 375, height: 800 }, true);
  try {
    await poner(p, 'privado/main', { canchas: [NUEVE] });
    await go(p, '#ajustes'); await tema(p, 'comisiones');
    ok('cel375 Editor: Ajustes con la tarjeta de canchas sin scroll horizontal', await noScroll(p));
    const cab = await p.evaluate(() => { const f = document.querySelector('#caCard .row.pr'); const r = f.getBoundingClientRect(); return [...f.children].every(c => { const x = c.getBoundingClientRect(); return x.left >= r.left - 1 && x.right <= r.right + 1 && x.width >= 30; }); });
    ok('cel375 Editor: cada casillero de la fila entra en la pantalla', cab);
    await p.locator('#caCard').scrollIntoViewIfNeeded(); await shot(p, 'cel375-ajustes-canchas');
    ok('cel375 Editor: sin errores de JS', errs.length === 0, errs);
  } catch (er) { ok('cel375 Editor: flujo completo', false, String(er.message).split('\n')[0]); }
  await ctx.close();
}

(async () => {
  const b = await chromium.launch();
  await editorCanchas(b);
  await respaldo(b);
  await instructor(b);
  await alumno(b);
  await sinRegla(b);
  await celular(b);
  await b.close();
  console.log(`\n${total - fails}/${total} OK, ${fails} FAIL`);
  process.exit(fails ? 1 : 0);
})();
