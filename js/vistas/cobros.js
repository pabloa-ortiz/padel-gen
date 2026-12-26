/* Vista Cobros (1.4.0 · C4, rehecha en 2.0 · C6): cuánto debe cada alumno en el mes: la cuota de la membresía y las
   clases sueltas. Tiene tres pestañas (Alumnos, Cancha y Comisiones). La de Alumnos arma, de arriba a abajo: "Lo que
   deben" (la tarjeta hueso con quién debe y desde cuándo), "Cobrado hasta hoy", "Membresías del mes" y "Todos los
   alumnos" (la tabla de siempre). La ventana "Anotar deuda" está en js/vistas/anotar-deuda.js.
   ¿Dónde cambio…? el texto de una tarjeta de arriba → deudoresHtml / cobradoHtml / membresiasHtml; las columnas de la
   tabla → COLUMNAS_COBROS; el orden de "Lo que deben" → fechaDeDeuda; las pestañas → selectorDeCobrosHtml.
   Qué exporta: dibujarCobros (arma la pantalla en #main), rellenarTablaCobros (rellena solo las tarjetas, la tabla y el
   detalle, sin redibujar todo), irAlMesDeCobros (‹ ›), verCobro / cerrarCobro (abrir y cerrar el detalle de un alumno),
   ordenarCobros / invertirOrdenCobros, recalcularCuota (vuelve a congelar la cuota de un alumno, con doble toque),
   alternarAdeuda (la casilla "Adeuda" del mes), alternarAdeudaClase (la casilla "Adeuda" de una clase puntual, en el
   detalle), pagarElMes (el botón "Pagó el mes", doble toque: saca la marca del mes y todas las clases marcadas),
   alternarSoloDeudores (el filtro) y volverAMembresia (doble toque).
   Canchas y Ganancias (1.5.0, C3 y C4): arriba va el selector "Alumnos | Canchas | Ganancias" (irAVistaDeCobros,
   estado.vistaDeCobros); "Canchas" la dibuja js/vistas/cobros-canchas.js y "Ganancias" js/vistas/cobros-ganancias.js,
   con el mismo mes y el mismo instructor.
   Qué hace al abrirse: congela las cuotas que falten (cuotasPendientesDeCongelar de js/cobros.js) en las agendas que el
   usuario puede escribir y anota en porClase a los miembros que adeudan pasado el día 10; las demás se muestran
   "estimadas" o calculadas. No toca nada más.
   Usa: js/estado.js (estado), js/util.js, js/reglas.js (permisos, sedes), js/cobros.js (el cálculo),
   js/firebase.js (guardarLote, escribirAgenda) y js/comunes.js (HOY, encabezadoSeccionHtml, nombres…).
   Lo llama: dibujar() y refrescar() en index.html cuando la pestaña es "cobros"; los clics (cobVer, cobSort… son claves
   de la tabla "acciones", no nombres de funciones) siguen en index.html y usan estas funciones. */
import {
  $,
  escaparHtml,
  DIAS_CORTOS,
  copiaProfunda,
  fechaConDia,
  fechaDiaMes,
  formatearPrecio,
  nombreDeMes,
  normalizarTexto,
  parsearFecha,
  opcionHtml,
  pluralizar,
  sumarMeses
} from '../util.js?v=1.5.0';
import { estado } from '../estado.js?v=1.5.0';
import {
  DIA_LIMITE_MEMBRESIA,
  diaDePasoAPorClase,
  limiteDeMembresia,
  mesDe,
  puedeEditar,
  recuperacionesDe,
  sedePorId
} from '../reglas.js?v=1.5.0';
import { cobrosDelMes, congelarCuota, cuotasPendientesDeCongelar } from '../cobros.js?v=1.5.0';
import { guardarLote, escribirAgenda } from '../firebase.js?v=1.5.0';
import { icono } from '../iconos.js?v=1.5.0';
import { dibujarCanchas, rellenarCanchas } from './cobros-canchas.js?v=1.5.0';
import { dibujarGanancias, rellenarGanancias } from './cobros-ganancias.js?v=1.5.0';
import {
  HOY,
  avisosHtml,
  compararAlumnos,
  encabezadoSeccionHtml,
  subtituloDeCobrosHtml,
  listaInstructores,
  mostrarAviso,
  nombreCompleto,
  nombreDeInstructor
} from '../comunes.js?v=1.5.0';

/* columnas de la tabla: [clave, título, ¿es número?]. En el celular solo se ven Alumno, Adeuda y Total. */
const COLUMNAS_COBROS = [
  ['nom', 'Alumno', false],
  ['ade', 'Adeuda', false],
  ['cuo', 'Cuota', true],
  ['cla', 'Clases sueltas', true],
  ['fal', 'Faltas', true],
  ['tot', 'Total del mes', true],
  ['alf', 'Debe hasta hoy', true],
  ['dan', 'Deuda anterior', true]
];
/* columnas que se ven también en el celular */
const COLUMNAS_DEL_CELULAR = ['nom', 'ade', 'tot'];
/* qué cuotas ya se intentaron guardar en esta sesión (así una escritura que falla no se repite sin parar) */
const cuotasIntentadas = new Set();
/* mes que se está viendo ('AAAA-MM'): el que eligió el usuario o el mes en curso */
export const mesVisible = () => estado.mesDeCobros || mesDe(HOY);
/* ids de los instructores cuyos cobros se ven: el propio (instructor), o todos / el elegido (Editor) */
export const instructoresVisibles = () =>
  estado.rol === 'inst'
    ? [estado.miIdInstructor].filter(id => estado.agendas[id])
    : estado.instructorDeCobros && estado.agendas[estado.instructorDeCobros]
      ? [estado.instructorDeCobros]
      : listaInstructores().map(([id]) => id);
/* clave de una fila ('idInstructor|idAlumno') */
export const claveDeFila = fila => fila.idInstructor + '|' + fila.idAlumno;
/* nombre para mostrar de una fila: la ficha, o el nombre suelto de un turno viejo (sin ficha) */
export const nombreDeFila = fila =>
  fila.sinFicha ? fila.idAlumno : nombreCompleto(estado.alumnos[fila.idAlumno]) || 'Alumno';
/* ¿la fila tiene deuda? (la marca "Adeuda" del mes, clases marcadas, marcas de clase que ya no figuran o deuda de meses
   anteriores) */
export const tieneDeuda = fila =>
  fila.adeuda || fila.debe > 0 || fila.deudaAnterior > 0 || fila.marcasHuerfanas.length > 0;
/* ¿no hay internet? Con el celular o la compu sin conexión se apagan las marcas y los botones que guardan */
export const sinConexion = () => navigator.onLine === false;
/* todas las filas del mes de los instructores que se ven: una por alumno y por instructor, sin filtrar */
export const filasSinFiltrar = () =>
  instructoresVisibles().flatMap(idInstructor => cobrosDelMes(mesVisible(), idInstructor, HOY));
