// js/reglas.js — las reglas del negocio de Padel Gen: cómo se calcula cada cosa.
// Qué hace: nivel del turno (promedio, damas +1, tope 9), aviso de niveles dispares, objetivo del turno,
//   cupo, canchas y ocupación, horarios cada 30 min (horaAMinutos/minutosAHora/seSuperponen/horariosPosibles), franjas
//   y permisos
//   (franjaCubre, permitidoEnFranja, puedeEditar, puedeCrear), plazo de cancelación (limiteCancelacion,
//   aunSePuedeAvisar, tipoDeFaltaPorDefecto, canchaPorDefecto), los precios y la membresía (mesDe, listaDePrecios,
//   tramoDeClase, precioDeClase, turnosFijosPorSemana, descuentoMembresia, membresiaVigente, mesesParaMembresia,
//   validarTramos, aplicarPago),
//   las recuperaciones (DIAS_RECUPERACION, ganaRecuperacion, recuperacionesDe, respaldoDeRecuperacion,
//   recuperacionRetenida, recuperacionParaUsar), la marca "Adeuda" de Cobros (marcaDeCobro,
//   marcasDeClase, limiteDeMembresia, diaDePasoAPorClase), las canchas y los porcentajes de privado/main (1.5.0:
//   listasDeCanchas, listaDeCanchas, tramoDeCancha, costoDeCancha, porcentajes, validarTramosCancha),
//   las clases de
//   cada fecha (clasesDelDia), el ayudante de una fecha (choqueDeInstructor, instructorOcupado, esAyudanteDelFiltro,
//   1.5.0) y los filtros (pasaFiltros, pasaFiltrosSemana).
// Qué usa: js/util.js (fechas y colores) y js/estado.js (estado, el estado compartido de la app).
// Quién lo usa: index.html (por ahora; más adelante las vistas y js/main.js) y tests/reglas.test.mjs.
// Ojo: casi todas leen estado (por ejemplo estado.cfg, estado.ag, estado.f). No cambian nada: solo calculan y
// devuelven.
//   Hacerlas 100 % "puras" (que reciban todo por parámetro) queda para la etapa 6.
// Cómo se importa: import { nivelDelGrupo, horaAMinutos, clasesDelDia } from './js/reglas.js?v=2.3.0';

import {
  colorValido,
  conDosDigitos,
  diaDeSemana,
  formatearFecha,
  fechaDiaMes,
  parsearFecha,
  sumarDias,
  sumarMeses,
  ultimoDiaDelMes
} from './util.js?v=2.3.0';
import { estado } from './estado.js?v=2.3.0';

/* ===== Constantes y textos fijos ===== */
/* aviso de niveles dispares (solo staff): diferencia mínima de categorías entre los que van */
export const DISPERSION_MINIMA = 2;
/* textos de los dos objetivos posibles de un alumno o turno */
export const OBJETIVOS = { comp: 'Competitivo', recr: 'Recreativo' };
export const GENEROS = { dama: 'Dama', caballero: 'Caballero' };

/* ===== Alumnos: objetivo, cupo e id ===== */
export const objetivoDeAlumno = idAlumno =>
  estado.alumnos[idAlumno]?.obj || estado.alumnosPublicos[idAlumno]?.obj || '';
/* objetivo de un grupo: el común a todos los que tienen uno cargado; 'mix' si hay de los dos; '' si nadie tiene */
export const objetivoDeGrupo = ids => {
  const objetivos = new Set((ids || []).map(objetivoDeAlumno).filter(Boolean));
  return objetivos.size === 1 ? [...objetivos][0] : objetivos.size > 1 ? 'mix' : '';
};
/* cupo de un turno: entre 1 y 4 lugares (4 si no tiene dato) */
export const cupoDeClase = clase => Math.min(4, Math.max(1, parseInt(clase?.cupo) || 4));
/* ¿es un id de ficha de alumno? (empieza con "a-"; los viejos eran nombres sueltos) */
export const esIdDeAlumno = id => String(id).startsWith('a-');

/* ===== Sedes, canchas y categorías ===== */
export const listaSedes = () => (Array.isArray(estado.config.sedes) ? estado.config.sedes : []);
export const NOMBRES_CATEGORIA = ['1ra', '2da', '3ra', '4ta', '5ta', '6ta', '7ma', '8va', 'Inicial'];
export const COLORES_CATEGORIA = {
  9: '#d4d4d4',
  8: '#9bc53d',
  7: '#fde74c',
  6: '#fa7921',
  5: '#e55934',
  4: '#ff8fa3',
  3: '#c77dff',
  2: '#5bc0eb',
  1: '#2ec4b6'
};
/* categorías fijas: Inicial (9) … 1ra (1); el Editor solo elige el color */
export const listaCategorias = () =>
  [9, 8, 7, 6, 5, 4, 3, 2, 1].map(v => ({
    id: String(v),
    nombre: NOMBRES_CATEGORIA[v - 1],
    color: colorValido((estado.config.catColors || {})[v] || COLORES_CATEGORIA[v])
  }));
/* busca una sede por su id */
export const sedePorId = id => listaSedes().find(s => s.id === id);
/* canchas de una sede = turnos simultáneos posibles (0 = sin límite) */
export const canchasDeSede = idSede => {
  const sede = sedePorId(idSede);
  if (!sede) return 0;
  const cantidad = parseInt(sede.n);
  return cantidad > 0 ? cantidad : (sede.canchas || []).length;
};
/* canchas: cada turno dura 1 h desde su hora; cuenta el máximo de turnos simultáneos mientras duraría uno nuevo a esa
   hora */
export const canchasOcupadas = (fechaTexto, hora, idSede, idClaseOmitida) => {
  const minutosInicio = horaAMinutos(hora),
    ocurrencias = clasesDelDia(fechaTexto).filter(
      o => o.idClase !== idClaseOmitida && !o.cancelada && o.clase.sede === idSede && seSuperponen(o.hora, hora)
    );
  const pts = [minutosInicio].concat(
    ocurrencias.map(o => horaAMinutos(o.hora)).filter(t => t > minutosInicio && t < minutosInicio + DURACION_MIN)
  );
  return Math.max(
    0,
    ...pts.map(
      t => ocurrencias.filter(o => horaAMinutos(o.hora) <= t && t < horaAMinutos(o.hora) + DURACION_MIN).length
    )
  );
};
/* categoría por id ("1"…"9") con su nombre y color; undefined si no es válida */
export const categoriaPorId = id => (/^[1-9]$/.test(String(id ?? '')) ? listaCategorias()[9 - +id] : undefined);

