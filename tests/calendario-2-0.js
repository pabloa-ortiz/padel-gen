/* Pruebas de la pantalla Calendario 2.0 (C5). Uso:
   node tests/calendario-2-0.js <carpeta-con-index.html> [carpeta-capturas]
   Hace falta Node y Playwright (ver tests/LEEME.md). Firebase va simulado con tests/mock-reg.js. El reloj queda en el
   jueves 3-12-2026, 10:00.
   Chequeos: 1 celular: tira de la semana y día elegido, cambio de día y de semana; 2 turnos de la misma hora apilados,
   sin carrusel; 3 compu: semana entera; 4 los filtros siguen filtrando; 5 detalle: tocar un fijo y "Avisó tarde" guarda
   lo mismo que el formulario viejo; 6 reemplazo elegido desde el detalle; 7 cancelar con "Sí, se paga" guarda
   exc.cancha 'si' y reactivar la saca; 8 Editar: sin campo Cancha, cancha llena bloquea, instructor superpuesto solo
   avisa; 9 Nueva clase desde el botón y desde un casillero; 10 estados Con lugar / Confirmada / Llena / Sin alumnos;
   11 el alumno ve "Con lugar" en un turno vacío; 12 Guardar apagado sin cambios y pregunta al salir; 13 sin barra
   horizontal a 360 y 1440; más el alumno nuevo precargado desde la ficha y "+N más". */
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');
const CARPETA = process.argv[2];
const CAPTURAS = process.argv[3] || null;
if (!CARPETA) {
  console.log('Uso: node tests/calendario-2-0.js <carpeta-con-index.html> [carpeta-capturas]');
  process.exit(2);
}
const MOCK_BASE = fs.readFileSync(path.join(__dirname, 'mock-reg.js'), 'utf8');
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json' };
let fallos = 0,
  total = 0;
