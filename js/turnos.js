// js/turnos.js — cambiar un turno sin tocar las semanas que ya pasaron (2.1.1).
// Qué hace: un turno es un horario semanal que vale desde "desde". Si se le cambia el día, la hora, la sede, el
//   instructor o los alumnos fijos, el turno viejo se cierra el domingo anterior a la semana elegida y sigue otro turno
//   con id nuevo. Así las semanas pasadas (clases, faltas y cobros) quedan como estaban.
//     - corteDe: el domingo anterior a la semana (lunes a domingo) de una fecha.
//     - tieneFechasAntes: ¿el turno tuvo alguna fecha hasta ese corte?
//     - cambiaElTurno: ¿cambió algo de lo que obliga a dividir?
//     - dividirTurno: muda al turno nuevo todo lo fechado después del corte (excepciones, cuotas y marcas "Adeuda").
//     - reapuntarRecuperaciones: las recuperaciones usadas que apuntaban a una fecha mudada pasan a la clave nueva.
// Qué usa: js/util.js (fechas) y js/reglas.js (mesDe). No lee estado ni escribe en Firebase: recibe copias de las
//   agendas y las modifica; quien la llama las guarda.
// Quién lo usa: js/dialogo-clase.js (guardarDialogo) y tests/turnos.test.mjs.
// Cómo se importa: import { dividirTurno, corteDe } from './js/turnos.js?v=2.2.0';

import { copiaProfunda, diaDeSemana, formatearFecha, lunesDe, parsearFecha, sumarDias } from './util.js?v=2.2.0';
import { mesDe } from './reglas.js?v=2.2.0';

/* día de la semana (lunes = 0) de una fecha 'AAAA-MM-DD' */
const diaDe = fecha => diaDeSemana(parsearFecha(fecha));
/* el domingo anterior a la semana de la fecha: hasta ahí llega el turno viejo */
export const corteDe = fecha => formatearFecha(sumarDias(lunesDe(parsearFecha(fecha)), -1));
/* la misma semana de la fecha, en otro día de la semana */
export const enElDia = (fecha, dia) => formatearFecha(sumarDias(lunesDe(parsearFecha(fecha)), +dia));
/* ¿las dos fechas caen en la misma semana (lunes a domingo)? */
export const mismaSemana = (fechaA, fechaB) => corteDe(fechaA) === corteDe(fechaB);

/* ¿el turno tiene alguna fecha suya entre "desde" y el corte? (sin "desde" es un turno viejo: sí) */
export function tieneFechasAntes(clase, corte) {
  if (!clase.desde) return true;
  const primera = formatearFecha(sumarDias(parsearFecha(clase.desde), (+clase.dia - diaDe(clase.desde) + 7) % 7));
  return primera <= corte && (!clase.hasta || primera <= clase.hasta);
}

/* ¿son los mismos alumnos fijos? (el orden no importa) */
const mismosFijos = (idsA, idsB) => {
  const unos = new Set(idsA),
    otros = new Set(idsB);
  return unos.size === otros.size && [...unos].every(id => otros.has(id));
};
/* ¿cambió el día, la hora, la sede, el instructor o los alumnos fijos? 'nuevo' = { dia, hora, sede, fijos } */
export const cambiaElTurno = (clase, nuevo, cambiaInstructor) =>
  cambiaInstructor ||
  +clase.dia !== +nuevo.dia ||
  clase.hora !== nuevo.hora ||
  (clase.sede || '') !== (nuevo.sede || '') ||
  !mismosFijos(clase.alumnos || [], nuevo.fijos);

/* 'idInstructor|idClase|fecha|idAlumno' de las recuperaciones que ya se usaron en alguna clase no cancelada */
function recuperacionesUsadas(agendas) {
  const usadas = new Set();
  for (const agenda of Object.values(agendas))
    for (const excepcion of Object.values(agenda.exc || {}))
      if (!excepcion.cancelada)
        for (const [idAlumno, origen] of Object.entries(excepcion.usaRecup || {})) usadas.add(origen + '|' + idAlumno);
  return usadas;
}

/* deja en una excepción mudada solo lo que sigue valiendo con los fijos nuevos: sin las faltas (ni su reemplazo) de
   quien ya no es fijo, y sin como esporádico quien pasó a ser fijo. 'conservaRecup' dice si la recuperación de quien
   se va se queda (porque ya la usó). */
