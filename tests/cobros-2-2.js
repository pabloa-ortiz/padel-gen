/* Pruebas de Cobros 2.2.0 en navegador con Firebase simulado. Uso: node tests/cobros-2-2.js <carpeta-con-index.html> [capturas]
   Cubre, en celular (390) y compu (1440): los montos de las tres pestañas contra las cuentas de js/; que nada se escriba
   sin "Guardar cambios" y que al guardar sea una sola escritura; dos instructores; deuda de meses anteriores (días y
   orden); semana de cancha con dos instructores y una clase cancelada; sin conexión; listas vacías; nombres largos sin
   desbordar; "menos animaciones"; teclado y Escape; y el menú ⋯ (Copiar resumen / Enviar por WhatsApp) de cada modal.
   Reloj fijo: miércoles 23-12-2026, 12:00. */
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');
const W = process.argv[2];
const CAPTURAS = process.argv[3];
if (!W) {
  console.log('Uso: node cobros-2-2.js <carpeta-con-index.html> [capturas]');
  process.exit(2);
}
const MOCK = fs.readFileSync(path.join(__dirname, 'mock-reg.js'), 'utf8');
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json' };
let total = 0,
  fallos = 0;
const ok = (nombre, condicion, dato) => {
  total++;
  if (!condicion) fallos++;
  console.log((condicion ? 'OK   ' : 'FAIL ') + nombre + (!condicion && dato !== undefined ? '  → ' + JSON.stringify(dato) : ''));
};
const plata = n => '$' + String(Math.round(n)).replace(/\B(?=(\d{3})+$)/g, '.');

async function abrir(navegador, { correo = 'pablo@x.com', ancho = 1440, movimientoReducido = false } = {}) {
  const celular = ancho < 900;
  const contexto = await navegador.newContext({
    viewport: { width: ancho, height: celular ? 844 : 900 },
    isMobile: celular,
    hasTouch: celular,
    timezoneId: 'America/Argentina/Buenos_Aires',
    reducedMotion: movimientoReducido ? 'reduce' : 'no-preference'
  });
  contexto.setDefaultTimeout(4000);
  await contexto.addInitScript(c => {
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: { writeText: t => ((window.__copiado = t), Promise.resolve()) }
    });
    if (sessionStorage.getItem('init')) return;
    sessionStorage.setItem('init', '1');
    localStorage.setItem('mockEmail', c);
    localStorage.setItem('mockLink', '1');
  }, correo);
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
      return pedido.fulfill({ body: fs.readFileSync(path.join(W, archivo)), contentType: MIME[path.extname(archivo)] || 'text/plain' });
    } catch {
      return pedido.fulfill({ status: 404 });
    }
  });
  const pag = await contexto.newPage(),
    errores = [];
  pag.on('pageerror', e => errores.push(e.message));
  await pag.clock.setFixedTime(new Date('2026-12-23T12:00:00-03:00'));
  await pag.goto('http://app.test/index.html');
  await pag.waitForTimeout(900);
  await pag.evaluate(() => {
    const D = window.__DB,
      tramo = (p, c) => [{ desde: '07:00', hasta: '23:00', ...(p ? { p } : { c }) }];
    D['config/main'].precios = [
      { desde: '2026-11', desc: [10, 15, 20], sedes: { s1: tramo([22000, 16000, 12000, 12000]), s2: tramo([18000, 16000, 12000, 9000]) } }
    ];
    D['config/main'].academiaInst = 'i1';
    D['instructores/i1'].nombre = 'Pablo Ortiz';
    D['privado/main'] = {
      canchas: [{ desde: '2026-11', ayudante: 30, comisiones: { s1: 10, s2: 20 }, sedes: { s1: tramo(null, 10000), s2: tramo(null, 5000) } }]
    };
    D['alumnos/a-3'].telefono = '3434123456';
    D['agendas/i1'].clases = {
      j: { dia: 3, desde: '2026-11-01', hora: '10:00', sede: 's1', cupo: 4, alumnos: ['a-3', 'a-2', 'a-7'], notas: 'NOTA PRIVADA' },
      m: { dia: 0, desde: '2026-11-01', hora: '18:00', sede: 's2', cupo: 4, alumnos: ['a-1', 'a-4', 'a-6'], notas: '' }
    };
    D['agendas/i1'].exc = { 'j|2026-12-10': { cancelada: true, cancha: 'si' } };
    for (const dia of ['07', '14', '21', '28']) D['agendas/i1'].exc['m|2026-12-' + dia] = { ayudante: 'i2' };
    D['instructores/i2'].nombre = 'Martín Gómez';
    D['instructores/i2'].telefono = '3434000111';
    D['agendas/i2'].clases = {
      x: { dia: 3, desde: '2026-11-01', hora: '18:00', sede: 's1', cupo: 4, alumnos: ['a-3', 'a-8'], notas: '' }
    };
    D['agendas/i1'].cobros = {
      '2026-11': { creada: '2026-11-01', adeudaClase: { 'a-2': { 'j|2026-11-12': true } } },
      '2026-12': { creada: '2026-12-01', adeudaClase: { 'a-3': { 'j|2026-12-17': true } } }
    };
    D['agendas/i2'].cobros = { '2026-12': { creada: '2026-12-01', adeudaClase: { 'a-3': { 'x|2026-12-17': true } } } };
    window.__fire();
  });
  await pag.evaluate(() => (location.hash = 'cobros'));
  await pag.waitForTimeout(900);
  return { contexto, pag, errores };
}

