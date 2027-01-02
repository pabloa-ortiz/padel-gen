/* Prueba de "pasar un alumno" (2.3.0) en el navegador, con Firebase simulado. Uso: node tests/pasar.js . [capturas] */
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
/* abre el detalle de una clase de esa fecha */
async function abrirDetalle(p, id, fecha) {
  await tarjeta(p, id, fecha).click({ position: { x: 20, y: 10 } });
  await p.waitForTimeout(400);
}
const fila = (p, nombre) => p.locator('#dlg button.det-btn', { hasText: nombre });
const dlgAbierto = p => p.locator('#dlg[open]').count();
/* desde el detalle abierto, arrastra con el mouse a un alumno hasta otra clase de la grilla */
async function arrastrarAlumno(p, nombre, id, fecha) {
  const a = await fila(p, nombre).boundingBox();
  await p.mouse.move(a.x + 30, a.y + 15);
  await p.mouse.down();
  await p.mouse.move(a.x + 60, a.y + 40, { steps: 4 });
  const b = await tarjeta(p, id, fecha).boundingBox();
  await p.mouse.move(b.x + b.width / 2, b.y + b.height / 2, { steps: 8 });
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
    await abrirDetalle(p, 'c1', '2026-12-03');
    await arrastrarAlumno(p, 'Ana', 'e1', '2026-12-03');
    const texto = await p.locator('.mv-pregunta').innerText();
    ok('arrastrar un fijo pregunta si pasa para siempre', /pasa para siempre/i.test(texto) && /Solo esta vez/.test(texto) && /Para siempre/.test(texto) && /esporádica/.test(texto), texto);
    ok('el detalle se cerró y no quedó nada levantado', (await dlgAbierto(p)) === 0 && (await p.locator('.mv-capa').count()) === 0);
    await elegir(p, 'volver');
    ok('"Volver" no guarda ni marca falta', JSON.stringify(await db(p, 'agendas/i1')) === JSON.stringify(antes));
    await abrirDetalle(p, 'c1', '2026-12-03');
    await arrastrarAlumno(p, 'Ana', 'e1', '2026-12-03');
    await elegir(p, 'solo');
    let a = await db(p, 'agendas/i1');
    ok('solo esta vez: ausente con "pasó" en el origen y esporádica en el destino', a.exc['c1|2026-12-03']?.pasaA?.['a-1'] === 'i1|e1|2026-12-03' && a.exc['e1|2026-12-03']?.extra?.includes('a-1'), a.exc);
    const publico = await db(p, 'publico/i1');
    ok('la copia pública dice quién pasó, sin nombres', publico.exc['c1|2026-12-03']?.pa?.[0] === 'a-1' && !JSON.stringify(publico).includes('pasaA'), publico.exc['c1|2026-12-03']);
    await p.click('#toast .tb');
    await p.waitForTimeout(500);
    a = await db(p, 'agendas/i1');
    ok('"Deshacer" deja todo como estaba', !a.exc['c1|2026-12-03']?.pasaA && !a.exc['e1|2026-12-03'], a.exc);
    await abrirDetalle(p, 'c1', '2026-12-03');
    await arrastrarAlumno(p, 'Ana', 'e1', '2026-12-03');
    await elegir(p, 'solo');
    await abrirDetalle(p, 'c1', '2026-12-03');
    const detalle = await p.locator('#dlg .det-lista').innerText();
    ok('el origen dice "Pasó al jueves 3, 13:00" en vez de "Falta"', /Pasó al jueves 3, 13:00/i.test(detalle) && !/Avisó/i.test(detalle), detalle);
    await fila(p, 'Ana').click();
    await p.click('#dlg .det-menu [data-t=vino]');
    await p.click('#dlg [data-x=detGuardar]');
    await p.waitForTimeout(500);
    a = await db(p, 'agendas/i1');
    ok('sacar el "pasó" en el origen lo saca también del destino', !a.exc['c1|2026-12-03']?.pasaA && !a.exc['e1|2026-12-03']?.extra?.includes('a-1'), a.exc);
    /* con teclado, desde el menú de la fila */
    await abrirDetalle(p, 'c1', '2026-12-03');
    await fila(p, 'Ana').focus();
    await p.keyboard.press('Enter');
    await p.click('#dlg .det-menu [data-x=pasar]');
    await p.waitForTimeout(300);
    const lista = await p.locator('.mv-alumno').innerText();
    ok('"Pasar a otra clase" abre la lista con "Su clase" y "Ya está"', /Su clase/.test(lista) && /Ya está/.test(lista), lista);
    ok('las clases llenas y la suya no se pueden elegir', (await p.locator('.mv-fila[data-c=c1]').isDisabled()) && (await p.locator('.mv-fila[data-c=c2]').isDisabled()));
    await p.keyboard.press('Escape');
    ok('Escape cierra la lista', (await p.locator('.mv-alumno').count()) === 0);
    await abrirDetalle(p, 'c1', '2026-12-03');
    await p.locator('#dlg button.det-btn').nth(1).click();
    await p.click('#dlg .det-menu [data-x=pasar]');
    ok('una clase sin lugar esa fecha dice "Llena" y no se puede elegir', /Llena/.test(await p.locator('.mv-fila[data-c=c7]').innerText()) && (await p.locator('.mv-fila[data-c=c7]').isDisabled()));
    await p.keyboard.press('Escape');
    await abrirDetalle(p, 'c1', '2026-12-03');
    await arrastrarAlumno(p, 'Ana', 'e1', '2026-12-03');
    await elegir(p, 'siempre');
    a = await db(p, 'agendas/i1');
    const origen = Object.values(a.clases).filter(c => c.hora === '18:00' && c.dia === 3 && !c.hasta),
      destino = Object.values(a.clases).filter(c => c.hora === '13:00' && !c.hasta);
    ok('para siempre: cambia el lugar fijo', origen.length === 1 && !origen[0].alumnos.includes('a-1') && destino.length === 1 && destino[0].alumnos.includes('a-1'), a.clases);
    /* con cambios sin guardar pregunta antes */
    const antesDeFalta = JSON.stringify((await db(p, 'agendas/i1')).exc['c3|2026-12-03'] ?? null);
    await abrirDetalle(p, 'c3', '2026-12-03');
    await fila(p, 'Ana').click();
    await p.click('#dlg .det-menu [data-t=ok]');
    const otro = p.locator('#dlg button.det-btn').nth(1);
    await otro.click();
    await p.click('#dlg .det-menu [data-x=pasar]');
    await p.waitForTimeout(300);
    ok('con cambios sin guardar pregunta antes de pasar', /antes de pasarlo/i.test(await p.locator('#dlg .salida').innerText()));
    await p.click('#dlg [data-x=salirDescartar]');
    await p.waitForTimeout(400);
    ok('al descartar sigue con la lista y no guarda la falta', (await p.locator('.mv-alumno').count()) === 1 && JSON.stringify((await db(p, 'agendas/i1')).exc['c3|2026-12-03'] ?? null) === antesDeFalta);
    await p.click('.mv-alumno [data-mv=cancelar]');
    ok('compu: sin errores de página', errores.length === 0, errores);
    await ctx.close();
  }
  {
    const { ctx, p, errores } = await abrir(b, { cel: true });
    await p.click('.dchip[data-day="3"]');
    await p.waitForTimeout(400);
    await abrirDetalle(p, 'c1', '2026-12-03');
    const antes = await db(p, 'agendas/i1');
    const cdp = await ctx.newCDPSession(p);
    const toque = (type, x, y) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y }] });
    let caja = await fila(p, 'Ana').boundingBox();
    await toque('touchStart', caja.x + 60, caja.y + 20);
    await p.clock.runFor(500);
    ok('celular: manteniendo apretado un alumno se abre la lista', (await p.locator('.mv-alumno').count()) === 1 && (await dlgAbierto(p)) === 0);
    await toque('touchEnd');
    await p.waitForTimeout(300);
    ok('celular: al soltar sin elegir queda la lista, con Cancelar', (await p.locator('.mv-alumno [data-mv=cancelar]').isVisible()));
    ok('celular: mantener apretado no marca la falta', JSON.stringify(await db(p, 'agendas/i1')) === JSON.stringify(antes));
    await p.tap('.mv-alumno [data-mv=cancelar]');
    ok('celular: Cancelar cierra la lista', (await p.locator('.mv-alumno').count()) === 0);
    ok('celular: al cancelar, el Calendario queda en hoy (miércoles 2)', (await p.locator('.dchip.on').getAttribute('data-day')) === '2');
    await p.click('.dchip[data-day="3"]');
    await p.waitForTimeout(400);
    await abrirDetalle(p, 'c1', '2026-12-03');
    caja = await fila(p, 'Ana').boundingBox();
    await toque('touchStart', caja.x + 60, caja.y + 20);
    await p.clock.runFor(500);
    const destino = await p.locator('.mv-fila[data-c=e1]').boundingBox();
    await toque('touchMove', destino.x + 100, destino.y + 25);
    await toque('touchEnd');
    await p.waitForTimeout(300);
    ok('celular: al soltar sobre una clase pregunta', /pasa para siempre/i.test(await p.locator('.mv-pregunta').innerText()) && (await p.locator('.mv-alumno').count()) === 0);
    await p.tap('.mv-pregunta [data-mv=solo]');
    await p.waitForTimeout(500);
    ok('celular: queda pasado por esta vez', (await db(p, 'agendas/i1')).exc['e1|2026-12-03']?.extra?.includes('a-1'));
    ok('celular: sin errores de página', errores.length === 0, errores);
    await ctx.close();
  }
  await b.close();
  console.log(`\n${total - fallos}/${total} OK`);
  process.exit(fallos ? 1 : 0);
})();
