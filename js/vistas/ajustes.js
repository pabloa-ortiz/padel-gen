/* ============================================================================
   js/vistas/ajustes.js — Ajustes de Padel Gen 2.0 (C3, ficha 5.6 del lienzo; solo Editor).

   Qué hace: dibuja la pantalla Ajustes con ocho temas (Academia, Sedes, Precios, Cancelaciones, Comisiones,
   Categorías, Equipo y Respaldo). En el celular se ve la lista de temas y, al tocar uno, su panel a pantalla completa
   con "Volver". En la compu, la lista queda a la izquierda y el panel a la derecha. Cada tema tiene su botón de
   guardar, apagado mientras no haya cambios (o no haya conexión), y si se sale con cambios la app pregunta
   "¿Guardar los cambios?". Los colores de la academia (acento y secundario) se eligen en el tema Academia: mientras
   se eligen, toda la app se previsualiza, y al guardar quedan en config/main (campos acento y secundario).
   Qué exporta: dibujarAjustes (arma la pantalla en #main), iniciarAjustes (escuchas que se arman una sola vez),
   abrirTema / volverALista / pasoDeCampo / elegirCombinacion / deshacerColores (las acciones de los temas),
   hayCambios (marca que hay algo sin guardar y prende los botones), aplicarTemaGuardado (pone los colores guardados),
   filaSede (una fila de sede, la usa "+ Agregar sede"), los de Precios (redibujarPrecios, agregarTramo, leerPrecios,
   actualizarTotalesTramo, actualizarBotonPrecios), los de Comisiones (redibujarCanchas, agregarTramoCancha,
   leerCanchas, actualizarBotonCanchas), correoDeInstructor, guardarBorradorInstructor / abrirFichaInstructor /
   redibujarFichaInstructor (la ficha de instructor abierta), leerColores (los colores escritos, listos para guardar),
   exportar (descargar respaldo) e importar (restaurar respaldo, escribe en Firebase).
   Usa: js/estado.js, js/util.js, js/reglas.js, js/tema.js (cuenta de colores), js/iconos.js, js/estados.js,
   js/firebase.js (guardarLote, referencia, escribirAlumno, escribirAgenda, esAdmin) y js/comunes.js.
   Lo llama: dibujar() en index.html cuando la pestaña es "ajustes"; los clics de guardar (guardarConfiguracion,
   saveSedes, frAdd, savePerfil, importar…) siguen en index.html y usan estas funciones. Los estilos están en
   css/estilos.css, sección "Ajustes".

   ¿Dónde cambio…? (ver también notas/ARQUITECTURA.md, "Ajustes (2.0)")
     la lista de temas, su orden o su resumen ..... TEMAS (más abajo) y resumenDeTema()
     lo que muestra cada tema ..................... panelDeTema() y las funciones panel… que llama
     qué se pregunta al salir con cambios ......... preguntarCambios()
     cuándo se apagan los botones de guardar ...... actualizarGuardar()
     los colores de la academia ................... panelAcademia(), leerColores(), previsualizarColores()
     la cuenta de los colores ..................... js/tema.js (calcularTema)
     el diseño (medidas, colores) ................. la sección "Ajustes" de css/estilos.css (clases aj-)
   ============================================================================ */
import {
  $,
  escaparHtml,
  fechaLarga,
  formatearFecha,
  parsearFecha,
  sumarDias,
  DIAS_CORTOS,
  DIAS_LARGOS,
  conDosDigitos,
  copiaProfunda,
  opcionHtml,
  pluralizar,
  nombreDeMes,
  sumarMeses,
  formatearPrecio
} from '../util.js?v=2.3.0';
import { estado } from '../estado.js?v=2.3.0';
import {
  esIdDeAlumno,
  listaSedes,
  listaCategorias,
  canchasDeSede,
  reglaCancelacion,
  textoReglaCancelacion,
  textoPolitica,
  limiteCancelacion,
  minutosAHora,
  horaAMinutos,
  sedePorId,
  mesDe,
  listasDePrecios,
  listaDePrecios,
  validarTramos,
  listasDeCanchas,
  listaDeCanchas,
  validarTramosCancha
} from '../reglas.js?v=2.3.0';
import { referencia, escribirAlumno, escribirAgenda, guardarLote, esAdmin } from '../firebase.js?v=2.3.0';
import { calcularTema, aplicarTema, contraste, TEMA_CM, TEMAS_DE_PRUEBA } from '../tema.js?v=2.3.0';
import { icono } from '../iconos.js?v=2.3.0';
import { cargandoHtml } from '../estados.js?v=2.3.0';
import {
  HOY,
  inicialesDe,
  colorDeSede,
  mostrarAviso,
  avisosHtml,
  encabezadoSeccionHtml,
  fichasDeFranjas,
  listaInstructores
} from '../comunes.js?v=2.3.0';

/* ---------- Ajustes (solo Editor) ---------- */
const PALETA_COLORES = [
  '#d4d4d4',
  '#9bc53d',
  '#fde74c',
  '#fa7921',
  '#e55934',
  '#ff8fa3',
  '#c77dff',
  '#5bc0eb',
  '#2ec4b6',
  '#bdf500'
];
/* correo de Google vinculado a un instructor ('' si no tiene) */
export const correoDeInstructor = id => Object.entries(estado.staff).find(([, i]) => i === id)?.[0] || '';
/* <option> de horas en punto, de 'from' a 'to', con la elegida marcada */
const opcionesHora = (sel, from, hasta) => {
  let html = '';
  for (let i = from; i <= hasta; i++) html += opcionHtml(i, conDosDigitos(i) + ':00', sel);
  return html;
};
/* <option> cada 30 minutos, de 'from' a 'to', con la elegida marcada */
const opcionesMediaHora = (sel, from, hasta) => {
  let html = '';
  for (let i = from * 2; i <= hasta * 2; i++) html += opcionHtml(i / 2, minutosAHora(i * 30), sel);
  return html;
};
/* campo con botones − y + a los costados: "control" es un <select> o un <input type=number>; el clic lo resuelve
   pasoDeCampo (acción "paso" de index.html). Va en un <div class="campo">, no en un <label>: un botón adentro de un
   label se confundiría con el campo. */
const conPasos = (control, nombre) =>
  `<span class="stp"><button type="button" class="ic" data-a="paso" data-d="-1"
  aria-label="Menos ${nombre}">${icono('menos', 20)}</button>${control}<button type="button" class="ic"
  data-a="paso" data-d="1" aria-label="Más ${nombre}">${icono('mas', 20)}</button></span>`;
/* fila de una sede en Ajustes: color, nombre, canchas con − y + y botón de quitar */
export const filaSede = sede =>
  `<div class="row sede" data-id="${escaparHtml(sede.id || '')}"><span class="aj-punto"
  style="--c:${sede.id ? colorDeSede(sede.id) : 'var(--n400)'}" title="Color de la sede"
  aria-hidden="true"></span><input class="sn" value="${escaparHtml(sede.nombre || '')}"
  placeholder="Nombre de la sede" aria-label="Nombre de la sede">${conPasos(
    `<input class="sc" type="number" min="0" max="50"
  inputmode="numeric" value="${sede.id ? canchasDeSede(sede.id) || '' : ''}" placeholder="Canchas"
  aria-label="Cantidad de canchas">`,
    'canchas'
  )}<button type="button" class="ic" data-a="rmRow"
  aria-label="Quitar">${icono('quitar', 20)}</button></div>`;
/* ---------- Precios (1.4.0) ---------- */
/* mes ('AAAA-MM') para el que se está editando la lista de precios; por defecto, el mes actual */
const mesDeLaLista = () => estado.mesDePrecios || mesDe(HOY);
/* <option> de horas cada 30 min entre dos horas 'HH:MM' del día de la academia; si la elegida quedó fuera de ese
   rango (por ejemplo, se acortó el horario de la academia) igual aparece */
