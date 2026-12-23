/* Vista Alumnos (etapa 5b): tabla de alumnos (orden, filtros, búsqueda), alta/edición, "Completar datos" paso a paso y
   la ficha con las clases de un alumno.
   Qué exporta: dibujarAlumnos (arma la pantalla en #main), rellenarTablaAlumnos (rellena solo la tabla y los números,
   sin redibujar todo), dibujarFichaAlumno (ficha de clases),
   colaDeCompletar y validarTarjetaCompletar (cola y botón de "Completar datos"), tieneDatosFaltantes, clasesPorAlumno,
   categoriasPorMigrar / objetivosSugeridos / alumnosSinApellido (avisos de migración) y crearFichasFaltantes (crear
   fichas de los nombres sueltos), actualizarFormularioPago (enciende o apaga el "Desde" de la membresía).
   La membresía (1.4.0): "Pago" en el formulario, línea de pago en la ficha, "M" y filtro "Pago" en la tabla.
   Usa: js/estado.js (estado), js/util.js, js/reglas.js (categoriaPorId, GENEROS, OBJETIVOS, clasesDelDia…),
   js/firebase.js (guardarLote, escribirAlumno, escribirAgenda) y js/comunes.js (avisosHtml, encabezadoPaginaHtml,
   nombreDeAlumno, enlaceWhatsAppAlumno…).
   Lo llama: dibujar() en index.html cuando la pestaña es "alumnos"; los clics (compStart, aluVer, aluSort… son claves
   de la tabla "acciones", no nombres de funciones) siguen en index.html y usan estas funciones. */
import {
  $,
  escaparHtml,
  DIAS_CORTOS,
  DIAS_LARGOS,
  formatearFecha,
  parsearFecha,
  nombreDeMes,
  sumarMeses,
  ultimoDiaDelMes,
  sumarDias,
  diaDeSemana,
  fechaLarga,
  fechaConDia,
  fechaDiaMes,
  colorValido,
  opcionHtml,
  pluralizar,
  normalizarTexto,
  copiaProfunda
} from '../util.js?v=1.3.0';
import { estado } from '../estado.js?v=1.3.0';
import {
  categoriaPorId,
  listaCategorias,
  GENEROS,
  OBJETIVOS,
  esIdDeAlumno,
  clasesDelDia,
  puedeEditar,
  mesDe,
  mesesParaMembresia,
  membresiaVigente,
  turnosFijosPorSemana,
  descuentoMembresia,
  recuperacionesDe,
  faltaDeAlumno,
  DIAS_RECUPERACION
} from '../reglas.js?v=1.3.0';
import { guardarLote, escribirAlumno, escribirAgenda } from '../firebase.js?v=1.3.0';
import {
  HOY,
  compararAlumnos,
  separarNombre,
  nombreCompleto,
  avisosHtml,
  encabezadoPaginaHtml,
  nombreDeSedeDeClase,
  nombreDeInstructor,
  nombreDeAlumno,
  enlaceWhatsAppAlumno,
  resolverAlumnos
} from '../comunes.js?v=1.3.0';

