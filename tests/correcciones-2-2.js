/* Pruebas de las 14 correcciones de Cobros 2.2.0, en navegador con Firebase simulado.
   Uso: node tests/correcciones-2-2.js <carpeta-con-index.html>
   Cubre, en celular (390) y compu (1440): la cruz y los puntos; que los bordes de un botón respondan; la salida del
   menú; la flecha de desplegar; la línea del nombre y de las ganancias; la flecha de las etiquetas; "Anotar deuda"
   centrado; el contraste de los íconos sobre las tarjetas claras; la barra de Cancha y los títulos. Los mensajes están
   en tests/resumenes.test.mjs y tests/cobros-2-2.js. Reloj fijo: miércoles 23-12-2026, 12:00. */
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');
const W = process.argv[2];
const CAPTURAS = '';
if (!W) {
  console.log('Uso: node correcciones-2-2.js <carpeta-con-index.html> [capturas]');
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


/* aprieta a 1,5 px de cada borde, deja que el botón se achique y suelta: tiene que contar el clic */
async function bordes(pag, sel) {
  const puntos = [[0, 0.5], [1, 0.5], [0.5, 0], [0.5, 1]],
    malos = [];
  for (const [x, y] of puntos) {
    const boton = pag.locator(sel).first();
    await boton.evaluate(e => e.scrollIntoView({ block: 'center' }));
    await esperar(pag, 250);
    const caja = await boton.boundingBox(),
      dentro = (inicio, largo, parte) => inicio + Math.min(Math.max(largo * parte, 1.5), largo - 1.5);
    /* se cuenta en el documento: el botón puede volver a dibujarse con el clic */
    await pag.evaluate(s => {
      window.__clics = 0;
      window.__contar ||= e => e.target.closest?.(window.__sel) && window.__clics++;
      window.__sel = s;
      document.addEventListener('click', window.__contar, true);
    }, sel);
    await pag.mouse.move(dentro(caja.x, caja.width, x), dentro(caja.y, caja.height, y));
    await pag.mouse.down();
    await esperar(pag, 170);
    await pag.mouse.up();
    await esperar(pag, 450);
    const clics = await pag.evaluate(() => window.__clics);
    if (clics !== 1) malos.push({ x, y, clics });
  }
  return malos;
}
/* centro (vertical) de la tinta del dibujo y de las letras de un botón, mirando los píxeles */
async function centros(pag, sel) {
  const foto64 = (await pag.locator(sel).first().screenshot()).toString('base64');
  return pag.evaluate(async datos => {
    const imagen = new Image();
    imagen.src = 'data:image/png;base64,' + datos;
    await imagen.decode();
    const lienzo = document.createElement('canvas'),
      { width: ancho, height: alto } = imagen;
    lienzo.width = ancho;
    lienzo.height = alto;
    const dibujo = lienzo.getContext('2d');
    dibujo.drawImage(imagen, 0, 0);
    const px = dibujo.getImageData(0, 0, ancho, alto).data,
      luz = (x, y) => px[(y * ancho + x) * 4] + px[(y * ancho + x) * 4 + 1] + px[(y * ancho + x) * 4 + 2],
      fondo = luz(Math.round(alto * 0.6), Math.round(alto / 2)),
      grupos = [];
    for (let x = Math.round(alto * 0.6); x < ancho - alto * 0.6; x++) {
      const filas = [];
      for (let y = Math.round(alto / 6); y < alto - alto / 6; y++) if (Math.abs(luz(x, y) - fondo) > 180) filas.push(y);
      if (!filas.length) continue;
      const ultimo = grupos.at(-1);
      if (ultimo && x - ultimo.hasta <= 6) Object.assign(ultimo, { hasta: x, filas: ultimo.filas.concat(filas) });
      else grupos.push({ hasta: x, filas });
    }
    const centro = filas => (Math.min(...filas) + Math.max(...filas)) / 2;
    return [centro(grupos[0].filas), centro(grupos.slice(1).flatMap(g => g.filas))];
  }, foto64);
}
/* contraste de cada trazo de los íconos que están sobre una tarjeta clara (no los de sus botones oscuros) */
const contrastes = pag =>
  pag.evaluate(() => {
    const rgb = t => (t.match(/[\d.]+/g) || []).map(Number),
      luz = ([r, g, b]) =>
        [r, g, b]
          .map(v => (v / 255 <= 0.03928 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4))
          .reduce((s, v, i) => s + v * [0.2126, 0.7152, 0.0722][i], 0),
      claro = luz([246, 250, 230]),
      malos = [];
    let mirados = 0;
    document.querySelectorAll('.hueso svg').forEach(svg => {
      if (svg.closest('.cob-anotar') || !svg.getBoundingClientRect().width) return;
      svg.querySelectorAll('path, circle, rect').forEach(trazo => {
        const estilo = getComputedStyle(trazo);
        for (const color of [estilo.stroke, estilo.fill]) {
          if (!color.startsWith('rgb') || rgb(color)[3] === 0) continue;
          if (color === estilo.fill && trazo.getAttribute('fill') === null) continue;
          mirados++;
          const razon = (claro + 0.05) / (luz(rgb(color)) + 0.05);
          if (razon < 3) malos.push({ de: svg.parentElement.className, color, razon: +razon.toFixed(2) });
        }
      });
    });
    return { mirados, malos };
  });
/* una fila con `sobra` píxeles de más: con la flecha se va a la punta y se tiene que poder volver */
const idaYVuelta = (pag, sobra) =>
  pag.evaluate(async resto => {
    const { filaDeslizableHtml, activarFilas } = await import('/js/fila-deslizable.js?v=2.2.0'),
      caja = document.createElement('div');
    caja.style.cssText = 'position:fixed;left:0;top:0;width:200px;z-index:99';
    caja.innerHTML = filaDeslizableHtml('prueba', `<span style="width:${200 + resto}px;height:20px"></span>`);
    document.body.appendChild(caja);
    activarFilas(caja);
    const pista = caja.querySelector('.fila-pista'),
      tocar = async lado => {
        caja.querySelector('.fila-fl.' + lado).click();
        await new Promise(listo => setTimeout(listo, 700));
        return Math.round(pista.scrollLeft);
      },
      posiciones = [await tocar('der')];
    for (let i = 0; i < 4 && posiciones.at(-1) > 0; i++) posiciones.push(await tocar('izq'));
    for (let i = 0; i < 4 && posiciones.at(-1) < resto; i++) posiciones.push(await tocar('der'));
    caja.remove();
    return posiciones;
  }, sobra);

async function recorrido(navegador, ancho) {
  const tag = ancho < 900 ? 'celular' : 'compu',
    { contexto, pag, errores } = await abrir(navegador, { ancho });
  try {
    ok(`${tag} 3 la flecha de desplegar es simple, sobre un círculo de 32 px`, await pag.evaluate(() => {
      const svg = document.querySelector('.cnum-tog svg');
      return svg.querySelectorAll('path').length === 1 && getComputedStyle(svg).width === '32px';
    }));
    const oscuros = await contrastes(pag);
    ok(`${tag} 9 íconos de las tarjetas claras con contraste 3 a 1`, oscuros.mirados > 0 && !oscuros.malos.length, oscuros);
    if (ancho >= 900) {
      const [dibujo, letras] = await centros(pag, '.cob-anotar');
      ok(`${tag} 8 "Anotar deuda": el + y las letras a la misma altura`, Math.abs(dibujo - letras) <= 0.5, [dibujo, letras]);
    }
    ok(`${tag} 2 "Más números" responde en los bordes`, !(await bordes(pag, '.cnum-tog')).length);
    for (const sobra of [20, 59, 61, 300]) {
      const vistas = await idaYVuelta(pag, sobra);
      ok(`${tag} 6 con ${sobra} px de más la flecha va y vuelve`, vistas[0] > 0 && vistas.includes(0) && vistas.at(-1) === sobra, vistas);
    }
    await tocarTarjeta(pag, 'a-3');
    const cabecera = await pag.evaluate(() =>
      ['.cobm-cerrar', '.cobm-mas'].map(s => {
        const b = document.querySelector('#cobm ' + s);
        return [b.classList.contains('cerrar-plano'), b.offsetWidth, b.offsetHeight];
      })
    );
    ok(`${tag} 1 cruz y puntos como los de Nueva clase`, cabecera.every(([plano, w, h]) => plano && w === 44 && h === 44), cabecera);
    ok(`${tag} 4 el nombre va con línea y sin flecha`, (await pag.locator('#cobm .cobm-nom .sub-linea').count()) === 1 && !(await pag.locator('#cobm .cobm-nom svg').count()));
    await pag.click('#cobm [data-mc=menu]');
    await esperar(pag, 300);
    const salida = await pag.evaluate(() => {
      document.querySelector('#cobm [data-mc=menu]').click();
      const copia = document.querySelector('#cobm .despedida');
      return copia && [getComputedStyle(copia).animationName, +getComputedStyle(copia).opacity, copia.getAnimations()[0]?.effect.getTiming().duration];
    });
    ok(`${tag} 5 el menú se va sin repetir la entrada y en 90 ms`, salida && salida[0] === 'none' && salida[1] > 0.9 && salida[2] === 90, salida);
    await esperar(pag);
    const clase = await pag.locator('#cobm .mk-fila >> visible=true').first().getAttribute('data-k');
    for (const [nombre, sel] of [['ver todas las clases', '#cobm .cobm-ver'], ['una clase', `#cobm .mk-fila[data-k="${clase}"]`]]) {
      const malos = await bordes(pag, sel);
      ok(`${tag} 2 "${nombre}" responde en los bordes`, !malos.length, malos);
    }
    await cerrar(pag);
    await pag.click('[data-v=canchas]');
    await esperar(pag, 600);
    const sede = await pag.evaluate(() => {
      const h3 = getComputedStyle(document.querySelector('.csede h3')),
        lista = getComputedStyle(document.querySelector('.csede .ctar-lista'));
      return [h3.fontSize, h3.textTransform, lista.overflowY, lista.scrollbarWidth, document.querySelectorAll('.csede-mas').length];
    });
    ok(`${tag} 11 el título de la sede va en letra normal`, sede[0] === '17px' && sede[1] === 'none', sede);
    ok(`${tag} 10 sin botón para bajar; barra en la compu`, sede[4] === 0 && (ancho < 900 ? sede[3] === 'none' : sede[2] === 'scroll' && sede[3] === 'auto'), sede);
    await pag.click('[data-v=ganancias]');
    await esperar(pag, 800);
    ok(`${tag} 13 las ganancias se abren tocando el monto`, !(await pag.locator('.gan-abrir').count()) && (await pag.locator('.cnum-abre .sub-linea').count()) === 1);
    ok(`${tag} 2 el monto responde en los bordes`, await (async () => {
      const caja = await pag.locator('.cnum-abre').boundingBox();
      await pag.mouse.move(caja.x + 1.5, caja.y + caja.height / 2);
      await pag.mouse.down();
      await esperar(pag, 170);
      await pag.mouse.up();
      await esperar(pag);
      return (await pag.locator('#cobm[open]').count()) === 1;
    })());
    await cerrar(pag);
    ok(`${tag} sin errores de página`, errores.length === 0, errores);
  } catch (e) {
    ok(`${tag} recorrido completo`, false, String(e.message).split('\n').slice(0, 3).join(' '));
  }
  await contexto.close();
}

(async () => {
  const navegador = await chromium.launch();
  for (const ancho of [390, 1440]) await recorrido(navegador, ancho);
  await navegador.close();
  console.log(`\n${total - fallos}/${total} OK, ${fallos} FAIL`);
  process.exit(fallos ? 1 : 0);
})();