const opcionesHoraTramo = (elegida, primera, ultima) => {
  const minutos = [];
  for (let marca = horaAMinutos(primera); marca <= horaAMinutos(ultima); marca += 30) minutos.push(marca);
  if (elegida && !minutos.includes(horaAMinutos(elegida))) minutos.push(horaAMinutos(elegida));
  return minutos
    .sort((minutosA, minutosB) => minutosA - minutosB)
    .map(m => opcionHtml(minutosAHora(m), minutosAHora(m), elegida))
    .join('');
};
/* "Total clase: $25 · $30 · $39 · $48": lo que paga el grupo entero según cuántos van (precio por persona × cantidad);
   '—' donde no hay precio */
const textoTotalesTramo = precios =>
  'Total clase: ' +
  [1, 2, 3, 4]
    .map(cantidad => {
      const precio = precios[cantidad - 1];
      return precio === null || precio === undefined || precio === '' ? '—' : formatearPrecio(+precio * cantidad);
    })
    .join(', ');
/* una fila de precios de una sede: desde, hasta y el precio POR PERSONA con 1, 2, 3 y 4 alumnos, más su total */
const filaTramo = tramo => {
  const horaInicio = +estado.config.horaInicio || 7,
    horaFin = +estado.config.horaFin || 23,
    precios = [0, 1, 2, 3].map(i => (tramo.p || [])[i] ?? '');
  const primera = minutosAHora(horaInicio * 60),
    ultimaDesde = minutosAHora(horaFin * 60 - 30),
    ultima = minutosAHora(horaFin * 60);
  return `<div class="tramo"><div class="row pr"><label><span class="sub">Desde</span><select class="tr-desde"
  aria-label="Desde qué hora">${opcionesHoraTramo(
    tramo.desde,
    primera,
    ultimaDesde
  )}</select></label><div
  class="campo"><span class="sub">Termina a las</span>${conPasos(
    `<select class="tr-hasta" aria-label="Hasta qué hora">${opcionesHoraTramo(
      tramo.hasta,
      minutosAHora(horaInicio * 60 + 30),
      ultima
    )}</select>`,
    'hora de fin'
  )}</div>${precios
    .map(
      (precio, i) => `<label class="pc"><span class="sub">${i + 1 === 1 ? '1 alumno' : i + 1 + ' alumnos'}</span><input
  class="pp" type="number" min="0" step="1" inputmode="numeric" value="${escaparHtml(precio)}"
  aria-label="Precio por persona con ${i + 1 === 1 ? '1 alumno' : i + 1 + ' alumnos'}"></label>`
    )
    .join('')}<button type="button" class="ic" data-a="rmTramo"
  aria-label="Quitar tramo">${icono('quitar', 20)}</button></div><p
  class="sub tot">${textoTotalesTramo(precios)}</p></div>`;
};
/* HTML de adentro de la tarjeta Precios: mes, tramos por sede, descuentos y botón de guardar */
function tarjetaPreciosHtml() {
  const hoyMes = mesDe(HOY),
    mes = mesDeLaLista(),
    meses = Array.from({ length: 13 }, (_, i) => sumarMeses(hoyMes, i)),
    propia = listasDePrecios().find(lista => lista.desde === mes),
    base = propia || listaDePrecios(mes),
    descuentos = base?.desc || [10, 15, 20],
    listas = listasDePrecios();
  if (!meses.includes(mes)) meses.push(mes);
  const opcionesMes = meses
    .map(opcion => opcionHtml(opcion, nombreDeMes(opcion) + (opcion === hoyMes ? ', este mes' : ''), mes))
    .join('');
  const aviso = propia
    ? ''
    : base
      ? `<p class="note">Rige la lista de ${nombreDeMes(base.desde)}. Al guardar, se crea una nueva desde ` +
        `${nombreDeMes(mes)}.</p>`
      : '<p class="muted">Todavía no hay precios cargados. Al guardar, se crea la primera lista.</p>';
  const sedes = listaSedes().length
    ? listaSedes()
        .map(
          sede => `<div class="prs" data-s="${escaparHtml(sede.id)}"><h3>${escaparHtml(sede.nombre)}</h3><div
  class="rows">${[...((base?.sedes || {})[sede.id] || [])]
    .sort((tramoA, tramoB) => horaAMinutos(tramoA.desde) - horaAMinutos(tramoB.desde))
    .map(filaTramo)
    .join('')}</div><div class="acts"><button type="button" class="ghost sm" data-a="addTramo"
  data-s="${escaparHtml(sede.id)}">+ Agregar tramo</button></div></div>`
        )
        .join('')
    : '<p class="muted">Primero cargá al menos una sede (arriba).</p>';
  return `<p class="muted">El precio que cargás es POR PERSONA y depende de cuántos alumnos van a la
  clase: la app lo multiplica por la cantidad. La clase pertenece al tramo en el que EMPIEZA. Los precios son iguales
  para todos los instructores y cambian solo por mes.</p><div class="fg"><label class="w">Lista para<select
  id="prM" data-pm>${opcionesMes}</select></label></div>${aviso}<div
  class="prl">${sedes}</div><div class="prd"><h3>Membresías</h3><p class="muted">Según los turnos fijos
  por semana que tenga el alumno, sumando todos los instructores.</p><div class="fg3">${[
    ['1 turno', 0],
    ['2 turnos', 1],
    ['3 o más', 2]
  ]
    .map(
      ([titulo, i]) => `<label>${titulo}<span class="pct"><input class="pd" type="number" min="0" max="100"
  step="1" inputmode="numeric" value="${escaparHtml(descuentos[i] ?? '')}"
  aria-label="Descuento con ${titulo}"><b>%</b></span></label>`
    )
    .join('')}</div></div><p class="warn" id="prErr" role="alert" hidden></p><div class="acts"><button
  type="button" class="pri aj-guardar" id="prSave" data-a="savePrecios">${textoBotonPrecios()}</button></div>${
    listas.length
      ? `<p class="sub">Listas: ${listas
          .map(lista => 'desde ' + nombreDeMes(lista.desde) + (lista.desde > hoyMes ? ' (programada)' : ''))
          .join(', ')}</p>`
      : ''
  }`;
}
/* texto del botón de guardar: pide un segundo toque si se cambian los precios del mes que ya está en curso */
const textoBotonPrecios = () =>
  estado.confirmarPrecios ? '¿Seguro? Cambia los precios de este mes, ya en curso' : 'Guardar precios';
