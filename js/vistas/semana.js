/* Vista Calendario (2.3.0): el calendario del equipo y del alumno (pestaña "Semana"), de lunes a sábado (los domingos
   no hay clases), con su fila de filtros, la ayuda "?" y las fichas de solo lectura.
   Celular (menos de 900 px): un día por vez, con la semana arriba (tira de 6 días; deslizarla cambia de semana) y los
   turnos de la misma hora apilados. Compu: la semana entera, con los turnos de cada hora apilados en su casillero
   (sin carrusel). Si en un casillero hay más de 3, aparece "+N más". Al pasar el mouse, una tira "+" permite agregar
   otra clase a esa misma hora.
   Qué exporta: dibujarSemana (arma la pantalla en #main), puntosDeCupoHtml (los puntitos del cupo, los usa el Inicio),
   cambiarDiaDelCalendario (deslizar el día en el celular), pasarClaseJunta, abrirAyudaDelCalendario (el "?"),
   abrirDetalleClase (detalle de solo lectura para el alumno), abrirFichaAyudante e iniciarSemana (deja andando el
   cuadro de detalle y el deslizado de la tira de días).
   Usa: js/estado.js (estado), js/util.js, js/reglas.js (clasesDelDia, pasaFiltros, nivel, canchas, permisos),
   js/calendario-filtros.js (la fila de filtros), js/comunes.js, js/iconos.js, js/estados.js y textoDelDia de
   js/vistas/disponibles.js.
   La ventana de la clase (detalle y editar) vive en js/dialogo-clase.js; los clics en tarjetas y casilleros salen de
   index.html (".chip" abre la clase, ".half.can" crea una).
   Ayudante (1.5.0, C1): con el filtro de instructor en X, la grilla también muestra las clases donde X es el ayudante
   (pasaFiltrosSemana), con la marca "Ayudante". Tocar esa tarjeta abre abrirFichaAyudante (ficha de solo lectura).
   ¿Dónde cambio…?
     la tarjeta de un turno ............... tarjetaDeClaseHtml, acá abajo (y .cal-card en css/estilos.css)
     la línea de lugares de la tarjeta .... lineaDeCupoHtml (.cal-linea)
     cuántas tarjetas entran antes del "+N" . MAX_APILADAS
     el estado Con lugar / Confirmada / Llena  estadoDelTurno en js/comunes.js
     la tira de días del celular ........... dibujarSemana (cal-tira) e iniciarTiraDeDias
     el texto de la ayuda .................. abrirAyudaDelCalendario
   Lo llama: dibujar() en index.html cuando la pestaña es "semana". */
import {
  $,
  escaparHtml,
  DIAS_CORTOS,
  DIAS_LARGOS,
  formatearFecha,
  parsearFecha,
  sumarDias,
  diaDeSemana,
  fechaLarga,
  pluralizar
} from '../util.js?v=2.3.0';
import { estado } from '../estado.js?v=2.3.0';
import {
  OBJETIVOS,
  cupoDeClase,
  textoDispersion,
  dispersionDeClase,
  nivelComoCategoria,
  horasEnPunto,
  DURACION_MIN,
  horaAMinutos,
  minutosAHora,
  sedePorId,
  listaSedes,
  esStaff,
  puedeEditar,
  puedeCrear,
  permitidoEnFranja,
  horaCubierta,
  clasesDelDia,
  canchasDeSede,
  canchasOcupadas,
  pasaFiltrosSemana,
  esAyudanteDelFiltro,
  faltaDeAlumno
} from '../reglas.js?v=2.3.0';
import {
  HOY,
  nombreDeInstructor,
  nombreDeAlumno,
  avisosHtml,
  encabezadoSeccionHtml,
  estadoDelTurno,
  fechaDeHoyLarga,
  tituloDeCalendarioHtml
} from '../comunes.js?v=2.3.0';
import { filaDeFiltrosHtml, activarFiltros } from '../calendario-filtros.js?v=2.3.0';
import { abrirModal } from '../modal-cobros.js?v=2.3.0';
import { sinMovimiento } from '../movimiento.js?v=2.3.0';
import { icono } from '../iconos.js?v=2.3.0';
import { cargandoHtml } from '../estados.js?v=2.3.0';
import { textoDelDia } from './disponibles.js?v=2.3.0';

/* puntitos del cupo de un turno: fijos, esporádicos y lugares libres (+N si hay de más) */
export function puntosDeCupoHtml(ocurrencia) {
  const cantidad = ocurrencia.cantidad,
    cupo = cupoDeClase(ocurrencia.clase);
  return (
    Array.from(
      { length: cupo },
      (_, i) => `<i class="${i < ocurrencia.cantidadFijos ? 'on' : i < cantidad ? 'es' : ''}"></i>`
    ).join('') + (cantidad > cupo ? `<span class="more">+${cantidad - cupo}</span>` : '')
  );
}
/* la línea al pie de la tarjeta del Calendario (2.3.0): un tramo por lugar del cupo (dorado fijo, lima esporádico, gris
   libre) y "+N" si hay más que el cupo. El texto oculto lo dice para los lectores de pantalla. */
