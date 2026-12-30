/* Pruebas de la pantalla Ajustes 2.0 (C3). Uso:
   node tests/ajustes-2-0.js <carpeta-con-index.html> [carpeta-capturas] [--base <carpeta-de-la-version-anterior>]
   Hace falta Node y Playwright (ver tests/LEEME.md). Firebase va simulado con tests/mock-reg.js.
   Chequeos: 1 temas y roles, 2 celular (lista y panel) y compu (columna y panel), 3 el acento cambia al instante,
   4 guardar acento y secundario, 5 sin dato usa los de CM (y con dato, al abrir), 6 color ilegible o mal escrito,
   7 Guardar apagado sin cambios y pregunta al salir, 8 Precios, 9 Comisiones, 10 franja nueva en Equipo,
   11 Categorías, 12 el respaldo incluye los colores, 13 sin barra horizontal; más Sedes, Cancelaciones, sin conexión
   y la vista previa "Así va a quedar".
   Con --base, las escrituras de Precios, Comisiones, Sedes, Cancelaciones y Equipo se comparan con las que hace la
   versión anterior (la 1.5.0 o la C2): tienen que ser iguales. */
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');
const args = process.argv.slice(2);
const tomar = nombre => {
   const i = args.indexOf(nombre);
   if (i < 0) return null;
   const valor = args[i + 1];
   args.splice(i, 2);
   return valor;
};
const BASE = tomar('--base');
const CARPETA = args[0];
const CAPTURAS = args[1] || null;
if (!CARPETA) {
   console.log('Uso: node tests/ajustes-2-0.js <carpeta-con-index.html> [carpeta-capturas] [--base <carpeta>]');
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

/* abre la app: rol 'editor' (pablo@x.com), 'inst' (inst@x.com) o null (sin sesión); extra = JS que se suma al
   simulador (por ejemplo para dejar colores ya guardados) */
async function abrir(navegador, carpeta, { rol = 'editor', ancho = 1440, alto = 900, extra = '', hash = 'ajustes' } = {}) {
   const celular = ancho < 900;
   const contexto = await navegador.newContext({
      viewport: { width: ancho, height: alto },
      isMobile: celular,
      hasTouch: celular,
      acceptDownloads: true,
      timezoneId: 'America/Argentina/Buenos_Aires'
   });
   contexto.setDefaultTimeout(4000);
   const correo = { editor: 'pablo@x.com', inst: 'inst@x.com' }[rol] || null;
   await contexto.addInitScript(mail => {
      if (sessionStorage.getItem('init')) return;
      sessionStorage.setItem('init', '1');
      if (mail) localStorage.setItem('mockEmail', mail);
   }, correo);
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
         return pedido.fulfill({ body: fs.readFileSync(path.join(carpeta, archivo)), contentType: MIME[path.extname(archivo)] || 'text/plain' });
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
const esperar = (pag, ms = 350) => pag.waitForTimeout(ms);
const db = (pag, ruta) => pag.evaluate(r => (window.__DB[r] === undefined ? null : JSON.parse(JSON.stringify(window.__DB[r]))), ruta);
const variable = (pag, nombre) => pag.evaluate(n => getComputedStyle(document.documentElement).getPropertyValue(n).trim(), nombre);
const sinBarra = pag => pag.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1);
const visible = (pag, selector) => pag.evaluate(s => { const e = document.querySelector(s); return !!e && e.offsetParent !== null; }, selector);
/* abre un tema: en la versión nueva toca su fila; en la anterior (todo en una página) no hace falta */
async function tema(pag, id) {
   if (await pag.locator('[data-a=tema]').count()) {
      await pag.click(`[data-a=tema][data-t=${id}]`);
      await esperar(pag);
   }
}
const textoMain = pag => pag.evaluate(() => document.querySelector('#main').innerText);

/* ----- lo que hace cada tema (se repite igual contra --base para comparar lo que se escribe en Firebase) ----- */
const PASOS = {
   async precios(pag) {
      await tema(pag, 'precios');
      await pag.click('[data-a=addTramo][data-s=s1]');
      const campos = pag.locator('#prCard .prs[data-s=s1] .pp');
      for (const [i, v] of ['1000', '900', '800', '700'].entries()) await campos.nth(i).fill(v);
      await pag.click('[data-a=savePrecios]');
      await esperar(pag, 500);
      return db(pag, 'config/main').then(c => c.precios);
   },
   async comisiones(pag) {
      await tema(pag, 'comisiones');
      await pag.click('[data-a=addTramoCancha][data-s=s1]');
      await pag.locator('#caCard .prs[data-s=s1] .cc').first().fill('5000');
      await pag.locator('#caCard .prs[data-s=s1] .ca-co').fill('15');
      await pag.locator('#caCard .ca-ay').fill('30');
      await pag.click('[data-a=saveCanchas]');
      await esperar(pag, 500);
      return db(pag, 'privado/main');
   },
   async sedes(pag) {
      await tema(pag, 'sedes');
      await pag.click('[data-a=addSede]');
      const filas = pag.locator('#sR .row.sede');
      await filas.last().locator('.sn').fill('Sede nueva');
      await filas.last().locator('.sc').fill('3');
      await pag.click('[data-a=saveSedes]');
      await esperar(pag, 500);
      return db(pag, 'config/main').then(c => c.sedes.map(s => ({ nombre: s.nombre, n: s.n })));
   },
   async cancelaciones(pag) {
      await tema(pag, 'cancelaciones');
      await pag.selectOption('#cH', 'h24');
      await pag.fill('#cP', 'Texto de prueba');
      await pag.click('[data-a=saveCanc]');
      await esperar(pag, 500);
      return db(pag, 'config/main').then(c => ({ cancel: c.cancel, politica: c.politica }));
   },
   async equipo(pag) {
      await tema(pag, 'equipo');
      await pag.click('[data-a=toggleInst][data-id=i2]');
      await esperar(pag);
      await pag.click('[data-a=frAdd][data-d="0"]');
      await esperar(pag);
      await pag.click('[data-a=frOk]');
      await esperar(pag);
      await pag.click('[data-a=savePerfil]');
      await esperar(pag, 500);
      return db(pag, 'instructores/i2').then(i => i.franjas);
   }
};
const guardar = async (pag, carpeta) => {
   const salida = {};
   for (const id of Object.keys(PASOS)) {
      const { contexto, pag: p, errores } = await abrir(await navegador(), carpeta, { ancho: 1440 });
      try {
         salida[id] = await PASOS[id](p);
      } catch (e) {
         salida[id] = 'ERROR ' + String(e.message).split('\n')[0];
      }
      if (errores.length) salida[id + '-errores'] = errores;
      await contexto.close();
   }
   return salida;
};
let navegadorUnico;
const navegador = async () => (navegadorUnico ||= await chromium.launch());

(async () => {
   const nav = await navegador();

   /* 1 · temas y roles */
   {
      const { contexto, pag, errores } = await abrir(nav, CARPETA, { ancho: 1440 });
      const nombres = await pag.locator('.aj-tema b').allTextContents();
      ok('1 el Editor ve los 8 temas en orden', nombres.join('|') === 'Academia|Sedes|Precios|Cancelaciones|Comisiones|Categorías|Equipo|Respaldo', nombres);
      const resumenes = await pag.locator('.aj-tema .sub').allInnerTexts();
      ok('1 cada tema tiene un resumen corto en gris', resumenes.length === 8 && resumenes.every(t => t.trim().length > 3), resumenes);
      ok('1 sin errores en la consola', errores.length === 0, errores);
      const t = await textoMain(pag);
      ok('1 no hay Feriados, pedidos de acceso ni Roles', !/Feriados|Pedir acceso|Para revisar|Secretar/i.test(t), t.slice(0, 200));
      await foto(pag, 'ajustes-1440-academia');
      await contexto.close();
      const i = await abrir(nav, CARPETA, { rol: 'inst', ancho: 1440 });
      ok('1 un Instructor no ve Ajustes (ni la lista de temas)', (await i.pag.locator('.aj-tema').count()) === 0 && !/Ajustes/.test(await i.pag.locator('#main h1').innerText().catch(() => '')), await i.pag.locator('#main h1').innerText().catch(() => ''));
      await i.contexto.close();
   }

   /* 2 · celular y compu */
   {
      const cel = await abrir(nav, CARPETA, { ancho: 390, alto: 800 });
      ok('2 celular: se ve la lista y no el panel', (await visible(cel.pag, '.aj-lista')) && !(await visible(cel.pag, '.aj-panel')));
      await foto(cel.pag, 'ajustes-390-lista');
      await cel.pag.click('[data-a=tema][data-t=sedes]');
      await esperar(cel.pag);
      ok('2 celular: al tocar un tema se abre el panel a pantalla completa con "Volver"', (await visible(cel.pag, '.aj-panel')) && !(await visible(cel.pag, '.aj-lista')) && (await visible(cel.pag, '.aj-volver')));
      await foto(cel.pag, 'ajustes-390-sedes');
      await cel.pag.click('[data-a=volver]');
      await esperar(cel.pag);
      ok('2 celular: "Volver" vuelve a la lista', (await visible(cel.pag, '.aj-lista')) && !(await visible(cel.pag, '.aj-panel')));
      await cel.contexto.close();
      const pc = await abrir(nav, CARPETA, { ancho: 1440 });
      const caja = await pc.pag.evaluate(() => { const a = document.querySelector('.aj-lista').getBoundingClientRect(), b = document.querySelector('.aj-panel').getBoundingClientRect(); return { listaX: a.x, panelX: b.x, mismaFila: Math.abs(a.y - b.y) < 80 }; });
      ok('2 compu: la lista a la izquierda y el panel a la derecha, sin "Volver"', caja.panelX > caja.listaX + 200 && caja.mismaFila && !(await visible(pc.pag, '.aj-volver')), caja);
      await pc.pag.click('[data-a=tema][data-t=sedes]');
      await esperar(pc.pag);
      await pc.pag.click('[data-a=tema][data-t=precios]');
      await esperar(pc.pag);
      await pc.pag.click('[data-a=tema][data-t=academia]');
      await esperar(pc.pag);
      await pc.pag.evaluate(() => (location.hash = 'semana'));
      await esperar(pc.pag);
      await pc.pag.evaluate(() => (location.hash = 'ajustes'));
      await esperar(pc.pag);
      ok('2 compu: recuerda el último tema abierto', (await pc.pag.locator('.aj-tema.on b').textContent()) === 'Academia');
      await pc.contexto.close();
   }

   /* 3 y 4 · el acento cambia al instante y se guarda */
   {
      const { contexto, pag, errores } = await abrir(nav, CARPETA, { ancho: 1440 });
      ok('3 antes de elegir, el acento es el de CM (#C1F802)', (await variable(pag, '--acento')).toUpperCase() === '#C1F802', await variable(pag, '--acento'));
      await pag.fill('#aAcH', '#FF7A1A');
      await esperar(pag, 150);
      ok('3 al escribir el acento, --acento cambia en toda la app al instante', (await variable(pag, '--acento')).toUpperCase() === '#FF7A1A', await variable(pag, '--acento'));
      const fondoBola = await pag.evaluate(() => getComputedStyle(document.querySelector('#ajMuestra .aj-bola')).backgroundImage);
      ok('3 la vista previa "Así va a quedar" toma el color nuevo', /255, 122, 26/.test(fondoBola), fondoBola);
      await pag.click('[data-a=combo][data-i="3"]');
      await esperar(pag, 150);
      ok('3 una combinación lista cambia los dos colores', (await variable(pag, '--acento')).toUpperCase() === '#2E5BFF' && (await variable(pag, '--secundario')).toUpperCase() === '#1E2A44', [await variable(pag, '--acento'), await variable(pag, '--secundario')]);
      await foto(pag, 'ajustes-1440-colores-pario');
      await pag.fill('#aSeH', '#1B2A4A');
      await pag.fill('#aAcH', '#FF7A1A');
      await pag.click('[data-a=saveAcad]');
      await esperar(pag, 600);
      const cfg = await db(pag, 'config/main');
      ok('4 guardar escribe acento y secundario en config/main', cfg.acento === '#FF7A1A' && cfg.secundario === '#1B2A4A', { acento: cfg.acento, secundario: cfg.secundario });
      ok('4 después de guardar la app sigue con el color nuevo', (await variable(pag, '--acento')).toUpperCase() === '#FF7A1A');
      await pag.evaluate(() => (location.hash = 'semana'));
      await esperar(pag);
      ok('4 en otra pantalla también (y el ícono de la pestaña lo toma)', (await variable(pag, '--acento')).toUpperCase() === '#FF7A1A' && /FF7A1A/i.test(decodeURIComponent((await pag.getAttribute('link[rel=icon]', 'href')) || '')), await pag.getAttribute('link[rel=icon]', 'href'));
      ok('4 sin errores en la consola', errores.length === 0, errores);
      await contexto.close();
   }
   {
      const extra = "DB['config/main'].acento='#2E5BFF';DB['config/main'].secundario='#1E2A44';";
      const e = await abrir(nav, CARPETA, { ancho: 1440, extra, hash: 'semana' });
      ok('5 con colores guardados, al abrir la app se aplican (Editor)', (await variable(e.pag, '--acento')).toUpperCase() === '#2E5BFF', await variable(e.pag, '--acento'));
      await e.contexto.close();
      const a = await abrir(nav, CARPETA, { rol: null, ancho: 390, extra, hash: '' });
      ok('5 y también para quien no entró (alumno)', (await variable(a.pag, '--acento')).toUpperCase() === '#2E5BFF', await variable(a.pag, '--acento'));
      await a.contexto.close();
      const s = await abrir(nav, CARPETA, { ancho: 1440, hash: 'semana' });
      ok('5 sin colores guardados usa los de CM', (await variable(s.pag, '--acento')).toUpperCase() === '#C1F802' && (await variable(s.pag, '--secundario')).toUpperCase() === '#076653');
      await s.contexto.close();
   }

   /* 6 · color ilegible o mal escrito */
   {
      const { contexto, pag } = await abrir(nav, CARPETA, { ancho: 1440 });
      await pag.fill('#aAcH', '#101010');
      await esperar(pag, 150);
      const aviso = await pag.locator('#ajColAviso');
      ok('6 un acento casi igual al fondo avisa que se lee mal', (await aviso.isVisible()) && /casi no se distingue/.test(await aviso.innerText()), await aviso.innerText());
      await pag.fill('#aAcH', '#12');
      await esperar(pag, 150);
      ok('6 un código mal escrito lo marca y avisa', (await pag.locator('#aAcH').evaluate(e => e.closest('.campo').classList.contains('campo-error'))) && /#RRGGBB/.test(await aviso.innerText()));
      await pag.click('[data-a=saveAcad]');
      await esperar(pag, 400);
      const cfg = await db(pag, 'config/main');
      ok('6 con un código mal escrito no guarda nada', !('acento' in cfg), cfg);
      await pag.click('[data-a=deshacerColores]');
      await esperar(pag, 150);
      ok('6 "Deshacer los colores" vuelve a los guardados', (await pag.inputValue('#aAcH')).toUpperCase() === '#C1F802' && (await variable(pag, '--acento')).toUpperCase() === '#C1F802');
      await contexto.close();
   }

   /* 7 · Guardar apagado y pregunta al salir */
   {
      const { contexto, pag } = await abrir(nav, CARPETA, { ancho: 1440 });
      ok('7 Guardar está apagado si no hay cambios', await pag.locator('[data-a=saveAcad]').isDisabled());
      await pag.fill('#aN', 'CM Centro');
      ok('7 al cambiar algo se prende', !(await pag.locator('[data-a=saveAcad]').isDisabled()));
      await pag.fill('#aAcH', '#FF7A1A');
      await pag.locator('a[data-tab=semana]:visible').first().click();
      await esperar(pag);
      const dialogo = pag.locator('#ajPregunta');
      ok('7 al salir con cambios pregunta "¿Guardar los cambios?" con las 3 opciones', (await dialogo.isVisible()) && /¿Guardar los cambios\?/i.test(await dialogo.innerText()) && (await dialogo.locator('[data-q]').count()) === 3, await dialogo.innerText().catch(() => ''));
      await foto(pag, 'ajustes-1440-pregunta');
      await dialogo.locator('[data-q=seguir]').click();
      await esperar(pag);
      ok('7 "Seguir editando" se queda en Ajustes con lo escrito', (await pag.evaluate(() => location.hash)) === '#ajustes' && (await pag.inputValue('#aN')) === 'CM Centro');
      await pag.click('[data-a=tema][data-t=sedes]');
      await esperar(pag);
      ok('7 cambiar de tema con cambios también pregunta', await dialogo.isVisible());
      await dialogo.locator('[data-q=descartar]').click();
      await esperar(pag);
      ok('7 "Descartar" cambia de tema y vuelve a los colores guardados', (await pag.locator('.aj-tema.on b').textContent()) === 'Sedes' && (await variable(pag, '--acento')).toUpperCase() === '#C1F802');
      await pag.click('[data-a=tema][data-t=academia]');
      await esperar(pag);
      await pag.fill('#aN', 'CM Nuevo');
      await pag.locator('a[data-tab=semana]:visible').first().click();
      await esperar(pag);
      await dialogo.locator('[data-q=guardar]').click();
      await esperar(pag, 900);
      const cfg = await db(pag, 'config/main');
      ok('7 "Guardar" guarda y después sale', cfg.academia === 'CM Nuevo' && (await pag.evaluate(() => location.hash)) === '#semana', { academia: cfg.academia, hash: await pag.evaluate(() => location.hash) });
      await contexto.close();
   }

   /* sin conexión */
   {
      const { contexto, pag } = await abrir(nav, CARPETA, { ancho: 390, alto: 800 });
      await pag.click('[data-a=tema][data-t=sedes]');
      await pag.fill('#sR .sn >> nth=0', 'Otra');
      ok('off: con cambios y con conexión, Guardar está prendido', !(await pag.locator('[data-a=saveSedes]').isDisabled()));
      await contexto.setOffline(true);
      await pag.evaluate(() => dispatchEvent(new Event('offline')));
      await esperar(pag, 200);
      ok('off: sin conexión Guardar se apaga y avisa', (await pag.locator('[data-a=saveSedes]').isDisabled()) && /Sin conexión/.test(await pag.locator('#ajHint').innerText()), await pag.locator('#ajHint').innerText());
      await contexto.setOffline(false);
      await pag.evaluate(() => dispatchEvent(new Event('online')));
      await esperar(pag, 200);
      ok('off: al volver la conexión se prende de nuevo', !(await pag.locator('[data-a=saveSedes]').isDisabled()));
      await contexto.close();
   }

   /* 8 a 10 y Sedes, Cancelaciones · lo que se escribe en Firebase, igual que la versión anterior */
   {
      const nueva = await guardar(null, CARPETA);
      const campos = {
         precios: '8 Precios guarda la lista nueva',
         comisiones: '9 Comisiones guarda privado/main',
         equipo: '10 una franja nueva en Equipo se guarda',
         sedes: 'Sedes guarda igual',
         cancelaciones: 'Cancelaciones guarda igual'
      };
      const hay = [];
      for (const [k, nombre] of Object.entries(campos)) {
         const v = nueva[k];
         ok(nombre, v && typeof v !== 'string' && !(Array.isArray(v) && !v.length), v);
         hay.push(k);
      }
      ok('8 la lista de Precios tiene el tramo de s1 con los 4 precios', JSON.stringify(nueva.precios?.[0]?.sedes?.s1?.[0]?.p) === '[1000,900,800,700]', nueva.precios);
      ok('9 Comisiones tiene el costo, el 15 % de la sede y el 30 % del ayudante', nueva.comisiones?.canchas?.[0]?.ayudante === 30 && nueva.comisiones?.canchas?.[0]?.comisiones?.s1 === 15 && nueva.comisiones?.canchas?.[0]?.sedes?.s1?.[0]?.c === 5000, nueva.comisiones);
      ok('10 la franja nueva de Martín es el lunes', (nueva.equipo || []).some(f => f.dia === 0), nueva.equipo);
      if (BASE) {
         const vieja = await guardar(null, BASE);
         for (const k of hay) ok(`igual que la versión anterior: ${k}`, JSON.stringify(nueva[k]) === JSON.stringify(vieja[k]), { nueva: nueva[k], vieja: vieja[k] });
      }
   }

   /* 11 · Categorías */
   {
      const { contexto, pag } = await abrir(nav, CARPETA, { ancho: 1440 });
      await tema(pag, 'categorias');
      const t = await textoMain(pag);
      ok('11 Categorías explica cómo cuentan las damas', /las damas cuentan una categoría más abajo: una 5\.ª como 6\.ª, con tope en Inicial/.test(t), t.slice(0, 300));
      await pag.locator('#kR .row.cat').first().locator('.sw-o').nth(3).click();
      await pag.click('[data-a=saveCats]');
      await esperar(pag, 500);
      ok('11 tocar un color de categoría y guardar escribe catColors', Object.keys((await db(pag, 'config/main')).catColors).length === 9);
      await contexto.close();
   }

   /* 12 · respaldo con los colores */
   {
      const extra = "DB['config/main'].acento='#FF7A1A';DB['config/main'].secundario='#1B2A4A';";
      const { contexto, pag } = await abrir(nav, CARPETA, { ancho: 1440, extra });
      await tema(pag, 'respaldo');
      const [descarga] = await Promise.all([pag.waitForEvent('download'), pag.click('[data-a=exportar]')]);
      const json = JSON.parse(fs.readFileSync(await descarga.path(), 'utf8'));
      ok('12 el respaldo incluye acento y secundario', json.config.main.acento === '#FF7A1A' && json.config.main.secundario === '#1B2A4A', json.config.main);
      await contexto.close();
   }

   /* 13 · sin barra horizontal */
   for (const ancho of [360, 390, 1024, 1440]) {
      const { contexto, pag } = await abrir(nav, CARPETA, { ancho, alto: 800 });
      let bien = true;
      const mal = [];
      for (const id of ['academia', 'sedes', 'precios', 'cancelaciones', 'comisiones', 'categorias', 'equipo', 'respaldo']) {
         await pag.click(`[data-a=tema][data-t=${id}]`);
         await esperar(pag, 200);
         if (id === 'equipo') {
            await pag.click('[data-a=toggleInst][data-id=i1]');
            await esperar(pag, 200);
         }
         if (!(await sinBarra(pag))) {
            bien = false;
            mal.push(id);
         }
         if (id === 'academia' || id === 'precios' || id === 'equipo') await foto(pag, `ajustes-${ancho}-${id}`);
         if (ancho < 900) {
            await pag.click('[data-a=volver]').catch(() => {});
            await esperar(pag, 150);
         }
      }
      ok(`13 ${ancho} px: ningún tema tiene barra horizontal`, bien, mal);
      await contexto.close();
   }

   console.log(`\n${total - fallos}/${total} OK`);
   await nav.close();
   process.exit(fallos ? 1 : 0);
})();