function limpiarExcepcion(excepcion, fijosViejos, fijos, conservaRecup) {
  const seVan = new Set(fijosViejos.filter(id => !fijos.includes(id))),
    nuevos = new Set(fijos),
    reemp = excepcion.reemp || {},
    fuera = new Set();
  for (const [idReemplazo, idAusente] of Object.entries(reemp))
    if (seVan.has(idAusente) || nuevos.has(idReemplazo)) {
      fuera.add(idReemplazo);
      delete reemp[idReemplazo];
    }
  excepcion.ausentes = (excepcion.ausentes || []).filter(id => !seVan.has(id));
  excepcion.extra = (excepcion.extra || []).filter(id => !nuevos.has(id) && !fuera.has(id));
  for (const id of seVan) if (excepcion.aviso) delete excepcion.aviso[id];
  for (const id of [...fuera, ...nuevos]) {
    if (excepcion.faltaExtra) delete excepcion.faltaExtra[id];
    if (excepcion.usaRecup) delete excepcion.usaRecup[id];
  }
  if (excepcion.recup && !excepcion.cancelada)
    excepcion.recup = excepcion.recup.filter(id => !seVan.has(id) || conservaRecup(id));
  for (const campo of ['aviso', 'faltaExtra', 'usaRecup', 'reemp'])
    if (excepcion[campo] && !Object.keys(excepcion[campo]).length) delete excepcion[campo];
  if (excepcion.recup && !excepcion.recup.length) delete excepcion.recup;
  return excepcion;
}
/* ¿quedó algo para guardar en esa excepción? */
const tieneDatos = excepcion =>
  !!(
    excepcion.cancelada ||
    excepcion.ausentes?.length ||
    excepcion.extra?.length ||
    excepcion.ayudante ||
    excepcion.recup ||
    excepcion.usaRecup
  );

/* Muda lo fechado después del corte. Con dividir = true el turno viejo queda cerrado en el corte (idNuevo es otro id);
   con dividir = false es el mismo turno (idNuevo = idViejo) y solo se corren las fechas al día nuevo, o se pasan al
   instructor nuevo. MODIFICA las agendas recibidas (tienen que ser copias).
   Datos: { agendas: { idInstructor: agenda } (todas), instViejo, instNuevo, idViejo, idNuevo, fecha (la elegida en el
   formulario), dia (día nuevo, lunes = 0), fijos (ids de los fijos nuevos), dividir }.
   El turno nuevo lo anota quien llama: acá no se escribe agendas[instNuevo].clases[idNuevo].
   Devuelve { origenes, compensados }:
     origenes: { claveVieja: { nueva, salvo: [ids] } } para reapuntarRecuperaciones
     compensados: { fechaNueva: [ids] } alumnos que pagaron con la cuota una fecha que ahora cae en otro mes (ya
       recibieron su recuperación: en la fecha nueva no ganan otra por esa) */
