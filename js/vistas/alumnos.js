/* ============================================================================
   js/vistas/alumnos.js — la pantalla Alumnos de Padel Gen 2.0 (C4, ficha 5.4 del lienzo).

   Qué hace: dibuja la lista de alumnos (buscador, "Mis alumnos / Academia", filtros en píldoras con cantidades,
   "Ordenar por"), el aviso de datos sin cargar con "Completar →" (la tarjeta paso a paso), la ventana de alta y
   edición, y abre la ficha de un alumno (js/vistas/ficha-alumno.js). En el celular, la ficha y el formulario ocupan la
   pantalla (la ficha con "Volver", el formulario como hoja que sube); en la compu, la ficha queda a la derecha de la
   lista y el formulario es una ventana.
   Qué exporta: dibujarAlumnos (arma la pantalla en #main), rellenarTablaAlumnos (rellena solo los filtros y la lista,
   sin redibujar todo), dibujarFichaAlumno (la ficha), iniciarAlumnos (escuchas que se arman una sola vez),
   las acciones de la pantalla (abrirFichaAlumno, cerrarFichaAlumno, nuevoAlumno, crearAlumnoDesdeOtra (la misma ventana
   de alta, abierta encima de otra: la usa Nueva clase), verRepetido, editarAlumno, guardarAlumno,
   cerrarFormulario, responderPregunta, eliminarAlumno, cambiarAmbito, alternarFaltantes, quitarFiltros,
   invertirOrden), idsDeMisAlumnos (los alumnos con turno o clase este mes con el instructor del usuario),
   colaDeCompletar y validarTarjetaCompletar (cola y botón de "Completar datos"), tieneDatosFaltantes, clasesPorAlumno,
   categoriasPorMigrar / objetivosSugeridos / alumnosSinApellido (avisos de migración) y crearFichasFaltantes (crear
   fichas de los nombres sueltos), actualizarFormularioPago (enciende o apaga el "Desde" de la membresía).
   La membresía (1.4.0): "Pago" en el formulario, línea de pago en la ficha, "M" en la lista y filtro "Pago".
   Usa: js/estado.js (estado), js/util.js, js/reglas.js (categoriaPorId, GENEROS, OBJETIVOS, membresías…),
   js/firebase.js (guardarLote, escribirAlumno, escribirAgenda), js/estados.js (cargandoHtml, vacioHtml), js/iconos.js,
   js/vistas/ficha-alumno.js y js/comunes.js (avisosHtml, encabezadoSeccionHtml, nombreCompleto, turnosFijosDeAlumno…).
   Lo llama: dibujar() y refrescar() en index.html cuando la pestaña es "alumnos"; los clics (aluVer, aluNew, aluSave…
   son claves de la tabla "acciones", no nombres de funciones) siguen en index.html y usan estas funciones. Los estilos
   están en css/estilos.css, sección "Alumnos" (clases alu-).

   ¿Dónde cambio…? (ver también notas/ARQUITECTURA.md, "Alumnos (2.0)")
     qué alumnos se ven en "Mis alumnos" ........ idsDeMisAlumnos()
     los filtros y sus cantidades ................ FILTROS, pasaFiltro() y filtrosHtml()
     el orden ("Ordenar por") .................... ordenarAlumnos() y las opciones en filtrosHtml()
     una fila de la lista ........................ filaHtml()
     los campos del formulario ................... formularioHtml(); lo que se guarda: guardarAlumno()
     cuándo se enciende "Guardar" ................ actualizarFormulario()
     la tarjeta "Completar datos" ................ tarjetaCompletarHtml()
     la ficha (Próxima clase, Asistencia, Pagos) . js/vistas/ficha-alumno.js
     el diseño (medidas, colores) ................ la sección "Alumnos" de css/estilos.css
   ============================================================================ */
import {
  $,
  escaparHtml,
  nombreDeMes,
  sumarMeses,
  ultimoDiaDelMes,
  colorValido,
  opcionHtml,
  pluralizar,
  normalizarTexto,
  copiaProfunda,
  crearId
} from '../util.js?v=2.3.0';
import { estado } from '../estado.js?v=2.3.0';
import {
  categoriaPorId,
  listaCategorias,
  GENEROS,
  OBJETIVOS,
  esIdDeAlumno,
  mesDe,
  mesesParaMembresia,
  membresiaVigente,
  aplicarPago
} from '../reglas.js?v=2.3.0';
import { guardarLote, escribirAlumno, escribirAgenda, referencia } from '../firebase.js?v=2.3.0';
import { cargandoHtml, vacioHtml } from '../estados.js?v=2.3.0';
import { icono } from '../iconos.js?v=2.3.0';
import { dibujarFichaAlumno, membresiaEnCurso, turnosDeAlumno, asistenciaDelMes } from './ficha-alumno.js?v=2.3.0';
import {
  HOY,
  compararAlumnos,
  separarNombre,
  nombreCompleto,
  avisosHtml,
  encabezadoSeccionHtml,
  inicialesDe,
  mostrarAviso,
  resolverAlumnos,
  textoDiasDeTurnos
} from '../comunes.js?v=2.3.0';

export { dibujarFichaAlumno };

/* ---------- lo que se guarda en estado y las listas ---------- */
/* los filtros de la lista: [clave en estado.filtrosAlumnos, título de la píldora, opciones [valor, texto]] */
const FILTROS = [
  ['cat', 'Categoría', () => [...listaCategorias().map(k => [k.id, k.nombre]), ['-', 'Sin categoría']]],
  ['obj', 'Objetivo', () => [['comp', 'Competitivo'], ['recr', 'Recreativo'], ['-', 'Sin cargar']]],
  ['gen', 'Juega en', () => [['caballero', 'Caballeros'], ['dama', 'Damas'], ['-', 'Sin cargar']]],
  ['pago', 'Pago', () => [['membresia', 'Membresía'], ['clase', 'Por clase']]]
];
/* ¿el alumno cumple esa opción de ese filtro? (valor '' = sin filtrar) */
function pasaFiltro(alumno, clave, valor) {
  if (!valor) return true;
  if (clave === 'cat') return valor === '-' ? !categoriaPorId(alumno.cat) : alumno.cat === valor;
  if (clave === 'gen') return valor === '-' ? !GENEROS[alumno.genero] : alumno.genero === valor;
  if (clave === 'obj') return valor === '-' ? !OBJETIVOS[alumno.obj] : alumno.obj === valor;
  if (clave === 'pago') return (valor === 'membresia') === !!membresiaVigente(alumno, HOY);
  if (clave === 'falt') return tieneDatosFaltantes(alumno);
  return true;
}
/* ids de los alumnos con turno o clase este mes con el instructor del usuario ("Mis alumnos"): los fijos de sus turnos
   vigentes en el mes, las clases sueltas del mes y los esporádicos o reemplazos del mes */
