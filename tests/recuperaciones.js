/* Pruebas en navegador de las recuperaciones (1.4.0 · C3). Uso: node recuperaciones.js <carpeta-con-index.html>
   Usa el mismo Firebase simulado que regresion.js (mock-reg.js). Hace falta Playwright.
   Reloj fijo: miércoles 2-12-2026, 10:00. Los alumnos con membresía son Ana (a-1), Luis (a-3) y Zoe (a-4). */
const { chromium } = require('playwright'); const fs = require('fs'); const path = require('path');
const W = process.argv[2];
if (!W) { console.log('Uso: node recuperaciones.js <carpeta-con-index.html>'); process.exit(2); }
const M = fs.readFileSync(path.join(__dirname, 'mock-reg.js'), 'utf8');
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json' };
let total = 0, fails = 0;
const ok = (n, c, x) => { total++; if (!c) fails++; console.log((c ? 'OK   ' : 'FAIL ') + n + (!c && x !== undefined ? '  → ' + JSON.stringify(x) : '')); };
async function abrir(b, email, ancho = 1280) {
  const ctx = await b.newContext({ viewport: { width: ancho, height: 900 }, timezoneId: 'America/Argentina/Buenos_Aires' });
  ctx.setDefaultTimeout(4000);
  await ctx.addInitScript(e => { if (e && !sessionStorage.getItem('init')) { localStorage.setItem('mockEmail', e); sessionStorage.setItem('init', '1'); } }, email);
  await ctx.route('**/*', async q => {
    const u = q.request().url();
    if (u.includes('gstatic.com/firebasejs')) return q.fulfill({ body: M, contentType: 'text/javascript' });
    if (u.startsWith('http://app.test/')) {
      const f = u.slice(16).split('?')[0].split('#')[0] || 'index.html';
      if (f === 'config.js') return q.fulfill({ contentType: 'text/javascript', body: "export const FIREBASE_CONFIG={apiKey:'x'};export const ADMIN_EMAILS=['pablo@x.com'];" });
      try { return q.fulfill({ body: fs.readFileSync(path.join(W, f)), contentType: MIME[path.extname(f)] || 'text/plain' }); } catch { return q.fulfill({ status: 404 }); }
    }
    return q.abort();
  });
  /* 2.0.0 C0: el CSS nuevo pone botones y títulos en mayúsculas (text-transform) y innerText devuelve el texto ya en mayúsculas; acá se apaga solo en la prueba para comparar el texto real */
  await ctx.addInitScript(() => addEventListener('DOMContentLoaded', () => { const e = document.createElement('style'); e.textContent = '*{text-transform:none!important}'; document.head.append(e); }));
  const p = await ctx.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message));
  await p.clock.setFixedTime(new Date('2026-12-02T10:00:00-03:00'));
  await p.goto('http://app.test/index.html'); await p.waitForTimeout(700);
  await p.waitForFunction(() => !document.querySelector('#bv.saliendo'), null, { timeout: 4000 }).catch(() => {}); // 2.0 detalles: la pelota ya llegó
  return { ctx, p, errs };
}
/* membresía vigente para Ana, Luis y Zoe (el mock no trae membresías) */
const darMembresias = p => p.evaluate(() => { for (const id of ['a-1', 'a-3', 'a-4']) window.__DB['alumnos/' + id].membresias = [{ desde: '2026-11-01', hasta: '' }]; window.__fire(); });
const abrirClase = async (p, inst, idClase, fecha) => {
  await p.evaluate(async ([i, c, f]) => { const d = await import('/js/dialogo-clase.js?v=2.1.0'); d.abrirClase({ vista: 'editar', idInstructor: i, idClase: c, fechaTexto: f }); }, [inst, idClase, fecha]);
  await p.waitForTimeout(150);
};
/* la cancelación de la fecha ya no se marca en el formulario de Editar sino en el detalle ("Cancelar esta fecha"); estas
   pruebas revisan la lógica de guardado, así que mueven el mismo campo del formulario sin pasar por el detalle */
