/* Pruebas de la bienvenida y el acceso 2.0 (C2). Uso:
   node tests/bienvenida.js <carpeta-con-index.html> [carpeta-capturas]
   Hace falta Node y Playwright (ver tests/LEEME.md). Firebase va simulado con tests/mock-reg.js (más unos alumnos extra
   que esta prueba le agrega: dos "Mar…", una Tamara y dos Luis Díaz con los mismos días).
   Chequeos: 1 entrada, 2 equipo, 3 búsqueda por comienzo de palabra, 4 días de los turnos, 5 nombres repetidos,
   6 sin resultados y WhatsApp, 7 "Nunca vine" y elegir nombre, 8 correo sin permiso, 9 caída completa y corta,
   10 sin movimiento, 11 menú del perfil del alumno, 12 celular y compu, 13 ícono de la pestaña; más entrar como Editor e
   Instructor y Cerrar sesión. */
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');
const args = process.argv.slice(2);
const CARPETA = args[0];
const CAPTURAS = args[1] || null;
if (!CARPETA) {
   console.log('Uso: node tests/bienvenida.js <carpeta-con-index.html> [carpeta-capturas]');
   process.exit(2);
}
const MOCK_BASE = fs.readFileSync(path.join(__dirname, 'mock-reg.js'), 'utf8');
/* alumnos y clases extra para probar la búsqueda (se agregan al final de los datos del simulador) */
const EXTRA = `
for (const [id, n] of [['a-10', 'Martín Gómez'], ['a-11', 'María Gómez'], ['a-12', 'Tamara Ruiz'], ['a-14', 'Luis Díaz']])
   DB['alumnosPub/' + id] = { nombre: n, obj: 'comp', nv: 7 };
DB['agendas/i2'].clases.f1 = { dia: 3, desde: '2026-11-30', hora: '18:00', sede: 's1', cupo: 4, alumnos: ['a-14'], notas: '' };
DB['publico/i2'].clases.f1 = { dia: 3, desde: '2026-11-30', hora: '18:00', sede: 's1', cupo: 4, n: 1, ids: ['a-14'], gd: { d: false, c: true } };
DB['agendas/i2'].clases.f2 = { dia: 0, desde: '2026-11-30', hora: '09:00', sede: 's1', cupo: 4, alumnos: ['a-10'], notas: '' };
DB['publico/i2'].clases.f2 = { dia: 0, desde: '2026-11-30', hora: '09:00', sede: 's1', cupo: 4, n: 1, ids: ['a-10'], gd: { d: false, c: true } };
`;
const conTelefono = "DB['config/main'].academiaInst = 'i1'; DB['instructores/i1'].telefono = '351 555-1234';\n";
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json' };
let fallos = 0,
   total = 0;
const ok = (nombre, condicion, dato) => {
   total++;
   if (!condicion) fallos++;
   console.log((condicion ? 'OK   ' : 'FAIL ') + nombre + (!condicion && dato !== undefined ? '  → ' + JSON.stringify(dato) : ''));
};

/* abre la app como: rol (editor, inst, alumno, otro = correo sin permiso, o null = sin sesión), con la pelota completa o
   corta, con o sin movimiento, con WhatsApp o sin él */
