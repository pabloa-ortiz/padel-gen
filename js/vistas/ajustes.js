/* Vista Ajustes (etapa 5c, solo Editor): academia, cancelaciones, sedes (con canchas), colores de categorías,
   instructores con sus franjas y respaldo (descargar / importar).
   Qué exporta: dibujarAjustes (arma la pantalla en #main), filaSede (una fila de sede, la usa "+ Agregar sede"),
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
  pluralizar
} from '../util.js?v=1.3.0';
import { estado } from '../estado.js?v=1.3.0';
import {
  esIdDeAlumno,
  listaSedes,
  listaCategorias,
  canchasDeSede,
  reglaCancelacion,
  textoReglaCancelacion,
  textoPolitica,
  minutosAHora
} from '../reglas.js?v=1.3.0';
import { referencia, escribirAlumno, escribirAgenda, guardarLote } from '../firebase.js?v=1.3.0';
import {
  HOY,
  mostrarAviso,
  avisosHtml,
  encabezadoPaginaHtml,
  fichasDeFranjas,
  listaInstructores
} from '../comunes.js?v=1.3.0';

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
  id="aF">${opcionesHora(horaFin, 15, 24)}</select></label></div><div class="acts"><button class="pri"
  data-a="saveAcad">Guardar</button></div></section>`;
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
    encabezadoPaginaHtml('Ajustes', 'Configuración general, sedes, categorías e instructores.') +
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
  for (const id in estado.instructores)
    data.agendas[id] = { clases: estado.agendas[id]?.clases || {}, exc: estado.agendas[id]?.exc || {} };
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
    mostrarAviso('Datos importados');
  } catch (e) {}
  dibujarAjustes();
}
