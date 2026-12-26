/* Pruebas de la lista desplegable propia (js/selector.js). Uso: node tests/selector-2-0.js <carpeta-con-index.html>
   Chequeos: 1 se abre al tocar (panel en compu, hoja en celular), 2 elegir cambia el <select> y dispara change,
   3 la elegida está marcada, 4 Esc cierra y devuelve el foco, 5 teclado (Enter, flechas, Enter), 6 tocar afuera cierra,
   7 data-nativo queda con la del navegador, 8 roles de lector de pantalla, 9 dentro de un diálogo. */
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');
const CARPETA = process.argv[2];
if (!CARPETA) {
  console.log('Uso: node tests/selector-2-0.js <carpeta-con-index.html>');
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
/* abre la app como Editor en Alumnos con el ancho pedido */
async function abrir(navegador, ancho) {
  const celular = ancho < 900;
  const contexto = await navegador.newContext({ viewport: { width: ancho, height: 800 }, isMobile: celular, hasTouch: celular });
  contexto.setDefaultTimeout(4000);
  await contexto.addInitScript(() => {
    if (sessionStorage.getItem('init')) return;
    sessionStorage.setItem('init', '1');
    localStorage.setItem('mockEmail', 'pablo@x.com');
  });
  await contexto.route('**/*', async pedido => {
    const url = pedido.request().url();
    if (url.includes('gstatic.com/firebasejs')) return pedido.fulfill({ body: MOCK, contentType: 'text/javascript' });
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
  await pag.clock.setFixedTime(new Date('2026-12-03T10:00:00-03:00'));
  await pag.goto('http://app.test/index.html#alumnos');
  await pag.waitForTimeout(900);
  await pag.waitForFunction(() => !document.querySelector('#bv.saliendo'), null, { timeout: 4000 }).catch(() => {});
  return { contexto, pag, errores };
}
const orden = pag => pag.locator('select[data-as]:visible').first();
const listaAbierta = pag => pag.locator('.sel-caja:not(.saliendo)').count();

(async () => {
  const navegador = await chromium.launch();
  for (const [ancho, clase] of [[1280, 'sel-compu'], [390, 'sel-celu']]) {
    const { contexto, pag, errores } = await abrir(navegador, ancho);
    const rotulo = ancho + ' px';
    await orden(pag).click();
    await pag.waitForTimeout(250);
    ok(rotulo + ' 1 al tocar se abre la lista propia (' + clase + ')', (await pag.locator('.' + clase).count()) === 1);
    ok(rotulo + ' 8 es un listbox con opciones y aria-selected', (await pag.locator('[role=listbox] [role=option]').count()) === 3 && (await pag.locator('[role=option][aria-selected=true]').count()) === 1);
    ok(rotulo + ' 3 la elegida está marcada con .on', (await pag.locator('.sel-op.on').innerText()).trim().length > 0);
    ok(rotulo + ' 1 el campo avisa aria-expanded', (await orden(pag).getAttribute('aria-expanded')) === 'true');
    await pag.keyboard.press('Escape');
    await pag.waitForTimeout(250);
    ok(rotulo + ' 4 Esc cierra', (await listaAbierta(pag)) === 0);
    ok(rotulo + ' 4 el foco vuelve al campo', await orden(pag).evaluate(e => e === document.activeElement));
    await orden(pag).click();
    await pag.waitForTimeout(200);
    let cambios = 0;
    await pag.evaluate(() => { window.__cambios = 0; document.addEventListener('change', e => { if (e.target.matches('select[data-as]')) window.__cambios++; }); });
    await pag.locator('.sel-op', { hasText: 'Categoría' }).click();
    await pag.waitForTimeout(250);
    cambios = await pag.evaluate(() => window.__cambios);
    ok(rotulo + ' 2 elegir cambia el valor del <select>', (await orden(pag).inputValue()) === 'cat', await orden(pag).inputValue());
    ok(rotulo + ' 2 dispara un solo change', cambios === 1, cambios);
    ok(rotulo + ' 2 la lista se cierra', (await listaAbierta(pag)) === 0);
    await orden(pag).focus();
    await pag.keyboard.press('Enter');
    await pag.waitForTimeout(200);
    ok(rotulo + ' 5 Enter sobre el campo abre la lista', (await listaAbierta(pag)) === 1);
    ok(rotulo + ' 5 el foco queda en la opción elegida', await pag.evaluate(() => document.activeElement.classList.contains('on')));
    await pag.keyboard.press('ArrowDown');
    await pag.keyboard.press('Enter');
    await pag.waitForTimeout(250);
    ok(rotulo + ' 5 flecha y Enter eligen la siguiente', (await orden(pag).inputValue()) === 'cla', await orden(pag).inputValue());
    await orden(pag).click();
    await pag.waitForTimeout(200);
    await pag.mouse.click(ancho - 5, 5);
    await pag.waitForTimeout(250);
    ok(rotulo + ' 6 tocar afuera cierra', (await listaAbierta(pag)) === 0);
    ok(rotulo + ' sin errores de página', errores.length === 0, errores);
    await contexto.close();
  }
  /* 7 · data-nativo queda con la del navegador */
  {
    const { contexto, pag } = await abrir(navegador, 1280);
    await pag.evaluate(() => { const s = document.querySelector('select[data-as]'); s.setAttribute('data-nativo', ''); });
    await orden(pag).click({ force: true });
    await pag.waitForTimeout(200);
    ok('7 con data-nativo no se abre la lista propia', (await listaAbierta(pag)) === 0);
    await pag.keyboard.press('Escape');
    await contexto.close();
  }
  /* 9 · dentro de un diálogo (Nuevo alumno no tiene selects de lista; se usa el diálogo de clase vía +) */
  {
    const { contexto, pag } = await abrir(navegador, 1280);
    await pag.evaluate(() => document.querySelector('[data-menu="nueva"]')?.click());
    await pag.waitForTimeout(250);
    await pag.evaluate(() => document.querySelector('#menu [data-m="clase"]')?.click());
    await pag.waitForTimeout(500);
    const hay = await pag.locator('#dlg[open] select[name=hora]').count();
    if (hay) {
      await pag.locator('#dlg[open] select[name=hora]').click();
      await pag.waitForTimeout(250);
      ok('9 en un diálogo, la lista se abre adentro y se puede elegir', (await pag.locator('#dlg[open] .sel-caja').count()) === 1);
      await pag.locator('#dlg[open] .sel-op').nth(1).click();
      await pag.waitForTimeout(250);
      ok('9 elegir en el diálogo no lo cierra', (await pag.locator('#dlg[open]').count()) === 1);
    } else ok('9 el diálogo de clase tiene el campo Hora', false);
    await contexto.close();
  }
  await navegador.close();
  console.log(`\n${total - fallos}/${total} OK, ${fallos} FAIL`);
  process.exit(fallos ? 1 : 0);
})();