/* las filas del mes, filtradas por el buscador y "Solo deudores" y ordenadas */
function filasDelMes(todas) {
  const palabras = normalizarTexto(estado.busquedaCobros).split(' ').filter(Boolean),
    filas = todas;
  const { col, dir } = estado.ordenCobros,
    valor = fila =>
      ({
        cuo: fila.cuota ? fila.cuota.total : 0,
        cla: fila.clasesSueltas,
        fal: fila.faltas,
        tot: fila.total,
        alf: fila.aLaFecha,
        dan: fila.deudaAnterior,
        ade: fila.adeuda ? 2 : fila.clasesAdeudadas > 0 ? 1 : 0
      })[col];
  return filas
    .filter(fila => !estado.soloDeudoresCobros || tieneDeuda(fila))
    .filter(fila => palabras.every(palabra => normalizarTexto(nombreDeFila(fila)).includes(palabra)))
    .sort((filaA, filaB) => {
      const porNombre = fila => (fila.sinFicha ? { nombre: fila.idAlumno } : estado.alumnos[fila.idAlumno] || {});
      const nombres = compararAlumnos(porNombre(filaA), porNombre(filaB));
      return col === 'nom' ? nombres * dir : (valor(filaB) - valor(filaA)) * dir || nombres;
    });
}
const MARCA_MEMBRESIA = ' <span class="mb" title="Tiene membresía" aria-label="Tiene membresía">M</span>';
/* ---------- guardar lo que falte: cuotas y pasos a por clase ---------- */
/* la entrada de un mes en agenda.cobros (la crea si no existe) */
const entradaDelMes = (agenda, mes) => {
  agenda.cobros = agenda.cobros || {};
  agenda.cobros[mes] = agenda.cobros[mes] || { creada: HOY };
  return agenda.cobros[mes];
};
/* saca del mes lo que quedó vacío (adeuda, porClase, adeudaClase, el mes entero) para no guardar campos vacíos */
function limpiarEntradaDelMes(agenda, mes) {
  const entrada = agenda.cobros?.[mes];
  if (!entrada) return;
  for (const idAlumno of Object.keys(entrada.adeudaClase || {}))
    if (!Object.keys(entrada.adeudaClase[idAlumno] || {}).length) delete entrada.adeudaClase[idAlumno];
  for (const campo of ['adeuda', 'porClase', 'adeudaClase'])
    if (entrada[campo] && !Object.keys(entrada[campo]).length) delete entrada[campo];
  if (!Object.keys(entrada.cuotas || {}).length && !entrada.adeuda && !entrada.porClase && !entrada.adeudaClase)
    delete agenda.cobros[mes];
}
/* miembros marcados "Adeuda" que ya pasaron a por clase (pasado el día 10) y todavía no lo tienen anotado en porClase,
   en las agendas que el usuario puede escribir: [{ idInstructor, idAlumno }] */
function pasosAPorClasePendientes(mes, idsEscribibles) {
  const pendientes = [];
  if (mes > mesDe(HOY) || HOY < diaDePasoAPorClase(mes)) return pendientes;
  for (const idInstructor of idsEscribibles) {
    const datos = estado.agendas[idInstructor]?.cobros?.[mes];
    for (const idAlumno of Object.keys(datos?.adeuda || {})) {
      if (datos.porClase?.[idAlumno] || cuotasIntentadas.has(`paso|${mes}|${idInstructor}|${idAlumno}`)) continue;
      if (datos.cuotas?.[idAlumno] || congelarCuota(idInstructor, idAlumno, mes, HOY))
        pendientes.push({ idInstructor, idAlumno });
    }
  }
  return pendientes;
}
/* guarda en cobros[mes] las cuotas pendientes y los pasos a por clase de las agendas que el usuario puede escribir */
function guardarPendientes(mes) {
  const idsEscribibles = instructoresVisibles().filter(puedeEditar),
    pendientes = cuotasPendientesDeCongelar(mes, HOY, idsEscribibles).filter(
      p => !cuotasIntentadas.has(`${mes}|${p.idInstructor}|${p.idAlumno}`)
    ),
    pasos = pasosAPorClasePendientes(mes, idsEscribibles);
  if (!pendientes.length && !pasos.length) return;
  const agendas = {},
    copiaDe = idInstructor =>
      (agendas[idInstructor] = agendas[idInstructor] || copiaProfunda(estado.agendas[idInstructor]));
  for (const { idInstructor, idAlumno, cuota } of pendientes) {
    cuotasIntentadas.add(`${mes}|${idInstructor}|${idAlumno}`);
    const entrada = entradaDelMes(copiaDe(idInstructor), mes);
    entrada.cuotas = entrada.cuotas || {};
    entrada.cuotas[idAlumno] = cuota;
  }
  for (const { idInstructor, idAlumno } of pasos) {
    cuotasIntentadas.add(`paso|${mes}|${idInstructor}|${idAlumno}`);
    const entrada = entradaDelMes(copiaDe(idInstructor), mes);
    entrada.porClase = entrada.porClase || {};
    entrada.porClase[idAlumno] = diaDePasoAPorClase(mes);
  }
  guardarLote(b => {
    for (const [id, agenda] of Object.entries(agendas)) escribirAgenda(b, id, agenda);
  }).catch(() => {});
}
/* ---------- la marca "Adeuda" ---------- */
/* Tocar la casilla "Adeuda" de una fila ('idInstructor|idAlumno'): pone o saca la marca y guarda al instante. Solo el
   mes en curso y los anteriores, y solo en la agenda que el usuario puede escribir. Si el alumno es miembro y ya pasó
   el día 10, antes de cambiar la marca se anota que pasó a por clase (así sacar la marca después no lo devuelve a la
   cuota). */
export function alternarAdeuda(clave) {
  const [idInstructor, idAlumno] = clave.split('|'),
    mes = mesVisible(),
    agenda = estado.agendas[idInstructor];
  if (!agenda || !puedeEditar(idInstructor) || mes > mesDe(HOY)) return;
  const copia = copiaProfunda(agenda),
    entrada = entradaDelMes(copia, mes),
    marcada = !!entrada.adeuda?.[idAlumno],
    esMiembro = !!entrada.cuotas?.[idAlumno] || !!congelarCuota(idInstructor, idAlumno, mes, HOY);
  if (esMiembro && HOY >= diaDePasoAPorClase(mes)) {
    entrada.porClase = entrada.porClase || {};
    entrada.porClase[idAlumno] = entrada.porClase[idAlumno] || diaDePasoAPorClase(mes);
  }
  if (marcada) delete entrada.adeuda[idAlumno];
  else {
    entrada.adeuda = entrada.adeuda || {};
    entrada.adeuda[idAlumno] = true;
  }
  limpiarEntradaDelMes(copia, mes);
  guardarLote(b => escribirAgenda(b, idInstructor, copia)).catch(() => {});
}
/* Tocar la casilla "Adeuda" de una clase puntual del detalle (clave 'idInstructor|idAlumno|idClase|AAAA-MM-DD'):
   pone o saca la marca y guarda al instante en cobros[mes de la fecha].adeudaClase[idAlumno]['idClase|fecha']. Solo en
   la agenda que el usuario puede escribir, solo en fechas de hoy o anteriores (para poner la marca) y no mientras el
   mes entero figure como adeudado (la marca del mes gana: las clases quedan guardadas pero no suman). No cambia el
   paso a por clase ni las recuperaciones: eso depende solo de la marca del mes. */
