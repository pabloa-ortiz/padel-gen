/* Vista Cobros · Cancha (1.5.0 · C3, rehecha en 2.2.0): cuánto se paga de cancha por semana y sede, y si ya se pagó.
   Qué muestra: la tarjeta clara "Falta pagar" (con Total y Pagado), "Avisos" y una tarjeta por sede con UNA tarjeta por
   semana (sin repetirla por instructor): a la derecha, lo que FALTA pagar. Entran 3 semanas y media en la compu y 2 y
   media en el celular; el resto se desliza adentro y arranca en la primera semana sin pagar. Tocar una semana abre su
   modal: una fila por instructor (cruz roja = falta, tilde verde = pagada), "Pagaron todos" y "Ver todas las clases de
   la semana" (ahí se responde "¿Se paga la cancha?" de las canceladas). Nada se guarda hasta "Guardar cambios".
   Cada instructor guarda lo suyo en agendas/{instructor}.pagoCanchas['lunes|sede'] = { m: monto de ese momento }. Si
   después cambia el total, el modal avisa "Antes $X, ahora $Y".
   Qué exporta: dibujarCanchas (la llama dibujarCobros), rellenarCanchas (rellena sin redibujar todo), verCancha (abre
   el modal de una semana) y AYUDA_DE_CANCHA (el "?").
   ¿Dónde cambio…? las etiquetas de una semana → etiquetasDeSemanaHtml; cuántas semanas se ven → SEMANAS_A_LA_VISTA;
   las filas del modal → verCancha. Las cuentas están en js/canchas.js; acá solo se dibuja.
   Usa: js/canchas.js, js/marcas-cobros.js (lo que se escribe), js/piezas-cobros.js, js/modal-cobros.js y
   js/comunes.js. */
import {
  $,
  escaparHtml,
  DIAS_CORTOS,
  fechaDiaMes,
  formatearPrecio,
  nombreDeMes,
  DIAS_LARGOS,
  diaDeSemana,
  formatearFecha,
  parsearFecha,
  pluralizar,
  sumarDias
} from '../util.js?v=2.2.0';
import { estado } from '../estado.js?v=2.2.0';
import { icono } from '../iconos.js?v=2.2.0';
import { costoDeCancha, listaDeCanchas, listaSedes, mesDe, puedeEditar } from '../reglas.js?v=2.2.0';
import { nombreLargoDeMes } from './cobros.js?v=2.2.0';
import { canchasDelMes, clavePagoCancha, resumenDeCanchas } from '../canchas.js?v=2.2.0';
import { crearBorrador, conCambios } from '../marcas-cobros.js?v=2.2.0';
import { desplegar, rodar } from '../movimiento.js?v=2.2.0';
import {
  cajaHtml,
  avisosDeCobrosHtml,
  ponerAvisos,
  ponerRodando,
  etiquetaHtml,
  tarjetaHtml,
  activarTarjetas,
  inicialesHtml,
  inicialHtml,
  ordenDeInstructores,
  filaMarcarHtml
} from '../piezas-cobros.js?v=2.2.0';
import { abrirModal, refrescarModal } from '../modal-cobros.js?v=2.2.0';
import { resumenDeCancha } from '../resumenes.js?v=2.2.0';
import { HOY, avisosHtml, listaInstructores, nombreCorto } from '../comunes.js?v=2.2.0';

/* cuántas semanas se ven antes de deslizar: [celular, compu] */
const SEMANAS_A_LA_VISTA = [2.5, 3.5];
const pantallaAncha = matchMedia('(min-width: 900px)');
/* el mes que se está viendo (AAAA-MM) */
const mesVisible = () => estado.mesDeCobros || mesDe(HOY);
/* los instructores que se ven según el rol y el selector */
const instructoresVisibles = () =>
  estado.rol === 'inst'
    ? [estado.miIdInstructor].filter(id => estado.agendas[id])
    : estado.instructorDeCobros && estado.agendas[estado.instructorDeCobros]
      ? [estado.instructorDeCobros]
      : listaInstructores().map(([id]) => id);
