/* Vista Mis clases (2.0, C8): la pantalla del alumno con su próxima clase, "No puedo ir", sus recuperaciones, sus
turnos
   fijos y las clases de la semana. El alumno no tiene cuenta: todo sale de lo público (agendas públicas, alumnosPub,
   config).
   Qué exporta: dibujarMisHorarios (arma la pantalla en #main), abrirNoPuedoIr (abre la ventana "No puedo ir"),
   noLoMande (vuelve atrás el "ya avisé") y usarRecuperacion (lleva a Lugares con la recuperación elegida).
   Usa: js/alumno.js (cargo por avisar, marcas del navegador, mensaje), js/estado.js, js/util.js, js/reglas.js,
   js/comunes.js,
   js/estados.js y js/iconos.js.
   Lo llama: dibujar() en index.html cuando la pestaña es "mis". La ventana es el <dialog id="npi"> de index.html.
   ¿Dónde cambio…?
     la tarjeta "Tu próxima clase" ............. proximaHtml (CSS: .mc-prox)
     la ventana "No puedo ir" .................. contenidoDeNoPuedoIr (CSS: .mc-npi)
     las recuperaciones ........................ recuperacionesAlumnoHtml
     los turnos fijos y la semana .............. turnosFijosHtml y semanaHtml
     los colores y medidas ..................... sección "Alumno (2.0, C8)" de css/estilos.css */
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
  fechaConDia,
  pluralizar,
  formatearPrecio,
  conDosDigitos
} from '../util.js?v=2.3.0';
import { estado } from '../estado.js?v=2.3.0';
import {
  OBJETIVOS,
  objetivoDeGrupo,
  nivelDelGrupo,
  nivelComoCategoria,
  DURACION_MIN,
  horaAMinutos,
  minutosHastaClase,
  clasesDelDia,
  recuperacionesDe,
  faltaDeAlumno,
  precioDeClase,
  DIAS_RECUPERACION,
  esSemanal
} from '../reglas.js?v=2.3.0';
import {
  HOY,
  nombreDeInstructor,
  nombreDeAlumno,
  idAlumnoActual,
  nombreDeSedeDeClase,
  avisosHtml,
  encabezadoPaginaHtml,
  botonesDeSemanaHtml,
  textoSemana,
  urlWhatsAppInstructor
} from '../comunes.js?v=2.3.0';
import { CLAVE_AVISOS, cargoPorAvisar, marcaLeer, marcaPoner, marcaQuitar, mensajeDeFalta } from '../alumno.js?v=2.3.0';
import { cargandoHtml, vacioHtml } from '../estados.js?v=2.3.0';

/* clave de una clase de una fecha, para recordar "ya avisé" en este navegador */
const claveDeClase = (o, fecha = o.fechaTexto) => `${o.idInstructor}|${o.idClase}|${fecha}`;
/* los atributos que identifican una clase de una fecha en un botón */
const datosDeClase = (o) =>
  `data-i="${escaparHtml(o.idInstructor)}" data-c="${escaparHtml(o.idClase)}" data-d="${o.fechaTexto}"`;
/* "Fijo", "Reemplazo" o "Por única vez" según cómo va el alumno a esa clase */
function etiquetaDeAsistencia(o, id) {
  if (o.fijos.includes(id)) return '<span class="fijo">Fijo</span>';
  return `<span class="mc-unica">${o.reemplazos.includes(id) ? 'Reemplazo' : 'Por única vez'}</span>`;
}
/* "Ya abriste el aviso…" con el botón para volver atrás; '' si no abrió ningún aviso de esa clase */
const avisoHechoHtml = (o) =>
  marcaLeer(CLAVE_AVISOS, claveDeClase(o))
    ? `<p class="mc-hecho">Ya abriste el aviso. Cuando la academia lo confirme, esta clase sale de tu lista.</p><button
    type="button" class="ghost" data-a="npiNo" data-k="${escaparHtml(claveDeClase(o))}">No lo mandé, quiero ir</button>`
    : '';
