/* Vista Cobros · Comisiones (1.5.0 · C4, rehecha en 2.2.0): lo que entra y sale entre instructores y las ganancias.
   Qué muestra: la tarjeta clara "Mis ganancias" (o "Ganancia de …", o "Ganancia neta" en Academia), con sus números,
   "Avisos" y hasta tres grupos de tarjetas: "Comisiones", "Ayudantes" y "Como ayudante". Cada grupo dice con un
   ícono si
   la plata ENTRA (+, verde) o SALE (−, rojo) para quien está mirando; en Academia no hay ícono, signo ni color.
   Tocar una tarjeta abre su modal (la comisión o el pago al ayudante, con la fila para marcarlo); tocar el número de la
   tarjeta clara abre el modal de ganancias (solo lectura). Nada se guarda hasta "Guardar cambios".
   Las marcas van a agendas/{quien paga}.pagoComision['AAAA-MM'] y .pagoAyudante['AAAA-MM|idAyudante'] = { m: monto
   de ese
   momento }; si después cambia, el modal avisa "Antes $X, ahora $Y".
   Qué exporta: dibujarGanancias (la llama dibujarCobros), rellenarGanancias, verGanancia (modal de una tarjeta:
   'com|idPaga', 'ayu|idLider|idAyudante' o 'como|idLider|idAyudante'), verGanancias (el modal de las ganancias) y
   AYUDA_DE_COMISIONES (el "?").
   ¿Dónde cambio…? qué dice cada tarjeta → grupos(); las cuentas están en js/ganancias.js, acá solo se dibuja. */
import {
  $,
  escaparHtml,
  DIAS_CORTOS,
  DIAS_LARGOS,
  diaDeSemana,
  formatearPrecio,
  parsearFecha,
  pluralizar
} from '../util.js?v=2.2.0';
import { estado } from '../estado.js?v=2.2.0';
import { icono } from '../iconos.js?v=2.2.0';
import { mesDe, puedeEditar } from '../reglas.js?v=2.2.0';
import {
  academiaDelMes,
  ayudantesDelLider,
  comisionDelMes,
  gananciasDelMes,
  instructorVinculado
} from '../ganancias.js?v=2.2.0';
import { crearBorrador, conCambios } from '../marcas-cobros.js?v=2.2.0';
import {
  cajaHtml,
  avisosDeCobrosHtml,
  ponerAvisos,
  ponerRodando,
  etiquetaHtml,
  tarjetaHtml,
  activarTarjetas,
  ordenDeInstructores,
  filaMarcarHtml
} from '../piezas-cobros.js?v=2.2.0';
import { abrirModal, refrescarModal } from '../modal-cobros.js?v=2.2.0';
import { rodar } from '../movimiento.js?v=2.2.0';
import { nombreLargoDeMes } from './cobros.js?v=2.2.0';
import { resumenDeAyudante, resumenDeComision, resumenDeGanancias } from '../resumenes.js?v=2.2.0';
import { HOY, avisosHtml, listaInstructores, nombreCorto, nombreDeInstructor } from '../comunes.js?v=2.2.0';

/* un monto como $12.345 */
const precio = monto => formatearPrecio(monto);
/* con signo: '+ $1.000', '− $1.000' */
const conSigno = (signo, monto) => (signo ? signo + ' ' : '') + precio(monto);
/* el mes que se está viendo (AAAA-MM) */
const mesVisible = () => estado.mesDeCobros || mesDe(HOY);
/* el instructor que se ve: el propio o el elegido; '' = Editor viendo la Academia; null = nada que mostrar */
const instructorElegido = () =>
  estado.rol === 'inst'
    ? estado.agendas[estado.miIdInstructor]
      ? estado.miIdInstructor
      : null
    : estado.instructorDeCobros && estado.agendas[estado.instructorDeCobros]
      ? estado.instructorDeCobros
      : '';
/* la primera letra en mayúscula */
const mayuscula = texto => texto.charAt(0).toUpperCase() + texto.slice(1);
/* para quien mira: '+' si la plata le entra, '−' si le sale. Si no es ninguno de los dos (el Editor mirando a otro),
   se toma el lado del instructor que está viendo. En Academia, '' */
