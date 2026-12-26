/* Pruebas de la pantalla Inicio 2.0 (C7). Uso:
   node tests/inicio-2-0.js <carpeta-con-index.html> [carpeta-capturas]
   Hace falta Node y Playwright (ver tests/LEEME.md). Firebase va simulado con tests/mock-reg.js. El reloj queda en el
   jueves 3-12-2026, 10:00. Membresías: Ana (a-1), Luis (a-3) y Zoe (a-4); Luis debe el mes. El miércoles 2-12 Ana faltó
   avisando tarde. Hoy el mock tiene una clase cancelada (14:00) y una sin alumnos (09:00).
   Chequeos: 1 saludo y fecha; 2 el Editor alterna Mis clases / Academia y cambian lista y números; 3 el instructor no
   tiene selector; 4 cada aviso aparece y lleva a su lugar; 5 "Sin avisos por hoy"; 6 próxima clase y que se abre;
   7 clases de hoy con la cancelada tachada; 8 Hoy, Alumnos y Ocupación = las cuentas de la tarjeta vieja de Semana;
   9 Alumnos por categoría; 10 Asistencia = suma de la función de la ficha del alumno; 11 Cobrado = el de Cobros;
   12 celular con pestañas Inicio / Estadísticas; 13 sin barra horizontal a 360 y 1440; más Nueva clase en compu y
   sin conexión. */
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');
const CARPETA = process.argv[2];
const CAPTURAS = process.argv[3] || null;
if (!CARPETA) {
  console.log('Uso: node tests/inicio-2-0.js <carpeta-con-index.html> [carpeta-capturas]');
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
/* datos que el mock no trae: precios, membresías, una deuda y la falta del miércoles */
const DATOS = `
  const D = window.__DB;
  D['config/main'].precios = [{ desde: '2026-12', desc: [10, 15, 20], sedes: {
    s1: [{ desde: '07:00', hasta: '15:00', p: [20000, 15000, 12000, 10000] }, { desde: '15:00', hasta: '23:00', p: [22000, 16000, 13000, 11000] }],
    s2: [{ desde: '07:00', hasta: '23:00', p: [18000, 14000, 11000, 9000] }] } }];
  for (const id of ['a-1', 'a-3', 'a-4']) D['alumnos/' + id].membresias = [{ desde: '2026-11-01', hasta: '' }];
  D['privado/main'] = { canchas: [{ desde: '2026-11', ayudante: 30, comisiones: { s1: 15 }, sedes: { s1: [{ desde: '07:00', hasta: '23:00', c: 10000 }], s2: [{ desde: '07:00', hasta: '23:00', c: 5000 }] } }] };
  D['agendas/i1'].cobros = { '2026-12': { creada: '2026-12-01', adeuda: { 'a-3': true }, adeudaClase: { 'a-2': { 'c9|2026-12-02': true } } } };
  D['agendas/i1'].exc['c9|2026-12-02'] = { ausentes: ['a-1'], aviso: { 'a-1': 'tarde' } };
  window.__fire();
`;
async function abrir(navegador, { rol = 'editor', ancho = 1440, alto = 900, vincular = true, datos = DATOS } = {}) {
  const celular = ancho < 900;
  const contexto = await navegador.newContext({ viewport: { width: ancho, height: alto }, isMobile: celular, hasTouch: celular, timezoneId: 'America/Argentina/Buenos_Aires' });
  contexto.setDefaultTimeout(4000);
  const correo = { editor: 'pablo@x.com', inst: 'inst@x.com' }[rol];
  await contexto.addInitScript(([mail, vinc]) => {
    if (sessionStorage.getItem('init')) return;
    sessionStorage.setItem('init', '1');
    localStorage.setItem('mockEmail', mail);
    if (vinc) localStorage.setItem('mockLink', '1');
  }, [correo, vincular && rol === 'editor']);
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
  await pag.clock.setFixedTime(new Date('2026-12-03T10:00:00-03:00'));
  await pag.goto('http://app.test/index.html');
  await pag.waitForTimeout(800);
  await pag.waitForFunction(() => !document.querySelector('#bv.saliendo'), null, { timeout: 4000 }).catch(() => {}); // 2.0 detalles: la pelota ya llegó
  if (datos) await pag.evaluate(new Function(datos));
  await pag.evaluate(() => { location.hash = 'inicio'; });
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
const dinero = t => +String(t).replace(/[^0-9]/g, '');
/* las cuentas de la tarjeta vieja de Semana, escritas de nuevo aparte: clases y alumnos con alumnos de la semana en curso y
   su ocupación, solo de los instructores pedidos (null = todos) */
const cuentaVieja = (pag, instructor) =>
  pag.evaluate(async inst => {
    const { clasesDelDia, cupoDeClase } = await import('/js/reglas.js?v=1.5.0');
    const u = await import('/js/util.js?v=1.5.0');
    const lunes = u.lunesDe(new Date('2026-12-03T12:00:00'));
    const t = { clases: 0, alumnos: 0, cupos: 0 };
    for (let i = 0; i < 7; i++)
      for (const o of clasesDelDia(u.formatearFecha(u.sumarDias(lunes, i)))) {
        if ((inst && o.idInstructor !== inst) || o.cancelada || o.cantidad === 0) continue;
        t.clases++;
        t.alumnos += o.cantidad;
        t.cupos += cupoDeClase(o.clase);
      }
    return t;
  }, instructor);

(async () => {
  const navegador = await chromium.launch();
  /* ---------- Editor vinculado, compu ---------- */
  {
    const { contexto, pag, errores } = await abrir(navegador);
    ok('1 saludo "Hola, Pablo" y la fecha larga de hoy', /Hola, Pablo/i.test(await texto(pag, 'h1')) && /Jueves 3 de diciembre/i.test(await texto(pag, '.enc-fecha')));
    ok('2 el Editor vinculado ve "Mis clases / Academia" y arranca en Academia', (await pag.locator('.ini-ver [data-v]').count()) === 2 && (await pag.locator('[data-v=academia]').getAttribute('aria-pressed')) === 'true');
    const filasAcademia = await pag.locator('.ini-fila').count();
    const hoyAcademia = +(await texto(pag, '#iniNumHoy b'));
    await pag.click('[data-v=mias]');
    await esperar(pag);
    const filasMias = await pag.locator('.ini-fila').count();
    const hoyMias = +(await texto(pag, '#iniNumHoy b'));
    ok('2 Mis clases cambia la lista (9 de 12) y los números (7 de 10) a la vez', filasAcademia === 12 && filasMias === 9 && hoyAcademia === 10 && hoyMias === 7, [filasAcademia, filasMias, hoyAcademia, hoyMias]);
    ok('2 "Mis clases" cambia también los gráficos (ocupación por día)', (await pag.locator('#iniOcupacion .ini-barra').count()) === 7);
    await pag.click('[data-v=academia]');
    await esperar(pag);
    /* 4 avisos y adónde llevan */
    const avisos = await texto(pag, '#iniAvisos');
    ok('4 aviso: clase cancelada ("Se canceló la clase de las 14:00")', /Se canceló la clase de las 14:00/i.test(avisos), avisos);
    ok('4 aviso: clase sin alumnos ("La clase de las 09:00 no tiene alumnos")', /La clase de las 09:00 no tiene alumnos/i.test(avisos), avisos);
    ok('4 aviso: membresías ("1 membresía sin cobrar", vencen el día 10)', /1 membresía sin cobrar/i.test(avisos) && /Vencen el día 10/i.test(avisos), avisos);
    ok('4 la tarjeta de Avisos es la hueso (la única de la pantalla)', (await pag.locator('.card.hueso').count()) === 1 && (await pag.locator('#iniAvisos.hueso').count()) === 1);
    await pag.click('[data-ir=cobros]');
    await esperar(pag, 500);
    ok('4 el aviso de membresías lleva a Cobros', (await pag.evaluate(() => location.hash)) === '#cobros');
    await pag.evaluate(() => { location.hash = 'inicio'; });
    await esperar(pag, 500);
    await pag.locator('[data-ir=semana]').first().click();
    await esperar(pag, 500);
    ok('4 el aviso de una clase lleva al Calendario en hoy (jueves 3)', (await pag.evaluate(() => location.hash)) === '#semana' && (await pag.locator('.cal-grid .dcol[data-ds="2026-12-03"]').count()) > 0);
    await pag.evaluate(() => { location.hash = 'inicio'; });
    await esperar(pag, 500);
    /* 6 próxima clase */
    const prox = await texto(pag, '#iniProx');
    ok('6 próxima clase: la de las 10:00 con nombres de pila y sede', /10:00/.test(prox) && /Ana, Juan/i.test(prox) && /Paraná Soccer Club Norte/i.test(prox), prox);
    ok('6 la próxima clase no es hueso (teñida con el secundario)', !(await pag.locator('#iniProx').evaluate(e => e.classList.contains('hueso'))));
    await pag.click('#iniProx');
    await esperar(pag, 400);
    ok('6 tocar la próxima clase abre su detalle', (await pag.locator('#dlg[open], #cdet').count()) > 0);
    await pag.keyboard.press('Escape');
    await esperar(pag, 300);
    /* 7 clases de hoy */
    const canc = await pag.locator('.ini-fila.canc').innerText();
    ok('7 clases de hoy: la cancelada va tachada y dice "Cancelada"', /14:00/.test(canc) && /Cancelada/i.test(canc), canc);
    ok('7 clases de hoy: ordenadas por hora', await pag.locator('.ini-fila-h').evaluateAll(es => es.map(e => e.innerText).join() === es.map(e => e.innerText).sort().join()));
    ok('7 en Academia cada fila dice con quién es la clase', /con Martín/i.test(await pag.locator('.ini-filas').innerText()));
    /* 8 números = tarjeta vieja */
    const vieja = await cuentaVieja(pag, null);
    ok('8 Alumnos = lo que sumaba la tarjeta vieja de Semana', +(await texto(pag, '#iniNumAlu b')) === vieja.alumnos, [await texto(pag, '#iniNumAlu b'), vieja]);
    ok('8 Ocupación = alumnos sobre lugares de la tarjeta vieja', (await texto(pag, '#iniNumOcu b')) === Math.round((vieja.alumnos / vieja.cupos) * 100) + '%', [await texto(pag, '#iniNumOcu b'), vieja]);
    /* 9 categorías */
    const cat = await pag.locator('#iniCategorias .ini-barra-n').allInnerTexts();
    const esperado = await pag.evaluate(() => {
      const D = window.__DB, ids = new Set();
      for (const i of ['i1', 'i2']) for (const c of Object.values(D['agendas/' + i].clases)) (c.alumnos || []).forEach(a => ids.add(a));
      return [...ids].filter(a => /^[1-9]$/.test(D['alumnos/' + a].cat)).length;
    });
    ok('9 alumnos por categoría: nueve barras y la suma = alumnos con turno y categoría', cat.length === 9 && cat.reduce((s, n) => s + +n, 0) === esperado, [cat, esperado]);
    ok('9 dice "La categoría con más alumnos es …"', /La categoría con más alumnos es/.test(await texto(pag, '#iniCategorias')));
    /* 10 asistencia */
    const sumaFicha = await pag.evaluate(async () => {
      const { asistenciaDelMes } = await import('/js/vistas/ficha-alumno.js?v=1.5.0');
      const { estado } = await import('/js/estado.js?v=1.5.0');
      const s = { vino: 0, aTiempo: 0, tarde: 0, sin: 0 };
      for (const id of Object.keys(estado.alumnos)) {
        const a = asistenciaDelMes(id, '2026-12-03');
        for (const k in s) s[k] += a[k];
      }
      return s;
    });
    const faltas = await pag.locator('#iniAsistencia .ini-falta b').allInnerTexts();
    const total10 = sumaFicha.vino + sumaFicha.aTiempo + sumaFicha.tarde + sumaFicha.sin;
    ok('10 asistencia: porcentaje y faltas = la suma de la función de la ficha del alumno', +(await texto(pag, '#iniAsisP')).replace('%', '') === Math.round((sumaFicha.vino / total10) * 100) && faltas.join() === [sumaFicha.aTiempo, sumaFicha.tarde, sumaFicha.sin].join() && sumaFicha.tarde === 1, [faltas, sumaFicha]);
    /* 11 cobrado = Cobros */
    const cobradoInicio = dinero(await texto(pag, '#iniCobradoT'));
    ok('11 Cobrado dice "Del 1 al 3"', /Del 1 al 3/.test(await texto(pag, '#iniCobrado')));
    await pag.evaluate(() => { location.hash = 'cobros'; });
    await esperar(pag, 700);
    ok('11 Cobrado = el "Cobrado" de Cobros', cobradoInicio === dinero(await texto(pag, '#cobCob')) && cobradoInicio > 0, [cobradoInicio, await texto(pag, '#cobCob')]);
    await pag.evaluate(() => { location.hash = 'inicio'; });
    await esperar(pag, 500);
    await foto(pag, 'inicio-compu-editor');
    ok('13 compu 1440: sin barra horizontal', await sinBarra(pag));
    /* Nueva clase en compu */
    ok('Nueva clase: el botón está en compu y abre el diálogo', await (async () => {
      await pag.click('.ini-nueva');
      await esperar(pag, 400);
      return (await pag.locator('#dlg[open]').count()) === 1;
    })());
    await pag.keyboard.press('Escape');
    ok('sin errores de JS (Editor compu)', errores.length === 0, errores);
    await contexto.close();
  }
  /* ---------- sin avisos ---------- */
  {
    const limpio = DATOS + `
      D['agendas/i1'].exc = {};
      D['agendas/i1'].clases.c5.alumnos = ['a-1'];
      D['agendas/i1'].cobros = {};
      window.__fire();`;
    const { contexto, pag, errores } = await abrir(navegador, { datos: limpio });
    const sin = await pag.locator('#iniAvisos').innerText();
    ok('5 sin nada que avisar: "Sin avisos por hoy"', /Sin avisos por hoy/i.test(sin), sin);
    await contexto.close();
  }
  /* ---------- instructor ---------- */
  {
    const { contexto, pag, errores } = await abrir(navegador, { rol: 'inst' });
    ok('3 el instructor no tiene "Mis clases / Academia"', (await pag.locator('.ini-ver').count()) === 0);
    ok('3 el instructor ve solo lo suyo (9 clases de hoy, 7 con alumnos)', (await pag.locator('.ini-fila').count()) === 9 && +(await texto(pag, '#iniNumHoy b')) === 7, [await pag.locator('.ini-fila').count(), await texto(pag, '#iniNumHoy b')]);
    ok('3 el instructor no ve las clases de Martín', !/con Martín/i.test(await pag.locator('.ini-filas').innerText()));
    const vieja = await cuentaVieja(pag, 'i1');
    ok('8 instructor: Alumnos y Ocupación = tarjeta vieja filtrada por él', +(await texto(pag, '#iniNumAlu b')) === vieja.alumnos && (await texto(pag, '#iniNumOcu b')) === Math.round((vieja.alumnos / vieja.cupos) * 100) + '%', vieja);
    const cobradoInicio = dinero(await texto(pag, '#iniCobradoT'));
    await pag.evaluate(() => { location.hash = 'cobros'; });
    await esperar(pag, 700);
    ok('11 instructor: Cobrado = el de Cobros', cobradoInicio === dinero(await texto(pag, '#cobCob')), [cobradoInicio, await texto(pag, '#cobCob')]);
    ok('sin errores de JS (instructor)', errores.length === 0, errores);
    await contexto.close();
  }
  /* ---------- distribución nueva (detalles finales): como la ficha 5.2 ---------- */
  {
    const { contexto, pag, errores } = await abrir(navegador, { ancho: 1440, alto: 1000 });
    const caja = sel => pag.locator(sel).first().boundingBox();
    const hero = await caja('.ini-enc'),
      prox = await caja('.ini-enc .ini-prox'),
      num = await caja('#iniNumOcu'),
      hoy = await caja('.ini-col-hoy'),
      avisos = await caja('.ini-avi'),
      ocup = await caja('#iniOcupacion'),
      cat = await caja('#iniCategorias'),
      asis = await caja('#iniAsistencia'),
      cobr = await caja('#iniCobrado');
    const dentro = c => c && c.x >= hero.x && c.y >= hero.y && c.y + c.height <= hero.y + hero.height + 1;
    ok('14 compu: la próxima clase y Hoy, Alumnos y Ocupación van dentro de la tarjeta de arriba', dentro(prox) && dentro(num));
    const fila = await pag.evaluate(() => ['.enc-textos', '.ini-ver', '.ini-buscar', '.ini-nueva'].map(s => Math.round(document.querySelector(s)?.getBoundingClientRect().top ?? -1)));
    ok('14 compu: saludo, Mis clases / Academia, búsqueda y Nueva clase están en la misma fila', Math.max(...fila) - Math.min(...fila) < 40 && Math.min(...fila) > 0, fila);
    ok('14 compu: Clases de hoy queda a la izquierda y Avisos arriba a la derecha', hoy.x < avisos.x && Math.abs(avisos.y - hoy.y) < 40, [hoy, avisos]);
    ok('14 compu: Ocupación por día va debajo de Avisos', ocup.y > avisos.y + avisos.height - 2 && Math.abs(ocup.x - avisos.x) < 4);
    ok('14 compu: Categorías, Asistencia y Cobrado van en la misma fila, debajo', Math.abs(cat.y - asis.y) < 4 && Math.abs(asis.y - cobr.y) < 4 && cat.y > ocup.y + ocup.height - 2, [cat.y, asis.y, cobr.y]);
    ok('14 compu: la búsqueda decorativa está y no escribe', (await pag.locator('.ini-buscar').count()) === 1 && (await pag.locator('.ini-buscar input').count()) === 0);
    const lista = await pag.evaluate(() => { const u = document.querySelector('.ini-col-hoy .ini-filas'); return [u.scrollHeight, u.clientHeight]; });
    ok('14 compu: Clases de hoy tiene su propio desplazamiento si la lista es larga', lista[0] > lista[1], lista);
    await foto(pag, 'inicio-compu-nuevo');
    ok('sin errores de JS (distribución compu)', errores.length === 0, errores);
    await contexto.close();
  }
  /* ---------- celular ---------- */
  for (const ancho of [390, 360]) {
    const { contexto, pag, errores } = await abrir(navegador, { ancho, alto: 780 });
    if (ancho === 390) {
      ok('12 celular: arranca en "Inicio" (avisos, próxima y clases) y las estadísticas están ocultas', (await pag.locator('#iniAvisos').isVisible()) && !(await pag.locator('#iniEstadisticas').isVisible()));
      ok('12 celular: la tarjeta de arriba conserva "Nueva clase" y la búsqueda', (await pag.locator('.ini-nueva').isVisible()) && (await pag.locator('.ini-buscar').isVisible()));
      await pag.click('[data-a=inicioPagina][data-p=estad]');
      await esperar(pag, 300);
      ok('12 celular: la pestaña "Estadísticas" muestra las estadísticas y oculta lo de hoy', (await pag.locator('#iniEstadisticas').isVisible()) && !(await pag.locator('#iniAvisos').isVisible()));
      await foto(pag, 'inicio-celular-estadisticas');
      await pag.click('[data-a=inicioPagina][data-p=hoy]');
      await esperar(pag, 300);
      ok('12 celular: volver a "Inicio" muestra lo de hoy', await pag.locator('#iniAvisos').isVisible());
      ok('14 celular: la próxima clase está en la tarjeta de arriba, con la búsqueda', await pag.evaluate(() => !!document.querySelector('.ini-enc .ini-prox') && getComputedStyle(document.querySelector('.ini-buscar')).display !== 'none'));
      await foto(pag, 'inicio-celular');
    }
    ok(`13 celular ${ancho}: sin barra horizontal`, await sinBarra(pag));
    await pag.click('[data-a=inicioPagina][data-p=estad]');
    await esperar(pag, 300);
    ok(`13 celular ${ancho}: sin barra horizontal también en Estadísticas`, await sinBarra(pag));
    ok(`sin errores de JS (celular ${ancho})`, errores.length === 0, errores);
    await contexto.close();
  }
  /* ---------- sin conexión ---------- */
  {
    const { contexto, pag, errores } = await abrir(navegador);
    await contexto.setOffline(true);
    await pag.evaluate(() => window.dispatchEvent(new Event('offline')));
    await esperar(pag, 300);
    ok('sin conexión: aviso corto en las estadísticas y "Nueva clase" apagado', /Sin conexión/.test(await texto(pag, '#iniEstadisticas')) && (await pag.locator('.ini-nueva').isDisabled()));
    ok('sin errores de JS (sin conexión)', errores.length === 0, errores);
    await contexto.close();
  }
  await navegador.close();
  console.log(`\n${total - fallos}/${total} OK${fallos ? ', ' + fallos + ' FAIL' : ''}`);
  process.exit(fallos ? 1 : 0);
})();
