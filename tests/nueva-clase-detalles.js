/* Pruebas de los detalles que Pablo marcó probando "Nueva clase" (30-12-2026, 2.1.0). Uso:
   node tests/nueva-clase-detalles.js <carpeta-con-index.html> [carpeta-capturas]
   Igual que tests/nueva-clase-2-1.js (Firebase simulado, jueves 3-12-2026).
   Chequeos: título que se acomoda; hora en píldora; buscador de compu; notas vacías; sedes en una sola fila; crear un
   alumno desde el buscador; el número viejo no pestañea; la ventana no vuelve arriba; corregir un nombre; "Agregar nota"
   baja hasta el recuadro. */
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');
const CARPETA = process.argv[2];
const CAPTURAS = process.argv[3] || null;
if (!CARPETA) {
  console.log('Uso: node tests/nueva-clase-2-1.js <carpeta-con-index.html> [carpeta-capturas]');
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

const EXTRA = `
DB['agendas/i1'].clases.kn={dia:3,desde:'2026-11-30',hora:'06:00',sede:'s1',cupo:4,alumnos:['a-1'],notas:'Nota vieja'};
DB['publico/i1'] = toPublic(DB['agendas/i1']);
`;
const SEDES6 = `DB['config/main'].sedes=['Paraná Soccer Club','Club Norte','Ceberpa','Pádel Center','La Cancha','Costanera'].map((nombre,i)=>({id:'s'+(i+1),nombre,n:4}));
for(let i=0;i<14;i++)DB['alumnos/a-z'+i]={nombre:'Zeta',apellido:'Numero'+i,cat:'5',genero:'caballero',obj:'recr'};`;
async function abrir(navegador, { rol = 'editor', ancho = 1440, alto = 900, reducir = false, extra = '' } = {}) {
  const celular = ancho < 900;
  const contexto = await navegador.newContext({
    viewport: { width: ancho, height: alto },
    isMobile: celular,
    hasTouch: celular,
    reducedMotion: reducir ? 'reduce' : 'no-preference',
    timezoneId: 'America/Argentina/Buenos_Aires'
  });
  contexto.setDefaultTimeout(4000);
  const correo = { editor: 'pablo@x.com', inst: 'inst@x.com' }[rol];
  await contexto.addInitScript(mail => {
    if (sessionStorage.getItem('init')) return;
    sessionStorage.setItem('init', '1');
    localStorage.setItem('mockEmail', mail);
  }, correo);
  const mock = MOCK_BASE.replace('const subs=[];', EXTRA + extra + '\nconst subs=[];');
  await contexto.route('**/*', async pedido => {
    const url = pedido.request().url();
    if (url.includes('gstatic.com/firebasejs')) return pedido.fulfill({ body: mock, contentType: 'text/javascript' });
    if (!url.startsWith('http://app.test/')) return pedido.abort();
    const archivo = url.slice(16).split('?')[0].split('#')[0] || 'index.html';
    if (archivo === 'config.js')
      return pedido.fulfill({ contentType: 'text/javascript', body: "export const FIREBASE_CONFIG={apiKey:'x'};export const ADMIN_EMAILS=['pablo@x.com'];" });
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
  await pag.goto('http://app.test/index.html#semana');
  await pag.waitForTimeout(900);
  await pag.waitForFunction(() => !document.querySelector('#bv.saliendo'), null, { timeout: 4000 }).catch(() => {});
  return { contexto, pag, errores };
}
const foto = async (pag, nombre) => {
  if (!CAPTURAS) return;
  fs.mkdirSync(CAPTURAS, { recursive: true });
  await pag.screenshot({ path: path.join(CAPTURAS, nombre + '.png') });
};
const esperar = (pag, ms = 300) => pag.waitForTimeout(ms);
const db = (pag, ruta) => pag.evaluate(r => (window.__DB[r] === undefined ? null : JSON.parse(JSON.stringify(window.__DB[r]))), ruta);
const nuevaClase = async pag => {
  await pag.evaluate(() => [...document.querySelectorAll('[data-menu="nueva"]')].find(b => b.offsetParent && !b.hidden)?.click());
  await pag.waitForTimeout(300);
  await pag.click('#menu [data-m=clase]');
  await esperar(pag, 500);
};
const abiertos = pag => pag.locator('.al-grupo .slot:not(.off)').count();
const guardarLote = pag => db(pag, 'agendas/i1');

(async () => {
  const navegador = await chromium.launch();
  /* ---------- detalles de Pablo del 30-12 (C1-DETALLES.md) ---------- */
  for (const [ancho, alto, e] of [[1440, 900, 'compu'], [390, 844, 'cel390'], [360, 640, 'cel360']]) {
    const cel = ancho < 900;
    const { contexto, pag, errores } = await abrir(navegador, { ancho, alto, extra: SEDES6 });
    await nuevaClase(pag);
    /* 1 · la coma y la hora se corren */
    const corre = await pag.evaluate(async () => {
      const antes = document.querySelector('.t-c').offsetLeft;
      [...document.querySelectorAll('.nc .dias .chip')].find(c => c.textContent === 'Mié').click();
      const coma = document.querySelector('.t-c'), hora = document.querySelector('.t-h');
      const primero = [coma, hora].map(x => x.getAnimations().map(a => a.effect.getKeyframes()[0].left).filter(Boolean)[0]);
      const alEmpezar = coma.offsetLeft;
      await Promise.all(coma.getAnimations().map(a => a.finished));
      return { antes, primero, alEmpezar, despues: coma.offsetLeft };
    });
    ok(`${e} detalle 1: al cambiar a un día más largo, la coma y la hora salen juntas de donde estaban`, corre.despues > corre.antes && corre.primero[0] === corre.primero[1] && parseFloat(corre.primero[0]) === corre.antes - corre.despues && Math.abs(corre.alEmpezar - corre.antes) <= 2, corre);
    /* 2 y 4 · botones de la hora */
    const med = await pag.evaluate(() => {
      const c = s => { const r = document.querySelector(s).getBoundingClientRect(); return [r.x, r.width, r.height].map(Math.round); };
      return { menos: c('.paso[data-p="-1"]'), hora: c('.nc-hora-btn'), mas: c('.paso[data-p="1"]') };
    });
    ok(`${e} detalle 2 y 4: − y + redondos de 40x40 y la hora llena el espacio entre los dos`, [med.menos, med.mas].every(x => x[1] === 40 && x[2] === 40) && med.hora[2] === 40 && Math.abs(med.hora[0] - med.menos[0] - 44) <= 1 && Math.abs(med.mas[0] - med.hora[0] - med.hora[1] - 4) <= 1, med);
    if (!cel) {
      await pag.hover('.nc-hora-btn');
      await esperar(pag, 600);
      const h = await pag.evaluate(() => { const b = document.querySelector('.nc-hora-btn'); return [getComputedStyle(b, '::before').width, b.clientWidth, getComputedStyle(b).color]; });
      ok('compu detalle 3: al pasar el mouse la hora se tiñe entera de verde', Math.abs(parseFloat(h[0]) - h[1]) <= 1 && h[2] === (await pag.locator('.fila-pista .chip.on').first().evaluate(x => getComputedStyle(x).color)), h);
      await foto(pag, `${e}-d3-hover`);
    }
    /* 8 · sedes en una fila */
    const fila = () => pag.evaluate(() => {
      const f = document.querySelector('[data-fila=sede]'), p = f.querySelector('.fila-pista'), on = p.querySelector('.on')?.getBoundingClientRect(), r = p.getBoundingClientRect(), d = document.querySelector('#dlg');
      return { filas: new Set([...p.children].map(c => c.offsetTop)).size, x: Math.round(p.scrollLeft), izq: f.classList.contains('hay-izq'), der: f.classList.contains('hay-der'), flechas: [...f.querySelectorAll('.fila-fl')].map(b => getComputedStyle(b).display !== 'none' && getComputedStyle(b).visibility === 'visible'), aLaVista: !!on && on.left >= r.left && on.right <= r.right, desborda: d.scrollWidth > d.clientWidth };
    });
    const f0 = await fila();
    ok(`${e} detalle 8: sedes en una sola fila, con más hacia la derecha${cel ? ' y sin flechas' : ' y flecha solo de ese lado'}; la ventana no se ensancha`, f0.filas === 1 && f0.der && f0.izq === f0.x > 2 && f0.aLaVista && f0.flechas.join() === (cel ? 'false,false' : 'false,true') && !f0.desborda, f0);
    await foto(pag, `${e}-d8-inicio`);
    if (cel) await pag.evaluate(() => document.querySelector('[data-fila=sede] .fila-pista').scrollBy(150, 0));
    else await pag.click('[data-fila=sede] .fila-fl.der');
    await esperar(pag, 700);
    const f1 = await fila();
    ok(`${e} detalle 8: ${cel ? 'al arrastrar' : 'la flecha'} mueve la fila y ahora hay más de los dos lados`, f1.x > 50 && f1.izq, f1);
    await foto(pag, `${e}-d8-medio`);
    await pag.click('[data-x=hora][data-p="1"]');
    await esperar(pag, 500);
    const f1b = await fila();
    ok(`${e} detalle 8: al cambiar la hora la fila queda donde estaba`, f1b.x === f1.x, [f1.x, f1b.x]);
    await pag.click('[data-fila=sede] .chip:has-text("La Cancha")');
    await esperar(pag, 700);
    const f2 = await fila();
    ok(`${e} detalle 8: elegir una sede del fondo la deja elegida y a la vista, sin volver al principio`, f2.x > 50 && f2.aLaVista && (await pag.inputValue('select[name=sede]')) === 's5', f2);
    const inst = await pag.evaluate(() => document.querySelector('[data-fila=inst]').className);
    ok(`${e} detalle 8: si entran todos (instructores) no hay flechas ni desvanecido`, inst === 'fila-des', inst);
    /* 5 y 6 · buscador */
    await pag.locator('[data-x=addAl]').first().click();
    await esperar(pag, 500);
    const b = await pag.evaluate(() => { const l = document.querySelector('.al-res'), a = document.querySelector('.al-busq'); return { ancho: a.offsetWidth, grupo: document.querySelector('.al-grupo').clientWidth, res: l.offsetWidth, alto: l.offsetHeight, total: l.children.length, corre: l.scrollHeight > l.clientHeight }; });
    if (cel) ok(`${e} detalle 6: el celular sigue igual (hasta 8, a pantalla completa)`, b.total <= 8 && b.ancho === ancho, b);
    else {
      ok('compu detalle 5: el buscador y los resultados ocupan todo el ancho', b.ancho >= b.grupo - 26 && b.res === b.ancho, b);
      ok('compu detalle 6: alto de tres resultados y medio, con todos los alumnos adentro', b.alto === 160 && b.total > 8 && b.corre, b);
      await foto(pag, `${e}-d6-buscador`);
      const y0 = await pag.locator('.al-buscar').boundingBox();
      await pag.keyboard.type('zeta numero1');
      const y1 = await pag.locator('.al-buscar').boundingBox();
      ok('compu detalle 6: al escribir, el campo no se mueve ni cambia el alto', y0.y === y1.y && (await pag.locator('.al-res').evaluate(l => l.offsetHeight)) === 160);
      await pag.keyboard.press('ArrowDown');
      await pag.keyboard.press('ArrowDown');
      const enFoco = await pag.evaluate(() => document.activeElement.dataset.n);
      await pag.keyboard.press('Enter');
      await esperar(pag, 300);
      ok('compu detalle 6: con flechas y Enter se elige un alumno, sin guardar la clase', !!enFoco && (await pag.inputValue('[name=al0]')) === enFoco && (await pag.locator('#dlg[open]').count()) === 1, enFoco);
    }
    ok(`${e} sin errores de JS (detalles)`, errores.length === 0, errores);
    await contexto.close();
  }
  /* 6 · Enter en el buscador no crea la clase */
  {
    const { contexto, pag } = await abrir(navegador);
    await nuevaClase(pag);
    await pag.locator('[data-x=addAl]').first().click();
    await pag.keyboard.press('Enter');
    await esperar(pag, 300);
    ok('Enter en el buscador vacío no guarda ni pregunta', (await pag.locator('#aluQ').count()) === 1 && (await pag.locator('[data-x=vacioGuardar]').count()) === 0);
    await contexto.close();
  }
  /* 7 · notas vacías */
  for (const [ancho, alto, e] of [[1440, 900, 'compu'], [390, 844, 'cel390']]) {
    const { contexto, pag, errores } = await abrir(navegador, { ancho, alto });
    await nuevaClase(pag);
    await pag.click('[data-x=addNota]');
    await pag.keyboard.type('hola');
    await pag.keyboard.press('Control+A');
    await pag.keyboard.press('Delete');
    await esperar(pag, 200);
    ok(`${e} detalle 7: mientras se está en el recuadro no se cierra aunque quede vacío`, (await pag.locator('[name=notas]').count()) === 1);
    await pag.keyboard.type('   ');
    await pag.click('.enc-clase');
    await esperar(pag, 250);
    ok(`${e} detalle 7: al salir vacío (o con espacios) vuelve "Agregar nota"`, (await pag.locator('[name=notas]').count()) === 0 && (await pag.locator('[data-x=addNota]').count()) === 1);
    await pag.click('[data-x=addNota]');
    await pag.keyboard.type('Traer paletas');
    await pag.click('.enc-clase');
    await esperar(pag, 250);
    ok(`${e} detalle 7: con texto, la nota queda`, (await pag.inputValue('[name=notas]')) === 'Traer paletas');
    await pag.fill('[name=notas]', '');
    await pag.focus('[name=notas]');
    await pag.click('[data-guardar]');
    await esperar(pag, 400);
    ok(`${e} detalle 7: el clic en "Crear clase" desde la nota vacía llega al botón`, (await pag.locator('[data-x=vacioGuardar]').count()) === 1);
    ok(`${e} sin errores de JS (notas)`, errores.length === 0, errores);
    await contexto.close();
  }
  /* el número viejo que se apaga queda justo encima del nuevo, en el título y en los campos (30-12: aparecía al lado de la
     cruz, como un pestañeo) */
  for (const [ancho, alto, e] of [[1440, 900, 'compu'], [390, 844, 'cel390'], [360, 640, 'cel360']]) {
    const { contexto, pag } = await abrir(navegador, { ancho, alto });
    await nuevaClase(pag);
    const mide = tocar =>
      pag.evaluate(sel => {
        document.querySelector(sel).click();
        return [...document.querySelectorAll('.rueda-fantasma')].map(f => {
          const n = f.parentNode.querySelector('.' + f.classList[0] + ':not(.rueda-fantasma)');
          return { cual: f.classList[0], dx: f.offsetLeft - n.offsetLeft, dy: f.offsetTop - n.offsetTop, alto: f.offsetHeight - n.offsetHeight, pos: getComputedStyle(f).position };
        });
      }, tocar);
    for (const [que, sel, cuantos] of [['+', '[data-x=hora][data-p="1"]', 3], ['−', '[data-x=hora][data-p="-1"]', 3], ['otro día', '.nc .dias .chip:not(.on)', 1]]) {
      const f = await mide(sel);
      ok(`${e} al tocar ${que}, el número viejo se apaga en su mismo lugar`, f.length === cuantos && f.every(x => x.pos === 'absolute' && Math.abs(x.dx) <= 1 && Math.abs(x.dy) <= 1 && Math.abs(x.alto) <= 1), f);
      await esperar(pag, 450);
    }
    await contexto.close();
  }
  /* la ventana no vuelve arriba al redibujarse · sin triángulo · corregir un nombre abre el buscador */
  for (const [ancho, alto, e] of [[1440, 700, 'compu'], [390, 700, 'cel390'], [360, 640, 'cel360']]) {
    const { contexto, pag, errores } = await abrir(navegador, { ancho, alto });
    await nuevaClase(pag);
    for (let i = 0; i < 2; i++) {
      await pag.locator('[data-x=addAl]').first().click();
      await esperar(pag, 400);
      await pag.locator('.al-res button').first().click();
      await esperar(pag, 420);
    }
    const saltos = await pag.evaluate(async () => {
      const d = document.querySelector('#dlg'), malos = [];
      for (const sel of ['[data-x=star][data-i="0"]', '[data-x=star][data-i="1"]', '.al-x[data-x=slot]', '.al-vacio.cerrado [data-x=slot]', '[data-x=ayuda]', '.ayu-enc [data-x=ayudaCerrar]', '[data-x=hora][data-p="1"]', '[data-fila=sede] .chip:not(.on)', '[data-fila=inst] .chip:not(.on)', '.dias .chip:not(.on)']) {
        d.scrollTop = d.scrollHeight;
        await new Promise(r => setTimeout(r, 40));
        const antes = d.scrollTop, boton = document.querySelector(sel);
        if (!boton || antes < 50) { malos.push([sel, 'no se pudo probar', antes]); continue; }
        boton.click();
        await new Promise(r => setTimeout(r, 60));
        if (Math.abs(d.scrollTop - antes) > 2) malos.push([sel, antes, d.scrollTop]);
      }
      return malos;
    });
    ok(`${e} fijo, ayuda, cerrar lugar, hora, sede, instructor y día: la ventana queda donde estaba`, saltos.length === 0, saltos);
    /* agregar alumno: abrir el buscador, cerrarlo y elegir */
    const pasos = [];
    for (const como of ['cerrar', 'elegir']) {
      await pag.evaluate(() => (document.querySelector('#dlg').scrollTop = 9999));
      const y = () => pag.evaluate(() => document.querySelector('#dlg').scrollTop);
      const y0 = await y();
      await pag.locator('[data-x=addAl]').last().click();
      await esperar(pag, 420);
      pasos.push([como, 'abrir', y0, await y()]);
      await pag.locator(como === 'cerrar' ? '[data-x=cerrarBusq]' : '.al-res [data-x=pick] >> nth=0').click();
      await esperar(pag, 420);
      pasos.push([como, 'volver', y0, await y()]);
    }
    ok(`${e} "Agregar alumno": abrir, cerrar y elegir no vuelven al encabezado`, pasos.every(x => x[2] > 50 && x[3] >= x[2] - 60), pasos);
    /* agregar nota: baja hasta el recuadro, entero y arriba del botón fijo */
    await pag.evaluate(() => (document.querySelector('#dlg').scrollTop = 0));
    await pag.evaluate(() => document.querySelector('[data-x=addNota]').click());
    await esperar(pag, 700);
    const nota = await pag.evaluate(() => {
      const c = document.querySelector('[name=notas]').getBoundingClientRect();
      return { arriba: c.top, abajo: c.bottom, enc: document.querySelector('.enc-fijo').getBoundingClientRect().bottom, pie: document.querySelector('.pie-fijo').getBoundingClientRect().top, foco: document.activeElement.name };
    });
    ok(`${e} "Agregar nota" baja hasta el recuadro y se ve entero, con el cursor adentro`, nota.foco === 'notas' && nota.arriba >= nota.enc && nota.abajo <= nota.pie, nota);
    ok(`${e} el alumno agregado no tiene la lista del navegador (el triángulo)`, (await pag.locator('[name=al0][list]').count()) === 0);
    const nombre = await pag.inputValue('[name=al0]');
    await pag.locator('[name=al0]').click();
    await pag.keyboard.press('End');
    await pag.keyboard.press('Backspace');
    await esperar(pag, 420);
    ok(`${e} al borrarle una letra a un alumno se abre el buscador con lo que quedó y lo sugiere, sin "Ficha nueva"`, (await pag.inputValue('#aluQ')) === nombre.slice(0, -1) && (await pag.locator('.al-res button').first().getAttribute('data-n')) === nombre && !/ficha nueva/i.test(await pag.locator('#df').innerText()));
    await foto(pag, `${e}-corregir-nombre`);
    await pag.keyboard.press('Backspace');
    ok(`${e} se puede seguir borrando sin perder el cursor`, (await pag.inputValue('#aluQ')) === nombre.slice(0, -2));
    await pag.click('[data-x=cerrarBusq]');
    await esperar(pag, 420);
    ok(`${e} con la cruz queda el alumno que estaba`, (await pag.inputValue('[name=al0]')) === nombre && (await pag.locator('.slot.lleno').count()) === 3);
    await pag.locator('[name=al0]').click();
    await pag.keyboard.press('End');
    await pag.keyboard.press('Backspace');
    await esperar(pag, 420);
    await pag.fill('#aluQ', 'Juan Peres');
    ok(`${e} "Juan Peres" sugiere a Juan Pérez`, (await pag.locator('.al-res [data-x=pick]').first().getAttribute('data-n')) === 'Juan Pérez');
    await pag.locator('.al-res [data-x=pick]').first().click();
    await esperar(pag, 420);
    ok(`${e} elegir otro lo cambia en el mismo lugar`, (await pag.inputValue('[name=al0]')) === 'Juan Pérez' && (await pag.locator('.slot.lleno').count()) === 3);
    ok(`${e} sin errores de JS (correcciones)`, errores.length === 0, errores);
    await contexto.close();
  }
  /* 9 · crear un alumno desde el buscador */
  for (const [ancho, alto, e] of [[1440, 900, 'compu'], [390, 844, 'cel390']]) {
    const { contexto, pag, errores } = await abrir(navegador, { ancho, alto });
    await nuevaClase(pag);
    await pag.click('[data-x=hora][data-p="1"]');
    await esperar(pag, 200);
    const hora = await pag.inputValue('select[name=hora]');
    await pag.locator('[data-x=addAl]').nth(1).click();
    await esperar(pag, 450);
    ok(`${e} detalle 9: sin escribir no se ofrece crear`, (await pag.locator('[data-x=crearAl]').count()) === 0);
    await pag.fill('#aluQ', 'leandro bes');
    ok(`${e} detalle 9: si no existe ofrece "Crear nuevo alumno: Leandro Bes"`, /Crear nuevo alumno: Leandro Bes/i.test(await pag.locator('[data-x=crearAl]').innerText()));
    await foto(pag, `${e}-d9-buscador`);
    await pag.click('[data-x=crearAl]');
    await esperar(pag, 350);
    ok(`${e} detalle 9: abre la ficha con nombre y apellido cargados y "Guardar" prendido`, (await pag.inputValue('#uN')) === 'Leandro' && (await pag.inputValue('#uA')) === 'Bes' && (await pag.locator('#aluGuardar').isEnabled()) && !(await pag.locator('#uDup').isVisible()));
    await foto(pag, `${e}-d9-ficha`);
    /* descartar vuelve al buscador sin cambios */
    await pag.click('#aluDlg header [data-a=aluCancel]');
    await pag.click('[data-a=aluPreg][data-r=descartar]');
    await esperar(pag, 200);
    ok(`${e} detalle 9: descartar vuelve al buscador, sin crear nada`, (await pag.locator('#aluDlg[open]').count()) === 0 && (await pag.inputValue('#aluQ')) === 'leandro bes');
    await pag.click('[data-x=crearAl]');
    await esperar(pag, 300);
    await pag.fill('#uT', '11 5555-4444');
    await pag.locator('#aluForm label:has(input[name=uc][value="6"])').click();
    await pag.click('#aluGuardar');
    await esperar(pag, 600);
    const creado = await pag.evaluate(() => Object.entries(window.__DB).find(([k, v]) => k.startsWith('alumnos/') && v.apellido === 'Bes'));
    ok(`${e} detalle 9: guarda la ficha con sus datos`, creado?.[1].nombre === 'Leandro' && creado[1].cat === '6' && creado[1].telefono === '11 5555-4444', creado);
    ok(`${e} detalle 9: vuelve a la clase con el alumno en el lugar tocado y la hora sin perder`, (await pag.inputValue('[name=al1]')) === 'Leandro Bes' && (await pag.inputValue('[name=al0]')) === '' && (await pag.inputValue('select[name=hora]')) === hora && (await pag.locator('#dlg[open]').count()) === 1 && (await pag.locator('#aluDlg[open]').count()) === 0);
    await foto(pag, `${e}-d9-vuelta`);
    await pag.locator('[data-x=addAl]').first().click();
    await esperar(pag, 450);
    await pag.fill('#aluQ', 'Leandro Bes');
    ok(`${e} detalle 9: si ya está en la clase lo dice y no ofrece crearlo de nuevo`, /Ya está en esta clase/.test(await pag.locator('#aluRes').innerText()) && (await pag.locator('[data-x=crearAl]').count()) === 0);
    await pag.click('[data-x=cerrarBusq]');
    await esperar(pag, 450);
    await pag.click('[data-guardar]');
    await esperar(pag, 700);
    /* esporádico: va en "extra" de esa fecha; fijo: en los alumnos del turno */
    const guardadas = await pag.evaluate(() => JSON.stringify(Object.entries(window.__DB).filter(([k]) => k.startsWith('agendas/'))));
    ok(`${e} detalle 9: la clase se guarda con ese alumno (una sola ficha)`, !!creado && guardadas.includes(creado[0].slice(8)) && (await pag.locator('#dlg[open]').count()) === 0 && (await pag.evaluate(() => Object.entries(window.__DB).filter(([k, v]) => k.startsWith('alumnos/') && v.apellido === 'Bes').length)) === 1);
    ok(`${e} sin errores de JS (crear alumno)`, errores.length === 0, errores);
    await contexto.close();
  }
  /* 9 · nombre que ya existe: "Usar ese alumno" · y el alta común de Alumnos sigue igual */
  {
    const { contexto, pag, errores } = await abrir(navegador);
    await nuevaClase(pag);
    await pag.locator('[data-x=addAl]').first().click();
    await pag.fill('#aluQ', 'pers');
    const nombre = await pag.evaluate(() => { const a = Object.entries(window.__DB).find(([k, v]) => k.startsWith('alumnos/') && v.apellido)[1]; return [a.nombre, a.apellido]; });
    await pag.fill('#aluQ', 'Xxx Yyy');
    await pag.click('[data-x=crearAl]');
    await esperar(pag, 200);
    await pag.fill('#uN', nombre[0]);
    await pag.fill('#uA', nombre[1]);
    ok('detalle 9: con un nombre que ya existe ofrece "Usar ese alumno"', /usar ese alumno/i.test(await pag.locator('#uDupVer').innerText()));
    await pag.click('#uDupVer');
    await esperar(pag, 300);
    ok('detalle 9: "Usar ese alumno" lo pone en la clase', (await pag.inputValue('[name=al0]')) === nombre.join(' ') && (await pag.locator('#aluDlg[open]').count()) === 0);
    await pag.click('[data-x=close]');
    await pag.locator('.salida [data-x]:has-text("Descartar"), .salida button:has-text("Salir")').first().click().catch(() => {});
    await esperar(pag, 300);
    await pag.evaluate(() => (location.hash = 'alumnos'));
    await esperar(pag, 500);
    await pag.locator('[data-a=aluNew]').first().click();
    await esperar(pag, 300);
    ok('Alumnos: "Nuevo alumno" sigue abriendo vacío y con "Guardar" apagado', (await pag.inputValue('#uN')) === '' && !(await pag.locator('#aluGuardar').isEnabled()) && /ver ficha/i.test((await pag.locator('#uDupVer').textContent())));
    ok('sin errores de JS (nombre repetido)', errores.length === 0, errores);
    await contexto.close();
  }
  await navegador.close();
  console.log(`\n${total - fallos}/${total} OK${fallos ? ', ' + fallos + ' FAIL' : ''}`);
  process.exit(fallos ? 1 : 0);
})();