function signoDe(idPaga, idCobra, elegido) {
  if (!elegido) return '';
  const yo = estado.miIdInstructor;
  if (yo && yo === idCobra) return '+';
  if (yo && yo === idPaga) return '−';
  return elegido === idPaga ? '−' : '+';
}
/* "Estimado" (el mes no terminó), "Sin pagar" o "Pagada" / "Pagado"; la marca manda aunque el mes siga */
function etiquetaDeEstado(pagado, mes, textoPagado) {
  if (pagado) return etiquetaHtml('listo', textoPagado, 'ok');
  return mes >= mesDe(HOY) ? etiquetaHtml('semana', 'Estimado') : etiquetaHtml('horario', 'Sin pagar', 'ambar');
}

/* ---------- los grupos de tarjetas ---------- */
/* { comisiones, ayudantes, como }: cada uno una lista de tarjetas { clave, nombre, signo, monto, etiquetas } */
function grupos(elegido, mes, cache) {
  const comisiones = [],
    ayudantes = [],
    como = [],
    idCobra = instructorVinculado(),
    deComision = (idPaga, comision) => {
      if (!comision.porSede.length && !comision.pago.pagado) return;
      const propia = idPaga === estado.miIdInstructor && !!elegido;
      comisiones.push({
        clave: 'com|' + idPaga,
        nombre: propia ? mayuscula(nombreLargoDeMes(mes)) : nombreCorto(idPaga),
        signo: signoDe(idPaga, idCobra, elegido),
        monto: comision.total,
        etiquetas:
          etiquetaDeEstado(comision.pago.pagado, mes, 'Pagada') +
          (propia
            ? etiquetaHtml('instructor', `Para ${idCobra ? nombreCorto(idCobra) : 'la academia'}`)
            : etiquetaHtml('cancha', pluralizar(comision.porSede.length, 'sede', 'sedes')))
      });
    },
    deAyudante = (idLider, ayudante) =>
      ayudantes.push({
        clave: `ayu|${idLider}|${ayudante.idAyudante}`,
        nombre: nombreCorto(ayudante.idAyudante),
        signo: signoDe(idLider, ayudante.idAyudante, elegido),
        monto: ayudante.total,
        etiquetas:
          etiquetaDeEstado(ayudante.pago.pagado, mes, 'Pagado') +
          (elegido
            ? etiquetaHtml('pelota', pluralizar(ayudante.clases.length, 'clase', 'clases'))
            : etiquetaHtml('instructor', 'Paga ' + nombreCorto(idLider)))
      });
  if (!elegido) {
    for (const { idInstructor, comision } of academiaDelMes(mes, HOY, cache).instructores)
      deComision(idInstructor, comision);
    for (const id of ordenDeInstructores(listaInstructores().map(([i]) => i)))
      for (const ayudante of Object.values(ayudantesDelLider(id, mes, HOY, cache))) deAyudante(id, ayudante);
    return { comisiones, ayudantes, como };
  }
  const datos = gananciasDelMes(elegido, mes, HOY, cache);
  if (datos.comision) deComision(elegido, datos.comision);
  else
    for (const { idInstructor, comision } of academiaDelMes(mes, HOY, cache).instructores)
      deComision(idInstructor, comision);
  datos.ayudantes.forEach(ayudante => deAyudante(elegido, ayudante));
  for (const ayuda of datos.comoAyudante)
    como.push({
      clave: `como|${ayuda.idLider}|${elegido}`,
      nombre: nombreCorto(ayuda.idLider),
      signo: signoDe(ayuda.idLider, elegido, elegido),
      monto: ayuda.total,
      etiquetas:
        etiquetaDeEstado(ayuda.pago.pagado, mes, 'Pagado') +
        etiquetaHtml('pelota', pluralizar(ayuda.clases.length, 'clase', 'clases'))
    });
  return { comisiones, ayudantes, como };
}
/* el ícono redondo de "entra" o "sale" */
const direccionHtml = signo =>
  signo
    ? `<span class="dir ${signo === '+' ? 'entra' : 'sale'}" role="img" aria-label="${
        signo === '+' ? 'Entra' : 'Sale'
      }">${icono(signo === '+' ? 'entra' : 'sale', 18)}</span>`
    : '';
