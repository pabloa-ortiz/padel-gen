/* Vista Ajustes (etapa 5c, solo Editor): academia, cancelaciones, sedes (con canchas), precios (1.4.0), colores de
   categorías, instructores con sus franjas y respaldo (descargar / importar).
   Qué exporta: dibujarAjustes (arma la pantalla en #main), filaSede (una fila de sede, la usa "+ Agregar sede"),
   los de la tarjeta Precios (redibujarPrecios, agregarTramo, leerPrecios, actualizarTotalesTramo,
   actualizarBotonPrecios), los de la tarjeta Canchas y porcentajes (redibujarCanchas, agregarTramoCancha, leerCanchas,
   actualizarBotonCanchas; 1.5.0),
   correoDeInstructor (correo de Google de un instructor),
   guardarBorradorInstructor / abrirFichaInstructor / redibujarFichaInstructor (la ficha de instructor abierta: guardar
   lo escrito, abrirla, redibujarla), exportar (descargar respaldo) e importar (restaurar respaldo, escribe en
   Firebase).
   Usa: js/estado.js (estado), js/util.js, js/reglas.js, js/firebase.js (guardarLote, referencia, escribirAlumno,
   escribirAgenda) y js/comunes.js (HOY, mostrarAviso, avisosHtml, encabezadoPaginaHtml, fichasDeFranjas,
   listaInstructores).
   Lo llama: dibujar() en index.html cuando la pestaña es "ajustes"; los clics (guardarConfiguracion, saveSedes, frAdd,
   savePerfil, importar…) siguen en index.html y usan estas funciones. */
import {
  $,
  escaparHtml,
  DIAS_CORTOS,
  DIAS_LARGOS,
  conDosDigitos,
  copiaProfunda,
  opcionHtml,
  pluralizar,
  nombreDeMes,
  sumarMeses,
  formatearPrecio
} from '../util.js?v=1.4.1';
import { estado } from '../estado.js?v=1.4.1';
import {
  esIdDeAlumno,
  listaSedes,
  listaCategorias,
  canchasDeSede,
  reglaCancelacion,
  textoReglaCancelacion,
  textoPolitica,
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
} from '../reglas.js?v=1.4.1';
import { referencia, escribirAlumno, escribirAgenda, guardarLote } from '../firebase.js?v=1.4.1';
import {
  HOY,
  mostrarAviso,
  avisosHtml,
  encabezadoPaginaHtml,
  fichasDeFranjas,
  listaInstructores
} from '../comunes.js?v=1.4.1';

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
/* fila de una sede en Ajustes: nombre, canchas y botón de quitar */
export const filaSede = sede =>
  `<div class="row sede" data-id="${escaparHtml(sede.id || '')}"><input class="sn"
  value="${escaparHtml(sede.nombre || '')}"
  placeholder="Nombre de la sede" aria-label="Nombre de la sede"><input class="sc" type="number" min="0" max="50"
  inputmode="numeric" value="${sede.id ? canchasDeSede(sede.id) || '' : ''}" placeholder="Canchas"
  aria-label="Cantidad de canchas"><button type="button" class="ic" data-a="rmRow"
  aria-label="Quitar">×</button></div>`;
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
    .join(' · ');
