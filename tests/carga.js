/* Prueba de la carga de la página (2.3.0) en el navegador, con Firebase simulado. Uso: node tests/carga.js . [capturas] */
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path');
const CARPETA = process.argv[2];
const MOCK = fs.readFileSync(path.join(__dirname, 'mock-reg.js'), 'utf8');
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml' };
let total = 0, fallos = 0;
const ok = (nombre, condicion, dato) => {
  total++;
  if (!condicion) fallos++;
  console.log((condicion ? 'OK   ' : 'FAIL ') + nombre + (condicion ? '' : '  → ' + JSON.stringify(dato)));
};
/* Firebase simulado que entrega los datos recién a los window.__demora ms (null = nunca) */
const LENTO = MOCK.replace('setTimeout(s,0)', 'window.__demora===null||setTimeout(s,window.__demora||0)');
async function abrir(b, { cel, rol = 'editor', demora = 0, sinModulos = false, moduloLento = 0 } = {}) {
  const ctx = await b.newContext({ viewport: cel ? { width: 390, height: 844 } : { width: 1440, height: 900 }, isMobile: !!cel, hasTouch: !!cel, timezoneId: 'America/Argentina/Buenos_Aires' });
  ctx.setDefaultTimeout(5000);
  await ctx.exposeFunction('__anotar', () => {});
  await ctx.addInitScript(([rol, demora]) => {
    window.__demora = demora;
    if (sessionStorage.getItem('init')) return;
    sessionStorage.setItem('init', '1');
    if (rol === 'editor') { localStorage.setItem('mockEmail', 'pablo@x.com'); localStorage.setItem('padelGen.equipoAdentro', '1'); localStorage.setItem('padelGen.rol', 'admin'); }
    if (rol === 'alumno') localStorage.setItem('agendaPadel.alumno', 'a-1');
    /* la visita ve la caída completa de la pelota: el simulador no tiene que marcar "hoy ya cayó" */
    if (rol === 'visita') localStorage.setItem('mockPelotaCompleta', '1');
  }, [rol, demora]);
  await ctx.route('**/*', async q => {
    const u = q.request().url();
    if (u.includes('gstatic.com/firebasejs')) {
      if (sinModulos) return q.abort();
      if (moduloLento) await new Promise(r => setTimeout(r, moduloLento));
      return q.fulfill({ body: LENTO, contentType: 'text/javascript' });
    }
    if (!u.startsWith('http://app.test/')) return q.abort();
    const f = u.slice(16).split('?')[0].split('#')[0] || 'index.html';
    if (f === 'config.js') return q.fulfill({ contentType: 'text/javascript', body: "export const FIREBASE_CONFIG={apiKey:'x'};export const ADMIN_EMAILS=['pablo@x.com'];" });
    try { return q.fulfill({ body: fs.readFileSync(path.join(CARPETA, f)), contentType: MIME[path.extname(f)] || 'text/plain' }); } catch { return q.fulfill({ status: 404 }); }
  });
  const p = await ctx.newPage(), errores = [];
  /* hora fija: si no, la próxima clase cambia según cuándo se corre y su texto puede ocupar un renglón más */
  await p.clock.setFixedTime(new Date('2026-12-31T10:00:00-03:00'));
  p.on('pageerror', e => errores.push(e.message));
  return { ctx, p, errores };
}
/* ¿qué se ve? */
const vista = p =>
  p.evaluate(() => {
    const caja = document.getElementById('bv'), pelota = document.querySelector('.bv-bola');
    return {
      bienvenida: document.getElementById('wel').open,
      paso: caja.dataset.paso || '',
      clases: caja.className,
      pelota: !!pelota && getComputedStyle(pelota.closest('.bv-pos')).display !== 'none',
      esqueleto: !!document.querySelector('#main .esq-pant'),
      inicio: !!document.querySelector('#main .ini:not(.esq-pant .ini)'),
      sinDatos: document.body.classList.contains('sin-datos')
    };
  });
/* posición de las partes del Inicio, sirva de esqueleto o de pantalla */
const cajas = p =>
  p.evaluate(() =>
    Object.fromEntries(
      ['.enc', '.enc h1', '.ini-prox', '.ini-num', '.ini-avi', '.ini-hoy-lista', '.ini-fila', '.ini-estadisticas'].map(s => {
        const r = document.querySelector('#main ' + s)?.getBoundingClientRect();
        return [s, r && r.width ? [Math.round(r.x), Math.round(r.y), Math.round(r.width), s === '.ini-avi' || s === '.ini-hoy-lista' || s === '.ini-estadisticas' ? 0 : Math.round(r.height)] : null];
      })
    )
  );
const esperar = ms => new Promise(r => setTimeout(r, ms));
const CAPTURAS = process.argv[3];
const foto = async (p, nombre) => CAPTURAS && (await p.screenshot({ path: path.join(CAPTURAS, nombre + '.png') }));