/* un grupo de tarjetas con su título y el ícono de entra o sale */
const grupoHtml = (titulo, tarjetas) =>
  tarjetas.length
    ? `<section class="csede"><header class="cgrupo"><h3>${titulo}</h3>${direccionHtml(
        tarjetas[0].signo
      )}</header><ul class="ctar-lista">${tarjetas
        .map(t =>
          tarjetaHtml({
            accion: 'ganVer',
            clave: t.clave,
            nombre: t.nombre,
            monto: precio(t.monto),
            signo: t.signo,
            etiquetas: t.etiquetas,
            etiquetaDeBoton: `Ver ${titulo.toLowerCase()}: ${t.nombre}`
          })
        )
        .join('')}</ul></section>`
    : '';

/* ---------- las cuentas de la tarjeta clara ---------- */
/* los números de lo que se ve: { queda, facturado, cancha, comisiones (con signo), ayudantes, como, estimado,
   datos } */
function cuentas(elegido, mes, cache) {
  const lista = elegido
      ? [gananciasDelMes(elegido, mes, HOY, cache)]
      : ordenDeInstructores(listaInstructores().map(([id]) => id)).map(id => gananciasDelMes(id, mes, HOY, cache)),
    suma = campo => lista.reduce((total, d) => total + d[campo], 0),
    datos = lista[0];
  let comisiones = 0;
  if (elegido) comisiones = datos.comision ? -datos.comision.total : datos.comisionesRecibidas;
  else if (!instructorVinculado()) comisiones = -academiaDelMes(mes, HOY, cache).total;
  return {
    lista,
    queda: suma('queda'),
    facturado: suma('facturado'),
    cancha: suma('cancha'),
    comisiones,
    ayudantes: elegido ? suma('totalAyudantes') : 0,
    como: elegido ? suma('totalComoAyudante') : 0,
    estimado: lista.some(d => d.estimado)
  };
}
/* cómo se llama la ganancia que se está viendo */
const tituloDeGanancia = elegido =>
  !elegido
    ? 'Ganancia neta'
    : elegido === estado.miIdInstructor
      ? 'Mis ganancias'
      : 'Ganancia de ' + nombreCorto(elegido);

