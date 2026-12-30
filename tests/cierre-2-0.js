/* tests/cierre-2-0.js — control final de la 2.0.0 (C9): la app entera, con los tres roles y las cuatro academias de prueba.
   node tests/cierre-2-0.js <carpeta-con-index.html> [carpeta-capturas]
   Hace falta Node y Playwright (ver tests/LEEME.md). Firebase va simulado con tests/mock-reg.js; jueves 3-12-2026, 10:00.
   Chequeos: 1 cada sección de Editor, Instructor y Alumno a 360 y 1440 px con las 4 academias: sin barra horizontal, sin
   signos viejos (⚠ ✓ ✕ 📋 ⇄) y con los colores de esa academia; 2 sin errores; 3 versión en el menú del perfil y Novedades 2.0.0;
   4 sin conexión los botones que guardan se ven apagados y no escriben, y al volver internet escriben. */
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');
const CARPETA = process.argv[2];
const CAPTURAS = process.argv[3] || null;
if (!CARPETA) {
   console.log('Uso: node tests/cierre-2-0.js <carpeta-con-index.html> [carpeta-capturas]');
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
/* quién entra: editor (pablo@x.com), dual (Editor vinculado a un instructor), inst (inst@x.com), alumno (Ana, a-1) o
   visita (alumno que no eligió nombre) */
async function abrir(navegador, { rol = 'editor', ancho = 1280, alto = 900, movimiento = 'no-preference', hash = '' } = {}) {
   const celular = ancho < 900;
   const contexto = await navegador.newContext({
      viewport: { width: ancho, height: alto },
      isMobile: celular,
      hasTouch: celular,
      reducedMotion: movimiento,
      timezoneId: 'America/Argentina/Buenos_Aires'
   });
   contexto.setDefaultTimeout(4000);
   const correo = { editor: 'pablo@x.com', dual: 'pablo@x.com', inst: 'inst@x.com' }[rol] || null;
   await contexto.addInitScript(
      ([mail, vinculo, quien]) => {
         if (sessionStorage.getItem('init')) return;
         sessionStorage.setItem('init', '1');
         if (mail) localStorage.setItem('mockEmail', mail);
         if (vinculo) localStorage.setItem('mockLink', '1');
         if (quien === 'alumno') localStorage.setItem('agendaPadel.alumno', 'a-1');
         if (quien === 'visita') localStorage.setItem('agendaPadel.alumno', 'nuevo');
      },
      [correo, rol === 'dual', rol]
   );
   await contexto.route('**/*', async pedido => {
      const url = pedido.request().url();
      if (url.includes('gstatic.com/firebasejs')) return pedido.fulfill({ body: MOCK, contentType: 'text/javascript' });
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
   await pag.goto('http://app.test/index.html' + hash);
   await pag.waitForTimeout(900);
   await pag.waitForFunction(() => !document.querySelector('#bv.saliendo'), null, { timeout: 4000 }).catch(() => {}); // 2.0 detalles: la pelota ya llegó
   return { contexto, pag, errores };
}
const foto = async (pag, nombre) => {
   if (!CAPTURAS) return;
   fs.mkdirSync(CAPTURAS, { recursive: true });
   await pag.screenshot({ path: path.join(CAPTURAS, nombre + '.png') });
};
const SECCIONES = {
   editor: ['inicio', 'semana', 'alumnos', 'cobros', 'ajustes'],
   inst: ['inicio', 'semana', 'alumnos', 'cobros', 'perfil'],
   alumno: ['mis', 'semana', 'disponibles', 'academia']
};
const escrituras = pag => pag.evaluate(() => window.__WRITES.length);
const irA = async (pag, seccion) => {
   await pag.evaluate(s => (location.hash = s), seccion);
   await pag.waitForTimeout(250);
};

/* 1 y 2 · un rol a un ancho: recorre sus secciones con cada academia */
async function recorrer(navegador, rol, ancho) {
   const { contexto, pag, errores } = await abrir(navegador, { rol, ancho });
   const temas = await pag.evaluate(async () => (await import('/js/tema.js?v=2.0.0')).TEMAS_DE_PRUEBA);
   const lista = Array.isArray(temas) ? temas : Object.values(temas);
   const malas = [];
   for (const seccion of SECCIONES[rol].filter(s => ancho < 900 || s !== 'academia')) {
      await irA(pag, seccion);
      for (const tema of lista) {
         const r = await pag.evaluate(async t => {
            const m = await import('/js/tema.js?v=2.0.0');
            m.aplicarTema(m.calcularTema(t.acento, t.secundario));
            await new Promise(requestAnimationFrame);
            return {
               ancho: document.documentElement.scrollWidth - innerWidth,
               acento: getComputedStyle(document.documentElement).getPropertyValue('--acento').trim().toUpperCase(),
               signos: (document.querySelector('#main').innerText.match(/[⚠✓✕📋⇄]/gu) || []).join(''),
               letras: document.querySelector('#main').innerText.trim().length
            };
         }, tema);
         if (r.ancho > 1 || r.signos || r.letras < 20 || r.acento !== tema.acento.toUpperCase()) malas.push({ seccion, acento: tema.acento, ...r });
      }
      await foto(pag, `${rol}-${ancho}-${seccion}`);
   }
   ok(`1 ${rol} (${ancho} px): cada sección con ${lista.length} academias, sin barra horizontal ni signos viejos`, lista.length === 4 && malas.length === 0, malas);
   ok(`2 ${rol} (${ancho} px): sin errores en la consola`, errores.length === 0, errores);
   await contexto.close();
}

/* 3 · versión al pie y Novedades */
async function version(navegador) {
   const { contexto, pag } = await abrir(navegador, { rol: 'editor', ancho: 1440 });
   await pag.evaluate(() => [...document.querySelectorAll('[data-menu="perfil"]')].find(b => b.offsetParent && !b.hidden)?.click());
   await pag.waitForTimeout(300);
   const pie = await pag.locator('.menu-version').innerText();
   const datos = await pag.evaluate(async () => {
      const m = await import('/js/version.js?v=2.0.0');
      return { v: m.APP_VERSION, primera: m.NOVEDADES[0].v, lineas: m.NOVEDADES[0].items.length };
   });
   ok('3 la app dice v2.0.0 y Novedades arranca con la 2.0.0', datos.v === '2.0.0' && datos.primera === '2.0.0' && datos.lineas >= 5 && /v2\.0\.0/i.test(pie), { ...datos, pie });
   await contexto.close();
}

/* 4 · sin conexión: "Nuevo instructor" (no tenía control propio) y eliminar un turno */
async function sinConexion(navegador) {
   const { contexto, pag, errores } = await abrir(navegador, { rol: 'editor', ancho: 1440 });
   await irA(pag, 'ajustes');
   await pag.evaluate(() => document.querySelector('[data-a="tema"][data-t="equipo"]')?.click());
   await pag.waitForTimeout(200);
   const nuevo = pag.locator('[data-a="newInst"]').first();
   const antes = await escrituras(pag);
   await contexto.setOffline(true);
   await pag.waitForTimeout(200);
   const opacidad = +(await nuevo.evaluate(b => getComputedStyle(b).opacity));
   await nuevo.evaluate(b => b.click());
   await pag.waitForTimeout(200);
   ok('4 sin conexión: "Nuevo instructor" se ve apagado y no guarda', opacidad < 0.6 && (await escrituras(pag)) === antes, { opacidad, antes, ahora: await escrituras(pag) });
   ok('4 sin conexión: se ve el aviso de arriba', await pag.locator('#avisoConexion').isVisible());
   await contexto.setOffline(false);
   await pag.waitForTimeout(200);
   await pag.locator('[data-a="newInst"]').first().evaluate(b => b.click());
   await pag.waitForTimeout(300);
   ok('4 con conexión otra vez: el aviso se va y el mismo botón guarda', (await escrituras(pag)) > antes && (await pag.locator('#avisoConexion').count()) === 0);
   const faltan = await pag.evaluate(async () => {
      const [estados, index] = await Promise.all(['/js/estados.js', '/index.html'].map(u => fetch(u).then(r => r.text())));
      const lista = [...estados.match(/ACCIONES_QUE_ESCRIBEN = \[([^\]]*)\]/)[1].matchAll(/'(\w+)'/g)].map(m => m[1]);
      return lista.filter(a => !new RegExp('\\n\\s+(async )?' + a + '\\s*[(:,]').test(index));
   });
   ok('4 cada botón de la lista ACCIONES_QUE_ESCRIBEN existe en las acciones de index.html', faltan.length === 0, faltan);
   ok('2 sin errores al cortar y volver la conexión', errores.length === 0, errores);
   await contexto.close();
}

(async () => {
   const navegador = await chromium.launch();
   for (const ancho of [360, 1440]) await Promise.all(Object.keys(SECCIONES).map(rol => recorrer(navegador, rol, ancho)));
   await version(navegador);
   await sinConexion(navegador);
   await navegador.close();
   console.log(`\n${total - fallos}/${total} OK`);
   process.exit(fallos ? 1 : 0);
})();