const ok = (nombre, condicion, dato) => {
  total++;
  if (!condicion) fallos++;
  console.log((condicion ? 'OK   ' : 'FAIL ') + nombre + (!condicion && dato !== undefined ? '  → ' + JSON.stringify(dato) : ''));
};
/* turnos extra para los estados: k1 (3 de 4, Confirmada) y k2 (4 de 4, Llena) el jueves; k3 y k4 (4 turnos más a las 14:00) */
const EXTRA = `
DB['agendas/i1'].clases.k1={dia:3,desde:'2026-11-30',hora:'11:00',sede:'s1',cupo:4,alumnos:['a-1','a-2','a-3'],notas:''};
DB['agendas/i1'].clases.k2={dia:3,desde:'2026-11-30',hora:'17:00',sede:'s1',cupo:4,alumnos:['a-1','a-2','a-3','a-4'],notas:''};
for (const n of [3, 4, 5, 6]) DB['agendas/i1'].clases['m' + n] = {dia:4,desde:'2026-11-30',hora:'14:00',sede:'s1',cupo:4,alumnos:['a-1'],notas:''};
DB['publico/i1'] = toPublic(DB['agendas/i1']);
`;
async function abrir(navegador, { rol = 'editor', ancho = 1440, alto = 900, extra = EXTRA, hash = 'semana', alumno = '' } = {}) {
  const celular = ancho < 900;
  const contexto = await navegador.newContext({
    viewport: { width: ancho, height: alto },
    isMobile: celular,
    hasTouch: celular,
    timezoneId: 'America/Argentina/Buenos_Aires'
  });
  contexto.setDefaultTimeout(4000);
  const correo = { editor: 'pablo@x.com', inst: 'inst@x.com' }[rol] || null;
  await contexto.addInitScript(([mail, al]) => {
    if (sessionStorage.getItem('init')) return;
    sessionStorage.setItem('init', '1');
    if (mail) localStorage.setItem('mockEmail', mail);
    if (al) localStorage.setItem('agendaPadel.alumno', al);
  }, [correo, alumno]);
  const mock = MOCK_BASE.replace('const subs=[];', extra + '\nconst subs=[];');
  await contexto.route('**/*', async pedido => {
    const url = pedido.request().url();
    if (url.includes('gstatic.com/firebasejs')) return pedido.fulfill({ body: mock, contentType: 'text/javascript' });
    if (!url.startsWith('http://app.test/')) return pedido.abort();
    const archivo = url.slice(16).split('?')[0].split('#')[0] || 'index.html';
    if (archivo === 'config.js')
      return pedido.fulfill({
        contentType: 'text/javascript',
        body: "export const FIREBASE_CONFIG={apiKey:'x'};export const ADMIN_EMAILS=['pablo@x.com'];"
      });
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
  await pag.clock.setFixedTime(new Date('2026-12-03T10:00:00-03:00'));
  await pag.goto('http://app.test/index.html' + (hash ? '#' + hash : ''));
  await pag.waitForTimeout(900);
  await pag.waitForFunction(() => !document.querySelector('#bv.saliendo'), null, { timeout: 4000 }).catch(() => {}); // 2.0 detalles: la pelota ya llegó
  return { contexto, pag, errores };
}
const foto = async (pag, nombre) => {
  if (!CAPTURAS) return;
  fs.mkdirSync(CAPTURAS, { recursive: true });
  await pag.screenshot({ path: path.join(CAPTURAS, nombre + '.png') });
};
const esperar = (pag, ms = 300) => pag.waitForTimeout(ms);
const db = (pag, ruta) => pag.evaluate(r => (window.__DB[r] === undefined ? null : JSON.parse(JSON.stringify(window.__DB[r]))), ruta);
const excDe = async (pag, clave, inst = 'i1') => ((await db(pag, 'agendas/' + inst))?.exc || {})[clave] || null;
const sinBarra = pag => pag.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1);
const tarjeta = (pag, idClase, fecha = '2026-12-03') => pag.locator(`.chip[data-c="${idClase}"][data-d="${fecha}"]`);
const abrirDetalle = async (pag, idClase, fecha) => {
  await tarjeta(pag, idClase, fecha).click({ position: { x: 12, y: 12 } });
  await esperar(pag);
};
const guardarDetalle = async pag => {
  await pag.click('[data-x=detGuardar]');
  await esperar(pag, 400);
};
const textoEstado = (pag, idClase) => tarjeta(pag, idClase).locator('.estado').innerText();

(async () => {
  const navegador = await chromium.launch();
  /* ---------- 1 y 13: celular, Editor ---------- */
  {
    const { contexto, pag, errores } = await abrir(navegador, { ancho: 390, alto: 844 });
    ok('1 celular: tira de 6 días (sin domingo) con el jueves 3 elegido', (await pag.locator('.cal-tira .dchip').count()) === 6 && (await pag.locator('.dchip.on').getAttribute('data-day')) === '3');
    ok('1 celular: un solo día en la grilla (el jueves 3)', (await pag.locator('.cal-grid.dia .dcol[data-ds]').evaluateAll(es => [...new Set(es.map(e => e.dataset.ds))])).join() === '2026-12-03');
    ok('1 celular: sin mes ni resumen, con "Copiar lugares libres" y sin "Hoy" mientras se mira hoy', (await pag.locator('.cal-mes, .cal-resumen').count()) === 0 && (await pag.locator('.cal-copiar').count()) === 1 && (await pag.locator('.cal-acciones .cal-hoy').count()) === 0);
    ok('1 celular: el día con clases lleva puntito en la tira', (await pag.locator('.dchip[data-day="3"] i.on').count()) === 1);
    await pag.click('.dchip[data-day="4"]');
    await esperar(pag);
    ok('1 celular: tocar el viernes muestra el viernes 4', (await pag.locator('.cal-grid .dcol[data-ds="2026-12-04"]').count()) > 0 && (await pag.locator('.cal-grid .dcol[data-ds="2026-12-03"]').count()) === 0);
    await pag.locator('.solo-lectores [data-a=next]').dispatchEvent('click');
    await esperar(pag);
    ok('1 celular: los botones para lector de pantalla pasa de semana y mantiene el día (viernes 11)', (await pag.locator('.cal-grid .dcol[data-ds="2026-12-11"]').count()) > 0);
    await pag.click('.cal-acciones .cal-hoy');
    await esperar(pag);
    ok('1 celular: "Hoy" vuelve al jueves 3', (await pag.locator('.dchip.on').getAttribute('data-day')) === '3');
    ok('1 celular: sin clases un día vacío, "Sin clases este día. Tocá el + para crear una."', await (async () => {
      await pag.click('.dchip[data-day="5"]');
      await esperar(pag);
      return /Sin clases este día\. Tocá el \+ para crear una\./.test(await pag.locator('.cal-vacio').innerText());
    })());
    /* deslizar la tira de días cambia de semana y deja elegido el mismo día */
    const tira = await pag.locator('.cal-tira').boundingBox();
    const arrastrar = async (desde, hasta) => {
      await pag.mouse.move(tira.x + desde, tira.y + 30);
      await pag.mouse.down();
      await pag.mouse.move(tira.x + hasta, tira.y + 30, { steps: 8 });
      await pag.mouse.up();
      await esperar(pag, 700);
    };
    await arrastrar(300, 60);
    ok('2.3.0 celular: deslizar la tira a la izquierda pasa a la semana siguiente (sábado 12)', (await pag.locator('.cal-grid .dcol[data-ds="2026-12-12"], .cal-vacio').count()) > 0 && /12/.test(await pag.locator('.dchip.on b').innerText()));
    await arrastrar(60, 300);
    ok('2.3.0 celular: deslizar a la derecha vuelve (sábado 5)', (await pag.locator('.dchip.on b').innerText()) === '5');
    await arrastrar(200, 180);
    ok('2.3.0 celular: un arrastre corto vuelve a su lugar', (await pag.locator('.dchip.on b').innerText()) === '5');
    await pag.click('.dchip[data-day="3"]');
    await esperar(pag);
    /* deslizar: un toque táctil a la izquierda pasa al viernes (se simula con eventos de puntero) */
    await pag.evaluate(() => {
      const caja = document.querySelector('[data-desliza]');
      caja.scrollIntoView({ block: 'start' });
      const r = caja.getBoundingClientRect(),
        t = document.elementFromPoint(r.left + r.width / 2, r.top + 80);
      const e = (tipo, x) => t.dispatchEvent(new PointerEvent(tipo, { bubbles: true, pointerType: 'touch', clientX: x, clientY: r.top + 80 }));
      e('pointerdown', r.left + 300);
      e('pointerup', r.left + 100);
    });
    await esperar(pag);
    ok('1 celular: deslizar a la izquierda pasa al día siguiente', (await pag.locator('.dchip.on').getAttribute('data-day')) === '4');
    await pag.click('.dchip[data-day="3"]');
    await esperar(pag);
    ok('13 360 y celular: sin barra horizontal', await sinBarra(pag));
    await foto(pag, 'calendario-celular-editor');
    ok('sin errores de JS (celular)', errores.length === 0, errores);
    await contexto.close();
  }
  /* ---------- 13: 360 ---------- */
  {
    const { contexto, pag, errores } = await abrir(navegador, { ancho: 360, alto: 740 });
    ok('13 360: sin barra horizontal, con la tira y el día', (await sinBarra(pag)) && (await pag.locator('.cal-tira .dchip').count()) === 6);
    await tarjeta(pag, 'c1').click();
    await esperar(pag);
    ok('13 360: la ventana de la clase entra en la pantalla', (await sinBarra(pag)) && (await pag.locator('#dlg[open] .det').isVisible()));
    await foto(pag, 'calendario-360-detalle');
    ok('sin errores de JS (360)', errores.length === 0, errores);
    await contexto.close();
  }
  /* ---------- compu, Editor ---------- */
  {
    const { contexto, pag, errores } = await abrir(navegador);
    ok('3 compu: la semana de lunes a sábado (6 columnas)', (await pag.locator('.cal-grid > .dh').count()) === 6 && (await pag.locator('.dcol[data-fila="18:00"]').count()) === 6);
    ok('2.3.0 compu: sin leyenda ni "Nueva clase" en el encabezado; el "?" abre la ayuda', (await pag.locator('.legend, .cal-enc [data-a=nueva]').count()) === 0 && (await pag.locator('.cal-ayuda').count()) === 1);
    await pag.click('.cal-ayuda');
    await esperar(pag);
    const ayuda = await pag.locator('#cobm').innerText();
    ok('2.3.0 ayuda: fijo, esporádico, lugar libre, tachada y niveles dispares', /Alumno fijo/.test(ayuda) && /Esporádico/.test(ayuda) && /Lugar libre/.test(ayuda) && /tachada/i.test(ayuda) && /Niveles dispares/.test(ayuda), ayuda);
    await pag.keyboard.press('Escape');
    await esperar(pag);
    ok('3 compu: las estadísticas y "Tus próximas clases" ya no están en el Calendario', (await pag.locator('.st-sem, .card.next').count()) === 0);
    ok('3 compu: 📋 por día (icono) solo para el equipo', (await pag.locator('.dcp').count()) > 0 && (await pag.locator('.dcp svg').count()) > 0);
    /* 2 apiladas */
    const celda21 = pag.locator('.dcol[data-ds="2026-12-03"][data-fila="21:00"]');
    ok('2 dos turnos de las 21:00 apilados en el mismo casillero, sin carrusel', (await celda21.locator('.ev').count()) === 2 && (await pag.locator('.ev.car, [data-cv], .cnav').count()) === 0);
    ok('2 compu: las dos están apiladas con un contador "2"', /^2$/.test(await celda21.locator('.cal-cuenta').innerText()));
    await celda21.locator('.cal-pila').hover();
    await pag.waitForTimeout(900);
    const cajas = await celda21.locator('.ev').evaluateAll(es => es.map(e => e.getBoundingClientRect()));
    ok('2 compu: al pasar el mouse se abren una al lado de otra, enteras', cajas[1].left >= cajas[0].right - 1 && cajas[0].height > 40, cajas);
    /* 4 turnos a la misma hora: también apilados, sin "+N más" */
    const celda14 = pag.locator('.dcol[data-ds="2026-12-04"][data-fila="14:00"]');
    ok('compu: con 4 turnos a la misma hora van apilados con contador "4" y sin "+N más"', (await celda14.locator('.ev').count()) === 4 && /^4$/.test(await celda14.locator('.cal-cuenta').innerText()) && (await celda14.locator('.cal-mas').count()) === 0);
    /* 10 estados */
    ok('10 estados: 2 de 4 = Con lugar', (await textoEstado(pag, 'c1')) === 'Con lugar');
    ok('10 estados: 3 de 4 = Confirmada', (await textoEstado(pag, 'k1')) === 'Confirmada');
    ok('10 estados: 4 de 4 = Llena', (await textoEstado(pag, 'k2')) === 'Llena');
    ok('10 estados: cupo 2 con 2 = Llena', (await textoEstado(pag, 'c2')) === 'Llena');
    ok('10 estados: turno vacío = "Sin alumnos" (equipo) y tachado', /Sin alumnos/.test(await textoEstado(pag, 'c5')) && (await tarjeta(pag, 'c5').evaluate(e => e.classList.contains('vac'))));
    ok('10 estados: cancelada = "Cancelada"', /Cancelada/.test(await textoEstado(pag, 'c6')));
    ok('10 estados: 1 que falta de 3 (c3) cuenta 2 que vienen = Con lugar', (await textoEstado(pag, 'c3')) === 'Con lugar');
    await foto(pag, 'calendario-compu-editor');
    /* 4 filtros */
    await pag.click('.cal-boton-filtro');
    await pag.click('#calPanel [data-fp=instructor][data-v=i2]');
    await esperar(pag);
    ok('4 filtros: Instructor = Martín deja solo sus 3 turnos del jueves', (await pag.locator('.dcol[data-ds="2026-12-03"] .ev').count()) === 3 && !(await pag.locator('.dcol[data-ds="2026-12-03"] .ev').allInnerTexts()).some(t => /Pablo/.test(t)));
    ok('4 filtros: la franja de Martín (15 a 17) deja el resto rayado', (await pag.locator('.dcol[data-ds="2026-12-03"][data-fila="10:00"].sin-franja').count()) === 1 && (await pag.locator('.dcol[data-ds="2026-12-03"][data-fila="15:00"].sin-franja').count()) === 0);
    ok('2.3.0 filtros: el elegido queda en la fila con su cruz y el botón cuenta 1', (await pag.locator('.cal-puesto[data-fq=instructor]').count()) === 1 && (await pag.locator('.cal-boton-filtro .cal-cuantos').innerText()) === '1');
    const union = await pag.evaluate(() => ['.cal-boton-filtro', '.cal-lengueta', '#calPanel'].map(s => document.querySelector(s).getBoundingClientRect()));
    const [boton, lengueta, caja] = union;
    ok('2.3.0 filtros compu: la lengüeta tapa el botón y se une con el panel, que entra en la pantalla', lengueta.left < boton.left && lengueta.right > boton.right && lengueta.top < boton.top && Math.abs(lengueta.bottom - caja.top - 1) < 2 && caja.left <= lengueta.left + 1 && caja.right <= await pag.evaluate(() => innerWidth), union);
    await pag.click('.cal-lengueta');
    ok('2.3.0 filtros compu: tocar la lengüeta cierra el panel', (await pag.locator('#calPanel[open]').count()) === 0);
    await pag.click('[data-fq=instructor]');
    await esperar(pag);
    ok('13 1440: sin barra horizontal', await sinBarra(pag));
    ok('sin errores de JS (compu)', errores.length === 0, errores);
    await contexto.close();
  }
  /* ---------- 5, 6, 7, 12: detalle ---------- */
  {
    const { contexto, pag, errores } = await abrir(navegador);
    await abrirDetalle(pag, 'c1');
    ok('5 detalle: se abre la parte de detalle y no el formulario', (await pag.locator('#dlg[open] .det').isVisible()) && !(await pag.locator('#dlg .edt').isVisible()) && (await pag.locator('#df h2').textContent()) === 'Jueves 3');
    const cab = await pag.locator('.det').innerText();
    ok('5 detalle: día, hora, estado, sede, instructor, nivel del turno y n de cupo', /jueves 3 de diciembre/i.test(cab) && /18:00\s+– 19:00/.test(cab) && /con lugar/i.test(cab) && /Paraná Soccer Club Norte/.test(cab) && /Pablo Alejandro/.test(cab) && /Nivel del turno/.test(cab) && /2\/4/.test(cab) && /2 fijos/.test(cab), cab);
    ok('5 detalle: "Fijo" dorado y el texto "Tocá un alumno para marcar una falta."', (await pag.locator('.det .fijo').count()) === 2 && /Tocá para marcar una falta\./.test(cab));
    ok('12 Guardar apagado sin cambios', await pag.locator('[data-x=detGuardar]').isDisabled());
    await pag.click('[data-x=mAl][data-f=fijo][data-i="1"]');
    ok('5 detalle: tocar un fijo abre sus opciones (Vino, a tiempo, tarde, sin aviso, pasar a otra clase)', (await pag.locator('.det-menu button').allTextContents()).join('|') === 'Vino|Avisó a tiempo|Avisó tarde|Sin aviso|Pasar a otra clase');
    await pag.click('[data-x=mSet][data-t=tarde]');
    await esperar(pag);
    ok('5 detalle: queda "Avisó tarde" y Guardar se prende', (await pag.locator('.det .tag-falta.tarde').count()) === 1 && (await pag.locator('[data-x=detGuardar]').isEnabled()));
    ok('6 detalle: aparece "Elegir reemplazo" para quien faltó', (await pag.locator('[data-x=repAbrir]').count()) === 1);
    await pag.click('[data-x=repAbrir]');
    await esperar(pag, 150);
    await pag.fill('[data-repbuscar]', 'zzzz');
    ok('6 reemplazo: el buscador dice "No hay alumnos con ese nombre"', (await pag.locator('[data-repvacio]').isVisible()) && (await pag.locator('.det-op:visible').count()) === 0);
    await pag.fill('[data-repbuscar]', 'luis');
    ok('6 reemplazo: buscar "luis" deja a Luis Díaz', (await pag.locator('.det-op:visible').count()) === 1);
    await pag.click('.det-op:visible');
    await esperar(pag);
    ok('6 reemplazo: queda como "Reemplazo" debajo del que faltó', /Luis Díaz/i.test(await pag.locator('.det-lista').innerText()) && (await pag.locator('.det-rol', { hasText: 'Reemplazo' }).count()) === 1);
    await foto(pag, 'calendario-detalle-falta');
    await guardarDetalle(pag);
    const e1 = await excDe(pag, 'c1|2026-12-03');
    ok('5 y 6 guardar: exc con ausente, aviso tarde y reemplazo, como el formulario de hoy', e1 && JSON.stringify(e1.ausentes) === '["a-2"]' && e1.aviso?.['a-2'] === 'tarde' && e1.reemp?.['a-3'] === 'a-2' && JSON.stringify(e1.extra) === '["a-3"]' && e1.cancelada === false, e1);
    ok('5 guardar: la ventana se cierra', (await pag.locator('#dlg[open]').count()) === 0);
    /* lo mismo con el formulario viejo (Editar → Falta → Tarde → reemplazo) tiene que dar igual */
    await abrirDetalle(pag, 'c2');
    await pag.click('[data-x=editar]');
    await esperar(pag, 150);
    await pag.click('button[data-x=falta][data-i="1"]');
    await pag.click('button[data-x=aviso][data-i="1"][data-t=tarde]');
    await pag.fill('input[name=rep1]', 'Luis Díaz');
    /* c2 se pisa con la de las 20:00 del mismo instructor: avisa y se guarda con "Guardar igual" */
    for (let i = 0; i < 2 && (await pag.locator('#dlg[open]').count()); i++) {
      await pag.click('.edt footer [data-guardar]');
      await esperar(pag, 400);
    }
    const e2 = await excDe(pag, 'c2|2026-12-03');
    const forma = e => JSON.stringify({ a: e.ausentes, av: e.aviso, r: e.reemp, x: e.extra, c: e.cancelada });
    ok('5 y 6 mismo resultado por el detalle (c1) y por Editar (c2)', e1 && e2 && forma(e1) === forma(e2), [e1, e2]);
    /* 7 cancelar */
    await abrirDetalle(pag, 'c3');
    await pag.click('[data-x=canc]');
    await esperar(pag, 150);
    let panel = await pag.locator('.det-panel').innerText();
    ok('2.3.0 cancelar: primero pregunta el motivo', /Por qué se cancela/.test(panel) && /Lluvia[\s\S]*Feriado[\s\S]*Instructor[\s\S]*Faltan alumnos[\s\S]*Otro/i.test(panel), panel);
    await pag.click('[data-x=cancMotivo][data-v=faltan]');
    panel = await pag.locator('.det-panel').innerText();
    ok('7 cancelar: pregunta "¿Hay que pagar la cancha igual?" con Sí, No y No cancelar', /¿Hay que pagar la cancha igual\?/.test(panel) && /Sí, se paga/i.test(panel) && /No se paga/i.test(panel) && /No cancelar/i.test(panel), panel);
    ok('7 cancelar: lo sugerido por el plazo va marcado ("sugerido")', /sugerido/i.test(panel));
    await pag.click('[data-x=cancOk][data-v=si]');
    await esperar(pag, 400);
    const e3 = await excDe(pag, 'c3|2026-12-03');
    ok('7 cancelar: guarda cancelada, cancha "si" y el motivo', e3 && e3.cancelada === true && e3.cancha === 'si' && e3.motivo === 'faltan', e3);
    await abrirDetalle(pag, 'c3');
    ok('7 cancelada: el detalle la muestra "Cancelada" con "Reactivar esta fecha"', /Cancelada/.test(await pag.locator('.det-estado').innerText()) && (await pag.locator('[data-x=react]').count()) === 1);
    await pag.click('[data-x=react]');
    await esperar(pag, 400);
    const e4 = await excDe(pag, 'c3|2026-12-03');
    ok('7 reactivar: la excepción deja de estar cancelada', !e4 || !e4.cancelada, e4);
    /* "No cancelar" no guarda nada */
    await abrirDetalle(pag, 'c4');
    const antes = JSON.stringify(await excDe(pag, 'c4|2026-12-03'));
    await pag.click('[data-x=canc]');
    await pag.click('[data-x=cancVolver]');
    await esperar(pag, 150);
    ok('7 "No cancelar" vuelve al detalle sin guardar', (await pag.locator('.det-panel').count()) === 0 && JSON.stringify(await excDe(pag, 'c4|2026-12-03')) === antes);
    /* 12 pregunta al salir */
    await pag.click('[data-x=mAl][data-f=fijo][data-i="0"]');
    await pag.click('[data-x=mSet][data-t=sin]');
    await esperar(pag, 150);
    await pag.click('#df > header [data-x=close]');
    await esperar(pag, 150);
    ok('12 al salir con cambios pregunta "¿Guardar los cambios?" con Guardar, Descartar y Seguir editando', (await pag.locator('.salida').isVisible()) && /Descartar/i.test(await pag.locator('.salida').innerText()) && /Seguir editando/i.test(await pag.locator('.salida').innerText()) && /Guardar/i.test(await pag.locator('.salida').innerText()));
    await pag.click('.salida [data-x=salirSeguir]');
    await esperar(pag, 150);
    ok('12 "Seguir editando" mantiene la ventana y el cambio', (await pag.locator('#dlg[open]').count()) === 1 && (await pag.locator('.det .tag-falta.sin').count()) === 1);
    await pag.keyboard.press('Escape');
    await esperar(pag, 150);
    ok('12 Escape también pregunta', await pag.locator('.salida').isVisible());
    await pag.click('[data-x=salirDescartar]');
    await esperar(pag, 150);
    ok('12 "Descartar" cierra sin guardar', (await pag.locator('#dlg[open]').count()) === 0 && JSON.stringify(await excDe(pag, 'c4|2026-12-03')) === antes);
    /* sin cambios: cierra directo */
    await abrirDetalle(pag, 'c4');
    await pag.click('#df > header [data-x=close]');
    await esperar(pag, 150);
    ok('12 sin cambios cierra directo, sin preguntar', (await pag.locator('#dlg[open]').count()) === 0);
    ok('sin errores de JS (detalle)', errores.length === 0, errores);
    await contexto.close();
  }
  /* ---------- 8, 9, 12: editar y nueva clase ---------- */
  {
    const { contexto, pag, errores } = await abrir(navegador);
    await abrirDetalle(pag, 'c1');
    await pag.click('[data-x=editar]');
    await esperar(pag, 150);
    ok('8 Editar: se ve el formulario y no el detalle', (await pag.locator('.edt').isVisible()) && !(await pag.locator('.det').isVisible()) && (await pag.locator('#df h2').textContent()) === 'Editar clase');
    ok('8 Editar: sin campo Cancha', (await pag.locator('#df [name=cancha], #df label:has-text("Cancha")').count()) === 0 && !(await pag.locator('#df [name=pagaCancha]').count()));
    ok('8 Editar: abajo "Eliminar turno" y "Dar de baja desde esta fecha"', (await pag.locator('[data-x=del]').isVisible()) && (await pag.locator('[data-x=fin]').isVisible()));
    ok('12 Editar: Guardar apagado sin cambios', await pag.locator('.edt footer [data-guardar]').isDisabled());
    if (!(await pag.locator('textarea[name=notas]').count())) await pag.click('[data-x=addNota]'); // 2.1.0: sin notas hay que tocar "Agregar nota"
    await pag.fill('textarea[name=notas]', 'prueba');
    ok('12 Editar: al escribir se prende Guardar', await pag.locator('.edt footer [data-guardar]').isEnabled());
    await pag.click('#df > header [data-x=close]');
    await esperar(pag, 150);
    ok('12 Editar: al salir con cambios pregunta', await pag.locator('.salida').isVisible());
    await pag.click('[data-x=salirDescartar]');
    await esperar(pag, 150);
    /* cancha llena: Club (s2) tiene 2 canchas y a las 21:00 hay 2 turnos */
    await pag.evaluate(() => [...document.querySelectorAll('[data-menu="nueva"]')].find(b => b.offsetParent && !b.hidden)?.click()); await pag.waitForTimeout(300); await pag.click('#menu [data-m=clase]');
    await esperar(pag, 200);
    ok('9 Nueva clase desde el + del menú: abre el formulario ("Nueva clase") con la fecha de hoy', (await pag.locator('#df h2').textContent()) === 'Nueva clase' && (await pag.inputValue('input[name=fecha]')) === '2026-12-03');
    await pag.selectOption('select[name=inst]', 'i1');
    await pag.selectOption('select[name=sede]', 's2');
    await pag.selectOption('select[name=hora]', '21:00');
    await pag.fill('input[name=al0]', 'Ana Gómez');
    await pag.evaluate(() => document.querySelector('#df').requestSubmit());
    await esperar(pag, 400);
    const aviso = await pag.locator('#df .warn').innerText();
    ok('8 cancha llena: bloquea con "No quedan canchas libres en Club a esa hora. Elegí otra hora o sede."', aviso === 'No quedan canchas libres en Club a esa hora. Elegí otra hora o sede.' && /^(Guardar|Crear clase|Sumá un alumno)$/.test(await pag.locator('.edt footer [data-guardar]').textContent()), aviso);
    ok('8 cancha llena: no guardó nada', !(Object.keys((await db(pag, 'agendas/i1')).clases).length > 12 + 4 + 2));
    /* instructor superpuesto: solo avisa, con "Guardar igual" */
    await pag.selectOption('select[name=sede]', 's1');
    await pag.selectOption('select[name=hora]', '18:30');
    await pag.evaluate(() => document.querySelector('#df').requestSubmit());
    await esperar(pag, 400);
    const aviso2 = await pag.locator('#df .warn').innerText();
    ok('8 instructor superpuesto: avisa y ofrece "Guardar igual" (no bloquea)', /ya tiene otra clase/.test(aviso2) && (await pag.locator('.edt footer [data-guardar]').textContent()) === 'Guardar igual', aviso2);
    await pag.click('#df > header [data-x=close]');
    await pag.click('[data-x=salirDescartar]');
    await esperar(pag, 150);
    /* desde un casillero */
    await pag.locator('.dcol[data-ds="2026-12-04"][data-fila="10:00"] .half.t').click({ position: { x: 20, y: 10 } });
    await esperar(pag, 250);
    ok('9 Nueva clase desde un casillero: fecha y hora del casillero', (await pag.inputValue('input[name=fecha]')) === '2026-12-04' && (await pag.inputValue('select[name=hora]')) === '10:00', [await pag.inputValue('input[name=fecha]'), await pag.inputValue('select[name=hora]')]);
    await foto(pag, 'calendario-nueva-clase');
    await pag.click('#df > header [data-x=close]');
    await esperar(pag, 150);
    ok('12 Nueva clase sin cambios: cierra directo', (await pag.locator('#dlg[open]').count()) === 0);
    ok('sin errores de JS (editar)', errores.length === 0, errores);
    await contexto.close();
  }
  /* ---------- "Sumar a una clase" de la ficha: Nueva clase con el alumno puesto ---------- */
  {
    const { contexto, pag, errores } = await abrir(navegador, { hash: 'alumnos' });
    /* Bruno Vega (a-5) no tiene turnos: su ficha ofrece "Sumar a una clase" */
    await pag.locator('.alu-main', { hasText: 'Bruno' }).first().click();
    await esperar(pag, 300);
    const sumar = pag.locator('[data-a=aluSumar]');
    if (await sumar.count()) {
      const antes = JSON.stringify(await db(pag, 'agendas/i1'));
      await sumar.first().click();
      await esperar(pag, 300);
      ok('9 "Sumar a una clase": abre Nueva clase con el alumno ya cargado y Guardar prendido', (await pag.locator('#df h2').textContent()) === 'Nueva clase' && (await pag.inputValue('input[name=al0]')) !== '' && (await pag.locator('.edt footer [data-guardar]').isEnabled()));
      ok('9 "Sumar a una clase": no guardó nada todavía', JSON.stringify(await db(pag, 'agendas/i1')) === antes);
    } else {
      /* la ficha del alumno con turnos no ofrece "Sumar a una clase": se prueba abriendo la clase con idAlumno */
      await pag.evaluate(async () => {
        const d = await import('/js/dialogo-clase.js?v=2.3.0');
        d.abrirClase({ fechaTexto: '2026-12-03', idAlumno: 'a-5' });
      });
      await esperar(pag, 300);
      ok('9 abrirClase con idAlumno: Nueva clase con el alumno cargado y Guardar prendido', (await pag.inputValue('input[name=al0]')) === 'Bruno Vega' && (await pag.locator('.edt footer [data-guardar]').isEnabled()));
    }
    ok('sin errores de JS (sumar)', errores.length === 0, errores);
    await contexto.close();
  }
  /* ---------- el + de "sumar otra clase" no queda a la vista al cerrar la ventana con el mouse ---------- */
  {
    const { contexto, pag } = await abrir(navegador, {});
    const aLaVista = () => pag.locator('button.cal-sumar').evaluateAll(bs => bs.filter(b => getComputedStyle(b).opacity > 0.05).length);
    const cerrar = async () => {
      await pag.click('#dlg header [data-x=close] >> visible=true');
      await pag.mouse.move(5, 890);
      await esperar(pag, 600);
    };
    const ev = pag.locator('.ev.con-sumar').first();
    await ev.hover();
    await esperar(pag, 400);
    await ev.locator('.cal-sumar').click();
    await esperar(pag, 400);
    await cerrar();
    ok('el + no queda a la vista al cerrar "Nueva clase" con la X', (await aLaVista()) === 0, await aLaVista());
    await tarjeta(pag, 'c1', '2026-12-03').click({ position: { x: 12, y: 12 } });
    await esperar(pag, 400);
    await cerrar();
    ok('el + tampoco queda a la vista al cerrar el detalle de una clase', (await aLaVista()) === 0, await aLaVista());
    await tarjeta(pag, 'c1', '2026-12-03').focus();
    await pag.keyboard.press('Tab');
    await esperar(pag, 400);
    ok('con el teclado el + sigue apareciendo', (await aLaVista()) === 1, await aLaVista());
    await contexto.close();
  }
  /* ---------- 11: alumno ---------- */
  {
    const { contexto, pag, errores } = await abrir(navegador, { rol: 'alumno', ancho: 390, alto: 844, alumno: 'a-1' });
    await esperar(pag, 400);
    ok('11 alumno: ve el calendario con la tira de días', (await pag.locator('.cal-tira .dchip').count()) === 6);
    ok('11 alumno: un turno vacío se ve "Con lugar" (no "Sin alumnos")', /Con lugar/.test(await textoEstado(pag, 'c5').catch(() => '')) || (await pag.locator('.ev', { hasText: 'Con lugar' }).count()) > 0);
    const textoGrilla = await pag.locator('.cal-grid').innerText();
    ok('11 alumno: sin nombres de alumnos ni 📋 ni ⚠', !/Ana|Juan|Luis/.test(textoGrilla.replace(/Ana Gómez/g, '')) && (await pag.locator('.dcp, .dw').count()) === 0);
    ok('11 alumno: las tarjetas muestran los lugares libres', /lugares? libres?/.test(textoGrilla));
    await pag.locator('.ev').first().click();
    await esperar(pag, 250);
    ok('11 alumno: tocar una tarjeta abre el detalle de solo lectura', await pag.locator('#cdet').isVisible());
    await pag.click('[data-cdet=x]');
    ok('13 alumno: sin barra horizontal', await sinBarra(pag));
    await foto(pag, 'calendario-alumno');
    ok('sin errores de JS (alumno)', errores.length === 0, errores);
    await contexto.close();
  }
  /* ---------- segunda pasada de fidelidad (ficha 5.3): botones del encabezado, detalle, Usar y clases juntas ---------- */
  {
    const compu = await abrir(navegador);
    const pc = compu.pag;
    ok('F1 compu: el encabezado del Calendario ya no lleva "Nueva clase" (queda la del menú)', (await pc.locator('.cal-enc [data-a=nueva]').count()) === 0);
    await abrirDetalle(pc, 'c1');
    ok('F2 detalle: arriba el título "Jueves 3", el lápiz de editar y volver; sin botón Cerrar ni Editar abajo', /Jueves 3/i.test(await pc.locator('.det-enc h2').innerText()) && (await pc.locator('.det-enc [data-x=editar]').count()) === 1 && (await pc.locator('.det-botones [data-x=editar], .det-pie [data-x=close]').count()) === 0);
    ok('F2 detalle: muestra la hora grande, el nivel, el cupo con puntitos y "Viene" en cada alumno', (await pc.locator('.det-hora b').count()) === 1 && (await pc.locator('.det-cupo .dots i').count()) === 4 && (await pc.locator('.det .tag-viene').count()) >= 1);
    await pc.click('.det-enc [data-x=editar]');
    await esperar(pc, 300);
    ok('F2 detalle: el lápiz pasa al formulario de editar', (await pc.locator('#df[data-vista=editar]').count()) === 1);
    await pc.evaluate(() => document.querySelector('#dlg[open] [data-x=close]')?.click());
    await esperar(pc, 300);
    await pc.keyboard.press('Escape');
    await esperar(pc, 300);
    /* Usar en una clase cancelada de hoy o más adelante */
    const usar = pc.locator('.usar').first();
    ok('F3 compu: la tarjeta cancelada de hoy lleva "Usar"', (await usar.count()) === 1);
    await usar.click();
    await esperar(pc, 400);
    ok('F3 Usar abre una clase nueva a la hora de la cancelada', (await pc.locator('#df[data-vista=editar] [name=hora]').inputValue()) === '14:00');
    ok('sin errores de JS (segunda pasada compu)', compu.errores.length === 0, compu.errores);
    await compu.contexto.close();
    const cel = await abrir(navegador, { ancho: 390, alto: 844 });
    const pm = cel.pag;
    const puntos = pm.locator('.cal-pila .cal-puntos').first().locator('button');
    ok('F4 celular: las clases de la misma hora van juntas con un puntito por clase, sin flechas', (await puntos.count()) === 2 && (await puntos.first().getAttribute('aria-current')) === 'true' && (await pm.locator('.cal-juntas').count()) === 0);
    const cual = () => pm.locator('.cal-carril > .activa .chip').first().evaluate(e => e.dataset.i + '|' + e.dataset.c);
    const claseAntes = await cual();
    const carril = pm.locator('.cal-carril').first();
    await carril.evaluate(e => e.scrollIntoView({ block: 'center' }));
    await esperar(pm, 300);
    /* el tamaño no cambia y no se vuelve a dibujar nada: el mismo casillero, marcado antes de deslizar */
    const alto = () => pm.locator('.cal-pila:has(.cal-carril)').first().evaluate(e => e.getBoundingClientRect().height);
    const altoAntes = await alto();
    const diaAntes = await pm.locator('.dchip.on').getAttribute('data-day');
    await pm.evaluate(() => (document.querySelector('.cal-grid').dataset.prueba = 'igual'));
    /* deslizar con el dedo de verdad (toques), no con el mouse */
    const caja = await carril.boundingBox();
    const dedo = await cel.contexto.newCDPSession(pm);
    const y = caja.y + caja.height / 2;
    const tocar = (type, x) => dedo.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y }] });
    await tocar('touchStart', caja.x + caja.width - 30);
    for (let paso = 1; paso <= 12; paso++) {
      await tocar('touchMove', caja.x + caja.width - 30 - paso * 22);
      await pm.waitForTimeout(16);
    }
    await tocar('touchEnd');
    await esperar(pm, 900);
    ok('F4 celular: deslizar con el dedo pasa a la otra clase y prende el segundo puntito', claseAntes !== (await cual()) && (await puntos.nth(1).getAttribute('aria-current')) === 'true');
    ok('F4 celular: deslizar sobre las clases juntas no cambia de día', (await pm.locator('.dchip.on').getAttribute('data-day')) === diaAntes);
    ok('F4 celular: el Calendario no se vuelve a dibujar', (await pm.evaluate(() => document.querySelector('.cal-grid').dataset.prueba)) === 'igual');
    ok('F4 celular: el casillero mide lo mismo con cualquiera de las clases', altoAntes === (await alto()), [altoAntes, await alto()]);
    ok('F4 celular: las tarjetas juntas miden lo mismo entre sí', await pm.$$eval('.cal-carril', c => c.every(x => new Set([...x.querySelectorAll('.cal-card')].map(t => t.offsetHeight)).size === 1)));
    ok('F4 celular: todas las tarjetas del día miden lo mismo', new Set(await pm.$$eval('.cal-card', c => c.map(t => t.offsetHeight))).size === 1, await pm.$$eval('.cal-card', c => c.map(t => t.offsetHeight)));
    await puntos.first().click();
    await esperar(pm, 900);
    ok('F4 celular: tocar el primer puntito vuelve a la primera clase', claseAntes === (await cual()));
    ok('F4 celular: sin barra horizontal', await sinBarra(pm));
    ok('sin errores de JS (segunda pasada celular)', cel.errores.length === 0, cel.errores);
    await cel.contexto.close();
  }
  /* ---------- 2.3.0: semana y días a mano al bajar ---------- */
  {
    const compu = await abrir(navegador, { ancho: 1366, alto: 600 });
    await compu.pag.evaluate(() => scrollTo(0, 600));
    await esperar(compu.pag, 300);
    const [fila, dias, botones] = await compu.pag.evaluate(() => ['.cal-filtros.pegada', '.cal-grid > .dh', '.cal-filtros .cal-semanas'].map(s => document.querySelector(s)?.getBoundingClientRect().toJSON()));
    ok('al bajar en compu: filtros, semana y "Hoy" quedan arriba, y debajo los días', !!fila && Math.abs(fila.top) < 1 && botones.top > 0 && botones.bottom < 70 && Math.abs(dias.top - fila.bottom) < 2, [fila, dias, botones]);
    await compu.contexto.close();
    const cel = await abrir(navegador, { ancho: 390, alto: 844 });
    const donde = () => cel.pag.evaluate(() => [Math.round(document.querySelector('.cal-tira').getBoundingClientRect().top), +document.documentElement.style.getPropertyValue('--p')]);
    await cel.pag.evaluate(() => scrollTo(0, 700));
    await esperar(cel.pag, 300);
    const pegada = await donde();
    ok('al bajar en celular: la tira de días queda arriba, fundida con la franja del título', pegada[0] <= 7 && pegada[1] === 1 && (await sinBarra(cel.pag)), pegada);
    await cel.pag.evaluate(() => scrollTo(0, 0));
    await esperar(cel.pag, 300);
    const arriba = await donde();
    ok('al volver arriba en celular: la tira vuelve a su lugar', arriba[0] > 200 && arriba[1] === 0, arriba);
    await cel.contexto.close();
  }
  /* ---------- 2.0.1: tocar día, sede o instructor no reinicia la ventana ni borra el alumno ---------- */
  for (const [rol, ancho] of [['editor', 1440], ['inst', 1440], ['editor', 390]]) {
    const { contexto, pag, errores } = await abrir(navegador, { rol, ancho, alto: ancho < 900 ? 844 : 900 });
    const rol_ = rol + (ancho < 900 ? ' celular' : '');
    await pag.evaluate(() => [...document.querySelectorAll('[data-menu="nueva"]')].find(b => b.offsetParent && !b.hidden)?.click());
    await pag.waitForTimeout(300);
    await pag.click('#menu [data-m=clase]');
    await esperar(pag, 250);
    await pag.fill('input[name=al0]', 'Ana Gómez');
    const estado = async () => ({
      titulo: await pag.locator('#df h2').first().textContent(),
      alumno: await pag.inputValue('input[name=al0]'),
      fecha: await pag.inputValue('input[name=fecha]'),
      sede: await pag.inputValue('select[name=sede]'),
      inst: (await pag.locator('select[name=inst]').count()) ? await pag.inputValue('select[name=inst]') : ''
    });
    const antes = await estado();
    await pag.locator('.nc .chips.dias .chip[data-x=dia]:not(.on)').first().click();
    await esperar(pag, 200);
    const trasDia = await estado();
    ok(`2.0.1 ${rol_}: tocar otro día cambia solo la fecha y mantiene Nueva clase y el alumno`, trasDia.titulo === 'Nueva clase' && trasDia.alumno === 'Ana Gómez' && trasDia.fecha !== antes.fecha && (rol === 'inst' || (trasDia.sede === antes.sede && trasDia.inst === antes.inst)), [antes, trasDia]);
    ok(`2.0.1 ${rol_}: el día elegido se lee (color = --sobre-acento)`, await pag.evaluate(() => {
      const on = document.querySelector('.nc .chips.dias .chip.on'), ref = document.createElement('i');
      ref.style.color = 'var(--sobre-acento)'; document.body.appendChild(ref);
      const r = getComputedStyle(on).color === getComputedStyle(ref).color; ref.remove(); return r;
    }));
    const sedes = pag.locator('.nc .chip[data-x=elegir][data-c=sede]:not(.on)');
    if (await sedes.count()) {
      await sedes.first().click();
      await esperar(pag, 200);
      const trasSede = await estado();
      ok(`2.0.1 ${rol_}: tocar otra sede cambia solo la sede`, trasSede.titulo === 'Nueva clase' && trasSede.alumno === 'Ana Gómez' && trasSede.sede !== trasDia.sede && trasSede.fecha === trasDia.fecha, [trasDia, trasSede]);
    }
    const insts = pag.locator('.nc .chip[data-x=elegir][data-c=inst]:not(.on)');
    if (await insts.count()) {
      const a = await estado();
      await insts.first().click();
      await esperar(pag, 200);
      const b = await estado();
      ok(`2.0.1 ${rol_}: tocar otro instructor cambia solo el instructor`, b.titulo === 'Nueva clase' && b.alumno === 'Ana Gómez' && b.inst !== a.inst && b.fecha === a.fecha, [a, b]);
    }
    /* modal "¿Guardar los cambios?" */
    await pag.click('#df > header [data-x=close]');
    await esperar(pag, 500);
    const m = await pag.evaluate(() => {
      const c = document.querySelector('.salida-m .salida'), v = document.querySelector('.salida-velo');
      if (!c || !v) return null;
      const r = c.getBoundingClientRect(), rv = v.getBoundingClientRect();
      return { fijo: getComputedStyle(c.parentElement).position, cubre: rv.width >= innerWidth - 1 && rv.height >= innerHeight - 1, centrado: Math.abs(r.left + r.width / 2 - innerWidth / 2) < 2, blur: getComputedStyle(c).backdropFilter, foco: document.activeElement?.dataset?.x };
    });
    ok(`2.0.1 ${rol_}: "¿Guardar los cambios?" es un modal al frente con velo, centrado y de vidrio`, m && m.fijo === 'fixed' && m.cubre && m.centrado && /blur/.test(m.blur) && m.foco === 'salirGuardar', m);
    await foto(pag, `nueva-clase-salida-${rol_.replace(' ','-')}`);
    await pag.click('.salida-velo', { position: { x: 5, y: 5 } });
    await esperar(pag, 200);
    ok(`2.0.1 ${rol_}: tocar el velo = Seguir editando y conserva el alumno`, (await pag.locator('.salida').count()) === 0 && (await pag.inputValue('input[name=al0]')) === 'Ana Gómez');
    await pag.click('#df > header [data-x=close]');
    await esperar(pag, 300);
    await pag.keyboard.press('Escape');
    await esperar(pag, 200);
    ok(`2.0.1 ${rol_}: Escape con el modal = Seguir editando`, (await pag.locator('.salida').count()) === 0 && (await pag.locator('#dlg[open]').count()) === 1 && (await pag.inputValue('input[name=al0]')) === 'Ana Gómez');
    await pag.click('#df > header [data-x=close]');
    await esperar(pag, 300);
    await pag.click('[data-x=salirDescartar]');
    await esperar(pag, 300);
    ok(`2.0.1 ${rol_}: Descartar cierra sin guardar`, (await pag.locator('#dlg[open]').count()) === 0);
    ok(`2.0.1 ${rol_}: sin errores de JS (Nueva clase)`, errores.length === 0, errores);
    await contexto.close();
  }
  {
    const { contexto, pag, errores } = await abrir(navegador);
    await abrirDetalle(pag, 'c1');
    await pag.click('[data-x=editar]');
    await esperar(pag, 200);
    const f0 = await pag.inputValue('input[name=fecha]');
    await pag.locator('.nc .chips.dias .chip[data-x=dia]:not(.on)').first().click();
    await esperar(pag, 200);
    ok('2.0.1 Editar clase: tocar otro día sigue en "Editar clase" y cambia la fecha', (await pag.locator('#df h2').first().textContent()) === 'Editar clase' && (await pag.inputValue('input[name=fecha]')) !== f0);
    ok('2.0.1 Editar clase: sin errores de JS', errores.length === 0, errores);
    await contexto.close();
  }
  /* ---------- sin conexión ---------- */
  {
    const { contexto, pag, errores } = await abrir(navegador);
    await contexto.setOffline(true);
    await pag.evaluate(() => window.dispatchEvent(new Event('offline')));
    await abrirDetalle(pag, 'c1');
    await pag.click('[data-x=editar]');
    if (!(await pag.locator('textarea[name=notas]').count())) await pag.click('[data-x=addNota]'); // 2.1.0: sin notas hay que tocar "Agregar nota"
    await pag.fill('textarea[name=notas]', 'x');
    await esperar(pag, 100);
    ok('sin conexión: Guardar apagado con aviso corto', (await pag.locator('.edt footer [data-guardar]').isDisabled()) && /Sin conexión/.test((await pag.locator('.edt footer [data-guardar]').getAttribute('title')) || ''));
    ok('sin errores de JS (sin conexión)', errores.length === 0, errores);
    await contexto.close();
  }
  await navegador.close();
  console.log(`\n${total - fallos}/${total} OK${fallos ? ', ' + fallos + ' FAIL' : ''}`);
  process.exit(fallos ? 1 : 0);
})();