const esperar = (pag, ms = 350) => pag.waitForTimeout(ms);
const texto = async (pag, sel) => ((await pag.locator(sel).first().textContent()) || '').replace(/\s+/g, ' ').trim();
const escrituras = pag => pag.evaluate(() => window.__WRITES.length);
const db = (pag, ruta) => pag.evaluate(r => JSON.parse(JSON.stringify(window.__DB[r] ?? null)), ruta);
const sinDesborde = pag =>
  pag.evaluate(() => {
    const dialogo = document.querySelector('#cobm[open] .cobm-cuerpo');
    return document.documentElement.scrollWidth <= innerWidth + 1 && (!dialogo || dialogo.scrollWidth <= dialogo.clientWidth + 1);
  });
const tocarTarjeta = async (pag, clave) => {
  await pag.click(`.ctar[data-k="${clave}"] .ctar-abre`, { position: { x: 30, y: 25 } });
  await esperar(pag);
};
const cerrar = async pag => {
  await pag.click('#cobm [data-mc=cerrar]');
  const descartar = pag.locator('#cobm .salida button', { hasText: 'Descartar' });
  if (await descartar.count()) await descartar.click();
  await esperar(pag);
};
/* abre el menú ⋯, copia y devuelve { texto, enlace } */
const resumen = async pag => {
  await pag.click('#cobm [data-mc=menu]');
  await esperar(pag, 250);
  const enlace = await pag.getAttribute('#cobm [data-mc=whatsapp]', 'href');
  await pag.click('#cobm [data-mc=copiar]');
  await esperar(pag, 1200);
  return { texto: await pag.evaluate(() => window.__copiado), enlace };
};
const foto = async (pag, nombre) => {
  if (!CAPTURAS) return;
  fs.mkdirSync(CAPTURAS, { recursive: true });
  await pag.screenshot({ path: path.join(CAPTURAS, nombre + '.png') });
};

