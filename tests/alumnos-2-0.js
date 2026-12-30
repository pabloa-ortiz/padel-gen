/* Pruebas de la pantalla Alumnos 2.0 (C4). Uso:
   node tests/alumnos-2-0.js <carpeta-con-index.html> [carpeta-capturas]
   Hace falta Node y Playwright (ver tests/LEEME.md). Firebase va simulado con tests/mock-reg.js. Reloj fijo: jueves
   3-12-2026 10:00.
   Chequeos: 1 lista y buscador por comienzo de palabra, 2 Mis alumnos / Academia, 3 cada filtro y Quitar filtros,
   4 Ordenar por categoría e invertir, 5 la fila muestra los días de sus turnos y "Fijo", 6 ficha en celular y compu,
   7 asistencia del mes (1 falta a tiempo y 1 tarde), 8 el alta guarda los mismos campos que la 1.5.0, 9 Guardar apagado
   y pregunta al salir, 10 Completar datos de punta a punta, 11 Eliminar con confirmación, 12 vacío y sin resultados,
   13 sin barra horizontal a 360 y ficha junto a la lista a 1440. Más: Pagos solo donde Cobros los muestra, Anotar
   deuda, sin conexión, sin errores en la consola. */
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');
const [CARPETA, CAPTURAS] = process.argv.slice(2);
if (!CARPETA) {
   console.log('Uso: node tests/alumnos-2-0.js <carpeta-con-index.html> [carpeta-capturas]');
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

/* abre la app: rol 'editor' (pablo@x.com), 'editor-vinculado' (pablo@x.com con ficha del instructor i1) o 'inst'
   (inst@x.com = instructor i1); extra = JS que se suma al simulador para dejar datos de prueba */
async function abrir(navegador, { rol = 'editor', ancho = 1440, alto = 900, extra = '' } = {}) {
   const celular = ancho < 900;
   const contexto = await navegador.newContext({
      viewport: { width: ancho, height: alto },
      isMobile: celular,
      hasTouch: celular,
      timezoneId: 'America/Argentina/Buenos_Aires'
   });
   contexto.setDefaultTimeout(4000);
   const correo = rol === 'inst' ? 'inst@x.com' : 'pablo@x.com';
   const vinculo = rol === 'editor-vinculado';
   await contexto.addInitScript(
      ([mail, vincular]) => {
         if (sessionStorage.getItem('init')) return;
         sessionStorage.setItem('init', '1');
         localStorage.setItem('mockEmail', mail);
         if (vincular) localStorage.setItem('mockLink', '1');
      },
      [correo, vinculo]
   );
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
   pag.on('pageerror', e => errores.push(process.env.DBG ? e.stack : e.message));
   pag.on('console', m => {
      if (m.type() === 'error' && !/ERR_FAILED|Failed to load resource/.test(m.text())) errores.push(m.text());
   });
   await pag.clock.setFixedTime(new Date('2026-12-03T10:00:00-03:00'));
   await pag.goto('http://app.test/index.html#alumnos');
   await pag.waitForTimeout(900);
   await pag.waitForFunction(() => !document.querySelector('#bv.saliendo'), null, { timeout: 4000 }).catch(() => {}); // 2.0 detalles: la pelota ya llegó
   return { contexto, pag, errores };
}
const esperar = (pag, ms = 300) => pag.waitForTimeout(ms);
const foto = async (pag, nombre) => {
   if (!CAPTURAS) return;
   fs.mkdirSync(CAPTURAS, { recursive: true });
   await pag.screenshot({ path: path.join(CAPTURAS, nombre + '.png') });
};
const db = (pag, ruta) => pag.evaluate(r => (window.__DB[r] === undefined ? null : JSON.parse(JSON.stringify(window.__DB[r]))), ruta);
const filas = pag => pag.locator('#aluBody .alu-fila');
const nombres = pag => pag.$$eval('#aluBody .alu-nom', n => n.map(x => x.textContent.trim()));
const visible = (pag, selector) => pag.evaluate(s => { const e = document.querySelector(s); return !!e && e.offsetParent !== null; }, selector);
const sinBarra = pag => pag.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1);
const abrirFicha = async (pag, id) => {
   await pag.click(`#aluBody [data-a=aluVer][data-id="${id}"]`);
   await esperar(pag);
};
const buscar = async (pag, texto) => {
   await pag.fill('#aq', texto);
   await esperar(pag, 200);
};
/* datos de prueba para la asistencia del mes: a-8 va los martes, miércoles y jueves a las 08:00; el martes 1 faltó a
   tiempo, el miércoles 2 faltó tarde y hoy (jueves 3, 10:00) ya vino a la de las 08:00 */