export function idsDeMisAlumnos(hoy = HOY) {
  const ids = new Set(),
    agenda = estado.agendas[estado.miIdInstructor];
  if (!agenda) return ids;
  const inicio = mesDe(hoy) + '-01',
    fin = ultimoDiaDelMes(hoy);
  for (const clase of Object.values(agenda.clases || {})) {
    if (clase.movidaDe) continue;
    const vigente =
      clase.tipo === 'esp'
        ? clase.fecha >= inicio && clase.fecha <= fin
        : (!clase.desde || clase.desde <= fin) && (!clase.hasta || clase.hasta >= inicio);
    if (vigente) ((agenda._pub ? clase.ids : clase.alumnos) || []).forEach(id => ids.add(id));
  }
  for (const [clave, excepcion] of Object.entries(agenda.exc || {})) {
    const fecha = clave.split('|')[1];
    if (fecha >= inicio && fecha <= fin) (excepcion.extra || []).forEach(id => ids.add(id));
  }
  return ids;
}
/* ¿el usuario tiene ficha de instructor? (entonces puede elegir entre "Mis alumnos" y "Academia") */
const tieneMisAlumnos = () => !!(estado.miIdInstructor && estado.agendas[estado.miIdInstructor]);
/* qué alumnos se ven: 'mis' o 'academia' (el instructor y el Editor vinculado arrancan en "Mis alumnos") */
const ambitoActual = () => (tieneMisAlumnos() && estado.ambitoAlumnos !== 'academia' ? 'mis' : 'academia');
/* los alumnos del ámbito elegido, como [id, ficha] */
function alumnosDelAmbito() {
  const todos = Object.entries(estado.alumnos);
  if (ambitoActual() === 'academia') return todos;
  const mios = idsDeMisAlumnos();
  return todos.filter(([id]) => mios.has(id));
}
/* ¿el nombre coincide con la búsqueda? Sin tildes ni mayúsculas, cada palabra escrita por el comienzo de una palabra
   del nombre ("jua pe" encuentra a Juan Pérez) */
function coincideBusqueda(alumno) {
  const buscadas = normalizarTexto(estado.busquedaAlumnos).split(' ').filter(Boolean);
  if (!buscadas.length) return true;
  const palabras = normalizarTexto(nombreCompleto(alumno)).split(' ');
  return buscadas.every(buscada => palabras.some(palabra => palabra.startsWith(buscada)));
}
/* ¿pasa la búsqueda y todos los filtros, menos el filtro "omitir" (para contar sus opciones)? */
const pasaTodo = (alumno, omitir = '') =>
  coincideBusqueda(alumno) &&
  [...FILTROS.map(f => f[0]), 'falt'].every(
    clave => clave === omitir || pasaFiltro(alumno, clave, estado.filtrosAlumnos[clave])
  );
/* cuántos turnos fijos por semana tiene cada alumno: { id: cantidad } (sirve para ordenar y para "Fijo") */
const turnosPorAlumno = () => {
  const cuenta = {};
  for (const id of Object.keys(estado.alumnos)) cuenta[id] = turnosDeAlumno(id).length;
  return cuenta;
};
/* compara dos alumnos [id, ficha] según estado.ordenAlumnos: nombre, categoría (1ra primero, sin categoría al final)
   o clases por semana (las que más tiene primero); dir = -1 invierte */
