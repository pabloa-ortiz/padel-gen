/* Vista Semana (etapa 5d): la tarjeta "Próximas clases de hoy", las estadísticas y la grilla semanal (tarjetas de
   clase, carrusel de clases superpuestas, 📋 por día).
   Qué exporta: dibujarSemana (arma la pantalla en #main), tarjetaProximasClasesHtml (la tarjeta de próximas clases de
   hoy; también la usa el Inicio provisorio de 2.0), abrirCancelacionRapida / cerrarCancelacionRapida /
   confirmarCancelacionRapida (la cancelación rápida de un turno vacío: cartelito y escritura),
   abrirDetalleClase (detalle de una tarjeta para el alumno en celular) e iniciarSemana (deja andando el cuadro de
   detalle).
   Usa: js/estado.js (estado), js/util.js, js/reglas.js (clasesDelDia, pasaFiltros, nivel, canchas, permisos),
   js/firebase.js (guardarAgenda), js/comunes.js (HOY, filtrosHtml, avisosHtml, encabezadoPaginaHtml…) y textoDelDia de
   js/vistas/disponibles.js.
   El diálogo de Clase (abrirClase) sigue en index.html hasta la etapa 5e: esta vista NO lo llama; los clics en tarjetas
   y casilleros salen de index.html. Las animaciones (marquesina y carrusel) viven en js/efectos.js.
   Cancha (1.5.0, C3): la cancelación rápida guarda exc.cancha con lo sugerido por el plazo (canchaPorDefecto);
   "Deshacer" lo saca junto con la cancelación.
   Ayudante (1.5.0, C1): con el filtro de instructor en X, la grilla y "Tus próximas clases de hoy" también muestran las
   clases donde X es el ayudante (pasaFiltrosSemana), con la marca "Ayudante"; no suman a las estadísticas. Tocar esa
   tarjeta abre abrirFichaAyudante (ficha de solo lectura).
   2.0 (C1): en la barra la sección se llama "Calendario"; el título del encabezado también.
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
  filtrosHtml
} from '../comunes.js?v=1.5.0';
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
/* HTML de la tarjeta de un turno en la grilla: hora, instructor, nivel, cupo y botón de cancelar */
function tarjetaDeClaseHtml(ocurrencia, numeroCarrusel) {
  const categoria = nivelComoCategoria(ocurrencia.nivel),
    editable = puedeEditar(ocurrencia.idInstructor);
  const where = sedePorId(ocurrencia.clase.sede)?.nombre || 'Sin sede';
  /* ayudante (1.5.0): quien mira es el ayudante de esa fecha y no puede editar la clase: la tarjeta abre una ficha de
     solo lectura (data-ay) */
  const comoAyudante = esAyudanteDelFiltro(ocurrencia),
    fichaAyudante = comoAyudante && !editable;
  const reemplazos = ocurrencia.excepcion?.reemp || {};
  const attrs = editable
    ? ` data-i="${escaparHtml(ocurrencia.idInstructor)}" data-c="${escaparHtml(ocurrencia.idClase)}" ` +
      `data-d="${ocurrencia.fechaTexto}" type="button"`
    : fichaAyudante
      ? ` data-ay="1" data-i="${escaparHtml(ocurrencia.idInstructor)}" data-c="${escaparHtml(ocurrencia.idClase)}" ` +
        `data-d="${ocurrencia.fechaTexto}" type="button"`
      : '';
  const tag = editable || fichaAyudante ? 'button' : 'div';
  const vac = !ocurrencia.cancelada && ocurrencia.cantidad === 0 && esStaff();
  const dispersion = dispersionDeClase(ocurrencia);
  /* toque rápido: cancelar un turno vacío solo esa fecha (hoy o más adelante) */
  const cancelableRapido = vac && editable && ocurrencia.fechaTexto >= HOY;
  /* cartelito (title) con todos los datos, solo sobre el texto; nombres de alumnos solo para el staff */
  const detalle = [
    `${DIAS_CORTOS[(new Date(ocurrencia.fechaTexto + 'T12:00').getDay() + 6) % 7]} ${ocurrencia.hora} · ${where}`,
    nombreDeInstructor(ocurrencia.idInstructor),
    comoAyudante
      ? 'Ayudante'
      : esStaff() && ocurrencia.ayudante
        ? 'Ayudante: ' + nombreDeInstructor(ocurrencia.ayudante)
        : '',
    [categoria?.nombre, OBJETIVOS[ocurrencia.objetivo]].filter(Boolean).join(' · '),
    ocurrencia.cancelada ? 'Cancelada' : vac ? 'Sin alumnos' : '',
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
  return (
    (cancelableRapido ? `<div class="chw">` : '') +
    `<${tag} class="chip${ocurrencia.cancelada ? ' canc' : ''}${vac ? ' vac' : ''}${
      comoAyudante ? ' ayc' : ''
    }"${attrs}><span class="cw"
    title="${detalle}">${
      horaAMinutos(ocurrencia.hora) % 60 ? `<span class="ct">${escaparHtml(ocurrencia.hora)}</span>` : ''
    }<span
    class="mq"><span class="mi">${escaparHtml(where)}</span></span></span><span class="cn"
    title="${detalle}">${
      dispersion
        ? '<span class="dw" aria-label="Niveles dispares" role="img">⚠</span>'
        : categoria
          ? `<span class="cq"
    style="--c:${colorValido(categoria.color)}"></span>`
          : ''
    }<span class="mq"><span class="mi"><span
    class="nm">${escaparHtml(nombreDeInstructor(ocurrencia.idInstructor))}</span>${
      !comoAyudante && esStaff() && ocurrencia.ayudante
        ? `<span class="nvl"> + ${escaparHtml(nombreDeInstructor(ocurrencia.ayudante))}</span>`
        : ''
    }${
      categoria
        ? `<span
    class="nvl"> · ${escaparHtml(categoria.nombre)}</span>`
        : ''
    }</span></span></span><span class="dots"
    aria-label="${ocurrencia.cantidadFijos} fijos y ${ocurrencia.cantidadEsporadicos} esporádicos de ` +
    `${cupoDeClase(ocurrencia.clase)} ` +
    `lugares">${puntosDeCupoHtml(ocurrencia)}${
      ocurrencia.cancelada
        ? '<em>Cancelada</em>'
        : vac
          ? '<em class="v">Sin alumnos</em>'
          : comoAyudante
            ? '<span class="tg ayu">Ayudante</span>'
            : OBJETIVOS[ocurrencia.objetivo]
            ? `<span
    class="tg">${OBJETIVOS[ocurrencia.objetivo]}</span>`
            : ''
    }${numeroCarrusel ? `<span class="cc">${numeroCarrusel}</span>` : ''}</span></${tag}>` +
    (cancelableRapido
      ? `<button type="button" class="cx" data-cx data-i="${escaparHtml(ocurrencia.idInstructor)}"
      data-c="${escaparHtml(ocurrencia.idClase)}"
      data-d="${ocurrencia.fechaTexto}" data-h="${escaparHtml(ocurrencia.hora)}"
      aria-haspopup="dialog" aria-expanded="false"
      aria-label="Cancelar la clase del ${escaparHtml(
        fechaLarga(ocurrencia.fechaTexto)
      )} a las ${escaparHtml(ocurrencia.hora)}"
      title="Cancelar solo esta fecha">✕</button></div>`
      : '')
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
/* dibuja la pantalla Semana: clases de hoy, estadísticas y grilla con filtros */
export function dibujarSemana() {
  const days = [0, 1, 2, 3, 4, 5, 6].map(i => sumarDias(estado.lunesSemana, i));
  const narrow = matchMedia('(max-width:760px)').matches;
  const show = narrow ? [estado.diaSeleccionado] : [0, 1, 2, 3, 4, 5, 6];
  const porCasillero = {};
  let nCl = 0,
    nAl = 0,
    nFree = 0,
    nCap = 0;
  for (const fecha of days) {
    const fechaTexto = formatearFecha(fecha);
    for (const ocurrencia of clasesDelDia(fechaTexto)) {
      if (!pasaFiltrosSemana(ocurrencia)) continue;
      (porCasillero[fechaTexto + ocurrencia.hora] = porCasillero[fechaTexto + ocurrencia.hora] || []).push(ocurrencia);
      /* las clases donde solo es ayudante no suman a las estadísticas */
      if (ocurrencia.cancelada || esAyudanteDelFiltro(ocurrencia)) continue;
      nFree += Math.max(0, cupoDeClase(ocurrencia.clase) - ocurrencia.cantidad);
      if (ocurrencia.cantidad > 0) {
        nCl++;
        nAl += ocurrencia.cantidad;
        nCap += cupoDeClase(ocurrencia.clase);
      }
    }
  }
  const puedeCrearTurno = puedeCrear();
  let grilla =
    `<div class="corner"></div>` +
    show
      .map(i => {
        const fecha = days[i];
        return `<div class="dh${
          formatearFecha(fecha) === HOY ? ' today' : ''
        }"><b>${DIAS_CORTOS[i]}</b>${fecha.getDate()}${
          esStaff() && textoDelDia(formatearFecha(fecha))
            ? `<button
        type="button" class="dcp" data-cpd="${formatearFecha(fecha)}" title="Copiar lugares libres"
        aria-label="Copiar lugares libres del ${DIAS_LARGOS[i]} ${fecha.getDate()}">📋</button>`
            : ''
        }</div>`;
      })
      .join('');
  /* filas siempre en punto; cada tarjeta ocupa 1 h desde su hora exacta (18:30 va de la mitad de las 18 a la mitad de
     las 19).
     Si una clase y media se pisa con otra, sube a la fila de su hora en punto; las que quedan en el mismo lugar forman
     un carrusel. */
  const horas = horasEnPunto(),
    all = Object.values(porCasillero).flat();
  const minutosInicio = Math.min(horaAMinutos(horas[0]), ...all.map(o => Math.floor(horaAMinutos(o.hora) / 60) * 60)),
    minutosFin = Math.max(
      horaAMinutos(horas.at(-1)) + 60,
      ...all.map(o => Math.ceil((horaAMinutos(o.hora) + DURACION_MIN) / 60) * 60)
    );
  const rows = [];
  for (let minutos = minutosInicio; minutos < minutosFin; minutos += 60) rows.push(minutosAHora(minutos));
  const alturaHora = 76,
    srt = (ocurrenciaA, ocurrenciaB) =>
      horaAMinutos(ocurrenciaA.hora) - horaAMinutos(ocurrenciaB.hora) ||
      String(sedePorId(ocurrenciaA.clase.sede)?.nombre || '').localeCompare(
        String(sedePorId(ocurrenciaB.clase.sede)?.nombre || '')
      ) ||
      nombreDeInstructor(ocurrenciaA.idInstructor).localeCompare(nombreDeInstructor(ocurrenciaB.idInstructor));
  grilla += `<div class="tcol">${rows
    .map(hr => `<div class="th">${hr}<span class="th2">${minutosAHora(horaAMinutos(hr) + 30)}</span></div>`)
    .join('')}</div>`;
  for (const i of show) {
    const fechaTexto = formatearFecha(days[i]);
    const canH = hora =>
      puedeCrearTurno &&
      (estado.rol === 'admin' || permitidoEnFranja(estado.miIdInstructor, fechaTexto, hora, estado.filtros.sede || ''));
    let fondo = '';
    for (const fila of rows) {
      const mediaHora = minutosAHora(horaAMinutos(fila) + 30),
        allOff = !horaCubierta(fechaTexto, fila, 60);
      /* en el celular toda la hora es un solo botón que abre a la hora en punto (evita cargar 18:30 sin querer) */
      const canHr = narrow && (canH(fila) || canH(mediaHora));
      const half = (hora, cls) => {
        const can = narrow ? canHr : canH(hora),
          off = !allOff && !horaCubierta(fechaTexto, hora, 30);
        return `<div class="half ${cls}${can ? ' can' : ''}${off ? ' off' : ''}"
        data-h="${narrow ? fila : hora}"></div>`;
      };
      fondo += `<div class="hb${allOff ? ' off' : ''}">${half(fila, 't')}${half(mediaHora, 'b')}</div>`;
    }
    /* posición de cada tarjeta: las y media que se pisan con otra suben a la hora en punto, hasta que no quede ninguna
       superposición */
    const lista = Object.keys(porCasillero)
      .filter(k => k.slice(0, 10) === fechaTexto)
      .flatMap(k => porCasillero[k])
      .sort(srt);
    let tarjetas = '';
    for (const ocurrencia of lista) ocurrencia._p = horaAMinutos(ocurrencia.hora);
    for (let cambio = true; cambio; ) {
      cambio = false;
      for (const ocurrencia of lista) {
        if (ocurrencia._p % 60 && lista.some(x => x !== ocurrencia && Math.abs(x._p - ocurrencia._p) < DURACION_MIN)) {
          ocurrencia._p = Math.floor(ocurrencia._p / 60) * 60;
          cambio = true;
        }
      }
    }
    const grs = {};
    for (const ocurrencia of lista) (grs[ocurrencia._p] = grs[ocurrencia._p] || []).push(ocurrencia);
    for (const posicion of Object.keys(grs)
      .map(Number)
      .sort((a, b) => a - b)) {
      const grupo = grs[posicion],
        top = ((posicion - minutosInicio) / 60) * alturaHora,
        estilo = `top:${top}px;height:${(alturaHora * DURACION_MIN) / 60}px;left:0;width:100%`;
      if (grupo.length === 1) {
        tarjetas += `<div class="ev" style="${estilo}">${tarjetaDeClaseHtml(grupo[0])}</div>`;
        continue;
      }
      /* instructor: primero sus clases; después el orden de siempre */
      if (estado.rol === 'inst')
        grupo.sort(
          (a, b) => (b.idInstructor === estado.miIdInstructor) - (a.idInstructor === estado.miIdInstructor) || srt(a, b)
        );
      const key = fechaTexto + '|' + posicion,
        cantidad = grupo.length,
        mem = estado.carruseles[key];
      let indice = mem ? grupo.findIndex(o => o.idInstructor + '|' + o.idClase === mem.id) : 0;
      if (indice < 0) indice = Math.min(mem.i, cantidad - 1);
      const horaTexto = posicion % 60 ? minutosAHora(posicion) : String(posicion / 60);
      tarjetas +=
        `<div class="ev car" style="${estilo}" role="group" aria-roledescription="carrusel"
        aria-label="${cantidad} clases a las ${horaTexto}" data-car="${key}">` +
        grupo
          .map(
            (o, x) =>
              `<div class="cs" data-id="${escaparHtml(o.idInstructor + '|' + o.idClase)}"${
                x === indice ? '' : ' hidden'
              }>${tarjetaDeClaseHtml(o, `${x + 1}/${cantidad}`)}</div>`
          )
          .join('') +
        `<div class="cnav"><button type="button" class="cv pv" data-cv="-1"
        aria-label="Clase anterior (${indice + 1} de ${cantidad})">‹</button><span class="cc"
        aria-hidden="true">${indice + 1}/${cantidad}</span><button type="button" class="cv nx" data-cv="1"
        aria-label="Clase siguiente (${indice + 1} de ${cantidad})">›</button></div></div>`;
    }
    grilla += `<div class="dcol" data-ds="${fechaTexto}">${fondo}${tarjetas}</div>`;
  }
  const nextCard = tarjetaProximasClasesHtml();
  const stat = (valor, etiqueta, lime) =>
    `<section class="card stat st-sem"><span class="k${lime ? ' lime' : ''}">${valor}</span><span
    class="sub">${etiqueta}</span></section>`;
  let empty = '';
  if (
    estado.datosListos &&
    estado.rol === 'inst' &&
    estado.miIdInstructor &&
    !(estado.agendas[estado.miIdInstructor]?.franjas || []).length
  )
    empty =
      `<p class="note">Todavía no tenés horarios asignados, así que no podés cargar turnos. Pedile al ` +
      `administrador que cargue tus franjas.</p>`;
  else if (estado.datosListos && !Object.keys(estado.agendas).length)
    empty = `<p class="note">Todavía no hay instructores cargados.${
      estado.rol === 'admin' ? ' Agregalos en <a href="#ajustes">Ajustes</a>.' : ''
    }</p>`;
  $('#main').innerHTML =
    avisosHtml() +
    empty +
    encabezadoPaginaHtml(
      'Calendario',
      `${textoSemana()} · ${
        estado.filtros.sede ? escaparHtml(sedePorId(estado.filtros.sede)?.nombre || '') : 'todas las sedes'
      }`
    ) +
    `<div class="fl">${filtrosHtml()}</div>
  <div class="bento">${nextCard}${stat(nCl, nCl === 1 ? 'clase esta semana' : 'clases esta semana')}${stat(
    nAl,
    nAl === 1 ? 'alumno anotado' : 'alumnos anotados'
  )}${stat(
    nFree,
    nFree === 1 ? 'lugar libre' : 'lugares libres',
    true
  )}${stat(nCap ? Math.round((nAl / nCap) * 100) + '%' : '—', 'ocupación de cupos')}
  <section class="card span4"><div class="ch"><h2>Grilla semanal</h2><div class="legend"><span class="dots"><i
  class="on"></i></span>fijo<span class="dots"><i class="es"></i></span>esporádico<span
  class="dots"><i></i></span>libre<span class="lg-x"><span class="sw-off"></span>fuera de horario</span>${
    esStaff() ? '<span class="lg-x">Tachado: cancelada o sin alumnos</span>' : ''
  }</div></div>
  <div class="gbar"><div class="acts">${botonesDeSemanaHtml()}<span class="wl">${textoSemana()}</span></div>${
    puedeCrearTurno ? '<button class="pri" data-a="nueva">+ Nueva clase</button>' : ''
  }</div>
  ${
    narrow
      ? `<div class="days">${days
          .map(
            (d, i) => `<button class="dchip${i === estado.diaSeleccionado ? ' on' : ''}"
  data-day="${i}">${DIAS_CORTOS[i]} ${d.getDate()}</button>`
          )
          .join('')}</div>`
      : ''
  }
  <div class="scroll"><div class="grid" style="--n:${show.length};--hh:76px">${grilla}</div></div>
  ${puedeCrearTurno ? '<p class="hint">Tocá un casillero vacío para cargar una clase.</p>' : ''}</section></div>`;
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
/* abre el detalle de una tarjeta (todos los datos del turno) cuando el texto está cortado */
export function abrirDetalleClase(tarjeta) {
  const titulo = tarjeta.querySelector('.cw')?.getAttribute('title') || '';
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