/* rellena la tarjeta clara, los avisos y los grupos (también cuando llegan datos nuevos) */
export function rellenarGanancias() {
  const cuerpo = $('#ganCont');
  if (!cuerpo) return;
  const mes = mesVisible(),
    elegido = instructorElegido(),
    cache = {};
  if (elegido === null) {
    cuerpo.innerHTML = '<p class="muted">No hay datos para mostrar.</p>';
    return;
  }
  const numeros = cuentas(elegido, mes, cache),
    avisos = [];
  if (numeros.lista.some(d => d.sinPrecio))
    avisos.push({ corto: 'sin precio', largo: 'Hay clases sin precio cargado, no suman' });
  if (numeros.lista.some(d => d.sinCosto))
    avisos.push({ corto: 'sin costo', largo: 'Hay clases sin costo de cancha cargado, no suman' });
  if (numeros.lista.some(d => d.sinPorcentajes))
    avisos.push({
      corto: 'sin porcentajes',
      largo: 'No hay porcentajes cargados para este mes (Ajustes, Comisiones)'
    });
  ponerAvisos(avisos);
  ponerRodando('ganQue', precio(numeros.queda));
  $('#ganQueN').innerHTML = numeros.estimado ? 'Estimadas<span class="cnum-largo">, falta terminar el mes</span>' : '';
  const fila = (id, valor, visible = true) => {
    ponerRodando(id, valor);
    $('#' + id).parentElement.hidden = !visible;
  };
  fila('ganFac', precio(numeros.facturado));
  fila('ganCan', conSigno(numeros.cancha ? '−' : '', numeros.cancha));
  fila(
    'ganCom',
    conSigno(numeros.comisiones > 0 ? '+' : numeros.comisiones < 0 ? '−' : '', Math.abs(numeros.comisiones)),
    !!numeros.comisiones
  );
  fila('ganAyu', conSigno('−', numeros.ayudantes), numeros.ayudantes > 0);
  fila('ganComo', conSigno('+', numeros.como), numeros.como > 0);
  const antes = new Map(
      [...cuerpo.querySelectorAll('.ctar')].map(t => [t.dataset.k, t.querySelector('.ctar-v').textContent])
    ),
    g = grupos(elegido, mes, cache);
  cuerpo.innerHTML =
    grupoHtml('Comisiones', g.comisiones) + grupoHtml('Ayudantes', g.ayudantes) + grupoHtml('Como ayudante', g.como) ||
    '<p class="muted">No hay comisiones ni ayudantes en este mes.</p>';
  cuerpo.querySelectorAll('.ctar').forEach(tarjeta => {
    const viejo = antes.get(tarjeta.dataset.k);
    if (viejo !== undefined) rodar(tarjeta.querySelector('.ctar-v'), viejo);
  });
  activarTarjetas(cuerpo);
}
/* dibuja la pantalla. 'selector' es la tarjeta de arriba (la arma js/vistas/cobros.js) */
export function dibujarGanancias(selector) {
  estado.cambiosSinGuardar = false;
  const elegido = instructorElegido(),
    numero = (nombre, id) => `<div class="cnum-fila"><span class="k">${nombre}</span><b id="${id}"></b></div>`;
  /* la línea bajo el número se dibuja solo al entrar, no cada vez que cambia un dato */
  const yaEstaba = !!$('#ganQue');
  $('#main').innerHTML =
    avisosHtml() +
    selector +
    `<div class="cobh"><div class="cobh-lado">${cajaHtml({
      k: escaparHtml(tituloDeGanancia(elegido)),
      idNumero: 'ganQue',
      idSub: 'ganQueN',
      abre: 'ganTotal',
      numeros:
        numero('Facturado', 'ganFac') +
        numero('Cancha', 'ganCan') +
        numero('Comisiones', 'ganCom') +
        numero('Ayudantes', 'ganAyu') +
        numero('Como ayudante', 'ganComo')
    })}${avisosDeCobrosHtml()}</div><div class="cobh-lista"><div class="csedes" id="ganCont"></div></div></div>`;
  if (!yaEstaba) $('.cnum-abre').classList.add('recien');
  rellenarGanancias();
}

/* ---------- modal de las ganancias (solo lectura) ---------- */
/* un bloque: título, total y sus renglones [ícono, texto, monto] */
const bloqueHtml = (titulo, total, renglones, clase = '') =>
  `<section class="cobm-bloque"><header><span>${escaparHtml(titulo)}</span><b class="${clase}">${total}</b></header>${
    renglones
    .map(
      ([nombreIcono, texto, monto]) =>
        `<div class="ccl">${icono(nombreIcono, 18)}<span>${escaparHtml(texto)}</span><b>${monto}</b></div>`
    )
    .join('')}</section>`;
/* los renglones de las sedes de un instructor, ajustados para que todo sume lo que le queda (el redondeo va a la última
   sede: se ajusta lo que se muestra, no la cuenta) */