/* ===== Nivel del turno y dispersión ===== */
/* valor para el promedio: categoría, y las damas una más (tope Inicial = 9) */
export const valorDeAlumno = alumno =>
  categoriaPorId(alumno?.cat) ? Math.min(9, +alumno.cat + (alumno.genero === 'dama' ? 1 : 0)) : 0;
/* valor de nivel de un alumno por id (en la vista de alumnos usa el ya ajustado de alumnosPub) */
export const valorPorId = idAlumno =>
  estado.vistaPublica ? +estado.alumnosPublicos[idAlumno]?.nv || 0 : valorDeAlumno(estado.alumnos[idAlumno]);
/* nivel del turno: promedio redondeado (común) de los que van; si todas son damas (solo vista interna) se muestra en
   escala damas */
export function nivelDelGrupo(ids) {
  const idsConNivel = (ids || []).filter(x => valorPorId(x));
  if (!idsConNivel.length) return null;
  const avg = idsConNivel.reduce((t, x) => t + valorPorId(x), 0) / idsConNivel.length,
    cv = Math.min(9, Math.max(1, Math.round(avg)));
  const dam = !estado.vistaPublica && idsConNivel.every(x => estado.alumnos[x]?.genero === 'dama');
  const davg = dam ? idsConNivel.reduce((t, x) => t + +estado.alumnos[x].cat, 0) / idsConNivel.length : 0;
  return { cv, avg, dam, davg, dv: dam ? Math.min(9, Math.max(1, Math.round(davg))) : 0 };
}
/* niveles dispares (solo staff): {min,max,dif,xs} si los que van difieren en DISPERSION_MINIMA o más categorías (valor
   ajustado), si no null */
export function dispersionDelGrupo(ids) {
  if (estado.vistaPublica || !esStaff()) return null;
  const idsConNivel = (ids || []).filter(x => valorDeAlumno(estado.alumnos[x]));
  if (idsConNivel.length < 2) return null;
  const valores = idsConNivel.map(x => valorDeAlumno(estado.alumnos[x])),
    min = Math.min(...valores),
    max = Math.max(...valores);
  return max - min >= DISPERSION_MINIMA ? { min, max, dif: max - min, xs: idsConNivel } : null;
}
/* texto corto del aviso: "Niveles dispares: de 6ta a 4ta cab" (de la más baja a la más alta) */
export const textoDispersion = dispersion =>
  `Niveles dispares: de ${NOMBRES_CATEGORIA[dispersion.max - 1]} a ${NOMBRES_CATEGORIA[dispersion.min - 1]} cab`;
/* aviso de niveles dispares de un turno de una fecha (null si está cancelado o vacío) */
export const dispersionDeClase = ocurrencia =>
  ocurrencia.cancelada || !ocurrencia.cantidad ? null : dispersionDelGrupo(ocurrencia.alumnosQueVan);
/* número del nivel del turno: en escala damas si todas son damas, si no en escala caballeros */
export const numeroDeNivel = nivel => (nivel ? (nivel.dam ? nivel.dv : nivel.cv) : 0);
/* texto del nivel, por ejemplo "7ma cab" o "6ta dam" */
export const etiquetaDeNivel = nivel =>
  nivel ? `${NOMBRES_CATEGORIA[numeroDeNivel(nivel) - 1]} ${nivel.dam ? 'dam' : 'cab'}` : '';
/* nivel como {nombre,color}, para pintar la ficha */
export const nivelComoCategoria = nivel =>
  nivel ? { nombre: etiquetaDeNivel(nivel), color: categoriaPorId(String(numeroDeNivel(nivel))).color } : null;

/* ===== Horarios (cada 30 min) y duración del turno ===== */
export const horasEnPunto = () => {
  const horas = [];
  for (let hora = +estado.config.horaInicio || 7; hora < (+estado.config.horaFin || 23); hora++)
    horas.push(conDosDigitos(hora) + ':00');
  return horas;
};
/* horarios cada 30 min: 'HH:MM' <-> minutos. Los turnos duran 1 h; las franjas guardan horas como número (8 = 08:00,
   8.5 = 08:30) */
export const DURACION_MIN = 60;
/* "18:30" → 1110 (minutos desde las 00:00) */
export const horaAMinutos = hora => {
  const [horas, minutos] = String(hora || '').split(':');
  return (parseInt(horas) || 0) * 60 + (parseInt(minutos) || 0);
};
/* 1110 → "18:30" (al revés de horaAMinutos) */
export const minutosAHora = minutos => conDosDigitos(Math.floor(minutos / 60)) + ':' + conDosDigitos(minutos % 60);
/* ¿dos horas se pisan? (cada turno dura DURACION_MIN minutos) */
export const seSuperponen = (horaA, horaB) => Math.abs(horaAMinutos(horaA) - horaAMinutos(horaB)) < DURACION_MIN;
/* todos los horarios posibles de un turno, cada 30 min, que entran antes del cierre */
export const horariosPosibles = () => {
  const horarios = [];
  for (
    let minutos = (+estado.config.horaInicio || 7) * 60;
    minutos + DURACION_MIN <= (+estado.config.horaFin || 23) * 60;
    minutos += 30
  )
    horarios.push(minutosAHora(minutos));
  return horarios;
};
/* hora de una franja (número) a texto: 8 → "08", 8.5 → "08:30" */
export const textoHoraFranja = horas => {
  const minutos = Math.round(+horas * 60);
  return minutos % 60 ? minutosAHora(minutos) : conDosDigitos(minutos / 60);
};

/* ===== Permisos y franjas ===== */
export const esStaff = () => estado.rol === 'admin' || estado.rol === 'inst';
/* ¿es Editor y además tiene ficha de instructor? (puede cambiar de vista con ⇄) */
export const esEditorInstructor = () =>
  estado.correoEsEditor && !!estado.miIdInstructor && !!estado.agendas[estado.miIdInstructor];