const cancelarFecha = (p, on) => p.evaluate(on => { const e = document.querySelector('#df [name=cancD]'); e.checked = on; e.dispatchEvent(new Event('change', { bubbles: true })); }, on);
const elegirCancha = (p, v) => p.evaluate(v => { const e = document.querySelector(`#df [name=pagaCancha][value=${v}]`); e.checked = true; e.dispatchEvent(new Event('change', { bubbles: true })); }, v);
const guardar = async p => { for (let i = 0; i < 3 && await p.locator('#dlg[open]').count(); i++) { await p.evaluate(() => document.querySelector('#df').requestSubmit()); await p.waitForTimeout(300); } };
const exc = (p, inst, clave) => p.evaluate(([i, c]) => JSON.parse(JSON.stringify(window.__DB['agendas/' + i].exc[c] ?? null)), [inst, clave]);
const pubExc = (p, inst, clave) => p.evaluate(([i, c]) => JSON.parse(JSON.stringify(window.__DB['publico/' + i].exc[c] ?? null)), [inst, clave]);
const caja = (p, campo, i) => p.locator(`#df [data-rc="${campo}|${i}"]`);
const textoCaja = async (p, campo, i) => (await caja(p, campo, i).innerText()).replace(/\s+/g, ' ').trim();
const estadoFicha = async (p, campo, i) => { const b = caja(p, campo, i).locator('button'); return await b.count() ? [(await b.innerText()).trim(), await b.getAttribute('aria-pressed')] : null; };
const info = (p, id) => p.evaluate(async x => { const r = await import('/js/reglas.js?v=2.1.0'); const i = r.recuperacionesDe(x, '2026-12-02'); return { d: i.disponibles.length, u: i.usadas.length, v: i.vencidas.length, s: i.sinRespaldo.length }; }, id);