async function abrir(navegador, { rol = null, ancho = 1280, alto = 900, movimiento = 'no-preference', completa = false, telefono = false, proximo = '', guardarSesion = false } = {}) {
   const celular = ancho < 900;
   const contexto = await navegador.newContext({
      viewport: { width: ancho, height: alto },
      isMobile: celular,
      hasTouch: celular,
      reducedMotion: movimiento,
      timezoneId: 'America/Argentina/Buenos_Aires'
   });
   contexto.setDefaultTimeout(4000);
   const correo = { editor: 'pablo@x.com', inst: 'inst@x.com', otro: 'otro@x.com' }[rol] || null;
   await contexto.addInitScript(
      ([mail, quien, completaLa, prox]) => {
         if (sessionStorage.getItem('init')) return;
         sessionStorage.setItem('init', '1');
         if (mail) localStorage.setItem('mockEmail', mail);
         if (quien === 'alumno') localStorage.setItem('agendaPadel.alumno', 'a-1');
         if (completaLa) localStorage.setItem('mockPelotaCompleta', '1');
         if (prox) localStorage.setItem('mockProximo', prox);
      },
      [correo, rol, completa, proximo]
   );
   const mock = MOCK_BASE.replace('const subs=[];', EXTRA + (telefono ? conTelefono : '') + 'const subs=[];');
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
   await pag.goto('http://app.test/index.html');
   return { contexto, pag, errores };
}
const foto = async (pag, nombre) => {
   if (!CAPTURAS) return;
   fs.mkdirSync(CAPTURAS, { recursive: true });
   await pag.screenshot({ path: path.join(CAPTURAS, nombre + '.png') });
};
/* el texto que se ve en la bienvenida */
const texto = pag => pag.evaluate(() => document.querySelector('#wb').innerText);
const abierta = pag => pag.evaluate(() => document.querySelector('#wel').open);
const paso = pag => pag.evaluate(() => document.querySelector('#bv').dataset.paso || '');
const sinBarraHorizontal = pag => pag.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1 && document.querySelector('#bv').scrollWidth <= innerWidth + 1);
/* espera a que la entrada esté lista (la pelota corta tarda ≈ 1 s en dejar tocar los botones) */
const esperarEntrada = async pag => {
   await pag.waitForSelector('[data-w=alumno]', { state: 'visible' });
   await pag.waitForFunction(() => !document.querySelector('#bv').classList.contains('bloq'));
   await pag.waitForTimeout(500);
};
const escribir = async (pag, valor) => {
   await pag.fill('#wq', valor);
   await pag.waitForTimeout(150);
};