/* ¿puede editar los turnos de ese instructor? El Editor todos; un instructor solo los suyos */
export const puedeEditar = id => estado.rol === 'admin' || (!!id && id === estado.miIdInstructor);
/* ¿puede crear turnos? El Editor si hay instructores; un instructor si tiene franjas */
export const puedeCrear = () =>
  estado.rol === 'admin'
    ? Object.keys(estado.agendas).length > 0
    : !!estado.miIdInstructor && (estado.agendas[estado.miIdInstructor]?.franjas || []).length > 0;
/* franjas: una franja con sede concreta habilita solo esa sede; sin sede, cualquiera */
/* franjaCubre: el turno entero (m a m+1 h, en minutos) entra en la franja; con tramo=true alcanza con que la toque
   (rayado de la grilla) */
export const franjaCubre = (franja, dia, minutos, idSede, tramo) =>
  +franja.dia === dia &&
  (tramo
    ? minutos < +franja.hasta * 60 && minutos + (tramo === true ? DURACION_MIN : tramo) > +franja.desde * 60
    : minutos >= +franja.desde * 60 && minutos + DURACION_MIN <= +franja.hasta * 60) &&
  (!idSede || !franja.sede || franja.sede === idSede);
/* ¿el instructor puede tener un turno ese día, hora y sede? (tiene que entrar en una franja suya) */
export const permitidoEnFranja = (idInstructor, fechaTexto, hora, idSede) =>
  (estado.agendas[idInstructor]?.franjas || []).some(z =>
    franjaCubre(z, diaDeSemana(parsearFecha(fechaTexto)), horaAMinutos(hora), idSede)
  );
/* hora cubierta por alguna franja (según filtro de instructor y sede) */
export function horaCubierta(fechaTexto, hora, len = true) {
  const ids = estado.filtros.instructor ? [estado.filtros.instructor] : Object.keys(estado.agendas);
  return ids.some(id =>
    (estado.agendas[id]?.franjas || []).some(z =>
      franjaCubre(z, diaDeSemana(parsearFecha(fechaTexto)), horaAMinutos(hora), estado.filtros.sede || '', len)
    )
  );
}

/* ===== Cancelaciones (plazo y política) ===== */
/* cancelaciones: horas mínimas de aviso (config/main.cancelHs, por defecto 24; 0 = sin límite) */
/* cancelaciones: plazo para que el alumno avise la falta desde "Mis horarios" (config/main.cancel)
   'd17' = hasta las 17:00 del día anterior (por defecto) · 'h24' = hasta 24 h antes · '0' = hasta que empieza la clase
   */
export const reglaCancelacion = () => {
  const regla = String(estado.config.cancel ?? 'd17');
  return /^(d\d{1,2}|h\d{1,3}|0)$/.test(regla) ? regla : 'd17';
};
/* texto del plazo de cancelación: 'Hasta las 17:00 del día anterior', etc. */
export const textoReglaCancelacion = regla =>
  regla === '0'
    ? 'Hasta que empieza la clase'
    : regla[0] === 'd'
      ? `Hasta las ${conDosDigitos(+regla.slice(1))}:00 del día anterior`
      : `Hasta ${regla.slice(1)} h antes de la clase`;
export const POLITICA_POR_DEFECTO =
  '• Hasta las 17:00 hs del día anterior: sin cargo.\n• Después de las 17:00 hs del día anterior y hasta el horario ' +
  'de ' +
  'la clase: se abona el 50%.\n• Sin aviso previo o una vez iniciado el horario de clase: se abona el 100%.';
/* texto de la política de cancelaciones: el del Editor o, si no hay, el estándar */
export const textoPolitica = () => String(estado.config.politica || '').trim() || POLITICA_POR_DEFECTO;
/* momento límite para avisar (usa fecha, hora y minutos de la clase) */
export const limiteCancelacion = (fechaTexto, hora) => {
  const regla = reglaCancelacion(),
    inicioDeClase = parsearFecha(fechaTexto).getTime() + horaAMinutos(hora) * 60000;
  if (regla[0] === 'd') {
    const diaAnterior = sumarDias(parsearFecha(fechaTexto), -1);
    diaAnterior.setHours(+regla.slice(1), 0, 0, 0);
    return Math.min(diaAnterior.getTime(), inicioDeClase);
  }
  return regla[0] === 'h' ? inicioDeClase - +regla.slice(1) * 3600000 : inicioDeClase;
};
/* minutos que faltan para que empiece la clase (negativo si ya empezó) */
export const minutosHastaClase = (fechaTexto, hora) =>
  (parsearFecha(fechaTexto).getTime() + horaAMinutos(hora) * 60000 - Date.now()) / 60000;
/* ¿todavía se puede avisar la falta (antes del momento límite)? */
export const aunSePuedeAvisar = (fechaTexto, hora) => Date.now() < limiteCancelacion(fechaTexto, hora);
/* tipo de falta sugerido según el momento en que se marca: 'ok' (a tiempo), 'tarde' (50 %) o 'sin' (sin aviso, 100 %).
   'ahora' se puede pasar a mano para probar sin depender del reloj. */
export const tipoDeFaltaPorDefecto = (fechaTexto, hora, ahora = Date.now()) => {
  const inicioDeClase = parsearFecha(fechaTexto).getTime() + horaAMinutos(hora) * 60000;
  if (ahora < limiteCancelacion(fechaTexto, hora)) return 'ok';
  return ahora < inicioDeClase ? 'tarde' : 'sin';
};
/* ¿se paga la cancha de una clase cancelada? Sugerido según el mismo plazo de las faltas (1.5.0, C3): antes del límite
   'no'; después del límite (o con la clase ya empezada) 'si'. 'ahora' se puede pasar a mano para probar. */
export const canchaPorDefecto = (fechaTexto, hora, ahora = Date.now()) =>
  ahora < limiteCancelacion(fechaTexto, hora) ? 'no' : 'si';
/* tipo de falta de un alumno en una ocurrencia: 'ok' | 'tarde' | 'sin', o null si no está ausente.
   Sin dato guardado (faltas viejas) = 'ok'. */
