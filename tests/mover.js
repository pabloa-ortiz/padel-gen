/* Prueba de "mover una clase" (2.3.0) en el navegador, con Firebase simulado. Uso: node tests/mover.js . [capturas] */
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path');
const CARPETA = process.argv[2];
const MOCK = fs.readFileSync(path.join(__dirname, 'mock-reg.js'), 'utf8');
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml' };
let total = 0, fallos = 0;
const ok = (nombre, condicion, dato) => {
  total++;
  if (!condicion) fallos++;
  console.log((condicion ? 'OK   ' : 'FAIL ') + nombre + (condicion ? '' : '  → ' + JSON.stringify(dato)));
};
async function abrir(b, { cel, email = 'pablo@x.com' } = {}) {
  const ctx = await b.newContext({ viewport: cel ? { width: 390, height: 844 } : { width: 1440, height: 1500 }, isMobile: !!cel, hasTouch: !!cel, timezoneId: 'America/Argentina/Buenos_Aires' });
  ctx.setDefaultTimeout(4000);
  await ctx.exposeFunction('__anotar', () => {});
  await ctx.addInitScript(e => { if (!sessionStorage.getItem('init')) { localStorage.setItem('mockEmail', e); sessionStorage.setItem('init', '1'); } }, email);
  await ctx.route('**/*', async q => {
    const u = q.request().url();
    if (u.includes('gstatic.com/firebasejs')) return q.fulfill({ body: MOCK, contentType: 'text/javascript' });
    if (!u.startsWith('http://app.test/')) return q.abort();
    const f = u.slice(16).split('?')[0].split('#')[0] || 'index.html';
    if (f === 'config.js') return q.fulfill({ contentType: 'text/javascript', body: "export const FIREBASE_CONFIG={apiKey:'x'};export const ADMIN_EMAILS=['pablo@x.com'];" });
    try { return q.fulfill({ body: fs.readFileSync(path.join(CARPETA, f)), contentType: MIME[path.extname(f)] || 'text/plain' }); } catch { return q.fulfill({ status: 404 }); }
  });
  const p = await ctx.newPage(), errores = [];
  p.on('pageerror', e => errores.push(e.message));
  p.on('console', m => m.type() === 'error' && !/ERR_FAILED|Failed to load/.test(m.text()) && errores.push(m.text()));
  await p.clock.install({ time: new Date('2026-12-02T10:00:00-03:00') });
  await p.goto('http://app.test/index.html#semana');
  await p.clock.runFor(4000);
  await p.waitForTimeout(700);
  return { ctx, p, errores };
}
const db = (p, ruta) => p.evaluate(r => JSON.parse(JSON.stringify(window.__DB[r] ?? null)), ruta);
const tarjeta = (p, id, fecha) => p.locator(`.cal button.cal-card[data-c="${id}"][data-d="${fecha}"]`);
/* arrastra con el mouse una tarjeta hasta el casillero de esa fecha y hora */
async function arrastrar(p, id, fecha, haciaFecha, haciaHora) {
  const origen = tarjeta(p, id, fecha);
  await origen.scrollIntoViewIfNeeded();
  const a = await origen.boundingBox();
  await p.mouse.move(a.x + 20, a.y + 15);
  await p.mouse.down();
  await p.mouse.move(a.x + 40, a.y + 30, { steps: 4 });
  const fila = haciaHora.slice(0, 2) + ':00';
  const b = await p.locator(`.dcol[data-ds="${haciaFecha}"][data-fila="${fila}"]`).boundingBox();
  await p.mouse.move(b.x + b.width / 2, b.y + b.height * (haciaHora.endsWith('30') ? 0.75 : 0.25), { steps: 8 });
  await p.mouse.up();
  await p.waitForTimeout(300);
}
const elegir = async (p, accion) => {
  await p.click(`.mv-pregunta [data-mv=${accion}]`);
  await p.waitForTimeout(500);
};