async function flujo(b, rol, email) {
  const { ctx, p, errs } = await abrir(b, email);
  try {
    await darMembresias(p);
    // ---- 1. falta a tiempo de un miembro → recup; no miembro → no
    await abrirClase(p, 'i1', 'c1', '2026-12-03');
    await p.click('#df button[data-x=falta][data-i="0"]'); await p.waitForTimeout(100);
    await guardar(p);
    let e = await exc(p, 'i1', 'c1|2026-12-03');
    ok(`${rol} 1 falta a tiempo de un miembro guarda recup ['a-1']`, e && e.ausentes.join() === 'a-1' && e.recup?.join() === 'a-1' && !e.usaRecup, e);
    let pe = await pubExc(p, 'i1', 'c1|2026-12-03');
    ok(`${rol} 1 publico/ lleva rc con el id, sin aviso ni nombres`, pe && pe.rc?.join() === 'a-1' && !('aviso' in pe) && !/Ana|G[óo]mez|Pérez/.test(JSON.stringify(pe)) && !('ru' in pe), pe);
    await abrirClase(p, 'i1', 'c1', '2026-12-03');
    await p.click('#df button[data-x=falta][data-i="1"]'); await p.waitForTimeout(100); // Juan: no es miembro
    await guardar(p);
    e = await exc(p, 'i1', 'c1|2026-12-03');
    ok(`${rol} 1 una falta de quien no tiene membresía no da recuperación (sigue solo a-1)`, e.ausentes.join() === 'a-1,a-2' && e.recup?.join() === 'a-1', e);
    // ---- 2. tarde / sin aviso → no
    await abrirClase(p, 'i1', 'c1', '2026-12-03');
    await p.click('#df button[data-x=aviso][data-i="0"][data-t=tarde]'); await guardar(p);
    e = await exc(p, 'i1', 'c1|2026-12-03');
    ok(`${rol} 2 cambiar a Tarde saca la recuperación (aún sin usar, no avisa nada)`, e.aviso?.['a-1'] === 'tarde' && !('recup' in e), e);
    await abrirClase(p, 'i1', 'c1', '2026-12-03');
    await p.click('#df button[data-x=aviso][data-i="0"][data-t=sin]'); await guardar(p);
    e = await exc(p, 'i1', 'c1|2026-12-03');
    ok(`${rol} 2 Sin aviso tampoco da recuperación`, !('recup' in e), e);
    await abrirClase(p, 'i1', 'c1', '2026-12-03');
    await p.click('#df button[data-x=aviso][data-i="0"][data-t=ok]'); await guardar(p);
    e = await exc(p, 'i1', 'c1|2026-12-03');
    ok(`${rol} 2 volver a "A tiempo" la devuelve`, e.recup?.join() === 'a-1' && !('aviso' in e && e.aviso['a-1']), e);
    // ---- 3. cancelar la fecha borra recup; reactivar la devuelve
    await abrirClase(p, 'i1', 'c1', '2026-12-03');
    await cancelarFecha(p, true); await guardar(p);
    e = await exc(p, 'i1', 'c1|2026-12-03');
    ok(`${rol} 3 cancelar la fecha ("Solo el …") borra recup`, e.cancelada === true && !('recup' in e) && e.ausentes.join() === 'a-1,a-2', e);
    pe = await pubExc(p, 'i1', 'c1|2026-12-03');
    ok(`${rol} 3 y publico/ ya no lleva rc`, !('rc' in pe), pe);
    ok(`${rol} 3 la clase cancelada no da recuperación (0 disponibles)`, (await info(p, 'a-1')).d === 0);
    await abrirClase(p, 'i1', 'c1', '2026-12-03');
    await cancelarFecha(p, false); await guardar(p);
    e = await exc(p, 'i1', 'c1|2026-12-03');
    ok(`${rol} 3 reactivar la fecha vuelve a dar la recuperación`, !e.cancelada && e.recup?.join() === 'a-1', e);
    // ---- 4. no se ofrece a los fijos de esa clase
    await abrirClase(p, 'i1', 'c1', '2026-12-03');
    ok(`${rol} 4 en su clase fija no hay ficha de recuperación (ni en Ana ni en Juan)`, (await textoCaja(p, 'al', 0)) === '' && (await textoCaja(p, 'al', 1)) === '');
    // ---- 5. esporádico: ficha marcada por defecto, se puede destildar
    await p.fill('#df [name=al2]', 'Ana Gómez'); await p.waitForTimeout(150);
    ok(`${rol} 5 Ana ya es fija de c1: tampoco se le ofrece como esporádica de la misma clase`, (await textoCaja(p, 'al', 2)) === '');
    await p.keyboard.press('Escape');
    await abrirClase(p, 'i1', 'c5', '2026-12-10');
    ok(`${rol} 5 sin alumno escrito no hay ficha`, (await textoCaja(p, 'al', 0)) === '');
    await p.fill('#df [name=al0]', 'Ana Gómez'); await p.waitForTimeout(150);
    ok(`${rol} 5 al agregar a Ana (otra clase, otra fecha) aparece "Usa recuperación, vence 18/12" MARCADA`, JSON.stringify(await estadoFicha(p, 'al', 0)) === JSON.stringify(['Usa recuperación, vence 18/12', 'true']), await estadoFicha(p, 'al', 0));
    await p.click('#df [data-rc="al|0"] button'); await p.waitForTimeout(100);
    ok(`${rol} 5 se puede destildar (paga aparte)`, (await estadoFicha(p, 'al', 0))?.[1] === 'false');
    await guardar(p);
    e = await exc(p, 'i1', 'c5|2026-12-10');
    ok(`${rol} 5 destildada: Ana queda de esporádica sin usaRecup`, e && e.extra.join() === 'a-1' && !('usaRecup' in e), e);
    ok(`${rol} 5 su recuperación sigue disponible`, (await info(p, 'a-1')).d === 1);
    await abrirClase(p, 'i1', 'c5', '2026-12-10');
    ok(`${rol} 5 al reabrir la ficha está sin marcar (no usa)`, (await estadoFicha(p, 'al', 0))?.[1] === 'false', await estadoFicha(p, 'al', 0));
    await p.click('#df [data-rc="al|0"] button'); await p.waitForTimeout(100);
    ok(`${rol} 5 el foco queda en la ficha`, await p.evaluate(() => document.activeElement?.dataset?.x) === 'recup');
    await guardar(p);
    e = await exc(p, 'i1', 'c5|2026-12-10');
    ok(`${rol} 5 marcada: usaRecup { a-1: 'i1|c1|2026-12-03' }`, e.usaRecup && JSON.stringify(e.usaRecup) === '{"a-1":"i1|c1|2026-12-03"}' && e.extra.join() === 'a-1', e);
    pe = await pubExc(p, 'i1', 'c5|2026-12-10');
    ok(`${rol} 5 publico/ lleva ru con ids, sin nombres`, pe && JSON.stringify(pe.ru) === '{"a-1":"i1|c1|2026-12-03"}' && !/Ana|G[óo]mez/.test(JSON.stringify(pe)), pe);
    let r = await info(p, 'a-1');
    ok(`${rol} 5 la recuperación pasa a "usada"`, r.d === 0 && r.u === 1 && r.s === 0, r);
    await abrirClase(p, 'i1', 'c5', '2026-12-10');
    ok(`${rol} 5 al reabrir marcada si hay usaRecup`, (await estadoFicha(p, 'al', 0))?.[1] === 'true', await estadoFicha(p, 'al', 0));
    await p.keyboard.press('Escape');
    // ---- 6. ficha del alumno (staff)
    await p.evaluate(() => { location.hash = '#alumnos'; }); await p.waitForTimeout(400);
    await p.click('button[data-a=aluVer][data-id="a-1"]'); await p.waitForTimeout(300);
    const ficha = (await p.locator('#aluVer').innerText()).replace(/\s+/g, ' ');
    ok(`${rol} 6 la ficha de Ana muestra "Usada el 10/12 (falta del 3/12)"`, ficha.includes('Recuperaciones') && ficha.includes('Usada el 10/12 (falta del 3/12)'), ficha.slice(-200));
    // ---- 7. otro instructor: Luis falta a tiempo en c3 (i1) y recupera en d1 (i2) (solo Editor puede escribir en la agenda de i2)
    await abrirClase(p, 'i1', 'c3', '2026-12-03');
    await p.click('#df button[data-x=falta][data-i="2"]'); await p.waitForTimeout(100); // Luis (a-3) ya estaba ausente: la desmarca
    await p.click('#df button[data-x=falta][data-i="2"]'); await p.waitForTimeout(100);
    await guardar(p);
    e = await exc(p, 'i1', 'c3|2026-12-03');
    ok(`${rol} 7 Luis (miembro) falta a tiempo en c3: recup ['a-3']`, e && e.ausentes.join() === 'a-3' && e.recup?.join() === 'a-3', e);
    if (rol === 'Editor') {
      await abrirClase(p, 'i2', 'd1', '2026-12-10');
      await p.fill('#df [name=al1]', 'Luis Díaz'); await p.waitForTimeout(150);
      ok(`${rol} 7 Luis en la clase de OTRO instructor: ficha marcada, vence 18/12`, JSON.stringify(await estadoFicha(p, 'al', 1)) === JSON.stringify(['Usa recuperación, vence 18/12', 'true']), await estadoFicha(p, 'al', 1));
      await guardar(p);
      e = await exc(p, 'i2', 'd1|2026-12-10');
      ok(`${rol} 7 guarda usaRecup en la agenda del otro instructor`, e && JSON.stringify(e.usaRecup) === '{"a-3":"i1|c3|2026-12-03"}' && e.extra.join() === 'a-3', e);
      const pub2 = await pubExc(p, 'i2', 'd1|2026-12-10');
      ok(`${rol} 7 publico/i2 lleva ru`, pub2 && JSON.stringify(pub2.ru) === '{"a-3":"i1|c3|2026-12-03"}', pub2);
      ok(`${rol} 7 Luis: recuperación usada, ninguna disponible`, (await info(p, 'a-3')).u === 1);
    }
    // ---- 8. reemplazo: Zoe falta a tiempo en e1 y reemplaza a Ana en c1
    await abrirClase(p, 'i1', 'e1', '2026-12-03');
    await p.click('#df button[data-x=falta][data-i="1"]'); await p.waitForTimeout(100); // slot 1 = Zoe (a-4)
    await guardar(p);
    e = await exc(p, 'i1', 'e1|2026-12-03');
    ok(`${rol} 8 Zoe (miembro) falta a tiempo en e1: recup ['a-4']`, e && e.ausentes.join() === 'a-4' && e.recup?.join() === 'a-4', e);
    await abrirClase(p, 'i1', 'c1', '2026-12-03');
    await p.fill('#df [name=rep0]', 'Zoe Acosta'); await p.waitForTimeout(150);
    ok(`${rol} 8 Zoe como REEMPLAZO de Ana: ficha marcada por defecto`, JSON.stringify(await estadoFicha(p, 'rep', 0)) === JSON.stringify(['Usa recuperación, vence 18/12', 'true']), await estadoFicha(p, 'rep', 0));
    await guardar(p);
    e = await exc(p, 'i1', 'c1|2026-12-03');
    ok(`${rol} 8 guarda reemp y usaRecup de la reemplazante`, e && e.reemp?.['a-4'] === 'a-1' && JSON.stringify(e.usaRecup) === '{"a-4":"i1|e1|2026-12-03"}' && e.recup?.join() === 'a-1', e);
    // ---- 9. sacar la falta de origen: aviso (no bloquea) y "⚠ sin respaldo"
    await abrirClase(p, 'i1', 'e1', '2026-12-03');
    await p.click('#df button[data-x=falta][data-i="1"]'); await p.waitForTimeout(100); // saca la falta de Zoe
    await p.evaluate(() => document.querySelector('#df').requestSubmit()); await p.waitForTimeout(300);
    const aviso = await p.locator('#df .warn').innerText().catch(() => '');
    ok(`${rol} 9 sacar una falta ya recuperada avisa antes de guardar (sin bloquear)`, aviso.includes('Esta falta de Zoe Acosta ya se recuperó el jue 3/12. Si la sacás, esa clase pasa a cobrarse aparte.') && await p.locator('#dlg[open]').count() === 1 && /Guardar igual/.test(await p.locator('#df footer .pri').innerText()), aviso);
    await guardar(p);
    e = await exc(p, 'i1', 'e1|2026-12-03');
    ok(`${rol} 9 con "Guardar igual" se guarda: sin falta y sin recup`, e === null || (!e.ausentes?.length && !('recup' in e)), e);
    r = await info(p, 'a-4');
    ok(`${rol} 9 la clase de Zoe del 3/12 queda "sin respaldo" (se cobra aparte)`, r.s === 1 && r.u === 0 && r.d === 0, r);
    await abrirClase(p, 'i1', 'c1', '2026-12-03');
    ok(`${rol} 9 en el diálogo: "⚠ Sin falta que la respalde, se cobra aparte" y sin ficha`, (await textoCaja(p, 'rep', 0)) === 'Sin falta que la respalde, se cobra aparte' && await caja(p, 'rep', 0).locator('.rc-aviso svg').count() === 1 && await caja(p, 'rep', 0).locator('button').count() === 0, await textoCaja(p, 'rep', 0));
    await p.keyboard.press('Escape');
    await p.evaluate(() => { location.hash = '#alumnos'; }); await p.waitForTimeout(300);
    await p.click('button[data-a=aluVer][data-id="a-4"]'); await p.waitForTimeout(300);
    const fichaZ = (await p.locator('#aluVer').innerText()).replace(/\s+/g, ' ');
    // 2.0 C4: el ⚠ de la ficha ahora es un ícono (js/iconos.js), así que el texto empieza en "Clase del 3/12"
    ok(`${rol} 9 la ficha de Zoe lo muestra: "Clase del 3/12 sin falta que la respalde: se cobra aparte" (con ícono de alerta)`, fichaZ.includes('Clase del 3/12 sin falta que la respalde: se cobra aparte') && await p.locator('#aluVer .rc-aviso svg').count() === 1, fichaZ.slice(-200));
    // ---- 10. sin respaldo pero con otra disponible: la ficha la ofrece
    await p.evaluate(() => { window.__DB['agendas/i1'].exc['c9|2026-12-02'] = { ausentes: ['a-4'], recup: ['a-4'] }; window.__fire(); });
    await abrirClase(p, 'i1', 'c1', '2026-12-03');
    ok(`${rol} 10 con el ⚠ y otra recuperación disponible, la ficha la ofrece (sin marcar)`, (await textoCaja(p, 'rep', 0)).startsWith('Sin falta que la respalde') && await caja(p, 'rep', 0).locator('.rc-aviso svg').count() === 1 && JSON.stringify(await estadoFicha(p, 'rep', 0)) === JSON.stringify(['Usa recuperación, vence 17/12', 'false']), await textoCaja(p, 'rep', 0));
    await p.click('#df [data-rc="rep|0"] button'); await guardar(p);
    e = await exc(p, 'i1', 'c1|2026-12-03');
    ok(`${rol} 10 al marcarla, usaRecup pasa a la nueva falta de origen`, JSON.stringify(e.usaRecup) === '{"a-4":"i1|c9|2026-12-02"}', e);
    r = await info(p, 'a-4');
    ok(`${rol} 10 y ya no queda nada sin respaldo`, r.s === 0 && r.u === 1, r);
    ok(`${rol} sin errores de página`, errs.length === 0, errs);
  } catch (er) { ok(`${rol} flujo completo`, false, String(er.message).split('\n')[0]); }
  await ctx.close();
}