function sedesAjustadas(datos) {
  const sedes = datos.porSede.map(s => ({ sede: s.sede, facturado: s.facturado, cancha: s.cancha })),
    comision = datos.comision ? -datos.comision.total : datos.comisionesRecibidas,
    resto = sedes.reduce((suma, s) => suma + s.facturado - s.cancha, 0),
    diferencia = datos.queda - (resto + comision - datos.totalAyudantes + datos.totalComoAyudante);
  if (sedes.length && diferencia) sedes[sedes.length - 1].facturado += diferencia;
  return { sedes, comision };
}
/* el detalle de la ganancia de un instructor: sus sedes, comisiones y ayudantes */
function cuerpoDeUnaGanancia(datos, cache) {
  const { sedes, comision } = sedesAjustadas(datos),
    idCobra = instructorVinculado();
  let html = sedes
    .map(s =>
      bloqueHtml(s.sede, precio(s.facturado - s.cancha), [
        ['pago', 'Facturado', precio(s.facturado)],
        ['cancha', 'Cancha', conSigno(s.cancha ? '−' : '', s.cancha)]
      ])
    )
    .join('');
  if (comision) {
    const personas = datos.comision
      ? [[idCobra ? nombreCorto(idCobra) : 'La academia', datos.comision.total]]
      : academiaDelMes(datos.mes, HOY, cache)
          .instructores.filter(i => i.comision.total)
          .map(i => [nombreCorto(i.idInstructor), i.comision.total]);
    html += bloqueHtml(
      'Comisiones',
      conSigno(comision > 0 ? '+' : '−', Math.abs(comision)),
      personas.map(([nombre, monto]) => ['instructor', nombre, precio(monto)]),
      comision > 0 ? 'monto-entra' : 'monto-sale'
    );
  }
  if (datos.totalAyudantes)
    html += bloqueHtml(
      'Ayudantes',
      conSigno('−', datos.totalAyudantes),
      datos.ayudantes.map(a => ['instructor', nombreCorto(a.idAyudante), precio(a.total)]),
      'monto-sale'
    );
  if (datos.totalComoAyudante)
    html += bloqueHtml(
      'Como ayudante',
      conSigno('+', datos.totalComoAyudante),
      datos.comoAyudante.map(a => ['instructor', nombreCorto(a.idLider), precio(a.total)]),
      'monto-entra'
    );
  return html;
}
/* en Academia: un bloque por instructor, con lo que le deja cada sede, su comisión y sus ayudantes */
function cuerpoDeAcademia(lista) {
  return lista
    .map(datos => {
      const { sedes, comision } = sedesAjustadas(datos),
        renglones = sedes.map(s => ['cancha', s.sede, precio(s.facturado - s.cancha)]);
      if (comision) renglones.push(['pago', 'Comisiones', conSigno(comision > 0 ? '+' : '−', Math.abs(comision))]);
      if (datos.totalAyudantes) renglones.push(['instructor', 'Ayudantes', conSigno('−', datos.totalAyudantes)]);
      if (datos.totalComoAyudante)
        renglones.push(['instructor', 'Como ayudante', conSigno('+', datos.totalComoAyudante)]);
      return bloqueHtml(nombreDeInstructor(datos.idInstructor), precio(datos.queda), renglones);
    })
    .join('');
}
/* lo que dice "Copiar resumen" de las ganancias */
function textoDeGanancias(elegido, mes) {
  const numeros = cuentas(elegido, mes, {});
  let renglones;
  if (!elegido) renglones = numeros.lista.map(d => ({ texto: nombreDeInstructor(d.idInstructor), monto: d.queda }));
  else {
    const { sedes, comision } = sedesAjustadas(numeros.lista[0]);
    renglones = sedes.map(s => ({ texto: s.sede, monto: s.facturado - s.cancha }));
    if (comision) renglones.push({ texto: 'Comisiones', monto: comision, signo: true });
    if (numeros.ayudantes) renglones.push({ texto: 'Ayudantes', monto: -numeros.ayudantes, signo: true });
    if (numeros.como) renglones.push({ texto: 'Como ayudante', monto: numeros.como, signo: true });
  }
  return resumenDeGanancias({
    titulo: tituloDeGanancia(elegido),
    mes: nombreLargoDeMes(mes),
    total: numeros.queda,
    estimado: numeros.estimado,
    renglones
  });
}
/* abre el modal de las ganancias (solo lectura) */
export function verGanancias() {
  const mes = mesVisible(),
    elegido = instructorElegido();
  if (elegido === null) return;
  abrirModal({
    vista() {
      const cache = {},
        c = cuentas(elegido, mes, cache);
      return {
        titulo: escaparHtml(tituloDeGanancia(elegido)),
        monto: precio(c.queda),
        etiqueta: c.estimado ? etiquetaHtml('semana', 'Estimado') : '',
        cuerpo: elegido ? cuerpoDeUnaGanancia(c.lista[0], cache) : cuerpoDeAcademia(c.lista)
      };
    },
    resumen: () => ({ texto: textoDeGanancias(elegido, mes), telefono: '' }),
    volverA: '.cnum-abre'
  });
}