/* cambia solo el texto del botón de guardar (sin redibujar, para no perder lo escrito) */
export function actualizarBotonPrecios() {
  const boton = $('#prSave');
  if (boton) boton.textContent = textoBotonPrecios();
}
/* vuelve a dibujar la tarjeta Precios (por ejemplo, al cambiar de mes o después de guardar) */
export function redibujarPrecios() {
  const tarjeta = $('#prCard');
  if (tarjeta) tarjeta.innerHTML = tarjetaPreciosHtml();
  actualizarGuardar();
}
/* agrega un tramo nuevo a una sede: arranca donde termina el último y llega hasta el cierre de la academia */
export function agregarTramo(boton) {
  const bloque = boton.closest('.prs'),
    horaInicio = +estado.config.horaInicio || 7,
    horaFin = +estado.config.horaFin || 23,
    cierres = [...bloque.querySelectorAll('.tr-hasta')].map(selector => horaAMinutos(selector.value)),
    desde = cierres.length ? Math.min(Math.max(...cierres), horaFin * 60 - 30) : horaInicio * 60;
  bloque
    .querySelector('.rows')
    .insertAdjacentHTML(
      'beforeend',
      filaTramo({ desde: minutosAHora(desde), hasta: minutosAHora(horaFin * 60), p: [] })
    );
}
/* recalcula la línea "Total clase" de la fila donde se escribió un precio */
export function actualizarTotalesTramo(casillero) {
  const tramo = casillero.closest('.tramo');
  if (tramo)
    tramo.querySelector('.tot').textContent = textoTotalesTramo(
      [...tramo.querySelectorAll('.pp')].map(c => (c.value.trim() === '' ? '' : Number(c.value)))
    );
}
/* lee la tarjeta Precios y arma la lista del mes elegido: { lista, error } (error vacío si todo está bien) */
export function leerPrecios() {
  const sedes = {};
  for (const bloque of document.querySelectorAll('#prCard .prs')) {
    const tramos = [...bloque.querySelectorAll('.tramo')]
      .map(fila => ({
        desde: fila.querySelector('.tr-desde').value,
        hasta: fila.querySelector('.tr-hasta').value,
        p: [...fila.querySelectorAll('.pp')].map(c => (c.value.trim() === '' ? null : Number(c.value)))
      }))
      .sort((tramoA, tramoB) => horaAMinutos(tramoA.desde) - horaAMinutos(tramoB.desde));
    const error = validarTramos(tramos);
    if (error) return { lista: null, error: `${sedePorId(bloque.dataset.s)?.nombre || 'Sede'}: ${error}` };
    if (tramos.length) sedes[bloque.dataset.s] = tramos;
  }
  const desc = [...document.querySelectorAll('#prCard .pd')].map(c => (c.value.trim() === '' ? 0 : Number(c.value)));
  if (!desc.every(valor => Number.isInteger(valor) && valor >= 0 && valor <= 100))
    return { lista: null, error: 'Los descuentos son números enteros entre 0 y 100' };
  return { lista: { desde: mesDeLaLista(), desc, sedes }, error: '' };
}
/* ---------- Canchas y porcentajes (1.5.0 · C2) ---------- */
/* mes ('AAAA-MM') para el que se está editando la lista de canchas; por defecto, el mes actual */
const mesDeLasCanchas = () => estado.mesDeCanchas || mesDe(HOY);
/* una fila de costo de una sede: desde, hasta y el costo POR HORA de cancha */
const filaTramoCancha = tramo => {
  const horaInicio = +estado.config.horaInicio || 7,
    horaFin = +estado.config.horaFin || 23,
    primera = minutosAHora(horaInicio * 60),
    ultimaDesde = minutosAHora(horaFin * 60 - 30),
    ultima = minutosAHora(horaFin * 60);
  return `<div class="tramo tc"><div class="row pr"><label><span class="sub">Desde</span><select class="tr-desde"
  aria-label="Desde qué hora">${opcionesHoraTramo(
    tramo.desde,
    primera,
    ultimaDesde
  )}</select></label><div
  class="campo"><span class="sub">Termina a las</span>${conPasos(
    `<select class="tr-hasta" aria-label="Hasta qué hora">${opcionesHoraTramo(
      tramo.hasta,
      minutosAHora(horaInicio * 60 + 30),
      ultima
    )}</select>`,
    'hora de fin'
  )}</div><label class="pc"><span class="sub">Costo por hora</span><input class="cc" type="number" min="0"
  step="1" inputmode="numeric" value="${escaparHtml(tramo.c ?? '')}"
  aria-label="Costo de la cancha por hora"></label><button type="button" class="ic" data-a="rmTramoCancha"
  aria-label="Quitar tramo">${icono('quitar', 20)}</button></div></div>`;
};
/* texto del botón de guardar: pide un segundo toque si se cambia la lista del mes que ya está en curso */
const textoBotonCanchas = () =>
  estado.confirmarCanchas ? '¿Seguro? Cambia los valores de este mes, ya en curso' : 'Guardar canchas y %';
/* HTML de adentro de la tarjeta Canchas y porcentajes: mes, costos por sede, los dos % y botón de guardar */
function tarjetaCanchasHtml() {
  const hoyMes = mesDe(HOY),
    mes = mesDeLasCanchas(),
    meses = Array.from({ length: 13 }, (_, i) => sumarMeses(hoyMes, i)),
    propia = listasDeCanchas().find(lista => lista.desde === mes),
    base = propia || listaDeCanchas(mes),
    listas = listasDeCanchas(),
    sinRegla = estado.privadoError === 'reglas';
  if (!meses.includes(mes)) meses.push(mes);
  const opcionesMes = meses
    .map(opcion => opcionHtml(opcion, nombreDeMes(opcion) + (opcion === hoyMes ? ', este mes' : ''), mes))
    .join('');
  const aviso = sinRegla
    ? '<p class="warn" role="alert">Falta publicar la regla de Firebase para estos datos (ver LEEME.md).</p>'
    : propia
      ? ''
      : base
        ? `<p class="note">Rige la lista de ${nombreDeMes(base.desde)}. Al guardar, se crea una nueva desde ` +
          `${nombreDeMes(mes)}.</p>`
        : '<p class="muted">Todavía no hay costos ni porcentajes cargados. Al guardar, se crea la primera lista.</p>';
  const sedes = listaSedes().length
    ? listaSedes()
        .map(
          sede => `<div class="prs" data-s="${escaparHtml(sede.id)}"><h3>${escaparHtml(sede.nombre)}</h3><div
  class="rows">${[...((base?.sedes || {})[sede.id] || [])]
    .sort((tramoA, tramoB) => horaAMinutos(tramoA.desde) - horaAMinutos(tramoB.desde))
    .map(filaTramoCancha)
    .join('')}</div><div class="acts"><button type="button" class="ghost sm" data-a="addTramoCancha"
  data-s="${escaparHtml(sede.id)}">+ Agregar tramo</button></div><label class="com">Comisión de la academia<span
  class="pct"><input class="ca-co" type="number" min="0" max="100" step="1" inputmode="numeric"
  value="${escaparHtml((base?.comisiones || {})[sede.id] ?? '')}"
  aria-label="Comisión de la academia en ${escaparHtml(sede.nombre)}"><b>%</b></span><span class="sub">la pagan los
  instructores no vinculados, sobre lo facturado menos la cancha</span></label></div>`
        )
        .join('')
    : '<p class="muted">Primero cargá al menos una sede (arriba).</p>';
  return `<p class="muted">Cuánto cuesta la hora de cancha y qué comisión de la academia hay en cada sede, y el %
  general del ayudante. La cuenta es: lo facturado menos la cancha; sobre eso se calculan la comisión y el ayudante.
  Solo lo ves vos. La clase pertenece al tramo en el que EMPIEZA y los valores cambian solo por mes.</p><div
  class="fg"><label class="w">Lista para<select id="caM" data-cm>${opcionesMes}</select></label></div>${aviso}<div
  class="prl">${sedes}</div><div class="prd"><h3>Ayudante</h3><label>Porcentaje general<span
  class="pct"><input class="ca-ay" type="number" min="0"
  max="100" step="1" inputmode="numeric" value="${escaparHtml(base?.ayudante ?? '')}"
  aria-label="Ayudante"><b>%</b></span><span class="sub">del neto de la clase, después de la
  cancha</span></label></div><p class="warn" id="caErr" role="alert" hidden></p><div class="acts"><button
  type="button" class="pri aj-guardar" id="caSave" data-a="saveCanchas"${
    sinRegla ? ' disabled' : ''
  }>${textoBotonCanchas()}</button></div>${
    listas.length
      ? `<p class="sub">Listas: ${listas
          .map(lista => 'desde ' + nombreDeMes(lista.desde) + (lista.desde > hoyMes ? ' (programada)' : ''))
          .join(', ')}</p>`
      : ''
  }`;
}
/* cambia solo el texto del botón de guardar (sin redibujar, para no perder lo escrito) */
export function actualizarBotonCanchas() {
  const boton = $('#caSave');
  if (boton) boton.textContent = textoBotonCanchas();
}
/* vuelve a dibujar la tarjeta Canchas y porcentajes (por ejemplo, al cambiar de mes o después de guardar) */
export function redibujarCanchas() {
  const tarjeta = $('#caCard');
  if (tarjeta) tarjeta.innerHTML = tarjetaCanchasHtml();
  actualizarGuardar();
}
/* agrega un tramo nuevo a una sede: arranca donde termina el último y llega hasta el cierre de la academia */
export function agregarTramoCancha(boton) {
  const bloque = boton.closest('.prs'),
    horaInicio = +estado.config.horaInicio || 7,
    horaFin = +estado.config.horaFin || 23,
    cierres = [...bloque.querySelectorAll('.tr-hasta')].map(selector => horaAMinutos(selector.value)),
    desde = cierres.length ? Math.min(Math.max(...cierres), horaFin * 60 - 30) : horaInicio * 60;
  bloque
    .querySelector('.rows')
    .insertAdjacentHTML(
      'beforeend',
      filaTramoCancha({ desde: minutosAHora(desde), hasta: minutosAHora(horaFin * 60), c: '' })
    );
}
/* lee la tarjeta Canchas y porcentajes y arma la lista del mes elegido: { lista, error } (error vacío = todo bien) */
export function leerCanchas() {
  const sedes = {},
    comisiones = {};
  for (const bloque of document.querySelectorAll('#caCard .prs')) {
    const tramos = [...bloque.querySelectorAll('.tramo')]
      .map(fila => ({
        desde: fila.querySelector('.tr-desde').value,
        hasta: fila.querySelector('.tr-hasta').value,
        c: fila.querySelector('.cc').value.trim() === '' ? null : Number(fila.querySelector('.cc').value)
      }))
      .sort((tramoA, tramoB) => horaAMinutos(tramoA.desde) - horaAMinutos(tramoB.desde));
    const error = validarTramosCancha(tramos);
    if (error) return { lista: null, error: `${sedePorId(bloque.dataset.s)?.nombre || 'Sede'}: ${error}` };
    if (tramos.length) sedes[bloque.dataset.s] = tramos;
    const casillero = bloque.querySelector('.ca-co');
    comisiones[bloque.dataset.s] = casillero.value.trim() === '' ? 0 : Number(casillero.value);
  }
  const casilleroAyudante = document.querySelector('#caCard .ca-ay'),
    ayudante = casilleroAyudante.value.trim() === '' ? 0 : Number(casilleroAyudante.value);
  if (![ayudante, ...Object.values(comisiones)].every(valor => Number.isInteger(valor) && valor >= 0 && valor <= 100))
    return { lista: null, error: 'Los porcentajes son números enteros entre 0 y 100' };
  return { lista: { desde: mesDeLasCanchas(), ayudante, comisiones, sedes }, error: '' };
}
/* fila de una categoría en Ajustes: nombre y paleta para elegir su color */
const filaCategoria = categoria =>
  `<div class="row cat"><span class="cn-n"><span class="cq"
  style="--c:${categoria.color}"></span>${categoria.nombre}</span><div
  class="pal" role="radiogroup" aria-label="Color de ${categoria.nombre}">${PALETA_COLORES.map(
    c => `<label class="sw-o"
  title="${c}"><input type="radio" name="cc-${categoria.id}" value="${c}"${
    c === categoria.color ? ' checked' : ''
  }><span
  style="--c:${c}"></span></label>`
  ).join('')}</div></div>`;