/* las filas de cancha de los instructores visibles */
const filasDelMes = mes => instructoresVisibles().flatMap(id => canchasDelMes(id, mes));

/* ---------- las semanas ---------- */
const domingoDe = lunes => formatearFecha(sumarDias(parsearFecha(lunes), 6));
/* cómo está una semana respecto de hoy: 'futura' (no empezó), 'curso' o 'terminada' */
const momentoDe = lunes => (lunes > HOY ? 'futura' : domingoDe(lunes) >= HOY ? 'curso' : 'terminada');
/* días que pasaron desde el domingo de esa semana */
const diasDesdeElFin = lunes => Math.round((parsearFecha(HOY) - parsearFecha(domingoDe(lunes))) / 86400000);
/* "Del 7 al 13": los días de la semana que caen dentro del mes que se mira */
function rangoDeSemana(lunes, mes) {
  const [anio, numero] = mes.split('-').map(Number),
    desde = new Date(Math.max(parsearFecha(lunes), parsearFecha(mes + '-01'))).getDate(),
    hasta = new Date(Math.min(sumarDias(parsearFecha(lunes), 6), new Date(anio, numero, 0))).getDate();
  return desde === hasta ? `El ${desde}` : `Del ${desde} al ${hasta}`;
}
/* una semana de una sede: las filas (una por instructor) y sus sumas. Falta = lo que todavía no está marcado */
function resumirSemana(lunes, filas) {
  const pendientes = filas.filter(f => !f.pagado && f.cantidad > 0);
  return {
    lunes,
    filas,
    falta: pendientes.reduce((suma, f) => suma + f.total, 0),
    horas: filas.reduce((suma, f) => suma + f.cantidad, 0),
    sinCosto: filas.reduce((suma, f) => suma + f.sinCosto, 0),
    deben: pendientes.map(f => f.idInstructor),
    pagada: !pendientes.length && filas.some(f => f.pagado)
  };
}
/* [{ idSede, sede, semanas: [...] }] en el orden de las sedes */
function porSede(filas) {
  const sedes = new Map();
  for (const fila of filas) {
    if (!sedes.has(fila.idSede)) sedes.set(fila.idSede, { idSede: fila.idSede, sede: fila.sede, porLunes: new Map() });
    const semanas = sedes.get(fila.idSede).porLunes;
    if (!semanas.has(fila.lunes)) semanas.set(fila.lunes, []);
    semanas.get(fila.lunes).push(fila);
  }
  const orden = listaSedes().map(s => s.id);
  return [...sedes.values()]
    .sort((a, b) => orden.indexOf(a.idSede) - orden.indexOf(b.idSede))
    .map(({ idSede, sede, porLunes }) => ({
      idSede,
      sede,
      semanas: [...porLunes].sort(([a], [b]) => a.localeCompare(b)).map(([lunes, fs]) => resumirSemana(lunes, fs))
    }));
}
/* la etiqueta de cómo va una semana */
function etiquetaDeEstado(semana) {
  if (semana.pagada) return etiquetaHtml('listo', 'Pagada', 'ok');
  if (!semana.deben.length) return etiquetaHtml('info', 'Sin cargo');
  const momento = momentoDe(semana.lunes);
  if (momento === 'futura') return etiquetaHtml('horario', 'No empezó');
  if (momento === 'curso') return etiquetaHtml('semana', 'En curso');
  const dias = diasDesdeElFin(semana.lunes);
  return etiquetaHtml('horario', pluralizar(dias, 'día', 'días'), dias >= 7 ? 'ambar' : '');
}
/* las etiquetas de la tarjeta de una semana */
const etiquetasDeSemanaHtml = semana =>
  etiquetaDeEstado(semana) +
  etiquetaHtml('pelota', pluralizar(semana.horas, 'hora', 'horas')) +
  (semana.sinCosto ? etiquetaHtml('alerta', `${semana.sinCosto} sin costo`, 'ambar') : '');

