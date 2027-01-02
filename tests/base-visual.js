/* Pruebas de la base visual 2.0 (etapa C0). Uso:
   node tests/base-visual.js <carpeta-con-index.html> [carpeta-capturas]
   Hace falta Node y Playwright (ver tests/LEEME.md). Firebase va simulado con tests/mock-reg.js.
   Chequeos: 1 el muestrario abre sin errores, 2 la cuenta de colores por academia, 3 contrastes, 4 sin barra horizontal a 360 px,
   5 sin movimiento si se pide "reducir movimiento", 6 sin colores sueltos en el CSS, 7 ningún texto menor a 12 px,
   8 aviso de sin conexión, 9 fuentes nuevas, 10 "Cargando agenda…" mientras carga; más Cobros, el diálogo y Mis horarios. */
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');
const args = process.argv.slice(2);
const CARPETA = args[0];
const CAPTURAS = args[1] || null;
if (!CARPETA) {
  console.log('Uso: node tests/base-visual.js <carpeta-con-index.html> [carpeta-capturas]');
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
const leer = archivo => fs.readFileSync(path.join(CARPETA, archivo), 'utf8');

/* abre una página con Firebase simulado. demoraConfig = milisegundos que tarda config.js (para ver la app "cargando") */
async function abrir(navegador, { ancho = 1280, celular = false, correo = null, movimiento = 'no-preference', pagina = 'index.html', demoraConfig = 0 } = {}) {
   const contexto = await navegador.newContext({
      viewport: { width: ancho, height: 900 },
      isMobile: celular,
      hasTouch: celular,
      reducedMotion: movimiento,
      timezoneId: 'America/Argentina/Buenos_Aires'
   });
   contexto.setDefaultTimeout(4000);
   await contexto.addInitScript(([mail]) => {
      if (mail && !sessionStorage.getItem('init')) {
         localStorage.setItem('mockEmail', mail);
         sessionStorage.setItem('init', '1');
      }
   }, [correo]);
   await contexto.route('**/*', async pedido => {
      const url = pedido.request().url();
      if (url.includes('gstatic.com/firebasejs')) return pedido.fulfill({ body: MOCK, contentType: 'text/javascript' });
      if (!url.startsWith('http://app.test/')) return pedido.abort();
      const archivo = url.slice(16).split('?')[0].split('#')[0] || 'index.html';
      if (archivo === 'config.js') {
         if (demoraConfig) await new Promise(resolver => setTimeout(resolver, demoraConfig));
         return pedido.fulfill({
            contentType: 'text/javascript',
            body: "export const FIREBASE_CONFIG={apiKey:'x'};export const ADMIN_EMAILS=['pablo@x.com'];"
         });
      }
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
   await pag.clock.setFixedTime(new Date('2026-12-02T10:00:00-03:00'));
   return { contexto, pag, errores };
}
const sinBarra = pag => pag.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1);
const foto = async (pag, nombre) => {
   if (!CAPTURAS) return;
   fs.mkdirSync(CAPTURAS, { recursive: true });
   await pag.screenshot({ path: path.join(CAPTURAS, nombre + '.png'), fullPage: true });
};
const aRgb = hex => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16));
const cercano = (hexA, hexB, tolerancia = 3) => aRgb(hexA).every((v, i) => Math.abs(v - aRgb(hexB)[i]) <= tolerancia);

/* lo que tiene que dar la cuenta de colores (tabla de 3.2 de la definición) */
const ESPERADO = {
   CM: { panel: '#244740', fin: '#89CC1A', sobre: '#0E0F0C', texto: '#C1F802', h55: '#F3FCDE', h100: '#E3FBD0' },
   'Zona Norte': { panel: '#242F47', fin: '#BB6228', sobre: '#0E0F0C', texto: '#FF7A1A', h55: '#FCEDDE', h100: '#FBF0D0' },
   Lobo: { panel: '#242547', fin: '#429AC9', sobre: '#0E0F0C', texto: '#4CC9F0', h55: '#DEF3FC', h100: '#D0E2FB' },
   'Pádel Río': { panel: '#242F47', fin: '#294CC7', sobre: '#FFFFFF', texto: '#4D74FF', h55: '#DEE3FC', h100: '#D5D0FB' }
};