function ordenarAlumnos(entradaA, entradaB, turnos) {
  const { col, dir } = estado.ordenAlumnos,
    [idA, alumnoA] = entradaA,
    [idB, alumnoB] = entradaB,
    porNombre = compararAlumnos(alumnoA, alumnoB);
  if (col === 'cla') return ((turnos[idB] || 0) - (turnos[idA] || 0)) * dir || porNombre;
  if (col === 'cat') {
    const claveA = categoriaPorId(alumnoA.cat) ? +alumnoA.cat : null,
      claveB = categoriaPorId(alumnoB.cat) ? +alumnoB.cat : null;
    if (claveA === null && claveB !== null) return 1;
    if (claveB === null && claveA !== null) return -1;
    if (claveA !== claveB) return (claveA - claveB) * dir;
    return porNombre;
  }
  return porNombre * dir;
}
/* la lista que se ve: [id, ficha] filtrada y ordenada */
function listaVisible() {
  const turnos = turnosPorAlumno();
  return alumnosDelAmbito()
    .filter(([, alumno]) => pasaTodo(alumno))
    .sort((a, b) => ordenarAlumnos(a, b, turnos));
}
/* ---------- datos sin cargar, migraciones y 'Completar datos' ---------- */
/* cuántos turnos tiene cada alumno (fijo o esporádico): { idAlumno: cantidad } */
export function clasesPorAlumno() {
  const porAlumno = {},
    inc = idAlumno => {
      porAlumno[idAlumno] = (porAlumno[idAlumno] || 0) + 1;
    };
  for (const agenda of Object.values(estado.agendas)) {
    for (const clase of Object.values(agenda.clases || {})) {
      if (clase.movidaDe || (clase.tipo === 'esp' ? clase.fecha < HOY : clase.hasta && clase.hasta < HOY)) continue;
      (clase.alumnos || []).forEach(inc);
    }
    for (const [clave, excepcion] of Object.entries(agenda.exc || {}))
      if (clave.split('|')[1] >= HOY)
        (excepcion.extra || []).filter(x => !(excepcion.faltaExtra || {})[x]).forEach(inc);
  }
  return porAlumno;
}
/* objetivo sugerido por los turnos fijos (tipo de clase de la versión anterior) */
/* alumnos con categoría del sistema anterior: se convierten por el nombre de la categoría */
const categoriaDesdeNombre = nombre => {
  const texto = normalizarTexto(nombre);
  if (/inici/.test(texto)) return '9';
  const coincidencia = texto.match(/^([1-8])/);
  return coincidencia ? coincidencia[1] : '';
};
/* alumnos con categoría del sistema anterior y la categoría nueva que les corresponde por nombre */
export function categoriasPorMigrar() {
  const categoriaNueva = Object.fromEntries(
    (estado.config.categorias || []).map(k => [k.id, categoriaDesdeNombre(k.nombre)])
  );
  const out = {};
  for (const [id, alumno] of Object.entries(estado.alumnos))
    if (alumno.cat && !categoriaPorId(alumno.cat)) out[id] = categoriaNueva[alumno.cat] || '';
  return out;
}
/* alumnos sin objetivo y el que se deduce del tipo de clase (estilo) de sus turnos viejos */
export function objetivosSugeridos() {
  const objetivosPorAlumno = {};
  for (const agenda of Object.values(estado.agendas))
    for (const clase of Object.values(agenda.clases || {})) {
      if (!clase.estilo) continue;
      for (const idAlumno of clase.alumnos || []) {
        if (!estado.alumnos[idAlumno] || estado.alumnos[idAlumno].obj) continue;
        (objetivosPorAlumno[idAlumno] = objetivosPorAlumno[idAlumno] || new Set()).add(clase.estilo);
      }
    }
  const out = {};
  for (const [idAlumno, objetivos] of Object.entries(objetivosPorAlumno))
    if (objetivos.size === 1) out[idAlumno] = [...objetivos][0];
  return out;
}
/* fichas con todo el nombre en "nombre": se separa la última palabra como apellido */
export function alumnosSinApellido() {
  const out = {};
  for (const [id, alumno] of Object.entries(estado.alumnos))
    if (!String(alumno.apellido || '').trim()) {
      const partes = separarNombre(alumno.nombre);
      if (partes.apellido) out[id] = partes;
    }
  return out;
}
/* nombres escritos a mano en turnos viejos que todavía no tienen ficha de alumno */
function nombresSueltosViejos() {
  const nombres = new Set();
  for (const agenda of Object.values(estado.agendas)) {
    for (const clase of Object.values(agenda.clases || {}))
      for (const nombre of clase.alumnos || []) if (!esIdDeAlumno(nombre)) nombres.add(nombre);
    for (const excepcion of Object.values(agenda.exc || {}))
      for (const nombre of [...(excepcion.ausentes || []), ...(excepcion.extra || [])])
        if (!esIdDeAlumno(nombre)) nombres.add(nombre);
  }
  return [...nombres];
}
/* carga secuencial de datos faltantes */
const datosFaltantes = alumno => ({
  cat: !categoriaPorId(alumno?.cat),
  gen: !GENEROS[alumno?.genero],
  obj: !OBJETIVOS[alumno?.obj]
});
/* ¿al alumno le falta categoría, género u objetivo? */
export const tieneDatosFaltantes = alumno => {
  const faltan = datosFaltantes(alumno);
  return faltan.cat || faltan.gen || faltan.obj;
};
/* ids de alumnos con datos faltantes en el orden de 'Completar →' (el elegido primero) */
export function colaDeCompletar(first) {
  const ids = Object.entries(estado.alumnos)
    .filter(([, a]) => tieneDatosFaltantes(a))
    .sort(([, x], [, y]) => (categoriaPorId(x.cat) ? 1 : 0) - (categoriaPorId(y.cat) ? 1 : 0) || compararAlumnos(x, y))
    .map(([id]) => id);
  if (first && ids.includes(first)) {
    ids.splice(ids.indexOf(first), 1);
    ids.unshift(first);
  }
  return ids;
}
/* HTML de la tarjeta de 'Completar': pide solo lo que le falta al alumno actual, o muestra el cierre */
function tarjetaCompletarHtml() {
  const completar = estado.completar;
  if (!completar.q.length)
    return `<section class="card comp done" id="compCard"><span class="ok-ic"
    aria-hidden="true">${icono('listo', 28)}</span><h2>Completaste ${pluralizar(
      completar.saved,
      'alumno',
      'alumnos'
    )}</h2><p
    class="sub">Todos los alumnos tienen categoría, género y objetivo.</p><div class="acts"><button class="pri"
    data-a="compEnd">Volver a la lista</button></div></section>`;
  const id = completar.q[0],
    alumno = estado.alumnos[id] || {},
    faltan = datosFaltantes(alumno),
    categoria = categoriaPorId(alumno.cat);
  const conocidos = [
    !faltan.cat && categoria ? categoria.nombre : '',
    !faltan.gen ? GENEROS[alumno.genero] : '',
    !faltan.obj ? OBJETIVOS[alumno.obj] : ''
  ].filter(Boolean);
  const pct = Math.round((completar.saved / Math.max(1, completar.total)) * 100);
  return `<section class="card comp" id="compCard" aria-label="Completar datos">
  <div class="ch"><span class="sub">Completando alumno ${Math.min(
    completar.saved + 1,
    completar.total
  )} de ${completar.total}</span><span class="sub">${pluralizar(
    completar.q.length,
    'pendiente',
    'pendientes'
  )}</span></div>
  <div class="prog" role="progressbar" aria-valuenow="${pct}" aria-valuemin="0" aria-valuemax="100"><span
  style="width:${pct}%"></span></div>
  <div class="cnw"><h2 class="cname">${escaparHtml(nombreCompleto(alumno) || 'Alumno')}</h2><button type="button"
  class="ic pen" data-a="compName" aria-expanded="false" aria-controls="compNm" aria-label="Corregir nombre y apellido"
  title="Corregir nombre y apellido">${icono('editar', 20)}</button></div>
  <div class="fg cnm" id="compNm" hidden><label>Nombre<input id="cN" value="${escaparHtml(alumno.nombre || '')}"
  autocomplete="off"></label><label>Apellido<input id="cA" value="${escaparHtml(alumno.apellido || '')}"
  autocomplete="off"></label></div>${
    conocidos.length ? `<p class="sub">Ya cargado: ${escaparHtml(conocidos.join(', '))}</p>` : ''
  }
  ${
    faltan.cat
      ? `<fieldset class="seg cats-f"><legend>Elegí su categoría</legend>${listaCategorias()
          .map(
            c =>
              `<label><input type="radio" name="cc" value="${c.id}"><span class="cq"
              style="--c:${c.color}"></span>${c.nombre}</label>`
          )
          .join('')}</fieldset>`
      : ''
  }
  ${
    faltan.gen
      ? `<fieldset class="seg"><legend>Sexo</legend><label><input type="radio" name="cg"
  value="caballero"> M</label><label><input type="radio" name="cg" value="dama"> F</label></fieldset>`
      : ''
  }
  ${
    faltan.obj
      ? `<fieldset class="seg"><legend>Elegí su objetivo</legend><label><input type="radio" name="co"
  value="comp"> Competitivo</label><label><input type="radio" name="co" value="recr"> Recreativo</label></fieldset>`
      : ''
  }
  <div class="acts"><button class="ghost" data-a="compEnd">Salir</button><button class="txt"
  data-a="compSkip">Saltear</button><span class="sp"></span><button class="pri" data-a="compSave" id="compBtn"
  disabled>Guardar y seguir</button></div></section>`;
}
/* habilita 'Guardar y seguir' solo cuando están elegidos todos los datos que pide la tarjeta */
export function validarTarjetaCompletar() {
  const tarjeta = $('#compCard');
  if (!tarjeta) return;
  const need = ['cc', 'cg', 'co'].filter(n => tarjeta.querySelector(`input[name=${n}]`));
  const completo = need.every(n => tarjeta.querySelector(`input[name=${n}]:checked`));
  const boton = $('#compBtn');
  if (boton) boton.disabled = !completo;
}
/* la "M" que se ve a la derecha de quien tiene membresía vigente */
const MARCA_MEMBRESIA = '<span class="mb" title="Tiene membresía" aria-label="Tiene membresía">M</span>';
/* las barritas de asistencia del mes de una fila: una por clase ya dada (prendida si vino) y "8 de 9" al lado */
function barrasDeAsistenciaHtml(id) {
  const asistencia = asistenciaDelMes(id);
  if (!asistencia.total) return '';
  const barras = Array.from(
    { length: asistencia.total },
    (_, i) => `<i${i < asistencia.vino ? ' class="on"' : ''}></i>`
  ).join('');
  return `<span class="alu-barras" aria-label="Vino a ${asistencia.vino} de ${asistencia.total} clases este mes">${
    barras
  }<small>${asistencia.vino} de ${asistencia.total}</small></span>`;
}
/* ---------- la lista ---------- */
/* una fila de la lista: iniciales, nombre, categoría, días de sus turnos fijos con "Fijo" y la "M" de membresía; si le
   faltan datos, un botón aparte "Sin cargar ›" que abre "Completar" */