export function alternarAdeudaClase(clave) {
  const [idInstructor, idAlumno, idClase, fecha] = clave.split('|'),
    mes = mesDe(fecha || ''),
    agenda = estado.agendas[idInstructor];
  if (!agenda || !fecha || !puedeEditar(idInstructor) || mes > mesDe(HOY)) return;
  const marcada = !!agenda.cobros?.[mes]?.adeudaClase?.[idAlumno]?.[idClase + '|' + fecha];
  if ((!marcada && fecha > HOY) || agenda.cobros?.[mes]?.adeuda?.[idAlumno]) return;
  const copia = copiaProfunda(agenda),
    entrada = entradaDelMes(copia, mes);
  entrada.adeudaClase = entrada.adeudaClase || {};
  entrada.adeudaClase[idAlumno] = entrada.adeudaClase[idAlumno] || {};
  if (marcada) delete entrada.adeudaClase[idAlumno][idClase + '|' + fecha];
  else entrada.adeudaClase[idAlumno][idClase + '|' + fecha] = true;
  limpiarEntradaDelMes(copia, mes);
  guardarLote(b => escribirAgenda(b, idInstructor, copia)).catch(() => {});
}
/* "Pagó el mes" (1.4.0 · C6): el primer toque pide confirmar; el segundo borra de una vez todas las deudas de ese
   alumno en ese mes con ese instructor: la marca del mes y todas las clases marcadas (también las que ya no figuran).
   La deuda de meses anteriores no se toca. Si es miembro y ya pasó el día 10 se anota que pasó a por clase (igual que
   al sacar la casilla del mes), así que no vuelve solo a la cuota; "Volver a membresía" lo devuelve. */
export function pagarElMes(clave) {
  if (estado.pagarMes !== clave) {
    estado.pagarMes = clave;
    rellenarTablaCobros();
    return;
  }
  const [idInstructor, idAlumno] = clave.split('|'),
    mes = mesVisible(),
    agenda = estado.agendas[idInstructor];
  estado.pagarMes = '';
  if (!agenda || !puedeEditar(idInstructor) || mes > mesDe(HOY)) return;
  const copia = copiaProfunda(agenda),
    entrada = entradaDelMes(copia, mes),
    esMiembro = !!entrada.cuotas?.[idAlumno] || !!congelarCuota(idInstructor, idAlumno, mes, HOY);
  if (esMiembro && entrada.adeuda?.[idAlumno] && HOY >= diaDePasoAPorClase(mes)) {
    entrada.porClase = entrada.porClase || {};
    entrada.porClase[idAlumno] = entrada.porClase[idAlumno] || diaDePasoAPorClase(mes);
  }
  if (entrada.adeuda) delete entrada.adeuda[idAlumno];
  if (entrada.adeudaClase) delete entrada.adeudaClase[idAlumno];
  limpiarEntradaDelMes(copia, mes);
  guardarLote(b => escribirAgenda(b, idInstructor, copia), 'Mes marcado como pagado').catch(() => {});
}
/* "Cancelar" de "Pagó el mes": deja el detalle abierto y saca el pedido de confirmación */
export function cancelarPagarElMes() {
  estado.pagarMes = '';
  rellenarTablaCobros();
}
/* el filtro "Solo deudores" (prende y apaga) */
export function alternarSoloDeudores() {
  estado.soloDeudoresCobros = !estado.soloDeudoresCobros;
  estado.cobroAbierto = '';
  rellenarTablaCobros();
}
/* "Volver a membresía": el primer toque pide confirmar; el segundo borra porClase de ese alumno en ese mes y vuelve a
   valer la cuota (la marca "Adeuda" queda como esté) */
export function volverAMembresia(clave) {
  if (estado.volverAMembresia !== clave) {
    estado.volverAMembresia = clave;
    rellenarTablaCobros();
    return;
  }
  const [idInstructor, idAlumno] = clave.split('|'),
    mes = mesVisible(),
    agenda = estado.agendas[idInstructor];
  estado.volverAMembresia = '';
  if (!agenda?.cobros?.[mes]?.porClase?.[idAlumno] || !puedeEditar(idInstructor)) return;
  const copia = copiaProfunda(agenda);
  delete copia.cobros[mes].porClase[idAlumno];
  limpiarEntradaDelMes(copia, mes);
  guardarLote(b => escribirAgenda(b, idInstructor, copia), 'Volvió a la membresía').catch(() => {});
}
/* "Cancelar" de volver a membresía: deja el detalle abierto y saca el pedido de confirmación */
export function cancelarVolverAMembresia() {
  estado.volverAMembresia = '';
  rellenarTablaCobros();
}
/* "Recalcular cuota": el primer toque pide confirmar; el segundo la vuelve a congelar con los datos de hoy (conserva el
   "desde") */
export function recalcularCuota(clave) {
  if (estado.recalcularCuota !== clave) {
    estado.recalcularCuota = clave;
    rellenarTablaCobros();
    return;
  }
  const [idInstructor, idAlumno] = clave.split('|'),
    mes = mesVisible(),
    agenda = estado.agendas[idInstructor],
    vieja = agenda?.cobros?.[mes]?.cuotas?.[idAlumno];
  estado.recalcularCuota = '';
  if (!vieja || !puedeEditar(idInstructor)) return;
  const nueva = congelarCuota(idInstructor, idAlumno, mes, HOY, vieja.desde);
  if (!nueva) {
    mostrarAviso('No hay turnos fijos para calcular la cuota de este mes');
    rellenarTablaCobros();
    return;
  }
  const copia = copiaProfunda(agenda);
  copia.cobros[mes].cuotas[idAlumno] = nueva;
  guardarLote(b => escribirAgenda(b, idInstructor, copia), 'Cuota recalculada').catch(() => {});
}
/* ---------- acciones de la pantalla ---------- */
/* pasa al mes anterior (-1) o siguiente (+1); no se ve más allá del mes que viene */
export function irAlMesDeCobros(paso) {
  const nuevo = sumarMeses(mesVisible(), paso);
  if (nuevo > sumarMeses(mesDe(HOY), 1)) return;
  estado.mesDeCobros = nuevo === mesDe(HOY) ? '' : nuevo;
  estado.cobroAbierto = '';
  estado.recalcularCuota = '';
  estado.volverAMembresia = '';
  estado.pagarMes = '';
  estado.canchaAbierta = '';
  estado.gananciaAbierta = '';
  dibujarCobros();
}
/* cambia entre "Alumnos", "Canchas" (1.5.0, C3) y "Ganancias" (1.5.0, C4) */
export function irAVistaDeCobros(vista) {
  estado.vistaDeCobros = vista === 'canchas' || vista === 'ganancias' ? vista : 'alumnos';
  dibujarCobros();
}
/* abre (o cierra, si ya estaba abierto) el detalle de una fila */
export function verCobro(clave) {
  estado.cobroAbierto = estado.cobroAbierto === clave ? '' : clave;
  estado.recalcularCuota = '';
  estado.volverAMembresia = '';
  estado.pagarMes = '';
  rellenarTablaCobros();
  if (estado.cobroAbierto) $('#cobDet')?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
}
/* "Cancelar" del recálculo: deja el detalle abierto y saca el pedido de confirmación */
export function cancelarRecalculo() {
  estado.recalcularCuota = '';
  rellenarTablaCobros();
}
/* cierra el detalle abierto (tocar la misma fila otra vez lo cierra) */
export const cerrarCobro = () => verCobro(estado.cobroAbierto);
/* ordena por una columna: el mismo toque invierte el sentido */
export function ordenarCobros(columna) {
  const mismo = estado.ordenCobros.col === columna;
  estado.ordenCobros = { col: columna, dir: mismo ? -estado.ordenCobros.dir : 1 };
  rellenarTablaCobros();
}
/* invierte el sentido del orden actual (el botón ⇅ del celular) */
export function invertirOrdenCobros() {
  estado.ordenCobros = { ...estado.ordenCobros, dir: -estado.ordenCobros.dir };
  rellenarTablaCobros();
}
/* ---------- dibujo ---------- */
/* nombre de un turno para el detalle: 'Mar 18:00 · Sede' */
function textoDeTurno(idInstructor, idClase) {
  const clase = estado.agendas[idInstructor]?.clases?.[idClase];
  return clase
    ? `${DIAS_CORTOS[+clase.dia]} ${clase.hora}${sedePorId(clase.sede) ? ' · ' + sedePorId(clase.sede).nombre : ''}`
    : 'Turno dado de baja';
}
/* la casilla "Adeuda" de una línea del detalle (1.4.0 · C6), o '' si la línea no se puede marcar. Si el mes entero
   figura adeudado, las casillas quedan grises y tildadas con la nota "Incluida en el mes adeudado". */