/* ---------- la pantalla ---------- */
function ponerCuentas(mes, filas, sedes) {
  const resumen = resumenDeCanchas(filas),
    pendientes = [
      ...new Set(sedes.flatMap(s => s.semanas.filter(x => x.falta > 0 && x.lunes <= HOY).map(x => x.lunes)))
    ].sort(),
    terminadas = pendientes.filter(lunes => momentoDe(lunes) === 'terminada'),
    sinCosto = filas.reduce((suma, f) => suma + f.sinCosto, 0),
    pagan = filas.reduce((suma, f) => suma + f.cantidad, 0),
    avisos = [];
  if (filas.length && (!listaDeCanchas(mes) || (pagan && sinCosto === pagan)))
    avisos.push({ corto: 'sin costos', largo: 'No hay costos de cancha cargados para este mes (Ajustes, Comisiones)' });
  else if (sinCosto)
    avisos.push({
      corto: `${sinCosto} sin costo`,
      largo: sinCosto === 1 ? '1 clase sin costo, no suma al total' : `${sinCosto} clases sin costo, no suman al total`
    });
  ponerAvisos(avisos);
  ponerRodando('canFal', formatearPrecio(resumen.falta));
  ponerRodando('canTot', formatearPrecio(resumen.total));
  ponerRodando('canPag', formatearPrecio(resumen.pagado));
  $('#canFalN').innerHTML = pendientes.length
    ? pluralizar(pendientes.length, 'semana', 'semanas') +
      (terminadas.length
        ? `<span class="cnum-largo">. La más vieja es de hace ${pluralizar(
            diasDesdeElFin(terminadas[0]),
            'día',
            'días'
          )}</span>`
        : '')
    : 'Todo pagado.';
}
/* hasta dónde se deslizó cada sede (por mes), para que no salte al volver a dibujar */
const posiciones = new Map();
/* la altura de la lista de cada sede y la posición */
function medirSedes() {
  const mes = mesVisible(),
    ancha = pantallaAncha.matches;
  document.querySelectorAll('.csede').forEach(sede => {
    const lista = sede.querySelector('.ctar-lista'),
      primera = lista.firstElementChild;
    if (!primera) return;
    const hueco = parseFloat(getComputedStyle(lista).rowGap) || 0,
      cuantas = SEMANAS_A_LA_VISTA[ancha ? 1 : 0],
      alto = Math.round(primera.offsetHeight * cuantas + hueco * Math.floor(cuantas));
    /* en la compu todas las sedes miden lo mismo; en el celular se achica si hay menos */
    lista.style.height = ancha ? alto + 'px' : '';
    lista.style.maxHeight = alto + 'px';
    const clave = mes + '|' + sede.dataset.sede;
    if (posiciones.has(clave)) lista.scrollTop = posiciones.get(clave);
    else lista.scrollTop = lista.querySelector('.ctar[data-pendiente]')?.offsetTop || 0;
    marcarMas(sede, lista);
  });
}
/* marca la sede si quedan semanas más abajo (en el celular la lista se desvanece) */
const marcarMas = (sede, lista) =>
  sede.classList.toggle('hay-mas', lista.scrollTop + lista.clientHeight < lista.scrollHeight - 4);