function lineaDeCupoHtml(ocurrencia) {
  const cupo = cupoDeClase(ocurrencia.clase),
    cantidad = ocurrencia.cantidad,
    tramos = Array.from(
      { length: cupo },
      (_, i) => `<i class="${i < ocurrencia.cantidadFijos ? 'on' : i < cantidad ? 'es' : ''}"></i>`
    ).join('');
  return (
    `<span class="cal-linea" aria-hidden="true">${tramos}${
      cantidad > cupo ? `<span class="more">+${cantidad - cupo}</span>` : ''
    }</span><span class="solo-lectores">${ocurrencia.cantidadFijos} fijos y ${
      ocurrencia.cantidadEsporadicos
    } esporádicos de ${cupo} lugares</span>`
  );
}
/* nombre de pila de un alumno, para la línea de "quiénes vienen" de la tarjeta */
const nombreDePila = idAlumno =>
  String(estado.alumnos[idAlumno]?.nombre || nombreDeAlumno(idAlumno)).trim().split(' ')[0];
/* HTML de la tarjeta de un turno (2.0, C5): hora – fin y estado, sede, instructor, quiénes vienen (equipo) o los
   lugares libres (alumno), puntitos del cupo y nivel del turno. Es un botón si quien mira puede abrirla. */
function tarjetaDeClaseHtml(ocurrencia) {
  const categoria = nivelComoCategoria(ocurrencia.nivel),
    editable = puedeEditar(ocurrencia.idInstructor),
    sede = sedePorId(ocurrencia.clase.sede),
    where = sede?.nombre || 'Sin sede';
  /* ayudante (1.5.0): quien mira es el ayudante de esa fecha y no puede editar la clase: la tarjeta abre una ficha de
     solo lectura (data-ay) */
  const comoAyudante = esAyudanteDelFiltro(ocurrencia),
    fichaAyudante = comoAyudante && !editable;
  const reemplazos = ocurrencia.excepcion?.reemp || {};
  const datos =
    ` data-i="${escaparHtml(ocurrencia.idInstructor)}" data-c="${escaparHtml(ocurrencia.idClase)}" ` +
    `data-d="${ocurrencia.fechaTexto}" data-h="${escaparHtml(ocurrencia.hora)}" type="button"`;
  const attrs = editable ? datos : fichaAyudante ? ' data-ay="1"' + datos : '';
  const tag = editable || fichaAyudante ? 'button' : 'div';
  const vac = !ocurrencia.cancelada && ocurrencia.cantidad === 0 && esStaff();
  const dispersion = dispersionDeClase(ocurrencia);
  const est = estadoDelTurno(ocurrencia);
  const fin = minutosAHora(horaAMinutos(ocurrencia.hora) + DURACION_MIN);
  const libres = Math.max(0, cupoDeClase(ocurrencia.clase) - ocurrencia.cantidad);
  /* cartelito (title) con todos los datos; nombres de alumnos solo para el equipo */
  const detalle = [
    `${DIAS_CORTOS[diaDeSemana(new Date(ocurrencia.fechaTexto + 'T12:00'))]} ${ocurrencia.hora} - ${fin}, ${where}`,
    nombreDeInstructor(ocurrencia.idInstructor),
    comoAyudante
      ? 'Ayudante'
      : esStaff() && ocurrencia.ayudante
        ? 'Ayudante: ' + nombreDeInstructor(ocurrencia.ayudante)
        : '',
    [categoria?.nombre, OBJETIVOS[ocurrencia.objetivo]].filter(Boolean).join(', '),
    est.texto,
    dispersion ? '⚠ ' + textoDispersion(dispersion) : '',
    esStaff() && ocurrencia.alumnosQueVan.length
      ? 'Alumnos: ' +
        ocurrencia.alumnosQueVan
          .map(x =>
            reemplazos[x] ? `${nombreDeAlumno(x)} (reemplaza a ${nombreDeAlumno(reemplazos[x])})` : nombreDeAlumno(x)
          )
          .join(', ')
      : ''
  ]
    .filter(Boolean)
    .map(escaparHtml)
    .join('&#10;');
  const quienes = esStaff()
    ? ocurrencia.alumnosQueVan.map(x => escaparHtml(nombreDePila(x))).join(', ')
    : ocurrencia.cancelada
      ? ''
      : pluralizar(libres, 'lugar libre', 'lugares libres');
  /* el ayudante va como un puntito; el texto ("Ayudante" o "con Fulano") se despliega al pasar el mouse */
  const textoAyudante = comoAyudante
    ? 'Ayudante'
    : esStaff() && ocurrencia.ayudante
      ? 'con ' + nombreDeInstructor(ocurrencia.ayudante)
      : '';
  const ayudante = textoAyudante
    ? `<span class="cal-ayu" tabindex="0" aria-label="${escaparHtml(textoAyudante)}"><i></i><span
    class="cal-ayu-t">${escaparHtml(textoAyudante)}</span></span>`
    : '';
  const nombreCorto = String(nombreDeInstructor(ocurrencia.idInstructor)).trim().split(' ')[0];
  /* "Inicial en Palermo": el nivel del turno y la sede (si no hay nivel, solo la sede) */
  const nivelYSede = categoria
    ? `<span class="cal-nivel">${escaparHtml(categoria.nombre)}</span> en ${escaparHtml(where)}`
    : escaparHtml(where);
  const cuerpo =
    `<${tag} class="chip cal-card est-${est.clave}${ocurrencia.cancelada ? ' canc' : ''}${vac ? ' vac' : ''}${
      comoAyudante ? ' ayc' : ''
    }"${attrs} title="${detalle}">` +
    `<span class="cal-hora">${escaparHtml(ocurrencia.hora)}<small> - ${fin}</small></span>` +
    `<span class="cal-inst"><span class="cal-txt">${escaparHtml(nombreCorto)}</span>${ayudante}</span>` +
    `<span class="estado mini ${est.clase}">${escaparHtml(est.texto)}</span>` +
    `<span class="cal-sede"><span class="cal-txt">${nivelYSede}<span class="cal-inst2">, ${
      escaparHtml(nombreCorto)
    }</span></span>${
      dispersion
        ? `<span class="dw" role="img" aria-label="Niveles dispares">${icono('alerta', 16)}</span>`
        : ''
    }${OBJETIVOS[ocurrencia.objetivo] ? `<span class="tg">${OBJETIVOS[ocurrencia.objetivo]}</span>` : ''}</span>` +
    (quienes ? `<span class="cal-quienes"><span class="cal-txt">${quienes}</span></span>` : '') +
    lineaDeCupoHtml(ocurrencia) +
    `</${tag}>`;
  /* cancelada y a futuro: "Usar" abre una clase nueva en ese mismo horario (el lugar quedó libre) */
  const usable = ocurrencia.cancelada && esStaff() && puedeCrear() && ocurrencia.fechaTexto >= HOY;
  if (usable)
    return (
      `<div class="chw con-usar">${cuerpo}<button type="button" class="usar" data-a="usarHorario" ` +
      `data-d="${ocurrencia.fechaTexto}" data-h="${escaparHtml(ocurrencia.hora)}" ` +
      `title="Usar este horario para una clase nueva">${icono('agregar', 16)}Usar</button></div>`
    );
  return cuerpo;
}
/* los días de la semana que existen: de lunes a sábado (los domingos no hay clases) */
const DIAS_VISIBLES = 6;
/* cuántas tarjetas se ven por casillero antes del "+N más" */
const MAX_APILADAS = 3;
/* orden de las clases de un casillero: por hora, sede e instructor */
const ordenDeClases = (ocurrenciaA, ocurrenciaB) =>
  horaAMinutos(ocurrenciaA.hora) - horaAMinutos(ocurrenciaB.hora) ||
  String(sedePorId(ocurrenciaA.clase.sede)?.nombre || '').localeCompare(
    String(sedePorId(ocurrenciaB.clase.sede)?.nombre || '')
  ) ||
  nombreDeInstructor(ocurrenciaA.idInstructor).localeCompare(nombreDeInstructor(ocurrenciaB.idInstructor));