/* ---------- Los ocho temas ---------- */
/* orden, nombre e ícono de cada tema (el ícono es de js/iconos.js) */
const TEMAS = [
  { id: 'academia', nombre: 'Academia', icono: 'pelota' },
  { id: 'sedes', nombre: 'Sedes', icono: 'lugar' },
  { id: 'precios', nombre: 'Precios', icono: 'pago' },
  { id: 'cancelaciones', nombre: 'Cancelaciones', icono: 'aviso' },
  { id: 'comisiones', nombre: 'Comisiones', icono: 'membresia' },
  { id: 'categorias', nombre: 'Categorías', icono: 'paleta' },
  { id: 'equipo', nombre: 'Equipo', icono: 'instructor' },
  { id: 'respaldo', nombre: 'Respaldo', icono: 'copiar' }
];
/* ¿pantalla de compu (900 px o más)? */
const esCompu = () => matchMedia('(min-width:900px)').matches;
/* ¿el navegador está sin conexión? */
const sinConexion = () => navigator.onLine === false;
/* el tema que se está mirando (en la compu, Academia mientras no se haya elegido otro) */
const temaVisible = () => (TEMAS.some(t => t.id === estado.temaAjustes) ? estado.temaAjustes : 'academia');
/* el nombre de un tema a partir de su id ('' si no existe) */
const nombreDeTema = id => TEMAS.find(t => t.id === id)?.nombre || '';
/* el resumen corto en gris de cada tema, en la lista */
function resumenDeTema(id) {
  const horaInicio = +estado.config.horaInicio || 7,
    horaFin = +estado.config.horaFin || 23;
  if (id === 'academia')
    return `${estado.config.academia || 'Sin nombre'}, de ${conDosDigitos(horaInicio)}:00 a ${conDosDigitos(
      horaFin
    )}:00`;
  if (id === 'sedes') {
    const canchas = listaSedes().reduce((suma, sede) => suma + canchasDeSede(sede.id), 0);
    return `${pluralizar(listaSedes().length, 'sede', 'sedes')}, ${pluralizar(canchas, 'cancha', 'canchas')}`;
  }
  if (id === 'precios') {
    const lista = listaDePrecios(mesDe(HOY));
    return lista ? 'Lista de ' + nombreDeMes(lista.desde) : 'Sin precios cargados';
  }
  if (id === 'cancelaciones') return textoReglaCancelacion(reglaCancelacion());
  if (id === 'comisiones') {
    if (estado.privadoError === 'reglas') return 'Falta publicar una regla de Firebase';
    const lista = listaDeCanchas(mesDe(HOY));
    return lista ? 'Lista de ' + nombreDeMes(lista.desde) : 'Sin cargar';
  }
  if (id === 'categorias') return '9 categorías con color';
  if (id === 'equipo') return pluralizar(listaInstructores().length, 'instructor', 'instructores');
  return 'Copia de todos los datos';
}

/* ---------- Colores de la academia ---------- */
/* los colores que están guardados (los de CM si todavía no se eligieron) */
const coloresGuardados = () => ({
  acento: String(estado.config.acento || TEMA_CM.acento).toUpperCase(),
  secundario: String(estado.config.secundario || TEMA_CM.secundario).toUpperCase()
});
/* ¿es un color escrito como #RRGGBB? */
const esHex = texto => /^#[0-9a-f]{6}$/i.test(String(texto || '').trim());
let coloresAplicados = '';
/* escribe los colores en toda la app (y se acuerda de cuáles puso, para no repetir la cuenta) */
function aplicarColores(acento, secundario) {
  coloresAplicados = acento + '|' + secundario;
  aplicarTema(calcularTema(acento, secundario));
}
/* pone en la app los colores guardados en config/main. Con forzar repite aunque ya estén; mientras se editan colores
   en Ajustes no pisa la vista previa. */
export function aplicarTemaGuardado(forzar = false) {
  if (!forzar && estado.pestana === 'ajustes' && estado.cambiosSinGuardar) return;
  const { acento, secundario } = coloresGuardados();
  if (forzar || coloresAplicados !== acento + '|' + secundario) aplicarColores(acento, secundario);
}
/* lee los colores escritos en el tema Academia: { acento, secundario, valido, cambio }. cambio = distintos de los
   guardados (solo entonces se escriben en config/main). Sin esos campos en pantalla, no hay nada que guardar. */
