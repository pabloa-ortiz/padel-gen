/* Pruebas de la navegación 2.0 (C1). Uso:
   node tests/navegacion.js <carpeta-con-index.html> [carpeta-capturas]
   Hace falta Node y Playwright (ver tests/LEEME.md). Firebase va simulado con tests/mock-reg.js.
   Chequeos: 1 secciones por rol, 2 sección de entrada, 3 el + (Nueva clase y Nuevo alumno), 4 el menú ⋯, 5 el menú del
   perfil, 6 Esc y tocar afuera, 7 celular (360 y 390 px), 8 compu (1024 y 1440 px), 9 la burbuja, 10 sin movimiento,
   11 direcciones viejas; más crear una clase desde el + como Instructor y abrir Cobros y Ajustes como Editor. */
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');
const args = process.argv.slice(2);
const CARPETA = args[0];
const CAPTURAS = args[1] || null;
if (!CARPETA) {
   console.log('Uso: node tests/navegacion.js <carpeta-con-index.html> [carpeta-capturas]');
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

/* ojo: innerText devuelve el texto como se ve; el CSS pone muchos títulos en mayúsculas (text-transform), por eso varias
   comparaciones de texto llevan la bandera /i */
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
/* secciones visibles de la barra, en orden, con su texto */
const barra = pag =>
   pag.evaluate(() =>
      [...document.querySelectorAll('#barra [data-tab]')]
         .filter(a => !a.hidden && getComputedStyle(a).display !== 'none')
         .map(a => ({ tab: a.dataset.tab, texto: a.querySelector('.et').textContent.trim(), actual: a.getAttribute('aria-current') === 'page' }))
   );
/* abre el menú del perfil, ⋯ o +: se toca el botón que se ve (en el celular está en el encabezado; en la compu, en la barra) */
const abrirMenu = async (pag, tipo) => {
   await pag.evaluate(t => [...document.querySelectorAll('[data-menu="' + t + '"]')].find(b => b.offsetParent && !b.hidden)?.click(), tipo);
   await pag.waitForTimeout(300);
};
const textoMenu = pag => pag.locator('#menu').innerText();
const menuAbierto = pag => pag.evaluate(() => !document.querySelector('#menu').hidden);
const sinBarraHorizontal = pag => pag.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1);