const EXTRA_ASISTENCIA = `(()=>{const ag=DB['agendas/i1'];
 for(const [c,d] of [['x2',1],['x3',2],['x4',3]])ag.clases[c]={dia:d,desde:'2026-11-30',hora:'08:00',sede:'s1',cupo:4,alumnos:['a-8'],notas:''};
 ag.exc['x2|2026-12-01']={ausentes:['a-8'],aviso:{'a-8':'ok'}};ag.exc['x3|2026-12-02']={ausentes:['a-8'],aviso:{'a-8':'tarde'}};
 DB['publico/i1']=toPublic(ag)})();`;

(async () => {
   if (process.env.DBG) {
      const n = await chromium.launch();
      const { pag, errores } = await abrir(n, { rol: 'inst', extra: "DB['agendas/i1'].clases={};DB['agendas/i1'].exc={};DB['publico/i1']=toPublic(DB['agendas/i1']);" });
      await pag.waitForTimeout(500);
      console.log((await pag.evaluate(() => document.body.innerText)).slice(0, 300), await pag.evaluate(() => ({ v: !!document.querySelector('#aluVer'), c: document.querySelector('.alu') && document.querySelector('.alu').className })), errores);
      await n.close();
      return;
   }
   const nav = await chromium.launch();

   /* 1 · lista y buscador */
   {
      const { contexto, pag, errores } = await abrir(nav);
      ok('1 la lista tiene los 9 alumnos como filas', (await filas(pag).count()) === 9, await filas(pag).count());
      ok('1 por defecto va por nombre (apellido A a Z): Acosta primero', (await nombres(pag))[0] === 'Zoe Acosta', await nombres(pag));
      await buscar(pag, 'jua pe');
      ok('1 "jua pe" encuentra a Juan Pérez (comienzo de cada palabra)', (await nombres(pag)).join() === 'Juan Pérez', await nombres(pag));
      await buscar(pag, 'GOMEZ');
      ok('1 sin tildes ni mayúsculas: "GOMEZ" encuentra a Ana Gómez', (await nombres(pag)).join() === 'Ana Gómez', await nombres(pag));
      await buscar(pag, 'ome');
      ok('1 en el medio de la palabra no encuentra (solo por comienzo)', (await filas(pag).count()) === 0);
      ok('1 sin errores en la consola', errores.length === 0, errores);
      await contexto.close();
   }

   /* 2 · Mis alumnos / Academia */
   {
      const ed = await abrir(nav);
      ok('2 el Editor sin ficha de instructor no ve el selector', (await ed.pag.locator('.alu-ambito').count()) === 0);
      await ed.contexto.close();
      const inst = await abrir(nav, { rol: 'inst' });
      const pulsado = await inst.pag.$$eval('.alu-ambito button', b => b.filter(x => x.getAttribute('aria-pressed') === 'true').map(x => x.dataset.v));
      ok('2 el instructor arranca en "Mis alumnos"', pulsado.join() === 'mis', pulsado);
      ok('2 "Mis alumnos" son los 5 con turno con él (a-1, a-2, a-3, a-4, a-6)', (await filas(inst.pag).count()) === 5, await nombres(inst.pag));
      await inst.pag.click('[data-a=aluAmbito][data-v=academia]');
      await esperar(inst.pag);
      ok('2 "Academia" muestra a los 9', (await filas(inst.pag).count()) === 9);
      await foto(inst.pag, 'alumnos-1440-instructor');
      await inst.contexto.close();
      const vin = await abrir(nav, { rol: 'editor-vinculado' });
      ok('2 el Editor vinculado también arranca en "Mis alumnos" (5)', (await filas(vin.pag).count()) === 5 && (await vin.pag.locator('.alu-ambito').count()) === 1);
      await vin.contexto.close();
   }

   /* 3 · filtros y Quitar filtros */
   {
      const { contexto, pag } = await abrir(nav);
      const total = async () => filas(pag).count();
      ok('3 no hay "Quitar filtros" mientras no haya filtros', await pag.locator('#aluQuitar').isHidden());
      const textos = await pag.locator('select[data-af=cat] option').allInnerTexts();
      ok('3 las opciones de Categoría traen su cantidad ("7ma (2)")', textos.includes('7ma (2)') && textos[0] === 'Categoría', textos);
      await pag.selectOption('select[data-af=cat]', '7');
      await esperar(pag, 200);
      ok('3 Categoría = 7ma deja a 2', (await total()) === 2 && (await pag.locator('#aluQuitar').isVisible()));
      await pag.selectOption('select[data-af=obj]', 'recr');
      await esperar(pag, 200);
      ok('3 más Objetivo = Recreativo deja a 1 (Luis Díaz)', (await nombres(pag)).join() === 'Luis Díaz', await nombres(pag));
      await pag.click('[data-a=aluLimpiar]');
      await esperar(pag, 200);
      ok('3 "Quitar filtros" vuelve a los 9 y se esconde', (await total()) === 9 && (await pag.locator('#aluQuitar').isHidden()));
      await pag.selectOption('select[data-af=gen]', 'dama');
      await esperar(pag, 200);
      ok('3 "Juega en" Damas deja a las 4 damas', (await total()) === 4, await nombres(pag));
      await pag.selectOption('select[data-af=gen]', '');
      await pag.selectOption('select[data-af=pago]', 'clase');
      await esperar(pag, 200);
      ok('3 Pago = Por clase deja a los 9 (nadie tiene membresía)', (await total()) === 9);
      await pag.selectOption('select[data-af=pago]', '');
      await pag.click('[data-a=aluFalt]');
      await esperar(pag, 200);
      ok('3 "Datos sin cargar" deja a los 4 que tienen datos pendientes', (await total()) === 4, await nombres(pag));
      await pag.click('[data-a=aluLimpiar]');
      await esperar(pag, 200);
      ok('3 Quitar filtros también apaga "Datos sin cargar"', (await total()) === 9);
      await contexto.close();
   }

   /* 4 · ordenar */
   {
      const { contexto, pag } = await abrir(nav);
      const categorias = () => pag.$$eval('#aluBody .alu-fila', r => r.map(x => x.querySelector('.alu-cat')?.innerText.trim() || 'Sin categoría'));
      await pag.selectOption('select[data-as]', 'cat');
      await esperar(pag, 200);
      let c = await categorias();
      ok('4 Ordenar por Categoría: 1ra primero y los sin categoría al final', c[0] === '1ra' && c[c.length - 1] === 'Sin categoría', c);
      await pag.click('[data-a=aluInv]');
      await esperar(pag, 200);
      c = await categorias();
      ok('4 invertir: Inicial primero (los sin categoría siguen al final)', c[0] === 'Inicial' && c[c.length - 1] === 'Sin categoría', c);
      await pag.selectOption('select[data-as]', 'cla');
      await esperar(pag, 200);
      const primero = (await nombres(pag))[0];
      ok('4 Ordenar por Clases por semana: Ana Gómez (2 turnos) va primero', primero === 'Ana Gómez', await nombres(pag));
      await contexto.close();
   }

   /* 5 · la fila */
   {
      const { contexto, pag } = await abrir(nav);
      const fila = id => pag.locator(`#aluBody .alu-fila:has([data-id="${id}"])`);
      const ana = await fila('a-1').innerText();
      ok('5 Ana: muestra "Miércoles y jueves", su categoría y "Fijo"', /Miércoles y jueves/.test(ana) && /6ta/.test(ana) && /Fijo/i.test(ana), ana);
      const bruno = await fila('a-5').innerText();
      ok('5 Bruno (sin turnos y sin datos): "Sin turno fijo", sin "Fijo" y con "Sin cargar"', /Sin turno fijo/.test(bruno) && !/\bFijo\b/i.test(bruno.replace('Sin turno fijo', '')) && /Sin cargar/i.test(bruno), bruno);
      await contexto.close();
   }

   /* 6 · ficha en celular y compu */
   {
      const cel = await abrir(nav, { ancho: 390, alto: 800 });
      await abrirFicha(cel.pag, 'a-1');
      ok('6 celular: la ficha ocupa la pantalla con "Volver" y la lista se esconde', (await visible(cel.pag, '#aluVer')) && !(await visible(cel.pag, '.alu-lista')) && (await visible(cel.pag, '.alu-volver')));
      const texto = await cel.pag.locator('#aluVer').innerText();
      ok('6 la ficha trae Próxima clase, Sus turnos, Asistencia, Categoría, Editar y Eliminar', ['Próxima clase', 'Sus turnos', 'Asistencia del mes', 'Categoría', 'Editar', 'Eliminar'].every(t => new RegExp(t, 'i').test(texto)), texto.slice(0, 300));
      ok('6 la próxima clase de Ana es hoy a las 10:00 (la que está en curso)', /Hoy 10:00/i.test(await cel.pag.locator('.alu-prox').innerText()), await cel.pag.locator('.alu-prox').innerText());
      ok('6 tiene una sola tarjeta hueso', (await cel.pag.locator('#main .hueso').count()) === 1);
      await foto(cel.pag, 'alumnos-390-ficha');
      await cel.pag.click('.alu-volver');
      await esperar(cel.pag);
      ok('6 celular: "Volver" deja la lista', (await visible(cel.pag, '.alu-lista')) && !(await visible(cel.pag, '#aluVer')));
      await abrirFicha(cel.pag, 'a-5');
      const sin = await cel.pag.locator('.alu-prox').innerText();
      ok('6 sin turnos: "No tiene ninguna clase asignada." con "Sumar a una clase"', /No tiene ninguna clase asignada\./i.test(sin) && /Sumar a una clase/i.test(sin), sin);
      ok('6 sin errores en el celular', cel.errores.length === 0, cel.errores);
      await cel.contexto.close();
      const pc = await abrir(nav, { ancho: 1440 });
      await abrirFicha(pc.pag, 'a-1');
      ok('6 compu: la ficha queda a la derecha de la lista (se ven las dos, sin "Volver" ni "Cerrar")', (await visible(pc.pag, '#aluVer')) && (await visible(pc.pag, '.alu-lista')) && !(await visible(pc.pag, '.alu-volver')) && !(await visible(pc.pag, '.alu-cerrar')));
      await foto(pc.pag, 'alumnos-1440-ficha');
      ok('6 compu: la ficha queda siempre a la derecha (sin "Cerrar"); al abrir otro alumno cambia de ficha', await (async () => {
        await abrirFicha(pc.pag, 'a-2');
        return (await pc.pag.locator('.alu-fila.on .alu-main').getAttribute('data-id')) === 'a-2' && (await pc.pag.locator('#aluVer').count()) === 1;
      })());
      await pc.contexto.close();
   }

   /* 7 · asistencia del mes */
   {
      const { contexto, pag } = await abrir(nav, { extra: EXTRA_ASISTENCIA });
      await abrirFicha(pag, 'a-8');
      const bloque = await pag.locator('#aluVer .alu-asis').innerText();
      const faltas = await pag.locator('#aluVer .alu-sec:has(.alu-asis) .estado').allInnerTexts();
      ok('7 asistencia: vino a 1 de 3 clases (33 %)', /33\s*%/.test(bloque) && /Vino a 1 de 3 clases/.test(bloque), bloque);
      ok('7 asistencia: 1 avisó a tiempo y 1 avisó tarde (sin "sin aviso")', faltas.join('|') === '1 avisó a tiempo|1 avisó tarde', faltas);
      const mes = await pag.evaluate(async () => {
         const f = await import('/js/vistas/ficha-alumno.js?v=2.0.0');
         return f.asistenciaDelMes('a-8', '2026-12-03');
      });
      ok('7 asistenciaDelMes devuelve la misma cuenta', mes.vino === 1 && mes.aTiempo === 1 && mes.tarde === 1 && mes.sin === 0 && mes.total === 3, mes);
      await contexto.close();
   }

   /* 8 · alta (mismos campos que la 1.5.0) y 9 · Guardar apagado y pregunta al salir */
   {
      const { contexto, pag, errores } = await abrir(nav);
      await pag.click('[data-a=aluNew]');
      await esperar(pag);
      ok('8 el alta abre una ventana con Nombre, Apellido, Teléfono, categoría, objetivo, "Sexo (M o F)" y Pago', await pag.evaluate(() => !!document.querySelector('#aluDlg[open] #uN') && ['uc', 'uo', 'ug', 'up'].every(n => document.querySelectorAll('#aluForm input[name=' + n + ']').length > 0)));
      ok('9 sin cambios, Guardar está apagado', await pag.locator('#aluGuardar').isDisabled());
      await pag.fill('#uN', 'Prueba');
      ok('9 al escribir se enciende Guardar', await pag.locator('#aluGuardar').isEnabled());
      await pag.click('[data-a=aluCancel] >> nth=1');
      await esperar(pag, 200);
      ok('9 con cambios, Cancelar pregunta "¿Guardar los cambios?"', await pag.locator('#aluPregunta').isVisible());
      await pag.click('[data-a=aluPreg][data-r=seguir]');
      ok('9 "Seguir editando" vuelve al formulario con lo escrito', (await pag.inputValue('#uN')) === 'Prueba' && !(await pag.locator('#aluPregunta').isVisible()));
      await pag.click('[data-a=aluCancel] >> nth=1');
      await pag.click('[data-a=aluPreg][data-r=descartar]');
      await esperar(pag, 200);
      ok('9 "Descartar" cierra la ventana y no escribe nada', (await pag.locator('#aluDlg[open]').count()) === 0 && (await pag.evaluate(() => window.__WRITES.length)) === 0);
      await pag.click('[data-a=aluNew]');
      await esperar(pag);
      await pag.fill('#uN', 'Nuria');
      await pag.fill('#uA', 'Prueba');
      await pag.fill('#uT', '11 5555-1234');
      await pag.check('#aluForm input[name=uc][value="5"]');
      await pag.check('#aluForm input[name=ug][value=dama]');
      await pag.check('#aluForm input[name=uo][value=comp]');
      await foto(pag, 'alumnos-1440-alta');
      await pag.click('[data-a=aluSave]');
      await esperar(pag, 500);
      const id = await pag.evaluate(() => [...window.__WRITES].reverse().find(x => /^alumnos\/a-/.test(x.ruta)).ruta.split('/')[1]);
      const ficha = await db(pag, 'alumnos/' + id);
      ok('8 el alta guarda los mismos campos de siempre (nombre, apellido, telefono, cat, genero, obj, membresias)', JSON.stringify(Object.keys(ficha).sort()) === JSON.stringify(['apellido', 'cat', 'genero', 'membresias', 'nombre', 'obj', 'telefono']) && ficha.cat === '5' && ficha.genero === 'dama', ficha);
      const pub = await db(pag, 'alumnosPub/' + id);
      ok('8 y su copia pública (sin teléfono ni género)', pub && pub.nombre === 'Nuria Prueba' || pub.nombre === 'Nuria' && pub.obj === 'comp' && !('telefono' in pub) && !('genero' in pub), pub);
      ok('8 la ventana se cierra y la nueva aparece en la lista', (await pag.locator('#aluDlg[open]').count()) === 0 && (await nombres(pag)).includes('Nuria Prueba'));
      /* nombre repetido */
      await pag.click('[data-a=aluNew]');
      await esperar(pag);
      await pag.fill('#uN', 'Ana');
      await pag.fill('#uA', 'Gómez');
      ok('8 nombre repetido: aviso "Ya hay alguien con ese nombre" con "Ver ficha" (sin pedir teléfono)', (await pag.locator('#uDup').isVisible()) && (await pag.locator('#uDupVer').innerText()).length > 0);
      await pag.click('#uDupVer');
      await esperar(pag);
      ok('8 "Ver ficha" abre la ficha de esa persona', (await pag.locator('#aluVer h2').innerText()).toLowerCase().includes('ana gómez') && (await pag.locator('#aluDlg[open]').count()) === 0);
      /* edición: Cambiar categoría desde la ficha */
      await pag.click('#aluVer [data-a=aluEdit] >> nth=0');
      await esperar(pag);
      ok('8 editar abre el formulario con lo guardado', (await pag.inputValue('#uN')) === 'Ana' && (await pag.locator('#aluForm input[name=uc][value="6"]').isChecked()));
      ok('9 en la edición también arranca con Guardar apagado', await pag.locator('#aluGuardar').isDisabled());
      await pag.click('[data-a=aluCancel] >> nth=1');
      await esperar(pag, 200);
      ok('9 sin cambios, Cancelar cierra sin preguntar', (await pag.locator('#aluDlg[open]').count()) === 0);
      ok('8 sin errores en la consola', errores.length === 0, errores);
      await contexto.close();
   }

   /* 10 · Completar datos de punta a punta */
   {
      const { contexto, pag } = await abrir(nav);
      await pag.click('.alu-falt [data-a=compStart]');
      await esperar(pag);
      ok('10 aparece la tarjeta paso a paso con "Guardar y seguir" apagado', (await pag.locator('#compCard').isVisible()) && (await pag.locator('#compBtn').isDisabled()));
      let vueltas = 0;
      while (await pag.locator('#compBtn').count()) {
         for (const [nombre, valor] of [['cc', '4'], ['cg', 'dama'], ['co', 'recr']]) {
            const radio = pag.locator(`#compCard input[name=${nombre}][value="${valor}"]`);
            if (await radio.count()) await radio.check();
         }
         await pag.click('#compBtn');
         await esperar(pag, 400);
         if (++vueltas > 8) break;
      }
      const cierre = await pag.locator('#compCard').innerText();
      ok('10 al terminar dice "Completaste 4 alumnos"', /Completaste 4 alumnos/i.test(cierre) && vueltas === 4, [cierre, vueltas]);
      await pag.click('[data-a=compEnd]');
      await esperar(pag);
      ok('10 vuelve a la lista con "Todo completo"', /Todo completo/.test(await pag.locator('.alu-falt').innerText()));
      const pendientes = await pag.evaluate(() => Object.entries(window.__DB).filter(([k, v]) => /^alumnos\/a-/.test(k) && (!/^[1-9]$/.test(v.cat) || !v.genero || !v.obj)).length);
      ok('10 en Firebase no queda ninguno incompleto', pendientes === 0, pendientes);
      await contexto.close();
   }

   /* 11 · Eliminar con confirmación */
   {
      const { contexto, pag } = await abrir(nav);
      await abrirFicha(pag, 'a-1');
      await pag.click('#aluVer [data-a=aluDel]');
      await esperar(pag, 200);
      ok('11 si está en una clase no deja eliminar (y no pide confirmar)', (await db(pag, 'alumnos/a-1')) !== null && !/Seguro/i.test(await pag.locator('#aluVer [data-a=aluDel]').innerText()));
      await abrirFicha(pag, 'a-5');
      await pag.click('#aluVer [data-a=aluDel]');
      await esperar(pag, 200);
      ok('11 el primer toque pide confirmar ("¿Seguro? Tocá de nuevo") y no borra', /Seguro/i.test(await pag.locator('#aluVer [data-a=aluDel]').innerText()) && (await db(pag, 'alumnos/a-5')) !== null);
      await pag.click('#aluVer [data-a=aluDel]');
      await esperar(pag, 500);
      ok('11 el segundo toque borra la ficha y su copia pública y cierra la ficha', (await db(pag, 'alumnos/a-5')) === null && (await db(pag, 'alumnosPub/a-5')) === null && (await pag.locator('#aluVer [data-a=aluDel]').count()) <= 1 && (await pag.locator('.alu-fila[data-id="a-5"], .alu-main[data-id="a-5"]').count()) === 0);
      await contexto.close();
   }

   /* 12 · vacío y sin resultados */
   {
      const { contexto, pag } = await abrir(nav);
      await buscar(pag, 'zzzz');
      const t = await pag.locator('#aluBody').innerText();
      ok('12 sin resultados: "No hay alumnos con esos filtros" y "Quitar filtros"', /No hay alumnos con esos filtros/i.test(t) && /Quitar filtros/i.test(t), t);
      await pag.click('#aluBody [data-a=aluLimpiar]');
      await esperar(pag, 200);
      ok('12 "Quitar filtros" de ahí vuelve a la lista (y vacía el buscador)', (await filas(pag).count()) === 9 && (await pag.inputValue('#aq')) === '');
      await contexto.close();
      const vacio = await abrir(nav, { extra: "for(const k of Object.keys(DB))if(k.startsWith('alumnos/')||k.startsWith('alumnosPub/'))delete DB[k];" });
      const tv = await vacio.pag.locator('#aluBody').innerText();
      ok('12 sin alumnos: "Todavía no hay alumnos" con el botón "Nuevo alumno"', /Todavía no hay alumnos/i.test(tv) && (await vacio.pag.locator('#aluBody [data-a=aluNew]').count()) === 1, tv);
      await vacio.contexto.close();
      const inst2 = await abrir(nav, { rol: 'inst', extra: "DB['agendas/i1'].clases={};DB['agendas/i1'].exc={};DB['publico/i1']=toPublic(DB['agendas/i1']);" });
      const ti = await inst2.pag.locator('#aluBody').innerText();
      ok('12 instructor sin alumnos este mes: "Todavía no tenés alumnos este mes" y "Ver la academia"', /Todavía no tenés alumnos este mes/i.test(ti) && (await inst2.pag.locator('#aluBody [data-a=aluAcademia]').count()) === 1, ti);
      await inst2.pag.click('#aluBody [data-a=aluAcademia]');
      await esperar(inst2.pag, 200);
      ok('12 "Ver la academia" muestra a todos', (await filas(inst2.pag).count()) === 9);
      await inst2.contexto.close();
   }

   /* 13 · 360 y 1440 */
   {
      const chico = await abrir(nav, { ancho: 360, alto: 740 });
      ok('13 a 360 px la lista no tiene barra horizontal', await sinBarra(chico.pag));
      await abrirFicha(chico.pag, 'a-1');
      ok('13 a 360 px la ficha tampoco', await sinBarra(chico.pag));
      await chico.pag.click('.alu-volver');
      await chico.pag.click('[data-a=aluNew]');
      await esperar(chico.pag);
      ok('13 a 360 px el formulario sube como hoja y entra en pantalla', await chico.pag.evaluate(() => { const r = document.querySelector('#aluDlg').getBoundingClientRect(); return r.width <= innerWidth + 1 && r.bottom <= innerHeight + 1 && r.height > 300; }));
      await foto(chico.pag, 'alumnos-360-alta');
      await chico.contexto.close();
      const grande = await abrir(nav, { ancho: 1440 });
      await abrirFicha(grande.pag, 'a-2');
      ok('13 a 1440 px la lista y la ficha conviven sin barra horizontal', (await sinBarra(grande.pag)) && (await visible(grande.pag, '.alu-lista')) && (await visible(grande.pag, '#aluVer')));
      await grande.contexto.close();
   }

   /* Pagos, Anotar deuda y sin conexión */
   {
      const inst = await abrir(nav, { rol: 'inst' });
      await abrirFicha(inst.pag, 'a-1');
      ok('Pagos: el instructor ve "Pagos" en la ficha de un alumno suyo', /Pagos/.test(await inst.pag.locator('#aluVer').innerText()));
      await inst.pag.click('[data-a=aluAmbito][data-v=academia]');
      await esperar(inst.pag, 200);
      await abrirFicha(inst.pag, 'a-9');
      ok('Pagos: y no lo ve en la de uno que no es suyo (no aparece en sus Cobros)', !/Pagos/.test(await inst.pag.locator('#aluVer').innerText()));
      await inst.contexto.close();
      const { contexto, pag } = await abrir(nav);
      await abrirFicha(pag, 'a-1');
      ok('Pagos: el Editor la ve con "Al día" o "Debe" y el botón "Anotar deuda"', (await pag.locator('#aluVer .alu-deuda').count()) === 1 && (await pag.locator('#aluVer [data-a=aluDeuda]').count()) === 1);
      await pag.click('#aluVer [data-a=aluDeuda]');
      await esperar(pag, 600);
      ok('Anotar deuda abre la ventana de Cobros con el alumno elegido (2.0 C6)', (await pag.locator('#deuDlg[open]').count()) === 1 && /Ana/.test(await pag.locator('#deuDlg .deu-quien').textContent()));
      await contexto.close();
      const red = await abrir(nav);
      await red.pag.click('[data-a=aluNew]');
      await esperar(red.pag);
      await red.pag.fill('#uN', 'Sin red');
      await red.contexto.setOffline(true);
      await red.pag.evaluate(() => window.dispatchEvent(new Event('offline')));
      await esperar(red.pag, 200);
      ok('sin conexión: Guardar queda apagado y avisa', (await red.pag.locator('#aluGuardar').isDisabled()) && /Sin conexión/.test(await red.pag.locator('#aluHint').innerText()));
      await red.contexto.close();
   }

   await nav.close();
   console.log(`\n${total - fallos}/${total} OK, ${fallos} FAIL`);
   process.exit(fallos ? 1 : 0);
})();