/* el botón "No puedo ir" de una clase; '' si ya empezó, está cancelada o ya avisó */
const botonNoPuedoIrHtml = (o, id, clase = 'pri') =>
  o.cancelada || minutosHastaClase(o.fechaTexto, o.hora) <= 0 || faltaDeAlumno(o, id)
    ? ''
    : marcaLeer(CLAVE_AVISOS, claveDeClase(o))
      ? avisoHechoHtml(o)
      : `<button type="button" class="${clase}" data-a="npiAbrir" ${datosDeClase(o)}>No puedo ir</button>`;

/* ---------- Tu próxima clase ---------- */
/* la clase que sigue (hasta 28 días): { o, fecha, i (días que faltan), minutos } o null */
function buscarProxima(id) {
  const ahora = new Date(),
    ahoraMin = ahora.getHours() * 60 + ahora.getMinutes();
  for (let i = 0; i < 28; i++) {
    const fecha = formatearFecha(sumarDias(ahora, i));
    for (const o of clasesDelDia(fecha)
      .filter((x) => x.alumnosQueVan.includes(id) && !x.cancelada)
      .sort((a, b) => a.hora.localeCompare(b.hora))) {
      const minutos = horaAMinutos(o.hora);
      if (i === 0 && minutos + DURACION_MIN <= ahoraMin) continue;
      return { o, fecha, i, minutos, ahoraMin };
    }
  }
  return null;
}
/* "en 2 h 10 min", "mañana", "en 3 días" */
function cuentaRegresiva({ i, minutos, ahoraMin }) {
  const falta = minutos - ahoraMin;
  if (i > 1) return `en ${i} días`;
  if (i === 1) return 'mañana';
  if (falta <= 0) return 'en curso';
  return falta < 60 ? `en ${falta} min` : `en ${Math.floor(falta / 60)} h ${falta % 60} min`;
}
/* la tarjeta hueso de la próxima clase, o "Sin clases próximas" */
function proximaHtml(id) {
  const proxima = buscarProxima(id);
  if (!proxima)
    return `<section class="card mc-sin" id="mcProx">${vacioHtml({
      icono: 'semana',
      titulo: 'Sin clases próximas',
      texto: 'No tenés clases en las próximas semanas.',
      boton: { texto: 'Ver lugares libres', accion: 'verLugares' }
    })}</section>`;
  const { o, fecha, i } = proxima,
    dia =
      i === 0
        ? 'Hoy'
        : i === 1
          ? 'Mañana'
          : `${DIAS_LARGOS[diaDeSemana(parsearFecha(fecha))]} ${parsearFecha(fecha).getDate()}`,
    otros = o.cantidad - 1,
    vas =
      otros > 0 ? `Vas con ${pluralizar(otros, 'persona más', 'personas más')}` : 'Por ahora no hay nadie más anotado',
    categoria = nivelComoCategoria(o.nivel);
  return `<section class="hueso mc-prox" id="mcProx"><div class="mc-prox-t"><span class="k">Tu próxima clase</span><span
  class="mc-cd">${cuentaRegresiva(proxima)}</span></div><p
  class="mc-prox-h"><span>${escaparHtml(o.hora)}</span>${escaparHtml(
    dia
  )}</p><p class="mc-prox-s">${escaparHtml(nombreDeSedeDeClase(o.clase) || 'Clase')} con ${escaparHtml(
    nombreDeInstructor(o.idInstructor)
  )}</p><p class="mc-prox-s">${escaparHtml(vas)}</p><div class="mc-fila">${etiquetaDeAsistencia(o, id)}${
    categoria ? `<span class="mc-dato">${escaparHtml(categoria.nombre)}</span>` : ''
  }${OBJETIVOS[o.objetivo] ? `<span class="mc-dato">${OBJETIVOS[o.objetivo]}</span>` : ''}</div>${botonNoPuedoIrHtml(
    o,
    id
  )}</section>`;
}