/* cambia el día elegido del celular (+1 o -1); en el borde de la semana pasa a la anterior o a la siguiente */
export function cambiarDiaDelCalendario(salto) {
  let dia = estado.diaSeleccionado + salto;
  if (dia < 0) {
    estado.lunesSemana = sumarDias(estado.lunesSemana, -7);
    dia = 5;
  } else if (dia > 5) {
    estado.lunesSemana = sumarDias(estado.lunesSemana, 7);
    dia = 0;
  }
  estado.diaSeleccionado = dia;
}
/* celular, clases juntas: marca cuál se está viendo (la tarjeta y su puntito) y la recuerda para el próximo dibujo */
function marcarClaseJunta(carril, cual) {
  const pila = carril.closest('.cal-pila');
  [...carril.children].forEach((ficha, i) => ficha.classList.toggle('activa', i === cual));
  pila.querySelectorAll('.cal-puntos button').forEach((punto, i) => punto.setAttribute('aria-current', i === cual));
  estado.calJuntas[carril.dataset.k] = cual;
}
/* lo que hay que correr la fila para que se vea la clase número "cual" */
const correrHasta = (carril, cual) => carril.children[cual].offsetLeft - carril.children[0].offsetLeft;
/* tocar un puntito lleva a esa clase. Con el dedo, la fila de clases juntas se desliza sola (es del navegador) */
export function pasarClaseJunta(boton) {
  const carril = boton.closest('.cal-pila').querySelector('.cal-carril'),
    quieto = matchMedia('(prefers-reduced-motion: reduce)').matches;
  carril.scrollTo({ left: correrHasta(carril, +boton.dataset.i), behavior: quieto ? 'auto' : 'smooth' });
}
/* mientras se desliza una fila de clases juntas, el puntito acompaña */
function alDeslizarClases(evento) {
  const carril = evento.target;
  if (!carril.classList?.contains('cal-carril') || !carril.clientWidth) return;
  const paso = correrHasta(carril, 1),
    cual = Math.round(carril.scrollLeft / paso);
  if (cual !== estado.calJuntas[carril.dataset.k]) marcarClaseJunta(carril, cual);
}
/* después de dibujar, cada fila de clases juntas vuelve a mostrar la que se estaba viendo */
function ubicarClasesJuntas() {
  document.querySelectorAll('.cal-carril').forEach(carril => {
    const cual = Math.min(estado.calJuntas[carril.dataset.k] || 0, carril.children.length - 1);
    if (cual) carril.scrollLeft = correrHasta(carril, cual);
  });
}
/* el casillero de un día y una hora: el fondo para crear (mitades) y las tarjetas apiladas encima */
function celdaHtml(fechaTexto, fila, lista, { celular, puedeCrearTurno }) {
  const mediaHora = minutosAHora(horaAMinutos(fila) + 30),
    sinFranja = !horaCubierta(fechaTexto, fila, 60),
    sinConexion = navigator.onLine === false;
  const puede = hora =>
    !sinConexion &&
    puedeCrearTurno &&
    (estado.rol === 'admin' || permitidoEnFranja(estado.miIdInstructor, fechaTexto, hora, estado.filtros.sede || ''));
  /* en el celular toda la hora es un solo botón que abre a la hora en punto (evita cargar 18:30 sin querer) */
  const todaLaHora = celular && (puede(fila) || puede(mediaHora));
  const mitad = (hora, cls) => {
    const can = celular ? todaLaHora : puede(hora),
      off = !sinFranja && !horaCubierta(fechaTexto, hora, 30);
    return `<div class="half ${cls}${can ? ' can' : ''}${off ? ' off' : ''}" data-h="${celular ? fila : hora}"></div>`;
  };
  /* compu (2.3.0): "+" para sumar otra clase a la misma hora que esa, solo si ahí se puede crear */
  const hayCancha = hora =>
    (estado.filtros.sede ? [{ id: estado.filtros.sede }] : listaSedes()).some(
      ({ id }) => !canchasDeSede(id) || canchasOcupadas(fechaTexto, hora, id) < canchasDeSede(id)
    );
  const sumarHtml = (hora, clase = '') =>
    !celular && puede(hora) && hayCancha(hora)
      ? `<button type="button" class="cal-sumar${clase}" data-a="calSumar" data-d="${fechaTexto}" data-h="${escaparHtml(
          hora
        )}" aria-label="Sumar otra clase el ${escaparHtml(fechaLarga(fechaTexto))} a las ${escaparHtml(
          hora
        )}" title="Sumar otra clase">${icono('mas', 18)}</button>`
      : '';
  const clave = fechaTexto + '|' + fila,
    abierta = estado.calMas.has(clave),
    visibles = abierta ? lista : lista.slice(0, MAX_APILADAS),
    resto = lista.length - visibles.length;
  /* compu, dos o más clases a la misma hora: se apilan con un contador y, con el mouse encima, se abren al lado */
  const agrupa = !celular && lista.length > 1,
    columna = Math.round((parsearFecha(fechaTexto) - parsearFecha(formatearFecha(estado.lunesSemana))) / 86400000),
    primera = Math.max(-columna, Math.min(DIAS_VISIBLES - 1 - columna - (lista.length - 1), -(lista.length - 1) / 2));
  /* celular, dos o más a la misma hora: se ve una por vez y se pasa deslizando, con un puntito por clase. Van en fila,
     así todas ocupan lo mismo que la más alta y al pasar de una a otra no se mueve el resto */
  const juntas = celular && lista.length > 1,
    activa = juntas ? Math.min(estado.calJuntas[clave] || 0, lista.length - 1) : 0;
  const fichas = (juntas || agrupa ? lista : visibles)
    .map((o, k) => {
      const clases = juntas && k === activa ? 'ev activa' : 'ev';
      const sumar = !agrupa && lista.length === 1 ? sumarHtml(o.hora) : '';
      return `<div class="${clases}${sumar ? ' con-sumar' : ''}"${
        agrupa ? ` style="--k:${k}"` : ''
      }>${tarjetaDeClaseHtml(o)}${sumar}</div>`;
    })
    .join('');
  const tarjetas = juntas ? `<div class="cal-carril" data-k="${clave}">${fichas}</div>` : fichas;
  const puntos = lista
    .map(
      (_, k) => `<button type="button" data-a="juntas" data-i="${k}" aria-current="${k === activa}"
      aria-label="Clase ${k + 1} de ${lista.length}"></button>`
    )
    .join('');
  const control = juntas ? `<div class="cal-puntos">${puntos}</div>` : '';
  const mas = agrupa || juntas ? '' :
    resto > 0
      ? `<button type="button" class="cal-mas" data-a="calMas" data-k="${clave}">+${resto} más</button>`
      : abierta && lista.length > MAX_APILADAS
        ? `<button type="button" class="cal-mas" data-a="calMas" data-k="${clave}">Ver menos</button>`
        : '';
  const ahora = new Date(),
    minutosAhora = ahora.getHours() * 60 + ahora.getMinutes(),
    inicioFila = horaAMinutos(fila);
  /* la raya roja de "ahora" en la columna de hoy */
  const raya =
    !celular &&
    fechaTexto === HOY &&
    formatearFecha(ahora) === HOY &&
    minutosAhora >= inicioFila &&
    minutosAhora < inicioFila + 60
      ? `<i class="cal-ahora" style="top:${(((minutosAhora - inicioFila) / 60) * 100).toFixed(1)}%"></i>`
      : '';
  return `<div class="dcol${fechaTexto === HOY ? ' hoy' : ''}${sinFranja ? ' sin-franja' : ''}" data-ds="${fechaTexto}"
  data-fila="${fila}"><div class="cal-fondo">${mitad(fila, 't')}${mitad(mediaHora, 'b')}</div>${raya}<div
  class="cal-pila${agrupa ? ' grupo' : ''}"${
    agrupa ? ` style="--n:${lista.length};--p0:${primera}"` : ''
  }>${tarjetas}${
    agrupa ? `<span class="cal-cuenta">${lista.length}</span>${sumarHtml(lista.at(-1).hora, ' junta')}` : ''
  }${
    mas
  }${control}</div></div>`;
}
/* el aviso de arriba si no hay horarios asignados o instructores */
function avisoDeCalendarioHtml() {
  if (!estado.datosListos) return '';
  if (estado.rol === 'inst' && estado.miIdInstructor && !(estado.agendas[estado.miIdInstructor]?.franjas || []).length)
    return (
      `<p class="note">Todavía no tenés horarios asignados, así que no podés cargar turnos. Pedile al ` +
      `administrador que cargue tus franjas.</p>`
    );
  if (!Object.keys(estado.agendas).length)
    return `<p class="note">Todavía no hay instructores cargados.${
      estado.rol === 'admin' ? ' Agregalos en <a href="#ajustes">Ajustes</a>.' : ''
    }</p>`;
  return '';
}
/* dibuja el Calendario (2.0, C5): celular = un día por vez con la semana arriba; compu = semana entera. Los turnos
   de la misma hora van apilados en su casillero. Las estadísticas y "Tus próximas clases" van al Inicio. */