/* una fila de precios de una sede: desde, hasta y el precio POR PERSONA con 1, 2, 3 y 4 alumnos, más su total */
const filaTramo = tramo => {
  const horaInicio = +estado.config.horaInicio || 7,
    horaFin = +estado.config.horaFin || 23,
    precios = [0, 1, 2, 3].map(i => (tramo.p || [])[i] ?? '');
  const primera = minutosAHora(horaInicio * 60),
    ultimaDesde = minutosAHora(horaFin * 60 - 30),
    ultima = minutosAHora(horaFin * 60);
  return `<div class="tramo"><div class="row pr"><label><span class="sub">Desde</span><select class="tr-desde"
  aria-label="Desde qué hora">${opcionesHoraTramo(tramo.desde, primera, ultimaDesde)}</select></label><label><span
  class="sub">Hasta</span><select class="tr-hasta" aria-label="Hasta qué hora">${opcionesHoraTramo(
    tramo.hasta,
    minutosAHora(horaInicio * 60 + 30),
    ultima
  )}</select></label>${precios
    .map(
      (precio, i) => `<label class="pc"><span class="sub">${i + 1 === 1 ? '1 alumno' : i + 1 + ' alumnos'}</span><input
  class="pp" type="number" min="0" step="1" inputmode="numeric" value="${escaparHtml(precio)}"
  aria-label="Precio por persona con ${i + 1 === 1 ? '1 alumno' : i + 1 + ' alumnos'}"></label>`
    )
    .join('')}<button type="button" class="ic" data-a="rmTramo" aria-label="Quitar tramo">×</button></div><p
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
    .map(opcion => opcionHtml(opcion, nombreDeMes(opcion) + (opcion === hoyMes ? ' · este mes' : ''), mes))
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
  return `<h2>Precios</h2><p class="muted">El precio que cargás es POR PERSONA y depende de cuántos alumnos van a la
  clase: la app lo multiplica por la cantidad. La clase pertenece al tramo en el que EMPIEZA. Los precios son iguales
  para todos los instructores y cambian solo por mes.</p><div class="fg"><label class="w">Lista para<select
  id="prM" data-pm>${opcionesMes}</select></label></div>${aviso}<div
  class="prl">${sedes}</div><div class="prd"><h3>Descuentos por membresía</h3><p class="muted">Según los turnos fijos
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
  type="button" class="pri" id="prSave" data-a="savePrecios">${textoBotonPrecios()}</button></div>${
    listas.length
      ? `<p class="sub">Listas: ${listas
          .map(lista => 'desde ' + nombreDeMes(lista.desde) + (lista.desde > hoyMes ? ' (programada)' : ''))
          .join(' · ')}</p>`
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
  aria-label="Desde qué hora">${opcionesHoraTramo(tramo.desde, primera, ultimaDesde)}</select></label><label><span
  class="sub">Hasta</span><select class="tr-hasta" aria-label="Hasta qué hora">${opcionesHoraTramo(
    tramo.hasta,
    minutosAHora(horaInicio * 60 + 30),
    ultima
  )}</select></label><label class="pc"><span class="sub">Costo por hora</span><input class="cc" type="number" min="0"
  step="1" inputmode="numeric" value="${escaparHtml(tramo.c ?? '')}"
  aria-label="Costo de la cancha por hora"></label><button type="button" class="ic" data-a="rmTramoCancha"
  aria-label="Quitar tramo">×</button></div></div>`;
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
    .map(opcion => opcionHtml(opcion, nombreDeMes(opcion) + (opcion === hoyMes ? ' · este mes' : ''), mes))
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
  return `<h2>Canchas y porcentajes</h2><p class="muted">Cuánto cuesta la hora de cancha y qué comisión
  de la academia hay en cada sede, y el % general del ayudante. Solo lo ves vos. La clase pertenece al tramo en el que
  EMPIEZA y los valores cambian solo por mes.</p><div class="fg"><label class="w">Lista para<select id="caM"
  data-cm>${opcionesMes}</select></label></div>${aviso}<div class="prl">${sedes}</div><div
  class="prd"><h3>Ayudante</h3><label>Porcentaje general<span class="pct"><input class="ca-ay" type="number" min="0"
  max="100" step="1" inputmode="numeric" value="${escaparHtml(base?.ayudante ?? '')}"
  aria-label="Ayudante"><b>%</b></span><span class="sub">del neto de la clase, después de la
  cancha</span></label></div><p class="warn" id="caErr" role="alert" hidden></p><div class="acts"><button
  type="button" class="pri" id="caSave" data-a="saveCanchas"${
    sinRegla ? ' disabled' : ''
  }>${textoBotonCanchas()}</button></div>${
    listas.length
      ? `<p class="sub">Listas: ${listas
          .map(lista => 'desde ' + nombreDeMes(lista.desde) + (lista.desde > hoyMes ? ' (programada)' : ''))
          .join(' · ')}</p>`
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
/* dibuja la pantalla Ajustes completa (academia, cancelaciones, sedes, categorías, instructores, respaldo) */
export function dibujarAjustes() {
  estado.cambiosSinGuardar = false;
  const horaInicio = +estado.config.horaInicio || 7,
    horaFin = +estado.config.horaFin || 23;
  let html = '';
  html += `<section class="card"><h2>Academia</h2><div class="fg"><label class="w">Nombre<input id="aN"
  value="${escaparHtml(estado.config.academia || '')}"></label><label>Primera clase<select
  id="aI">${opcionesHora(horaInicio, 5, 14)}</select></label><label>Termina a las<select
  id="aF">${opcionesHora(horaFin, 15, 24)}</select></label><label class="w">Academia vinculada a<select
  id="aV">${opcionHtml('', 'Ninguno', estado.config.academiaInst || '')}${listaInstructores()
    .map(([id, a]) => opcionHtml(id, a.nombre || 'Instructor', estado.config.academiaInst || ''))
    .join('')}</select></label><p class="w hint" style="margin:0">Solo las clases de este instructor pueden tener
  ayudante.</p></div><div class="acts"><button class="pri" data-a="saveAcad">Guardar</button></div></section>`;
  const regla = reglaCancelacion(),
    cOpts = [
      ...[12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22].map(x => 'd' + x),
      ...[2, 3, 4, 6, 8, 12, 24, 48].map(x => 'h' + x),
      '0'
    ];
  if (!cOpts.includes(regla)) cOpts.push(regla);
  html +=
    `<section class="card"><h2>Cancelaciones</h2><p class="muted">En "Mis horarios", el alumno puede tocar ` +
    `"Avisar ` +
    `que falto" hasta este plazo. Después el botón queda tachado y, al tocarlo, explica por qué y muestra la ` +
    `política. ` +
    `Vos y los instructores pueden marcar la falta siempre.</p><div class="fg"><label class="w">Plazo para avisar<select
  id="cH">${cOpts.map(v => opcionHtml(v, textoReglaCancelacion(v), regla)).join('')}</select></label><label
  class="w">Política de cancelaciones<textarea id="cP"
  rows="5">${escaparHtml(textoPolitica())}</textarea></label></div><p class="muted">Si borrás todo el texto, vuelve ` +
    `el ` +
    `de ejemplo.</p><div class="acts"><button class="pri" data-a="saveCanc">Guardar</button></div></section>`;
  html +=
    `<section class="card"><h2>Sedes</h2><p class="muted">La cantidad de canchas limita cuántos turnos pueden ` +
    `coincidir a la misma hora en esa sede, sumando todos los instructores. Vacío: sin límite.</p><div class="rows"
  id="sR">${listaSedes().map(filaSede).join('')}</div><div class="acts"><button type="button" class="ghost"
  data-a="addSede">+ Agregar sede</button><button class="pri"
  data-a="saveSedes">Guardar sedes</button></div></section>`;
  html += `<section class="card" id="prCard">${tarjetaPreciosHtml()}</section>`;
  html += `<section class="card" id="caCard">${tarjetaCanchasHtml()}</section>`;
  html +=
    `<section class="card"><h2>Categorías</h2><p class="muted">Son fijas, de Inicial a 1ra. Las damas cuentan una ` +
    `categoría más para el nivel del turno (dama 6ta = 7ma cab). Elegí el color de cada una.</p><div class="rows"
  id="kR">${listaCategorias().map(filaCategoria).join('')}</div><div class="acts"><button class="pri"
  data-a="saveCats">Guardar colores</button></div></section>`;
  html += `<section class="card inst-card" id="instCard">${fichaInstructorHtml()}</section>`;
  html +=
    `<section class="card"><h2>Respaldo</h2><p class="muted">Descargá una copia de todo (con nombres de alumnos) ` +
    `o ` +
    `restaurá una copia guardada. Importar reemplaza los datos con el mismo nombre.</p>
  <div class="acts"><button class="ghost" data-a="exportar">Descargar respaldo</button><label
  class="file">${
    estado.confirmarImportacion
      ? 'Elegido: ' + escaparHtml(estado.confirmarImportacion.name)
      : 'Elegir archivo para importar'
  }<input type="file" id="impF"
  accept=".json,application/json"></label>${
    estado.confirmarImportacion ? '<button class="dang" data-a="importar">Importar y ' + 'reemplazar</button>' : ''
  }</div></section>`;
  html +=
    `<section class="card"><h2>Roles</h2><p><b>Editor (vos):</b> sedes, categorías, horarios, instructores con ` +
    `sus ` +
    `franjas y la agenda de todos.</p><p><b>Instructor:</b> ingresa con el correo de Google que le asignes, maneja ` +
    `sus ` +
    `propias clases y la lista de alumnos.</p><p><b>Alumno:</b> no necesita cuenta. Busca su nombre para ver sus ` +
    `horarios, o mira los lugares disponibles.</p></section>`;
  $('#main').innerHTML =
    avisosHtml() +
    encabezadoPaginaHtml('Ajustes', 'Configuración general, sedes, precios, canchas, categorías e instructores.') +
    `<div class="set">${html}</div>`;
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
}
/* HTML del acordeón de instructores: cada uno con su ficha abierta o cerrada */
function fichaInstructorHtml() {
  const rows = listaInstructores()
    .map(([id, a]) => {
      const open = estado.instructorEnEdicion === id && estado.borradorInstructor,
        correo = correoDeInstructor(id);
      return `<li class="irow${open ? ' open' : ''}"><button type="button" class="ihead" data-a="toggleInst"
      data-id="${escaparHtml(id)}" aria-expanded="${!!open}"><span
      class="in"><b>${escaparHtml(a.nombre || 'Instructor')}</b><span class="sub">${pluralizar(
        Object.keys(a.clases || {}).length,
        'clase',
        'clases'
      )} · ${pluralizar((a.franjas || []).length, 'franja', 'franjas')} · ${
        correo ? escaparHtml(correo) : 'sin cuenta asociada'
      }</span></span><span class="chev"
      aria-hidden="true">${open ? '−' : '+'}</span></button>${open ? cuerpoFichaInstructor(id) : ''}</li>`;
    })
    .join('');
  return (
    `<h2>Instructores</h2><p class="muted">Tocá un instructor para editar sus datos y sus horarios. Cada franja ` +
    `dice en qué sede puede dar clase; el color identifica la sede.</p>${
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
    data-d="${d}" aria-label="Agregar franja el ${n.toLowerCase()}">+</button>${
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
  <h3>Horarios</h3><div class="frw">${days}</div>
  ${estado.cambiosSinGuardar ? '<p class="sub">Hay cambios sin guardar.</p>' : ''}
  <div class="acts"><button type="button" class="dang" data-a="delInst" data-id="${escaparHtml(id)}">${
    estado.instructorPorBorrar === id ? '¿Seguro? Borra sus clases' : 'Eliminar instructor'
  }</button><span class="sp"></span><button type="button"
  class="ghost" data-a="toggleInst" data-id="${escaparHtml(id)}">Cerrar</button><button type="button" class="pri"
  data-a="savePerfil">Guardar cambios</button></div></div>`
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