function filaHtml([id, alumno], turnos) {
  const categoria = categoriaPorId(alumno.cat),
    nombre = nombreCompleto(alumno) || 'Alumno',
    fijos = turnosDeAlumno(id).map(t => ({ dia: +t.clase.dia, hora: String(t.clase.hora || '') }));
  return `<div class="alu-fila${estado.alumnoAbierto === id ? ' on' : ''}"><button type="button" class="alu-main"
  data-a="aluVer" data-id="${escaparHtml(id)}" data-cat="${categoria ? categoria.id : ''}"><span
  class="avatar">${escaparHtml(inicialesDe(nombre))}</span><span class="alu-tx"><b class="alu-nom">${escaparHtml(
    nombre
  )}</b><span class="alu-meta">${
    categoria
      ? `<span class="alu-cat"><i style="--c:${colorValido(categoria.color)}"></i>${escaparHtml(
          categoria.nombre
        )}</span>`
      : '<span class="sub">Sin categoría</span>'
  }<span class="sub">${escaparHtml(textoDiasDeTurnos(fijos))}</span>${
    turnos[id] ? '<span class="fijo">Fijo</span>' : ''
  }</span>${barrasDeAsistenciaHtml(id)}</span>${membresiaVigente(alumno, HOY) ? MARCA_MEMBRESIA : ''}</button>${
    tieneDatosFaltantes(alumno)
      ? `<button type="button" class="miss" data-a="compStart" data-id="${escaparHtml(
          id
        )}" title="Completar los datos de este alumno">Sin cargar ›</button>`
      : ''
  }</div>`;
}
/* cuántos alumnos cumplen una opción de un filtro (con la búsqueda y los demás filtros ya puestos) */
const cuantosConOpcion = (clave, valor) =>
  alumnosDelAmbito().filter(([, alumno]) => pasaTodo(alumno, clave) && pasaFiltro(alumno, clave, valor)).length;
/* las opciones de un filtro como [valor, texto con la cantidad]; la primera ('') es el título de la píldora */
const opcionesDeFiltro = ([clave, titulo, opciones]) => [
  ['', titulo],
  ...opciones().map(([valor, texto]) => [valor, `${texto} (${cuantosConOpcion(clave, valor)})`])
];
/* el HTML de un filtro: un <select> con forma de píldora (el elegido se resalta con la clase "on") */
const filtroHtml = filtro => {
  const clave = filtro[0],
    valor = estado.filtrosAlumnos[clave] || '';
  return `<label class="alu-sel${valor ? ' on' : ''}"><span class="solo-lectores">${filtro[1]}</span><select
  data-af="${clave}" aria-label="${filtro[1]}">${opcionesDeFiltro(filtro)
    .map(([v, t]) => opcionHtml(v, t, valor))
    .join('')}</select></label>`;
};
/* ¿hay búsqueda o algún filtro puesto? */
const hayFiltros = () => !!estado.busquedaAlumnos.trim() || Object.values(estado.filtrosAlumnos).some(Boolean);
/* el selector "Mis alumnos / Academia" (va en la tarjeta de arriba, junto a "Nuevo alumno") */
function ambitoHtml() {
  const ambito = ambitoActual();
  return tieneMisAlumnos()
    ? `<div class="alu-ambito" role="group" aria-label="Qué alumnos ver"><button type="button" data-a="aluAmbito"
  data-v="mis" aria-pressed="${ambito === 'mis'}">Mis alumnos</button><button type="button" data-a="aluAmbito"
  data-v="academia" aria-pressed="${ambito === 'academia'}">Academia</button></div>`
    : '';
}
/* el buscador y las píldoras de filtro (van dentro de la tarjeta de arriba) */
function buscadorYFiltrosHtml() {
  return `<div class="alu-barra"><div class="alu-busca"><span class="alu-lupa">${icono('buscar', 20)}</span><input
  id="aq" type="search" value="${escaparHtml(estado.busquedaAlumnos)}" placeholder="Buscar alumno"
  aria-label="Buscar alumno" autocomplete="off"></div>
  <div class="alu-filtros" id="aluFiltros">${FILTROS.map(filtroHtml).join('')}<button type="button" class="alu-pill${
    estado.filtrosAlumnos.falt ? ' on' : ''
  }" id="aluFaltPill" data-a="aluFalt" aria-pressed="${!!estado.filtrosAlumnos.falt}" hidden>Datos sin cargar <span
  class="contador" id="aluFaltN"></span></button><button type="button" class="txt" id="aluQuitar" data-a="aluLimpiar"
  hidden>Quitar filtros</button></div></div>`;
}
/* "Ordenar por" (queda arriba de la lista) */
function ordenHtml() {
  const ordenes = [
    ['nom', 'Nombre'],
    ['cat', 'Categoría'],
    ['cla', 'Clases por semana']
  ];
  return `<div class="alu-orden"><label class="osel">Ordenar por<select data-as>${ordenes
    .map(([v, t]) => opcionHtml(v, t, estado.ordenAlumnos.col))
    .join('')}</select></label><button type="button" class="ghost sm inv" data-a="aluInv"
  aria-label="Invertir el orden" title="Invertir el orden" aria-pressed="${
    estado.ordenAlumnos.dir === -1
  }">${icono('cambiar', 20)}</button></div>`;
}
/* lo que se ve cuando no hay filas: nadie cargado, nadie en "Mis alumnos" o ningún resultado */
function vacioDeLista() {
  if (!Object.keys(estado.alumnos).length)
    return vacioHtml({
      icono: 'alumnos',
      titulo: 'Todavía no hay alumnos',
      texto: 'Se crean solos al cargarlos en una clase, o con "Nuevo alumno".',
      boton: { texto: 'Nuevo alumno', accion: 'aluNew' }
    });
  if (!alumnosDelAmbito().length)
    return vacioHtml({
      icono: 'alumnos',
      titulo: 'Todavía no tenés alumnos este mes',
      texto: 'Mirá la lista de toda la academia.',
      boton: { texto: 'Ver la academia', accion: 'aluAcademia' }
    });
  return vacioHtml({
    icono: 'buscar',
    titulo: 'No hay alumnos con esos filtros',
    boton: { texto: 'Quitar filtros', accion: 'aluLimpiar' }
  });
}
/* el aviso de "Datos sin cargar" con "Completar →" (o "Todo completo") */
function avisoFaltantesHtml() {
  const faltan = Object.values(estado.alumnos).filter(tieneDatosFaltantes).length;
  if (!Object.keys(estado.alumnos).length) return '';
  return faltan
    ? `<div class="alu-falt">${icono('alerta', 20)}<span><b class="contador">${faltan}</b> datos sin cargar</span>${
        estado.completar ? '' : '<button type="button" class="txt" data-a="compStart">Completar →</button>'
      }</div>`
    : `<div class="alu-falt ok">${icono('listo', 20)}<span>Todo completo: todos los alumnos tienen sus
    datos</span></div>`;
}
/* ¿ya llegaron los datos? */
const datosListos = () => !!estado.datosListos;
/* el gris de arriba del título: "20 ALUMNOS DE 21" (los que se ven y los de la academia) */
function textoCantidad() {
  const total = Object.keys(estado.alumnos).length;
  return `${listaVisible().length} alumnos de ${total}`;
}
/* llena los filtros, el resumen y la lista sin redibujar toda la pantalla (no pisa lo que se está escribiendo) */
export function rellenarTablaAlumnos() {
  const cuerpo = $('#aluBody');
  if (!cuerpo) return;
  const lista = listaVisible(),
    base = alumnosDelAmbito(),
    turnos = turnosPorAlumno();
  document.querySelectorAll('#aluFiltros select[data-af]').forEach(select => {
    const filtro = FILTROS.find(f => f[0] === select.dataset.af);
    opcionesDeFiltro(filtro).forEach(([valor, texto]) => {
      const opcion = [...select.options].find(o => o.value === valor);
      if (opcion) opcion.textContent = texto;
    });
    select.value = estado.filtrosAlumnos[filtro[0]] || '';
    select.parentElement.classList.toggle('on', !!select.value);
  });
  const faltan = base.filter(([, alumno]) => coincideBusqueda(alumno) && tieneDatosFaltantes(alumno)).length,
    pildora = $('#aluFaltPill');
  if (pildora) {
    pildora.hidden = !faltan && !estado.filtrosAlumnos.falt;
    pildora.classList.toggle('on', !!estado.filtrosAlumnos.falt);
    pildora.setAttribute('aria-pressed', String(!!estado.filtrosAlumnos.falt));
    $('#aluFaltN').textContent = String(faltan);
  }
  const quitar = $('#aluQuitar');
  if (quitar) quitar.hidden = !hayFiltros();
  document.querySelectorAll('.alu-ambito button').forEach(boton => {
    boton.setAttribute('aria-pressed', String(boton.dataset.v === ambitoActual()));
  });
  const invertir = $('.inv[data-a=aluInv]'),
    selectorOrden = $('select[data-as]');
  if (invertir) invertir.setAttribute('aria-pressed', String(estado.ordenAlumnos.dir === -1));
  if (selectorOrden) selectorOrden.value = estado.ordenAlumnos.col;
  const aviso = $('#aluFaltAviso');
  if (aviso) aviso.innerHTML = avisoFaltantesHtml();
  $('#aluSum').textContent = hayFiltros()
    ? `${lista.length} de ${pluralizar(base.length, 'alumno', 'alumnos')}`
    : pluralizar(lista.length, 'alumno', 'alumnos');
  const etiqueta = $('.alu-enc .enc-fecha');
  if (etiqueta) etiqueta.textContent = textoCantidad();
  cuerpo.innerHTML = lista.length ? lista.map(entrada => filaHtml(entrada, turnos)).join('') : vacioDeLista();
}
/* ---------- la pantalla ---------- */
/* los avisos de migración que solo ve el Editor (categorías viejas, objetivos, apellidos, nombres sueltos) */
function avisosDeMigracionHtml() {
  if (estado.rol !== 'admin') return '';
  let html = '';
  const categorias = categoriasPorMigrar(),
    objetivos = objetivosSugeridos(),
    apellidos = alumnosSinApellido(),
    sueltos = nombresSueltosViejos();
  if (Object.keys(categorias).length)
    html += `<p class="note">Hay ${pluralizar(
      Object.keys(categorias).length,
      'alumno',
      'alumnos'
    )} con categorías del sistema anterior. Se convierten por el nombre (por ejemplo, "Iniciación" pasa a ` +
      `Inicial); los que no se reconozcan quedan sin categoría. <button class="linkb"
      data-a="catMig">Convertir categorías</button></p>`;
  if (Object.keys(objetivos).length)
    html += `<p class="note">Podemos completar el objetivo de ${pluralizar(
      Object.keys(objetivos).length,
      'alumno',
      'alumnos'
    )} según el tipo de clase que tenían sus turnos. Quienes estaban en turnos de los dos tipos ` +
      `quedan para cargar a mano. <button class="linkb" data-a="objMig">Completar objetivos</button></p>`;
  if (Object.keys(apellidos).length) {
    const ejemplo = Object.entries(apellidos).sort(([, x], [, y]) => x.apellido.localeCompare(y.apellido, 'es'))[0][1];
    html +=
      `<p class="note">Hay ${pluralizar(
        Object.keys(apellidos).length,
        'alumno',
        'alumnos'
      )} con nombre y apellido juntos. Se pueden separar solos: la última palabra pasa a ser el ` +
      `apellido (por ejemplo, "${escaparHtml(ejemplo.nombre)}" y "${escaparHtml(ejemplo.apellido)}"). Los casos con ` +
      `dos apellidos o nombres compuestos se corrigen después con Editar. <button class="linkb"
      data-a="apeMig">Separar apellidos</button></p>`;
  }
  if (sueltos.length)
    html += `<p class="note">Hay ${pluralizar(
      sueltos.length,
      'nombre cargado',
      'nombres cargados'
    )} en clases que todavía no ${sueltos.length === 1 ? 'tiene' : 'tienen'} ficha (${escaparHtml(
      sueltos.slice(0, 4).join(', ')
    )}${sueltos.length > 4 ? '…' : ''}). <button class="linkb" data-a="migrar">Crear sus fichas</button></p>`;
  return html;
}
/* dibuja la pantalla Alumnos: título, avisos, tarjeta de completar, la lista con sus controles y la ficha abierta */
export function dibujarAlumnos() {
  estado.cambiosSinGuardar = false;
  const titulo = encabezadoSeccionHtml('Alumnos', {
    enLaFila: `<div class="alu-acts">${datosListos() ? ambitoHtml() : ''}<button type="button" class="pri"
    data-a="aluNew">${icono('mas', 20)}Nuevo alumno</button></div>`,
    abajo: datosListos() ? buscadorYFiltrosHtml() : '',
    clase: 'alu-enc',
    etiqueta: datosListos() ? textoCantidad() : ''
  });
  if (!estado.datosListos) {
    $('#main').innerHTML = avisosHtml() + titulo + cargandoHtml('lista');
    return;
  }
  const abierto = estado.alumnoAbierto && estado.alumnos[estado.alumnoAbierto] ? estado.alumnoAbierto : '';
  if (!abierto) estado.alumnoAbierto = null;
  $('#main').innerHTML =
    avisosHtml() +
    titulo +
    avisosDeMigracionHtml() +
    (estado.completar ? tarjetaCompletarHtml() : '') +
    `<div class="alu${abierto ? ' con-ficha' : ''}"><section class="card alu-lista" aria-label="Lista de alumnos">
    <div id="aluFaltAviso">${avisoFaltantesHtml()}</div>${ordenHtml()}<p class="sub" id="aluSum"
    role="status"></p><div class="alu-filas" id="aluBody"></div></section>${
      abierto ? dibujarFichaAlumno(abierto) : ''
    }</div>`;
  rellenarTablaAlumnos();
  /* compu (ficha 5.4): la ficha de la derecha siempre está; sin elegir a nadie, muestra al primero de la lista */
  const primero = $('#aluBody .alu-main')?.dataset.id;
  if (!abierto && primero && !estado.alumnoEnEdicion && !estado.completar && matchMedia('(min-width:900px)').matches) {
    estado.alumnoAbierto = primero;
    $('.alu').classList.add('con-ficha');
    $('.alu').insertAdjacentHTML('beforeend', dibujarFichaAlumno(primero));
    $(`#aluBody .alu-main[data-id="${primero}"]`).closest('.alu-fila').classList.add('on');
  }
  if (estado.alumnoEnEdicion) abrirFormulario();
  else cerrarVentana();
}