export function dibujarSemana() {
  if (!estado.datosListos) {
    $('#main').innerHTML = avisosHtml() + encabezadoSeccionHtml('Calendario') + cargandoHtml('grilla');
    return;
  }
  const celular = matchMedia('(max-width:899px)').matches,
    dias = [0, 1, 2, 3, 4, 5].map(i => sumarDias(estado.lunesSemana, i)),
    mostrar = celular ? [estado.diaSeleccionado] : [0, 1, 2, 3, 4, 5],
    puedeCrearTurno = puedeCrear();
  const porCasillero = {},
    cuentaDelDia = [0, 0, 0, 0, 0, 0];
  dias.forEach((fecha, i) => {
    const fechaTexto = formatearFecha(fecha);
    for (const ocurrencia of clasesDelDia(fechaTexto)) {
      if (!pasaFiltrosSemana(ocurrencia)) continue;
      cuentaDelDia[i]++;
      const fila = minutosAHora(Math.floor(horaAMinutos(ocurrencia.hora) / 60) * 60);
      (porCasillero[fechaTexto + '|' + fila] = porCasillero[fechaTexto + '|' + fila] || []).push(ocurrencia);
    }
  });
  /* filas de cada hora en punto: las del horario del centro y las de cualquier clase que caiga afuera */
  const horas = horasEnPunto(),
    todas = Object.values(porCasillero).flat();
  const minutosInicio = Math.min(horaAMinutos(horas[0]), ...todas.map(o => Math.floor(horaAMinutos(o.hora) / 60) * 60)),
    minutosFin = Math.max(
      horaAMinutos(horas.at(-1)) + 60,
      ...todas.map(o => Math.ceil((horaAMinutos(o.hora) + DURACION_MIN) / 60) * 60)
    );
  const filas = [];
  for (let minutos = minutosInicio; minutos < minutosFin; minutos += 60) filas.push(minutosAHora(minutos));
  let grilla = celular
    ? ''
    : '<div class="corner"></div>' +
      mostrar
        .map(i => {
          const fechaTexto = formatearFecha(dias[i]);
          const cuenta = pluralizar(cuentaDelDia[i], 'clase', 'clases');
          const marca = fechaTexto === HOY ? ' today' : '';
          return `<div class="dh${marca}"><b>${DIAS_CORTOS[i]}</b><span
          class="dn">${dias[i].getDate()}</span><small>${cuenta}</small>${
            esStaff() && textoDelDia(fechaTexto)
              ? `<button type="button" class="dcp" data-cpd="${fechaTexto}" title="Copiar lugares libres"
        aria-label="Copiar lugares libres del ${DIAS_LARGOS[i]} ${dias[i].getDate()}">${icono('copiar', 18)}</button>`
              : ''
          }</div>`;
        })
        .join('');
  for (const fila of filas) {
    grilla += `<div class="th">${fila}</div>`;
    for (const i of mostrar) {
      const fechaTexto = formatearFecha(dias[i]),
        lista = (porCasillero[fechaTexto + '|' + fila] || []).sort(ordenDeClases);
      /* instructor: primero sus clases */
      if (estado.rol === 'inst')
        lista.sort(
          (a, b) =>
            (b.idInstructor === estado.miIdInstructor) - (a.idInstructor === estado.miIdInstructor) ||
            ordenDeClases(a, b)
        );
      grilla += celdaHtml(fechaTexto, fila, lista, { celular, puedeCrearTurno });
    }
  }
  const tira = celular
    ? `<div class="cal-tira" role="group" aria-label="Días de la semana (deslizá para cambiar de semana)"><div
      class="cal-tira-dias"><i class="cal-burbuja" style="--i:${estado.diaSeleccionado}"></i>${dias
        .map(
          (d, i) => `<button type="button" class="dchip${i === estado.diaSeleccionado ? ' on' : ''}${
            formatearFecha(d) === HOY ? ' hoy' : ''
          }" data-day="${i}" aria-pressed="${
            i === estado.diaSeleccionado
          }"><span>${DIAS_CORTOS[i]}</span><b>${d.getDate()}</b><i
          class="${cuentaDelDia[i] ? 'on' : ''}"></i></button>`
        )
        .join('')}</div></div><div class="solo-lectores"><button type="button" data-a="prev">Semana
        anterior</button><button type="button" data-a="next">Semana siguiente</button></div>`
    : '';
  const hayClases = todas.length > 0;
  /* celular: debajo de los días, "Copiar lugares libres" y, mirando otro día, "Hoy" */
  const fechaElegida = formatearFecha(dias[estado.diaSeleccionado]);
  const copiar =
    celular && esStaff() && textoDelDia(fechaElegida)
      ? `<button type="button" class="ghost cal-copiar" data-cpd="${fechaElegida}">${icono(
          'copiar',
          20
        )}Copiar lugares libres</button>`
      : '';
  const irAHoy =
    celular && fechaElegida !== HOY ? '<button type="button" class="ghost cal-hoy" data-a="hoy">Hoy</button>' : '';
  const acciones = copiar || irAHoy ? `<div class="cal-acciones">${copiar}${irAHoy}</div>` : '';
  const vacio =
    celular && !cuentaDelDia[estado.diaSeleccionado]
      ? `<p class="cal-vacio">Sin clases este día.${puedeCrearTurno ? ' Tocá el + para crear una.' : ''}</p>`
      : !celular && !hayClases
        ? `<p class="cal-vacio">Sin clases esta semana.${puedeCrearTurno ? ' Tocá el + para crear una.' : ''}</p>`
        : '';
  $('#main').innerHTML =
    avisosHtml() +
    avisoDeCalendarioHtml() +
    encabezadoSeccionHtml(tituloDeCalendarioHtml(), {
      clase: 'cal-enc',
      /* la fecha gris: en el celular, el día que se mira; en la compu, la de hoy */
      etiqueta: celular ? fechaDeHoyLarga(dias[estado.diaSeleccionado]) : ''
    }) +
    filaDeFiltrosHtml({ conSemanas: !celular }) +
    `<section class="card cal">
  ${tira}${acciones}${vacio}
  <div class="scroll"${celular ? ' data-desliza' : ''}><div class="cal-grid${celular ? ' dia' : ''}" style="--n:${
    mostrar.length
  }">${grilla}</div></div></section>`;
  activarFiltros(
    pluralizar(
      todas.filter(o => !o.cancelada).length,
      'clase',
      'clases'
    )
  );
  ubicarClasesJuntas();
  deslizarBurbuja();
}
/* el día que estaba elegido la última vez que se dibujó (para animar la burbuja de la tira) */
let diaAnterior = null;
/* la burbuja de la tira del celular se desliza del día anterior al elegido (la pantalla se redibuja entera, así que
   se anima desde donde estaba) */
