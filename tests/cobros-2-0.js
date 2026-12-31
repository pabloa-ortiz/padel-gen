/* Pruebas de la pantalla Cobros 2.0 (C6). Uso:
   node tests/cobros-2-0.js <carpeta-con-index.html> [carpeta-capturas]
   Hace falta Node y Playwright (ver tests/LEEME.md). Firebase va simulado con tests/mock-reg.js. El reloj queda en el
   jueves 3-12-2026, 10:00. Membresías: Ana (a-1), Luis (a-3) y Zoe (a-4). Juan (a-2) debe la clase del 2-12 y Luis el mes.
   Chequeos: 1 tres pestañas y mes ‹ ›; 2 deudores del más viejo al más nuevo; 3 total de "Lo que deben" = suma de las
   deudas de cobros.js; 4 membresías con su día límite; 5 "Todos los alumnos" con los mismos montos de cobros.js; 6 Anotar
   deuda desde el + marca y desmarca igual que la casilla; 7 Cancha: Pagado guarda lo de siempre; 8 Comisiones: mismos
   números que ganancias.js; 9 el instructor no ve "Academia"; 10 vacío "Nadie debe nada"; 11 sin conexión apaga las
   marcas; 12 sin barra horizontal a 360 y 1440; más la ficha del alumno que abre la ventana. */
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');
const CARPETA = process.argv[2];
const CAPTURAS = process.argv[3] || null;
if (!CARPETA) {
  console.log('Uso: node tests/cobros-2-0.js <carpeta-con-index.html> [carpeta-capturas]');
  process.exit(2);
}
const MOCK = fs.readFileSync(path.join(__dirname, 'mock-reg.js'), 'utf8');
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json' };
let fallos = 0,
  total = 0;