export function leerColores() {
  const campoAcento = $('#aAcH'),
    campoSecundario = $('#aSeH'),
    guardados = coloresGuardados();
  if (!campoAcento || !campoSecundario) return { ...guardados, valido: true, cambio: false };
  const acento = campoAcento.value.trim().toUpperCase(),
    secundario = campoSecundario.value.trim().toUpperCase(),
    valido = esHex(acento) && esHex(secundario);
  return {
    acento,
    secundario,
    valido,
    cambio: valido && (acento !== guardados.acento || secundario !== guardados.secundario)
  };
}
/* avisos si algún color se lee mal ('' si están bien) */
function avisoDeColores(acento, secundario) {
  const tema = calcularTema(acento, secundario),
    avisos = [];
  if (contraste(acento, '#1A1C18') < 3)
    avisos.push('Ese acento casi no se distingue del fondo oscuro. Probá uno más claro.');
  if (contraste(tema['--acento-texto'], '#0E0F0C') < 4.5)
    avisos.push('Escrito sobre el fondo oscuro, ese acento se lee mal. Probá uno más claro.');
  if (contraste(secundario, '#FFFFFF') < 2)
    avisos.push('Ese secundario es muy claro: los paneles se van a ver con poco contraste.');
  return avisos.join(' ');
}
/* mientras se escribe un color: marca los campos mal escritos, avisa si se lee mal y previsualiza toda la app */
function previsualizarColores() {
  const { acento, secundario, valido } = leerColores(),
    aviso = $('#ajColAviso');
  for (const [campo, valor] of [
    ['#aAcH', acento],
    ['#aSeH', secundario]
  ])
    $(campo)?.closest('.campo')?.classList.toggle('campo-error', !esHex(valor));
  let texto = valido ? avisoDeColores(acento, secundario) : 'Escribí cada color como #RRGGBB (por ejemplo #C1F802).';
  if (aviso) {
    aviso.textContent = texto;
    aviso.hidden = !texto;
  }
  if (valido) aplicarColores(acento, secundario);
}
/* escribe un par de colores en los cuatro campos y previsualiza */
function ponerColores(acento, secundario) {
  for (const [selector, valor] of [
    ['#aAc', acento],
    ['#aAcH', acento],
    ['#aSe', secundario],
    ['#aSeH', secundario]
  ]) {
    const campo = $(selector);
    if (campo) campo.value = valor;
  }
  previsualizarColores();
}
/* "Combinaciones listas": elige una de las 4 academias de ejemplo */
export function elegirCombinacion(boton) {
  const combinacion = TEMAS_DE_PRUEBA[+boton.dataset.i];
  if (!combinacion) return;
  ponerColores(combinacion.acento, combinacion.secundario);
  hayCambios();
}
/* "Deshacer los colores": vuelve a los guardados */
export function deshacerColores() {
  const { acento, secundario } = coloresGuardados();
  ponerColores(acento, secundario);
}

/* ---------- Los paneles de cada tema ---------- */
/* tema Academia: nombre, horario, instructor vinculado y logo y colores con su vista previa */
function panelAcademia() {
  const horaInicio = +estado.config.horaInicio || 7,
    horaFin = +estado.config.horaFin || 23,
    { acento, secundario } = coloresGuardados(),
    iniciales = inicialesDe(estado.config.academia || '');
  const combinaciones = TEMAS_DE_PRUEBA.map(
    (tema, i) => `<button type="button" class="aj-combo" data-a="combo" data-i="${i}"><span class="aj-par"><i
  style="--c:${tema.acento}"></i><i style="--c:${tema.secundario}"></i></span>${escaparHtml(tema.nombre)}</button>`
  ).join('');
  const campoColor = (id, etiqueta, valor) =>
    `<div class="campo"><span class="et">${etiqueta}</span><span class="aj-color"><input type="color" id="${id}"
  value="${valor.toLowerCase()}" aria-label="${etiqueta}, elegir color"><input id="${id}H" class="aj-hex"
  value="${valor}" maxlength="7" spellcheck="false" autocomplete="off"
  aria-label="${etiqueta}, código del color"></span></div>`;
  return `<div class="fg"><label class="w">Nombre<input id="aN"
  value="${escaparHtml(estado.config.academia || '')}"></label><div class="campo"><span class="et">Primera
  clase</span>${conPasos(
    `<select id="aI" aria-label="Primera clase">${opcionesHora(horaInicio, 5, 14)}</select>`,
    'hora de inicio'
  )}</div><div class="campo"><span class="et">La última termina</span>${conPasos(
    `<select id="aF" aria-label="La última termina">${opcionesHora(horaFin, 15, 24)}</select>`,
    'hora de cierre'
  )}</div><label class="w">Academia vinculada a<select id="aV">${opcionHtml(
    '',
    'Ninguno',
    estado.config.academiaInst || ''
  )}${listaInstructores()
    .map(([id, a]) => opcionHtml(id, a.nombre || 'Instructor', estado.config.academiaInst || ''))
    .join('')}</select></label><p class="w ayuda">Solo las clases de este instructor pueden tener
  ayudante.</p></div><div class="aj-colores"><h3>Logo y colores</h3><div class="aj-logo"><span class="aj-bola"
  id="ajBola">${iniciales ? escaparHtml(iniciales) : icono('pelota', 28)}</span><p class="ayuda">Las letras del círculo
  salen solas del nombre de la academia.</p></div><p class="et">Combinaciones listas</p><div
  class="aj-combos">${combinaciones}</div><div class="fg">${campoColor('aAc', 'Acento', acento)}${campoColor(
    'aSe',
    'Secundario',
    secundario
  )}</div><p class="aj-aviso" id="ajColAviso" role="status" hidden></p><div class="acts"><button type="button"
  class="ghost sm" data-a="deshacerColores">Deshacer los colores</button></div></div><div class="aj-muestra hueso"
  id="ajMuestra" aria-label="Así va a quedar"><p class="et">Así va a quedar</p><div class="aj-mini"><span
  class="aj-bola chica">${iniciales ? escaparHtml(iniciales) : icono('pelota', 20)}</span><b
  class="aj-mini-nombre">${escaparHtml(estado.config.academia || 'Tu academia')}</b></div><div
  class="aj-mini-fila"><span class="aj-mini-boton">Nueva clase</span><span class="aj-mini-pildora">Con lugar</span><span
  class="aj-mini-pildora fuerte">Hoy 3 clases</span></div></div><div class="acts"><button class="pri aj-guardar"
  data-a="saveAcad">Guardar</button></div>`;
}
/* tema Sedes: nombre, canchas y color de cada sede */
const panelSedes = () =>
  `<p class="muted">La cantidad de canchas limita cuántos turnos pueden coincidir a la misma hora en esa sede,
  sumando todos los instructores. Vacío: sin límite.</p><div class="rows"
  id="sR">${listaSedes().map(filaSede).join('')}</div><div class="acts"><button type="button" class="ghost"
  data-a="addSede">+ Agregar sede</button><button class="pri aj-guardar"
  data-a="saveSedes">Guardar sedes</button></div>`;