function deslizarBurbuja() {
  const burbuja = document.querySelector('.cal-burbuja');
  if (!burbuja) {
    diaAnterior = null;
    return;
  }
  const desde = diaAnterior,
    hasta = estado.diaSeleccionado;
  diaAnterior = hasta;
  if (desde === null || desde === hasta || sinMovimiento()) return;
  const ancho = burbuja.getBoundingClientRect().width;
  burbuja.animate(
    [{ transform: `translateX(${(desde - hasta) * ancho}px)` }, { transform: 'none' }],
    { duration: 260, easing: 'cubic-bezier(.3,.7,.3,1)' }
  );
}
/* celular: deslizar la barra de días cambia de semana. Los días siguen al dedo; si se movió lo suficiente entra la
   otra semana (queda el mismo día), si no vuelve. Con "menos animaciones" cambia sin movimiento. */
const MINIMO_PARA_CAMBIAR = 60;
/* celular: deslizar la tira de días cambia de semana (los días siguen al dedo; el mismo día queda elegido) */
function iniciarTiraDeDias(redibujar) {
  let toque = null,
    arrastro = false;
  document.addEventListener('pointerdown', e => {
    const tira = e.target.closest?.('.cal-tira');
    arrastro = false;
    toque = tira ? { x: e.clientX, y: e.clientY, id: e.pointerId, dias: tira.querySelector('.cal-tira-dias') } : null;
  });
  document.addEventListener('pointermove', e => {
    if (!toque || e.pointerId !== toque.id) return;
    const dx = e.clientX - toque.x;
    if (!arrastro && (Math.abs(dx) < 8 || Math.abs(dx) < Math.abs(e.clientY - toque.y))) return;
    arrastro = true;
    if (!sinMovimiento()) toque.dias.style.transform = `translateX(${dx}px)`;
  });
  const soltar = async (e, cancelado) => {
    if (!toque || e.pointerId !== toque.id) return;
    const { dias, x } = toque,
      dx = e.clientX - x;
    toque = null;
    if (!arrastro) return;
    const cambia = !cancelado && Math.abs(dx) >= MINIMO_PARA_CAMBIAR,
      ancho = dias.parentElement.clientWidth,
      lado = dx < 0 ? -1 : 1,
      opciones = { duration: 200, easing: 'cubic-bezier(.3,.7,.3,1)' };
    dias.style.transform = '';
    if (!sinMovimiento())
      await dias.animate(
        [{ transform: `translateX(${dx}px)` }, { transform: cambia ? `translateX(${lado * ancho}px)` : 'none' }],
        opciones
      ).finished.catch(() => {});
    if (!cambia) return;
    estado.lunesSemana = sumarDias(estado.lunesSemana, -lado * 7);
    redibujar();
    if (!sinMovimiento())
      document
        .querySelector('.cal-tira-dias')
        ?.animate([{ transform: `translateX(${-lado * ancho}px)` }, { transform: 'none' }], opciones);
  };
  document.addEventListener('pointerup', e => soltar(e, false));
  document.addEventListener('pointercancel', e => soltar(e, true));
  /* el clic que viene después de arrastrar no elige un día */
  document.addEventListener(
    'click',
    e => {
      if (arrastro && e.target.closest?.('.cal-tira')) {
        e.stopPropagation();
        e.preventDefault();
      }
      arrastro = false;
    },
    true
  );
}
/* una fila de la ayuda: dibujo a la izquierda, nombre y explicación */
const filaDeAyuda = (marca, titulo, texto = '') =>
  `<div class="ay-f"><span class="ay-m" aria-hidden="true">${marca}</span><span><b>${titulo}</b>${
    texto ? `<small>${texto}</small>` : ''
  }</span></div>`;