/* ---------- Alumnos (instructores y Editor) ---------- */
/* orden de la tabla de Alumnos: x,y = [id,ficha]; los "sin cargar" van siempre al final */
const COLUMNAS_ALUMNOS = [
  ['nom', 'Nombre completo'],
  ['cat', 'Categoría'],
  ['gen', 'Género'],
  ['obj', 'Objetivo'],
  ['cla', 'Clases']
];
/* compara dos alumnos según la columna y el sentido elegidos en estado.as (cnt = clases por alumno) */
function ordenarAlumnos(entradaA, entradaB, cnt) {
  const { col, dir } = estado.ordenAlumnos,
    alumnoA = entradaA[1],
    alumnoB = entradaB[1];
  const key = campo =>
    col === 'cat'
      ? categoriaPorId(campo.cat)
        ? +campo.cat
        : null
      : col === 'gen'
        ? GENEROS[campo.genero]
          ? campo.genero === 'dama'
            ? 0
            : 1
          : null
        : col === 'obj'
          ? OBJETIVOS[campo.obj]
            ? campo.obj === 'comp'
              ? 0
              : 1
            : null
          : null;
  if (col === 'cla') {
    const porClases = ((cnt[entradaB[0]] || 0) - (cnt[entradaA[0]] || 0)) * dir;
    return porClases || compararAlumnos(alumnoA, alumnoB);
  }
  if (col !== 'nom') {
    const claveA = key(alumnoA),
      claveB = key(alumnoB);
    if (claveA === null && claveB !== null) return 1;
    if (claveB === null && claveA !== null) return -1;
    if (claveA !== null && claveA !== claveB) return (claveA - claveB) * dir;
  }
  return col === 'nom' ? compararAlumnos(alumnoA, alumnoB) * dir : compararAlumnos(alumnoA, alumnoB);
}
/* los títulos de la tabla de alumnos; los que se pueden ordenar son botones con aria-sort */
const encabezadoTablaAlumnos = () =>
  COLUMNAS_ALUMNOS.map(([columna, titulo]) => {
    const ordenada = estado.ordenAlumnos.col === columna,
      asc = columna === 'cla' ? estado.ordenAlumnos.dir === -1 : estado.ordenAlumnos.dir === 1;
    return `<th${columna === 'cla' ? ' class="num"' : ''} aria-sort="${
      ordenada ? (asc ? 'ascending' : 'descending') : 'none'
    }"><button class="thb${ordenada ? ' on' : ''}" data-a="aluSort" data-c="${columna}"
    title="${ordenada ? 'Invertir el orden' : 'Ordenar por ' + titulo.toLowerCase()}">${titulo}${
      ordenada
        ? ` <span class="ar"
    aria-hidden="true">${estado.ordenAlumnos.dir === 1 ? '▲' : '▼'}</span>`
        : ''
    }</button></th>`;
  }).join('') + '<th><span class="sr">Acciones</span></th>';