export const tipoDeFalta = (ocurrencia, idAlumno) =>
  !ocurrencia.ausentes.includes(idAlumno) ? null : (ocurrencia.aviso || {})[idAlumno] || 'ok';

/* ===== Precios y membresía ===== */
/* Los precios viven en config/main.precios: una lista por mes de inicio, por ejemplo
   [{ desde: '2026-12', desc: [10, 15, 20],
       sedes: { idSede: [{ desde: '07:00', hasta: '15:00', p: [p1, p2, p3, p4] }] } }]
   p[n-1] = precio POR PERSONA cuando van n alumnos (null = sin precio). Rige para un mes la última lista cuyo
   "desde" sea ese mes o uno anterior. La membresía de cada alumno vive en alumnos/{id}.membresias:
   [{ desde: '2026-11-03', hasta: '2026-11-30' }]  (hasta '' = sigue vigente). */
/* mes 'AAAA-MM' de una fecha 'AAAA-MM-DD' */
export const mesDe = fecha => String(fecha || '').slice(0, 7);
/* todas las listas de precios guardadas, de la más vieja a la más nueva */
export const listasDePrecios = () =>
  (Array.isArray(estado.config.precios) ? estado.config.precios : [])
    .slice()
    .sort((listaA, listaB) => String(listaA.desde).localeCompare(String(listaB.desde)));
/* lista de precios que rige en un mes ('AAAA-MM'): la última con desde <= mes; null si no hay ninguna */
export const listaDePrecios = mes =>
  listasDePrecios()
    .filter(lista => String(lista.desde) <= mes)
    .pop() || null;
/* tramo de precios de una sede que incluye la hora de INICIO de la clase (desde <= hora < hasta); null si no hay */
export const tramoDeClase = (idSede, hora, mes) => {
  const minutos = horaAMinutos(hora);
  return (
    ((listaDePrecios(mes)?.sedes || {})[idSede] || []).find(
      tramo => horaAMinutos(tramo.desde) <= minutos && minutos < horaAMinutos(tramo.hasta)
    ) || null
  );
};
/* precio de una clase: { porPersona, total } según cuántos alumnos van (1 a 4); null si no hay precio cargado */
export function precioDeClase(idSede, hora, cantidad, fecha) {
  const tramo = tramoDeClase(idSede, hora, mesDe(fecha)),
    personas = parseInt(cantidad);
  if (!tramo || !(personas >= 1 && personas <= 4)) return null;
  const precio = (tramo.p || [])[personas - 1];
  if (precio === null || precio === undefined || precio === '' || !(+precio >= 0)) return null;
  return { porPersona: +precio, total: +precio * personas };
}
/* ¿es un turno semanal? No lo son el turno suelto viejo (tipo 'esp') ni la clase movida "solo esta fecha"
   (movidaDe, 2.3.0): esa no cuenta como turno fijo ni cambia el descuento de la membresía */
export const esSemanal = clase => clase.tipo !== 'esp' && !clase.movidaDe;
/* cuántos turnos fijos por semana tiene un alumno, sumando todos los instructores (sin esporádicos; solo los
   vigentes en esa fecha) */
export const turnosFijosPorSemana = (idAlumno, fecha = formatearFecha(new Date())) =>
  Object.values(estado.agendas).reduce(
    (total, agenda) =>
      total +
      Object.values(agenda.clases || {}).filter(
        clase =>
          esSemanal(clase) &&
          (clase.alumnos || []).includes(idAlumno) &&
          (!clase.desde || clase.desde <= fecha) &&
          (!clase.hasta || clase.hasta >= fecha)
      ).length,
    0
  );
/* % de descuento de la membresía según los turnos fijos por semana: 0 → 0, 1 → desc[0], 2 → desc[1], 3 o más →
   desc[2] (los porcentajes salen de la lista de precios del mes de esa fecha) */
export const descuentoMembresia = (cantidadDeTurnos, fecha = formatearFecha(new Date())) => {
  const descuentos = listaDePrecios(mesDe(fecha))?.desc || [],
    posicion = Math.min(cantidadDeTurnos, 3) - 1;
  return posicion < 0 ? 0 : Math.max(0, +descuentos[posicion] || 0);
};
/* período de membresía de un alumno que está vigente en esa fecha (desde <= fecha y sin hasta o hasta >= fecha); null
   si paga por clase */
export const membresiaVigente = (alumno, fecha = formatearFecha(new Date())) =>
  (Array.isArray(alumno?.membresias) ? alumno.membresias : []).find(
    periodo => periodo.desde <= fecha && (!periodo.hasta || periodo.hasta >= fecha)
  ) || null;
/* último día del mes hasta el que se puede pasar de "por clase" a membresía en el mes en curso; después, recién desde
   el mes siguiente */
export const DIA_LIMITE_MEMBRESIA = 10;
/* último día ('AAAA-MM-DD') del mes en que se puede empezar una membresía o pagar la cuota con descuento (el día 10) */
export const limiteDeMembresia = mes => mes + '-' + conDosDigitos(DIA_LIMITE_MEMBRESIA);
/* día ('AAAA-MM-DD') desde el que un miembro que adeuda la cuota pasa a pagar por clase: el siguiente al límite
   (el 11) */
export const diaDePasoAPorClase = mes => mes + '-' + conDosDigitos(DIA_LIMITE_MEMBRESIA + 1);
/* Cómo está un alumno con un instructor en un mes, mirando agendas/{instructor}.cobros['AAAA-MM'] (privada: en la
   vista de alumno no hay cobros y todo da "al día"). Devuelve { adeuda, porClase }:
     adeuda: tiene la marca "Adeuda" (sin marca = pagado)
     porClase: fecha desde la que ese mes se cobra por clase ('' si no). Es la anotada en porClase[idAlumno] o, si la
     marca sigue puesta pasado el día 10 y todavía no se anotó, el día 11 calculado. */