/* "Así lo ve el alumno": con la regla guardada, hasta cuándo puede avisar de una clase dentro de 3 días a las 18:00 */
function ejemploCancelacion() {
  const fecha = formatearFecha(sumarDias(parsearFecha(HOY), 3)),
    limite = new Date(limiteCancelacion(fecha, '18:00'));
  return `<div class="aj-ejemplo"><p class="et">Así lo ve el alumno</p><p>Para una clase del ${fechaLarga(fecha)} a las
  18:00, puede avisar que falta hasta el ${fechaLarga(formatearFecha(limite))} a las ${conDosDigitos(
    limite.getHours()
  )}:${conDosDigitos(limite.getMinutes())}. Después, el botón "Avisar que falto" queda tachado y, al tocarlo, explica
  por qué y muestra la política.</p></div>`;
}
/* tema Cancelaciones: el plazo para avisar y el texto de la política */
function panelCancelaciones() {
  const regla = reglaCancelacion(),
    opciones = [
      ...[12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22].map(x => 'd' + x),
      ...[2, 3, 4, 6, 8, 12, 24, 48].map(x => 'h' + x),
      '0'
    ];
  if (!opciones.includes(regla)) opciones.push(regla);
  return `<p class="muted">En "Mis horarios", el alumno puede tocar "Avisar que falto" hasta este plazo. Después el
  botón queda tachado y, al tocarlo, explica por qué y muestra la política. Vos y los instructores pueden marcar la
  falta siempre.</p><div class="fg"><label class="w">Plazo para avisar<select id="cH">${opciones
    .map(v => opcionHtml(v, textoReglaCancelacion(v), regla))
    .join('')}</select></label><label class="w">Política de cancelaciones<textarea id="cP"
  rows="5">${escaparHtml(textoPolitica())}</textarea></label></div><p class="muted">Si borrás todo el texto, vuelve el
  de ejemplo.</p>${ejemploCancelacion()}<div class="acts"><button class="pri aj-guardar"
  data-a="saveCanc">Guardar</button></div>`;
}
/* tema Categorías: el color de cada una y cómo cuentan las damas */
const panelCategorias = () =>
  `<p class="muted">Son fijas, de Inicial a 1ra. Para el nivel del turno, las damas cuentan una categoría más abajo:
  una 5.ª como 6.ª, con tope en Inicial. Elegí el color de cada una.</p><div class="rows"
  id="kR">${listaCategorias().map(filaCategoria).join('')}</div><div class="acts"><button class="pri aj-guardar"
  data-a="saveCats">Guardar colores</button></div>`;
/* tema Respaldo: descargar una copia o importar una guardada */
const panelRespaldo = () =>
  `<p class="muted">Descargá una copia de todo (con nombres de alumnos) o restaurá una copia guardada. Importar
  reemplaza los datos con el mismo nombre.</p><div class="acts"><button class="ghost"
  data-a="exportar">Descargar una copia</button><label class="file">${
    estado.confirmarImportacion
      ? 'Elegido: ' + escaparHtml(estado.confirmarImportacion.name)
      : 'Elegir archivo para importar'
  }<input type="file" id="impF" accept=".json,application/json"></label>${
    estado.confirmarImportacion ? '<button class="dang" data-a="importar">Importar y reemplazar</button>' : ''
  }</div>`;
/* el contenido del tema abierto (los de Precios, Comisiones y Equipo llevan el id que usan sus acciones) */
function panelDeTema(id) {
  if (id === 'academia') return panelAcademia();
  if (id === 'sedes') return panelSedes();
  if (id === 'precios') return `<div id="prCard">${tarjetaPreciosHtml()}</div>`;
  if (id === 'cancelaciones') return panelCancelaciones();
  if (id === 'comisiones') return `<div id="caCard">${tarjetaCanchasHtml()}</div>`;
  if (id === 'categorias') return panelCategorias();
  if (id === 'equipo') return `<div id="instCard">${fichaInstructorHtml()}</div>`;
  return panelRespaldo();
}