async function alumnoMis(b, ancho, tag) {
  const { ctx, p, errs } = await abrir(b, null, ancho);
  try {
    await p.click('[data-w=alumno]'); await p.fill('#wb input', 'Ana'); await p.waitForTimeout(300); await p.click('[data-w=pick]'); await p.waitForTimeout(500);
    ok(`${tag} sin recuperaciones no hay tarjeta`, await p.locator('#recuperaciones').count() === 0);
    await p.evaluate(() => {
      window.__DB['instructores/i1'].telefono = '3434123456';
      window.__DB['publico/i1'].exc['c1|2026-11-26'] = { n: 1, aus: ['a-1'], rc: ['a-1'] };      // disponible: vence vie 11/12
      window.__DB['publico/i1'].exc['c2|2026-11-19'] = { n: 1, aus: ['a-1'], rc: ['a-1'] };      // usada el 25/11
      window.__DB['publico/i1'].exc['c9|2026-11-25'] = { n: 1, ru: { 'a-1': 'i1|c2|2026-11-19' } };
      window.__DB['publico/i1'].exc['c3|2026-11-26'] = { n: 1, rc: ['a-2'] };                    // de otro alumno: no se ve
      window.__fire();
    });
    await p.waitForTimeout(400);
    const t = (await p.locator('#recuperaciones').innerText()).replace(/\s+/g, ' ');
    ok(`${tag} tarjeta: "Tenés 1 clase para recuperar" con vencimiento y la falta de origen`, t.includes('Tenés 1 clase para recuperar Vence el vie 11/12 Por tu falta del jue 26/11'), t);
    ok(`${tag} tarjeta: "Recuperaste el mié 25/11"`, t.includes('Recuperaste el mié 25/11'), t);
    await p.click('#recuperaciones [data-a=recUsar]'); await p.waitForTimeout(500);
    ok(`${tag} "Usarla" lleva a Lugares con el aviso de la recuperación (2.0, C8)`, /Elegí una clase para tu recuperación\. Vence el vie 11\/12/.test(await p.locator('#luRec').innerText()));
    ok(`${tag} no se ven nombres de otros ni de instructores en rc/ru (solo ids)`, !/Juan|Luis|Zoe/.test(t));
    ok(`${tag} sin scroll horizontal`, await p.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1));
    ok(`${tag} sin errores de página`, errs.length === 0, errs);
  } catch (er) { ok(`${tag} flujo completo`, false, String(er.message).split('\n')[0]); }
  await ctx.close();
}