(async () => {
  const b = await chromium.launch();
  {
    const { ctx, p, errores } = await abrir(b);
    const antes = await db(p, 'agendas/i1');
    await arrastrar(p, 'c1', '2026-12-03', '2026-12-04', '19:30');
    const texto = await p.locator('.mv-pregunta').innerText();
    ok('pregunta si es para siempre, con las dos opciones y Volver', /para siempre/i.test(texto) && /Solo esta fecha/.test(texto) && /De acá en adelante/.test(texto) && /Volver/i.test(texto), texto);
    ok('el arrastre no abre el detalle', (await p.locator('#dlg[open]').count()) === 0);
    await elegir(p, 'volver');
    ok('"Volver" no guarda nada', JSON.stringify(await db(p, 'agendas/i1')) === JSON.stringify(antes));
    await arrastrar(p, 'c1', '2026-12-03', '2026-12-04', '19:30');
    await elegir(p, 'solo');
    let a = await db(p, 'agendas/i1');
    const [idNueva, nueva] = Object.entries(a.clases).find(([, c]) => c.movidaDe) || [];
    ok('solo esta fecha: clase de un día con movidaDe', !!nueva && nueva.desde === '2026-12-04' && nueva.hasta === '2026-12-04' && nueva.hora === '19:30' && nueva.movidaDe === 'c1|2026-12-03', nueva);
    ok('la fecha vieja queda marcada movidaA', a.exc['c1|2026-12-03']?.movidaA === idNueva + '|2026-12-04', a.exc['c1|2026-12-03']);
    ok('la vieja no se ve (ni tachada) y la nueva sí', (await tarjeta(p, 'c1', '2026-12-03').count()) === 0 && (await tarjeta(p, idNueva, '2026-12-04').count()) === 1);
    const publico = await db(p, 'publico/i1');
    ok('la copia pública dice movida y no lleva nombres', publico.exc['c1|2026-12-03']?.movida === true && !JSON.stringify(publico).includes('movidaA'), publico.exc['c1|2026-12-03']);
    ok('ofrece "Deshacer"', /deshacer/i.test(await p.locator('#toast').innerText()), await p.locator('#toast').innerText());
    await p.click('#toast .tb');
    await p.waitForTimeout(500);
    a = await db(p, 'agendas/i1');
    ok('"Deshacer" deja la agenda como estaba', JSON.stringify(Object.keys(a.clases).sort()) === JSON.stringify(Object.keys(antes.clases).sort()) && !a.exc['c1|2026-12-03']?.movidaA, a.exc['c1|2026-12-03']);
    await arrastrar(p, 'c1', '2026-12-03', '2026-12-04', '19:30');
    await elegir(p, 'solo');
    const idMovida = Object.entries((await db(p, 'agendas/i1')).clases).find(([, c]) => c.movidaDe)[0];
    await tarjeta(p, idMovida, '2026-12-04').click({ position: { x: 20, y: 10 } });
    await p.waitForTimeout(400);
    ok('detalle: "Movida del jueves 3 a las 18:00"', /Movida del jueves 3 a las 18:00/.test(await p.locator('.det-movida').innerText()));
    await p.click('[data-x=editar]');
    await p.waitForTimeout(300);
    ok('una clase movida no ofrece eliminar ni dar de baja', (await p.locator('[data-x=del], [data-x=fin]').count()) === 0);
    await p.click('#df > header [data-x=close]');
    await p.waitForTimeout(300);
    const otraVez = await db(p, 'agendas/i1');
    await arrastrar(p, idMovida, '2026-12-04', '2026-12-03', '18:00');
    ok('mover una movida: solo ofrece "Solo esta fecha"', (await p.locator('.mv-pregunta [data-mv=siempre]').count()) === 0, otraVez.clases[idMovida]);
    await elegir(p, 'solo');
    a = await db(p, 'agendas/i1');
    ok('volver a su lugar deshace todo', !a.clases[idMovida] && !a.exc['c1|2026-12-03']?.movidaA, a.exc['c1|2026-12-03']);
    await arrastrar(p, 'c1', '2026-12-03', '2026-12-03', '11:00');
    await elegir(p, 'siempre');
    a = await db(p, 'agendas/i1');
    /* c1 vale desde esa misma semana: no hay semanas pasadas que separar y cambia el mismo turno (dividir se prueba en
       tests/turnos.test.mjs) */
    ok('de acá en adelante: cambia el horario semanal', a.clases.c1.hora === '11:00' && !a.clases.c1.movidaDe && !a.clases.c1.hasta, a.clases.c1);
    /* con otro cambio en el medio, "Deshacer" avisa y no pisa nada */
    await arrastrar(p, 'c1', '2026-12-03', '2026-12-04', '19:30');
    await elegir(p, 'solo');
    await p.evaluate(() => { window.__DB['agendas/i1'].clases.c1.notas = 'cambio de otro'; window.__fire(); });
    await p.waitForTimeout(200);
    await p.click('#toast .tb');
    await p.waitForTimeout(500);
    a = await db(p, 'agendas/i1');
    ok('deshacer con otro cambio en el medio: avisa y no pisa', /ya hubo otro cambio/i.test(await p.locator('#toast').innerText()) && a.clases.c1.notas === 'cambio de otro' && !!a.exc['c1|2026-12-04'] === false && Object.values(a.clases).some(c => c.movidaDe), a.clases.c1);
    /* eliminar el turno original se lleva su clase movida (no queda huérfana) */
    await p.click('button[data-a=next]');
    await p.waitForTimeout(400);
    await tarjeta(p, 'c1', '2026-12-10').click({ position: { x: 20, y: 10 } });
    await p.waitForTimeout(400);
    await p.click('[data-x=editar]');
    await p.waitForTimeout(300);
    await p.click('[data-x=del]');
    await p.click('[data-x=del]');
    await p.waitForTimeout(500);
    a = await db(p, 'agendas/i1');
    ok('eliminar el original se lleva la clase movida', !a.clases.c1 && !Object.values(a.clases).some(c => (c.movidaDe || '').startsWith('c1|')), Object.keys(a.clases));
    ok('compu: sin errores de página', errores.length === 0, errores);
    await ctx.close();
  }
  /* soltar fuera de la grilla o cancelar: no pregunta, no guarda y el Calendario vuelve a hoy */
  {
    const { ctx, p, errores } = await abrir(b);
    const rango = () => p.locator('.cal-semanas .wl').first().innerText();
    const hoy = await rango();
    const antes = JSON.stringify(await db(p, 'agendas/i1'));
    await p.click('button[data-a=next]');
    await p.waitForTimeout(400);
    const c = await tarjeta(p, 'c1', '2026-12-10').boundingBox();
    await p.mouse.move(c.x + 20, c.y + 10);
    await p.mouse.down();
    await p.mouse.move(c.x + 60, c.y + 40, { steps: 4 });
    await p.mouse.move(700, 40, { steps: 8 });
    const visto = await p.evaluate(() => ({ destino: getComputedStyle(document.querySelector('.mv-destino')).display, clase: document.querySelector('.mv-fantasma').className }));
    ok('fuera de la grilla no se resalta ningún destino', visto.destino === 'none' && /afuera/.test(visto.clase), visto);
    await p.mouse.up();
    await p.waitForTimeout(400);
    ok('soltar fuera: no pregunta ni guarda', (await p.locator('.mv-pregunta').count()) === 0 && JSON.stringify(await db(p, 'agendas/i1')) === antes);
    ok('soltar fuera: vuelve a hoy', (await rango()) === hoy, await rango());
    await p.click('button[data-a=next]');
    await p.waitForTimeout(400);
    await arrastrar(p, 'c1', '2026-12-10', '2026-12-11', '19:30');
    await elegir(p, 'volver');
    ok('"Volver" también vuelve a hoy', (await rango()) === hoy, await rango());
    /* arrastrando cerca del borde de abajo o de arriba, la página se desplaza */
    await p.setViewportSize({ width: 1440, height: 600 });
    await p.evaluate(() => scrollTo(0, 0));
    const t = await tarjeta(p, 'c1', '2026-12-03').boundingBox();
    await p.mouse.move(t.x + 20, t.y + 10);
    await p.mouse.down();
    await p.mouse.move(t.x + 20, 590, { steps: 6 });
    await p.waitForTimeout(700);
    const abajo = await p.evaluate(() => scrollY);
    ok('cerca del borde de abajo, la página baja sola', abajo > 60, abajo);
    await p.mouse.move(t.x + 20, 15, { steps: 6 });
    await p.waitForTimeout(700);
    const arriba = await p.evaluate(() => scrollY);
    ok('cerca del borde de arriba, vuelve a subir', arriba < abajo, [abajo, arriba]);
    await p.keyboard.press('Escape');
    await p.mouse.up();
    ok('cancelar: sin errores de página', errores.length === 0, errores);
    await ctx.close();
  }
  {
    const { ctx, p, errores } = await abrir(b, { cel: true });
    await p.click('.dchip[data-day="3"]');
    await p.waitForTimeout(400);
    const c = tarjeta(p, 'c1', '2026-12-03');
    await c.scrollIntoViewIfNeeded();
    const caja = await c.boundingBox();
    const cdp = await ctx.newCDPSession(p);
    const toque = (type, x, y) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y }] });
    await toque('touchStart', caja.x + 60, caja.y + 40);
    await p.clock.runFor(200);
    ok('celular: antes de 420 ms no se despega', (await p.locator('.mv-capa').count()) === 0);
    await p.clock.runFor(300);
    ok('celular: manteniendo apretado se abre "Mover"', (await p.locator('.mv-cel h2').innerText()).toUpperCase() === 'MOVER');
    await toque('touchMove', 387, 400);
    await p.clock.runFor(200);
    ok('celular: el borde no avanza enseguida', /3/.test(await p.locator('.mv-dias .on b').innerText()));
    await p.clock.runFor(700);
    ok('celular: al quedarse en el borde pasa al día siguiente', (await p.locator('.mv-dias .on b').innerText()) === '4');
    await toque('touchMove', 200, 500);
    await toque('touchEnd');
    await p.waitForTimeout(400);
    ok('celular: al soltar pregunta, con el día nuevo', /viernes 4/.test(await p.locator('.mv-pregunta').innerText()) && (await p.locator('.mv-capa').count()) === 0);
    await p.click('.mv-pregunta [data-mv=volver]');
    await p.waitForTimeout(300);
    ok('celular: "Volver" deja el Calendario en hoy (miércoles 2) y no abre el detalle', (await p.locator('.dchip.on').getAttribute('data-day')) === '2' && (await p.locator('#dlg[open]').count()) === 0);
    ok('celular: sin errores de página', errores.length === 0, errores);
    await ctx.close();
  }
  await b.close();
  console.log(`\n${total - fallos}/${total} OK`);
  process.exit(fallos ? 1 : 0);
})();