function casillaDeClase(fila, linea) {
  if (!linea.marcable && !linea.marcada) return '';
  const dentroDelMes = fila.adeuda,
    puede = puedeEditar(fila.idInstructor) && !dentroDelMes && !sinConexion();
  return `<label class="cob-adeuda"><input type="checkbox" data-a="cobAdeClase" data-k="${escaparHtml(
    `${claveDeFila(fila)}|${linea.claveDeClase}`
  )}"${linea.marcada ? ' checked' : ''}${puede ? '' : ' disabled'} aria-label="Adeuda: ${escaparHtml(
    fechaConDia(linea.fecha)
  )}">Adeuda</label>`;
}
/* el botón "Pagó el mes" (doble toque) del bloque de deuda del detalle (1.4.0 · C6) */
function botonPagoMes(fila, clave) {
  const clases = fila.clasesAdeudadas + fila.marcasHuerfanas.length;
  return `<div class="acts">${
    estado.pagarMes === clave
      ? `<p class="warn" role="alert">¿Seguro? Se saca la marca del mes${
          clases ? ' y ' + pluralizar(clases, 'clase marcada', 'clases marcadas') : ''
        }: queda todo pagado.</p><button class="ghost" data-a="cobPagoMesNo">Cancelar</button><button class="dang"
        data-a="cobPagoMes" data-k="${escaparHtml(clave)}">Sí, pagó el mes</button>`
      : `<button class="ghost" data-a="cobPagoMes" data-k="${escaparHtml(clave)}">Pagó el mes</button>`
  }</div>`;
}
/* HTML del detalle de una fila: cuota, líneas por fecha, formas de pago y botón de recalcular */
function detalleHtml(fila) {
  const mes = mesVisible(),
    clave = claveDeFila(fila),
    paso = fila.pasoAPorClase,
    cuota = paso ? null : fila.cuota,
    enEspera = fila.sinFicha
      ? 0
      : recuperacionesDe(fila.idAlumno, HOY).enEspera.filter(
          recuperacion => recuperacion.idInstructor === fila.idInstructor && mesDe(recuperacion.fecha) === mes
        ).length;
  let html = `<section class="card span4" id="cobDet"><div class="ch"><h2>${escaparHtml(nombreDeFila(fila))}<span
  class="sub"> · ${escaparHtml(nombreDeMes(mes))} · con ${escaparHtml(
    nombreDeInstructor(fila.idInstructor)
  )}</span></h2><button
  class="ghost" data-a="cobCerrar">Cerrar</button></div>`;
  const hayQueSaldar = fila.adeuda || fila.clasesAdeudadas > 0 || fila.marcasHuerfanas.length > 0;
  if (hayQueSaldar || fila.debe > 0 || fila.sinPrecioMarcadas || fila.deudaAnterior > 0)
    html += `<div class="cob-deuda">${
      fila.adeuda
        ? `<p>Adeuda <b>${formatearPrecio(fila.debe)}</b> de este mes</p>`
        : fila.clasesAdeudadas
          ? `<p>Adeuda <b>${formatearPrecio(fila.debe)}</b> de este mes · ${pluralizar(
              fila.clasesAdeudadas,
              'clase',
              'clases'
            )}${
              fila.sinPrecioMarcadas ? ` · <span class="sin-precio">⚠ ${fila.sinPrecioMarcadas} sin precio</span>` : ''
            }</p>`
          : ''
    }${fila.deudaAnterior > 0 ? `<p>Deuda anterior <b>${formatearPrecio(fila.deudaAnterior)}</b></p>` : ''}${
      hayQueSaldar && puedeEditar(fila.idInstructor) && mes <= mesDe(HOY) && !sinConexion()
        ? botonPagoMes(fila, clave)
        : ''
    }</div>`;
  if (paso) {
    const confirmando = estado.volverAMembresia === clave;
    html += `<p class="cob-paso">${fila.adeuda ? '' : 'Pagado por clase · '}Pasó a por clase el ${escaparHtml(
      fechaDiaMes(paso)
    )} (no pagó la membresía)</p>${
      puedeEditar(fila.idInstructor) && !fila.adeuda && !sinConexion()
        ? `<div class="acts">${
            confirmando
              ? `<p class="warn" role="alert">¿Seguro? Vuelve a valer la cuota de la membresía de este mes.</p><button
        class="ghost" data-a="cobVolverNo">Cancelar</button><button class="dang" data-a="cobVolver"
        data-k="${escaparHtml(clave)}">Sí, volver a membresía</button>`
              : `<button class="ghost" data-a="cobVolver" data-k="${escaparHtml(clave)}">Volver a membresía</button>`
          }</div>`
        : ''
    }`;
  }
  if (enEspera)
    html += `<p class="cob-paso">${pluralizar(
      enEspera,
      'recuperación en espera',
      'recuperaciones en espera'
    )} hasta que pague</p>`;
  if (cuota) {
    html += `<h3>Membresía${cuota.estimada ? ' <span class="tag-estim">estimada</span>' : ''}</h3><p>${pluralizar(
      cuota.clases,
      'clase',
      'clases'
    )}${cuota.desc ? ` · −${cuota.desc}%` : ''} · <b>${formatearPrecio(cuota.total)}</b> · ${
      cuota.vencida
        ? '<span class="vencida">vencida (vencía el ' + DIA_LIMITE_MEMBRESIA + ')</span>'
        : 'vence el ' + DIA_LIMITE_MEMBRESIA + '/' + Number(mes.slice(5))
    }${cuota.sinPrecio ? ' · <span class="sin-precio">⚠ sin precio</span>' : ''}</p><ul
    class="cob-turnos">${cuota.turnos
      .map(
        turno =>
          `<li>${escaparHtml(textoDeTurno(fila.idInstructor, turno.idClase))} · ${
            turno.pp === null || turno.pp === undefined
              ? '<span class="sin-precio">⚠ sin precio</span>'
              : `${turno.fechas.length} × ${formatearPrecio(turno.pp)}`
          }</li>`
      )
      .join('')}</ul>`;
  }
  html += `<h3>Fechas</h3>${
    fila.lineas.length
      ? `<ul class="cob-lineas">${fila.lineas
          .map(
            linea =>
              `<li class="${linea.aVenir ? 'a-venir' : ''}${linea.marcada ? ' marcada' : ''}">${casillaDeClase(
                fila,
                linea
              )}<span>${escaparHtml(fechaConDia(linea.fecha))} · ${escaparHtml(
                textoDeTurno(fila.idInstructor, linea.idClase)
              )} · ${escaparHtml(linea.concepto)}${linea.factor && linea.cantidad ? ` · van ${linea.cantidad}` : ''}${
                linea.factor > 0 && linea.factor < 1 ? ' · ' + linea.factor * 100 + '%' : ''
              }${linea.aVenir ? ' · a venir' : ''}${
                linea.marcada && fila.adeuda ? ' · Incluida en el mes adeudado' : ''
              }</span><b>${
                linea.sinPrecio ? '<span class="sin-precio">⚠ sin precio</span>' : formatearPrecio(linea.importe)
              }</b></li>`
          )
          .join('')}</ul>`
      : '<p class="empty">Sin clases en este mes.</p>'
  }${
    fila.marcasHuerfanas.length
      ? `<ul class="cob-lineas">${fila.marcasHuerfanas
          .map(
            marca =>
              `<li class="marcada huerfana"><label class="cob-adeuda"><input type="checkbox" checked
              data-a="cobAdeClase" data-k="${escaparHtml(`${clave}|${marca.idClase}|${marca.fecha}`)}"${
                puedeEditar(fila.idInstructor) && !fila.adeuda && !sinConexion() ? '' : ' disabled'
              } aria-label="Adeuda: clase marcada que ya no figura">Adeuda</label><span>Clase marcada que ya no
              figura (${escaparHtml(fechaDiaMes(marca.fecha))})${
                fila.adeuda ? ' · Incluida en el mes adeudado' : ''
              }</span><b>$ 0</b></li>`
          )
          .join('')}</ul>`
      : ''
  }<p class="cob-total">Total del mes <b>${formatearPrecio(fila.total)}</b> · Debe hasta hoy <b>${formatearPrecio(
    fila.aLaFecha
  )}</b></p>`;
  if (fila.alternativas) {
    const resto = fila.alternativas.restoSinDescuento;
    html += `<h3>Formas de pago</h3><ul class="cob-pagos">${
      cuota
        ? `<li><span>Membresía (con descuento, vence el ${DIA_LIMITE_MEMBRESIA})</span><b>${formatearPrecio(
            cuota.total
          )}</b></li>`
        : ''
    }<li><span>Resto del mes sin descuento · ${pluralizar(resto.clases, 'clase', 'clases')}</span><b>${
      resto.sinPrecio ? '<span class="sin-precio">⚠ sin precio</span> ' : ''
    }${formatearPrecio(resto.total)}</b></li>${fila.alternativas.porClase
      .map(
        turno =>
          `<li><span>Por clase · ${escaparHtml(textoDeTurno(fila.idInstructor, turno.idClase))}</span><b>${
            turno.porPersona === null
              ? '<span class="sin-precio">⚠ sin precio</span>'
              : formatearPrecio(turno.porPersona)
          } c/u</b></li>`
      )
      .join('')}</ul>`;
  }
  if (cuota && !cuota.estimada && puedeEditar(fila.idInstructor) && !sinConexion())
    html += `<div class="acts">${
      estado.recalcularCuota === clave
        ? `<p class="warn" role="alert">¿Seguro? Si ya pagó, la cuota cambia y no hay devoluciones.</p><button
        class="ghost" data-a="cobRecalcNo">Cancelar</button><button class="dang"
        data-a="cobRecalcular" data-k="${escaparHtml(clave)}">Sí, recalcular</button>`
        : `<button class="ghost" data-a="cobRecalcular" data-k="${escaparHtml(clave)}">Recalcular cuota</button>`
    }</div>`;
  return html + '</section>';
}
/* encabezado de la tabla: las columnas ordenables son botones con aria-sort */
const encabezadoTablaCobros = () =>
  COLUMNAS_COBROS.map(([columna, titulo, numerica]) => {
    const ordenada = estado.ordenCobros.col === columna,
      asc = columna === 'nom' ? estado.ordenCobros.dir === 1 : estado.ordenCobros.dir === -1;
    return `<th class="${numerica ? 'num' : ''}${COLUMNAS_DEL_CELULAR.includes(columna) ? '' : ' ocm'}" aria-sort="${
      ordenada ? (asc ? 'ascending' : 'descending') : 'none'
    }"><button class="thb${ordenada ? ' on' : ''}" data-a="cobSort" data-c="${columna}"
    title="Ordenar por ${titulo.toLowerCase()}">${titulo}${
      ordenada ? ` <span class="ar" aria-hidden="true">${asc ? '▲' : '▼'}</span>` : ''
    }</button></th>`;
  }).join('');