/* ---------- la ventana de alta y edición ---------- */
/* HTML del bloque "Pago" del formulario de alumno: Por clase / Membresía, "Desde" y el aviso de cuándo termina */
function pagoFormularioHtml(alumno) {
  const enCurso = membresiaEnCurso(alumno),
    conMembresia = !!enCurso && !enCurso.hasta,
    hasta = enCurso ? enCurso.hasta || ultimoDiaDelMes(HOY) : '',
    avisoDeBaja =
      enCurso && enCurso.desde <= HOY
        ? `Sigue con membresía hasta ${nombreDeMes(mesDe(hasta))}; desde ${nombreDeMes(
            sumarMeses(mesDe(hasta), 1)
          )} paga por clase.`
        : '',
    mesesDesde = mesesParaMembresia(HOY),
    mesElegido = enCurso ? mesDe(enCurso.desde) : mesesDesde[0],
    opcionesMes = [...new Set([mesElegido, ...mesesDesde])]
      .sort()
      .map(mes => opcionHtml(mes, nombreDeMes(mes), mesElegido))
      .join('');
  return `<fieldset class="seg"><legend>Pago</legend><label><input type="radio" name="up"
  value="clase"${conMembresia ? '' : ' checked'}> Por clase</label><label><input type="radio" name="up"
  value="membresia"${conMembresia ? ' checked' : ''}> Membresía</label></fieldset>
  <label>Desde<select id="uM" data-fija="${enCurso ? 1 : 0}" disabled>${opcionesMes}</select></label>
  <p class="hint w" id="uPH"${conMembresia ? ' hidden' : ''}>${escaparHtml(avisoDeBaja)}</p>`;
}
/* enciende o apaga el "Desde" y el aviso de baja del formulario según la forma de pago elegida */
export function actualizarFormularioPago() {
  const conMembresia = document.querySelector('input[name=up]:checked')?.value === 'membresia',
    desde = $('#uM'),
    aviso = $('#uPH');
  if (desde) desde.disabled = !conMembresia || desde.dataset.fija === '1';
  if (aviso) aviso.hidden = conMembresia || !aviso.textContent;
}
/* si el alta se abrió desde otra ventana (Nueva clase), qué hacer con el alumno al terminar; null = alta común */
let alTerminarAlta = null;
/* la ventana del formulario (se crea una vez, fuera de #main) */
function ventanaDelFormulario() {
  let ventana = $('#aluDlg');
  if (ventana) return ventana;
  ventana = document.createElement('dialog');
  ventana.id = 'aluDlg';
  ventana.className = 'alu-ventana';
  ventana.addEventListener('cancel', e => {
    e.preventDefault();
    cerrarFormulario();
  });
  document.body.appendChild(ventana);
  return ventana;
}
/* los valores del formulario en un texto, para saber si cambió algo */
function valoresDelFormulario() {
  const formulario = $('#aluForm');
  if (!formulario) return '';
  const elegido = nombre => formulario.querySelector(`input[name=${nombre}]:checked`)?.value || '';
  return JSON.stringify([
    $('#uN').value.trim(),
    $('#uA').value.trim(),
    $('#uT').value.trim(),
    elegido('uc'),
    elegido('ug'),
    elegido('uo'),
    elegido('up'),
    $('#uM')?.value || ''
  ]);
}
/* una fila de píldoras (radios) del formulario */
const pildorasHtml = (nombre, legenda, opciones, elegido, extra = '') =>
  `<fieldset class="seg ${extra}"><legend>${legenda}</legend>${opciones
    .map(
      ([valor, texto, color]) =>
        `<label><input type="radio" name="${nombre}" value="${valor}"${valor === elegido ? ' checked' : ''}>${
          color ? `<span class="cq" style="--c:${color}"></span>` : ''
        }${texto}</label>`
    )
    .join('')}</fieldset>`;
