/* Vista Calendario (2.0, C5): el calendario del equipo y del alumno (pestaña "Semana"), con la cancelación rápida y las
   fichas de solo lectura.
   Celular (menos de 900 px): un día por vez, con la semana arriba (tira de 7 días) y los turnos de la misma hora
   apilados. Compu: la semana entera, con los turnos de cada hora apilados en su casillero (sin carrusel). Si en un
   casillero hay más de 3, aparece "+N más".
   Qué exporta: dibujarSemana (arma la pantalla en #main), tarjetaProximasClasesHtml (la tarjeta "Tus próximas clases de
   hoy": ya no está en el Calendario, la usa el Inicio), estadisticasHtml / estadisticasDeLaSemana (las cuatro
   cuentas de
   la semana: ahora las muestra el Inicio provisorio hasta C7), cambiarDiaDelCalendario (deslizar el día en el celular),
   abrirCancelacionRapida / cerrarCancelacionRapida / confirmarCancelacionRapida (la cancelación rápida de un turno
   vacío: cartelito y escritura), abrirDetalleClase (detalle de solo lectura para el alumno), abrirFichaAyudante e
   iniciarSemana (deja andando el cuadro de detalle).
   Usa: js/estado.js (estado), js/util.js, js/reglas.js (clasesDelDia, pasaFiltros, nivel, canchas, permisos),
   js/firebase.js (guardarAgenda), js/comunes.js (HOY, filtrosHtml, estadoDelTurno…), js/iconos.js,
   js/estados.js y textoDelDia de js/vistas/disponibles.js.
   La ventana de la clase (detalle y editar) vive en js/dialogo-clase.js; los clics en tarjetas y casilleros salen de
   index.html (".chip" abre la clase, ".half.can" crea una).
   Cancha (1.5.0, C3): la cancelación rápida guarda exc.cancha con lo sugerido por el plazo (canchaPorDefecto);
   "Deshacer" lo saca junto con la cancelación.
   Ayudante (1.5.0, C1): con el filtro de instructor en X, la grilla también muestra las clases donde X es el ayudante
   (pasaFiltrosSemana), con la marca "Ayudante"; no suman a las estadísticas. Tocar esa tarjeta abre
   abrirFichaAyudante (ficha de solo lectura).
   ¿Dónde cambio…?
     la tarjeta de un turno ............... tarjetaDeClaseHtml, acá abajo (y .cal-card en css/estilos.css)
     cuántas tarjetas entran antes del "+N" . MAX_APILADAS
     el estado Con lugar / Confirmada / Llena  estadoDelTurno en js/comunes.js
     la tira de días del celular ........... dibujarSemana (cal-tira)
   Lo llama: dibujar() en index.html cuando la pestaña es "semana". */
import {
  $,
  escaparHtml,
  DIAS_CORTOS,
  DIAS_LARGOS,
  formatearFecha,
  sumarDias,
  diaDeSemana,
  copiaProfunda,
  fechaCorta,
  fechaLarga,
  colorValido,
  pluralizar
} from '../util.js?v=1.5.0';
import { estado } from '../estado.js?v=1.5.0';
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
  esStaff,
  puedeEditar,
  puedeCrear,
  permitidoEnFranja,
  horaCubierta,
  clasesDelDia,
  canchaPorDefecto,
  pasaFiltrosSemana,
  esAyudanteDelFiltro,
  faltaDeAlumno
} from '../reglas.js?v=1.5.0';
import { guardarAgenda } from '../firebase.js?v=1.5.0';
import { alumnosConCuotaEn } from '../cobros.js?v=1.5.0';
import {
  HOY,
  nombreDeInstructor,
  nombreDeAlumno,
  mostrarAviso,
  botonesDeSemanaHtml,
  textoSemana,
  encabezadoPaginaHtml,
  avisosHtml,
  nombreDeSedeDeClase,
  filtrosHtml,
  estadoDelTurno,
  colorDeSede
} from '../comunes.js?v=1.5.0';
import { icono } from '../iconos.js?v=1.5.0';
import { cargandoHtml } from '../estados.js?v=1.5.0';
import { textoDelDia } from './disponibles.js?v=1.5.0';