/* llena las tarjetas, la tabla y el detalle sin redibujar toda la pantalla (así el buscador no pierde el foco) */
export function rellenarTablaCobros() {
  if (estado.vistaDeCobros === 'canchas') return rellenarCanchas();
  if (estado.vistaDeCobros === 'ganancias') return rellenarGanancias();
  const body = $('#cobBody');
  if (!body) return;
  const mes = mesVisible(),
    todas = filasSinFiltrar(),
    filas = filasDelMes(todas),
    ponerTexto = (id, valor) => {
      const elemento = $('#' + id);
      if (elemento) elemento.innerHTML = valor;
    },
    cuotasEstimadas = filas.filter(fila => fila.cuota?.estimada).length,
    congeladas = filas.filter(fila => fila.cuota && !fila.cuota.estimada),
    sinPrecio = filas.reduce((suma, fila) => suma + fila.sinPrecio, 0);
  ponerTexto('cobTot', formatearPrecio(filas.reduce((suma, fila) => suma + fila.total, 0)));
  ponerTexto('cobAlf', formatearPrecio(filas.reduce((suma, fila) => suma + fila.aLaFecha, 0)));
  ponerTexto('cobAlu', pluralizar(filas.length, 'alumno', 'alumnos'));
  rellenarTarjetasDeArriba(todas);
  const botonSoloDeudores = $('[data-a=cobSoloDeudores]');
  if (botonSoloDeudores) botonSoloDeudores.setAttribute('aria-pressed', String(!!estado.soloDeudoresCobros));
  ponerTexto(
    'cobSin',
    sinPrecio
      ? `${icono('alerta', 16)}<span>${sinPrecio === 1 ? '1 clase sin precio' : sinPrecio + ' clases sin precio'}: no
      suma al total</span>`
      : ''
  );
  $('#cobSin').hidden = !sinPrecio;
  const primeraCuota = congeladas.map(fila => fila.cuota.creada).sort()[0];
  ponerTexto(
    'cobEstado',
    mes > mesDe(HOY)
      ? 'Estimado: todavía no empezó el mes.'
      : cuotasEstimadas
        ? `${pluralizar(cuotasEstimadas, 'cuota estimada', 'cuotas estimadas')} (todavía sin congelar).${
            primeraCuota ? ' Las demás se congelaron el ' + fechaDiaMes(primeraCuota) + '.' : ''
          }`
        : congeladas.length
          ? `Cuotas congeladas el ${fechaDiaMes(primeraCuota)}.`
          : ''
  );
  const encabezado = $('#cobHead');
  if (encabezado) encabezado.innerHTML = encabezadoTablaCobros();
  const botonInvertir = $('.inv[data-a=cobInv]'),
    selectorOrden = $('select[data-cs]');
  if (botonInvertir) botonInvertir.setAttribute('aria-pressed', estado.ordenCobros.dir === -1);
  if (selectorOrden) selectorOrden.value = estado.ordenCobros.col;
  const varios = instructoresVisibles().length > 1,
    sePuedeMarcar = fila => mes <= mesDe(HOY) && puedeEditar(fila.idInstructor) && !sinConexion(),
    textoCuota = fila =>
      fila.pasoAPorClase
        ? `<span class="tag-paso">Por clase desde el ${+fila.pasoAPorClase.slice(8)}</span>`
        : fila.cuota
          ? formatearPrecio(fila.cuota.total) + (fila.cuota.estimada ? ' <span class="tag-estim">est.</span>' : '')
          : '—';
  body.innerHTML = filas.length
    ? filas
        .map(
          fila => `<tr${claveDeFila(fila) === estado.cobroAbierto ? ' class="abierta"' : ''}><td data-l="Alumno"><button
          class="linkb" data-a="cobVer" data-k="${escaparHtml(claveDeFila(fila))}"
          aria-label="Ver el detalle de ${escaparHtml(nombreDeFila(fila))}">${escaparHtml(
            nombreDeFila(fila)
          )}</button>${
            fila.esMiembro ? MARCA_MEMBRESIA : ''
          }${tieneDeuda(fila) ? ' <span class="tag-deuda">Adeuda</span>' : ''}${
            fila.sinFicha ? ' <span class="sub">(sin ficha)</span>' : ''
          }${
            varios ? `<span class="sub"> · ${escaparHtml(nombreDeInstructor(fila.idInstructor))}</span>` : ''
          }</td><td class="ade" data-l="Adeuda"><input type="checkbox" data-a="cobAde" data-k="${escaparHtml(
            claveDeFila(fila)
          )}" aria-label="Adeuda: ${escaparHtml(nombreDeFila(fila))}"${fila.adeuda ? ' checked' : ''}${
            sePuedeMarcar(fila) ? '' : ' disabled'
          }>${
            !fila.adeuda && fila.clasesAdeudadas
              ? `<span class="sub cob-ncl">${pluralizar(fila.clasesAdeudadas, 'clase', 'clases')}</span>`
              : ''
          }</td><td class="num ocm" data-l="Cuota">${textoCuota(fila)}</td><td class="num ocm"
          data-l="Clases sueltas">${formatearPrecio(fila.clasesSueltas)}</td><td
          class="num ocm" data-l="Faltas">${formatearPrecio(fila.faltas)}</td><td class="num"
          data-l="Total del mes"><b>${formatearPrecio(
            fila.total
          )}</b>${
            fila.sinPrecio
              ? ` <span class="sin-precio" title="Hay clases sin precio">${icono('alerta', 16)}</span>`
              : ''
          }</td><td
          class="num ocm" data-l="Debe hasta hoy">${formatearPrecio(fila.aLaFecha)}</td><td class="num ocm"
          data-l="Deuda anterior">${fila.deudaAnterior > 0 ? formatearPrecio(fila.deudaAnterior) : ''}</td></tr>`
        )
        .join('')
    : `<tr><td colspan="${COLUMNAS_COBROS.length}" class="muted">${
        estado.busquedaCobros || estado.soloDeudoresCobros
          ? 'Ningún alumno coincide con la búsqueda.'
          : 'No hay clases ni cuotas en este mes.'
      }</td></tr>`;
  const sinAlumnos = $('#cobVacio');
  if (sinAlumnos) sinAlumnos.hidden = filas.length > 0 || !!estado.busquedaCobros || !!estado.soloDeudoresCobros;
  const abierta = filas.find(fila => claveDeFila(fila) === estado.cobroAbierto),
    detalle = $('#cobDet');
  if (detalle) detalle.remove();
  if (abierta) ($('#cobDetSlot') || $('#cobLista')).insertAdjacentHTML('beforeend', detalleHtml(abierta));
  else estado.cobroAbierto = '';
}
/* ---------- las tarjetas de arriba de la pestaña Alumnos ---------- */
const MESES_LARGOS = [
  'enero',
  'febrero',
  'marzo',
  'abril',
  'mayo',
  'junio',
  'julio',
  'agosto',
  'septiembre',
  'octubre',
  'noviembre',
  'diciembre'
];
/* 'AAAA-MM' → 'diciembre' */
export const nombreLargoDeMes = mes => MESES_LARGOS[+String(mes).slice(5, 7) - 1] || '';
/* días enteros desde una fecha 'AAAA-MM-DD' hasta hoy (0 si es de hoy o del futuro) */
const diasDesde = fecha => Math.max(0, Math.round((parsearFecha(HOY) - parsearFecha(fecha)) / 86400000));
/* desde cuándo debe una fila ('AAAA-MM-DD'): la clase marcada más vieja; con el mes entero marcado, su primera clase o
   el
   día 1; si solo arrastra deuda de meses anteriores, el mes de antes (así queda primero) */