/* el HTML del formulario de alta o edición (alumno = null para uno nuevo) */
function formularioHtml(alumno, inicial = alumno) {
  const categorias = listaCategorias().map(c => [c.id, c.nombre, c.color]);
  return `<form id="aluForm" class="alu-form" novalidate><header class="alu-fh"><h2>${
    alumno ? 'Editar alumno' : 'Nuevo alumno'
  }</h2><button type="button" class="ic cerrar-plano" data-a="aluCancel"
  aria-label="Cerrar">${icono('quitar', 22)}</button></header>
  <div class="fg"><label>Nombre<input id="uN" value="${escaparHtml(inicial?.nombre || '')}"
  autocomplete="off"></label><label>Apellido<input id="uA" value="${escaparHtml(inicial?.apellido || '')}"
  autocomplete="off"></label>
  <p class="aviso-dup w" id="uDup" role="status" hidden><span>Ya hay alguien con ese nombre.</span><button
  type="button" class="txt" data-a="aluVerDup" id="uDupVer">${
    alTerminarAlta && estado.alumnoEnEdicion === 'new' ? 'Usar ese alumno' : 'Ver ficha'
  }</button></p>
  <label class="w">Teléfono (opcional)<input id="uT" type="tel" inputmode="tel" value="${escaparHtml(
    alumno?.telefono || ''
  )}" placeholder="11 2345-6789" autocomplete="off"><span class="ayuda">Con código de área, sin 0 ni 15. Lo ven solo
  los instructores.</span></label>
  <div class="w">${pildorasHtml('uc', 'Elegí su categoría', categorias, alumno?.cat || '', 'cats-f')}</div>
  <div class="w">${pildorasHtml(
    'uo',
    'Elegí su objetivo',
    [
      ['comp', 'Competitivo'],
      ['recr', 'Recreativo']
    ],
    alumno?.obj || ''
  )}</div>
  <div class="w">${pildorasHtml(
    'ug',
    'Sexo',
    [
      ['caballero', 'M'],
      ['dama', 'F']
    ],
    alumno?.genero || ''
  )}</div>
  <div class="w">${pagoFormularioHtml(alumno)}</div></div>
  <p class="ayuda" id="aluHint" role="status"></p>
  <div class="acts alu-acts"><span class="sp"></span><button type="button" class="ghost"
  data-a="aluCancel">Cancelar</button><button type="button" class="pri" data-a="aluSave" id="aluGuardar"
  disabled>Guardar</button></div>
  <div class="alu-pregunta" id="aluPregunta" hidden><b>¿Guardar los cambios?</b><div class="acts"><button
  type="button" class="pri sm" data-a="aluPreg" data-r="guardar">Guardar</button><button type="button"
  class="dang sm" data-a="aluPreg" data-r="descartar">Descartar</button><button type="button" class="ghost sm"
  data-a="aluPreg" data-r="seguir">Seguir editando</button></div></div></form>`;
}
/* el alumno ya existente con ese nombre y apellido (distinto del que se edita), o undefined */
function alumnoConEseNombre(nombre, apellido, idPropio) {
  const clave = normalizarTexto(nombre + ' ' + apellido);
  if (!clave) return undefined;
  return Object.entries(estado.alumnos).find(
    ([id, alumno]) => id !== idPropio && normalizarTexto(nombreCompleto(alumno)) === clave
  );
}
/* idAlumno del que se está editando ('' si es uno nuevo) */
const idEnEdicion = () => (estado.alumnoEnEdicion && estado.alumnoEnEdicion !== 'new' ? estado.alumnoEnEdicion : '');
/* enciende o apaga "Guardar" (apagado sin cambios o sin conexión) y muestra el aviso de nombre repetido */
export function actualizarFormulario() {
  const ventana = $('#aluDlg');
  if (!$('#aluForm') || !ventana) return;
  const sucio = valoresDelFormulario() !== ventana.dataset.inicial,
    sinRed = navigator.onLine === false;
  estado.alumnoSucio = sucio;
  $('#aluGuardar').disabled = !sucio || sinRed;
  $('#aluHint').textContent = sinRed ? 'Sin conexión: para guardar, conectate.' : '';
  const repetido = alumnoConEseNombre($('#uN').value, $('#uA').value, idEnEdicion());
  $('#uDup').hidden = !repetido;
  if (repetido) $('#uDupVer').dataset.id = repetido[0];
}
/* abre la ventana con el formulario del alumno en edición (si ya está abierta con ese mismo alumno, no la pisa) */
function abrirFormulario() {
  const ventana = ventanaDelFormulario(),
    clave = String(estado.alumnoEnEdicion);
  if (ventana.open && ventana.dataset.id === clave) return;
  const alumno = idEnEdicion() ? estado.alumnos[idEnEdicion()] : null;
  if (idEnEdicion() && !alumno) {
    estado.alumnoEnEdicion = null;
    return;
  }
  ventana.innerHTML = formularioHtml(alumno);
  ventana.dataset.id = clave;
  ventana.dataset.inicial = valoresDelFormulario();
  estado.alumnoSucio = false;
  if (!ventana.open) ventana.showModal();
  actualizarFormulario();
  setTimeout(() => $('#uN')?.focus(), 20);
}
/* cierra la ventana del formulario sin preguntar */
function cerrarVentana() {
  const ventana = $('#aluDlg');
  if (ventana?.open) ventana.close();
  estado.alumnoSucio = false;
  alTerminarAlta = null;
}
/* cierra el formulario; con cambios sin guardar primero pregunta "¿Guardar los cambios?" */
export function cerrarFormulario() {
  if (estado.alumnoSucio && $('#aluPregunta')) {
    $('#aluPregunta').hidden = false;
    $('#aluPregunta button')?.focus();
    return;
  }
  estado.alumnoEnEdicion = null;
  cerrarVentana();
}
/* respuesta a "¿Guardar los cambios?": guardar, descartar (cierra) o seguir editando */
export function responderPregunta(respuesta) {
  if (respuesta === 'seguir') {
    $('#aluPregunta').hidden = true;
    return;
  }
  if (respuesta === 'descartar') {
    estado.alumnoSucio = false;
    cerrarFormulario();
    return;
  }
  $('#aluPregunta').hidden = true;
  guardarAlumno();
}
/* guarda el alumno (nuevo o editado) con los mismos campos de siempre y cierra la ventana */
export function guardarAlumno() {
  const nombre = $('#uN').value.trim().replace(/\s+/g, ' '),
    apellido = $('#uA').value.trim().replace(/\s+/g, ' ');
  if (!nombre) {
    mostrarAviso('Escribí el nombre');
    return;
  }
  const id = idEnEdicion() || crearId('a-');
  if (alumnoConEseNombre(nombre, apellido, id)) {
    mostrarAviso('Ya existe un alumno con ese nombre');
    return;
  }
  const elegido = nombreCampo => document.querySelector(`#aluForm input[name=${nombreCampo}]:checked`)?.value || '';
  const datos = {
    nombre: nombre,
    apellido: apellido,
    telefono: $('#uT').value.trim(),
    cat: elegido('uc'),
    genero: elegido('ug'),
    obj: elegido('uo')
  };
  const pago = aplicarPago(
    estado.alumnos[id]?.membresias,
    elegido('up') || 'clase',
    $('#uM').value ? $('#uM').value + '-01' : '',
    HOY
  );
  if (pago.error) {
    mostrarAviso(pago.error);
    return;
  }
  datos.membresias = pago.membresias;
  $('#aluGuardar').disabled = true;
  guardarLote(b => escribirAlumno(b, id, datos), 'Alumno guardado')
    .then(() => {
      const terminar = alTerminarAlta;
      estado.alumnoEnEdicion = null;
      cerrarVentana();
      if (terminar) {
        /* la copia de Firebase puede tardar un instante: la otra ventana ya necesita encontrar la ficha */
        estado.alumnos[id] ||= datos;
        terminar(nombreCompleto(datos));
      } else dibujarAlumnos();
    })
    .catch(() => actualizarFormulario());
}