/* rellena la tarjeta clara y las semanas (también cuando llegan datos nuevos) */
export function rellenarCanchas() {
  const body = $('#canBody');
  if (!body) return;
  const mes = mesVisible(),
    filas = filasDelMes(mes),
    sedes = porSede(filas),
    varios = instructoresVisibles().length > 1,
    montos = new Map(
      [...body.querySelectorAll('.ctar')].map(t => [t.dataset.k, t.querySelector('.ctar-v').textContent])
    );
  ponerCuentas(mes, filas, sedes);
  body.innerHTML = sedes.length
    ? sedes
        .map(({ idSede, sede, semanas }) => {
          const costo = costoDeCancha(idSede, '18:00', mes + '-01');
          return `<section class="csede" data-sede="${escaparHtml(idSede)}"><h3>${icono('cancha', 20)}<span>${
            escaparHtml(sede)
          }</span></h3>${
            costo ? `<small>${formatearPrecio(costo)} la hora</small>` : ''
          }<div class="csede-caja"><ul class="ctar-lista">${semanas
            .map(semana => {
              const tarjeta = tarjetaHtml({
                accion: 'canVer',
                clave: `${semana.lunes}|${idSede}`,
                nombre: rangoDeSemana(semana.lunes, mes),
                monto: formatearPrecio(semana.falta),
                etiquetas: etiquetasDeSemanaHtml(semana),
                iniciales: varios && semana.deben.length ? inicialesHtml(semana.deben) : '',
                etiquetaDeBoton: `Ver la semana ${rangoDeSemana(semana.lunes, mes).toLowerCase()} en ${sede}`
              });
              return semana.falta > 0
                ? tarjeta.replace('<li class="ctar"', '<li data-pendiente class="ctar"')
                : tarjeta;
            })
            .join('')}</ul></div></section>`;
        })
        .join('')
    : '<p class="muted">No hay clases en este mes.</p>';
  body.querySelectorAll('.ctar').forEach(tarjeta => {
    const antes = montos.get(tarjeta.dataset.k);
    if (antes !== undefined) rodar(tarjeta.querySelector('.ctar-v'), antes);
  });
  activarTarjetas(body);
  body.querySelectorAll('.csede').forEach(sede => {
    const lista = sede.querySelector('.ctar-lista');
    lista.addEventListener(
      'scroll',
      () => {
        if (!lista.isConnected) return;
        posiciones.set(mesVisible() + '|' + sede.dataset.sede, lista.scrollTop);
        marcarMas(sede, lista);
      },
      { passive: true }
    );
  });
  medirSedes();
}
pantallaAncha.addEventListener('change', () => medirSedes());
/* llegan las letras y cambia el alto de las tarjetas */
document.fonts?.ready.then(() => medirSedes());
/* dibuja la pantalla. 'selector' es la tarjeta de arriba (la arma js/vistas/cobros.js) */
export function dibujarCanchas(selector) {
  estado.cambiosSinGuardar = false;
  const mes = mesVisible(),
    academia = estado.rol === 'admin' && !estado.instructorDeCobros;
  $('#main').innerHTML =
    avisosHtml() +
    selector +
    `<div class="cobh"><div class="cobh-lado">${cajaHtml({
      k: academia ? 'Falta pagar de cancha' : 'Te falta pagar',
      idNumero: 'canFal',
      idSub: 'canFalN',
      numeros: `<div class="cnum-fila"><span class="k">Total de ${nombreLargoDeMes(mes)}</span><b
      id="canTot">$0</b></div>
      <div class="cnum-fila"><span class="k">Pagado</span><b
      id="canPag">$0</b></div>`
    })}${avisosDeCobrosHtml()}</div><div class="cobh-lista"><div class="csedes" id="canBody"></div></div></div>`;
  rellenarCanchas();
}