/* cuántos turnos tiene cada alumno (fijo o esporádico): { idAlumno: cantidad } */
export function clasesPorAlumno() {
  const porAlumno = {},
    inc = idAlumno => {
      porAlumno[idAlumno] = (porAlumno[idAlumno] || 0) + 1;
    };
  for (const agenda of Object.values(estado.agendas)) {
    for (const clase of Object.values(agenda.clases || {})) {
      if (clase.tipo === 'esp' ? clase.fecha < HOY : clase.hasta && clase.hasta < HOY) continue;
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
    return `<section class="card span4 comp done" id="compCard"><span class="ok-ic"
    aria-hidden="true">✓</span><h2>Completaste ${pluralizar(completar.saved, 'alumno', 'alumnos')}</h2><p
    class="sub">Todos los alumnos tienen categoría, género y objetivo.</p><div class="acts"><button class="pri"
    data-a="compEnd">Volver a la lista</button></div></section>`;
  const id = completar.q[0],
    alumno = estado.alumnos[id] || {},
    faltan = datosFaltantes(alumno),
    categoria = categoriaPorId(alumno.cat);
  const known = [
    !faltan.cat && categoria ? categoria.nombre : '',
    !faltan.gen ? GENEROS[alumno.genero] : '',
    !faltan.obj ? OBJETIVOS[alumno.obj] : ''
  ].filter(Boolean);
  const pct = Math.round((completar.saved / Math.max(1, completar.total)) * 100);
  return `<section class="card span4 comp" id="compCard" aria-label="Completar datos">
  <div class="ch"><span class="sub">Completar datos · alumno ${Math.min(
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
  title="Corregir nombre y apellido">✎</button></div>
  <div class="fg cnm" id="compNm" hidden><label>Nombre<input id="cN" value="${escaparHtml(alumno.nombre || '')}"
  autocomplete="off"></label><label>Apellido<input id="cA" value="${escaparHtml(alumno.apellido || '')}"
  autocomplete="off"></label></div>${
    known.length ? `<p class="sub">Ya cargado: ${escaparHtml(known.join(' · '))}</p>` : ''
  }
  ${
    faltan.cat
      ? `<fieldset class="seg cats-f"><legend>Categoría</legend>${listaCategorias()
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
      ? `<fieldset class="seg"><legend>Género</legend><label><input type="radio" name="cg"
  value="dama"> Dama</label><label><input type="radio" name="cg" value="caballero"> Caballero</label></fieldset>`
      : ''
  }
  ${
    faltan.obj
      ? `<fieldset class="seg"><legend>Objetivo</legend><label><input type="radio" name="co"
  value="comp"> Competitivo</label><label><input type="radio" name="co" value="recr"> Recreativo</label></fieldset>`
      : ''
  }
  <div class="acts"><button class="ghost" data-a="compEnd">Salir</button><button class="linkb"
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
/* la "M" que se ve junto al nombre de quien tiene membresía vigente */
const MARCA_MEMBRESIA = ' <span class="mb" title="Tiene membresía" aria-label="Tiene membresía">M</span>';
/* la membresía en curso de un alumno: su último período si todavía no terminó (abierto, o cerrado con fecha de hoy en
   adelante); null si no hay */
const membresiaEnCurso = alumno => {
  const periodos = Array.isArray(alumno?.membresias) ? alumno.membresias : [],
    ultimo = periodos[periodos.length - 1];
  return ultimo && (!ultimo.hasta || ultimo.hasta >= HOY) ? ultimo : null;
};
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
/* línea de pago de la ficha: "Membresía desde dic 2026 · 2 turnos fijos por semana → 15%" o "Paga por clase", más el
   historial de períodos ya cerrados */
function pagoFichaHtml(id, alumno) {
  const vigente = membresiaVigente(alumno, HOY),
    enCurso = membresiaEnCurso(alumno),
    turnos = turnosFijosPorSemana(id),
    descuento = descuentoMembresia(turnos, HOY),
    cerrados = (alumno.membresias || []).filter(periodo => periodo.hasta && periodo.hasta < HOY);
  const linea = vigente
    ? `Membresía desde ${nombreDeMes(mesDe(vigente.desde))}${
        vigente.hasta ? ' · hasta ' + nombreDeMes(mesDe(vigente.hasta)) : ''
      } · ${pluralizar(turnos, 'turno fijo', 'turnos fijos')} por semana → ${
        descuento ? descuento + '%' : 'sin descuento'
      }`
    : enCurso
      ? `Membresía desde ${nombreDeMes(mesDe(enCurso.desde))} (todavía no empezó)`
      : 'Paga por clase';
  return `<p class="sub pago">${escaparHtml(linea)}</p>${
    cerrados.length
      ? `<p class="sub pago">Historial: ${cerrados
          .map(periodo => nombreDeMes(mesDe(periodo.desde)) + ' – ' + nombreDeMes(mesDe(periodo.hasta)))
          .join(' · ')}</p>`
      : ''
  }`;
}
/* días hacia atrás que se muestran de las recuperaciones usadas o vencidas en la ficha (para no llenarla de
   historia) */
const DIAS_HISTORIAL_RECUPERACIONES = 60;
/* bloque "Recuperaciones" de la ficha: disponibles, usadas, vencidas, en espera (adeuda la cuota) y clases sin
   falta que las respalde; '' si no hay nada que mostrar */
function recuperacionesFichaHtml(id) {
  const info = recuperacionesDe(id, HOY),
    desde = formatearFecha(sumarDias(parsearFecha(HOY), -DIAS_HISTORIAL_RECUPERACIONES)),
    deLaFalta = recuperacion =>
      ` (falta del ${fechaDiaMes(recuperacion.fecha)} con ${nombreDeInstructor(recuperacion.idInstructor)})`,
    lineas = [
      ...info.disponibles.map(r => `Disponible · vence el ${fechaDiaMes(r.vence)}${deLaFalta(r)}`),
      ...info.usadas
        .filter(r => r.usadaEn.fecha >= desde)
        .map(r => `Usada el ${fechaDiaMes(r.usadaEn.fecha)} (falta del ${fechaDiaMes(r.fecha)})`),
      ...info.vencidas.filter(r => r.vence >= desde).map(r => `Vencida el ${fechaDiaMes(r.vence)}${deLaFalta(r)}`),
      ...info.enEspera
        .filter(r => r.vence >= desde)
        .map(r => `En espera hasta que pague la cuota${deLaFalta(r)}`)
    ].map(texto => `<li>${escaparHtml(texto)}</li>`);
  const motivoSinRespaldo = {
    espera: ': recuperación en espera (adeuda la cuota) · se cobra aparte',
    porClase: ': recuperación perdida (el mes pasó a por clase) · se cobra aparte',
    '': ' sin falta que la respalde: se cobra aparte'
  };
  for (const sinFalta of info.sinRespaldo)
    lineas.push(
      `<li class="rc-aviso">⚠ Clase del ${escaparHtml(fechaDiaMes(sinFalta.usadaEn.fecha))}` +
        `${motivoSinRespaldo[sinFalta.motivo || '']}</li>`
    );
  return lineas.length
    ? `<div><h3>Recuperaciones</h3><p class="sub">Se usan dentro de ${DIAS_RECUPERACION} días de la falta</p><ul
    class="rec-lista">${lineas.join('')}</ul></div>`
    : '';
}
/* dibuja la pantalla Alumnos: avisos, tarjeta de completar, ficha de alumno y tabla */
export function dibujarAlumnos() {
  const editando = estado.alumnoEnEdicion,
    alumno = editando && editando !== 'new' ? estado.alumnos[editando] : null,
    leg = estado.rol === 'admin' ? nombresSueltosViejos() : [];
  estado.cambiosSinGuardar = false;
  const stat = (id, etiqueta, lime) =>
    `<section class="card stat"><span class="k${lime ? ' lime' : ''}" id="${id}">0</span><span
    class="sub">${etiqueta}</span></section>`;
  $('#main').innerHTML =
    avisosHtml() +
    encabezadoPaginaHtml(
      'Alumnos',
      'Fichas con categoría y género. Se crean solas al cargar un nombre nuevo en una clase.',
      '<button class="pri" data-a="aluNew">+ Nuevo alumno</button>'
    ) +
    (estado.rol === 'admin' && Object.keys(categoriasPorMigrar()).length
      ? `<p class="note">Hay ${pluralizar(
          Object.keys(categoriasPorMigrar()).length,
          'alumno',
          'alumnos'
        )} con categorías del sistema anterior. Se convierten por el nombre (por ejemplo, "Iniciación" pasa a ` +
        `Inicial); los que no se reconozcan quedan sin categoría. <button class="linkb"
      data-a="catMig">Convertir categorías</button></p>`
      : '') +
    (estado.rol === 'admin' && Object.keys(objetivosSugeridos()).length
      ? `<p class="note">Podemos completar el objetivo de ${pluralizar(
          Object.keys(objetivosSugeridos()).length,
          'alumno',
          'alumnos'
        )} según el tipo de clase que tenían sus turnos. Quienes estaban en turnos de los dos tipos ` +
        `quedan para cargar a mano. <button class="linkb" data-a="objMig">Completar objetivos</button></p>`
      : '') +
    (estado.rol === 'admin' && Object.keys(alumnosSinApellido()).length
      ? (() => {
          const fichasSinApellido = alumnosSinApellido(),
            ejemplo = Object.entries(fichasSinApellido).sort(([, x], [, y]) =>
              x.apellido.localeCompare(y.apellido, 'es')
            )[0][1];
          return (
            `<p class="note">Hay ${pluralizar(
              Object.keys(fichasSinApellido).length,
              'alumno',
              'alumnos'
            )} con nombre y apellido juntos. Se pueden separar solos: la última palabra pasa a ser el ` +
            `apellido ` +
            `(por ejemplo, "${escaparHtml(ejemplo.nombre)}" y "${escaparHtml(ejemplo.apellido)}"). Los casos con dos ` +
            `apellidos o ` +
            `nombres compuestos se corrigen después con Editar. <button class="linkb"
          data-a="apeMig">Separar apellidos</button></p>`
          );
        })()
      : '') +
    (leg.length
      ? `<p class="note">Hay ${pluralizar(
          leg.length,
          'nombre cargado',
          'nombres cargados'
        )} en clases que todavía no ` +
        `${leg.length === 1 ? 'tiene' : 'tienen'} ficha (${escaparHtml(leg.slice(0, 4).join(', '))}${
          leg.length > 4 ? '…' : ''
        }). <button class="linkb" data-a="migrar">Crear sus fichas</button></p>`
      : '') +
    `<div class="bento">${stat('stT', 'alumnos')}${stat('stD', 'damas')}${stat('stC', 'caballeros')}<section
    class="card stat" id="stSBox"></section>
  ${
    estado.completar
      ? tarjetaCompletarHtml()
      : editando
        ? `<section class="card span4" id="aluForm"><h2>${alumno ? 'Editar alumno' : 'Nuevo alumno'}</h2>
    <div class="fg"><label>Nombre<input id="uN" value="${escaparHtml(alumno?.nombre || '')}"
    autocomplete="off"></label><label>Apellido<input id="uA" value="${escaparHtml(alumno?.apellido || '')}"
    autocomplete="off"></label>
    <label>WhatsApp (opcional)<input id="uT" type="tel" inputmode="tel" value="${escaparHtml(alumno?.telefono || '')}"
    placeholder="11 2345-6789" autocomplete="off"><span class="hint">Con código de área, sin 0 ni 15. ` +
          `Lo ven solo los ` +
          `instructores.</span></label>
    <label>Categoría<select id="uC">${opcionHtml('', 'Sin categoría', alumno?.cat || '')}${listaCategorias()
      .map(k => opcionHtml(k.id, k.nombre, alumno?.cat || ''))
      .join('')}</select></label>
    <fieldset class="seg"><legend>Género</legend><label><input type="radio" name="ug"
    value="dama"${alumno?.genero === 'dama' ? ' checked' : ''}> Dama</label><label><input type="radio" name="ug"
    value="caballero"${alumno?.genero === 'caballero' ? ' checked' : ''}> Caballero</label></fieldset>
    <fieldset class="seg"><legend>Objetivo</legend><label><input type="radio" name="uo"
    value="comp"${alumno?.obj === 'comp' ? ' checked' : ''}> Competitivo</label><label><input type="radio" name="uo"
    value="recr"${alumno?.obj === 'recr' ? ' checked' : ''}> Recreativo</label></fieldset>
    ${pagoFormularioHtml(alumno)}</div>
    <div class="acts">${
      alumno
        ? `<button class="dang" data-a="aluDel">${
            estado.alumnoPorBorrar === editando ? '¿Seguro? Tocá de nuevo' : 'Eliminar'
          }</button>`
        : ''
    }<span class="sp"></span><button class="ghost"
    data-a="aluCancel">Cancelar</button><button class="pri" data-a="aluSave">Guardar</button></div></section>`
        : estado.alumnoAbierto && estado.alumnos[estado.alumnoAbierto]
          ? dibujarFichaAlumno(estado.alumnoAbierto)
          : ''
  }
  <section class="card span4"><div class="fl" style="margin:0"><label style="flex:2 1 260px">Buscar<input id="aq"
  value="${escaparHtml(estado.busquedaAlumnos)}" placeholder="Nombre o apellido" autocomplete="off"></label>
  <label>Categoría<select data-af="cat">${opcionHtml('', 'Todas', estado.filtrosAlumnos.cat)}${listaCategorias()
    .map(k => opcionHtml(k.id, k.nombre, estado.filtrosAlumnos.cat))
    .join('')}${opcionHtml('-', 'Sin categoría', estado.filtrosAlumnos.cat)}</select></label>
  <label>Género<select data-af="gen">${opcionHtml('', 'Todos', estado.filtrosAlumnos.gen)}${opcionHtml(
    'dama',
    'Damas',
    estado.filtrosAlumnos.gen
  )}${opcionHtml('caballero', 'Caballeros', estado.filtrosAlumnos.gen)}${opcionHtml(
    '-',
    'Sin cargar',
    estado.filtrosAlumnos.gen
  )}</select></label>
  <label>Objetivo<select data-af="obj">${opcionHtml('', 'Todos', estado.filtrosAlumnos.obj)}${opcionHtml(
    'comp',
    'Competitivo',
    estado.filtrosAlumnos.obj
  )}${opcionHtml('recr', 'Recreativo', estado.filtrosAlumnos.obj)}${opcionHtml(
    '-',
    'Sin cargar',
    estado.filtrosAlumnos.obj
  )}</select></label>
  <label>Pago<select data-af="pago">${opcionHtml('', 'Todos', estado.filtrosAlumnos.pago)}${opcionHtml(
    'membresia',
    'Membresía',
    estado.filtrosAlumnos.pago
  )}${opcionHtml('clase', 'Por clase', estado.filtrosAlumnos.pago)}</select></label>
  <label class="osel">Ordenar por<select data-as>${[
    ['nom', 'Apellido (A → Z)'],
    ['cat', 'Categoría (1ra primero)'],
    ['gen', 'Género (damas primero)'],
    ['obj', 'Objetivo (competitivo primero)'],
    ['cla', 'Clases (más clases primero)']
  ]
    .map(([v, t]) => opcionHtml(v, t, estado.ordenAlumnos.col))
    .join('')}</select></label><button class="ghost inv" data-a="aluInv" aria-label="Invertir el orden"
    title="Invertir el orden" aria-pressed="${estado.ordenAlumnos.dir === -1}">⇅</button></div>
  <p class="sub" id="aluSum"></p>
  <div class="scroll"><table class="tbl stack"><thead><tr id="aluHead">${encabezadoTablaAlumnos()}</tr></thead><tbody
  id="aluBody"></tbody></table></div></section></div>`;
  rellenarTablaAlumnos();
  if (editando) setTimeout(() => $('#uN')?.focus(), 20);
}
/* panel con las clases de un alumno (staff) */
export function dibujarFichaAlumno(id) {
  const alumno = estado.alumnos[id],
    categoria = categoriaPorId(alumno.cat),
    hoyFecha = parsearFecha(HOY);
  const fixed = [];
  for (const [idInstructor, agenda] of Object.entries(estado.agendas))
    for (const clase of Object.values(agenda.clases || {}))
      if (clase.tipo !== 'esp' && (clase.alumnos || []).includes(id) && (!clase.hasta || clase.hasta >= HOY))
        fixed.push({ iid: idInstructor, c: clase });
  fixed.sort((x, y) => x.c.dia - y.c.dia || String(x.c.hora).localeCompare(String(y.c.hora)));
  /* próximas 4 semanas, más las esporádicas cargadas para más adelante */
  const fut = new Set();
  for (let i = 0; i < 28; i++) fut.add(formatearFecha(sumarDias(hoyFecha, i)));
  for (const agenda of Object.values(estado.agendas)) {
    for (const [clave, excepcion] of Object.entries(agenda.exc || {})) {
      const fechaTexto = clave.split('|')[1];
      if (fechaTexto >= HOY && (excepcion.extra || []).includes(id)) fut.add(fechaTexto);
    }
    for (const clase of Object.values(agenda.clases || {}))
      if (clase.tipo === 'esp' && clase.fecha >= HOY && (clase.alumnos || []).includes(id)) fut.add(clase.fecha);
  }
  const byT = (ocurrenciaA, ocurrenciaB) =>
    ocurrenciaA.fechaTexto.localeCompare(ocurrenciaB.fechaTexto) ||
    String(ocurrenciaA.hora).localeCompare(String(ocurrenciaB.hora));
  const prox = [];
  for (const fechaTexto of fut)
    for (const ocurrencia of clasesDelDia(fechaTexto))
      if (ocurrencia.alumnosQueVan.includes(id) || faltaDeAlumno(ocurrencia, id)) prox.push(ocurrencia);
  prox.sort(byT);
  const falt = [];
  for (let i = 1; i <= 28; i++) {
    const fechaTexto = formatearFecha(sumarDias(hoyFecha, -i));
    for (const ocurrencia of clasesDelDia(fechaTexto))
      if (faltaDeAlumno(ocurrencia, id) && !ocurrencia.cancelada) falt.push(ocurrencia);
  }
  falt.sort((x, y) => byT(y, x));
  const when = ocurrencia => {
    const fecha = parsearFecha(ocurrencia.fechaTexto);
    return `<span class="hh">${escaparHtml(ocurrencia.hora)}<br><span
    class="sub">${DIAS_CORTOS[diaDeSemana(fecha)]} ${fecha.getDate()}/${fecha.getMonth() + 1}</span></span>`;
  };
  const repDe = ocurrencia => {
    const reemplazos = ocurrencia.excepcion?.reemp || {};
    const idAusente = reemplazos[id];
    const idReemplazo = Object.keys(reemplazos).find(x => reemplazos[x] === id);
    return { ab: idAusente, rr: idReemplazo };
  };
  const row = (ocurrencia, situacion) =>
    `<li class="it">${when(ocurrencia)}<div class="ii"><b>${escaparHtml(
      nombreDeSedeDeClase(ocurrencia.clase) || 'Clase'
    )}${situacion}</b><span
    class="sub">con ${escaparHtml(nombreDeInstructor(ocurrencia.idInstructor))}</span></div>${
      puedeEditar(ocurrencia.idInstructor)
        ? `<button class="ghost"
    data-a="aluAbrir" data-i="${escaparHtml(ocurrencia.idInstructor)}" data-c="${escaparHtml(ocurrencia.idClase)}"
    data-d="${escaparHtml(ocurrencia.fechaTexto)}"
    title="Abrir la clase del ${escaparHtml(fechaLarga(ocurrencia.fechaTexto))}">Abrir</button>`
        : ''
    }</li>`;
  const stOf = ocurrencia => {
    const { ab: idAusente, rr: idReemplazo } = repDe(ocurrencia);
    if (ocurrencia.cancelada) return '<span class="st no">Cancelada</span>';
    if (faltaDeAlumno(ocurrencia, id))
      return `<span class="st au">Falta</span>${
        idReemplazo
          ? `<span
      class="sub"> · reemplazo: ${escaparHtml(nombreDeAlumno(idReemplazo))}</span>`
          : ''
      }`;
    if (idAusente)
      return `<span class="st rc">Reemplazo</span><span
      class="sub"> · de ${escaparHtml(nombreDeAlumno(idAusente))}</span>`;
    if (ocurrencia.esporadicos.includes(id)) return '<span class="st rc">Esporádico</span>';
    return '<span class="st ok">Fijo</span>';
  };
  const info = [
    categoria ? categoria.nombre : 'Sin categoría',
    GENEROS[alumno.genero] || '',
    OBJETIVOS[alumno.obj] || '',
    alumno.telefono ? 'WhatsApp ' + alumno.telefono : 'Sin teléfono'
  ]
    .filter(Boolean)
    .join(' · ');
  return `<section class="card span4" id="aluVer" aria-label="Clases de ${escaparHtml(nombreCompleto(alumno))}">
  <div class="av-h"><div><h2>${escaparHtml(nombreCompleto(alumno) || 'Alumno')}</h2><p
  class="sub">${escaparHtml(info)}</p>${pagoFichaHtml(id, alumno)}</div>
  <div class="acts">${enlaceWhatsAppAlumno(id, 'wa', 'WhatsApp')}<button class="ghost" data-a="aluEdit"
  data-id="${escaparHtml(id)}">Editar</button><button class="ghost" data-a="aluVerX">Cerrar</button></div></div>
  <div class="av-g">
  <div><h3>Turnos fijos</h3><p class="sub">${pluralizar(fixed.length, 'turno', 'turnos')}${(() => {
    const cantidad = (clasesPorAlumno()[id] || 0) - fixed.length;
    return cantidad > 0
      ? ` · además, ${pluralizar(cantidad, 'clase suelta', 'clases sueltas')} (esporádico o reemplazo)`
      : '';
  })()}</p>${
    fixed.length
      ? `<ul class="fixed">${fixed
          .map(
            ({ iid: idInstructor, c }) =>
              `<li><b>${DIAS_LARGOS[+c.dia]} ` +
              `${escaparHtml(c.hora)}</b><span>${escaparHtml(nombreDeSedeDeClase(c))}</span><span
  class="sub">con ${escaparHtml(nombreDeInstructor(idInstructor))}${
    c.desde > HOY ? ' · desde el ' + escaparHtml(fechaLarga(c.desde)) : ''
  }${c.hasta ? ' · hasta el ' + escaparHtml(fechaLarga(c.hasta)) : ''}</span></li>`
          )
          .join('')}</ul>`
      : '<p class="empty">No tiene turnos fijos.</p>'
  }</div>
  <div><h3>Próximas clases</h3><p class="sub">Las próximas 4 semanas</p>${
    prox.length
      ? `<ul
  class="dl">${prox.map(o => row(o, stOf(o))).join('')}</ul>`
      : '<p class="empty">No tiene clases en las próximas 4 ' + 'semanas.</p>'
  }</div>
  <div><h3>Faltas recientes</h3><p class="sub">Las últimas 4 semanas</p>${
    falt.length
      ? `<ul
  class="dl">${falt.map(o => row(o, stOf(o))).join('')}</ul>`
      : '<p class="empty">No faltó en las últimas 4 semanas.</p>'
  }</div>
  ${recuperacionesFichaHtml(id)}
  </div></section>`;
}
/* botón 'Sin cargar ›' que abre 'Completar' para ese alumno */
const botonSinCargarHtml = id =>
  `<button class="miss" data-a="compStart" data-id="${escaparHtml(id)}"
  title="Completar los datos de este alumno">Sin ` + `cargar ›</button>`;
/* llena la tabla de alumnos (ordenada y filtrada) sin redibujar toda la pantalla */
export function rellenarTablaAlumnos() {
  const body = $('#aluBody');
  if (!body) return;
  const all = Object.values(estado.alumnos),
    setK = (id, valor) => {
      const elemento = $('#' + id);
      if (elemento) elemento.textContent = valor;
    };
  setK('stT', all.length);
  setK('stD', all.filter(a => a.genero === 'dama').length);
  setK('stC', all.filter(a => a.genero === 'caballero').length);
  const nInc = all.filter(tieneDatosFaltantes).length,
    cajaOrden = $('#stSBox');
  if (cajaOrden)
    cajaOrden.innerHTML = nInc
      ? `<span class="k lime">${nInc}</span><span class="sub">datos sin cargar</span>${
          estado.completar ? '' : '<button class="linkb cta" data-a="compStart">Completar →</button>'
        }`
      : `<span class="k lime ok-k">✓ Todo completo</span><span class="sub">todos los alumnos tienen sus datos</span>`;
  const palabras = normalizarTexto(estado.busquedaAlumnos).split(' ').filter(Boolean),
    cnt = clasesPorAlumno();
  const list = Object.entries(estado.alumnos)
    .filter(([, a]) => {
      const nombre = normalizarTexto(nombreCompleto(a));
      return (
        palabras.every(w => nombre.includes(w)) &&
        (!estado.filtrosAlumnos.cat ||
          (estado.filtrosAlumnos.cat === '-' ? !categoriaPorId(a.cat) : a.cat === estado.filtrosAlumnos.cat)) &&
        (!estado.filtrosAlumnos.gen ||
          (estado.filtrosAlumnos.gen === '-' ? !GENEROS[a.genero] : a.genero === estado.filtrosAlumnos.gen)) &&
        (!estado.filtrosAlumnos.obj ||
          (estado.filtrosAlumnos.obj === '-' ? !OBJETIVOS[a.obj] : a.obj === estado.filtrosAlumnos.obj)) &&
        (!estado.filtrosAlumnos.pago || (estado.filtrosAlumnos.pago === 'membresia') === !!membresiaVigente(a, HOY))
      );
    })
    .sort((x, y) => ordenarAlumnos(x, y, cnt));
  const encabezado = $('#aluHead');
  if (encabezado) encabezado.innerHTML = encabezadoTablaAlumnos();
  const botonInvertir = $('.inv[data-a=aluInv]');
  if (botonInvertir) {
    botonInvertir.setAttribute('aria-pressed', estado.ordenAlumnos.dir === -1);
    const selectorOrden = $('select[data-as]');
    if (selectorOrden) selectorOrden.value = estado.ordenAlumnos.col;
  }
  const damas = list.filter(([, a]) => a.genero === 'dama').length,
    caballeros = list.filter(([, a]) => a.genero === 'caballero').length;
  $('#aluSum').textContent =
    `${pluralizar(list.length, 'alumno', 'alumnos')} en la lista · ${pluralizar(damas, 'dama', 'damas')} · ${pluralizar(
      caballeros,
      'caballero',
      'caballeros'
    )}`;
  body.innerHTML = list.length
    ? list
        .map(([id, a]) => {
          const categoria = categoriaPorId(a.cat);
          return `<tr><td data-l="Nombre"><b>${escaparHtml(nombreCompleto(a))}</b>${
            membresiaVigente(a, HOY) ? MARCA_MEMBRESIA : ''
          }</td><td
          data-l="Categoría">${
            categoria
              ? `<span class="badge"
          style="--c:${colorValido(categoria.color)}">${escaparHtml(categoria.nombre)}</span>`
              : botonSinCargarHtml(id)
          }</td><td
          data-l="Género">${GENEROS[a.genero] || botonSinCargarHtml(id)}</td><td
          data-l="Objetivo">${
            OBJETIVOS[a.obj] ? `<span class="ob ${a.obj}">${OBJETIVOS[a.obj]}</span>` : botonSinCargarHtml(id)
          }</td><td data-l="Clases" class="num"><button class="cnt" data-a="aluVer"
          data-id="${escaparHtml(id)}" aria-label="Ver las clases de ${escaparHtml(nombreCompleto(a))}"
          title="Ver sus clases">${cnt[id] || 0}</button></td><td data-l=""><button class="ghost" data-a="aluEdit"
          data-id="${escaparHtml(id)}">Editar</button></td></tr>`;
        })
        .join('')
    : `<tr><td colspan="6" class="muted">${
        Object.keys(estado.alumnos).length
          ? 'Ningún alumno coincide con la búsqueda.'
          : 'Todavía no hay alumnos. Se crean solos al cargarlos en una clase, o con "+ Nuevo alumno".'
      }</td></tr>`;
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