/* puntitos del cupo de un turno: fijos, esporádicos y lugares libres (+N si hay de más) */
function puntosDeCupoHtml(ocurrencia) {
  const cantidad = ocurrencia.cantidad,
    cupo = cupoDeClase(ocurrencia.clase);
  return (
    Array.from(
      { length: cupo },
      (_, i) => `<i class="${i < ocurrencia.cantidadFijos ? 'on' : i < cantidad ? 'es' : ''}"></i>`
    ).join('') + (cantidad > cupo ? `<span class="more">+${cantidad - cupo}</span>` : '')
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
    `data-d="${ocurrencia.fechaTexto}" type="button"`;
  const attrs = editable ? datos : fichaAyudante ? ' data-ay="1"' + datos : '';
  const tag = editable || fichaAyudante ? 'button' : 'div';
  const vac = !ocurrencia.cancelada && ocurrencia.cantidad === 0 && esStaff();
  const dispersion = dispersionDeClase(ocurrencia);
  const est = estadoDelTurno(ocurrencia);
  const fin = minutosAHora(horaAMinutos(ocurrencia.hora) + DURACION_MIN);
  /* toque rápido: cancelar un turno vacío solo esa fecha (hoy o más adelante) */
  const cancelableRapido = vac && editable && ocurrencia.fechaTexto >= HOY;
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
  const ayudante = comoAyudante
    ? '<span class="cal-ayu">Ayudante</span>'
    : esStaff() && ocurrencia.ayudante
      ? `<span class="cal-ayu">con ${escaparHtml(nombreDeInstructor(ocurrencia.ayudante))}</span>`
      : '';
  const cuerpo =
    `<${tag} class="chip cal-card est-${est.clave}${ocurrencia.cancelada ? ' canc' : ''}${vac ? ' vac' : ''}${
      comoAyudante ? ' ayc' : ''
    }"${attrs} title="${detalle}">` +
    `<span class="cal-fila"><span class="cal-hora">${escaparHtml(ocurrencia.hora)} - ${fin}</span><span
    class="estado mini ${est.clase}">${escaparHtml(est.texto)}</span></span>` +
    `<span class="cal-fila cal-sede"><span class="cq" style="--c:${colorValido(
      colorDeSede(ocurrencia.clase.sede)
    )}"></span><span class="cal-txt">${escaparHtml(where)}</span>${
      dispersion
        ? `<span class="dw" role="img" aria-label="Niveles dispares">${icono('alerta', 16)}</span>`
        : ''
    }</span>` +
    `<span class="cal-fila cal-inst"><span class="cal-txt">${escaparHtml(
      nombreDeInstructor(ocurrencia.idInstructor)
    )}</span>${ayudante}</span>` +
    (quienes ? `<span class="cal-fila cal-quienes"><span class="cal-txt">${quienes}</span></span>` : '') +
    `<span class="cal-fila"><span class="dots" aria-label="${ocurrencia.cantidadFijos} fijos y ${
      ocurrencia.cantidadEsporadicos
    } esporádicos de ${cupoDeClase(ocurrencia.clase)} lugares">${puntosDeCupoHtml(ocurrencia)}</span>${
      categoria ? `<span class="cal-nivel">${escaparHtml(categoria.nombre)}</span>` : ''
    }${OBJETIVOS[ocurrencia.objetivo] ? `<span class="tg">${OBJETIVOS[ocurrencia.objetivo]}</span>` : ''}</span>` +
    `</${tag}>`;
  if (!cancelableRapido) return cuerpo;
  return (
    `<div class="chw">${cuerpo}<button type="button" class="cx" data-cx data-i="${escaparHtml(ocurrencia.idInstructor)}"
    data-c="${escaparHtml(ocurrencia.idClase)}" data-d="${ocurrencia.fechaTexto}"
    data-h="${escaparHtml(ocurrencia.hora)}"
    aria-haspopup="dialog" aria-expanded="false"
    aria-label="Cancelar la clase del ${escaparHtml(fechaLarga(ocurrencia.fechaTexto))} a las ${escaparHtml(
      ocurrencia.hora
    )}" title="Cancelar solo esta fecha">${icono('cerrar', 20)}</button></div>`
  );
}
/* cartelito para confirmar la cancelación rápida */
export const cerrarCancelacionRapida = () => {
  const cartel = $('#cxp');
  if (cartel.hidden) return;
  cartel.hidden = true;
  estado.cancelacionRapida = null;
  document.querySelectorAll('.cx[aria-expanded=true]').forEach(b => b.setAttribute('aria-expanded', 'false'));
};
/* abre el cartelito para cancelar la clase de esa fecha, junto al botón que se tocó */
export function abrirCancelacionRapida(boton) {
  cerrarCancelacionRapida();
  const datos = {
    idInstructor: boton.dataset.i,
    idClase: boton.dataset.c,
    fechaTexto: boton.dataset.d,
    h: boton.dataset.h
  };
  if (!puedeEditar(datos.idInstructor) || !estado.agendas[datos.idInstructor]?.clases?.[datos.idClase]) return;
  estado.cancelacionRapida = datos;
  const cartel = $('#cxp');
  cartel.innerHTML =
    `<p><b>¿Cancelar la clase del ${escaparHtml(fechaLarga(datos.fechaTexto))} a las ` +
    `${escaparHtml(datos.h)}?</b></p><p
  class="sub">Solo esa fecha. El turno fijo sigue igual.</p><div class="acts"><button type="button" class="ghost"
  data-cxno>No</button><button type="button" class="dang" data-cxok>Cancelar clase</button></div>`;
  cartel.hidden = false;
  boton.setAttribute('aria-expanded', 'true');
  const rect = boton.getBoundingClientRect(),
    ancho = cartel.offsetWidth,
    alto = cartel.offsetHeight;
  let left = Math.min(Math.max(16, rect.right - ancho), innerWidth - 16 - ancho),
    top = rect.bottom + 6;
  if (top + alto > innerHeight - 16) top = Math.max(16, rect.top - 6 - alto);
  cartel.style.left = left + 'px';
  cartel.style.top = top + 'px';
  cartel.querySelector('[data-cxok]').focus({ preventScroll: true });
}
/* cancela la clase de esa fecha (solo ese día) y ofrece 'Deshacer' en el cartel */
export function confirmarCancelacionRapida() {
  const datos = estado.cancelacionRapida;
  cerrarCancelacionRapida();
  if (!datos || !puedeEditar(datos.idInstructor) || !estado.agendas[datos.idInstructor]) return;
  const clave = datos.idClase + '|' + datos.fechaTexto,
    agenda = copiaProfunda(estado.agendas[datos.idInstructor]);
  agenda.exc = agenda.exc || {};
  const prev = agenda.exc[clave] ? copiaProfunda(agenda.exc[clave]) : null;
  /* la cancha de esa fecha: se guarda lo sugerido por el plazo de cancelación, sin preguntar (1.5.0, C3) */
  agenda.exc[clave] = {
    ausentes: [],
    extra: [],
    ...(prev || {}),
    cancelada: true,
    cancha: canchaPorDefecto(datos.fechaTexto, datos.h)
  };
  /* quienes ya pagaron esa fecha con la cuota del mes reciben una recuperación (js/cobros.js) */
  const conCuota = alumnosConCuotaEn(datos.idInstructor, datos.idClase, datos.fechaTexto);
  if (conCuota.length) agenda.exc[clave].recup = conCuota;
  guardarAgenda(datos.idInstructor, agenda)
    .then(() =>
      mostrarAviso(`Clase del ${fechaLarga(datos.fechaTexto)} cancelada`, 'Deshacer', () => {
        const copia = copiaProfunda(estado.agendas[datos.idInstructor]);
        copia.exc = copia.exc || {};
        if (prev) copia.exc[clave] = prev;
        else delete copia.exc[clave];
        guardarAgenda(datos.idInstructor, copia, 'Clase reactivada').catch(() => {});
      })
    )
    .catch(() => {});
}
/* tarjeta "Tus próximas clases de hoy" (o "Próximas clases de hoy"): la cuenta regresiva y hasta 4 clases de hoy
   según los filtros. La usan la Semana (acá abajo) y el Inicio (js/vistas/inicio.js). */
export function tarjetaProximasClasesHtml() {
  const now = new Date(),
    nowM = now.getHours() * 60 + now.getMinutes();
  const clasesDeHoy = clasesDelDia(HOY)
    .filter(o => pasaFiltrosSemana(o) && !o.cancelada && o.cantidad > 0 && horaAMinutos(o.hora) + DURACION_MIN > nowM)
    .sort((a, b) => a.hora.localeCompare(b.hora))
    .slice(0, 4);
  let cuentaRegresiva = '';
  if (clasesDeHoy.length) {
    const diff = horaAMinutos(clasesDeHoy[0].hora) - nowM;
    cuentaRegresiva =
      diff <= 0
        ? 'Hay una clase en curso'
        : diff < 60
          ? `La próxima empieza en ${diff} min`
          : `La próxima empieza en ${Math.floor(diff / 60)} h ${diff % 60} min`;
  }
  return `<section class="card next span2 row2"><div class="ch"><h2>${
    estado.miIdInstructor && estado.filtros.instructor === estado.miIdInstructor
      ? 'Tus próximas clases de hoy'
      : 'Próximas clases de hoy'
  }</h2><span
  class="sub">${DIAS_LARGOS[diaDeSemana(now)]} ${fechaCorta(now)}</span></div>${
    clasesDeHoy.length
      ? `<p class="sub">${cuentaRegresiva}</p>` +
        clasesDeHoy
          .map((o, i) => {
            const categoria = nivelComoCategoria(o.nivel),
              dispersion = dispersionDeClase(o);
            return `<div class="nx"><span class="nt${i ? '' : ' first'}">${o.hora}</span><div
            class="ni"><b>${escaparHtml(
              nombreDeSedeDeClase(o.clase) || 'Clase'
            )}</b><span>${escaparHtml(nombreDeInstructor(o.idInstructor))}${
              esAyudanteDelFiltro(o) ? ' · Ayudante' : ''
            }${
              dispersion
                ? ` · <span class="dw" role="img"
            aria-label="${escaparHtml(textoDispersion(dispersion))}"
            title="${escaparHtml('⚠ ' + textoDispersion(dispersion))}">⚠</span>`
                : ''
            }${
              categoria ? (dispersion ? '&nbsp;' : ' · ') + escaparHtml(categoria.nombre) : ''
            }${OBJETIVOS[o.objetivo] ? ' · ' + OBJETIVOS[o.objetivo] : ''}</span></div><span
            class="dots">${puntosDeCupoHtml(o)}</span></div>`;
          })
          .join('')
      : '<p class="empty">No quedan clases para hoy.</p>'
  }</section>`;
}
/* cuántas tarjetas se ven por casillero antes del "+N más" */
const MAX_APILADAS = 3;
/* orden de las clases de un casillero: por hora, sede e instructor */
const ordenDeClases = (ocurrenciaA, ocurrenciaB) =>
  horaAMinutos(ocurrenciaA.hora) - horaAMinutos(ocurrenciaB.hora) ||
  String(sedePorId(ocurrenciaA.clase.sede)?.nombre || '').localeCompare(
    String(sedePorId(ocurrenciaB.clase.sede)?.nombre || '')
  ) ||
  nombreDeInstructor(ocurrenciaA.idInstructor).localeCompare(nombreDeInstructor(ocurrenciaB.idInstructor));
/* estadísticas de la semana según los filtros (las clases donde solo es ayudante no suman). Las usa el Inicio. */
export function estadisticasDeLaSemana() {
  const total = { clases: 0, alumnos: 0, libres: 0, cupos: 0 };
  for (let i = 0; i < 7; i++) {
    for (const ocurrencia of clasesDelDia(formatearFecha(sumarDias(estado.lunesSemana, i)))) {
      if (!pasaFiltrosSemana(ocurrencia) || ocurrencia.cancelada || esAyudanteDelFiltro(ocurrencia)) continue;
      total.libres += Math.max(0, cupoDeClase(ocurrencia.clase) - ocurrencia.cantidad);
      if (ocurrencia.cantidad > 0) {
        total.clases++;
        total.alumnos += ocurrencia.cantidad;
        total.cupos += cupoDeClase(ocurrencia.clase);
      }
    }
  }
  return total;
}
/* las cuatro tarjetas de estadísticas (clases, alumnos, lugares libres y ocupación) de la semana */
export function estadisticasHtml() {
  const total = estadisticasDeLaSemana();
  const stat = (valor, etiqueta, acento) =>
    `<section class="card stat st-sem"><span class="k${acento ? ' lime' : ''}">${valor}</span><span
    class="sub">${etiqueta}</span></section>`;
  return (
    stat(total.clases, total.clases === 1 ? 'clase esta semana' : 'clases esta semana') +
    stat(total.alumnos, total.alumnos === 1 ? 'alumno anotado' : 'alumnos anotados') +
    stat(total.libres, total.libres === 1 ? 'lugar libre' : 'lugares libres', true) +
    stat(total.cupos ? Math.round((total.alumnos / total.cupos) * 100) + '%' : '—', 'ocupación de cupos')
  );
}
/* cambia el día elegido del celular (+1 o -1); en el borde de la semana pasa a la anterior o a la siguiente */
export function cambiarDiaDelCalendario(salto) {
  let dia = estado.diaSeleccionado + salto;
  if (dia < 0) {
    estado.lunesSemana = sumarDias(estado.lunesSemana, -7);
    dia = 6;
  } else if (dia > 6) {
    estado.lunesSemana = sumarDias(estado.lunesSemana, 7);
    dia = 0;
  }
  estado.diaSeleccionado = dia;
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
  const clave = fechaTexto + '|' + fila,
    abierta = estado.calMas.has(clave),
    visibles = abierta ? lista : lista.slice(0, MAX_APILADAS),
    resto = lista.length - visibles.length;
  const tarjetas = visibles.map(o => `<div class="ev">${tarjetaDeClaseHtml(o)}</div>`).join('');
  const mas =
    resto > 0
      ? `<button type="button" class="cal-mas" data-a="calMas" data-k="${clave}">+${resto} más</button>`
      : abierta && lista.length > MAX_APILADAS
        ? `<button type="button" class="cal-mas" data-a="calMas" data-k="${clave}">Ver menos</button>`
        : '';
  return `<div class="dcol${fechaTexto === HOY ? ' hoy' : ''}${sinFranja ? ' sin-franja' : ''}" data-ds="${fechaTexto}"
  data-fila="${fila}"><div class="cal-fondo">${mitad(fila, 't')}${mitad(mediaHora, 'b')}</div><div
  class="cal-pila">${tarjetas}${mas}</div></div>`;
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
  const titulo = encabezadoPaginaHtml(
    'Calendario',
    `${textoSemana()}${
      estado.filtros.sede ? ', ' + escaparHtml(sedePorId(estado.filtros.sede)?.nombre || '') : ', todas las sedes'
    }`
  );
  if (!estado.datosListos) {
    $('#main').innerHTML = avisosHtml() + titulo + cargandoHtml('grilla');
    return;
  }
  const celular = matchMedia('(max-width:899px)').matches,
    dias = [0, 1, 2, 3, 4, 5, 6].map(i => sumarDias(estado.lunesSemana, i)),
    mostrar = celular ? [estado.diaSeleccionado] : [0, 1, 2, 3, 4, 5, 6],
    puedeCrearTurno = puedeCrear();
  const porCasillero = {},
    cuentaDelDia = [0, 0, 0, 0, 0, 0, 0];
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
          return `<div class="dh${fechaTexto === HOY ? ' today' : ''}"><b>${DIAS_CORTOS[i]}</b>${dias[i].getDate()}${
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
    ? `<div class="cal-tira" role="group" aria-label="Días de la semana">${dias
        .map(
          (d, i) => `<button type="button" class="dchip${i === estado.diaSeleccionado ? ' on' : ''}${
            formatearFecha(d) === HOY ? ' hoy' : ''
          }" data-day="${i}" aria-pressed="${
            i === estado.diaSeleccionado
          }"><span>${DIAS_CORTOS[i]}</span><b>${d.getDate()}</b><i
          class="${cuentaDelDia[i] ? 'on' : ''}"></i></button>`
        )
        .join('')}</div>`
    : '';
  const mes = dias[celular ? estado.diaSeleccionado : 0]
    .toLocaleDateString('es-AR', { month: 'long', year: 'numeric' })
    .replace(/^./, c => c.toUpperCase());
  const hayClases = todas.length > 0;
  const vacio =
    celular && !cuentaDelDia[estado.diaSeleccionado]
      ? `<p class="cal-vacio">Sin clases este día.${puedeCrearTurno ? ' Tocá el + para crear una.' : ''}</p>`
      : !celular && !hayClases
        ? `<p class="cal-vacio">Sin clases esta semana.${puedeCrearTurno ? ' Tocá el + para crear una.' : ''}</p>`
        : '';
  $('#main').innerHTML =
    avisosHtml() +
    avisoDeCalendarioHtml() +
    titulo +
    `<div class="fl">${filtrosHtml()}</div>
  <section class="card cal"><div class="cal-bar"><div class="acts">${botonesDeSemanaHtml()}<span
  class="wl">${textoSemana()}</span></div>${
    puedeCrearTurno
      ? `<button class="pri" data-a="nueva"${
          navigator.onLine === false ? ' disabled title="Sin conexión"' : ''
        }>Nueva clase</button>`
      : ''
  }</div>
  ${
    celular
      ? `<div class="cal-mesfila"><p class="cal-mes">${escaparHtml(mes)}</p>${
          esStaff() && textoDelDia(formatearFecha(dias[estado.diaSeleccionado]))
            ? `<button type="button" class="dcp" data-cpd="${formatearFecha(dias[estado.diaSeleccionado])}"
        title="Copiar lugares libres" aria-label="Copiar lugares libres del día">${icono('copiar', 20)}</button>`
            : ''
        }</div>`
      : ''
  }
  <div class="legend"><span class="dots"><i class="on"></i></span>Alumno fijo<span class="dots"><i
  class="es"></i></span>Esporádico<span class="dots"><i></i></span>Lugar libre<span class="lg-x"><span
  class="sw-off"></span>Fuera de horario</span>${
    esStaff() ? '<span class="lg-x">Tachado: cancelada o sin alumnos</span>' : ''
  }</div>
  ${tira}${vacio}
  <div class="scroll"${celular ? ' data-desliza' : ''}><div class="cal-grid${celular ? ' dia' : ''}" style="--n:${
    mostrar.length
  }">${grilla}</div></div>
  ${puedeCrearTurno ? '<p class="hint">Tocá un casillero vacío para cargar una clase.</p>' : ''}</section>`;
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
    faltan = ocurrencia.ausentes.concat(ocurrencia.ausentesExtra).map(x => `${nombreDeAlumno(x)} (falta)`),
    lineas = [
      `${fechaLarga(fechaTexto)} · ${ocurrencia.hora} · ${sedePorId(ocurrencia.clase.sede)?.nombre || 'Sin sede'}`,
      ocurrencia.cancelada ? 'Cancelada' : '',
      'Alumnos: ' + (nombres.concat(faltan).join(', ') || 'ninguno'),
      `Cupo: ${cupoDeClase(ocurrencia.clase)} lugares · ${pluralizar(ocurrencia.cantidad, 'anotado', 'anotados')}`,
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
/* deja andando el cuadro de detalle: se cierra con la cruz o tocando afuera */
export function iniciarSemana() {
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
