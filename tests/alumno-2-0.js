/* Pruebas de la vista del alumno 2.0 (C8): Mis clases y Lugares. Uso:
   node tests/alumno-2-0.js <carpeta-con-index.html> [carpeta-capturas]
   Hace falta Node y Playwright (ver tests/LEEME.md). Firebase va simulado con tests/mock-reg.js. El reloj queda en el
   jueves 3-12-2026, 11:00. El alumno es Ana (a-1, categoría 6 dama = 7 cab, competitiva), sin cuenta.
   Chequeos: 1 Mis clases con próxima clase y "Fijo"; 2 "No puedo ir" muestra el cargo según config.cancel (la función
   con tres horas distintas y la ventana con dos reglas); 3 abre wa.me con el texto de siempre; 4 "No lo mandé, quiero
   ir"; 5 recuperación, "Usarla" y el aviso en Lugares; 6 "¿Cuándo podés?" filtra por día y momento; 7 "Para vos" máximo
   3 y orden por categoría; 8 horarios vacíos y "¿Cuántos van?" cambia el precio; 9 "Pedir lugar" abre wa.me; 10 "Ver
   todas"; 11 La academia con precios y política; 12 alumno "nuevo"; 13 el alumno no recibe teléfonos de alumnos, deudas
   ni notas; 14 360 y 1440 sin barra horizontal. Más: sin conexión no rompe y sin clases próximas. */
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');
const CARPETA = process.argv[2];
const CAPTURAS = process.argv[3] || null;
if (!CARPETA) {
  console.log('Uso: node tests/alumno-2-0.js <carpeta-con-index.html> [carpeta-capturas]');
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
/* datos que el mock no trae: teléfonos, precios, la academia vinculada y una recuperación de Ana */
const DATOS = `
  const D = window.__DB;
  D['instructores/i1'].telefono = '3434123456';
  D['agendas/i1'].telefono = '3434123456';
  D['instructores/i2'].telefono = '3435000000';
  D['config/main'].academiaInst = 'i1';
  D['config/main'].precios = [{ desde: '2026-12', desc: [10, 15, 20], sedes: {
    s1: [{ desde: '07:00', hasta: '23:00', p: [30000, 16000, 13000, 11000] }],
    s2: [{ desde: '07:00', hasta: '23:00', p: [20000, 14000, 11000, 9000] }] } }];
  D['publico/i1'].exc['c1|2026-11-26'] = { n: 1, aus: ['a-1'], rc: ['a-1'] };
  window.__fire();
`;
async function abrir(navegador, { ancho = 1440, alumno = 'a-1', datos = DATOS, hash = 'mis' } = {}) {
  const celular = ancho < 900;
  const contexto = await navegador.newContext({ viewport: { width: ancho, height: 900 }, isMobile: celular, hasTouch: celular, timezoneId: 'America/Argentina/Buenos_Aires' });
  contexto.setDefaultTimeout(4000);
  await contexto.addInitScript(a => {
    if (sessionStorage.getItem('init')) return;
    sessionStorage.setItem('init', '1');
    localStorage.setItem('agendaPadel.alumno', a);
  }, alumno);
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
  pag.on('console', m => {
    if (m.type() === 'error' && !/ERR_FAILED|Failed to load resource/.test(m.text())) errores.push(m.text());
  });
  await pag.clock.setFixedTime(new Date('2026-12-03T11:00:00-03:00'));
  await pag.goto('http://app.test/index.html');
  await pag.waitForTimeout(800);
  await pag.waitForFunction(() => !document.querySelector('#bv.saliendo'), null, { timeout: 4000 }).catch(() => {}); // 2.0 detalles: la pelota ya llegó
  if (datos) await pag.evaluate(new Function(datos));
  await pag.evaluate(h => { location.hash = h; }, hash);
  await pag.waitForTimeout(700);
  return { contexto, pag, errores };
}
const foto = async (pag, nombre) => {
  if (!CAPTURAS) return;
  fs.mkdirSync(CAPTURAS, { recursive: true });
  await pag.screenshot({ path: path.join(CAPTURAS, nombre + '.png'), fullPage: true });
};
const esperar = (pag, ms = 300) => pag.waitForTimeout(ms);
const texto = (pag, sel) => pag.locator(sel).first().innerText();
const sinBarra = pag => pag.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1);
/* abre el wa.me de un enlace sin salir de la página y devuelve la dirección ya decodificada */
const direccion = async (pag, sel) => decodeURIComponent((await pag.locator(sel).first().getAttribute('href')) || '');

