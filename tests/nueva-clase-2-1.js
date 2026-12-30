/* Pruebas de "Nueva clase" de la 2.1.0 (C1). Uso:
   node tests/nueva-clase-2-1.js <carpeta-con-index.html> [carpeta-capturas]
   Hace falta Node y Playwright (ver tests/LEEME.md). Firebase va simulado con tests/mock-reg.js. Reloj: jueves 3-12-2026.
   Chequeos: botones planos; signos − y + centrados; sin el texto "se repite todos…"; los 4 lugares siempre a la vista
   (cerrar y reabrir sin bajar de 1, elegir alumno en el lugar tocado); "Agregar nota" y notas viejas que no se pierden;
   ayuda "?" que no pierde lo cargado; pregunta "sin alumnos" con sus dos caminos; encabezado y botón fijos con el
   formulario desplazado (390 y 360 px); animaciones y "menos animaciones".
   Los detalles que Pablo marcó al probarla están en tests/nueva-clase-detalles.js. */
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
  for (const [ancho, alto, etiqueta] of [[1440, 900, 'compu'], [390, 844, 'cel390'], [360, 640, 'cel360']]) {
    const { contexto, pag, errores } = await abrir(navegador, { ancho, alto });
    const e = etiqueta;
    await nuevaClase(pag);
    /* --- botones planos y encabezado --- */
    const planos = await pag.evaluate(() => {
      const cs = sel => getComputedStyle(document.querySelector(sel));
      const sombraNada = sel => cs(sel).boxShadow === 'none';
      return {
        pri: sombraNada('#df .pri'),
        ic: sombraNada('#df .cerrar-plano'),
        fondoIc: cs('#df .cerrar-plano').backgroundColor,
        bordeIc: cs('#df .cerrar-plano').borderTopWidth,
        fondoPaso: cs('#df .paso').backgroundColor,
        activo: [...document.styleSheets].some(h => { try { return [...h.cssRules].some(r => r.selectorText === 'button:active:not(:disabled)' && /scale\(0?\.95\)/.test(r.cssText)); } catch { return false; } })
      };
    });
    ok(`${e} botones planos: principal e ícono sin sombra, ícono gris liso #2E3229 sin borde, y al apretar se achica a .95`, planos.pri && planos.ic && planos.fondoIc === 'rgb(46, 50, 41)' && planos.bordeIc === '0px' && planos.fondoPaso === 'rgb(46, 50, 41)' && planos.activo, planos);
    ok(`${e} el texto "El turno se repite todos…" ya no está`, !/se repite todos/.test(await pag.locator('#df').innerText()));
    ok(`${e} sin botón "Cerrar" de texto; el botón dice "Crear clase" y está prendido sin alumnos`, (await pag.locator('#df footer [data-x=close]').count()) === 0 && (await pag.locator('#df [data-guardar]').innerText()).toLowerCase() === 'crear clase' && (await pag.locator('#df [data-guardar]').isEnabled()));
    /* --- − y + centrados --- */
    const centrado = await pag.evaluate(() => [...document.querySelectorAll('#df .paso')].map(b => {
      const r = b.getBoundingClientRect(), v = b.querySelector('svg').getBoundingClientRect();
      return Math.max(Math.abs(r.left + r.width / 2 - (v.left + v.width / 2)), Math.abs(r.top + r.height / 2 - (v.top + v.height / 2)));
    }));
    ok(`${e} los signos − y + están centrados (menos de 0,3 px)`, centrado.length === 2 && centrado.every(d => d < 0.3), centrado);
    /* --- 4 lugares --- */
    ok(`${e} los 4 lugares siempre a la vista: 4 filas "Agregar alumno"`, (await pag.locator('.al-vacio .al-agregar:has-text("Agregar alumno")').count()) === 4 && /0\/4/.test(await pag.locator('.al-n').innerText()));
    await foto(pag, `${e}-1-vacia`);
    await pag.click('.al-vacio:nth-of-type(1) .al-x >> nth=3');
    await esperar(pag, 150);
    ok(`${e} la cruz cierra el lugar: queda "Lugar cerrado" tachado y el contador baja a 0/3`, /Lugar cerrado/.test(await pag.locator('.al-vacio.cerrado').innerText()) && /0\/3/.test(await pag.locator('.al-n').innerText()));
    await pag.click('.al-vacio.cerrado .al-agregar');
    await esperar(pag, 150);
    ok(`${e} tocar el lugar cerrado lo vuelve a abrir (0/4)`, (await pag.locator('.al-vacio.cerrado').count()) === 0 && /0\/4/.test(await pag.locator('.al-n').innerText()));
    for (let k = 0; k < 3; k++) { await pag.click('.al-vacio .al-x >> nth=0'); await esperar(pag, 100); }
    ok(`${e} siempre queda un lugar abierto: con uno solo, sin cruz para cerrarlo (1/1)`, (await pag.locator('.al-vacio .al-x').count()) === 0 && /0\/1/.test(await pag.locator('.al-n').innerText()));
    for (let k = 0; k < 3; k++) { await pag.click('.al-vacio.cerrado .al-agregar >> nth=0'); await esperar(pag, 100); }
    /* --- elegir alumno en el lugar 3 --- */
    await pag.click('.al-vacio .al-agregar >> nth=2');
    await esperar(pag, 500);
    ok(`${e} el buscador se abre para el lugar tocado`, (await pag.locator('#aluQ').count()) === 1);
    if (ancho < 900) {
      const pos = await pag.evaluate(() => { const r = document.querySelector('.al-busq').getBoundingClientRect(); const c = getComputedStyle(document.querySelector('.al-busq')); return { top: r.top, pos: c.position, ocultoHeader: getComputedStyle(document.querySelector('#df > header')).visibility, ocultoPie: getComputedStyle(document.querySelector('#df footer')).visibility }; });
      ok(`${e} celular: el buscador sube al borde de arriba y la barra de abajo y el encabezado se esconden`, pos.pos === 'fixed' && pos.top <= 1 && pos.ocultoHeader === 'hidden' && pos.ocultoPie === 'hidden', pos);
      await foto(pag, `${e}-3-buscador`);
    } else await foto(pag, `${e}-3-buscador`);
    await pag.fill('#aluQ', 'Pérez');
    await esperar(pag, 150);
    await pag.click('.al-res button >> nth=0');
    await esperar(pag, 700);
    ok(`${e} elegir un alumno llena el lugar 3 (no el 1)`, (await pag.inputValue('input[name=al2]')) === 'Juan Pérez' && (await pag.inputValue('input[name=al0]')) === '' && /1\/4/.test(await pag.locator('.al-n').innerText()) && (await pag.locator('#aluQ').count()) === 0);
    ok(`${e} el alumno cargado muestra la cruz que lo saca y el lugar queda vacío (no cerrado)`, await (async () => {
      await pag.click('.slot.lleno .al-q');
      await esperar(pag, 150);
      return (await pag.inputValue('input[name=al2]')) === '' && /0\/4/.test(await pag.locator('.al-n').innerText());
    })());
    await pag.click('.al-vacio .al-agregar >> nth=1');
    await esperar(pag, 500);
    await pag.click('[data-x=cerrarBusq]');
    await esperar(pag, 600);
    ok(`${e} la X cierra el buscador y vuelve a la fila`, (await pag.locator('#aluQ').count()) === 0 && (await pag.locator('.al-vacio .al-agregar').count()) === 4);
    /* --- cartel de ayuda --- */
    await pag.click('.al-vacio .al-agregar >> nth=0');
    await esperar(pag, 500);
    await pag.fill('#aluQ', 'Díaz');
    await pag.click('.al-res button >> nth=0');
    await esperar(pag, 600);
    await pag.click('[data-x=ayuda]');
    await esperar(pag, 200);
    ok(`${e} la ayuda "?" abre "Cómo funcionan los alumnos" con Fijo, Esporádico y Cerrar un lugar (en Nueva clase sin Falta)`, /Cómo funcionan los alumnos/.test(await pag.locator('.ayuda-m').innerText()) && /Fijo/.test(await pag.locator('.ayuda-m').innerText()) && /Esporádico/.test(await pag.locator('.ayuda-m').innerText()) && /Cerrar un lugar/.test(await pag.locator('.ayuda-m').innerText()) && !/Falta/.test(await pag.locator('.ayuda-m').innerText()));
    await foto(pag, `${e}-4-ayuda`);
    await pag.keyboard.press('Escape');
    await esperar(pag, 150);
    ok(`${e} Escape cierra la ayuda sin cerrar la ventana y sin perder lo cargado`, (await pag.locator('.ayuda-m').count()) === 0 && (await pag.locator('#dlg[open]').count()) === 1 && (await pag.inputValue('input[name=al0]')) === 'Luis Díaz');
    await pag.click('[data-x=ayuda]');
    await esperar(pag, 150);
    await pag.click('.ayuda-m .ic[data-x=ayudaCerrar]');
    await esperar(pag, 150);
    ok(`${e} la cruz de la ayuda la cierra y conserva el alumno`, (await pag.locator('.ayuda-m').count()) === 0 && (await pag.inputValue('input[name=al0]')) === 'Luis Díaz');
    /* --- nota --- */
    ok(`${e} sin notas hay un botón "Agregar nota" y no el recuadro`, (await pag.locator('textarea[name=notas]').count()) === 0 && (await pag.locator('[data-x=addNota]').count()) === 1);
    await pag.click('[data-x=addNota]');
    await esperar(pag, 150);
    ok(`${e} "Agregar nota" muestra el recuadro con el cursor adentro y conserva el alumno`, (await pag.locator('textarea[name=notas]').count()) === 1 && (await pag.evaluate(() => document.activeElement.name)) === 'notas' && (await pag.inputValue('input[name=al0]')) === 'Luis Díaz');
    await foto(pag, `${e}-2-con-2-alumnos`);
    ok(`${e} sin errores de JS (Nueva clase)`, errores.length === 0, errores);
    await contexto.close();
  }

  /* ---------- encabezado y botón fijos (celular 390 y 360) ---------- */
  for (const [ancho, alto] of [[390, 844], [360, 640]]) {
    const { contexto, pag } = await abrir(navegador, { ancho, alto });
    await nuevaClase(pag);
    await pag.click('[data-x=addNota]');
    await pag.evaluate(() => { const d = document.querySelector('#dlg'); d.scrollTop = d.scrollHeight; });
    await esperar(pag, 400);
    const r = await pag.evaluate(() => {
      const h = document.querySelector('#df > header').getBoundingClientRect(), p = document.querySelector('#df footer').getBoundingClientRect(), d = document.querySelector('#dlg').getBoundingClientRect(), b = document.querySelector('#df [data-guardar]').getBoundingClientRect();
      return { hTop: Math.round(h.top - d.top), pBottom: Math.round(d.bottom - p.bottom), boton: [Math.round(b.left - d.left), Math.round(d.right - b.right)], dlgScroll: document.querySelector('#dlg').scrollTop, chico: document.querySelector('#df > header').classList.contains('chico') };
    });
    ok(`${ancho} px: con el formulario desplazado (${r.dlgScroll} px) el encabezado y "Crear clase" siguen a la vista`, r.dlgScroll > 0 && r.hTop <= 2 && r.pBottom <= 2, r);
    ok(`${ancho} px: "Crear clase" a todo el ancho en el celular y el encabezado se achica al desplazarse`, r.boton[0] < 24 && r.boton[1] < 24 && r.chico, r);
    await foto(pag, `cel${ancho}-5-desplazada`);
    await contexto.close();
  }
  /* compu: botón abajo a la derecha */
  {
    const { contexto, pag } = await abrir(navegador);
    await nuevaClase(pag);
    const r = await pag.evaluate(() => { const b = document.querySelector('#df [data-guardar]').getBoundingClientRect(), d = document.querySelector('#dlg').getBoundingClientRect(); return { derecha: d.right - b.right, ancho: b.width, izq: b.left - d.left }; });
    ok('compu: "Crear clase" abajo a la derecha (no a todo el ancho)', r.derecha < 40 && r.izq > 200 && r.ancho < 300, r);
    await contexto.close();
  }

  /* ---------- sin alumnos: pregunta, no obliga ---------- */
  {
    const { contexto, pag, errores } = await abrir(navegador);
    await nuevaClase(pag);
    await pag.click('#df [data-guardar]');
    await esperar(pag, 300);
    ok('sin alumnos: "Crear clase" pregunta "Todavía no cargaste alumnos" con "Guardar igual" y "Agregar alumnos"', /Todavía no cargaste alumnos/.test(await pag.locator('.salida').innerText()) && /¿Querés guardar el turno igual\?/.test(await pag.locator('.salida').innerText()) && (await pag.locator('.salida [data-x=vacioGuardar]').count()) === 1 && (await pag.locator('.salida [data-x=vacioAgregar]').count()) === 1);
    await foto(pag, 'compu-6-aviso-sin-alumnos');
    await pag.click('.salida [data-x=vacioAgregar]');
    await esperar(pag, 400);
    ok('sin alumnos: "Agregar alumnos" vuelve y abre el buscador', (await pag.locator('.salida').count()) === 0 && (await pag.locator('#aluQ').count()) === 1);
    await pag.click('[data-x=cerrarBusq]');
    await esperar(pag, 300);
    const total = async () => Object.keys((await db(pag, 'agendas/i1')).clases).length + Object.keys((await db(pag, 'agendas/i2')).clases).length;
    const antes = await total();
    await pag.click('#df [data-guardar]');
    await esperar(pag, 200);
    await pag.click('.salida [data-x=vacioGuardar]');
    await esperar(pag, 1500);
    const despues = { clases: { ...(await db(pag, 'agendas/i1')).clases, ...(await db(pag, 'agendas/i2')).clases } };
    const nueva = Object.values(despues.clases).find(c => !c.alumnos.length && c.desde === '2026-12-03' && c.notas === '');
    ok('sin alumnos: "Guardar igual" crea el turno vacío (cupo 4, sin alumnos) y cierra la ventana', Object.keys(despues.clases).length === antes + 1 && !!nueva && nueva.cupo === 4 && (await pag.locator('#dlg[open]').count()) === 0, [Object.keys(despues.clases).length, antes, nueva, await pag.locator('#dlg[open]').count()]);
    ok('sin alumnos: sin errores de JS', errores.length === 0, errores);
    await contexto.close();
  }
  /* con un alumno guarda directo, sin preguntar */
  {
    const { contexto, pag } = await abrir(navegador);
    await nuevaClase(pag);
    await pag.click('.al-vacio .al-agregar >> nth=0');
    await esperar(pag, 300);
    await pag.fill('#aluQ', 'Pérez');
    await pag.click('.al-res button >> nth=0');
    await esperar(pag, 200);
    await pag.click('#df [data-guardar]');
    await esperar(pag, 700);
    ok('con un alumno cargado, "Crear clase" guarda directo sin preguntar', (await pag.locator('.salida').count()) === 0 && (await pag.locator('#dlg[open]').count()) === 0);
    await contexto.close();
  }

  /* ---------- Editar clase ---------- */
  {
    const { contexto, pag, errores } = await abrir(navegador);
    await pag.click('.chip[data-c="kn"][data-d="2026-12-03"]', { position: { x: 12, y: 12 } });
    await esperar(pag, 300);
    await pag.click('[data-x=editar]');
    await esperar(pag, 500);
    ok('Editar: la clase con notas muestra el recuadro directo, con su texto', (await pag.inputValue('textarea[name=notas]')) === 'Nota vieja');
    ok('Editar: "Eliminar turno" y "Dar de baja" van al final del formulario, no en la barra fija; la barra dice "Guardar" y está apagada', (await pag.locator('#df footer [data-x=del]').count()) === 0 && (await pag.locator('.acc-fin [data-x=del]').count()) === 1 && (await pag.locator('.acc-fin [data-x=fin]').count()) === 1 && (await pag.locator('#df [data-guardar]').innerText()).toLowerCase() === 'guardar' && (await pag.locator('#df [data-guardar]').isDisabled()), [await pag.locator('#df footer [data-x=del]').count(), await pag.locator('.acc-fin [data-x=del]').count(), await pag.locator('.acc-fin [data-x=fin]').count(), await pag.locator('#df [data-guardar]').innerText(), await pag.locator('#df [data-guardar]').isDisabled()]);
    await foto(pag, 'compu-7-editar');
    await pag.click('.slot.lleno [data-x=star]');
    await esperar(pag, 200);
    ok('Editar: tocar "se repite" prende Guardar', await pag.locator('#df [data-guardar]').isEnabled());
    await pag.click('#df [data-guardar]');
    await esperar(pag, 700);
    ok('Editar: guardar sin tocar las notas no las pierde', (await db(pag, 'agendas/i1')).clases.kn.notas === 'Nota vieja');
    /* clase sin notas: abre sin recuadro, guardar no inventa notas y el botón es "Agregar nota" */
    await pag.click('.chip[data-c="c1"][data-d="2026-12-03"]', { position: { x: 12, y: 12 } });
    await esperar(pag, 300);
    await pag.click('[data-x=editar]');
    await esperar(pag, 500);
    ok('Editar: sin notas sigue el botón "Agregar nota"', (await pag.locator('textarea[name=notas]').count()) === 0);
    await pag.click('.slot.lleno [data-x=star] >> nth=0');
    await esperar(pag, 150);
    await pag.click('#df [data-guardar]');
    await esperar(pag, 700);
    ok('Editar: una clase sin notas sigue sin notas al guardar', (await db(pag, 'agendas/i1')).clases.c1.notas === '');
    /* sacar al último alumno de una clase con uno pregunta */
    await pag.click('.chip[data-c="kn"][data-d="2026-12-03"]', { position: { x: 12, y: 12 } });
    await esperar(pag, 300);
    await pag.click('[data-x=editar]');
    await esperar(pag, 500);
    await pag.click('.slot.lleno .al-q');
    await esperar(pag, 150);
    await pag.click('#df [data-guardar]');
    await esperar(pag, 300);
    ok('Editar: sacar al último alumno y guardar pregunta "Todavía no cargaste alumnos"', /Todavía no cargaste alumnos/.test(await pag.locator('.salida').innerText()));
    ok('Editar: sin errores de JS', errores.length === 0, errores);
    await contexto.close();
  }

  /* ---------- animaciones ---------- */
  for (const reducir of [false, true]) {
    const { contexto, pag, errores } = await abrir(navegador, { reducir });
    await nuevaClase(pag);
    const animaciones = () => pag.evaluate(() => document.getAnimations().filter(a => a.effect && a.effect.target && a.effect.target.closest && a.effect.target.closest('#df') && a.playState === 'running').length);
    await pag.evaluate(() => window.__ini = 1);
    await pag.locator('.nc .chips.dias .chip[data-x=dia]:not(.on)').first().click();
    const n1 = await animaciones();
    await esperar(pag, 500);
    await pag.click('[data-x=hora][data-p="1"]');
    const n2 = await animaciones();
    const fantasma = await pag.locator('.rueda-fantasma').count();
    const titulo = await pag.locator('#tituloClase').innerText();
    await esperar(pag, 500);
    if (!reducir) ok('animación: al cambiar de día se desliza la burbuja (hay animaciones en marcha)', n1 > 0, n1);
    else ok('menos animaciones: al cambiar de día no se mueve nada', n1 === 0, n1);
    if (!reducir) ok('animación: al cambiar la hora suben los números (hora, "Termina" y título) y sale el viejo', n2 >= 3 && fantasma >= 1, [n2, fantasma]);
    else ok('menos animaciones: al cambiar la hora no se mueve nada ni queda número viejo', n2 === 0 && fantasma === 0, [n2, fantasma]);
    ok(`${reducir ? 'menos animaciones' : 'animación'}: el título sigue diciendo día y hora (${titulo.replace(/\s+/g, ' ')})`, /, \d\d:\d\d/.test(titulo), titulo);
    ok('sin errores de JS (animaciones)', errores.length === 0, errores);
    await contexto.close();
  }
  /* ---------- punto 23: hora lejana en "Empieza" ---------- */
  for (const [ancho, alto, e] of [[1440, 900, 'compu'], [390, 844, 'cel390']]) {
    const { contexto, pag, errores } = await abrir(navegador, { ancho, alto });
    await nuevaClase(pag);
    ok(`${e} la hora se ve tocable: píldora gris, sin ícono y con cursor de mano`, (await pag.locator('.nc-hora-btn svg').count()) === 0 && (await pag.locator('.nc-hora-btn').evaluate(b => getComputedStyle(b).backgroundColor)) === 'rgb(46, 50, 41)' && (await pag.locator('.nc-hora-btn').evaluate(b => getComputedStyle(b).cursor)) === 'pointer');
    await pag.click('.nc-hora-btn');
    await esperar(pag, 300);
    ok(`${e} tocar la hora abre la lista (${ancho < 900 ? 'hoja' : 'panel'}) con 07:00 elegida`, (await pag.locator(`.sel-caja.${ancho < 900 ? 'sel-celu' : 'sel-compu'} .sel-op.on`).innerText()).trim() === '07:00');
    await foto(pag, `${e}-8-lista-hora`);
    await pag.click('.sel-op:has-text("18:00")');
    await esperar(pag, 500);
    ok(`${e} elegir 18:00 de un toque: cierra la lista y cambia hora, "Termina" y título`, (await pag.locator('.sel-caja').count()) === 0 && (await pag.inputValue('select[name=hora]')) === '18:00' && /19:00/.test(await pag.locator('.n-fin').innerText()) && /18:00/.test(await pag.locator('#tituloClase').innerText()));
    await pag.focus('.nc-hora-btn');
    await pag.keyboard.press('Enter');
    await esperar(pag, 250);
    await pag.keyboard.press('ArrowDown');
    await pag.keyboard.press('Enter');
    await esperar(pag, 500);
    ok(`${e} con teclado: Enter abre, flecha abajo y Enter eligen (18:30)`, (await pag.inputValue('select[name=hora]')) === '18:30', await pag.inputValue('select[name=hora]'));
    const caja = await pag.locator('[data-x=hora][data-p="-1"]').boundingBox();
    await pag.mouse.move(caja.x + caja.width / 2, caja.y + caja.height / 2);
    await pag.mouse.down();
    await esperar(pag, 1800);
    await pag.mouse.up();
    await esperar(pag, 300);
    const h = await pag.inputValue('select[name=hora]');
    ok(`${e} mantener apretado − repite y acelera (de 18:30 baja más de 3 pasos) y el soltar no suma otro toque`, h < '17:00', h);
    ok(`${e} sin errores de JS (lista de hora)`, errores.length === 0, errores);
    await contexto.close();
  }
  /* Instructor: la lista solo ofrece las horas de sus horarios */
  {
    const { contexto, pag } = await abrir(navegador, { rol: 'inst' });
    await nuevaClase(pag);
    await pag.click('.nc-hora-btn');
    await esperar(pag, 300);
    const horas = await pag.locator('.sel-op').allInnerTexts();
    const permitidas = await pag.locator('select[name=hora] option').allInnerTexts();
    ok('Instructor: la lista de la hora ofrece solo las horas de sus horarios', horas.length > 0 && horas.map(x => x.trim()).join() === permitidas.map(x => x.trim()).join(), [horas, permitidas]);
    await contexto.close();
  }
  await navegador.close();
  console.log(`\n${total - fallos}/${total} OK${fallos ? ', ' + fallos + ' FAIL' : ''}`);
  process.exit(fallos ? 1 : 0);
})();