export function fechaDeDeuda(fila) {
  const mes = mesVisible(),
    marcadas = fila.lineas.filter(linea => linea.marcada).map(linea => linea.fecha),
    delMes = fila.lineas.map(linea => linea.fecha),
    candidatas = [...(fila.adeuda ? delMes : marcadas), ...fila.marcasHuerfanas.map(marca => marca.fecha)].sort();
  if (candidatas.length) return candidatas[0];
  return fila.adeuda || fila.debe > 0 ? mes + '-01' : sumarMeses(mes, -1) + '-01';
}
/* qué debe una fila, en palabras: "Mes de diciembre", "2 clases" y/o "Deuda anterior" */
function queDebe(fila) {
  const partes = [];
  if (fila.adeuda) partes.push('Mes de ' + nombreLargoDeMes(mesVisible()));
  else if (fila.clasesAdeudadas + fila.marcasHuerfanas.length > 0)
    partes.push(pluralizar(fila.clasesAdeudadas + fila.marcasHuerfanas.length, 'clase', 'clases'));
  if (fila.deudaAnterior > 0) partes.push('deuda anterior');
  const texto = partes.join(' y ');
  return texto.charAt(0).toUpperCase() + texto.slice(1);
}
/* los que deben, del más viejo al más nuevo (con la misma fecha, primero el que más debe) */
export function deudoresOrdenados(todas) {
  return todas
    .filter(tieneDeuda)
    .map(fila => ({ fila, desde: fechaDeDeuda(fila), monto: fila.debe + fila.deudaAnterior }))
    .sort((a, b) => a.desde.localeCompare(b.desde) || b.monto - a.monto);
}
const MAX_DEUDORES = 6;
/* la tarjeta de un deudor: nombre, qué debe, desde qué mes, hace cuántos días y el monto */
function tarjetaDeDeudorHtml({ fila, monto, desde }, varios) {
  const que = queDebe(fila) + (varios ? ' con ' + nombreDeInstructor(fila.idInstructor) : '');
  return `<li><button type="button" class="cob-deudor" data-a="cobVer" data-k="${escaparHtml(claveDeFila(fila))}"
  aria-label="Ver el detalle de ${escaparHtml(nombreDeFila(fila))}"><span class="cob-deudor-sel"
  aria-hidden="true"></span><span class="cob-deudor-n"><b>${escaparHtml(nombreDeFila(fila))}</b><small>${escaparHtml(
    que
  )}</small><small class="cob-deudor-mes">${escaparHtml(nombreLargoDeMes(desde.slice(0, 7)))}</small><span
  class="cob-deudor-hace">Hace ${pluralizar(diasDesde(desde), 'día', 'días')}</span></span><span
  class="cob-deudor-m">${formatearPrecio(monto)}</span></button></li>`;
}
/* la lista de "Lo que deben" (cada uno se toca y abre su detalle) */
function deudoresHtml(deudores) {
  const varios = instructoresVisibles().length > 1,
    items = deudores
      .slice(0, MAX_DEUDORES)
      .map(deudor => tarjetaDeDeudorHtml(deudor, varios))
      .join(''),
    mas =
      deudores.length > MAX_DEUDORES
        ? `<button type="button" class="txt cob-mas" data-a="cobSoloDeudores">Ver los ${
            deudores.length
          } en la tabla</button>`
        : '';
  return items ? `<ul class="cob-deudores">${items}</ul>${mas}` : '';
}
/* "Cobrado hasta hoy": lo facturado hasta hoy menos lo que figura adeudado (sin marca = pagado). Usa solo los números
   de cobrosDelMes: aLaFecha y debe. */