async function celular(b) {
  const { ctx, p, errs } = await abrir(b, 'pablo@x.com', 375);
  try {
    await darMembresias(p);
    await abrirClase(p, 'i1', 'c1', '2026-12-03');
    await p.click('#df button[data-x=falta][data-i="0"]'); await guardar(p);
    await abrirClase(p, 'i1', 'c5', '2026-12-10');
    await p.fill('#df [name=al0]', 'Ana Gómez'); await p.waitForTimeout(200);
    const caja0 = await p.locator('#df [data-rc="al|0"] button').boundingBox();
    ok('celular la ficha de recuperación entra en pantalla y se toca fácil (alto ≥ 40)', caja0 && caja0.x >= 0 && caja0.x + caja0.width <= 375 && caja0.height >= 40, caja0);
    ok('celular el diálogo no se desborda hacia los costados', await p.evaluate(() => { const f = document.querySelector('#df'); return f.scrollWidth <= f.clientWidth + 1; }));
    ok('celular sin errores de página', errs.length === 0, errs);
  } catch (er) { ok('celular flujo completo', false, String(er.message).split('\n')[0]); }
  await ctx.close();
}

(async () => {
  const b = await chromium.launch();
  await flujo(b, 'Editor', 'pablo@x.com');
  await flujo(b, 'Instructor', 'inst@x.com');
  await alumnoMis(b, 1280, 'Alumno compu');
  await alumnoMis(b, 375, 'Alumno celular');
  await celular(b);
  await b.close();
  console.log(`\n${total - fails}/${total} OK`);
  process.exit(fails ? 1 : 0);
})();