export function dividirTurno({
  agendas,
  instViejo,
  instNuevo,
  idViejo,
  idNuevo,
  fecha,
  dia,
  fijos,
  dividir
}) {
  const vieja = agendas[instViejo],
    destino = agendas[instNuevo],
    clase = vieja.clases[idViejo],
    corte = corteDe(fecha),
    tope = clase.hasta || '',
    usadas = recuperacionesUsadas(agendas),
    seMuda = f => f > corte && (!tope || f <= tope) && diaDe(f) === +clase.dia,
    fijosViejos = clase.alumnos || [],
    origenes = {},
    compensados = {},
    pagasEnOtroMes = {};
  vieja.exc = vieja.exc || {};
  destino.exc = destino.exc || {};
  if (dividir) vieja.clases[idViejo] = { ...clase, hasta: tope && tope < corte ? tope : corte };

  /* cuotas congeladas: las fechas pasan al turno nuevo con el mismo precio y la misma cantidad; el total no cambia */
  for (const [mes, datos] of Object.entries(vieja.cobros || {}))
    for (const [idAlumno, cuota] of Object.entries(datos.cuotas || {})) {
      const turno = cuota.clases?.[idViejo];
      if (!turno) continue;
      const quedan = [],
        mudadas = [];
      for (const vencida of turno.fechas) {
        const nueva = seMuda(vencida) ? enElDia(vencida, dia) : '';
        if (nueva && mesDe(nueva) === mes) mudadas.push(nueva);
        else {
          quedan.push(vencida);
          /* cae en otro mes: la fecha paga queda en el turno viejo y el alumno recibe una recuperación */
          if (nueva) (pagasEnOtroMes[vencida] = pagasEnOtroMes[vencida] || []).push(idAlumno);
        }
      }
      if (!mudadas.length) continue;
      if (idNuevo === idViejo) turno.fechas = quedan.concat(mudadas).sort();
      else {
        if (quedan.length) turno.fechas = quedan;
        else delete cuota.clases[idViejo];
        destino.cobros = destino.cobros || {};
        destino.cobros[mes] = destino.cobros[mes] || {};
        destino.cobros[mes].cuotas = destino.cobros[mes].cuotas || {};
        const cuotaDestino = (destino.cobros[mes].cuotas[idAlumno] ||= { ...cuota, clases: {} });
        cuotaDestino.clases[idNuevo] = { pp: turno.pp, n: turno.n, fechas: mudadas.sort() };
      }
    }

  /* marcas "Adeuda" de una clase: pasan a la clave nueva, en el mes de la fecha nueva */
  const marcas = [];
  for (const datos of Object.values(vieja.cobros || {}))
    for (const [idAlumno, deAlumno] of Object.entries(datos.adeudaClase || {}))
      for (const clave of Object.keys(deAlumno)) {
        const [id, vencida] = clave.split('|');
        if (id !== idViejo || !seMuda(vencida)) continue;
        marcas.push({ idAlumno, nueva: enElDia(vencida, dia), valor: deAlumno[clave] });
        delete deAlumno[clave];
      }
  for (const { idAlumno, nueva, valor } of marcas) {
    destino.cobros = destino.cobros || {};
    const mes = (destino.cobros[mesDe(nueva)] = destino.cobros[mesDe(nueva)] || {});
    mes.adeudaClase = mes.adeudaClase || {};
    mes.adeudaClase[idAlumno] = { ...mes.adeudaClase[idAlumno], [idNuevo + '|' + nueva]: valor };
  }
  for (const agenda of new Set([vieja, destino]))
    for (const [mes, datos] of Object.entries(agenda.cobros || {})) {
      for (const idAlumno of Object.keys(datos.adeudaClase || {}))
        if (!Object.keys(datos.adeudaClase[idAlumno]).length) delete datos.adeudaClase[idAlumno];
      if (datos.adeudaClase && !Object.keys(datos.adeudaClase).length) delete datos.adeudaClase;
      if (!Object.keys(datos).length) delete agenda.cobros[mes];
    }

  /* excepciones: se sacan todas primero y después se anotan, para que una no pise a otra */
  const mudadas = [];
  for (const [clave, excepcion] of Object.entries(vieja.exc)) {
    const [id, vencida] = clave.split('|');
    if (id !== idViejo || !seMuda(vencida)) continue;
    mudadas.push([vencida, copiaProfunda(excepcion)]);
    delete vieja.exc[clave];
  }
  for (const [vencida, excepcion] of mudadas) {
    const nueva = enElDia(vencida, dia),
      pagas = pagasEnOtroMes[vencida] || [],
      origen = `${instViejo}|${idViejo}|${vencida}`;
    origenes[origen] = { nueva: `${instNuevo}|${idNuevo}|${nueva}`, salvo: pagas };
    if (excepcion.recup) excepcion.recup = excepcion.recup.filter(id => !pagas.includes(id));
    limpiarExcepcion(excepcion, fijosViejos, fijos, id => usadas.has(origen + '|' + id));
    if (tieneDatos(excepcion)) destino.exc[idNuevo + '|' + nueva] = excepcion;
  }
  for (const [vencida, ids] of Object.entries(pagasEnOtroMes)) {
    const nueva = enElDia(vencida, dia);
    compensados[nueva] = ids;
    vieja.exc[idViejo + '|' + vencida] = { cancelada: true, ausentes: [], extra: [], recup: [...ids] };
  }
  return { origenes, compensados };
}

/* cambia, en TODAS las agendas, el origen de las recuperaciones usadas que apuntaban a una fecha mudada. Modifica las
   agendas recibidas y devuelve los ids de instructor de las que cambiaron. */
export function reapuntarRecuperaciones(agendas, origenes) {
  const cambiadas = new Set();
  for (const [idInstructor, agenda] of Object.entries(agendas))
    for (const excepcion of Object.values(agenda.exc || {}))
      for (const [idAlumno, origen] of Object.entries(excepcion.usaRecup || {})) {
        const destino = origenes[origen];
        if (!destino || destino.salvo.includes(idAlumno) || destino.nueva === origen) continue;
        excepcion.usaRecup[idAlumno] = destino.nueva;
        cambiadas.add(idInstructor);
      }
  return cambiadas;
}