/* ---------- acciones de la pantalla ---------- */
/* abre la ficha de un alumno (en el celular, a pantalla completa) */
export function abrirFichaAlumno(id) {
  estado.completar = null;
  estado.alumnoEnEdicion = null;
  estado.alumnoPorBorrar = null;
  estado.alumnoAbierto = id;
  dibujarAlumnos();
  if (!matchMedia('(min-width:900px)').matches) scrollTo(0, 0);
}
/* cierra la ficha y vuelve a la lista */
export function cerrarFichaAlumno() {
  estado.alumnoAbierto = null;
  estado.alumnoPorBorrar = null;
  dibujarAlumnos();
}
/* abre el formulario de un alumno nuevo */
export function nuevoAlumno() {
  estado.completar = null;
  estado.alumnoAbierto = null;
  estado.alumnoEnEdicion = 'new';
  estado.alumnoPorBorrar = null;
  dibujarAlumnos();
}
/* la misma ventana de alta, encima de otra (Nueva clase): `texto` llega como nombre y apellido ya cargados; al guardar
   llama a `terminar` con el nombre completo y no cambia de pantalla */
export function crearAlumnoDesdeOtra(texto, terminar) {
  const ventana = ventanaDelFormulario();
  alTerminarAlta = terminar;
  estado.alumnoEnEdicion = 'new';
  ventana.innerHTML = formularioHtml(null, separarNombre(texto));
  ventana.dataset.id = 'new';
  /* se compara contra un formulario vacío: con el nombre ya cargado se puede guardar sin tocar nada más */
  ventana.dataset.inicial = '';
  ventana.showModal();
  actualizarFormulario();
  /* con nombre y apellido ya puestos, el foco va a lo primero que falta */
  setTimeout(() => $($('#uA').value ? '#uT' : '#uA')?.focus(), 20);
}
/* el botón del aviso "Ya hay alguien con ese nombre": abre su ficha o, si se venía de una clase, usa a ese alumno */
export function verRepetido(id) {
  const terminar = alTerminarAlta;
  estado.alumnoEnEdicion = null;
  if (!terminar) return abrirFichaAlumno(id);
  cerrarVentana();
  terminar(nombreCompleto(estado.alumnos[id]));
}
/* abre el formulario para editar a un alumno */
export function editarAlumno(id) {
  estado.completar = null;
  estado.alumnoEnEdicion = id;
  estado.alumnoPorBorrar = null;
  dibujarAlumnos();
}
/* abre el formulario de un alumno ENCIMA de otra ventana (la ficha dentro de la cuenta de Cobros), sin dibujar la
   sección Alumnos. Al guardar llama a `terminar` */