export const cobradoHasta = todas => todas.reduce((suma, fila) => suma + Math.max(0, fila.aLaFecha - fila.debe), 0);
/* días que faltan para el límite de la membresía del mes que viene (el 10) */
const diasHastaLimite = () =>
  Math.round((parsearFecha(limiteDeMembresia(sumarMeses(mesDe(HOY), 1))) - parsearFecha(HOY)) / 86400000);
/* la tarjeta "Membresías del mes": cuántas pagaron y cuántas faltan; si se mira el mes en curso, cuánto falta para el
   descuento del mes que viene */
function membresiasHtml(todas) {
  const mes = mesVisible(),
    miembros = todas.filter(fila => fila.esMiembro),
    pagaron = miembros.filter(fila => !fila.adeuda).length,
    faltan = miembros.length - pagaron,
    nombreMes = nombreLargoDeMes(mes),
    antesDelLimite = mes > mesDe(HOY) || HOY <= limiteDeMembresia(mes),
    linea = !miembros.length
      ? 'No hay membresías este mes.'
      : faltan
        ? `${faltan === 1 ? 'Falta 1' : 'Faltan ' + faltan} por pagar${
            antesDelLimite
              ? ` antes del ${DIA_LIMITE_MEMBRESIA}.`
              : `. El descuento venció el ${DIA_LIMITE_MEMBRESIA}, va sin descuento.`
          }`
        : 'Pagaron todas.',
    dias = diasHastaLimite(),
    proxima =
      mes === mesDe(HOY)
        ? `<span class="sub">La del mes que viene va con descuento hasta el ${DIA_LIMITE_MEMBRESIA}. ${
            dias === 1 ? 'Falta 1 día' : 'Faltan ' + dias + ' días'
          }.</span>`
        : '';
  return `<div class="cob-fila"><span class="k">Membresías de ${escaparHtml(nombreMes)}</span><b class="cob-cifra"
    id="cobMembN">${pagaron} de ${miembros.length}</b></div><div class="cob-barra"><span
    style="transform:scaleX(${miembros.length ? pagaron / miembros.length : 0})"></span></div><p class="cob-linea"
    id="cobMembT">${linea}</p>${proxima}`;
}
/* rellena "Lo que deben", "Cobrado hasta hoy" y "Membresías del mes" con las filas del mes (sin filtrar) */
function rellenarTarjetasDeArriba(todas) {
  const mes = mesVisible(),
    deudores = deudoresOrdenados(todas),
    total = deudores.reduce((suma, d) => suma + d.monto, 0),
    poner = (id, valor) => {
      const elemento = $('#' + id);
      if (elemento) elemento.innerHTML = valor;
    };
  poner('cobDeb', formatearPrecio(total));
  poner(
    'cobDebN',
    deudores.length
      ? pluralizar(deudores.length, 'alumno', 'alumnos') +
          (deudores.length === 1 ? ', desde hace ' : '. Lo más viejo es de hace ') +
          pluralizar(diasDesde(deudores[0].desde), 'día', 'días')
      : 'Todos al día.'
  );
  poner('cobDeudores', deudoresHtml(deudores));
  const vacio = $('#cobNadie');
  if (vacio) {
    vacio.hidden = deudores.length > 0;
    poner(
      'cobNadieT',
      mes === mesDe(HOY)
        ? ''
        : 'No quedó nada pendiente de ' + nombreLargoDeMes(mes) + '.'
    );
  }
  poner('cobCob', formatearPrecio(cobradoHasta(todas)));
  poner(
    'cobCobS',
    mes > mesDe(HOY)
      ? 'Todavía no empezó el mes.'
      : mes === mesDe(HOY)
        ? `Del 1 al ${+HOY.slice(8)}, sin lo que deben`
        : 'En ' + nombreLargoDeMes(mes) + ', sin lo que deben'
  );
  poner('cobMemb', membresiasHtml(todas));
  const botonDeuda = $('[data-a=deuAbrir]');
  if (botonDeuda) botonDeuda.disabled = sinConexion();
}
/* las pestañas "Alumnos | Cancha | Comisiones" de arriba de Cobros */
const pestanasDeCobrosHtml = () =>
  `<div class="cob-vista" role="group" aria-label="Qué ver">${[
    ['alumnos', 'Alumnos'],
    ['canchas', 'Cancha'],
    ['ganancias', 'Comisiones']
  ]
    .map(
      ([vista, texto]) =>
        `<button class="ghost" data-a="cobVista" data-v="${vista}" aria-pressed="${
          (estado.vistaDeCobros || 'alumnos') === vista
        }">${texto}</button>`
    )
    .join('')}</div>`;
/* "Ver" (la academia o un instructor) para el Editor */
const verDeCobrosHtml = () =>
  estado.rol === 'admin' && estado.miIdInstructor && estado.agendas[estado.miIdInstructor]
    ? `<div class="cob-ver-tog" role="group" aria-label="Qué ver">${[
        ['mias', 'Mías', estado.instructorDeCobros === estado.miIdInstructor],
        ['academia', 'Academia', !estado.instructorDeCobros]
      ]
        .map(
          ([clave, texto, activo]) =>
            `<button type="button" class="ghost" data-a="cobVer" data-v="${clave}"
            aria-pressed="${activo}">${texto}</button>`
        )
        .join('')}</div>`
    : verSelectHtml();
/* el selector "Ver" con la academia y cada instructor (solo el Editor) */
const verSelectHtml = () =>
  estado.rol === 'admin'
    ? `<label class="cob-ver"><select aria-label="Ver las cuentas de"
      data-ci>${opcionHtml('', 'Academia', estado.instructorDeCobros)}${listaInstructores()
        .map(([id, agenda]) => opcionHtml(id, agenda.nombre || 'Instructor', estado.instructorDeCobros))
        .join('')}</select></label>`
    : '';
/* la tarjeta de arriba de Cobros (las tres pestañas): "Lo tuyo", el título grande, el mes ‹ ›, "Ver" y las pestañas */
export const selectorDeCobrosHtml = accionesMes =>
  encabezadoSeccionHtml('Cobros', {
    enLaFila: `<div class="cob-fila-enc"><div class="cob-mes">${accionesMes}</div>${verDeCobrosHtml()}</div>`,
    abajo: pestanasDeCobrosHtml(),
    clase: 'cob-enc',
    etiqueta: 'Lo tuyo'
  });
/* ¿cambió la conexión? Se vuelven a dibujar las marcas y botones de la pestaña que se ve */
function alCambiarLaConexion() {
  if ($('#cobBody') || $('#canBody') || $('#ganCont')) rellenarTablaCobros();
  const botonDeuda = $('[data-a=deuAbrir]');
  if (botonDeuda) botonDeuda.disabled = sinConexion();
}
window.addEventListener('online', alCambiarLaConexion);
window.addEventListener('offline', alCambiarLaConexion);
/* dibuja la pantalla de Cobros (Editor e instructores) y congela las cuotas que falten */
export function dibujarCobros() {
  const mes = mesVisible(),
    accionesMes = `<button class="ic" data-a="cobMes" data-p="-1" aria-label="Mes anterior">${icono(
      'siguiente',
      20
    )}</button><span class="mes-actual">${escaparHtml(nombreDeMes(mes))}</span><button class="ic" data-a="cobMes"
      data-p="1" aria-label="Mes siguiente"${mes >= sumarMeses(mesDe(HOY), 1) ? ' disabled' : ''}>${icono(
        'siguiente',
        20
      )}</button>`;
  if (estado.vistaDeCobros === 'canchas') {
    dibujarCanchas(selectorDeCobrosHtml(accionesMes));
    return;
  }
  if (estado.vistaDeCobros === 'ganancias') {
    dibujarGanancias(selectorDeCobrosHtml(accionesMes));
    return;
  }
  estado.cambiosSinGuardar = false;
  $('#main').innerHTML =
    avisosHtml() +
    selectorDeCobrosHtml(accionesMes) +
    subtituloDeCobrosHtml('Quién debe, qué membresías faltan y cuánto va cobrado en el mes.') +
    `<div class="cob-arriba"><div class="cob-izq"><div id="cobDeudores"></div><div
    class="cob-nadie" id="cobNadie" hidden><span class="vacio-ic">${icono('listo', 32)}</span><b>Nadie debe
    nada</b><span id="cobNadieT"></span></div></div><section class="card hueso cob-deben" id="cobDebCard"><span
    class="k">Lo que deben</span><span class="cob-gran" id="cobDeb">$0</span><span class="cob-sub"
    id="cobDebN"></span><button type="button" class="pri lg cob-anotar"
    data-a="deuAbrir">${icono('agregar', 22)}Anotar deuda</button></section><div
    class="cob-lados"><section class="card cob-cobrado"><div class="cob-fila"><span class="k">Cobrado</span><b
    class="cob-cifra" id="cobCob">$0</b></div><span class="sub"
    id="cobCobS"></span></section><section class="card cob-memb" id="cobMemb"></section></div></div><div
    id="cobDetSlot"></div>
    <section class="card cob-todos" id="cobLista"><div class="ch"><h2>Todos los alumnos</h2></div><div
    class="cob-resumen"><span><b id="cobTot">$0</b> Total del mes</span><span><b id="cobAlf">$0</b> Debe hasta
    hoy</span><span id="cobAlu"></span><span class="cob-sinprecio" id="cobSin" hidden></span></div><div class="fl"
    style="margin:0"><label style="flex:2 1 260px">Buscar<input id="cq" value="${escaparHtml(
      estado.busquedaCobros
    )}" placeholder="Nombre o apellido" autocomplete="off"></label><button class="ghost" data-a="cobSoloDeudores"
    aria-pressed="${!!estado.soloDeudoresCobros}">Solo deudores</button><label class="osel">Ordenar por<select
    data-cs>${COLUMNAS_COBROS.map(([columna, titulo]) => opcionHtml(columna, titulo, estado.ordenCobros.col)).join(
      ''
    )}</select></label><button class="ghost inv ic" data-a="cobInv" aria-label="Invertir el orden"
    title="Invertir el orden" aria-pressed="${estado.ordenCobros.dir === -1}">${icono('cambiar', 20)}</button></div>
    <p class="sub" id="cobEstado"></p>
    <div class="scroll"><table class="tbl stack cobros"><thead><tr id="cobHead"></tr></thead><tbody
    id="cobBody"></tbody></table></div>
    <details class="ayuda"><summary>¿Cómo se calcula?</summary><p>La cuota de la membresía se congela la primera vez
    que se
    abre el mes: no cambia sola, porque una vez cobrada no hay devoluciones (podés recalcularla desde el detalle). Si un
    miembro entra a un turno fijo nuevo a mitad de mes, ese mes paga esas clases por clase. Las clases sueltas se pagan
    según el precio de la sede y el horario, con cuántos van ese día. Faltas: a tiempo no se cobra, tarde 50 %, sin
    aviso 100 %. Tocá la casilla "Adeuda" para marcar a quien no pagó (sin marca figura pagado). En el detalle podés
    marcar "Adeuda" en una clase puntual (si el mes no está marcado). Si un miembro sigue
    sin pagar la cuota pasado el día ${DIA_LIMITE_MEMBRESIA}, ese mes pasa a cobrarse por clase y queda así aunque
    después pague; si hace falta, "Volver a membresía" lo devuelve a la cuota. La deuda de meses anteriores se suma en
    "Deuda anterior". "Cobrado" es lo facturado hasta hoy menos lo que figura adeudado.</p></details></section>`;
  rellenarTablaCobros();
  guardarPendientes(mes);
}