(async () => {
  const b = await chromium.launch();
  {
    /* primer cuadro: los módulos tardan 1,5 s y ya se ve la pelota, sin nada de la app */
    const { ctx, p, errores } = await abrir(b, { cel: true, rol: 'visita', moduloLento: 1500 });
    p.goto('http://app.test/index.html');
    await p.waitForSelector('#bv[data-arranque]', { timeout: 3000 });
    let v = await vista(p);
    ok('primer cuadro: la pelota está, sin esperar a los módulos', v.bienvenida && v.pelota && /full|quick/.test(v.clases), v);
    ok('el HTML ya no trae la grilla vacía', (await p.locator('.esq-grilla').count()) === 0);
    await foto(p, 'carga-primer-cuadro');
    await p.waitForFunction(() => window.padelCargo);
    const tiempo = await p.evaluate(() => [...document.getAnimations()].filter(a => a.animationName?.startsWith('bvCae')).map(a => [a.animationName, a.currentTime]));
    ok('al cargar los módulos la pelota no vuelve a arrancar', tiempo.length === 2 && tiempo.every(([, t]) => t > 1200), tiempo);
    await p.waitForFunction(() => document.getElementById('bv').dataset.paso === 'entrada', null, { timeout: 6000 });
    v = await vista(p);
    ok('con datos pasa a la pantalla de elegir', v.bienvenida && !v.sinDatos, v);
    ok('sin errores', errores.length === 0, errores);
    await ctx.close();
  }
  for (const [demora, nombre] of [[1000, '1 s'], [4000, '4 s'], [8000, '8 s']]) {
    const { ctx, p, errores } = await abrir(b, { cel: false, demora });
    const inicio = Date.now();
    await p.goto('http://app.test/index.html');
    await p.waitForFunction(() => !document.getElementById('wel').open, null, { timeout: 12000 });
    const salio = Date.now() - inicio;
    const v = await vista(p);
    if (demora < 3000) ok(`datos a ${nombre}: entra cuando termina la animación, ya con datos`, v.inicio && salio < 4500, [v, salio]);
    else {
      ok(`datos a ${nombre}: a los 3 s entra con el esqueleto`, v.esqueleto && v.sinDatos && salio > 2800 && salio < 5000, [v, salio]);
      await p.waitForFunction(() => !document.body.classList.contains('sin-datos'), null, { timeout: 12000 });
      ok(`datos a ${nombre}: el esqueleto se reemplaza por Inicio`, (await vista(p)).inicio);
    }
    ok(`datos a ${nombre}: sin errores`, errores.length === 0, errores);
    await ctx.close();
  }
  for (const cel of [true, false]) {
    const donde = cel ? 'celular' : 'compu';
    const { ctx, p } = await abrir(b, { cel, demora: 6000 });
    await p.goto('http://app.test/index.html');
    await p.waitForFunction(() => !document.getElementById('wel').open, null, { timeout: 12000 });
    await esperar(900);
    const antes = await cajas(p);
    await foto(p, 'esqueleto-' + donde);
    await p.waitForFunction(() => !document.body.classList.contains('sin-datos'), null, { timeout: 12000 });
    await esperar(900);
    const despues = await cajas(p);
    await foto(p, 'cargado-' + donde);
    console.log('    ' + donde + ' esqueleto', JSON.stringify(antes));
    console.log('    ' + donde + ' cargado  ', JSON.stringify(despues));
    ok(`${donde}: el encabezado y la próxima clase no se mueven`, ['.enc', '.ini-prox'].every(s => String(antes[s]) === String(despues[s])), [antes, despues]);
    for (const tab of ['semana', 'alumnos', 'cobros', 'ajustes']) {
      await p.evaluate(() => (window.__demora = null));
      await ctx.addInitScript(() => {});
      const otra = await abrir(b, { cel, demora: null });
      await otra.p.goto('http://app.test/index.html#' + tab);
      await otra.p.waitForFunction(() => !document.getElementById('wel').open, null, { timeout: 12000 });
      await esperar(900);
      ok(`${donde}: #${tab} muestra su esqueleto`, (await vista(otra.p)).esqueleto && otra.errores.length === 0, otra.errores);
      await foto(otra.p, 'esqueleto-' + tab + '-' + donde);
      await otra.ctx.close();
    }
    await ctx.close();
  }
  {
    const { ctx, p } = await abrir(b, { cel: true, rol: 'visita', demora: 5000 });
    await p.goto('http://app.test/index.html');
    await esperar(3800);
    let v = await vista(p);
    ok('visita nueva: sigue en la pelota pasados los 3 s', v.bienvenida && v.paso === 'cargando', v);
    await p.waitForFunction(() => document.getElementById('bv').dataset.paso === 'entrada', null, { timeout: 8000 });
    ok('visita nueva: cuando hay datos, la pantalla de elegir', true);
    await ctx.close();
  }
  {
    const { ctx, p } = await abrir(b, { cel: true, sinModulos: true });
    await p.goto('http://app.test/index.html');
    await esperar(9000);
    ok('sin internet: antes de los 10 s sigue la pelota', (await p.locator('#bvReintentar').count()) === 0);
    await esperar(1800);
    ok('sin internet: a los 10 s se va la pelota y aparece "Reintentar"', (await p.locator('#bvReintentar').isVisible()) && !(await vista(p)).pelota);
    await foto(p, 'sin-internet');
    await ctx.close();
  }
  await b.close();
  console.log(`\n${total - fallos}/${total} OK`);
  process.exit(fallos ? 1 : 0);
})();