const ok = (nombre, condicion, dato) => {
  total++;
  if (!condicion) fallos++;
  console.log((condicion ? 'OK   ' : 'FAIL ') + nombre + (!condicion && dato !== undefined ? '  → ' + JSON.stringify(dato) : ''));
};
async function abrir(navegador, { rol = 'editor', ancho = 1440, alto = 900 } = {}) {
  const celular = ancho < 900;
  const contexto = await navegador.newContext({ viewport: { width: ancho, height: alto }, isMobile: celular, hasTouch: celular, timezoneId: 'America/Argentina/Buenos_Aires' });
  contexto.setDefaultTimeout(4000);
  const correo = { editor: 'pablo@x.com', inst: 'inst@x.com', inst2: 'inst2@x.com' }[rol];
  await contexto.addInitScript(mail => {
    if (sessionStorage.getItem('init')) return;
    sessionStorage.setItem('init', '1');
    localStorage.setItem('mockEmail', mail);
  }, correo);
  await contexto.route('**/*', async pedido => {
    const url = pedido.request().url();
    if (url.includes('gstatic.com/firebasejs')) return pedido.fulfill({ body: MOCK, contentType: 'text/javascript' });
    if (!url.startsWith('http://app.test/')) return pedido.abort();
    const archivo = url.slice(16).split('?')[0].split('#')[0] || 'index.html';
    if (archivo === 'config.js') return pedido.fulfill({ contentType: 'text/javascript', body: "export const FIREBASE_CONFIG={apiKey:'x'};export const ADMIN_EMAILS=['pablo@x.com'];" });
    try {
      return pedido.fulfill({ body: fs.readFileSync(path.join(CARPETA, archivo)), contentType: MIME[path.extname(archivo)] || 'text/plain' });
    } catch {
      return pedido.fulfill({ status: 404 });
    }
  });
  const pag = await contexto.newPage();
  const errores = [];
  pag.on('pageerror', e => errores.push(e.message));
  await pag.clock.setFixedTime(new Date('2026-12-03T10:00:00-03:00'));
  await pag.goto('http://app.test/index.html');
  await pag.waitForTimeout(800);
  await pag.waitForFunction(() => !document.querySelector('#bv.saliendo'), null, { timeout: 4000 }).catch(() => {}); // 2.0 detalles: la pelota ya llegó
  /* precios, membresías y deudas (el mock no los trae) */
  await pag.evaluate(() => {
    const D = window.__DB;
    D['config/main'].precios = [{ desde: '2026-12', desc: [10, 15, 20], sedes: {
      s1: [{ desde: '07:00', hasta: '15:00', p: [20000, 15000, 12000, 10000] }, { desde: '15:00', hasta: '23:00', p: [22000, 16000, 13000, 11000] }],
      s2: [{ desde: '07:00', hasta: '23:00', p: [18000, 14000, 11000, 9000] }] } }];
    for (const id of ['a-1', 'a-3', 'a-4']) D['alumnos/' + id].membresias = [{ desde: '2026-11-01', hasta: '' }];
    D['privado/main'] = { canchas: [{ desde: '2026-11', ayudante: 30, comisiones: { s1: 15 }, sedes: { s1: [{ desde: '07:00', hasta: '23:00', c: 10000 }], s2: [{ desde: '07:00', hasta: '23:00', c: 5000 }] } }] };
    D['agendas/i1'].clases.c9.alumnos = ['a-1', 'a-2'];
    D['agendas/i1'].cobros = { '2026-12': { creada: '2026-12-01', adeuda: { 'a-3': true }, adeudaClase: { 'a-2': { 'c9|2026-12-02': true } } } };
    window.__fire();
  });
  await pag.evaluate(() => { location.hash = 'cobros'; });
  await pag.waitForTimeout(700);
  return { contexto, pag, errores };
}
const foto = async (pag, nombre) => {
  if (!CAPTURAS) return;
  fs.mkdirSync(CAPTURAS, { recursive: true });
  await pag.screenshot({ path: path.join(CAPTURAS, nombre + '.png'), fullPage: true });
};
const esperar = (pag, ms = 300) => pag.waitForTimeout(ms);
const db = (pag, ruta) => pag.evaluate(r => JSON.parse(JSON.stringify(window.__DB[r] ?? null)), ruta);
const sinBarra = pag => pag.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1);
const dinero = t => +String(t).replace(/[^\d]/g, '');
const texto = async (pag, sel) => (await pag.locator(sel).textContent()).replace(/\s+/g, ' ').trim();
/* las filas de cobrosDelMes para los instructores dados, con las mismas cuentas de siempre */
const filasDe = (pag, ids) => pag.evaluate(async i => {
  const c = await import('/js/cobros.js?v=2.2.0');
  return i.flatMap(id => c.cobrosDelMes('2026-12', id, '2026-12-03')).map(f => ({ id: f.idAlumno, inst: f.idInstructor, total: f.total, alf: f.aLaFecha, debe: f.debe, ant: f.deudaAnterior }));
}, ids);