export function marcaDeCobro(idInstructor, idAlumno, mes, hoy = formatearFecha(new Date())) {
  const datos = estado.agendas[idInstructor]?.cobros?.[mes],
    adeuda = !!datos?.adeuda?.[idAlumno];
  let porClase = String(datos?.porClase?.[idAlumno] || '');
  if (!porClase && adeuda && hoy >= diaDePasoAPorClase(mes)) porClase = diaDePasoAPorClase(mes);
  return { adeuda, porClase };
}
/* Las clases que el staff marcó "Adeuda" de un alumno con un instructor en un mes (1.4.0 · C6): un objeto
   { 'idClase|AAAA-MM-DD': true } (o {} si no hay). Está en
   agendas/{instructor}.cobros['AAAA-MM'].adeudaClase[idAlumno].
   Es independiente de la marca del mes (marcaDeCobro): esta NO cambia el paso a por clase ni las recuperaciones. */
export const marcasDeClase = (idInstructor, idAlumno, mes) =>
  estado.agendas[idInstructor]?.cobros?.[mes]?.adeudaClase?.[idAlumno] || {};
/* meses ('AAAA-MM') desde los que se puede empezar una membresía: el actual (solo hasta el día 10) y los 12
   siguientes */
export const mesesParaMembresia = (hoy = formatearFecha(new Date())) => {
  const primero = +String(hoy).slice(8, 10) <= DIA_LIMITE_MEMBRESIA ? 0 : 1;
  return Array.from({ length: 13 - primero }, (_, i) => sumarMeses(mesDe(hoy), primero + i));
};
/* revisa los tramos de precios de UNA sede: devuelve el texto del error, o '' si están bien (desde < hasta, sin
   superponerse y con precios enteros desde 0 o vacíos) */
export function validarTramos(tramos) {
  const horaValida = hora => /^\d{1,2}:\d\d$/.test(String(hora || '')),
    precioValido = precio =>
      precio === null ||
      precio === undefined ||
      String(precio).trim() === '' ||
      (Number.isInteger(+precio) && +precio >= 0),
    rangos = [];
  for (const tramo of tramos || []) {
    if (!horaValida(tramo.desde) || !horaValida(tramo.hasta)) return 'Elegí desde y hasta en cada tramo';
    if (horaAMinutos(tramo.desde) >= horaAMinutos(tramo.hasta))
      return 'Cada tramo tiene que terminar después de empezar';
    if (!(tramo.p || []).every(precioValido)) return 'Los precios son números enteros, sin decimales ni negativos';
    rangos.push([horaAMinutos(tramo.desde), horaAMinutos(tramo.hasta)]);
  }
  rangos.sort((rangoA, rangoB) => rangoA[0] - rangoB[0]);
  for (let i = 1; i < rangos.length; i++)
    if (rangos[i][0] < rangos[i - 1][1]) return 'Los tramos de una sede no pueden superponerse';
  return '';
}
/* ===== Canchas y porcentajes (1.5.0 · C2) ===== */
/* Viven en privado/main (NO en config/main, que es público): estado.privado.canchas es una lista por mes de inicio,
   como los precios:
   [{ desde: '2026-12', ayudante: 30, comisiones: { idSede: 10 },
       sedes: { idSede: [{ desde: '07:00', hasta: '12:00', c: 10000 }] } }]
   c = costo POR HORA de cancha (null = sin costo cargado). Las clases duran DURACION_MIN, así que el costo de una clase
   es el c del tramo donde EMPIEZA. ayudante (general) y comisiones (la comisión de la academia, una por SEDE) son
   % (0 a 100) y también van por mes. Rige para un mes la última lista
   cuyo "desde" sea ese mes o uno anterior. Estas funciones solo leen: las cuentas son de C3 y C4. */
/* todas las listas de canchas guardadas, de la más vieja a la más nueva */
export const listasDeCanchas = () =>
  (Array.isArray(estado.privado?.canchas) ? estado.privado.canchas : [])
    .slice()
    .sort((listaA, listaB) => String(listaA.desde).localeCompare(String(listaB.desde)));
/* lista de canchas que rige en un mes ('AAAA-MM'): la última con desde <= mes; null si no hay ninguna */
export const listaDeCanchas = mes =>
  listasDeCanchas()
    .filter(lista => String(lista.desde) <= mes)
    .pop() || null;
/* tramo de costos de una sede que incluye la hora de INICIO de la clase (desde <= hora < hasta); null si no hay */
export const tramoDeCancha = (idSede, hora, mes) => {
  const minutos = horaAMinutos(hora);
  return (
    ((listaDeCanchas(mes)?.sedes || {})[idSede] || []).find(
      tramo => horaAMinutos(tramo.desde) <= minutos && minutos < horaAMinutos(tramo.hasta)
    ) || null
  );
};
/* costo de la cancha para una clase (el de la hora en que EMPIEZA, en su sede y en el mes de esa fecha): un número, o
   null si no hay costo cargado */
export function costoDeCancha(idSede, hora, fecha) {
  const costo = tramoDeCancha(idSede, hora, mesDe(fecha))?.c;
  return costo === null || costo === undefined || costo === '' || !(+costo >= 0) ? null : +costo;
}
/* los % del mes de esa fecha: { ayudante, comision } o null si no hay lista. El % del ayudante es general; la
   comisión de la academia es la de la sede (0 si esa sede no tiene una cargada) */
export function porcentajes(fecha, idSede) {
  const lista = listaDeCanchas(mesDe(fecha));
  return lista ? { ayudante: +lista.ayudante || 0, comision: +(lista.comisiones || {})[idSede] || 0 } : null;
}
/* revisa los tramos de costos de UNA sede: devuelve el texto del error, o '' si están bien (desde < hasta, sin
   superponerse y con costos enteros desde 0 o vacíos) */