(async () => {
   const navegador = await chromium.launch();

   /* 1 · el muestrario abre sin errores; 2 y 3 · cuenta de colores y contrastes */
   {
      const { contexto, pag, errores } = await abrir(navegador, { pagina: 'tests/muestrario.html' });
      await pag.goto('http://app.test/tests/muestrario.html');
      await pag.waitForTimeout(600);
      const secciones = await pag.evaluate(() => document.querySelectorAll('#muestrario section').length);
      ok('1 el muestrario abre sin errores en la consola y con sus 9 secciones', errores.length === 0 && secciones === 9, { errores, secciones });
      await foto(pag, 'muestrario-pc');

      const temas = await pag.evaluate(async () => {
         const { calcularTema, TEMAS_DE_PRUEBA, contraste } = await import('/js/tema.js?v=2.3.0');
         return TEMAS_DE_PRUEBA.map(t => ({ nombre: t.nombre, vars: calcularTema(t.acento, t.secundario), acento: t.acento, contraste: [contraste(calcularTema(t.acento, t.secundario)['--sobre-acento'], t.acento), contraste(calcularTema(t.acento, t.secundario)['--acento-texto'], '#0E0F0C')] }));
      });
      for (const t of temas) {
         const e = ESPERADO[t.nombre];
         const hexes = t.vars['--hueso'].match(/#[0-9A-F]{6}/gi);
         const fin = t.vars['--degrade'].match(/#[0-9A-F]{6}/gi)[1];
         const buenos =
            cercano(t.vars['--panel'], e.panel) &&
            cercano(fin, e.fin) &&
            t.vars['--sobre-acento'].toUpperCase() === e.sobre &&
            cercano(t.vars['--acento-texto'], e.texto) &&
            cercano(hexes[1], e.h55) &&
            cercano(hexes[2], e.h100) &&
            hexes[0].toUpperCase() === '#FFFDEE';
         ok(`2 calcularTema da los valores de la tabla (${t.nombre})`, buenos, { vars: t.vars, esperado: e });
         ok(`3 contraste ≥ 4,5 de --sobre-acento sobre el acento y de --acento-texto sobre carbón (${t.nombre})`, t.contraste[0] >= 4.5 && t.contraste[1] >= 4.5, t.contraste);
      }

      /* el selector del muestrario cambia el acento de verdad */
      await pag.click('#selTema button:nth-child(2)');
      const acento = await pag.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--acento').trim());
      ok('2 el selector de academias del muestrario cambia --acento', acento.toUpperCase() === '#FF7A1A', acento);
      await foto(pag, 'muestrario-zona-norte');

      /* 5 · sin movimiento: ningún botón con transición mayor a 1 ms */
      await contexto.close();
      const reducido = await abrir(navegador, { movimiento: 'reduce' });
      await reducido.pag.goto('http://app.test/tests/muestrario.html');
      await reducido.pag.waitForTimeout(500);
      const lento = await reducido.pag.evaluate(() => {
         const aSegundos = texto => texto.split(',').map(x => parseFloat(x) * (x.includes('ms') ? 0.001 : 1));
         return [...document.querySelectorAll('button')].filter(b => Math.max(...aSegundos(getComputedStyle(b).transitionDuration)) > 0.001).length;
      });
      ok('5 con "reducir movimiento", ningún botón tiene transición mayor a 1 ms', lento === 0, lento);
      await reducido.contexto.close();

      /* 4 · a 360 px el muestrario no tiene barra horizontal */
      const angosto = await abrir(navegador, { ancho: 360, celular: true });
      await angosto.pag.goto('http://app.test/tests/muestrario.html');
      await angosto.pag.waitForTimeout(500);
      ok('4 a 360 px el muestrario no tiene barra horizontal', await sinBarra(angosto.pag));
      await foto(angosto.pag, 'muestrario-360');
      await angosto.contexto.close();
   }

   /* 4 · a 360 px la app (Editor, Semana) no tiene barra horizontal; Cobros y el diálogo de clase como Editor e Instructor */
   for (const [rol, correo] of [['Editor', 'pablo@x.com'], ['Instructor', 'inst@x.com']]) {
      const { contexto, pag, errores } = await abrir(navegador, { ancho: 360, celular: true, correo });
      await pag.goto('http://app.test/index.html');
      await pag.waitForTimeout(900);
      await pag.evaluate(() => (location.hash = '#semana'));
      await pag.waitForTimeout(400);
      if (rol === 'Editor') ok('4 a 360 px la app (Editor, Semana) no tiene barra horizontal', await sinBarra(pag));
      await foto(pag, `app-360-${rol}-semana`);
      await pag.evaluate(() => (location.hash = '#cobros'));
      await pag.waitForTimeout(500);
      ok(`C0 ${rol} en celular: Cobros abre con "Lo que deben" y sin barra horizontal`, (await pag.locator('#cobDeb').count()) === 1 && (await sinBarra(pag)));
      await foto(pag, `app-360-${rol}-cobros`);
      await pag.evaluate(() => (location.hash = '#semana'));
      await pag.waitForTimeout(400);
      const tarjeta = pag.locator('.ev').first();
      await tarjeta.scrollIntoViewIfNeeded();
      await tarjeta.click({ position: { x: 20, y: 10 } });
      await pag.waitForTimeout(400);
      /* C5: la clase abre primero el detalle; el formulario se ve con "Editar" */
      await pag.evaluate(() => document.querySelector('#dlg [data-x=editar]')?.click());
      await pag.waitForTimeout(300);
      const dialogo = await pag.evaluate(() => {
         const d = document.querySelector('#dlg');
         const cs = getComputedStyle(d);
         const campo = d.querySelector('input:not([type=checkbox]):not([type=radio]):not([type=hidden]), select');
         return { abierto: d.open, radio: cs.borderRadius, alto: campo ? Math.round(campo.getBoundingClientRect().height) : 0 };
      });
      ok(`C0 ${rol}: el diálogo de la clase abre con esquinas de 28 y campos de 48 de alto`, dialogo.abierto && /^(28|0)px/.test(dialogo.radio) && dialogo.alto === 48, dialogo);
      await foto(pag, `app-360-${rol}-dialogo`);
      ok(`C0 ${rol} en celular: sin errores de JS`, errores.length === 0, errores);
      await contexto.close();
   }

   /* C0 · Mis horarios como Alumno */
   {
      const { contexto, pag, errores } = await abrir(navegador, { ancho: 390, celular: true });
      await pag.goto('http://app.test/index.html');
      await pag.waitForTimeout(800);
      await foto(pag, 'app-390-alumno-bienvenida');
      await pag.click('[data-w=alumno]');
      await pag.fill('#wb input', 'Ana');
      await pag.waitForTimeout(300);
      await pag.click('[data-w=pick]');
      await pag.waitForTimeout(500);
      const mis = await pag.locator('#main').innerText();
      ok('C0 Alumno en celular: Mis horarios abre con sus clases', /no puedo ir|avisar que falto/i.test(mis), mis.slice(0, 80));
      ok('C0 Alumno en celular: sin barra horizontal ni errores de JS', (await sinBarra(pag)) && errores.length === 0, errores);
      await foto(pag, 'app-390-alumno-mis');
      await contexto.close();
   }

   /* 8 · aviso de sin conexión (Editor, compu) */
   {
      const { contexto, pag } = await abrir(navegador, { correo: 'pablo@x.com' });
      await pag.goto('http://app.test/index.html');
      await pag.waitForTimeout(900);
      ok('8 con internet no hay aviso de sin conexión', (await pag.locator('#avisoConexion').count()) === 0);
      await contexto.setOffline(true);
      await pag.waitForTimeout(300);
      const texto = (await pag.locator('#avisoConexion').count()) ? await pag.locator('#avisoConexion').innerText() : '';
      ok('8 sin internet aparece el aviso "Sin conexión…"', /sin conexión/i.test(texto) && /conectate/i.test(texto), texto);
      await foto(pag, 'app-pc-sin-conexion');
      await contexto.setOffline(false);
      await pag.waitForTimeout(300);
      ok('8 al volver internet el aviso se va', (await pag.locator('#avisoConexion').count()) === 0);
      await contexto.close();
   }

   /* 10 · mientras cargan los módulos (config.js tarda 1,5 s) se ve la pelota y, para lectores, "Cargando agenda…" */
   {
      const { contexto, pag } = await abrir(navegador, { demoraConfig: 1500 });
      await pag.goto('http://app.test/index.html', { waitUntil: 'commit' });
      await pag.waitForTimeout(500);
      const cargando = await pag.evaluate(() => ({ texto: document.querySelector('#wel[open] #wb')?.textContent || '', pelota: !!document.querySelector('#wel[open] .bv-bola'), grilla: !!document.querySelector('.esq-grilla') }));
      ok('10 mientras carga se ve la pelota, sin esqueleto, y "Cargando agenda…" para lectores', /Cargando agenda…/.test(cargando.texto) && cargando.pelota && !cargando.grilla, cargando);
      await contexto.close();
   }

   /* 6, 7 y 9 · el CSS y el index.html */
   {
      const css = leer('css/estilos.css');
      /* sin comentarios (pero conservando los renglones); un comentario con la palabra "dato" marca un color de datos permitido */
      const limpio = css.replace(/\/\*[\s\S]*?\*\//g, m => (m.includes('dato') ? ' DATO ' : m.replace(/[^\n]/g, ' ')));
      const sueltos = [],
         chicas = [];
      let enRaiz = false;
      limpio.split('\n').forEach((linea, i) => {
         if (/^:root \{/.test(linea)) enRaiz = true;
         if (!enRaiz) {
            if (!linea.includes(' DATO ') && /#[0-9a-fA-F]{3,8}\b|rgba?\(/.test(linea)) sueltos.push(i + 1);
            const chica = linea.match(/font-size:\s*(\d+(?:\.\d+)?)px|font:[^;}]*?\s(\d+(?:\.\d+)?)px\//);
            if (chica && parseFloat(chica[1] || chica[2]) < 12) chicas.push(i + 1);
         }
         if (enRaiz && /^\}/.test(linea)) enRaiz = false;
      });
      ok('6 en css/estilos.css no quedan colores (#…, rgb, rgba) fuera de :root', sueltos.length === 0, sueltos.slice(0, 10));
      ok('7 ningún font-size menor a 12 px en css/estilos.css', chicas.length === 0, chicas.slice(0, 10));
      const html = leer('index.html');
      ok('9 las fuentes nuevas están en el <link> de index.html y Inter ya no', /Big\+Shoulders\+Display/.test(html) && /Barlow\+Condensed/.test(html) && /family=Barlow:/.test(html) && !/family=Inter/.test(html) && !/Inter Tight/.test(css));
      ok('C0 el CSS define las variables nuevas y ya no tiene los apodos viejos', /--acento:/.test(css) && /--carbon:/.test(css) && !/apodo viejo/.test(css) && !/var\(--(bg|ink|lime|surface|line)[,)]/.test(css));
      /* C9: cada var(--…) que se usa tiene que estar definida (en el CSS o escrita desde js/) */
      const sinComentarios = css.replace(/\/\*[\s\S]*?\*\//g, '');
      const enJs = fs.readdirSync(path.join(CARPETA, 'js'), { recursive: true }).filter(a => a.endsWith('.js')).map(a => leer('js/' + a)).join('\n');
      const definidas = new Set([...(sinComentarios + enJs).matchAll(/(--[a-z][\w-]*)['"]?\s*[:,]/g)].map(m => m[1]));
      const sueltas = [...(sinComentarios + enJs).matchAll(/var\((--[\w-]*)/g)].map(m => m[1]).filter(v => !definidas.has(v));
      ok('C9 no se usa ninguna variable CSS sin definir', sueltas.length === 0, [...new Set(sueltas)]);
   }

   await navegador.close();
   console.log(`\n${total - fallos}/${total} OK, ${fallos} FAIL`);
   process.exit(fallos ? 1 : 0);
})();