/* ---------- modal de una comisión o de un pago a ayudante ---------- */
function comisionModal(idPaga, mes, borrador) {
  const comision = conCambios(borrador.lista(), HOY, () => comisionDelMes(idPaga, mes, HOY));
  if (!comision) return null;
  const elegido = instructorElegido(),
    propia = idPaga === estado.miIdInstructor && !!elegido,
    signo = signoDe(idPaga, instructorVinculado(), elegido),
    nombreMes = nombreLargoDeMes(mes),
    puede = puedeEditar(idPaga) && (comision.total > 0 || comision.pago.pagado);
  const bloques = comision.porSede
    .map(
      f =>
        `<section class="cobm-bloque"><header><span>${escaparHtml(f.sede)}</span><b>${precio(
          f.comision
        )}</b></header><div class="ccl">${icono('pago', 18)}<span>Cobrado</span><b>${precio(
          f.facturado
        )}</b></div><div class="ccl">${icono('cancha', 18)}<span>Cancha</span><b>${conSigno(
          f.cancha ? '−' : '',
          f.cancha
        )}</b></div><div class="ccl ccl-suma"><span>Ganancia</span><b class="grande">${precio(
          f.base
        )}</b></div><div class="ccl"><span>El ${f.porcentaje}%</span><b>${precio(f.comision)}</b></div></section>`
    )
    .join('');
  return {
    sobre: 'Comisión',
    titulo: escaparHtml(propia ? mayuscula(nombreMes) : nombreCorto(idPaga)),
    extra: direccionHtml(signo),
    signo,
    monto: precio(comision.total),
    etiqueta: etiquetaDeEstado(comision.pago.pagado, mes, 'Pagada'),
    cuerpo:
      bloques +
      filaMarcarHtml({
        k: 'com',
        pagado: comision.pago.pagado,
        puede,
        texto: 'Comisión de ' + nombreMes,
        monto: precio(comision.total),
        nombre: `Comisión de ${nombreMes} de ${nombreDeInstructor(idPaga)}`
      }) +
      (comision.pago.cambio
        ? `<p class="cobm-nota">Antes ${precio(comision.pago.montoPagado)}, ahora ${precio(comision.total)}</p>`
        : ''),
    guardar: puedeEditar(idPaga),
    resumen: () => {
      /* si lo manda quien paga, va a quien cobra; si no, a quien paga */
      const paga = estado.miIdInstructor === idPaga,
        otro = paga ? instructorVinculado() : idPaga;
      return {
        texto: resumenDeComision({
          saludo: otro ? nombreCorto(otro) : '',
          recibe: paga,
          mes: nombreMes,
          total: comision.total,
          estimado: mes >= mesDe(HOY),
          sedes: comision.porSede
        }),
        telefono: estado.agendas[otro]?.telefono || ''
      };
    },
    marcar: () =>
      borrador.poner({
        tipo: 'comision',
        idInstructor: idPaga,
        mes,
        valor: !comision.pago.pagado,
        monto: comision.total
      })
  };
}
/* 'Lunes 7, 18:00' */
const diaDeClase = clase =>
  `${DIAS_LARGOS[diaDeSemana(parsearFecha(clase.fecha))]} ${+clase.fecha.slice(8)}, ${clase.hora}`;