/* ---------- Recuperaciones ---------- */
/* tarjeta "Recuperaciones": las que puede usar (con "Usarla") y las que usó en los últimos días; '' si no tiene */
function recuperacionesAlumnoHtml(id) {
  const info = recuperacionesDe(id, HOY),
    desde = formatearFecha(sumarDias(parsearFecha(HOY), -DIAS_RECUPERACION)),
    usadas = info.usadas.filter((r) => r.usadaEn.fecha >= desde);
  if (!info.disponibles.length && !usadas.length) return '';
  const filas = info.disponibles
    .map(
      (r) =>
        `<li><span>Vence el ${escaparHtml(fechaConDia(r.vence))}<small>Por tu falta del ${escaparHtml(
          fechaConDia(r.fecha)
        )}</small></span><button type="button" class="ghost" data-a="recUsar" data-f="${r.fecha}" data-v="${
          r.vence
        }">Usarla</button></li>`
    )
    .join('');
  const titulo = info.disponibles.length
    ? `Tenés ${pluralizar(info.disponibles.length, 'clase', 'clases')} para recuperar`
    : 'Recuperaciones';
  return `<section class="card mc-rec" id="recuperaciones"><div class="ch"><h2>${titulo}</h2></div>${
    filas ? `<ul class="mc-lista">${filas}</ul>` : ''
  }${usadas
    .map(
      (r) =>
        `<p class="sub">${r.usadaEn.fecha > HOY ? 'Vas a recuperar' : 'Recuperaste'} el ${escaparHtml(
          fechaConDia(r.usadaEn.fecha)
        )}</p>`
    )
    .join('')}</section>`;
}

/* ---------- Tus turnos fijos ---------- */
/* los turnos fijos vigentes del alumno, ordenados por día y hora */
function turnosFijosDe(id) {
  const turnos = [];
  for (const [idInstructor, agenda] of Object.entries(estado.agendas))
    for (const clase of Object.values(agenda.clases || {}))
      if (esSemanal(clase) && (clase.ids || []).includes(id) && (!clase.hasta || clase.hasta >= HOY))
        turnos.push({ idInstructor, clase });
  return turnos.sort((x, y) => x.clase.dia - y.clase.dia || String(x.clase.hora).localeCompare(String(y.clase.hora)));
}
/* la tarjeta con los turnos fijos: día y hora, sede, instructor, categoría y objetivo */
function turnosFijosHtml(id) {
  const turnos = turnosFijosDe(id),
    filas = turnos
      .map(({ idInstructor, clase }) => {
        const categoria = nivelComoCategoria(nivelDelGrupo(clase.ids)),
          objetivo = OBJETIVOS[objetivoDeGrupo(clase.ids)];
        const detalle = [categoria?.nombre, objetivo].filter(Boolean).join(', ');
        return `<li><b>${DIAS_LARGOS[+clase.dia]} ${escaparHtml(clase.hora)}</b><span>${escaparHtml(
          nombreDeSedeDeClase(clase) || 'Sin sede'
        )} con ${escaparHtml(nombreDeInstructor(idInstructor))}${
          detalle ? `<small>${escaparHtml(detalle)}</small>` : ''
        }</span><span
        class="fijo">Fijo</span></li>`;
      })
      .join('');
  return `<section class="card mc-fijos" id="mcFijos"><div class="ch"><h2>Tus turnos fijos</h2><span
  class="sub">${pluralizar(turnos.length, 'turno', 'turnos')}</span></div>${
    filas ? `<ul class="mc-lista">${filas}</ul>` : '<p class="sub">No tenés turnos fijos por ahora.</p>'
  }</section>`;
}

