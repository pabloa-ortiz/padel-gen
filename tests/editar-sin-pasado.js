/* Pruebas del arreglo 2.1.1: cambiar un turno no cambia las semanas pasadas. Uso:
   node tests/editar-sin-pasado.js <carpeta-con-index.html> [carpeta-capturas]
   Firebase va simulado con tests/mock-reg.js. Reloj: jueves 17-12-2026. */
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');
const CARPETA = process.argv[2];
const CAPTURAS = process.argv[3] || null;
if (!CARPETA) {
  console.log('Uso: node tests/editar-sin-pasado.js <carpeta-con-index.html> [carpeta-capturas]');
  process.exit(2);
}
const V = (fs.readFileSync(path.join(CARPETA, 'js/version.js'), 'utf8').match(/APP_VERSION = '([^']+)'/) || [])[1];
const MOCK = fs.readFileSync(path.join(__dirname, 'mock-reg.js'), 'utf8');
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json' };
let fallos = 0,
  total = 0;
const ok = (nombre, condicion, dato) => {
  total++;
  if (!condicion) fallos++;
  console.log((condicion ? 'OK   ' : 'FAIL ') + nombre + (condicion ? '' : '  → ' + JSON.stringify(dato)));
};

/* a-1 tiene membresía (con o sin cuota congelada), a-2 paga por clase */
const datos = ({ membresia = true, rico = false, hasta = '', desde = '2026-11-05', otro = false } = {}) => `
DB['config/main'].precios=[{desde:'2026-11',desc:[10,15,20],sedes:{
 s1:[{desde:'07:00',hasta:'15:00',p:[10000,8000,6000,5000]},{desde:'15:00',hasta:'23:00',p:[20000,16000,12000,10000]}],
 s2:[{desde:'07:00',hasta:'23:00',p:[30000,24000,18000,15000]}]}}];
DB['privado/main']={canchas:[{desde:'2026-11',ayudante:30,comisiones:{s1:10,s2:10},sedes:{s1:[{desde:'07:00',hasta:'23:00',c:4000}],s2:[{desde:'07:00',hasta:'23:00',c:9000}]}}]};
for (const k of Object.keys(DB)) if (/^(agendas|publico)\\//.test(k)) DB[k]={clases:{},exc:{}};
${membresia ? "DB['alumnos/a-1'].membresias=[{desde:'2026-11-01',hasta:''}];" : ''}
const c3={dia:3,desde:'${desde}',hora:'10:00',sede:'s1',cupo:4,alumnos:['a-1','a-2'],notas:''${hasta ? `,hasta:'${hasta}'` : ''}};
DB['agendas/i1']={clases:{c3},exc:{'c3|2026-12-03':{ausentes:['a-2'],aviso:{'a-2':'tarde'},extra:[]}},cobros:{}};
${
  membresia
    ? `DB['agendas/i1'].cobros={
 '2026-11':{cuotas:{'a-1':{desde:'2026-11-01',desc:10,creada:'2026-11-01',clases:{c3:{pp:8000,n:2,fechas:['2026-11-05','2026-11-12','2026-11-19','2026-11-26']}}}}},
 '2026-12':{cuotas:{'a-1':{desde:'2026-12-01',desc:10,creada:'2026-12-01',clases:{c3:{pp:8000,n:2,fechas:['2026-12-03','2026-12-10','2026-12-17','2026-12-24','2026-12-31']}}}}}};`
    : ''
}
${
  rico
    ? `Object.assign(DB['agendas/i1'].exc,{
 'c3|2026-12-24':{ausentes:['a-1','a-2'],aviso:{'a-2':'tarde'},extra:['a-3','a-4'],reemp:{'a-3':'a-2'},recup:['a-1'],ayudante:'i2'},
 'c3|2026-12-31':{ausentes:[],extra:[],cancelada:true,cancha:'si'}});