/* el "?" del título: qué significa cada marca de Semana, o qué hay en Lugares libres */
export function abrirAyudaDelCalendario() {
  const libres = estado.pestana === 'disponibles',
    compu = !matchMedia('(max-width:899px)').matches;
  const semana = () =>
    `<h4>La línea de abajo son los lugares</h4>${filaDeAyuda(
      '<i class="ay-tramo on"></i>',
      'Alumno fijo',
      'Va todas las semanas.'
    )}${filaDeAyuda('<i class="ay-tramo es"></i>', 'Esporádico', 'Va solo esa fecha.')}${filaDeAyuda(
      '<i class="ay-tramo"></i>',
      'Lugar libre'
    )}${
      esStaff() || compu
        ? `<h4>En el calendario</h4>${
            esStaff()
              ? filaDeAyuda('<s class="ay-t">10:00</s>', 'Clase tachada', 'Cancelada o sin alumnos.') +
                filaDeAyuda(
                  icono('alerta', 22),
                  'Niveles dispares',
                  'Hay dos categorías o más de diferencia.'
                )
              : ''
          }${
            compu ? filaDeAyuda('<i class="ay-rayado"></i>', 'Rayado', 'Fuera del horario del instructor.') : ''
          }`
        : ''
    }`;
  const lugaresLibres = () =>
    `<p>Las clases armadas que todavía tienen lugar y las horas libres de los instructores, de hoy en adelante.</p>
    <h4>Qué dice cada renglón</h4>${filaDeAyuda(icono('agregar', 22), 'Lugar libre', 'Se puede sumar como fijo.')}${
      filaDeAyuda(
        icono('repite', 22),
        'Lugar por única vez',
        'Alguien falta esa fecha: se ocupa solo ese día.'
      )
    }${filaDeAyuda(icono('horario', 22), 'Hora libre', 'Se puede armar una clase nueva.')}`;
  abrirModal({
    vista: () => ({
      sobre: 'Ayuda',
      titulo: libres ? 'Lugares libres' : 'Semana',
      cuerpo: `<div class="cobm-texto cal-ayuda-texto">${libres ? lugaresLibres() : semana()}</div>`
    }),
    volverA: '.cal-ayuda'
  });
}
/* ficha de solo lectura de una clase donde el instructor es el ayudante (1.5.0): fecha, hora, sede, alumnos con sus
   faltas y reemplazos, cupo y notas. Usa el cuadro de detalle (#cdet); solo tiene "Cerrar". */