async function recorrido(navegador, ancho) {
  const tag = ancho < 900 ? 'celular' : 'compu',
    { contexto, pag, errores } = await abrir(navegador, { ancho });
  try {
    /* Alumnos */
    const cuentas = await pag.evaluate(async () => {
      const c = await import('/js/cobros.js?v=2.3.0');
      const filas = ['i1', 'i2'].flatMap(id => c.cobrosDelMes('2026-12', id, '2026-12-23'));
      return { debe: filas.reduce((s, f) => s + f.debe + f.deudaAnterior, 0) };
    });
    ok(`${tag} Alumnos: "Lo que deben" = las cuentas de cobros.js`, (await texto(pag, '#cobDeb')) === plata(cuentas.debe), [await texto(pag, '#cobDeb'), cuentas.debe]);
    const orden = await pag.locator('#cobLista .ctar').evaluateAll(l => l.map(e => e.dataset.k));
    ok(`${tag} orden: primero la deuda más vieja (la de noviembre) y un alumno con dos instructores es una sola tarjeta`, orden.join() === 'a-2,a-3', orden);
    ok(`${tag} los días de la deuda vieja se cuentan desde la clase de noviembre (41)`, /41 días/.test(await texto(pag, '.ctar[data-k="a-2"]')), await texto(pag, '.ctar[data-k="a-2"]'));
    ok(`${tag} la tarjeta dice el mes viejo`, /Nov/i.test(await texto(pag, '.ctar[data-k="a-2"]')));
    await foto(pag, `alumnos-${tag}`);
    let antes = await escrituras(pag);
    await tocarTarjeta(pag, 'a-3');
    await foto(pag, `alumnos-modal-${tag}`);
    ok(`${tag} la cuenta tiene un bloque por instructor`, (await pag.locator('#cobm .cobm-bloque').count()) === 2);
    ok(`${tag} sin cambios, "Guardar cambios" está apagado`, await pag.locator('#cobm [data-mc=guardar]').isDisabled());
    await pag.locator('#cobm .mk-fila[data-k="clase|i1|j|2026-12-17"]').click();
    await esperar(pag);
    const parcial = await resumen(pag);
    ok(`${tag} el resumen refleja la marca sin guardar y no trae notas`, !/NOTA PRIVADA/.test(parcial.texto) && (parcial.texto.match(/17 dic/g) || []).length === 1, parcial.texto);
    ok(`${tag} WhatsApp va al teléfono del alumno`, parcial.enlace.startsWith('https://wa.me/5493434123456?text='), parcial.enlace);
    await cerrar(pag);
    ok(`${tag} cerrar y descartar no escribe nada`, (await escrituras(pag)) === antes);
    await tocarTarjeta(pag, 'a-3');
    await pag.locator('#cobm [data-mc=todo][data-k=i1]').click();
    await pag.locator('#cobm [data-mc=todo][data-k=i2]').click();
    await pag.locator('#cobm [data-mc=guardar]').click();
    await esperar(pag, 600);
    const guardadas = [await db(pag, 'agendas/i1'), await db(pag, 'agendas/i2')],
      marcas = guardadas.map(a => a.cobros?.['2026-12']?.adeudaClase);
    ok(`${tag} guardar salda a los dos instructores en una sola escritura (2 agendas + 2 copias)`, !marcas[0] && !marcas[1] && (await escrituras(pag)) - antes === 4, [marcas, (await escrituras(pag)) - antes]);
    ok(`${tag} después de guardar la ventana se cierra y la tarjeta ya no está`, !(await pag.locator('#cobm[open]').count()) && !(await pag.locator('.ctar[data-k="a-3"]').count()));
    /* teclado y Escape */
    await pag.locator('.ctar[data-k="a-2"] .ctar-abre').focus();
    await pag.keyboard.press('Enter');
    await esperar(pag);
    ok(`${tag} Enter abre la cuenta`, (await pag.locator('#cobm[open]').count()) === 1);
    await pag.click('#cobm [data-mc=menu]');
    await esperar(pag, 250);
    await pag.keyboard.press('Escape');
    await esperar(pag, 250);
    ok(`${tag} Escape cierra primero el menú ⋯`, (await pag.locator('#cobm[open]').count()) === 1 && !(await pag.locator('#cobm .cobm-menu').isVisible()));
    await pag.keyboard.press('Escape');
    await esperar(pag);
    ok(`${tag} y otro Escape cierra la ventana`, (await pag.locator('#cobm[open]').count()) === 0);
    /* Cancha: la semana 7-13 en s1 tiene a los dos y una cancelada */
    await pag.click('[data-v=canchas]');
    await esperar(pag, 600);
    const cancha = await pag.evaluate(async () => {
      const c = await import('/js/canchas.js?v=2.3.0');
      return c.resumenDeCanchas(['i1', 'i2'].flatMap(id => c.canchasDelMes(id, '2026-12')));
    });
    ok(`${tag} Cancha: falta, total y pagado = canchas.js`, (await texto(pag, '#canFal')) === plata(cancha.falta) && (await texto(pag, '#canTot')) === plata(cancha.total) && (await texto(pag, '#canPag')) === plata(cancha.pagado), cancha);
    await foto(pag, `cancha-${tag}`);
    antes = await escrituras(pag);
    await tocarTarjeta(pag, '2026-12-07|s1');
    ok(`${tag} la semana muestra una fila por instructor`, (await pag.locator('#cobm .mk-fila').count()) === 2);
    await pag.click('#cobm [data-mc=clases]');
    await esperar(pag);
    const [si, no] = await Promise.all(['Sí', 'No'].map(t => pag.locator('#cobm .csn', { hasText: t }).boundingBox()));
    ok(`${tag} Sí y No van en la misma fila`, Math.abs(si.y - no.y) < 2, [si, no]);
    ok(`${tag} la cancelada pregunta "¿Se paga la cancha?"`, (await pag.locator('#cobm .csn').count()) === 2);
    await foto(pag, `cancha-modal-${tag}`);
    const deCancha = await resumen(pag);
    ok(`${tag} resumen de cancha para el club: horarios, total, sin nombres ni pagos, sin destinatario`, /^Hola, te paso las canchas de .+ del 7 al 13 de diciembre:\n\nJueves 10: 10:00 \(cancelada\), 18:00\n\n2 horas\nTotal: \$20\.000$/.test(deCancha.texto) && !/Pablo|Martín|pagad|Falta/.test(deCancha.texto) && deCancha.enlace.startsWith('https://wa.me/?text='), deCancha);
    await pag.locator('#cobm .csn', { hasText: 'No' }).click();
    await esperar(pag);
    ok(`${tag} si uno queda sin horas, "Pagaron todos" no hace falta`, (await pag.locator('#cobm [data-mc=todos]').count()) === 0);
    await pag.locator('#cobm .mk-fila[data-k=i2]').click();
    await esperar(pag);
    ok(`${tag} en la cancha nada se escribe antes de guardar`, (await escrituras(pag)) === antes);
    await pag.click('#cobm [data-mc=guardar]');
    await esperar(pag, 600);
    const [a1, a2] = [await db(pag, 'agendas/i1'), await db(pag, 'agendas/i2')];
    ok(`${tag} guarda la respuesta y lo pagado con el monto que queda (Martín $10.000)`, a1.exc['j|2026-12-10'].cancha === 'no' && a2.pagoCanchas?.['2026-12-07|s1']?.m === 10000 && !a1.pagoCanchas?.['2026-12-07|s1']?.m, [a1.exc['j|2026-12-10'], a1.pagoCanchas, a2.pagoCanchas]);
    /* Comisiones */
    await pag.click('[data-v=ganancias]');
    await esperar(pag, 600);
    await pag.click('.cob-vista ~ * [data-v=mias], [data-v=mias] >> visible=true').catch(() => {});
    await pag.selectOption('select[data-ci]', 'i1').catch(() => {});
    await esperar(pag, 600);
    const g = await pag.evaluate(async () => (await import('/js/ganancias.js?v=2.3.0')).gananciasDelMes('i1', '2026-12', '2026-12-23', {}));
    ok(`${tag} Comisiones: la ganancia = ganancias.js`, (await texto(pag, '#ganQue')) === plata(g.queda), [await texto(pag, '#ganQue'), g.queda]);
    await foto(pag, `comisiones-${tag}`);
    ok(`${tag} entra (+) la comisión y sale (−) el ayudante, con su etiqueta`, (await pag.locator('#ganCont [aria-label=Entra]').count()) === 1 && (await pag.locator('#ganCont [aria-label=Sale]').count()) === 1);
    antes = await escrituras(pag);
    for (const [clave, nombre, busca] of [
      ['com|i2', 'comision', /^Hola Martín! Te paso la comisión de diciembre:[\s\S]*🔴 Pagás: \$[\d.]+ \(estimado\)$/],
      ['ayu|i1|i2', 'ayudante', /^Hola Martín! Te paso tus clases como ayudante de diciembre:[\s\S]*🟢 Recibís: \$[\d.]+ \(estimado\)$/]
    ]) {
      await tocarTarjeta(pag, clave);
      await foto(pag, `${nombre}-modal-${tag}`);
      const r = await resumen(pag);
      ok(`${tag} resumen de ${nombre} y WhatsApp a la otra persona`, busca.test(r.texto) && r.enlace.startsWith('https://wa.me/5493434000111?text='), r);
      ok(`${tag} el modal de ${nombre} no se desborda`, await sinDesborde(pag));
      await cerrar(pag);
    }
    await pag.click('.cnum-abre');
    await esperar(pag);
    await foto(pag, `ganancias-modal-${tag}`);
    const dg = await resumen(pag);
    ok(`${tag} resumen de ganancias con el total`, dg.texto.startsWith(`Mis ganancias de diciembre: ${plata(g.queda)} (estimado)`), dg.texto);
    ok(`${tag} el modal de ganancias es solo lectura`, !(await pag.locator('#cobm [data-mc=guardar]').isVisible()));
    await cerrar(pag);
    ok(`${tag} mirar no escribe nada`, (await escrituras(pag)) === antes);
    /* nombres largos */
    await pag.evaluate(() => {
      window.__DB['instructores/i2'].nombre = 'Maximiliano Bartolomé Etchegaray de los Santos';
      window.__DB['alumnos/a-2'].nombre = 'Juan Sebastián Echeverría Lizarralde Gutiérrez';
      window.__DB['config/main'].sedes[0].nombre = 'Complejo Deportivo Municipal Paraná Soccer Club Norte';
      window.__fire();
    });
    await esperar(pag);
    let entra = await sinDesborde(pag);
    for (const [vista, clave] of [['alumnos', 'a-2'], ['canchas', '2026-12-14|s1'], ['ganancias', 'ayu|i1|i2']]) {
      await pag.click(`[data-v=${vista}]`);
      await esperar(pag, 500);
      entra = entra && (await sinDesborde(pag));
      await tocarTarjeta(pag, clave);
      entra = entra && (await sinDesborde(pag));
      await cerrar(pag);
    }
    ok(`${tag} nombres largos sin desbordar (listas y modales)`, entra);
    /* sin conexión */
    await contexto.setOffline(true);
    await esperar(pag, 500);
    await tocarTarjeta(pag, 'ayu|i1|i2');
    await pag.click('#cobm .mk-fila');
    await esperar(pag);
    ok(`${tag} sin conexión no se puede guardar`, await pag.locator('#cobm [data-mc=guardar]').isDisabled());
    await cerrar(pag);
    await contexto.setOffline(false);
    ok(`${tag} sin errores de página`, errores.length === 0, errores);
  } catch (e) {
    ok(`${tag} recorrido completo`, false, String(e.message).split('\n').slice(0, 3).join(' '));
  }
  await contexto.close();
}