(async () => {
  const navegador = await chromium.launch();
  /* ---------- Editor en la compu ---------- */
  {
    const { contexto, pag, errores } = await abrir(navegador);
    const tabs = (await pag.locator('.cob-vista button').allTextContents()).join('|');
    ok('1 tres pestañas: Alumnos, Cancha y Comisiones, con Alumnos elegida', tabs === 'Alumnos|Cancha|Comisiones' && (await pag.getAttribute('[data-v=alumnos]', 'aria-pressed')) === 'true', tabs);
    ok('1 el mes en curso es diciembre', /dic/i.test(await texto(pag, '.mes-actual')));
    await pag.click('button[data-a=cobMes][data-p="-1"]');
    await esperar(pag);
    ok('1 ‹ pasa a noviembre y › vuelve', /nov/i.test(await texto(pag, '.mes-actual')));
    await pag.click('button[data-a=cobMes][data-p="1"]');
    await esperar(pag);
    ok('1 volvió a diciembre', /dic/i.test(await texto(pag, '.mes-actual')));
    ok('1 el Editor ve el selector "Ver" con "Academia"', (await pag.locator('select[data-ci] option').first().textContent()) === 'Academia');
    const nombres = await pag.locator('#cobLista .ctar .ctar-n').allTextContents();
    ok('2 deudores del más viejo al más nuevo: Juan (clase del 2-12) y después Luis (mes entero)', nombres.join('|') === 'Juan Pérez|Luis Díaz', nombres);
    const f = await filasDe(pag, ['i1', 'i2']);
    const suma = f.reduce((s, x) => s + x.debe + x.ant, 0);
    ok('3 "Lo que deben" = suma de las deudas de cobros.js', dinero(await texto(pag, '#cobDeb')) === Math.round(suma) && suma > 0, [await texto(pag, '#cobDeb'), suma]);
    ok('3 dice cuántos y desde hace cuánto', /^2 alumnos\. Lo más viejo es de hace 1 día$/.test(await texto(pag, '#cobDebN')), await texto(pag, '#cobDebN'));
    const cobrado = f.reduce((s, x) => s + Math.max(0, x.alf - x.debe), 0);
    ok('3 "Cobrado" = lo de hasta hoy menos lo que deben', dinero(await texto(pag, '#cobCob')) === Math.round(cobrado), [await texto(pag, '#cobCob'), cobrado]);
    const memb = await texto(pag, '#cobMembN');
    ok('4 membresías: 2 de 3 pagaron', memb === '2 de 3', memb);
    ok('5 no está la tabla "Todos los alumnos": en Alumnos se ven solo los que deben', (await pag.locator('#main table').count()) === 0 && !/Todos los alumnos/i.test(await texto(pag, '#main')));
    ok('5 en compu los otros números arrancan abiertos y está "Anotar deuda"', (await pag.locator('#cobCob').isVisible()) && (await pag.getAttribute('.cnum-tog', 'aria-expanded')) === 'true' && (await pag.locator('[data-a=deuAbrir]').isVisible()));
    await pag.click('#cobLista .ctar-abre >> nth=0', { position: { x: 30, y: 25 } });
    await esperar(pag);
    ok('2 tocar un deudor abre su cuenta', (await pag.locator('#cobm[open]').count()) === 1 && /Juan/.test(await texto(pag, '#cobmT')));
    await pag.click('#cobm [data-mc=cerrar]');
    await esperar(pag);
    await foto(pag, 'cobros-compu');
    /* Anotar deuda desde el + */
    await pag.click('[data-menu="nueva"]');
    await esperar(pag, 200);
    ok('6 el + tiene "Anotar deuda"', (await pag.locator('#menu [data-m="deuda"]').count()) === 1);
    await pag.click('#menu [data-m="deuda"]');
    await esperar(pag, 300);
    ok('6 se abre la ventana "¿Quién quedó debiendo?"', (await pag.locator('#deuDlg[open]').count()) === 1 && /¿Quién quedó debiendo\?/.test(await texto(pag, '#deuDlg')));
    await pag.fill('#deuQ', 'Ana');
    await esperar(pag, 200);
    ok('6 el buscador muestra a Ana', (await pag.locator('.deu-alumno').count()) === 1);
    await pag.click('.deu-alumno');
    await esperar(pag, 250);
    ok('6 Ana (miembro) está al día y puede marcar la membresía del mes', /Está al día/.test(await texto(pag, '#deuMarcadas')) && (await pag.locator('#deuRecientes [data-a=deuMes]').count()) === 1);
    await pag.locator('#deuRecientes [data-a=deuMes]').click();
    await esperar(pag, 500);
    ok('6 tocar el mes marca "Adeuda" igual que la casilla de la tabla (cobros.adeuda[a-1] = true)', (await db(pag, 'agendas/i1')).cobros['2026-12'].adeuda['a-1'] === true && (await pag.locator('#deuMarcadas .deu-linea.on').count()) === 1);
    await pag.locator('#deuMarcadas .deu-linea').first().click();
    await esperar(pag, 500);
    ok('6 desmarcar el mes saca la marca y no queda nada de Ana', !('a-1' in ((await db(pag, 'agendas/i1')).cobros['2026-12'].adeuda || {})) && /Está al día/.test(await texto(pag, '#deuTotal')));
    await pag.click('[data-a=deuOtro]');
    await esperar(pag, 200);
    await pag.fill('#deuQ', 'Juan');
    await esperar(pag, 200);
    ok('6 Juan está con dos instructores y la lista dice con cuál', (await pag.locator('.deu-alumno').count()) === 2 && /con Martín/.test(await texto(pag, '#deuLista')));
    await pag.click('.deu-alumno[data-k="i1|a-2"]');
    await esperar(pag, 250);
    ok('6 Juan ya debe la clase del 2-12 y tiene clases recientes para marcar', (await pag.locator('#deuMarcadas .deu-linea.on').count()) === 1 && (await pag.locator('#deuRecientes .deu-linea').count()) > 0);
    const clave = await pag.locator('#deuRecientes .deu-linea').first().getAttribute('data-k');
    await pag.locator('#deuRecientes .deu-linea').first().click();
    await esperar(pag, 500);
    const mJuan = (await db(pag, 'agendas/i1')).cobros['2026-12'].adeudaClase['a-2'];
    const [, , idC, fechaC] = clave.split('|');
    ok('6 tocar la clase la marca igual que la casilla (adeudaClase[a-2][idClase|fecha] = true)', mJuan && mJuan[idC + '|' + fechaC] === true && mJuan['c9|2026-12-02'] === true && Object.keys(mJuan).length === 2, [clave, mJuan]);
    ok('6 la ventana la pasa a "Lo que debe" y dice cuánto debe', (await pag.locator('#deuMarcadas .deu-linea.on').count()) === 2 && /^Debe \$/.test(await texto(pag, '#deuTotal')), await texto(pag, '#deuTotal'));
    await foto(pag, 'anotar-deuda-compu');
    await pag.locator(`#deuMarcadas .deu-linea[data-k$="|${idC}|${fechaC}"]`).click();
    await esperar(pag, 500);
    const despues = (await db(pag, 'agendas/i1')).cobros['2026-12'].adeudaClase['a-2'];
    ok('6 desmarcarla la saca y queda solo la que ya estaba', Object.keys(despues).join() === 'c9|2026-12-02', despues);
    await pag.click('#deuDlg button.pri');
    await esperar(pag, 200);
    ok('6 "Listo" cierra la ventana', (await pag.locator('#deuDlg[open]').count()) === 0);
    /* desde el botón de Cobros y desde la ficha */
    await pag.click('[data-a=deuAbrir]');
    await esperar(pag, 200);
    ok('6 el botón "Anotar deuda" de Cobros también la abre', (await pag.locator('#deuDlg[open]').count()) === 1);
    await pag.keyboard.press('Escape');
    await esperar(pag, 200);
    await pag.evaluate(async () => { location.hash = 'alumnos'; });
    await esperar(pag, 600);
    await pag.evaluate(async () => { const m = await import('/js/vistas/alumnos.js?v=2.2.0'); m.abrirFichaAlumno('a-1'); });
    await esperar(pag, 400);
    await pag.click('[data-a=aluDeuda]');
    await esperar(pag, 300);
    ok('6 el botón de la ficha abre la ventana con el alumno ya elegido', (await pag.locator('#deuDlg[open]').count()) === 1 && /Ana/.test(await texto(pag, '.deu-quien')) && (await pag.locator('#deuRecientes [data-a=deuMes]').count()) === 1);
    await pag.keyboard.press('Escape');
    await esperar(pag, 200);
    /* Cancha */
    await pag.evaluate(() => { location.hash = 'cobros'; });
    await esperar(pag, 500);
    await pag.click('[data-v=canchas]');
    await esperar(pag, 400);
    ok('7 Cancha: "Falta pagar de cancha" y una tarjeta por semana', /Falta pagar de cancha/.test(await texto(pag, '.cnum >> nth=0')) && (await pag.locator('#canBody .ctar').count()) > 0);
    await pag.selectOption('select[data-ci]', 'i1');
    await esperar(pag, 400);
    await pag.click('#canBody .ctar[data-pendiente] .ctar-abre >> nth=0', { position: { x: 20, y: 20 } });
    await esperar(pag, 400);
    await pag.click('#cobm .mk-fila:not(:disabled):visible >> nth=0');
    await pag.click('#cobm [data-mc=guardar]');
    await esperar(pag, 500);
    const pagos = (await db(pag, 'agendas/i1')).pagoCanchas || {};
    ok('7 marcar y guardar escribe pagoCanchas con el monto de ese momento', Object.keys(pagos).length === 1 && Object.values(pagos)[0].m > 0, pagos);
    await foto(pag, 'cancha-compu');
    /* Comisiones */
    await pag.click('[data-v=ganancias]');
    await esperar(pag, 400);
    await pag.selectOption('select[data-ci]', 'i1');
    await esperar(pag, 400);
    const g = await pag.evaluate(async () => { const m = await import('/js/ganancias.js?v=2.2.0'); const d = m.gananciasDelMes('i1', '2026-12', '2026-12-03', {}); return { fac: d.facturado, can: d.cancha, queda: d.queda }; });
    const enPantalla = async id => dinero((await pag.locator(id).first().textContent()));
    ok('8 Comisiones: Facturado, Cancha y la ganancia = ganancias.js', (await enPantalla('#ganFac')) === Math.round(g.fac) && (await enPantalla('#ganCan')) === Math.round(g.can) && (await enPantalla('#ganQue')) === Math.round(g.queda), [await texto(pag, '#ganFac'), g]);
    await pag.click('[data-a=cobAyuda]');
    await esperar(pag);
    ok('8 la ayuda ("?") dice quién marca la comisión', /Cada comisión la marca quien la paga, o el Editor/.test(await pag.locator('dialog[open]').textContent()));
    await pag.keyboard.press('Escape');
    await esperar(pag);
    await foto(pag, 'comisiones-compu');
    ok('12 compu 1440: sin barra horizontal en las tres pestañas', await sinBarra(pag));
    ok('sin errores de página (Editor)', errores.length === 0, errores);
    await contexto.close();
  }
  /* ---------- Instructor: no ve "Academia", solo lo suyo ---------- */
  {
    const { contexto, pag, errores } = await abrir(navegador, { rol: 'inst' });
    ok('9 el instructor no ve el selector "Ver" ni "Academia"', (await pag.locator('select[data-ci]').count()) === 0 && !/Academia/.test(await pag.locator('.cob-vista').locator('..').textContent()));
    ok('9 ve las tres pestañas y sus deudores', (await pag.locator('.cob-vista button').count()) === 3 && (await pag.locator('#cobLista .ctar').count()) === 2);
    ok('9 puede abrir Anotar deuda', !(await pag.locator('[data-a=deuAbrir]').isDisabled()));
    ok('sin errores de página (Instructor)', errores.length === 0, errores);
    await contexto.close();
  }
  /* ---------- sin deudores: "Nadie debe nada" ---------- */
  {
    const { contexto, pag, errores } = await abrir(navegador, { rol: 'inst2' });
    ok('10 vacío: "Nadie debe nada" sin texto de ayuda y "Todos al día."', (await pag.locator('#cobNadie').isVisible()) && (await texto(pag, '#cobNadieT')) === '' && /Todos al día/.test(await texto(pag, '#cobDebN')), await texto(pag, '.cnum >> nth=0'));
    await foto(pag, 'cobros-vacio');
    ok('sin errores de página (vacío)', errores.length === 0, errores);
    await contexto.close();
  }
  /* ---------- la cuenta de un alumno que no debe se abre desde su ficha ---------- */
  {
    const { contexto, pag, errores } = await abrir(navegador, { rol: 'inst' });
    await pag.evaluate(() => (location.hash = '#alumnos'));
    await esperar(pag, 500);
    await pag.click('[data-a=aluVer][data-id="a-1"]');
    await esperar(pag, 400);
    await pag.click('[data-a=aluCuenta]');
    await esperar(pag, 600);
    ok('15 "Ver la cuenta" de la ficha abre su detalle en Cobros', (await pag.evaluate(() => location.hash)) === '#cobros' && /Ana/.test(await texto(pag, '#cobmT')));
    ok('sin errores de página (ver la cuenta)', errores.length === 0, errores);
    await contexto.close();
  }
  /* ---------- sin conexión y celular ---------- */
  {
    const { contexto, pag, errores } = await abrir(navegador, { ancho: 360, alto: 800 });
    ok('12 celular 360: sin barra horizontal en Alumnos', await sinBarra(pag));
    /* celular: el total primero, los otros números en un desplegable y Anotar deuda solo en el + */
    const alto = sel => pag.locator(sel).first().evaluate(e => e.getBoundingClientRect().top);
    ok('13 celular: "Lo que deben" va antes que la lista', (await alto('.cnum')) < (await alto('#cobLista')));
    ok('13 celular: la tarjeta no repite el botón Anotar deuda', !(await pag.locator('[data-a=deuAbrir]').isVisible()));
    ok('13 celular: Cobrado y Membresías arrancan cerrados', !(await pag.locator('#cobCob').isVisible()));
    await pag.click('.cnum-tog');
    await esperar(pag, 400);
    ok('13 celular: "Más números del mes" los abre', (await pag.locator('#cobCob').isVisible()) && (await pag.locator('#cobMembN').isVisible()));
    await pag.click('.cnum-tog');
    await esperar(pag, 400);
    await contexto.setOffline(true);
    await esperar(pag, 500);
    await pag.click('#cobLista .ctar-abre >> nth=0', { position: { x: 30, y: 25 } });
    await esperar(pag, 400);
    await pag.click('#cobm .mk-fila:not(:disabled):visible >> nth=0');
    await esperar(pag);
    ok('11 sin conexión, "Guardar cambios" queda apagado', await pag.locator('#cobm [data-mc=guardar]').isDisabled());
    await foto(pag, 'cobros-celular-sin-conexion');
    await contexto.setOffline(false);
    await esperar(pag, 500);
    await pag.click('#cobm [data-mc=cerrar]');
    await pag.locator('#cobm .salida button', { hasText: 'Descartar' }).click();
    await esperar(pag, 400);
    await pag.click('[data-v=canchas]');
    await esperar(pag, 300);
    ok('12 celular 360: sin barra horizontal en Cancha', await sinBarra(pag));
    ok('13 celular: en Cancha el total va antes que las sedes', (await alto('.cnum')) < (await alto('#canBody')) && !(await pag.locator('#canTot').isVisible()));
    await pag.click('[data-v=ganancias]');
    await esperar(pag, 300);
    ok('12 celular 360: sin barra horizontal en Comisiones', await sinBarra(pag));
    ok('13 celular: en Comisiones la ganancia va antes que los detalles', (await alto('.cnum')) < (await alto('#ganCont')) && !(await pag.locator('#ganFac').first().isVisible()));
    ok('14 Comisiones: tarjetas, sin tabla', (await pag.locator('#main table').count()) === 0 && (await pag.locator('#ganCont .ctar').count()) > 0);
    await pag.click('[data-v=alumnos]');
    await esperar(pag, 300);
    await foto(pag, 'cobros-celular');
    await pag.evaluate(async () => (await import('/js/vistas/anotar-deuda.js?v=2.2.0')).abrirAnotarDeuda());
    await esperar(pag, 300);
    ok('12 celular 360: la ventana Anotar deuda entra en la pantalla', await sinBarra(pag) && (await pag.locator('#deuDlg').boundingBox()).width <= 360, [await pag.evaluate(() => [document.documentElement.scrollWidth, innerWidth]), (await pag.locator('#deuDlg').boundingBox()).width]);
    await foto(pag, 'anotar-deuda-celular');
    ok('sin errores de página (celular)', errores.length === 0, errores);
    await contexto.close();
  }
  await navegador.close();
  console.log(`\n${total - fallos}/${total} OK, ${fallos} FAIL`);
  process.exit(fallos ? 1 : 0);
})();