/* ---------- La semana ---------- */
/* el estado de una clase de la semana, como etiqueta */
function situacionHtml(o, id) {
  if (o.cancelada) return '<span class="mc-estado no">Cancelada</span>';
  if (faltaDeAlumno(o, id)) return '<span class="mc-estado au">Avisaste que faltás</span>';
  if (o.reemplazos.includes(id)) return '<span class="mc-estado rc">Reemplazo</span>';
  if (o.esporadicos.includes(id)) return '<span class="mc-estado rc">Por única vez</span>';
  return '<span class="mc-estado ok">Confirmada</span>';
}
/* una fila de la semana: día y hora, sede, instructor, estado y "No puedo ir" */
function filaDeSemanaHtml(o, id, fecha, indiceDeDia) {
  const categoria = nivelComoCategoria(o.nivel),
    detalle = [categoria?.nombre, OBJETIVOS[o.objetivo]].filter(Boolean).join(', ');
  return `<li class="mc-fila-sem"><span
  class="mc-hh">${escaparHtml(o.hora)}<small>${DIAS_CORTOS[indiceDeDia]} ${fecha.getDate()}</small></span><span
  class="mc-info"><b>${escaparHtml(nombreDeSedeDeClase(o.clase) || 'Clase')}</b><small>Con ${escaparHtml(
    nombreDeInstructor(o.idInstructor)
  )}${detalle ? ', ' + escaparHtml(detalle) : ''}</small></span>${situacionHtml(o, id)}${botonNoPuedoIrHtml(
    o,
    id,
    'ghost'
  )}</li>`;
}
/* la tarjeta de la semana que se está mirando, con los botones para cambiar de semana */
function semanaHtml(id) {
  let filas = '',
    cantidad = 0;
  for (let i = 0; i < 7; i++) {
    const fecha = sumarDias(estado.lunesSemana, i),
      fechaTexto = formatearFecha(fecha);
    if (fechaTexto < HOY) continue;
    for (const o of clasesDelDia(fechaTexto)
      .filter((x) => x.alumnosQueVan.includes(id) || faltaDeAlumno(x, id))
      .sort((a, b) => a.hora.localeCompare(b.hora))) {
      cantidad++;
      filas += filaDeSemanaHtml(o, id, fecha, i);
    }
  }
  return `<section class="card mc-semana" id="mcSemana"><div class="ch"><h2>Semana ${textoSemana()}</h2><div
  class="acts">${botonesDeSemanaHtml()}</div></div><p class="sub">${pluralizar(cantidad, 'clase', 'clases')} en esta
  semana</p>${
    filas
      ? `<ul class="mc-lista">${filas}</ul>`
      : `<p class="sub">No tenés clases esta semana. <button type="button" class="linkb" data-a="verLugares">Ver
      lugares libres</button></p>`
  }</section>`;
}

/* ---------- La pantalla ---------- */
/* arma la pantalla Mis clases en #main */
export function dibujarMisHorarios() {
  if (!estado.datosListos) {
    $('#main').innerHTML = avisosHtml() + encabezadoPaginaHtml('Mis clases') + cargandoHtml('tarjetas');
    return;
  }
  const id = idAlumnoActual();
  if (!id || !estado.alumnosPublicos[id]) {
    $('#main').innerHTML =
      avisosHtml() +
      encabezadoPaginaHtml('Mis clases') +
      `<p class="note">No encontramos tu nombre en la agenda. <button class="linkb"
      data-a="cambiar">Buscarlo de nuevo</button></p>`;
    return;
  }
  const nombre = String(nombreDeAlumno(id));
  $('#main').innerHTML =
    avisosHtml() +
    encabezadoPaginaHtml(
      `Hola, ${escaparHtml(nombre.split(' ')[0])}`,
      `¿No sos ${escaparHtml(nombre)}? <button class="linkb" data-a="cambiar">Cambiar de nombre</button>`
    ) +
    `<div class="mc"><div class="mc-col">${proximaHtml(id)}${recuperacionesAlumnoHtml(id)}${semanaHtml(
      id
    )}</div><div class="mc-col">${turnosFijosHtml(id)}</div></div>`;
}