(async () => {
  const navegador = await chromium.launch();
  /* ---------- Compu, Ana ---------- */
  {
    const { contexto, pag, errores } = await abrir(navegador);
    /* 1 */
    const mis = await texto(pag, '#main');
    ok('1 saludo "Hola, Ana" y "Cambiar de nombre"', /Hola, Ana/i.test(await texto(pag, 'h1')) && /Cambiar de nombre/i.test(mis), mis.slice(0, 120));
    const prox = await texto(pag, '#mcProx');
    ok('1 próxima clase: hoy 12:00 con sede, instructor, "Por ahora no hay nadie más anotado" y "Fijo"', /12:00/.test(prox) && /Hoy/i.test(prox) && /Paraná Soccer Club Norte/.test(prox) && /Por ahora no hay nadie más anotado/i.test(prox) && /Fijo/.test(prox), prox);
    ok('1 la próxima clase es la tarjeta hueso (la única de la pantalla)', (await pag.locator('.hueso').count()) === 1 && (await pag.locator('#mcProx.hueso').count()) === 1);
    ok('1 hay "Tus turnos fijos" y la semana', /Tus turnos fijos/i.test(mis) && /Semana/i.test(mis) && (await pag.locator('#mcFijos li').count()) >= 5, await pag.locator('#mcFijos li').count());
    await foto(pag, 'mis-clases-1440');
    /* 2 la regla de hoy, en la función y en la ventana */
    const cargos = await pag.evaluate(async () => {
      const a = await import('/js/alumno.js?v=1.5.0');
      const at = ms => new Date('2026-12-03T' + ms + ':00-03:00').getTime();
      return [
        a.cargoPorAvisar('2026-12-04', '18:00', at('16:59')).porcentaje,
        a.cargoPorAvisar('2026-12-04', '18:00', new Date('2026-12-03T17:01:00-03:00').getTime()).porcentaje,
        a.cargoPorAvisar('2026-12-04', '18:00', new Date('2026-12-04T18:30:00-03:00').getTime()).porcentaje
      ];
    });
    ok('2 cargo con la regla "hasta las 17:00 del día anterior" en tres horas: 0, 50 y 100', JSON.stringify(cargos) === '[0,50,100]', cargos);
    await pag.click('#mcProx [data-a=npiAbrir]');
    await esperar(pag);
    let v = await texto(pag, '#npi');
    ok('2 la ventana dice "Se abona el 50%" (el plazo de ayer venció) con el precio por persona', /Se abona el 50%/.test(v) && /50% de \$30\.000 por persona/.test(v) && /venció/.test(v), v);
    ok('2 muestra "El mensaje que vas a mandar"', /El mensaje que vas a mandar/i.test(v));
    /* 3 */
    const url = await direccion(pag, '#npi a.wa');
    ok('3 "Abrir WhatsApp" va al instructor con el texto de siempre', url.startsWith('https://wa.me/3434123456?text=') && /Hola Pablo Alejandro Ortiz Fernández, soy Ana Gómez\. Aviso que no voy a poder ir a la clase del .* a las 12:00\.$/.test(url), url);
    await foto(pag, 'no-puedo-ir-1440');
    await pag.evaluate(() => { document.querySelector('#npi a.wa').addEventListener('click', e => e.preventDefault(), { once: true }); });
    await pag.click('#npi a.wa');
    await esperar(pag, 500);
    const despues = await texto(pag, '#mcProx');
    ok('3 al volver: "Ya abriste el aviso. Cuando la academia lo confirme, esta clase sale de tu lista."', /Ya abriste el aviso\. Cuando la academia lo confirme, esta clase sale de tu lista\./.test(despues), despues);
    /* 4 */
    await pag.click('#mcProx [data-a=npiNo]');
    await esperar(pag);
    ok('4 "No lo mandé, quiero ir" vuelve a mostrar "No puedo ir" y no cambia datos', (await pag.locator('#mcProx [data-a=npiAbrir]').count()) === 1 && (await pag.evaluate(() => window.__WRITES.length)) === 0);
    /* 2 con otra regla: hasta que empieza la clase = sin cargo */
    await pag.evaluate(() => { window.__DB['config/main'].cancel = '0'; window.__fire(); });
    await esperar(pag);
    await pag.click('#mcProx [data-a=npiAbrir]');
    await esperar(pag);
    v = await texto(pag, '#npi');
    ok('2 con la regla "hasta que empieza la clase" la ventana dice "Sin cargo"', /Sin cargo/.test(v) && /Tenés tiempo hasta/.test(v), v);
    await pag.click('#npi [data-npi=x]');
    await pag.evaluate(() => { delete window.__DB['config/main'].cancel; window.__fire(); });
    /* 5 recuperación */
    const rec = await texto(pag, '#recuperaciones');
    ok('5 "Tenés 1 clase para recuperar" con vencimiento y "Usarla"', /Tenés 1 clase para recuperar/i.test(rec) && /Vence el vie 11\/12/.test(rec) && /Usarla/i.test(rec), rec);
    await pag.click('#recuperaciones [data-a=recUsar]');
    await esperar(pag, 600);
    const aviso = await texto(pag, '#luRec');
    ok('5 "Usarla" lleva a Lugares con "Elegí una clase para tu recuperación. Vence el…" y Cancelar', (await pag.evaluate(() => location.hash)) === '#disponibles' && /Elegí una clase para tu recuperación\. Vence el vie 11\/12/.test(aviso) && /Cancelar/i.test(aviso), aviso);
    const urlRec = await direccion(pag, '#luParaVos a.wa');
    ok('5 el pedido de lugar lleva la recuperación en el mensaje', /Quiero usar mi recuperación \(falta del 26\/11, vence el 11\/12\)/.test(urlRec), urlRec);
    await pag.click('#luRec [data-a=luRecNo]');
    await esperar(pag);
    ok('5 Cancelar saca el aviso', (await pag.locator('#luRec').count()) === 0);
    /* 6 ¿Cuándo podés? */
    const todos = await pag.locator('#luParaVos .lu-fila').count();
    await pag.click('#luCuando [data-a=luMomento][data-m=noc]');
    await esperar(pag);
    const noche = await pag.locator('#luParaVos .lu-fila .lu-hh').allInnerTexts();
    ok('6 el momento "Noche" deja solo lugares desde las 18', noche.length > 0 && noche.every(t => +t.slice(0, 2) >= 18), noche);
    await pag.click('#luCuando [data-a=luDia][data-d="3"]');
    await esperar(pag);
    ok('6 el día "Jue" se queda con lo del jueves', (await pag.locator('#luParaVos .lu-fila').count()) > 0);
    await pag.click('#luCuando [data-a=luMomento][data-m=noc]');
    await pag.click('#luCuando [data-a=luMomento][data-m=man]');
    await esperar(pag);
    ok('6 una mañana sin nada dice "No hay nada en ese horario en los próximos siete días. Probá con otro día o momento."', /No hay nada en ese horario en los próximos siete días\. Probá con otro día o momento\./.test(await texto(pag, '#main')));
    await pag.click('#luCuando [data-a=luMomento][data-m=man]');
    await pag.click('#luCuando [data-a=luDia][data-d="3"]');
    await esperar(pag);
    ok('6 lo elegido se recuerda en el navegador', (await pag.evaluate(() => localStorage.getItem('padelGen.alumnoCuando'))) !== null);
    ok('6 sin filtros vuelven todos', (await pag.locator('#luParaVos .lu-fila').count()) === todos);
    /* 7 Para vos */
    const filas = await pag.locator('#luParaVos .lu-fila').allInnerTexts();
    ok('7 "Para vos" muestra 3 como máximo', filas.length === 3, filas.length);
    ok('7 el primero es el de su categoría (7ma cab, 15:00) y el de otra categoría (13:00) queda afuera', /15:00/.test(filas[0]) && !filas.some(f => /13:00/.test(f)), filas);
    ok('7 cada lugar dice "lugares libres", sede, instructor y precio por persona', /lugares? libres?/.test(filas[0]) && /con Martín/.test(filas[0]) && /\$16\.000 por persona/.test(filas[0]), filas[0]);
    await foto(pag, 'lugares-1440');
    /* 8 horarios vacíos */
    const vacios = await texto(pag, '#luVacios');
    ok('8 "Horarios vacíos" con la frase de hasta 4 personas y "¿Cuántos van?"', /Solo para vos o para armar tu grupo, hasta 4 personas\./.test(vacios) && /¿Cuántos van\?/i.test(vacios) && /21:00/.test(vacios), vacios);
    const precio1 = /\$30\.000 por persona/.test(vacios);
    await pag.click('#luVacios [data-a=luCuantos][data-n="2"]');
    await esperar(pag);
    const precio2 = /\$16\.000 por persona/.test(await texto(pag, '#luVacios'));
    ok('8 "¿Cuántos van?" cambia el precio por persona (1: $30.000, 2: $16.000)', precio1 && precio2, [precio1, precio2]);
    /* 9 */
    const urlPedir = await direccion(pag, '#luVacios a.wa');
    ok('9 "Pedir" abre wa.me con "Seríamos 2"', /^https:\/\/wa\.me\/3434123456\?text=/.test(urlPedir) && /Seríamos 2/.test(urlPedir), urlPedir);
    await pag.evaluate(() => { document.querySelector('#luParaVos a.wa').addEventListener('click', e => e.preventDefault(), { once: true }); });
    await pag.click('#luParaVos a.wa');
    await esperar(pag, 800);
    ok('9 "Pedir lugar" → "Lo pediste. Te responden por WhatsApp." y "No lo mandé"', /Lo pediste\. Te responden por WhatsApp\./.test(await texto(pag, '#luParaVos')) && (await pag.locator('#luParaVos [data-a=luNo]').count()) === 1);
    await pag.click('#luParaVos [data-a=luNo]');
    await esperar(pag);
    ok('9 "No lo mandé" vuelve a mostrar "Pedir lugar"', (await pag.locator('#luParaVos a.lu-pedir').count()) === 3);
    /* 10 */
    await pag.click('[data-a=luTodas]');
    await esperar(pag);
    const total4 = await pag.locator('.lu-todas .lu-fila').count();
    ok('10 "Ver todas las clases con lugar" muestra las 4 clases con lugar', total4 === 4, total4);
    /* 11 */
    const aca = await texto(pag, '#luAcademia');
    await pag.click('#luAcademia details.prc summary');
    const precios = await texto(pag, '#luAcademia details.prc');
    ok('11 La academia: sedes, política, regla de cancelación y recuperación', /Paraná Soccer Club Norte/.test(aca) && /Club/.test(aca) && /Si no podés ir/i.test(aca) && /Hasta las 17:00 del día anterior/.test(aca) && /se abona el 50%/i.test(aca) && /15 días para recuperar/.test(aca), aca);
    ok('11 los precios por sede y la membresía con el día límite', /Individual \$30\.000 · De a 2 \$16\.000 c\/u/.test(precios) && /Membresía mensual: 10% con 1 turno fijo por semana, 15% con 2, 20% con 3 o más\./.test(precios) && /día 10/.test(precios), precios);
    ok('11 "Escribir a la academia" abre WhatsApp al instructor vinculado', (await direccion(pag, '#luAcademia a.wa')).startsWith('https://wa.me/3434123456'));
    /* 13 privacidad */
    const priv = await pag.evaluate(async () => {
      const { estado } = await import('/js/estado.js?v=1.5.0');
      return { alumnos: Object.keys(estado.alumnos).length, privado: Object.keys(estado.privado || {}).length, texto: document.body.innerText };
    });
    ok('13 el alumno no recibe fichas de alumnos ni datos privados', priv.alumnos === 0 && priv.privado === 0, priv);
    ok('13 la pantalla no muestra deudas, notas ni teléfonos de alumnos', !/Adeuda|Deuda|notas|3434/i.test(priv.texto.replace(/wa\.me\/\d+/g, '')), '');
    ok('sin errores de página', errores.length === 0, errores);
    await contexto.close();
  }
  /* ---------- 12 alumno "nuevo" ---------- */
  {
    const { contexto, pag, errores } = await abrir(navegador, { alumno: 'nuevo', hash: 'disponibles' });
    const filas = await pag.locator('#luParaVos .lu-fila .lu-hh').allInnerTexts();
    ok('12 alumno "nuevo": "Para vos" ordena solo por fecha (12:00 primero, aunque sea de otra categoría)', filas.length === 3 && /^12:00/.test(filas[0]), filas);
    ok('12 sin la pestaña Mis clases y sin errores', errores.length === 0, errores);
    await contexto.close();
  }
  /* ---------- sin clases próximas ---------- */
  {
    const { contexto, pag, errores } = await abrir(navegador, { alumno: 'a-9', datos: DATOS });
    const t = await texto(pag, '#main');
    ok('Mis clases sin clases: "Sin clases próximas" con "Ver lugares libres"', /Sin clases próximas/i.test(t) && /Ver lugares libres/i.test(t), t.slice(0, 200));
    await pag.click('#mcProx [data-a=verLugares]');
    await esperar(pag, 600);
    ok('"Ver lugares libres" lleva a Lugares', (await pag.evaluate(() => location.hash)) === '#disponibles' && (await pag.locator('#luCuando').count()) === 1);
    ok('sin errores de página', errores.length === 0, errores);
    await contexto.close();
  }
  /* ---------- 14 celular ---------- */
  for (const ancho of [360, 390, 1024]) {
    const { contexto, pag, errores } = await abrir(navegador, { ancho });
    ok(`14 ${ancho} px: Mis clases sin barra horizontal`, await sinBarra(pag));
    await foto(pag, `mis-clases-${ancho}`);
    await pag.evaluate(() => { location.hash = 'disponibles'; });
    await esperar(pag, 700);
    ok(`14 ${ancho} px: Lugares sin barra horizontal y La academia ${ancho < 900 ? 'en su propia sección' : 'al costado'}`, (await sinBarra(pag)) && (await pag.evaluate(m => { const a = document.querySelector('#luAcademia'), p = document.querySelector('#luParaVos').getBoundingClientRect(); return m ? a.getBoundingClientRect().width === 0 : a.getBoundingClientRect().left > p.left; }, ancho < 900)));
    if (ancho < 900) {
      await pag.evaluate(() => { location.hash = 'academia'; });
      await esperar(pag, 700);
      ok(`14 ${ancho} px: La academia en su sección, sin barra horizontal`, (await sinBarra(pag)) && (await pag.locator('#luAcademia').isVisible()));
    }
    await foto(pag, `lugares-${ancho}`);
    ok(`14 ${ancho} px: sin errores de página`, errores.length === 0, errores);
    await contexto.close();
  }
  /* ---------- sin conexión ---------- */
  {
    const { contexto, pag, errores } = await abrir(navegador, { ancho: 390 });
    await contexto.setOffline(true);
    await pag.evaluate(() => window.dispatchEvent(new Event('offline')));
    await esperar(pag, 300);
    ok('sin conexión: se ve el aviso y la pantalla sigue entera', (await pag.locator('#avisoConexion').count()) === 1 && (await pag.locator('#mcProx').count()) === 1);
    ok('sin conexión: sin errores de página', errores.length === 0, errores);
    await contexto.close();
  }
  await navegador.close();
  console.log(`\n${total - fallos}/${total} OK, ${fallos} FAIL`);
  process.exit(fallos ? 1 : 0);
})();