(async () => {
   const navegador = await chromium.launch();

   /* 1 · sin sesión ni alumno: la entrada */
   {
      const { contexto, pag, errores } = await abrir(navegador, { rol: null, ancho: 390 });
      await esperarEntrada(pag);
      const t = await texto(pag);
      ok('1 la entrada se abre con el nombre de la academia', await abierta(pag) && /CM/i.test(t) && (await paso(pag)) === 'entrada', t);
      ok('1 la entrada tiene "Soy alumno", "Soy del equipo" y "con Padel Gen"', /Soy alumno/i.test(t) && /Soy del equipo/i.test(t) && /con\s+Padel Gen/i.test(t), t);
      ok('1 sin errores en la consola', errores.length === 0, errores);
      await foto(pag, 'entrada-390');
      /* 2 · equipo */
      await pag.click('[data-w=inst]');
      await pag.waitForTimeout(600);
      const eq = await texto(pag);
      ok('2 "Soy del equipo" muestra el texto sin "secretaría" y "Entrar con Google"', /Instructores y administración entran con su correo de Google/.test(eq) && !/secretar/i.test(eq) && /Entrar con Google/i.test(eq), eq);
      await foto(pag, 'equipo-390');
      await pag.click('[data-w=volver]');
      await pag.waitForTimeout(500);
      ok('2 Volver vuelve a la entrada', (await paso(pag)) === 'entrada' && /Soy alumno/i.test(await texto(pag)));
      /* 3 y 4 · búsqueda */
      await pag.click('[data-w=alumno]');
      await pag.waitForSelector('#wq');
      await escribir(pag, 'ma');
      ok('3 con 2 letras dice "Con tres letras ya te buscamos."', /Con tres letras ya te buscamos\./.test(await texto(pag)));
      await escribir(pag, 'mar');
      const mar = await texto(pag);
      ok('3 "mar" trae Martín y María, y no Tamara (comienzo de palabra)', /Martín Gómez/i.test(mar) && /María Gómez/i.test(mar) && !/Tamara/i.test(mar), mar);
      await escribir(pag, 'GOMEZ mar');
      const dos = await pag.locator('[data-w=pick]').count();
      ok('3 sin tildes ni mayúsculas, y varias palabras ("GOMEZ mar" trae a los dos)', dos === 2, dos);
      await escribir(pag, 'ana');
      ok('4 Ana muestra los días de sus turnos fijos', /Miércoles y jueves/.test(await pag.locator('[data-w=pick]').first().innerText()), await pag.locator('[data-w=pick]').first().innerText());
      await escribir(pag, 'bruno');
      ok('4 un alumno sin turno fijo dice "Sin turno fijo"', /Sin turno fijo/.test(await pag.locator('[data-w=pick]').first().innerText()));
      await escribir(pag, 'luis');
      const luis = await pag.locator('[data-w=pick]').allInnerTexts();
      ok('5 dos "Luis Díaz" con los mismos días aparecen los dos y se distinguen por la hora del primer turno', luis.length === 2 && /Jueves 10:00/.test(luis.join('|')) && /Jueves 18:00/.test(luis.join('|')), luis);
      await foto(pag, 'buscar-repetidos-390');
      await escribir(pag, 'zzzz');
      const nada = await texto(pag);
      ok('6 sin resultados: "No te encontramos." y sin botón de WhatsApp si no hay instructor vinculado con teléfono', /No te encontramos\./.test(nada) && /Nunca vine: ver lugares libres/.test(nada) && (await pag.locator('[data-w=whatsapp]').count()) === 0, nada);
      await foto(pag, 'buscar-sin-resultados-390');
      await contexto.close();
   }
   {
      const { contexto, pag } = await abrir(navegador, { rol: null, ancho: 390, telefono: true });
      await esperarEntrada(pag);
      await pag.click('[data-w=alumno]');
      await escribir(pag, 'zzzz');
      const enlace = await pag.locator('[data-w=whatsapp]').first().getAttribute('href').catch(() => null);
      ok('6 con instructor vinculado con teléfono aparece "Escribir por WhatsApp" a su número', !!enlace && /^https:\/\/wa\.me\/3515551234\?text=/.test(enlace) && /Escribir por WhatsApp/i.test(await texto(pag)), enlace);
      await contexto.close();
   }

   /* 7 · "Nunca vine" y elegir nombre */
   {
      const { contexto, pag } = await abrir(navegador, { rol: null, ancho: 390 });
      await esperarEntrada(pag);
      await pag.click('[data-w=alumno]');
      await pag.click('[data-w=nuevo]');
      await pag.waitForTimeout(800);
      ok('7 "Nunca vine: ver lugares libres" lleva a Lugares', !(await abierta(pag)) && (await pag.evaluate(() => location.hash)) === '#disponibles', await pag.evaluate(() => location.hash));
      await contexto.close();
      const dos = await abrir(navegador, { rol: null, ancho: 390 });
      await esperarEntrada(dos.pag);
      await dos.pag.click('[data-w=alumno]');
      await escribir(dos.pag, 'ana');
      await dos.pag.click('[data-w=pick]');
      await dos.pag.waitForTimeout(800);
      ok('7 elegir un nombre lleva a Mis clases y se recuerda', !(await abierta(dos.pag)) && (await dos.pag.evaluate(() => location.hash)) === '#mis' && (await dos.pag.evaluate(() => localStorage.getItem('agendaPadel.alumno'))) === 'a-1');
      await dos.pag.reload();
      await dos.pag.waitForTimeout(1500);
      ok('7 al recargar entra directo (sin pedir el nombre otra vez)', !(await abierta(dos.pag)) && (await dos.pag.evaluate(() => location.hash)) === '#mis');
      await dos.contexto.close();
   }

   /* 8 · correo sin permiso */
   {
      const { contexto, pag, errores } = await abrir(navegador, { rol: 'otro', ancho: 390, proximo: 'inst@x.com' });
      await pag.waitForFunction(() => document.querySelector('#bv').dataset.paso === 'sin-permiso');
      await pag.waitForTimeout(900);
      const t = await texto(pag);
      ok('8 correo sin permiso: "Este correo no está habilitado" con el correo y sin "Pedir acceso"', /Este correo no está habilitado/i.test(t) && /otro@x\.com/.test(t) && !/Pedir acceso/i.test(t) && /Pedile al dueño/.test(t), t);
      ok('8 mientras está ese paso no se ve la app de atrás (la bienvenida es pantalla completa)', await pag.evaluate(() => { const r = document.querySelector('#wel').getBoundingClientRect(); return r.width >= innerWidth && r.height >= innerHeight; }));
      await foto(pag, 'sin-permiso-390');
      await pag.click('[data-w=otro-correo]');
      await pag.waitForTimeout(1800);
      const prompt = await pag.evaluate(() => window.__ultimoProveedor?.prompt);
      ok('8 "Probar con otro correo" abre Google pidiendo elegir cuenta y, con un correo del equipo, entra', prompt === 'select_account' && !(await abierta(pag)), { prompt, abierta: await abierta(pag) });
      ok('8 sin errores en la consola', errores.length === 0, errores);
      await contexto.close();
      const b = await abrir(navegador, { rol: 'otro', ancho: 1280 });
      await b.pag.waitForFunction(() => document.querySelector('#bv').dataset.paso === 'sin-permiso');
      await b.pag.waitForTimeout(900);
      await foto(b.pag, 'sin-permiso-1280');
      await b.pag.click('[data-w=volver]');
      await b.pag.waitForTimeout(700);
      ok('8 Volver cierra la sesión y va a la entrada', (await b.pag.evaluate(() => window.__salidas)) === 1 && (await paso(b.pag)) === 'entrada' && /Soy alumno/i.test(await texto(b.pag)));
      await b.contexto.close();
   }

   /* 9 · la pelota: completa la primera vez del día, corta después */
   {
      const { contexto, pag } = await abrir(navegador, { rol: null, ancho: 390, completa: true });
      await pag.waitForTimeout(500);
      const clase1 = await pag.evaluate(() => document.querySelector('#bv').className);
      ok('9 la primera vez del día la pelota cae completa', /\bfull\b/.test(clase1), clase1);
      await pag.waitForTimeout(400);
      await foto(pag, 'caida-390');
      const guardada = await pag.evaluate(() => localStorage.getItem('padelGen.pelotaVista'));
      ok('9 queda anotada la fecha de hoy en padelGen.pelotaVista', guardada === '2026-12-03', guardada);
      await pag.waitForTimeout(2600);
      ok('9 al terminar la caída la entrada se puede tocar', !(await pag.evaluate(() => document.querySelector('#bv').classList.contains('bloq'))) && /Soy alumno/i.test(await texto(pag)));
      await pag.reload();
      await pag.waitForTimeout(300);
      const clase2 = await pag.evaluate(() => document.querySelector('#bv').className);
      ok('9 la segunda vez del mismo día va la pelota corta', /\bquick\b/.test(clase2) && !/\bfull\b/.test(clase2), clase2);
      await contexto.close();
   }

   /* 10 · sin movimiento */
   {
      const { contexto, pag } = await abrir(navegador, { rol: null, ancho: 1280, movimiento: 'reduce', completa: true });
      await pag.waitForTimeout(500);
      const r = await pag.evaluate(() => ({
         clase: document.querySelector('#bv').className,
         animaciones: document.querySelector('#wel').getAnimations({ subtree: true }).filter(a => a.effect.getTiming().duration > 1).length,
         visibles: !!document.querySelector('[data-w=alumno]')
      }));
      ok('10 reducir movimiento: sin animaciones mayores a 1 ms y la entrada ya está', /sinmov/.test(r.clase) && r.animaciones === 0 && r.visibles, r);
      await contexto.close();
   }

   /* 11 · desde el menú del perfil del alumno */
   {
      const { contexto, pag } = await abrir(navegador, { rol: 'alumno', ancho: 390 });
      await pag.waitForTimeout(1500);
      await pag.evaluate(() => [...document.querySelectorAll('[data-menu="perfil"]')].find(b => b.offsetParent && !b.hidden)?.click());
      await pag.waitForTimeout(300);
      await pag.click('#menu [data-m=alumno]');
      await pag.waitForTimeout(700);
      ok('11 "Cambiar de alumno" abre la búsqueda, sin repetir la pelota', (await abierta(pag)) && (await paso(pag)) === 'buscar' && /still|sinmov/.test(await pag.evaluate(() => document.querySelector('#bv').className)));
      await pag.click('[data-w=volver]');
      await pag.waitForTimeout(500);
      ok('11 Volver cierra y vuelve a la app', !(await abierta(pag)) && /Ana/i.test(await pag.locator('body').innerText()));
      await pag.evaluate(() => [...document.querySelectorAll('[data-menu="perfil"]')].find(b => b.offsetParent && !b.hidden)?.click());
      await pag.waitForTimeout(300);
      await pag.click('#menu [data-m=equipo]');
      await pag.waitForTimeout(700);
      const eq = await paso(pag);
      await pag.keyboard.press('Escape');
      await pag.waitForTimeout(400);
      ok('11 "Soy del equipo" abre el paso del equipo y Esc vuelve a la app', eq === 'equipo' && !(await abierta(pag)));
      await contexto.close();
   }

   /* 12 · celular y compu */
   for (const ancho of [360, 390, 1024, 1440]) {
      const { contexto, pag } = await abrir(navegador, { rol: null, ancho, alto: ancho < 900 ? 760 : 800 });
      await esperarEntrada(pag);
      const r = await pag.evaluate(() => {
         const panel = document.querySelector('.bv-panel').getBoundingClientRect(),
            bola = document.querySelector('.bv-bola').getBoundingClientRect();
         return { panelIzq: Math.round(panel.left), panelAncho: Math.round(panel.width), ancho: innerWidth, bola: Math.round(bola.width) };
      });
      ok(`12 ${ancho} px: sin barra horizontal`, await sinBarraHorizontal(pag));
      if (ancho >= 900) ok(`12 ${ancho} px: el panel va a la derecha (472 px) y la pelota es grande`, r.panelIzq > r.ancho / 2 && r.panelAncho === 472 && r.bola >= 160, r);
      else ok(`12 ${ancho} px: la pelota es de 112 px`, r.bola >= 110 && r.bola <= 114, r);
      await foto(pag, `entrada-${ancho}`);
      await pag.click('[data-w=alumno]');
      await escribir(pag, 'mar');
      ok(`12 ${ancho} px: la búsqueda no genera barra horizontal`, await sinBarraHorizontal(pag));
      await foto(pag, `buscar-${ancho}`);
      await contexto.close();
   }

   /* 13 · ícono de la pestaña */
   {
      const { contexto, pag } = await abrir(navegador, { rol: null, ancho: 1280 });
      await esperarEntrada(pag);
      const href = decodeURIComponent((await pag.evaluate(() => document.querySelector('link[rel=icon]').getAttribute('href'))) || '');
      ok('13 el ícono de la pestaña es un SVG con las iniciales de la academia', /^data:image\/svg\+xml,/.test(href) && />CM</.test(href), href.slice(0, 160));
      await contexto.close();
   }

   /* extra · Editor e Instructor llegan al Inicio; Cerrar sesión vuelve a la entrada */
   for (const [rol, nombre] of [['editor', 'Editor'], ['inst', 'Instructor']]) {
      const { contexto, pag, errores } = await abrir(navegador, { rol, ancho: 1280 });
      await pag.waitForTimeout(1500);
      const titulo = await pag.locator('#main h1').first().innerText();
      ok(`extra ${nombre}: con sesión no se ve la entrada y llega al Inicio`, !(await abierta(pag)) && /^HOLA,/i.test(titulo) && errores.length === 0, { titulo, errores });
      await pag.evaluate(() => [...document.querySelectorAll('[data-menu="perfil"]')].find(b => b.offsetParent && !b.hidden)?.click());
      await pag.waitForTimeout(300);
      await pag.click('#menu [data-m=salir]');
      await pag.waitForTimeout(1200);
      ok(`extra ${nombre}: Cerrar sesión vuelve a la entrada`, (await abierta(pag)) && (await paso(pag)) === 'entrada' && /Soy alumno/i.test(await texto(pag)));
      await contexto.close();
   }

   await navegador.close();
   console.log(`\n${total - fallos}/${total} OK${fallos ? ', ' + fallos + ' FAIL' : ''}`);
   process.exit(fallos ? 1 : 0);
})().catch(error => {
   console.log('FAIL la prueba se cortó  → ' + String(error.message).split('\n')[0]);
   process.exit(1);
});