export function abrirFichaAyudante(tarjeta) {
  const { i: idInstructor, c: idClase, d: fechaTexto } = tarjeta.dataset,
    ocurrencia = clasesDelDia(fechaTexto).find(o => o.idInstructor === idInstructor && o.idClase === idClase);
  if (!ocurrencia) return;
  const reemplazos = ocurrencia.excepcion?.reemp || {},
    nombres = ocurrencia.fijos
      .concat(ocurrencia.esporadicos)
      .filter(x => !faltaDeAlumno(ocurrencia, x))
      .map(x =>
        reemplazos[x] ? `${nombreDeAlumno(x)} (reemplaza a ${nombreDeAlumno(reemplazos[x])})` : nombreDeAlumno(x)
      ),
    faltan = ocurrencia.ausentes
      .concat(ocurrencia.ausentesExtra)
      .filter(x => faltaDeAlumno(ocurrencia, x))
      .map(x => `${nombreDeAlumno(x)} (falta)`),
    lineas = [
      `${fechaLarga(fechaTexto)}, ${ocurrencia.hora}, ${sedePorId(ocurrencia.clase.sede)?.nombre || 'Sin sede'}`,
      ocurrencia.cancelada ? 'Cancelada' : '',
      'Alumnos: ' + (nombres.concat(faltan).join(', ') || 'ninguno'),
      `Cupo: ${cupoDeClase(ocurrencia.clase)} lugares, ${pluralizar(ocurrencia.cantidad, 'anotado', 'anotados')}`,
      ocurrencia.clase.notas ? 'Notas: ' + ocurrencia.clase.notas : ''
    ].filter(Boolean);
  $('#cdetT').textContent = 'Clase de ' + nombreDeInstructor(idInstructor);
  $('#cdetL').innerHTML = lineas.map(x => `<li>${escaparHtml(x)}</li>`).join('');
  const dialogo = $('#cdet');
  try {
    dialogo.showModal();
  } catch (e) {
    dialogo.setAttribute('open', '');
  }
}
/* abre el detalle de solo lectura de una tarjeta (lo que ve el alumno): los datos del turno, uno por renglón */
export function abrirDetalleClase(tarjeta) {
  const titulo = tarjeta.getAttribute('title') || tarjeta.querySelector('[title]')?.getAttribute('title') || '';
  $('#cdetT').textContent = 'Clase';
  $('#cdetL').innerHTML = titulo
    .split('\n')
    .filter(Boolean)
    .map(x => `<li>${escaparHtml(x)}</li>`)
    .join('');
  const dialogo = $('#cdet');
  try {
    dialogo.showModal();
  } catch (e) {
    dialogo.setAttribute('open', '');
  }
}
/* deja andando la barra de días del celular y el cuadro de detalle (se cierra con la cruz o tocando afuera) */
export function iniciarSemana(redibujar) {
  iniciarTiraDeDias(redibujar);
  /* el aviso de desplazamiento no sube por la página: se escucha en la captura */
  document.addEventListener('scroll', alDeslizarClases, true);
  $('#cdet').addEventListener('click', e => {
    const dialogo = $('#cdet');
    if (e.target.closest('[data-cdet="x"]') || e.target === dialogo) {
      try {
        dialogo.close();
      } catch (x) {
        dialogo.removeAttribute('open');
      }
    }
  });
}