export function validarTramosCancha(tramos) {
  const horaValida = hora => /^\d{1,2}:\d\d$/.test(String(hora || '')),
    costoValido = costo =>
      costo === null || costo === undefined || String(costo).trim() === '' || (Number.isInteger(+costo) && +costo >= 0),
    rangos = [];
  for (const tramo of tramos || []) {
    if (!horaValida(tramo.desde) || !horaValida(tramo.hasta)) return 'Elegí desde y hasta en cada tramo';
    if (horaAMinutos(tramo.desde) >= horaAMinutos(tramo.hasta))
      return 'Cada tramo tiene que terminar después de empezar';
    if (!costoValido(tramo.c)) return 'Los costos son números enteros, sin decimales ni negativos';
    rangos.push([horaAMinutos(tramo.desde), horaAMinutos(tramo.hasta)]);
  }
  rangos.sort((rangoA, rangoB) => rangoA[0] - rangoB[0]);
  for (let i = 1; i < rangos.length; i++)
    if (rangos[i][0] < rangos[i - 1][1]) return 'Los tramos de una sede no pueden superponerse';
  return '';
}
/* aplica la forma de pago elegida ('clase' o 'membresia') a la lista de períodos de un alumno y devuelve
   { membresias, error }. Activar: período nuevo desde 'desdeNueva' (o reabre el último si todavía no terminó).
   Desactivar: el período abierto sigue hasta el último día del mes de 'hoy'. No cambia la lista que recibe. */
export function aplicarPago(membresias, forma, desdeNueva, hoy = formatearFecha(new Date())) {
  const periodos = (Array.isArray(membresias) ? membresias : []).map(periodo => ({ ...periodo })),
    ultimo = periodos[periodos.length - 1],
    abierto = !!ultimo && !ultimo.hasta;
  if (forma === 'membresia') {
    if (abierto) return { membresias: periodos, error: '' };
    if (ultimo && ultimo.hasta >= hoy) {
      ultimo.hasta = '';
      return { membresias: periodos, error: '' };
    }
    if (!/^\d{4}-\d\d-\d\d$/.test(String(desdeNueva || '')))
      return { membresias: periodos, error: 'Elegí desde qué mes tiene membresía' };
    if (!mesesParaMembresia(hoy).includes(mesDe(desdeNueva)))
      return { membresias: periodos, error: 'Elegí uno de los meses de la lista' };
    if (ultimo && desdeNueva <= ultimo.hasta)
      return {
        membresias: periodos,
        error: `La membresía anterior terminó el ${fechaDiaMes(ultimo.hasta)}; elegí una fecha posterior`
      };
    periodos.push({ desde: desdeNueva, hasta: '' });
    return { membresias: periodos, error: '' };
  }
  if (abierto) {
    if (ultimo.desde > hoy) periodos.pop();
    else ultimo.hasta = ultimoDiaDelMes(hoy);
  }
  return { membresias: periodos, error: '' };
}

/* ===== Recuperaciones ===== */
/* Una recuperación nace cuando un alumno con membresía vigente avisa A TIEMPO que falta a su turno fijo. Se anota en la
   excepción de esa clase y fecha (agendas/{instructor}.exc['idClase|AAAA-MM-DD']):
     recup: [idAlumno]            → los ausentes de esa fecha que ganaron una recuperación
     usaRecup: { idAlumno: 'idInstructor|idClase|AAAA-MM-DD' } → en la clase donde se USA: de qué falta viene
   La copia pública (publico/{instructor}) las guarda como rc y ru, sin nombres. */
/* días que vale una recuperación, contados desde la fecha de la clase que faltó (el último día también vale) */
export const DIAS_RECUPERACION = 15;
/* ¿esa falta da una recuperación? Sí si avisó a tiempo ('ok'), la clase no la canceló la academia y tenía membresía
   vigente ese día, empezada a más tardar el día 10 de ese mes (el alta del 11 en adelante no gana recuperaciones ese
   mes) */
export function ganaRecuperacion(idAlumno, fecha, aviso, cancelada) {
  const periodo = membresiaVigente(estado.alumnos[idAlumno], fecha);
  return !cancelada && aviso === 'ok' && !!periodo && periodo.desde <= limiteDeMembresia(mesDe(fecha));
}
/* Todas las recuperaciones de un alumno, mirando las agendas que tiene la app (las privadas si es staff; las públicas
   con rc/ru si es alumno). Devuelve:
     disponibles: ganadas, sin usar y que todavía no vencieron (la que vence antes, primero)
     usadas: las que ya tienen una clase donde se usaron (usadaEn: { idInstructor, idClase, fecha })
     vencidas: sin usar y con el plazo cumplido
     sinRespaldo: clases donde figura que usó una recuperación pero esa falta ya no existe, o está en espera o
       perdida por la deuda (se cobran aparte). Trae 'motivo': '' (la falta ya no existe), 'espera' o 'porClase'
     enEspera: ganadas que no cuentan todavía porque el alumno adeuda la cuota de ese mes con ese instructor (marca
       "Adeuda", ver js/cobros.js). Si paga (se saca la marca antes de pasar a por clase), vuelven a disponibles. Si el
       mes pasó a por clase, esas recuperaciones se pierden: no aparecen en ninguna lista.
   Cada una trae origen ('idInstructor|idClase|fecha' de la falta), fecha (de la falta), vence e idInstructor.
   Una fecha cancelada da recuperación solo si ya la traía anotada (cuota ya cobrada, ver js/cobros.js); si es la clase
   donde se usaba una, esa recuperación vuelve a estar libre. */