async function ayudanteEInstructor(navegador) {
  const { contexto, pag, errores } = await abrir(navegador, { correo: 'inst2@x.com', ancho: 390 });
  try {
    await pag.click('[data-v=ganancias]');
    await esperar(pag, 600);
    ok('ayudante: ve "Como ayudante" y su comisión como salida', (await pag.locator('.ctar[data-k="como|i1|i2"]').count()) === 1 && (await pag.locator('#ganCont [aria-label=Sale]').count()) === 1);
    await tocarTarjeta(pag, 'como|i1|i2');
    ok('ayudante: "Como ayudante" es de solo lectura', (await pag.locator('#cobm .mk-fila').isDisabled()) && !(await pag.locator('#cobm [data-mc=guardar]').isVisible()));
    await foto(pag, 'como-ayudante-celular');
    await cerrar(pag);
    ok('ayudante: sin errores de página', errores.length === 0, errores);
  } catch (e) {
    ok('ayudante flujo', false, String(e.message).split('\n')[0]);
  }
  await contexto.close();
}

async function vacioYSinAnimar(navegador) {
  const { contexto, pag, errores } = await abrir(navegador, { movimientoReducido: true });
  try {
    await tocarTarjeta(pag, 'a-3');
    const animadas = await pag.evaluate(() => document.querySelector('#cobm').getAnimations({ subtree: true }).filter(a => a.effect.getTiming().duration > 1).length);
    ok('"menos animaciones": la ventana no anima', animadas === 0, animadas);
    await cerrar(pag);
    await pag.evaluate(() => {
      window.__DB['agendas/i1'].clases = {};
      window.__DB['agendas/i2'].clases = {};
      delete window.__DB['agendas/i1'].cobros;
      delete window.__DB['agendas/i2'].cobros;
      window.__DB['agendas/i1'].exc = {};
      window.__fire();
    });
    await esperar(pag);
    ok('sin nada: Alumnos dice "Nadie debe nada"', /Nadie debe nada/.test(await texto(pag, '#cobNadie')));
    await pag.click('[data-v=canchas]');
    await esperar(pag, 500);
    ok('sin nada: Cancha lo dice', /No hay clases en este mes/.test(await texto(pag, '#canBody')));
    await pag.click('[data-v=ganancias]');
    await esperar(pag, 500);
    ok('sin nada: Comisiones lo dice', /No hay comisiones ni ayudantes/.test(await texto(pag, '#ganCont')));
    ok('vacío: sin errores de página', errores.length === 0, errores);
  } catch (e) {
    ok('vacío flujo', false, String(e.message).split('\n')[0]);
  }
  await contexto.close();
}

(async () => {
  const navegador = await chromium.launch();
  await recorrido(navegador, 390);
  await recorrido(navegador, 1440);
  await ayudanteEInstructor(navegador);
  await vacioYSinAnimar(navegador);
  await navegador.close();
  console.log(`\n${total - fallos}/${total} OK, ${fallos} FAIL`);
  process.exit(fallos ? 1 : 0);
})();