/* ---------- Guardar, cambios sin guardar y avisos ---------- */
/* apaga los botones de guardar si no hay cambios o no hay conexión, y dice por qué */
export function actualizarGuardar() {
  const sinRed = sinConexion();
  document.querySelectorAll('#main .aj-guardar').forEach(boton => {
    const sinRegla = boton.id === 'caSave' && estado.privadoError === 'reglas';
    boton.disabled = !estado.cambiosSinGuardar || sinRed || sinRegla;
  });
  const aviso = $('#ajHint');
  if (aviso)
    aviso.textContent = sinRed
      ? 'Sin conexión: para guardar, conectate.'
      : estado.cambiosSinGuardar
        ? 'Hay cambios sin guardar.'
        : 'Sin cambios';
}
/* marca que hay algo sin guardar y prende los botones de guardar */
export function hayCambios() {
  estado.cambiosSinGuardar = true;
  actualizarGuardar();
}
/* tira lo que se escribió sin guardar y vuelve a los colores guardados */
function descartarCambios() {
  estado.cambiosSinGuardar = false;
  estado.instructorEnEdicion = null;
  estado.borradorInstructor = null;
  estado.franjaEnEdicion = null;
  estado.franjaCopiando = null;
  estado.instructorPorBorrar = null;
  estado.confirmarPrecios = false;
  estado.confirmarCanchas = false;
  aplicarTemaGuardado(true);
}
/* aprieta el botón de guardar del tema abierto y espera a que termine; true si se guardó */
async function guardarAhora() {
  const boton = document.querySelector('#main .aj-guardar:not([disabled])');
  if (!boton) return false;
  boton.click();
  for (let i = 0; i < 25; i++) {
    if (estado.confirmarPrecios || estado.confirmarCanchas) return false;
    if (!estado.cambiosSinGuardar) return true;
    await new Promise(seguir => setTimeout(seguir, 100));
  }
  return !estado.cambiosSinGuardar;
}
/* "¿Guardar los cambios?": Guardar, Descartar o Seguir editando; si se guarda o descarta, sigue con "continuar" */
function preguntarCambios(continuar) {
  let ventana = $('#ajPregunta');
  if (!ventana) {
    ventana = document.createElement('dialog');
    ventana.id = 'ajPregunta';
    document.body.appendChild(ventana);
  }
  ventana.innerHTML = `<h2>¿Guardar los cambios?</h2><p>Cambiaste algo en ${escaparHtml(
    nombreDeTema(temaVisible())
  )} y todavía no se guardó.</p><div class="acts"><button type="button" class="pri"
  data-q="guardar">Guardar</button><button type="button" class="dang"
  data-q="descartar">Descartar</button><button type="button" class="ghost"
  data-q="seguir">Seguir editando</button></div>`;
  ventana.onclick = async e => {
    const respuesta = e.target.closest('[data-q]')?.dataset.q;
    if (!respuesta) return;
    ventana.close();
    if (respuesta === 'descartar') {
      descartarCambios();
      continuar();
    } else if (respuesta === 'guardar' && (await guardarAhora())) continuar();
  };
  ventana.showModal();
}
/* abre un tema (si hay cambios sin guardar, primero pregunta) */
export function abrirTema(id) {
  if (!TEMAS.some(t => t.id === id)) return;
  if (estado.cambiosSinGuardar) {
    preguntarCambios(() => abrirTema(id));
    return;
  }
  estado.temaAjustes = id;
  estado.ajustesAbierto = true;
  descartarCambios();
  dibujarAjustes();
  if (!esCompu()) scrollTo(0, 0);
}
/* "Volver" a la lista de temas (celular) */
export function volverALista() {
  if (estado.cambiosSinGuardar) {
    preguntarCambios(volverALista);
    return;
  }
  estado.ajustesAbierto = false;
  descartarCambios();
  dibujarAjustes();
  scrollTo(0, 0);
}
/* los botones − y + de un campo: mueve el <select> a la opción de al lado o suma/resta 1 al número */
export function pasoDeCampo(boton) {
  const control = boton.closest('.stp')?.querySelector('select, input'),
    paso = +boton.dataset.d;
  if (!control) return;
  if (control.tagName === 'SELECT') {
    const posicion = Math.max(0, Math.min(control.options.length - 1, control.selectedIndex + paso));
    if (posicion === control.selectedIndex) return;
    control.selectedIndex = posicion;
  } else {
    const minimo = control.min === '' ? -Infinity : +control.min,
      maximo = control.max === '' ? Infinity : +control.max,
      valor = Math.max(minimo, Math.min(maximo, (+control.value || 0) + paso));
    control.value = String(valor);
  }
  control.dispatchEvent(new Event('input', { bubbles: true }));
  control.dispatchEvent(new Event('change', { bubbles: true }));
}
/* escuchas que se arman una sola vez: vista previa de colores, sin conexión y salir de Ajustes con cambios */
export function iniciarAjustes() {
  document.addEventListener('input', e => {
    const id = e.target.id;
    if (id === 'aAc' || id === 'aSe') {
      $('#' + id + 'H').value = e.target.value.toUpperCase();
      previsualizarColores();
    } else if (id === 'aAcH' || id === 'aSeH') {
      const valor = e.target.value.trim();
      if (esHex(valor)) $('#' + id.slice(0, -1)).value = valor.toLowerCase();
      previsualizarColores();
    } else if (id === 'aN') {
      const iniciales = inicialesDe(e.target.value);
      document.querySelectorAll('#ajBola, #ajMuestra .aj-bola').forEach(bola => {
        bola.innerHTML = iniciales ? escaparHtml(iniciales) : icono('pelota', 28);
      });
      const nombre = $('#ajMuestra .aj-mini-nombre');
      if (nombre) nombre.textContent = e.target.value.trim() || 'Tu academia';
    }
  });
  addEventListener('online', actualizarGuardar);
  addEventListener('offline', actualizarGuardar);
  matchMedia('(min-width:900px)').addEventListener('change', () => {
    if (estado.pestana === 'ajustes' && !estado.cambiosSinGuardar) dibujarAjustes();
  });
  /* salir de Ajustes con cambios sin guardar (barra, menús): primero se pregunta */
  document.addEventListener(
    'click',
    e => {
      if (estado.pestana !== 'ajustes' || !estado.cambiosSinGuardar) return;
      const destino = e.target.closest('a[href^="#"], #menu [data-m], [data-tab]');
      if (!destino || destino.closest('#main') || destino.closest('dialog')) return;
      e.preventDefault();
      e.stopImmediatePropagation();
      preguntarCambios(() => destino.click());
    },
    true
  );
}
/* dibuja la pantalla Ajustes: la lista de temas y el panel del tema abierto */
export function dibujarAjustes() {
  estado.cambiosSinGuardar = false;
  const titulo = encabezadoSeccionHtml('Ajustes', {
    etiqueta: estado.rol === 'admin' ? 'Solo el dueño' : '',
    clase: 'aj-enc'
  });
  if (!estado.datosListos) {
    $('#main').innerHTML = avisosHtml() + titulo + cargandoHtml('lista');
    return;
  }
  aplicarTemaGuardado(true);
  const abierto = temaVisible();
  const lista = TEMAS.map(
    tema => `<button type="button" class="aj-tema${tema.id === abierto ? ' on' : ''}" data-a="tema"
  data-t="${tema.id}"${tema.id === abierto ? ' aria-current="true"' : ''}><span class="aj-ic">${icono(
    tema.icono,
    22
  )}</span><span class="aj-tx"><b>${tema.nombre}</b><span class="sub">${escaparHtml(
    resumenDeTema(tema.id)
  )}</span></span><span class="aj-ir">${icono('siguiente', 18)}</span></button>`
  ).join('');
  const panel = `<section class="aj-panel card" aria-labelledby="ajTitulo"><header class="aj-cab"><button type="button"
  class="ghost sm aj-volver" data-a="volver">${icono('siguiente', 18)}Volver</button><h2
  id="ajTitulo">${nombreDeTema(abierto)}</h2></header><div class="aj-cuerpo">${panelDeTema(
    abierto
  )}</div><p class="ayuda aj-hint" id="ajHint" role="status"></p></section>`;
  $('#main').innerHTML =
    avisosHtml() +
    titulo +
    `<div class="set aj${estado.ajustesAbierto ? ' con-panel' : ''}"><nav class="aj-lista"
  aria-label="Temas de Ajustes">${lista}</nav>${panel}</div>`;
  actualizarGuardar();
}
/* guarda en estado.pf lo escrito en la ficha de instructor abierta (todavía no va a Firestore) */
export function guardarBorradorInstructor() {
  const borrador = estado.borradorInstructor;
  if (!borrador) return;
  const valorDe = id => $(id)?.value;
  if (valorDe('#pN') != null) borrador.nombre = valorDe('#pN');
  if (valorDe('#pT') != null) borrador.tel = valorDe('#pT');
  if (valorDe('#pE') != null) borrador.em = valorDe('#pE');
}
/* abre la ficha de un instructor y arma su borrador (estado.pf) con sus datos */
export function abrirFichaInstructor(id) {
  const agenda = estado.agendas[id] || {};
  estado.instructorEnEdicion = id;
  estado.borradorInstructor = {
    id,
    nombre: agenda.nombre || '',
    tel: agenda.telefono || '',
    em: correoDeInstructor(id),
    fr: copiaProfunda(agenda.franjas || [])
  };
  estado.franjaEnEdicion = null;
  estado.franjaCopiando = null;
  estado.instructorPorBorrar = null;
}
/* vuelve a dibujar solo la ficha de instructor abierta, sin perder lo escrito */
export function redibujarFichaInstructor() {
  guardarBorradorInstructor();
  const tarjeta = $('#instCard');
  if (tarjeta) tarjeta.innerHTML = fichaInstructorHtml();
  actualizarGuardar();
}
/* HTML del acordeón de instructores: cada uno con su ficha abierta o cerrada */
function fichaInstructorHtml() {
  const rows = listaInstructores()
    .map(([id, a]) => {
      const open = estado.instructorEnEdicion === id && estado.borradorInstructor,
        correo = correoDeInstructor(id);
      return `<li class="irow${open ? ' open' : ''}"><button type="button" class="ihead" data-a="toggleInst"
      data-id="${escaparHtml(id)}" aria-expanded="${!!open}"><span class="avatar">${escaparHtml(
        inicialesDe(a.nombre) || '?'
      )}</span><span
      class="in"><b>${escaparHtml(a.nombre || 'Instructor')}</b><span class="sub">${pluralizar(
        Object.values(a.clases || {}).filter(c => !c.movidaDe && (!c.hasta || c.hasta >= HOY)).length,
        'clase',
        'clases'
      )}, ${pluralizar((a.franjas || []).length, 'franja', 'franjas')}, ${
        correo ? escaparHtml(correo) : 'sin cuenta asociada'
      }</span></span><span class="aj-rol">${
        correo && esAdmin(correo) ? 'Editor' : 'Instructor'
      }</span><span class="chev"
      aria-hidden="true">${icono(open ? 'menos' : 'mas', 18)}</span></button>${
        open ? cuerpoFichaInstructor(id) : ''
      }</li>`;
    })
    .join('');
  return (
    `<p class="muted">Tocá a alguien para editar sus datos y sus horarios. Para sumar a alguien, agregalo acá con su ` +
    `correo de Google. Cada horario dice en qué sede puede dar clase; el color identifica la sede.</p>${
      estado.rol === 'admin' && estado.correo && !estado.staff[estado.correo]
        ? `<p class="note">Si también das clases, poné tu correo ` +
          `(${escaparHtml(estado.correo)}) en tu ficha de instructor. Así vas a poder ver la app como la ve un ` +
          `instructor.</p>`
        : ''
    }${rows ? `<ul class="acc">${rows}</ul>` : '<p class="muted">Todavía no hay instructores.</p>'}<div
  class="acts"><button class="ghost" data-a="newInst">+ Agregar instructor</button></div>`
  );
}
/* HTML de adentro de la ficha abierta: nombre, teléfono, correo y franjas por día */
function cuerpoFichaInstructor(id) {
  const borrador = estado.borradorInstructor,
    horaInicio = +estado.config.horaInicio || 7,
    horaFin = +estado.config.horaFin || 23,
    edicion = estado.franjaEnEdicion;
  const days = DIAS_LARGOS.map((n, d) => {
    const has = borrador.fr.some(z => +z.dia === d);
    let html = `<div class="frd"><b>${DIAS_CORTOS[d]}</b><div class="frl">${
      fichasDeFranjas(borrador.fr, d, true) || '<span class="sub">Sin horario</span>'
    }</div><div class="fra"><button type="button" class="ic" data-a="frAdd"
    data-d="${d}" aria-label="Agregar franja el ${n.toLowerCase()}">${icono('mas', 20)}</button>${
      has
        ? `<button type="button"
    class="linkb" data-a="frCopy" data-d="${d}">Copiar a…</button>`
        : ''
    }</div></div>`;
    if (edicion && edicion.dia === d) {
      const franja = edicion.z;
      html += `<div class="fre"><div class="fg3"><label>Desde<select id="feA">${opcionesMediaHora(
        franja.desde,
        horaInicio,
        horaFin - 1
      )}</select></label><label>Hasta<select id="feB">${opcionesMediaHora(
        franja.hasta,
        horaInicio + 1,
        horaFin
      )}</select></label><label>Sede<select id="feS">${opcionHtml('', 'Cualquier sede', franja.sede)}${listaSedes()
        .map(x => opcionHtml(x.id, x.nombre, franja.sede))
        .join('')}</select></label></div>${edicion.err ? `<p class="warn">${escaparHtml(edicion.err)}</p>` : ''}<div
        class="acts"><button
        type="button" class="pri sm" data-a="frOk">Listo</button>${
          edicion.i != null ? '<button type="button" class="dang sm" data-a="frDel">Quitar</button>' : ''
        }<button type="button"
        class="linkb" data-a="frCancel">Cancelar</button></div></div>`;
    }
    if (estado.franjaCopiando === d)
      html +=
        `<div class="fre"><span class="sub">Copiar los horarios del ${n.toLowerCase()} a (reemplaza los de esos ` +
        `días):</span><div class="aus">${DIAS_LARGOS.map((m, k) =>
          k === d
            ? ''
            : `<label><input type="checkbox"
      name="frcp" value="${k}"> ${m}</label>`
        ).join('')}</div><div class="acts"><button type="button" class="pri sm"
      data-a="frCopyOk">Copiar</button><button type="button" class="linkb"
      data-a="frCancel">Cancelar</button></div></div>`;
    return html;
  }).join('');
  return (
    `<div class="ibody">
  <div class="fg"><label>Nombre visible<input id="pN"
  value="${escaparHtml(borrador.nombre)}"></label><label>WhatsApp ` +
    `(con ` +
    `código de país)<input id="pT" inputmode="tel" value="${escaparHtml(borrador.tel)}"
    placeholder="54 9 343 123 4567"></label>
  <label class="w">Correo de Google con el que ingresa<input id="pE" type="email" value="${escaparHtml(borrador.em)}"
  placeholder="nombre@gmail.com" autocomplete="off"></label></div>
  <h3>Cuándo da clases</h3><div class="frw">${days}</div>
  ${estado.cambiosSinGuardar ? '<p class="sub">Hay cambios sin guardar.</p>' : ''}
  <div class="acts"><button type="button" class="dang" data-a="delInst" data-id="${escaparHtml(id)}">${
    estado.instructorPorBorrar === id ? '¿Seguro? Borra sus clases' : 'Quitar del equipo'
  }</button><span class="sp"></span><button type="button"
  class="ghost" data-a="toggleInst" data-id="${escaparHtml(id)}">Cerrar</button><button type="button"
  class="pri aj-guardar" data-a="savePerfil">Guardar cambios</button></div></div>`
  );
}
/* descarga un respaldo en JSON con configuración, instructores, agendas y alumnos */
export function exportar() {
  const data = {
    config: { main: estado.config },
    instructores: estado.instructores,
    agendas: {},
    staff: {},
    alumnos: estado.alumnos
  };
  /* 1.5.0: los % y costos de cancha (privado/main) van en el respaldo solo si hay datos */
  if (Object.keys(estado.privado || {}).length) data.privado = { main: estado.privado };
  for (const id in estado.instructores) {
    data.agendas[id] = { clases: estado.agendas[id]?.clases || {}, exc: estado.agendas[id]?.exc || {} };
    /* las cuotas congeladas (cobros) también van en el respaldo; si no hay, no se agrega el campo */
    if (Object.keys(estado.agendas[id]?.cobros || {}).length) data.agendas[id].cobros = estado.agendas[id].cobros;
    /* las marcas de pago de canchas (1.5.0, C3) también; si no hay, no se agrega el campo */
    if (Object.keys(estado.agendas[id]?.pagoCanchas || {}).length)
      data.agendas[id].pagoCanchas = estado.agendas[id].pagoCanchas;
    /* las marcas "Pagado al ayudante" y "Comisión pagada" (1.5.0, C4); si no hay, no se agregan */
    if (Object.keys(estado.agendas[id]?.pagoAyudante || {}).length)
      data.agendas[id].pagoAyudante = estado.agendas[id].pagoAyudante;
    if (Object.keys(estado.agendas[id]?.pagoComision || {}).length)
      data.agendas[id].pagoComision = estado.agendas[id].pagoComision;
  }
  for (const [correo, idInstructor] of Object.entries(estado.staff)) data.staff[correo] = { instId: idInstructor };
  const url = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }));
  const enlace = document.createElement('a');
  enlace.href = url;
  enlace.download = `respaldo-agenda-${HOY}.json`;
  document.body.appendChild(enlace);
  enlace.click();
  enlace.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}