/* ---------- La ventana "No puedo ir" ---------- */
/* el texto grande según lo que le toca pagar */
const tituloDeCargo = (porcentaje) => (porcentaje === 0 ? 'Sin cargo' : `Se abona el ${porcentaje}%`);
/* hasta cuándo puede avisar sin cargo, en palabras */
function textoDelPlazo(cargo, fechaTexto) {
  const limite = new Date(cargo.limite),
    cuando = `${fechaLarga(formatearFecha(limite))} a las ${conDosDigitos(limite.getHours())}:${conDosDigitos(
      limite.getMinutes()
    )}`;
  if (cargo.empezo) return 'La clase ya empezó.';
  return cargo.porcentaje === 0
    ? `Tenés tiempo hasta el ${cuando} para avisar sin cargo.`
    : `El plazo para avisar sin cargo venció el ${cuando}.`;
}
/* el contenido de la ventana para una clase: el cargo de hoy, el mensaje y el botón de WhatsApp */
function contenidoDeNoPuedoIr(o, id) {
  const cargo = cargoPorAvisar(o.fechaTexto, o.hora),
    precio = o.clase.sede ? precioDeClase(o.clase.sede, o.hora, o.cantidad, o.fechaTexto) : null,
    mensaje = mensajeDeFalta(o.idInstructor, id, o.fechaTexto, o.hora),
    url = cargo.empezo ? '' : urlWhatsAppInstructor(o.idInstructor, mensaje);
  const monto =
    cargo.porcentaje && precio
      ? `<span class="sub">${cargo.porcentaje}% de ${formatearPrecio(precio.porPersona)} por persona</span>`
      : '';
  const sinWhatsApp = cargo.empezo
    ? 'Si igual no podés ir, avisale a tu instructor.'
    : 'Tu instructor no tiene WhatsApp cargado. Avisale por otro medio.';
  return `<h2 id="npiT">No puedo ir</h2><p class="mc-npi-clase">${escaparHtml(
    fechaLarga(o.fechaTexto)
  )} a las ${escaparHtml(o.hora)}, ${escaparHtml(nombreDeSedeDeClase(o.clase) || 'clase')} con ${escaparHtml(
    nombreDeInstructor(o.idInstructor)
  )}</p><section class="mc-npi-cargo c${cargo.porcentaje}"><span class="k">Si avisás ahora</span><b>${tituloDeCargo(
    cargo.porcentaje
  )}</b>${monto}<span class="sub">${escaparHtml(textoDelPlazo(cargo, o.fechaTexto))}</span></section>${
    url
      ? `<span class="k">El mensaje que vas a mandar</span><p class="msg">${escaparHtml(mensaje)}</p>`
      : `<p class="sub">${sinWhatsApp}</p>`
  }<div class="acts">${
    url
      ? `<a class="wa" data-npi="wa" href="${escaparHtml(url)}" target="_blank" rel="noopener">Abrir WhatsApp</a>`
      : ''
  }<button type="button" class="ghost" data-npi="x">Cancelar</button></div>`;
}
/* abre la ventana "No puedo ir" de la clase del botón */
export function abrirNoPuedoIr(boton) {
  const id = idAlumnoActual(),
    o = clasesDelDia(boton.dataset.d).find((x) => x.idInstructor === boton.dataset.i && x.idClase === boton.dataset.c);
  if (!id || !o) return;
  const dialogo = $('#npi');
  $('#npiBox').innerHTML = contenidoDeNoPuedoIr(o, id);
  dialogo.dataset.k = claveDeClase(o);
  try {
    dialogo.showModal();
  } catch (e) {
    dialogo.setAttribute('open', '');
  }
}
/* cierra la ventana */
function cerrarNoPuedoIr() {
  const dialogo = $('#npi');
  try {
    dialogo.close();
  } catch (e) {
    dialogo.removeAttribute('open');
  }
}
$('#npi').addEventListener('click', (e) => {
  const dialogo = $('#npi'),
    boton = e.target.closest('[data-npi]');
  if (e.target === dialogo || boton?.dataset.npi === 'x') cerrarNoPuedoIr();
  /* "Abrir WhatsApp": el enlace abre en otra pestaña y acá se recuerda que ya se abrió el aviso */
  else if (boton?.dataset.npi === 'wa') {
    marcaPoner(CLAVE_AVISOS, dialogo.dataset.k);
    cerrarNoPuedoIr();
    dibujarMisHorarios();
  }
});
/* "No lo mandé, quiero ir": borra la marca de este navegador (no cambia ningún dato) */
export function noLoMande(boton) {
  marcaQuitar(CLAVE_AVISOS, boton.dataset.k);
  dibujarMisHorarios();
}
/* "Usarla": va a Lugares con la recuperación elegida */
export function usarRecuperacion(boton) {
  estado.recuperacionElegida = { fecha: boton.dataset.f, vence: boton.dataset.v };
  location.hash = 'disponibles';
}