/* `lectura`: la vista "Como ayudante" no marca nada */
function ayudanteModal(idLider, idAyudante, mes, borrador, lectura) {
  const ayudante = conCambios(borrador.lista(), HOY, () => ayudantesDelLider(idLider, mes, HOY))[idAyudante];
  if (!ayudante) return null;
  const elegido = instructorElegido(),
    signo = signoDe(idLider, idAyudante, elegido),
    nombreMes = nombreLargoDeMes(mes),
    pago = ayudante.pago,
    editable = !lectura && puedeEditar(idLider);
  const clases = `<section class="cobm-bloque">${ayudante.clases
    .map(
      clase =>
        `<div class="cayu${clase.monto > 0 ? '' : ' no-paga'}"><b>${escaparHtml(diaDeClase(clase))}</b><b>${precio(
          clase.monto
        )}</b><small>Clase ${precio(clase.valor)}, cancha ${precio(clase.cancha)}</small><small>${escaparHtml(
          clase.motivo || `${clase.porcentaje}% de ${precio(clase.neto)}`
        )}</small></div>`
    )
    .join('')}</section>`;
  return {
    sobre: lectura ? 'Como ayudante' : 'Ayudante',
    titulo: escaparHtml(nombreCorto(lectura ? idLider : idAyudante)),
    extra: direccionHtml(signo),
    signo,
    monto: precio(ayudante.total),
    etiqueta: etiquetaDeEstado(pago.pagado, mes, 'Pagado'),
    cuerpo:
      clases +
      filaMarcarHtml({
        k: 'ayu',
        pagado: pago.pagado,
        puede: editable && (ayudante.total > 0 || pago.pagado),
        texto: 'Pago de ' + nombreMes,
        monto: precio(ayudante.total),
        nombre: `Pago de ${nombreMes} a ${nombreDeInstructor(idAyudante)}`
      }) +
      (pago.cambio
        ? `<p class="cobm-nota">Antes ${precio(pago.montoPagado)}, ahora ${precio(ayudante.total)}</p>`
        : ''),
    guardar: editable,
    resumen: () => {
      const otro = lectura ? idLider : idAyudante;
      return {
        texto: resumenDeAyudante({
          saludo: nombreCorto(otro),
          propias: lectura,
          mes: nombreMes,
          clases: ayudante.clases.map(c => ({
            texto: `${DIAS_CORTOS[diaDeSemana(parsearFecha(c.fecha))]} ${+c.fecha.slice(8)}`,
            monto: c.monto
          })),
          total: ayudante.total,
          estimado: mes >= mesDe(HOY)
        }),
        telefono: estado.agendas[otro]?.telefono || ''
      };
    },
    marcar: () =>
      borrador.poner({
        tipo: 'ayudante',
        idInstructor: idLider,
        clave: mes + '|' + idAyudante,
        valor: !pago.pagado,
        monto: ayudante.total
      })
  };
}
/* abre el modal de una tarjeta (ver las claves arriba) */
export function verGanancia(clave) {
  const [tipo, idUno, idDos] = clave.split('|'),
    mes = mesVisible(),
    borrador = crearBorrador(HOY),
    modal = { recien: false, actual: null };
  abrirModal({
    vista() {
      const vista =
        tipo === 'com'
          ? comisionModal(idUno, mes, borrador)
          : ayudanteModal(idUno, idDos, mes, borrador, tipo === 'como');
      if (vista && modal.recien) vista.cuerpo = vista.cuerpo.replace('data-mc="marcar"', 'data-recien $&');
      modal.recien = false;
      modal.actual = vista;
      return vista;
    },
    clic(boton) {
      if (boton.dataset.mc !== 'marcar') return;
      modal.recien = true;
      modal.actual.marcar();
      refrescarModal();
    },
    sucio: () => borrador.sucio(),
    descartar: () => borrador.vaciar(),
    guardar: () => borrador.guardar('Cambios guardados'),
    resumen: () => modal.actual.resumen(),
    volverA: `.ctar[data-k="${CSS.escape(clave)}"] .ctar-abre`
  });
}

export const AYUDA_DE_COMISIONES = {
  titulo: 'Comisiones',
  que: 'Lo que facturás, la cancha, las comisiones y lo que te queda. Cada comisión la marca quien ' +
    'la paga, o el Editor.',
  como: `Facturado es lo mismo que ves en Alumnos (cuota y clases sueltas del mes, sin la deuda anterior), se haya
  cobrado o no. Cancha es lo mismo que ves en la pestaña Cancha. Si una clase tiene ayudante, a lo que factura la clase
  se le resta su cancha y el ayudante cobra su porcentaje de lo que queda (si la cancha cubre todo, cobra $0). Los
  autónomos pagan a la academia un porcentaje (por sede) de lo facturado menos la cancha; el instructor vinculado a la
  academia no paga, y cobra esas comisiones. Mientras el mes no termina, los números son estimados porque cuentan todas
  las clases agendadas. Al marcar algo como pagado queda anotado el monto de ese momento: si después cambia, su cuadro
  avisa cuánto era antes.`
};