/* restaura un respaldo JSON (ya confirmado) escribiendo sus datos en Firestore */
export async function importar() {
  const respaldo = estado.confirmarImportacion?.data;
  estado.confirmarImportacion = null;
  if (!respaldo) {
    dibujarAjustes();
    return;
  }
  const ops = [];
  if (respaldo.config?.main) ops.push(b => b.set(referencia('config', 'main'), copiaProfunda(respaldo.config.main)));
  for (const [id, datos] of Object.entries(respaldo.alumnos || {}))
    if (esIdDeAlumno(id) && datos?.nombre) ops.push(b => escribirAlumno(b, id, datos));
  for (const [id, datos] of Object.entries(respaldo.instructores || {}))
    ops.push(b =>
      b.set(
        referencia('instructores', id),
        copiaProfunda({
          nombre: datos.nombre || 'Instructor',
          telefono: datos.telefono || '',
          franjas: datos.franjas || []
        })
      )
    );
  for (const id of Object.keys(respaldo.instructores || {}))
    ops.push(b => escribirAgenda(b, id, respaldo.agendas?.[id] || {}));
  for (const [correo, vinculo] of Object.entries(respaldo.staff || {}))
    ops.push(b => b.set(referencia('staff', correo.toLowerCase()), { instId: String(vinculo.instId || '') }));
  try {
    for (let desde = 0; desde < ops.length; desde += 150)
      await guardarLote(b => ops.slice(desde, desde + 150).forEach(f => f(b)));
  } catch (e) {
    dibujarAjustes();
    return;
  }
  /* privado/main va aparte, al final: si el respaldo no lo trae (respaldo viejo) no se toca lo que hay; si falta
     publicar la regla de Firebase, el resto de los datos ya quedó importado */
  if (respaldo.privado?.main) {
    try {
      await guardarLote(b => b.set(referencia('privado', 'main'), copiaProfunda(respaldo.privado.main)));
    } catch (e) {
      dibujarAjustes();
      return;
    }
  }
  mostrarAviso('Datos importados');
  dibujarAjustes();
}