export function recuperacionesDe(idAlumno, hoy = formatearFecha(new Date())) {
  const ganadas = [],
    enEspera = [],
    retenidas = new Map(),
    usos = [];
  for (const [idInstructor, agenda] of Object.entries(estado.agendas)) {
    const publica = !!agenda._pub;
    for (const [clave, excepcion] of Object.entries(agenda.exc || {})) {
      const [idClase, fecha] = clave.split('|'),
        ganaron = (publica ? excepcion.rc : excepcion.recup) || [],
        usaron = (publica ? excepcion.ru : excepcion.usaRecup) || {};
      if (ganaron.includes(idAlumno)) {
        const ganada = {
            origen: `${idInstructor}|${idClase}|${fecha}`,
            fecha,
            vence: formatearFecha(sumarDias(parsearFecha(fecha), DIAS_RECUPERACION)),
            idInstructor
          },
          retenida = publica ? '' : motivoDeRetencion(idInstructor, idAlumno, fecha, hoy);
        if (retenida === 'espera') enEspera.push(ganada);
        if (retenida) retenidas.set(ganada.origen, retenida);
        else ganadas.push(ganada);
      }
      /* en una fecha cancelada se LEEN las ganadas (cancelación de la academia con la cuota ya cobrada) pero no los
         usos: si ahí se usaba una recuperación, vuelve a quedar libre */
      if (usaron[idAlumno] && !excepcion.cancelada)
        usos.push({ origen: usaron[idAlumno], usadaEn: { idInstructor, idClase, fecha } });
    }
  }
  const ganadaPorOrigen = new Map(ganadas.map(ganada => [ganada.origen, ganada])),
    reclamadas = new Set(),
    usadas = [],
    sinRespaldo = [];
  usos.sort((usoA, usoB) => usoA.usadaEn.fecha.localeCompare(usoB.usadaEn.fecha));
  for (const uso of usos) {
    const ganada = ganadaPorOrigen.get(uso.origen);
    if (ganada && !reclamadas.has(uso.origen)) {
      reclamadas.add(uso.origen);
      usadas.push({ ...ganada, usadaEn: uso.usadaEn });
    } else sinRespaldo.push({ origen: uso.origen, usadaEn: uso.usadaEn, motivo: retenidas.get(uso.origen) || '' });
  }
  const libres = ganadas.filter(ganada => !reclamadas.has(ganada.origen)),
    porVencimiento = (recA, recB) => recA.vence.localeCompare(recB.vence) || recA.fecha.localeCompare(recB.fecha);
  return {
    disponibles: libres.filter(ganada => hoy <= ganada.vence).sort(porVencimiento),
    usadas: usadas.sort(porVencimiento),
    vencidas: libres.filter(ganada => hoy > ganada.vence).sort(porVencimiento),
    enEspera: enEspera.sort(porVencimiento),
    sinRespaldo
  };
}
/* ¿por qué una recuperación ganada en esa fecha con ese instructor no cuenta? 'espera' (el alumno adeuda la cuota de
   ese mes), 'porClase' (ese mes pasó a por clase: se pierde) o '' (cuenta). Solo las agendas privadas tienen cobros. */
function motivoDeRetencion(idInstructor, idAlumno, fecha, hoy) {
  const marca = marcaDeCobro(idInstructor, idAlumno, mesDe(fecha), hoy);
  return marca.porClase ? 'porClase' : marca.adeuda ? 'espera' : '';
}
/* ¿la falta de origen ('idInstructor|idClase|AAAA-MM-DD') todavía respalda una recuperación de ese alumno? Devuelve
   { origen, fecha, vence, idInstructor } o null (la falta ya no existe, la clase ya no tiene su id, o la recuperación
   no cuenta porque el alumno adeuda la cuota de ese mes: ver recuperacionRetenida). Una fecha cancelada con la
   recuperación anotada (cancelación de la academia) sigue respaldándola. */
export function respaldoDeRecuperacion(idAlumno, origen, hoy = formatearFecha(new Date())) {
  const partes = String(origen).split('|'),
    fecha = partes.pop(),
    idClase = partes.pop(),
    idInstructor = partes.join('|'),
    agenda = estado.agendas[idInstructor],
    excepcion = (agenda?.exc || {})[idClase + '|' + fecha];
  if (!excepcion) return null;
  const ganaron = (agenda._pub ? excepcion.rc : excepcion.recup) || [];
  return ganaron.includes(idAlumno) && !motivoDeRetencion(idInstructor, idAlumno, fecha, hoy)
    ? { origen, fecha, vence: formatearFecha(sumarDias(parsearFecha(fecha), DIAS_RECUPERACION)), idInstructor }
    : null;
}
/* Si la falta de origen existe pero su recuperación no cuenta por la deuda: 'espera' (adeuda la cuota de ese mes) o
   'porClase' (el mes pasó a por clase y se perdió); '' en cualquier otro caso. Sirve para explicar por qué
   respaldoDeRecuperacion devuelve null (el diálogo de clase y Cobros lo muestran). */
export function recuperacionRetenida(idAlumno, origen, hoy = formatearFecha(new Date())) {
  const partes = String(origen).split('|'),
    fecha = partes.pop(),
    idClase = partes.pop(),
    idInstructor = partes.join('|'),
    agenda = estado.agendas[idInstructor];
  if (!agenda || agenda._pub || !((agenda.exc || {})[idClase + '|' + fecha]?.recup || []).includes(idAlumno)) return '';
  return motivoDeRetencion(idInstructor, idAlumno, fecha, hoy);
}
/* la recuperación que conviene usar en una clase de esa fecha: la disponible que vence antes entre las que todavía
   valen ese día (sirve también si la clase es ANTES de la falta); null si no hay ninguna */
export const recuperacionParaUsar = (idAlumno, fechaClase, hoy) =>
  recuperacionesDe(idAlumno, hoy).disponibles.find(recuperacion => recuperacion.vence >= fechaClase) || null;