DB['agendas/i1'].clases.c9={dia:1,desde:'2026-11-03',hora:'12:00',sede:'s1',cupo:4,alumnos:['a-4'],notas:''};
DB['agendas/i1'].exc['c9|2026-12-22']={ausentes:[],extra:['a-1'],usaRecup:{'a-1':'i1|c3|2026-12-24'}};
DB['agendas/i1'].cobros['2026-12'] ||= {};
DB['agendas/i1'].cobros['2026-12'].adeudaClase={'a-2':{'c3|2026-12-24':true}};`
    : ''
}
${
  otro
    ? `DB['agendas/i2']={clases:{d9:{dia:1,desde:'2026-11-03',hora:'12:00',sede:'s2',cupo:4,alumnos:['a-4'],notas:''}},exc:{'d9|2026-12-22':{ausentes:[],extra:['a-1'],usaRecup:{'a-1':'i1|c3|2026-12-24'}}}};`
    : ''
}
DB['instructores/i1'].franjas=[0,1,2,3,4,5,6].map(dia=>({dia,desde:7,hasta:23,sede:''}));
DB['publico/i1']=toPublic(DB['agendas/i1']);DB['publico/i2']=toPublic(DB['agendas/i2']);
`;

async function abrir(nav, { rol = 'editor', celular = false, ...opciones } = {}) {
  const contexto = await nav.newContext({
    viewport: celular ? { width: 390, height: 844 } : { width: 1440, height: 900 },
    isMobile: celular,
    hasTouch: celular,
    reducedMotion: 'reduce',
    timezoneId: 'America/Argentina/Buenos_Aires'
  });
  contexto.setDefaultTimeout(5000);
  await contexto.addInitScript(mail => localStorage.setItem('mockEmail', mail), rol === 'editor' ? 'pablo@x.com' : 'inst@x.com');
  const mock = MOCK.replace('const subs=[];', datos(opciones) + '\nconst subs=[];');
  await contexto.route('**/*', pedido => {
    const url = pedido.request().url();
    if (url.includes('gstatic.com/firebasejs')) return pedido.fulfill({ body: mock, contentType: 'text/javascript' });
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
  await pag.clock.setFixedTime(new Date('2026-12-17T08:00:00-03:00'));
  await pag.goto('http://app.test/index.html#semana');
  await pag.waitForTimeout(900);
  return { contexto, pag, errores };
}

const abrirTurno = async (pag, idClase = 'c3', fecha = '2026-12-17') => {
  await pag.evaluate(
    async ([v, c, f]) => {
      const m = await import('/js/dialogo-clase.js?v=' + v);
      m.abrirClase({ idInstructor: 'i1', idClase: c, fechaTexto: f, vista: 'editar' });
    },
    [V, idClase, fecha]
  );
  await pag.waitForTimeout(150);
};
const poner = async (pag, nombre, valor) => {
  await pag.evaluate(
    ([n, v]) => {
      const campo = document.querySelector(`#df [name=${n}]`);
      campo.value = v;
      campo.dispatchEvent(new Event('change', { bubbles: true }));
    },
    [nombre, valor]
  );
  await pag.waitForTimeout(100);
};
const tocar = async (pag, selector) => {
  await pag.evaluate(s => document.querySelector(s).click(), selector);
  await pag.waitForTimeout(150);
};
const sumarFijo = async pag => {
  await tocar(pag, '#df [data-x=addAl]');
  await pag.fill('#df .al-buscar input', 'Luis');
  await pag.waitForTimeout(150);
  await tocar(pag, '#df [data-x=pick]');
  await tocar(pag, '#df [data-x=star][data-i="2"]');
};
const CAMBIOS = {
  hora: p => poner(p, 'hora', '18:00'),
  dia: p => poner(p, 'fecha', '2026-12-18'),
  sede: p => poner(p, 'sede', 's2'),
  instructor: p => poner(p, 'inst', 'i2'),
  'sacar fijo': p => tocar(p, '#df [data-x=quitar][data-i="1"]'),
  'sumar fijo': sumarFijo,
  'sin cambios': async () => {}
};
/* guarda (y confirma "Guardar igual" si pregunta); devuelve el aviso si la ventana quedó abierta */
const guardar = async pag => {
  for (let i = 0; i < 3; i++) {
    const abierta = await pag.evaluate(() => document.querySelector('#dlg').open);
    if (!abierta) break;
    await pag.evaluate(() => document.querySelector('#df footer [data-guardar]')?.click());
    await pag.waitForTimeout(250);
  }
  return pag.evaluate(() => (document.querySelector('#dlg').open ? document.querySelector('#df .warn')?.textContent || 'abierta' : ''));
};
const db = pag => pag.evaluate(() => JSON.parse(JSON.stringify(window.__DB)));
/* lo que ya pasó (hasta el domingo 13): líneas de cobro, canchas, ganancias y copia pública; y las cuotas enteras */
const cuentas = pag =>
  pag.evaluate(async v => {
    const C = await import('/js/cobros.js?v=' + v),
      K = await import('/js/canchas.js?v=' + v),
      E = await import('/js/estado.js?v=' + v),
      pasado = {},
      cuotas = {};
    for (const id of ['i1', 'i2'])
      for (const mes of ['2026-11', '2026-12']) {
        for (const fila of C.cobrosDelMes(mes, id)) {
          for (const l of fila.lineas)
            if (l.fecha <= '2026-12-13')
              (pasado[`${l.fecha} ${fila.idAlumno}`] ||= []).push([id, l.hora, l.sede, l.importe, l.concepto]);
          if (fila.cuota) cuotas[`${mes} ${fila.idAlumno}`] = (cuotas[`${mes} ${fila.idAlumno}`] || 0) + fila.cuota.total;
        }
        for (const s of K.canchasDelMes(id, mes).filter(f => f.lunes <= '2026-12-07'))
          (pasado['cancha ' + s.lunes] ||= []).push([id, s.idSede, s.total, s.cantidad]);
      }
    const G = await import('/js/ganancias.js?v=' + v);
    return {
      pasado: JSON.stringify(Object.keys(pasado).sort().map(k => [k, pasado[k]])),
      noviembre: JSON.stringify(G.gananciasDelMes('i1', '2026-11', '2026-12-17')),
      cuotas
    };
  }, V);

(async () => {
  const nav = await chromium.launch();
  /* 1. los siete cambios, con membresía congelada y todo por clase */
  for (const membresia of [true, false])
    for (const [nombre, cambiar] of Object.entries(CAMBIOS)) {
      const { contexto, pag, errores } = await abrir(nav, { membresia }),
        etiqueta = `${nombre} (${membresia ? 'membresía' : 'por clase'})`;
      try {
        const antes = await cuentas(pag),
          dbAntes = await db(pag);
        await abrirTurno(pag);
        await cambiar(pag);
        const vale = await pag.evaluate(() => {
          const p = document.querySelector('#df [data-vale]');
          return p && !p.hidden ? p.textContent : '';
        });
        const divide = nombre !== 'sin cambios';
        ok(etiqueta + ': aviso "El cambio vale desde"', !!vale === divide && (!divide || /desde el (jueves 17|viernes 18)/.test(vale)), vale);
        let queda = '';
        if (divide) queda = await guardar(pag);
        /* con cuotas por dar no se pasa a otro instructor: tiene que bloquear sin escribir */
        if (nombre === 'instructor' && membresia) {
          ok(etiqueta + ': con cuotas por dar sigue bloqueado', /no se puede pasar a otro instructor/.test(queda), queda);
          ok(etiqueta + ': no escribe nada', JSON.stringify(await db(pag)) === JSON.stringify(dbAntes));
          await contexto.close();
          continue;
        }
        const despues = await cuentas(pag),
          dbDespues = await db(pag);
        ok(etiqueta + ': se guarda', !queda, queda);
        ok(etiqueta + ': lo pasado igual', antes.pasado === despues.pasado && antes.noviembre === despues.noviembre, despues.pasado);
        ok(etiqueta + ': cuotas sin cambios de total', JSON.stringify(antes.cuotas) === JSON.stringify(despues.cuotas), [antes.cuotas, despues.cuotas]);
        const viejo = dbDespues['agendas/i1'].clases.c3,
          nuevos = ['i1', 'i2'].flatMap(i => Object.entries(dbDespues['agendas/' + i].clases).filter(([k]) => k !== 'c3'));
        if (divide) {
          const sinHasta = { ...viejo };
          delete sinHasta.hasta;
          ok(etiqueta + ': el viejo queda como estaba, hasta el 13', viejo.hasta === '2026-12-13' && JSON.stringify(sinHasta) === JSON.stringify(dbAntes['agendas/i1'].clases.c3), viejo);
          ok(etiqueta + ': un turno nuevo desde la fecha', nuevos.length === 1 && /2026-12-1[78]/.test(nuevos[0][1].desde), nuevos);
        }
        ok(etiqueta + ': sin errores', !errores.length, errores);
      } catch (e) {
        ok(etiqueta, false, e.message.slice(0, 300));
      }
      await contexto.close();
    }

  /* 2. lo fechado a futuro se muda al cambiar hora y día (compu y celular, Editor e Instructor) */
  for (const [rol, celular] of [['editor', false], ['inst', false], ['editor', true], ['inst', true]]) {
    const { contexto, pag, errores } = await abrir(nav, { rol, celular, rico: true }),
      e = `${rol}${celular ? ' celular' : ''}`;
    try {
      const antes = await cuentas(pag);
      await abrirTurno(pag);
      await poner(pag, 'hora', '11:00');
      await poner(pag, 'fecha', '2026-12-18');
      if (CAPTURAS && rol === 'editor') {
        fs.mkdirSync(CAPTURAS, { recursive: true });
        await pag.screenshot({ path: path.join(CAPTURAS, `vale-desde${celular ? '-cel' : ''}.png`) });
      }
      const queda = await guardar(pag);
      ok(e + ': hora y día se guardan', !queda, queda);
      const aviso = await pag.evaluate(() => document.body.innerText);
      ok(e + ': aviso "Turno cambiado desde el viernes 18"', /Turno cambiado desde el viernes 18/.test(aviso));
      const A = (await db(pag))['agendas/i1'],
        [id] = Object.entries(A.clases).find(([k]) => !['c3', 'c9'].includes(k)),
        f24 = A.exc[id + '|2026-12-25'],
        f31 = A.exc[id + '|2027-01-01'],
        d = await cuentas(pag);
      ok(e + ': lo pasado igual', antes.pasado === d.pasado, d.pasado);
      ok(e + ': falta, reemplazo, esporádico, ayudante y recuperación', f24 && f24.ausentes.join() === 'a-1,a-2' && f24.reemp['a-3'] === 'a-2' && f24.extra.includes('a-4') && f24.ayudante === 'i2' && f24.recup.join() === 'a-1' && f24.aviso['a-2'] === 'tarde', f24);
      ok(e + ': recuperación usada apunta a la fecha nueva', A.exc['c9|2026-12-22'].usaRecup['a-1'] === `i1|${id}|2026-12-25`, A.exc['c9|2026-12-22']);
      ok(e + ': marca Adeuda en la fecha nueva', A.cobros['2026-12'].adeudaClase['a-2'][id + '|2026-12-25'] === true, A.cobros['2026-12'].adeudaClase);
      const cuota = A.cobros['2026-12'].cuotas['a-1'].clases;
      ok(e + ': cuota: lo pasado en el viejo, lo que viene en el nuevo, lo de enero queda', cuota.c3.fechas.join() === '2026-12-03,2026-12-10,2026-12-31' && cuota[id].fechas.join() === '2026-12-18,2026-12-25' && cuota[id].pp === 8000 && cuota[id].n === 2, cuota);
      ok(e + ': la fecha paga que cae en enero da recuperación', A.exc['c3|2026-12-31']?.recup?.join() === 'a-1' && A.exc['c3|2026-12-31'].cancelada, A.exc['c3|2026-12-31']);
      ok(e + ': la cancelación también se muda', f31?.cancelada && f31.cancha === 'si', f31);
      ok(e + ': sin nada viejo a futuro', !A.exc['c3|2026-12-24'], Object.keys(A.exc));
      ok(e + ': sin errores', !errores.length, errores);
    } catch (x) {
      ok(e, false, x.message.slice(0, 300));
    }
    await contexto.close();
  }

  /* 3. casos de borde */
  const caso = async (nombre, opciones, pasos) => {
    const { contexto, pag, errores } = await abrir(nav, opciones);
    try {
      await pasos(pag);
      ok(nombre + ': sin errores', !errores.length, errores);
    } catch (x) {
      ok(nombre, false, x.message.slice(0, 300));
    }
    await contexto.close();
  };
  const turnos = async pag => (await db(pag))['agendas/i1'];
  await caso('otra semana', { rico: true }, async pag => {
    const antes = await turnos(pag);
    await abrirTurno(pag);
    await poner(pag, 'hora', '11:00');
    await poner(pag, 'fecha', '2026-12-24');
    ok('otra semana: se guarda', !(await guardar(pag)));
    const A = await turnos(pag),
      [id, n] = Object.entries(A.clases).find(([k]) => !['c3', 'c9'].includes(k));
    ok('otra semana: el viejo llega al 20', A.clases.c3.hasta === '2026-12-20' && n.desde === '2026-12-24', A.clases);
    ok('otra semana: el 24 conserva lo suyo', A.exc[id + '|2026-12-24']?.ausentes.join() === 'a-1,a-2' && A.exc[id + '|2026-12-24'].ayudante === 'i2', A.exc[id + '|2026-12-24']);
    ok('otra semana: el 3 queda', JSON.stringify(A.exc['c3|2026-12-03']) === JSON.stringify(antes.exc['c3|2026-12-03']));
  });
  await caso('turno con hasta', { hasta: '2027-01-07' }, async pag => {
    await abrirTurno(pag);
    await poner(pag, 'hora', '18:00');
    await guardar(pag);
    const n = Object.entries((await turnos(pag)).clases).find(([k]) => k !== 'c3')[1];
    ok('turno con hasta: el nuevo lo hereda', n.hasta === '2027-01-07', n);
  });
  await caso('primera fecha', { desde: '2026-12-17', membresia: false }, async pag => {
    await abrirTurno(pag);
    await poner(pag, 'hora', '18:00');
    await guardar(pag);
    const A = await turnos(pag);
    ok('primera fecha: no divide', Object.keys(A.clases).join() === 'c3' && A.clases.c3.hora === '18:00' && !A.clases.c3.hasta, A.clases);
  });
  await caso('dos veces la misma fecha', { rico: true }, async pag => {
    await abrirTurno(pag);
    await poner(pag, 'hora', '18:00');
    await guardar(pag);
    let A = await turnos(pag);
    const [id] = Object.entries(A.clases).find(([k]) => !['c3', 'c9'].includes(k));
    await abrirTurno(pag, id);
    await poner(pag, 'fecha', '2026-12-16');
    ok('dos veces: se guarda', !(await guardar(pag)));
    A = await turnos(pag);
    ok('dos veces: no queda un turno vacío', Object.keys(A.clases).length === 3 && A.clases[id].dia === 2 && A.clases[id].desde === '2026-12-16', A.clases);
    ok('dos veces: las faltas siguen al día nuevo', A.exc[id + '|2026-12-23']?.ausentes.join() === 'a-1,a-2' && !A.exc[id + '|2026-12-24'], Object.keys(A.exc));
    ok('dos veces: la recuperación usada sigue', A.exc['c9|2026-12-22'].usaRecup['a-1'] === `i1|${id}|2026-12-23`, A.exc['c9|2026-12-22']);
    /* dar de baja en la primera fecha del turno nuevo, con clases pagas */
    await abrirTurno(pag, id, '2026-12-16');
    await tocar(pag, '#df [data-x=fin]');
    A = await turnos(pag);
    ok('baja en la primera fecha con cuota: queda cerrado y da recuperaciones', A.clases[id]?.hasta < '2026-12-16' && A.exc[id + '|2026-12-23']?.recup?.includes('a-1'), [A.clases[id], A.exc[id + '|2026-12-23']]);
  });
  for (const [nombre, hacer] of [
    ['solo nota', async p => { await tocar(p, '#df [data-x=addNota]'); await p.fill('#df [name=notas]', 'hola'); }],
    ['solo falta', p => tocar(p, '#df [data-x=falta][data-i="1"]')],
    ['solo cupo', p => tocar(p, '#df [data-x=slot][data-i="3"]')]
  ])
    await caso(nombre, {}, async pag => {
      await abrirTurno(pag);
      await hacer(pag);
      const vale = await pag.evaluate(() => !document.querySelector('#df [data-vale]').hidden);
      await guardar(pag);
      const A = await turnos(pag);
      ok(nombre + ': no divide ni avisa', !vale && Object.keys(A.clases).join() === 'c3' && !A.clases.c3.hasta, A.clases);
    });
  await caso('instructor con recuperación usada con otro', { rol: 'inst', rico: true, otro: true }, async pag => {
    const antes = JSON.stringify(await db(pag));
    await abrirTurno(pag);
    await poner(pag, 'hora', '11:00');
    const queda = await guardar(pag);
    ok('instructor: se bloquea con el aviso', /ya se recuperó con otro instructor/.test(queda), queda);
    ok('instructor: no escribe nada', JSON.stringify(await db(pag)) === antes);
  });
  await caso('editor con recuperación usada con otro', { rico: true, otro: true }, async pag => {
    await abrirTurno(pag);
    await poner(pag, 'hora', '11:00');
    await guardar(pag);
    const D = await db(pag),
      [id] = Object.entries(D['agendas/i1'].clases).find(([k]) => !['c3', 'c9'].includes(k));
    ok('editor: reapunta en la agenda del otro', D['agendas/i2'].exc['d9|2026-12-22'].usaRecup['a-1'] === `i1|${id}|2026-12-24`, D['agendas/i2'].exc);
  });
  await caso('cambio de instructor con historia', { membresia: false, rico: true }, async pag => {
    /* los ayudantes bloquean pasar el turno: se sacan de los datos */
    await pag.evaluate(async v => {
      const E = await import('/js/estado.js?v=' + v);
      delete E.estado.agendas.i1.exc['c3|2026-12-24'].ayudante;
    }, V);
    await abrirTurno(pag);
    await poner(pag, 'inst', 'i2');
    ok('instructor nuevo: se guarda', !(await guardar(pag)));
    const D = await db(pag),
      [id] = Object.keys(D['agendas/i2'].clases);
    ok('instructor nuevo: el viejo conserva su historia', D['agendas/i1'].clases.c3.hasta === '2026-12-13' && !!D['agendas/i1'].exc['c3|2026-12-03']);
    ok('instructor nuevo: faltas y marcas pasan', !!D['agendas/i2'].exc[id + '|2026-12-24'] && D['agendas/i2'].cobros['2026-12'].adeudaClase['a-2'][id + '|2026-12-24'] && D['agendas/i1'].exc['c9|2026-12-22'].usaRecup['a-1'] === `i2|${id}|2026-12-24`, D['agendas/i2']);
  });

  await nav.close();
  console.log(`\n${total - fallos}/${total} OK`);
  process.exit(fallos ? 1 : 0);
})();