/* ---------- el modal de una semana ---------- */
const diaCorto = fecha => `${DIAS_CORTOS[(parsearFecha(fecha).getDay() + 6) % 7]} ${fechaDiaMes(fecha)}`;
/* una clase de la semana; en las canceladas, "¿Se paga la cancha?" */
function claseHtml(idInstructor, clase) {
  const cancelada = /^Cancelada/.test(clase.motivo),
    detalle = cancelada
      ? 'cancelada'
      : ['Clase dada', 'Turno vacío'].includes(clase.motivo)
        ? ''
        : clase.motivo.toLowerCase(),
    opcion = (valor, texto) => {
      const elegida = (clase.paga ? 'si' : 'no') === valor;
      return `<button type="button" class="csn${elegida ? ' on' : ''}" data-mc="paga" data-k="${idInstructor}|${
        clase.fecha
      }|${clase.idClase}|${valor}" aria-pressed="${elegida}"${
        puedeEditar(idInstructor) ? '' : ' disabled'
      }>${texto}</button>`;
    };
  return `<div class="ccl${clase.paga ? '' : ' no-paga'}">${icono('pelota', 18)}<span>${escaparHtml(
    diaCorto(clase.fecha)
  )} <em>${escaparHtml(clase.hora)}${detalle ? ', ' + escaparHtml(detalle) : ''}</em></span><b>${
    clase.sinCosto ? 'sin costo' : clase.paga ? formatearPrecio(clase.costo) : 'No paga'
  }</b></div>${
    cancelada
      ? `<div class="ccl-preg"><span>¿Se paga la cancha?</span>${opcion('si', 'Sí')}${opcion('no', 'No')}</div>`
      : ''
  }`;
}
/* abre el modal de una semana y sede ('lunes|idSede') */
export function verCancha(clave) {
  const [lunes, ...resto] = clave.split('|'),
    idSede = resto.join('|'),
    mes = mesVisible(),
    borrador = crearBorrador(HOY),
    modal = { verClases: false, recien: '' };
  const filasDeLaSemana = () => filasDelMes(mes).filter(f => f.lunes === lunes && f.idSede === idSede);
  const vistas = () => conCambios(borrador.lista(), HOY, filasDeLaSemana);
  const marcable = fila => fila.cantidad > 0 || fila.pagado;
  const poner = (fila, valor) =>
    borrador.poner({
      tipo: 'cancha',
      idInstructor: fila.idInstructor,
      clave: clavePagoCancha(lunes, idSede),
      valor,
      monto: fila.total
    });

  function vista() {
    const filas = vistas();
    if (!filas.length) return null;
    const semana = resumirSemana(lunes, filas),
      orden = ordenDeInstructores(filas.map(f => f.idInstructor)),
      recien = modal.recien,
      mesCorto = nombreDeMes(mes).slice(0, 3).toLowerCase();
    modal.recien = '';
    let cuerpo = `<section class="cobm-bloque"><header>${icono('cancha', 20)}<span>${escaparHtml(
      filas[0].sede
    )}</span></header>${orden
      .map(id => {
        const fila = filas.find(f => f.idInstructor === id),
          nombre = nombreCorto(id),
          marca = filaMarcarHtml({
            k: id,
            pagado: fila.pagado,
            puede: puedeEditar(id) && marcable(fila),
            delante: inicialHtml(id),
            texto: nombre,
            detalle: pluralizar(fila.cantidad, 'hora', 'horas'),
            monto: formatearPrecio(fila.total),
            nombre: `Cancha de ${nombre}`
          });
        return `${recien === id ? marca.replace('data-mc=', 'data-recien data-mc=') : marca}${
          fila.cambio
            ? `<p class="cobm-nota">Antes ${formatearPrecio(fila.montoPagado)}, ahora ${formatearPrecio(
                fila.total
              )}</p>`
            : ''
        }<div class="cobm-extra"${modal.verClases ? '' : ' hidden'}>${fila.clases
          .map(clase => claseHtml(id, clase))
          .join('')}</div>`;
      })
      .join('')}`;
    const editables = filas.filter(f => puedeEditar(f.idInstructor) && f.cantidad > 0);
    if (editables.length > 1)
      cuerpo += `<button type="button" class="mk-todo" data-mc="todos"${
        editables.some(f => !f.pagado) ? '' : ' disabled'
      }>Pagaron todos</button>`;
    cuerpo += `</section><button type="button" class="cobm-ver" data-mc="clases" aria-expanded="${
      modal.verClases
    }"><span>${modal.verClases ? 'Ocultar las clases' : 'Ver todas las clases de la semana'}</span>${icono(
      'desplegar',
      20
    )}</button>`;
    return {
      titulo: `${escaparHtml(rangoDeSemana(lunes, mes))} de ${mesCorto}`,
      monto: formatearPrecio(semana.falta),
      etiqueta: etiquetaDeEstado(semana),
      cuerpo,
      guardar: filas.some(f => puedeEditar(f.idInstructor))
    };
  }
  function clic(boton) {
    const { mc, k } = boton.dataset;
    if (mc === 'marcar') {
      const fila = vistas().find(f => f.idInstructor === k);
      if (!fila) return;
      modal.recien = k;
      poner(fila, !fila.pagado);
      refrescarModal();
    } else if (mc === 'todos') {
      for (const fila of vistas())
        if (puedeEditar(fila.idInstructor) && fila.cantidad > 0 && !fila.pagado) poner(fila, true);
      refrescarModal();
    } else if (mc === 'paga') {
      const [idInstructor, fecha, idClase, valor] = k.split('|');
      borrador.poner({ tipo: 'cancelada', idInstructor, clave: idClase + '|' + fecha, valor });
      refrescarModal();
    } else if (mc === 'clases') {
      modal.verClases = !modal.verClases;
      boton.setAttribute('aria-expanded', modal.verClases);
      boton.querySelector('span').textContent = modal.verClases
        ? 'Ocultar las clases'
        : 'Ver todas las clases de la semana';
      document.querySelectorAll('#cobm .cobm-extra').forEach(caja => desplegar(caja, modal.verClases));
    }
  }
  /* lo marcado como pagado se guarda con el total como queda después de responder por las canceladas */
  function guardar() {
    const filas = vistas();
    for (const cambio of borrador.lista()) {
      if (cambio.tipo !== 'cancha' || !cambio.valor) continue;
      const fila = filas.find(f => f.idInstructor === cambio.idInstructor);
      if (fila && fila.total !== cambio.monto) poner(fila, true);
    }
    return borrador.guardar('Cambios guardados');
  }
  /* lo que dice "Copiar resumen" (para el club): con las respuestas sin guardar; la semana entera, pagada o no */
  function resumen() {
    const filas = vistas(),
      clases = filas.flatMap(fila => fila.clases).filter(clase => clase.paga);
    return {
      texto: resumenDeCancha({
        sede: filas[0].idSede ? filas[0].sede : '',
        semana: `${rangoDeSemana(lunes, mes).toLowerCase()} de ${nombreLargoDeMes(mes)}`,
        abierto: modal.verClases,
        clases: clases.map(clase => ({
          fecha: clase.fecha,
          dia: `${DIAS_LARGOS[diaDeSemana(parsearFecha(clase.fecha))]} ${+clase.fecha.slice(8)}`,
          hora: clase.hora,
          cancelada: /^Cancelada/.test(clase.motivo)
        })),
        total: filas.reduce((suma, fila) => suma + fila.total, 0)
      }),
      telefono: ''
    };
  }
  abrirModal({
    vista,
    resumen,
    clic,
    sucio: () => borrador.sucio(),
    descartar: () => borrador.vaciar(),
    guardar,
    volverA: `.ctar[data-k="${CSS.escape(clave)}"] .ctar-abre`
  });
}

export const AYUDA_DE_CANCHA = {
  titulo: 'Cancha',
  que: 'Lo que se paga de cancha por semana y por sede.',
  como: `Cada clase usa el costo de cancha de su sede y su horario, del mes de su fecha. Paga la clase dada, el turno
  vacío (sirve para reservar) y la clase cancelada sobre la hora. No paga la clase cancelada con tiempo ni la que se
  queda sin nadie porque todos avisaron a tiempo. Una semana que cruza de mes se cuenta entera en el mes de su lunes. Al
  marcar una semana como pagada queda anotado el total de ese momento: si después cambia, el cuadro de la semana avisa
  cuánto era antes.`
};