/* ===== Ocurrencias de clases por fecha y filtros ===== */
export function clasesDelDia(fechaTexto) {
  const dia = diaDeSemana(parsearFecha(fechaTexto)),
    out = [];
  for (const [idInstructor, agenda] of Object.entries(estado.agendas)) {
    for (const [idClase, clase] of Object.entries(agenda.clases || {})) {
      const legacy = clase.tipo === 'esp';
      const hit = legacy
        ? clase.fecha === fechaTexto
        : +clase.dia === dia &&
          (!clase.desde || fechaTexto >= clase.desde) &&
          (!clase.hasta || fechaTexto <= clase.hasta);
      if (!hit) continue;
      const excepcion = (agenda.exc || {})[idClase + '|' + fechaTexto] || {};
      /* fecha movida "solo esta fecha" (2.3.0): la clase está en otro día u hora; acá no hay nada */
      if (excepcion.movidaA || excepcion.movida) continue;
      let fijos, ausentes, esporadicos, cantidad;
      /* falta de esporádicos y reemplazos (1.4.0): en la agenda privada { idAlumno: 'ok'|'tarde'|'sin' }; en la
         pública solo se sabe quiénes avisaron (ae). Esos ids NO cuentan como presentes. */
      const faltaExtra = agenda._pub ? {} : excepcion.faltaExtra || {},
        ausentesExtra = agenda._pub ? excepcion.ae || [] : Object.keys(faltaExtra);
      if (agenda._pub) {
        ausentes = excepcion.aus || [];
        fijos = legacy ? [] : (clase.ids || []).filter(x => !ausentes.includes(x));
        esporadicos = (legacy ? clase.ids || [] : []).concat(excepcion.extra || []);
        cantidad = +(excepcion.n ?? clase.n ?? 0);
      } else {
        ausentes = excepcion.ausentes || [];
        fijos = legacy ? [] : (clase.alumnos || []).filter(x => !ausentes.includes(x));
        esporadicos = (legacy ? clase.alumnos || [] : []).concat((excepcion.extra || []).filter(x => !faltaExtra[x]));
        cantidad = fijos.length + esporadicos.length;
      }
      const cantidadEsp = Math.min(cantidad, esporadicos.length),
        reemplazos = agenda._pub
          ? excepcion.rep || []
          : Object.keys(excepcion.reemp || {}).filter(x => !faltaExtra[x]);
      out.push({
        idInstructor,
        idClase,
        clase,
        fechaTexto,
        hora: clase.hora,
        cancelada: !!(excepcion.cancelada || clase.cancelada),
        /* ayudante de esa fecha (1.5.0, C1): id de otro instructor; solo existe en la agenda privada */
        ayudante: agenda._pub ? '' : excepcion.ayudante || '',
        alumnosQueVan: fijos.concat(esporadicos),
        fijos,
        ausentes,
        esporadicos,
        reemplazos,
        cantidad,
        cantidadFijos: cantidad - cantidadEsp,
        cantidadEsporadicos: cantidadEsp,
        excepcion,
        aviso: agenda._pub ? {} : excepcion.aviso || {},
        faltaExtra,
        ausentesExtra,
        objetivo: objetivoDeGrupo(fijos.concat(esporadicos)),
        nivel: nivelDelGrupo(fijos.concat(esporadicos)),
        generos: agenda._pub
          ? excepcion.gd || clase.gd || { d: false, c: false }
          : {
              d: fijos.concat(esporadicos).some(x => estado.alumnos[x]?.genero === 'dama'),
              c: fijos.concat(esporadicos).some(x => estado.alumnos[x]?.genero === 'caballero')
            },
        totalFijos: legacy ? 0 : agenda._pub ? +clase.n || 0 : (clase.alumnos || []).length
      });
    }
  }
  return out;
}
/* Instructores ocupados (1.5.0, C1): ¿tiene ese instructor otra clase que se pise con esa hora en esa fecha? Cuenta las
   clases propias y las que ayuda, no canceladas, sin contar la clase idClaseOmitir (la que se está editando).
   choqueDeInstructor devuelve la ocurrencia que choca (o undefined); instructorOcupado, true o false. */
export const choqueDeInstructor = (idInstructor, fechaTexto, hora, idClaseOmitir) =>
  clasesDelDia(fechaTexto).find(
    o =>
      o.idClase !== idClaseOmitir &&
      !o.cancelada &&
      seSuperponen(o.hora, hora) &&
      (o.idInstructor === idInstructor || o.ayudante === idInstructor)
  );
/* ¿está ocupado ese instructor? (true o false) */
export const instructorOcupado = (idInstructor, fechaTexto, hora, idClaseOmitir) =>
  !!choqueDeInstructor(idInstructor, fechaTexto, hora, idClaseOmitir);
/* ¿esta ocurrencia es una clase donde el instructor del filtro es el ayudante (y no el líder)? */
export const esAyudanteDelFiltro = ocurrencia =>
  !!ocurrencia.ayudante &&
  ocurrencia.ayudante === estado.filtros.instructor &&
  ocurrencia.idInstructor !== estado.filtros.instructor;
/* Si ese alumno pasó de esta ocurrencia a otra clase (2.3.0) y sigue anotado allá: { fecha, hora } del destino ({} en
   la copia pública, que solo sabe que pasó). null si no pasó. */
export function paseDe(ocurrencia, idAlumno) {
  const excepcion = ocurrencia.excepcion || {};
  if ((excepcion.pa || []).includes(idAlumno)) return {};
  const [idInstructor, idClase, fecha] = String(excepcion.pasaA?.[idAlumno] || '').split('|'),
    agenda = estado.agendas[idInstructor],
    clase = agenda?.clases?.[idClase],
    alla = agenda?.exc?.[idClase + '|' + fecha];
  return clase && !alla?.cancelada && (alla?.extra || []).includes(idAlumno) ? { fecha, hora: clase.hora } : null;
}
/* ¿ese alumno avisó que falta en esa ocurrencia? Vale para fijos ausentes y para esporádicos y reemplazos con falta.
   Quien pasó a otra clase no cuenta como falta. */
export const faltaDeAlumno = (ocurrencia, idAlumno) =>
  (ocurrencia.ausentes.includes(idAlumno) || ocurrencia.ausentesExtra.includes(idAlumno)) &&
  !paseDe(ocurrencia, idAlumno);
/* ¿la ocurrencia pasa los filtros activos de la pantalla (sede, instructor, categoría, "juega en", objetivo)? */
export const pasaFiltros = ocurrencia => {
  const filtros = estado.filtros;
  return (
    (!filtros.sede || ocurrencia.clase.sede === filtros.sede) &&
    (!filtros.instructor || ocurrencia.idInstructor === filtros.instructor) &&
    (!filtros.categoria || (!!ocurrencia.nivel && numeroDeNivel(ocurrencia.nivel) === +filtros.categoria)) &&
    (!filtros.juegaEn || (filtros.juegaEn === 'd' ? !!ocurrencia.generos?.d : !!ocurrencia.generos?.c)) &&
    (!filtros.objetivo || ocurrencia.objetivo === filtros.objetivo || ocurrencia.objetivo === 'mix')
  );
};
/* Semana (1.5.0, C1): igual que pasaFiltros, pero cuando el filtro de instructor es X también deja pasar las clases
   donde X es el ayudante de esa fecha (cumpliendo los demás filtros). Disponibles sigue usando pasaFiltros. */
export const pasaFiltrosSemana = ocurrencia =>
  pasaFiltros(ocurrencia) ||
  (esAyudanteDelFiltro(ocurrencia) && pasaFiltros({ ...ocurrencia, idInstructor: ocurrencia.ayudante }));