(async () => {
   const navegador = await chromium.launch();

   /* 1 y 2 · secciones por rol y sección de entrada */
   const ROLES = [
      ['editor', 'Editor', 'inicio,semana,alumnos,cobros', 'Inicio,Calendario,Alumnos,Cobros', 'inicio'],
      ['inst', 'Instructor', 'inicio,semana,alumnos,cobros', 'Inicio,Calendario,Alumnos,Cobros', 'inicio'],
      ['alumno', 'Alumno con nombre', 'mis,semana,disponibles,academia', 'Mis clases,Calendario,Lugares,Academia', 'mis'],
      ['visita', 'Alumno sin nombre', 'semana,disponibles,academia', 'Calendario,Lugares,Academia', 'disponibles']
   ];
   for (const ancho of [1280, 390]) {
      for (const [rol, nombre, tabsTodas, textosTodos, entrada] of ROLES) {
         /* en compu La academia va al lado de Lugares: su botón de la barra no se ve */
         const tabs = ancho >= 900 ? tabsTodas.replace(/,academia/, '') : tabsTodas,
            textos = ancho >= 900 ? textosTodos.replace(/,Academia/, '') : textosTodos;
         const { contexto, pag, errores } = await abrir(navegador, { rol, ancho });
         const secciones = await barra(pag);
         ok(
            `1 ${nombre} (${ancho} px): la barra trae ${textos}`,
            secciones.map(s => s.tab).join() === tabs && secciones.map(s => s.texto).join() === textos,
            secciones
         );
         const actual = secciones.find(s => s.actual)?.tab;
         const titulo = await pag.locator('#main h1').first().innerText();
         ok(`2 ${nombre} (${ancho} px): entra en ${entrada} (aria-current) y el encabezado dice "${titulo}"`, actual === entrada && titulo.length > 0, { actual, titulo });
         if (rol === 'editor' || rol === 'inst') ok(`2 ${nombre} (${ancho} px): entra con "Hola, …" en el Inicio`, /^HOLA,/i.test(titulo), titulo);
         ok(`1 ${nombre} (${ancho} px): sin errores en la consola`, errores.length === 0, errores);
         await foto(pag, `${rol}-${ancho}-entrada`);
         await contexto.close();
      }
   }

   /* 3 · el + abre Nueva clase y Nuevo alumno (Editor y Instructor); el alumno no lo tiene */
   for (const [rol, ancho] of [
      ['editor', 1280],
      ['inst', 1280],
      ['editor', 390]
   ]) {
      const { contexto, pag } = await abrir(navegador, { rol, ancho });
      await abrirMenu(pag, 'nueva');
      const menu = await textoMenu(pag);
      ok(`3 ${rol} (${ancho} px): el + ofrece Nueva clase, Nuevo alumno y Anotar deuda (2.0 C6)`, /Nueva clase/.test(menu) && /Nuevo alumno/.test(menu) && /Anotar deuda/.test(menu), menu);
      await foto(pag, `${rol}-${ancho}-menu-nueva`);
      await pag.click('#menu [data-m=clase]');
      await pag.waitForTimeout(400);
      const dialogo = await pag.evaluate(() => ({
         abierto: document.querySelector('#dlg').open,
         titulo: document.querySelector('#df h2')?.textContent,
         fecha: document.querySelector('#df [name=fecha]')?.value,
         cerrado: document.querySelector('#menu').hidden
      }));
      ok(
         `3 ${rol} (${ancho} px): "Nueva clase" abre el diálogo de clase nueva con la fecha de hoy y cierra el menú`,
         dialogo.abierto && /Nueva clase/.test(dialogo.titulo) && dialogo.fecha === '2026-12-03' && dialogo.cerrado,
         dialogo
      );
      await pag.keyboard.press('Escape');
      await pag.waitForTimeout(300);
      await abrirMenu(pag, 'nueva');
      await pag.click('#menu [data-m=alumno-nuevo]');
      await pag.waitForTimeout(500);
      const alta = await pag.evaluate(() => ({ hash: location.hash, campo: !!document.querySelector('#uN'), actual: document.querySelector('#barra [aria-current]')?.dataset.tab }));
      ok(`3 ${rol} (${ancho} px): "Nuevo alumno" va a Alumnos y abre el formulario de alta`, alta.hash === '#alumnos' && alta.campo && alta.actual === 'alumnos', alta);
      await contexto.close();
   }
   for (const rol of ['alumno', 'visita']) {
      const { contexto, pag } = await abrir(navegador, { rol, ancho: 390 });
      const hay = await pag.evaluate(() => [...document.querySelectorAll('[data-menu="nueva"]')].some(b => b.offsetParent && !b.hidden));
      ok(`3 ${rol}: no hay botón + ni ⋯`, !hay && !(await pag.evaluate(() => [...document.querySelectorAll('[data-menu="mas"]')].some(b => b.offsetParent && !b.hidden))));
      await contexto.close();
   }

   /* 4 · el menú ⋯ */
   {
      const { contexto, pag } = await abrir(navegador, { rol: 'editor', ancho: 1280 });
      await abrirMenu(pag, 'mas');
      const menu = await textoMenu(pag);
      const torneos = await pag.evaluate(() => {
         const op = document.querySelector('#menu [data-m=torneos]');
         return { apagado: op?.getAttribute('aria-disabled'), pronto: /Pronto/.test(op?.textContent || '') };
      });
      ok('4 Editor: ⋯ tiene Ajustes y Torneos americanos con "Pronto" apagado', /Ajustes/.test(menu) && torneos.apagado === 'true' && torneos.pronto, { menu, torneos });
      await foto(pag, 'editor-1280-menu-mas');
      await pag.click('#menu [data-m=torneos]', { force: true });
      await pag.waitForTimeout(300);
      ok('4 Torneos americanos no hace nada: el menú sigue y la sección no cambia', (await menuAbierto(pag)) && (await pag.evaluate(() => !location.hash || location.hash === '#inicio')));
      await pag.click('#menu [data-m=ajustes]');
      await pag.waitForTimeout(500);
      const aj = await pag.evaluate(() => ({ hash: location.hash, h1: document.querySelector('#main h1')?.textContent, marcado: document.querySelector('#barra [aria-current]')?.dataset.tab || null }));
      ok('4 Editor: Ajustes abre la pantalla de Ajustes (sin sección marcada en la barra)', aj.hash === '#ajustes' && /ajustes/i.test(aj.h1) && aj.marcado === null, aj);
      await contexto.close();
      const inst = await abrir(navegador, { rol: 'inst', ancho: 1280 });
      await abrirMenu(inst.pag, 'mas');
      const menuInst = await textoMenu(inst.pag);
      ok('4 Instructor: ⋯ tiene Torneos americanos y no Ajustes', /Torneos/.test(menuInst) && !/Ajustes/.test(menuInst), menuInst);
      await inst.contexto.close();
   }

   /* 5 · menú del perfil */
   {
      const { contexto, pag } = await abrir(navegador, { rol: 'dual', ancho: 1280 });
      await abrirMenu(pag, 'perfil');
      const menu = await textoMenu(pag);
      const punto = await pag.evaluate(() => !!document.querySelector('#menu [data-nov=open] .dot'));
      const rolAria = await pag.evaluate(() => [...document.querySelectorAll('[data-menu=perfil]')].filter(b => b.offsetParent).map(b => [b.getAttribute('aria-haspopup'), b.getAttribute('aria-expanded')]));
      ok(
         '5 Editor vinculado: el perfil muestra nombre, rol, Mis datos, Ver como Instructor, Novedades con puntito, Cerrar sesión y la versión',
         /Editor/.test(menu) && /Mis datos/.test(menu) && /Ver como Instructor/.test(menu) && /Novedades/.test(menu) && punto && /Cerrar sesión/.test(menu) && /Padel Gen v\d+\.\d+\.\d+/.test(menu),
         { menu, punto }
      );
      ok('5 el botón del perfil tiene aria-haspopup="menu" y aria-expanded="true" abierto', rolAria.every(([a, b]) => a === 'menu' && b === 'true'), rolAria);
      await foto(pag, 'dual-1280-menu-perfil');
      await pag.click('#menu [data-nov=open]');
      await pag.waitForTimeout(400);
      const nov = await pag.evaluate(() => ({ abierto: document.querySelector('#nov').open, puntoAvatar: !!document.querySelector('#yo-avatar .dot') }));
      ok('5 Novedades abre el diálogo y apaga el puntito del avatar', nov.abierto && !nov.puntoAvatar, nov);
      await pag.keyboard.press('Escape');
      await pag.waitForTimeout(300);
      await abrirMenu(pag, 'perfil');
      ok('5 con las Novedades vistas, el menú ya no tiene puntito', !(await pag.evaluate(() => !!document.querySelector('#menu .dot'))));
      await pag.click('#menu [data-m=datos]');
      await pag.waitForTimeout(400);
      ok('5 Mis datos abre Mi perfil', (await pag.evaluate(() => location.hash)) === '#perfil' && /Mi perfil/i.test(await pag.locator('#main h1').first().innerText()));
      await contexto.close();
      /* el Editor sin instructor vinculado: Mis datos muestra su cuenta; no tiene "Ver como" */
      const solo = await abrir(navegador, { rol: 'editor', ancho: 1280 });
      await abrirMenu(solo.pag, 'perfil');
      const menuSolo = await textoMenu(solo.pag);
      ok('5 Editor sin instructor: no hay "Ver como…"', !/Ver como/.test(menuSolo), menuSolo);
      await solo.pag.click('#menu [data-m=datos]');
      await solo.pag.waitForTimeout(400);
      const cuenta = await solo.pag.locator('#main').innerText();
      ok('5 Editor sin instructor: Mis datos muestra su correo y "no tiene un perfil de instructor"', /pablo@x\.com/i.test(cuenta) && /no tiene un perfil de instructor/.test(cuenta), cuenta.slice(0, 200));
      await solo.contexto.close();
      /* instructor: Ver como no aparece si no es Editor */
      const inst = await abrir(navegador, { rol: 'inst', ancho: 1280 });
      await abrirMenu(inst.pag, 'perfil');
      const menuInst = await textoMenu(inst.pag);
      ok('5 Instructor: rol "Instructor", sin "Ver como…" y con Cerrar sesión', /Instructor/.test(menuInst) && !/Ver como/.test(menuInst) && /Cerrar sesión/.test(menuInst), menuInst);
      await inst.contexto.close();
      /* alumno */
      const alu = await abrir(navegador, { rol: 'alumno', ancho: 390 });
      await abrirMenu(alu.pag, 'perfil');
      const menuAlu = await textoMenu(alu.pag);
      ok('5 Alumno: el menú tiene su nombre, "Cambiar de alumno", "Soy del equipo" y la versión; sin Novedades', /ana/i.test(menuAlu) && /Cambiar de alumno/.test(menuAlu) && /Soy del equipo/.test(menuAlu) && /Padel Gen v/.test(menuAlu) && !/Novedades/.test(menuAlu), menuAlu);
      await alu.pag.click('#menu [data-m=alumno]');
      await alu.pag.waitForTimeout(400);
      ok('5 Alumno: "Cambiar de alumno" abre la búsqueda de nombre', await alu.pag.evaluate(() => document.querySelector('#wel').open && !!document.querySelector('#wq')));
      await alu.contexto.close();
   }

   /* 6 · Esc y tocar afuera cierran los menús (y la barra agrandada) */
   {
      const { contexto, pag } = await abrir(navegador, { rol: 'dual', ancho: 1280 });
      await abrirMenu(pag, 'perfil');
      const abierto = await menuAbierto(pag);
      await pag.keyboard.press('Escape');
      await pag.waitForTimeout(200);
      const cerroEsc = !(await menuAbierto(pag)) && (await pag.evaluate(() => [...document.querySelectorAll('[data-menu=perfil]')].every(b => b.getAttribute('aria-expanded') === 'false')));
      await abrirMenu(pag, 'mas');
      await pag.mouse.click(700, 600);
      await pag.waitForTimeout(200);
      const cerroAfuera = !(await menuAbierto(pag));
      await abrirMenu(pag, 'perfil');
      await abrirMenu(pag, 'mas');
      const unoSolo = await pag.evaluate(() => document.querySelector('#menu').dataset.tipo);
      ok('6 Esc y tocar afuera cierran el menú; solo hay uno abierto a la vez', abierto && cerroEsc && cerroAfuera && unoSolo === 'mas', { abierto, cerroEsc, cerroAfuera, unoSolo });
      /* teclado: la primera opción recibe el foco y las flechas la mueven */
      await pag.keyboard.press('Escape');
      await abrirMenu(pag, 'perfil');
      const primero = await pag.evaluate(() => document.activeElement?.dataset.m);
      await pag.keyboard.press('ArrowDown');
      const segundo = await pag.evaluate(() => document.activeElement?.dataset.m);
      ok('6 con el teclado: el menú toma el foco y las flechas pasan de una opción a otra', primero === 'datos' && segundo && segundo !== primero, { primero, segundo });
      await pag.keyboard.press('Escape');
      await contexto.close();
   }

   /* 7 · celular: barra abajo, sin barra horizontal, el último elemento no queda tapado */
   for (const ancho of [360, 390]) {
      for (const rol of ['editor', 'alumno']) {
         const { contexto, pag, errores } = await abrir(navegador, { rol, ancho, alto: 740, hash: rol === 'alumno' ? '#disponibles' : '#alumnos' });
         const datos = await pag.evaluate(async () => {
            const nav = document.querySelector('#barra'),
               caja = nav.getBoundingClientRect();
            window.scrollTo(0, document.documentElement.scrollHeight);
            await new Promise(r => setTimeout(r, 300));
            const ultimo = [...document.querySelector('#main').children].filter(x => x.getBoundingClientRect().height > 0).pop(),
               ur = ultimo.getBoundingClientRect(),
               cajaFinal = nav.getBoundingClientRect();
            return {
               posicion: getComputedStyle(nav).position,
               abajo: Math.round(caja.bottom) === innerHeight,
               ancho: Math.round(caja.width) === innerWidth,
               ultimoBottom: Math.round(ur.bottom),
               barraTop: Math.round(cajaFinal.top + 18),
               horizontal: document.documentElement.scrollWidth <= innerWidth + 1
            };
         });
         ok(
            `7 ${rol} (${ancho} px): la barra está fija abajo, ocupa todo el ancho, no hay barra horizontal y el último elemento no queda tapado`,
            datos.posicion === 'fixed' && datos.abajo && datos.ancho && datos.horizontal && datos.ultimoBottom <= datos.barraTop,
            datos
         );
         await foto(pag, `${rol}-${ancho}-abajo`);
         ok(`7 ${rol} (${ancho} px): sin errores en la consola`, errores.length === 0, errores);
         await contexto.close();
      }
   }

   /* 8 · compu: barra angosta (1024) que se agranda por encima del contenido, y ancha (1440) */
   {
      const { contexto, pag } = await abrir(navegador, { rol: 'editor', ancho: 1024, hash: '#semana' });
      const medida = () =>
         pag.evaluate(() => ({
            barra: Math.round(document.querySelector('#barra').getBoundingClientRect().width),
            contenido: Math.round(document.querySelector('#main').getBoundingClientRect().left),
            textos: [...document.querySelectorAll('#barra .et')].some(e => e.offsetParent && e.getBoundingClientRect().width > 0),
            boton: (() => {
               const b = document.querySelector('#agrandar');
               return b.offsetParent ? b.getAttribute('aria-label') : null;
            })()
         }));
      const angosta = await medida();
      ok('8 1024 px: barra angosta de 84 px, solo íconos y botón "Agrandar menú"', angosta.barra === 84 && !angosta.textos && angosta.boton === 'Agrandar menú', angosta);
      await foto(pag, 'editor-1024-angosta');
      await pag.click('#agrandar');
      await pag.waitForTimeout(700);
      const agrandada = await medida();
      ok('8 1024 px: "Agrandar menú" abre la barra a 264 px por encima, sin empujar el contenido', agrandada.barra === 264 && agrandada.contenido === angosta.contenido && agrandada.textos, { angosta, agrandada });
      await foto(pag, 'editor-1024-agrandada');
      await pag.keyboard.press('Escape');
      await pag.waitForTimeout(700);
      ok('8 1024 px: Esc cierra la barra agrandada', (await medida()).barra === 84);
      await pag.click('#agrandar');
      await pag.waitForTimeout(600);
      await pag.mouse.click(900, 700);
      await pag.waitForTimeout(700);
      ok('8 1024 px: tocar afuera también la cierra', (await medida()).barra === 84);
      /* el toque cayó sobre una clase del Calendario: se cierra su ventana */
      await pag.evaluate(() => document.querySelector('#dlg')?.open && document.querySelector('#dlg').close());
      await pag.click('#agrandar');
      await pag.waitForTimeout(600);
      await pag.click('#barra [data-tab=cobros]');
      await pag.waitForTimeout(800);
      ok('8 1024 px: elegir una sección también la cierra', (await medida()).barra === 84 && (await pag.evaluate(() => location.hash)) === '#cobros');
      await contexto.close();
      const ancha = await abrir(navegador, { rol: 'editor', ancho: 1440 });
      const dato = await ancha.pag.evaluate(() => ({
         barra: Math.round(document.querySelector('#barra').getBoundingClientRect().width),
         contenido: Math.round(document.querySelector('#main').getBoundingClientRect().left),
         boton: !!document.querySelector('#agrandar').offsetParent,
         conPadelGen: /con Padel Gen/.test(document.querySelector('.barra-marca').innerText),
         logo: document.querySelector('#logo').textContent.trim()
      }));
      ok('8 1440 px: barra ancha de 264 px, contenido a 40 px de ella, con botón "Achicar menú", logo "CM" y "con Padel Gen"', dato.barra === 264 && dato.contenido === 16 + 264 + 40 && dato.boton && dato.conPadelGen && dato.logo === 'CM', dato);
      await foto(ancha.pag, 'editor-1440-ancha');
      await ancha.contexto.close();
   }

   /* 9 · la burbuja termina sobre la sección elegida (celular y compu) */
   for (const [ancho, rol] of [
      [390, 'editor'],
      [1280, 'editor'],
      [390, 'alumno']
   ]) {
      const { contexto, pag } = await abrir(navegador, { rol, ancho });
      const destino = rol === 'alumno' ? 'disponibles' : 'cobros';
      await pag.click(`#barra [data-tab=${destino}]`);
      await pag.waitForTimeout(900);
      const dato = await pag.evaluate(() => {
         const burbuja = document.querySelector('#burbuja').getBoundingClientRect(),
            actual = document.querySelector('#barra [aria-current=page]'),
            referencia = (innerWidth < 900 ? actual.querySelector('.icw') : actual).getBoundingClientRect();
         return {
            dx: Math.abs(burbuja.left + burbuja.width / 2 - (referencia.left + referencia.width / 2)),
            dy: Math.abs(burbuja.top + burbuja.height / 2 - (referencia.top + referencia.height / 2)),
            tab: actual.dataset.tab
         };
      });
      ok(`9 ${rol} (${ancho} px): después de cambiar a ${destino}, la burbuja queda centrada sobre esa sección`, dato.tab === destino && dato.dx <= 2 && dato.dy <= 2, dato);
      await contexto.close();
   }

   /* 10 · con "reducir movimiento" no hay transiciones ni animaciones mayores a 1 ms en la barra y los menús */
   {
      const { contexto, pag } = await abrir(navegador, { rol: 'editor', ancho: 390, movimiento: 'reduce' });
      await abrirMenu(pag, 'perfil');
      const dato = await pag.evaluate(() => {
         const segundos = texto => texto.split(',').map(x => parseFloat(x) * (x.trim().endsWith('ms') ? 0.001 : 1));
         const elementos = ['#barra', '#barra [data-tab]', '#barra .burbuja', '#barra .barra-nueva', '#barra .icw svg', '#menu', '#menu .menu-op'].map(q => document.querySelector(q)).filter(Boolean);
         return elementos
            .flatMap(e => {
               const estilo = getComputedStyle(e);
               return [...segundos(estilo.transitionDuration), ...segundos(estilo.animationDuration)].map(v => [e.className || e.id || e.tagName, v]);
            })
            .filter(([, v]) => v > 0.0011);
      });
      ok('10 con reducir movimiento no queda ninguna transición ni animación mayor a 1 ms en la barra ni en los menús', dato.length === 0, dato);
      await contexto.close();
   }

   /* 11 · las direcciones viejas siguen abriendo su pantalla */
   {
      const equipo = await abrir(navegador, { rol: 'editor', ancho: 1280, hash: '#semana' });
      const sem = await equipo.pag.evaluate(() => ({ h1: document.querySelector('#main h1').textContent, grilla: !!document.querySelector('.cal-grid'), pestanas: [...document.querySelectorAll('.calendario-tabs a')].map(a => a.textContent + (a.classList.contains('on') ? '*' : '')), marcada: document.querySelector('#barra [aria-current]')?.dataset.tab }));
      ok('11 #semana abre el Calendario con sus dos pestañas (Semana marcada) y la barra marca Calendario', /calendario/i.test(sem.h1) && sem.grilla && sem.pestanas.join() === 'Semana*,Lugares libres' && sem.marcada === 'semana', sem);
      await foto(equipo.pag, 'editor-1280-calendario');
      await equipo.pag.click('.calendario-tabs [data-sub=disponibles]');
      await equipo.pag.waitForTimeout(500);
      const disp = await equipo.pag.evaluate(() => ({ hash: location.hash, h1: document.querySelector('#main h1').textContent, pestanas: [...document.querySelectorAll('.calendario-tabs a')].map(a => a.textContent + (a.classList.contains('on') ? '*' : '')), marcada: document.querySelector('#barra [aria-current]')?.dataset.tab }));
      ok('11 la pestaña "Lugares libres" abre #disponibles y la barra sigue marcando Calendario', disp.hash === '#disponibles' && /lugares libres/i.test(disp.h1) && disp.pestanas.join() === 'Semana,Lugares libres*' && disp.marcada === 'semana', disp);
      await equipo.pag.evaluate(() => (location.hash = 'disponibles'));
      await equipo.contexto.close();
      const alu = await abrir(navegador, { rol: 'alumno', ancho: 390, hash: '#mis' });
      const mis = await alu.pag.evaluate(() => ({ h1: document.querySelector('#main h1').textContent, tabs: document.querySelectorAll('.calendario-tabs').length, marcada: document.querySelector('#barra [aria-current]')?.dataset.tab }));
      ok('11 #mis abre Mis clases para el alumno, sin pestañas de Calendario', /hola/i.test(mis.h1) && mis.tabs === 0 && mis.marcada === 'mis', mis);
      await alu.pag.evaluate(() => (location.hash = 'disponibles'));
      await alu.pag.waitForTimeout(500);
      const lug = await alu.pag.evaluate(() => ({ h1: document.querySelector('#main h1').textContent, tabs: document.querySelectorAll('.calendario-tabs').length, marcada: document.querySelector('#barra [aria-current]')?.dataset.tab }));
      ok('11 #disponibles abre "Lugares" para el alumno (sección propia, sin pestañas)', /^lugares$/i.test(lug.h1.trim()) && lug.tabs === 0 && lug.marcada === 'disponibles', lug);
      await alu.contexto.close();
      /* una dirección que no existe cae en la sección de entrada */
      const rara = await abrir(navegador, { rol: 'editor', ancho: 1280, hash: '#nada' });
      ok('11 una dirección rara cae en Inicio', await rara.pag.evaluate(() => document.querySelector('#barra [aria-current]')?.dataset.tab === 'inicio'));
      await rara.contexto.close();
   }

   /* extra 1 · como Instructor: crear una clase desde el + y guardarla */
   {
      const { contexto, pag, errores } = await abrir(navegador, { rol: 'inst', ancho: 390 });
      const antes = await pag.evaluate(() => Object.keys(window.__DB['agendas/i1'].clases || {}).length);
      await abrirMenu(pag, 'nueva');
      await pag.click('#menu [data-m=clase]');
      await pag.waitForTimeout(400);
      await pag.evaluate(() => document.querySelector('#df').requestSubmit());
      await pag.waitForTimeout(400);
      await pag.click('.salida [data-x=vacioGuardar]'); // 2.1.0: sin alumnos pregunta antes de guardar
      await pag.waitForTimeout(600);
      const despues = await pag.evaluate(() => Object.keys(window.__DB['agendas/i1'].clases || {}).length);
      ok('extra Instructor: crear una clase desde el + y guardarla suma una clase a su agenda', despues === antes + 1, { antes, despues, errores });
      await contexto.close();
   }
   /* extra 2 · como Editor: abrir Cobros y Ajustes desde la navegación */
   {
      const { contexto, pag, errores } = await abrir(navegador, { rol: 'editor', ancho: 1280 });
      await pag.click('#barra [data-tab=cobros]');
      await pag.waitForTimeout(600);
      const cobros = await pag.evaluate(() => ({ h1: document.querySelector('#main h1').textContent, tabla: !!document.querySelector('#cobDeb'), marcada: document.querySelector('#barra [aria-current]')?.dataset.tab }));
      await abrirMenu(pag, 'mas');
      await pag.click('#menu [data-m=ajustes]');
      await pag.waitForTimeout(600);
      const ajustes = await pag.evaluate(() => ({ h1: document.querySelector('#main h1').textContent, sedes: /Sede/i.test(document.querySelector('#main').innerText) }));
      ok('extra Editor: abre Cobros desde la barra y Ajustes desde ⋯', /cobros/i.test(cobros.h1) && cobros.tabla && cobros.marcada === 'cobros' && /ajustes/i.test(ajustes.h1) && ajustes.sedes && errores.length === 0, { cobros, ajustes, errores });
      await contexto.close();
   }

   await navegador.close();
   console.log(`\n${total - fallos}/${total} OK${fallos ? ', ' + fallos + ' FAIL' : ''}`);
   process.exit(fallos ? 1 : 0);
})().catch(error => {
   console.log('FAIL la prueba se cortó  → ' + String(error.message).split('\n')[0]);
   process.exit(1);
});