export function editarAlumnoDesdeOtra(id, terminar) {
  const ventana = ventanaDelFormulario();
  alTerminarAlta = terminar;
  estado.alumnoEnEdicion = id;
  estado.alumnoPorBorrar = null;
  ventana.innerHTML = formularioHtml(estado.alumnos[id]);
  ventana.dataset.id = String(id);
  ventana.dataset.inicial = valoresDelFormulario();
  estado.alumnoSucio = false;
  ventana.showModal();
  actualizarFormulario();
}
/* "Eliminar": no deja si está en alguna clase; pide tocar dos veces y borra la ficha y su copia pública. `redibujar`
   es qué pantalla se vuelve a dibujar (la sección Alumnos, o la cuenta de Cobros) */
export function eliminarAlumno(id, redibujar = dibujarAlumnos) {
  const cantidad = clasesPorAlumno()[id] || 0;
  if (cantidad) {
    mostrarAviso(
      `Está anotado en ${pluralizar(cantidad, 'clase', 'clases')}. Quitalo de ${
        cantidad === 1 ? 'esa clase' : 'esas clases'
      } primero.`
    );
    return;
  }
  if (estado.alumnoPorBorrar !== id) {
    estado.alumnoPorBorrar = id;
    redibujar();
    return;
  }
  guardarLote(b => {
    b.delete(referencia('alumnos', id));
    b.delete(referencia('alumnosPub', id));
  }, 'Alumno eliminado')
    .then(() => {
      estado.alumnoAbierto = null;
      estado.alumnoPorBorrar = null;
      redibujar();
    })
    .catch(() => {});
}
/* "Mis alumnos" o "Academia" */
export function cambiarAmbito(ambito) {
  estado.ambitoAlumnos = ambito === 'academia' ? 'academia' : 'mis';
  rellenarTablaAlumnos();
}
/* prende o apaga el filtro "Datos sin cargar" */
export function alternarFaltantes() {
  estado.filtrosAlumnos.falt = estado.filtrosAlumnos.falt ? '' : '1';
  rellenarTablaAlumnos();
}
/* "Quitar filtros": borra la búsqueda y todos los filtros (no el orden) */
export function quitarFiltros() {
  estado.busquedaAlumnos = '';
  for (const clave of Object.keys(estado.filtrosAlumnos)) estado.filtrosAlumnos[clave] = '';
  const buscador = $('#aq');
  if (buscador) buscador.value = '';
  rellenarTablaAlumnos();
}
/* invierte el sentido del orden elegido */
export function invertirOrden() {
  estado.ordenAlumnos = { col: estado.ordenAlumnos.col, dir: -estado.ordenAlumnos.dir };
  rellenarTablaAlumnos();
}
/* escuchas que se arman una sola vez: el formulario avisa cuando cambia algo y la conexión apaga "Guardar" */
export function iniciarAlumnos() {
  const alCambiar = e => {
    if (e.target.closest('#aluForm')) actualizarFormulario();
  };
  document.addEventListener('input', alCambiar);
  document.addEventListener('change', alCambiar);
  addEventListener('online', actualizarFormulario);
  addEventListener('offline', actualizarFormulario);
  matchMedia('(min-width:900px)').addEventListener('change', () => {
    if (estado.pestana === 'alumnos' && !estado.alumnoEnEdicion) dibujarAlumnos();
  });
}

/* crea la ficha de cada nombre suelto de los turnos viejos y reemplaza el nombre por el id de la ficha */
export function crearFichasFaltantes() {
  const resolucion = resolverAlumnos(''),
    jobs = [];
  for (const [id, agenda] of Object.entries(estado.agendas)) {
    const copia = copiaProfunda({ clases: agenda.clases, exc: agenda.exc, cobros: agenda.cobros });
    let cambio = false;
    for (const clase of Object.values(copia.clases || {})) {
      const R2 = null;
      const ids = (clase.alumnos || []).map(n => {
        if (esIdDeAlumno(n)) return n;
        cambio = true;
        return resolucion.get(n);
      });
      clase.alumnos = [...new Set(ids.filter(Boolean))];
      void R2;
    }
    for (const excepcion of Object.values(copia.exc || {})) {
      for (const campo of ['ausentes', 'extra'])
        if (excepcion[campo])
          excepcion[campo] = excepcion[campo]
            .map(n => {
              if (esIdDeAlumno(n)) return n;
              cambio = true;
              return resolucion.get(n);
            })
            .filter(Boolean);
    }
    if (cambio) jobs.push([id, copia]);
  }
  guardarLote(
    b => {
      for (const [id, datos] of resolucion.creates) escribirAlumno(b, id, datos);
      for (const [id, agenda] of jobs) escribirAgenda(b, id, agenda);
    },
    `${pluralizar(resolucion.creates.length, 'ficha creada', 'fichas creadas')}. Completá el género de cada uno.`
  ).catch(() => {});
}
