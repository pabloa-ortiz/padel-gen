// js/turnos.js — cambiar un turno sin tocar las semanas que ya pasaron (2.1.1).
// Qué hace: un turno es un horario semanal que vale desde "desde". Si se le cambia el día, la hora, la sede, el
//   instructor o los alumnos fijos, el turno viejo se cierra el domingo anterior a la semana elegida y sigue otro turno
//   con id nuevo. Así las semanas pasadas (clases, faltas y cobros) quedan como estaban.
//     - corteDe: el domingo anterior a la semana (lunes a domingo) de una fecha.
//     - tieneFechasAntes: ¿el turno tuvo alguna fecha hasta ese corte?
//     - cambiaElTurno: ¿cambió algo de lo que obliga a dividir?
//     - dividirTurno: muda al turno nuevo todo lo fechado después del corte (excepciones, cuotas y marcas "Adeuda").
//     - moverSoloEstaFecha: "Solo esta fecha" (2.3.0): un turno de un solo día y la fecha vieja marcada movidaA.
//     - pasarUnaVez / pasarParaSiempre: pasar un alumno a otra clase (2.3.0); sacarDeDestino lo saca de allá.
//     - reapuntarRecuperaciones: las recuperaciones usadas (y los pases) que apuntaban a una fecha mudada.
// Qué usa: js/util.js (fechas) y js/reglas.js (mesDe). No lee estado ni escribe en Firebase: recibe copias de las
//   agendas y las modifica; quien la llama las guarda.
// Quién lo usa: js/dialogo-clase.js (guardarDialogo), js/mover-clase.js, js/pasar-alumno.js y
//   tests/turnos.test.mjs.
// Cómo se importa: import { dividirTurno, corteDe } from './js/turnos.js?v=2.3.0';

import { copiaProfunda, diaDeSemana, formatearFecha, lunesDe, parsearFecha, sumarDias } from './util.js?v=2.3.0';
import { mesDe } from './reglas.js?v=2.3.0';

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
  for (const id of [...seVan, ...nuevos]) if (excepcion.pasaA) delete excepcion.pasaA[id];
  for (const id of [...fuera, ...nuevos]) {
    if (excepcion.faltaExtra) delete excepcion.faltaExtra[id];
    if (excepcion.usaRecup) delete excepcion.usaRecup[id];
  }
  if (excepcion.recup && !excepcion.cancelada)
    excepcion.recup = excepcion.recup.filter(id => !seVan.has(id) || conservaRecup(id));
  for (const campo of ['aviso', 'faltaExtra', 'usaRecup', 'reemp', 'pasaA'])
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
    excepcion.usaRecup ||
    excepcion.pasaA
  );

/* Pasa fechas de un turno a otro (o al mismo, en otra fecha): cuotas congeladas, marcas "Adeuda" y excepciones.
   'nuevaDe(fechaVieja)' dice a qué fecha pasa cada una ('' = no se toca). MODIFICA las agendas recibidas.
   Devuelve { origenes, compensados }, como dividirTurno. */
function mudarFechas({ agendas, instViejo, instNuevo, idViejo, idNuevo, fijosViejos, fijos, nuevaDe }) {
  const vieja = agendas[instViejo],
    destino = agendas[instNuevo],
    usadas = recuperacionesUsadas(agendas),
    origenes = {},
    compensados = {},
    pagasEnOtroMes = {};
  vieja.exc = vieja.exc || {};
  destino.exc = destino.exc || {};

  /* cuotas congeladas: las fechas pasan al turno nuevo con el mismo precio y la misma cantidad; el total no cambia */
  for (const [mes, datos] of Object.entries(vieja.cobros || {}))
    for (const [idAlumno, cuota] of Object.entries(datos.cuotas || {})) {
      const turno = cuota.clases?.[idViejo];
      if (!turno) continue;
      const quedan = [],
        mudadas = [];
      for (const vencida of turno.fechas) {
        const nueva = nuevaDe(vencida);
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
        const cuotaDestino = (destino.cobros[mes].cuotas[idAlumno] ||= { ...cuota, clases: {} }),
          antes = cuotaDestino.clases[idNuevo];
        cuotaDestino.clases[idNuevo] = antes
          ? { ...antes, fechas: antes.fechas.concat(mudadas).sort() }
          : { pp: turno.pp, n: turno.n, fechas: mudadas.sort() };
      }
    }

  /* marcas "Adeuda" de una clase: pasan a la clave nueva, en el mes de la fecha nueva */
  const marcas = [];
  for (const datos of Object.values(vieja.cobros || {}))
    for (const [idAlumno, deAlumno] of Object.entries(datos.adeudaClase || {}))
      for (const clave of Object.keys(deAlumno)) {
        const [id, vencida] = clave.split('|'),
          nueva = id === idViejo ? nuevaDe(vencida) : '';
        if (!nueva) continue;
        marcas.push({ idAlumno, nueva, valor: deAlumno[clave] });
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
    if (id !== idViejo || !nuevaDe(vencida)) continue;
    mudadas.push([vencida, copiaProfunda(excepcion)]);
    delete vieja.exc[clave];
  }
  for (const [vencida, excepcion] of mudadas) {
    const nueva = nuevaDe(vencida),
      pagas = pagasEnOtroMes[vencida] || [],
      origen = `${instViejo}|${idViejo}|${vencida}`;
    origenes[origen] = { nueva: `${instNuevo}|${idNuevo}|${nueva}`, salvo: pagas };
    if (excepcion.recup) excepcion.recup = excepcion.recup.filter(id => !pagas.includes(id));
    limpiarExcepcion(excepcion, fijosViejos, fijos, id => usadas.has(origen + '|' + id));
    if (tieneDatos(excepcion)) destino.exc[idNuevo + '|' + nueva] = excepcion;
  }
  for (const [vencida, ids] of Object.entries(pagasEnOtroMes)) {
    const nueva = nuevaDe(vencida);
    compensados[nueva] = ids;
    vieja.exc[idViejo + '|' + vencida] = { cancelada: true, ausentes: [], extra: [], recup: [...ids] };
  }
  return { origenes, compensados };
}

/* las clases movidas "solo esta fecha" (con movidaDe) que salieron de una fecha del turno: pasan a apuntar a la
   clave nueva. Modifica las agendas recibidas. */
function reapuntarMovidas(agendas, idViejo, idNuevo, nuevaDe) {
  for (const agenda of Object.values(agendas))
    for (const clase of Object.values(agenda.clases || {})) {
      const [id, vencida] = String(clase.movidaDe || '').split('|');
      if (id === idViejo && nuevaDe(vencida)) clase.movidaDe = idNuevo + '|' + nuevaDe(vencida);
    }
}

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
    clase = vieja.clases[idViejo],
    corte = corteDe(fecha),
    tope = clase.hasta || '',
    seMuda = f => f > corte && (!tope || f <= tope) && diaDe(f) === +clase.dia,
    nuevaDe = f => (seMuda(f) ? enElDia(f, dia) : '');
  if (dividir) vieja.clases[idViejo] = { ...clase, hasta: tope && tope < corte ? tope : corte };
  const resultado = mudarFechas({
    agendas,
    instViejo,
    instNuevo,
    idViejo,
    idNuevo,
    fijosViejos: clase.alumnos || [],
    fijos,
    nuevaDe
  });
  reapuntarMovidas(agendas, idViejo, idNuevo, nuevaDe);
  return resultado;
}

/* Pasa UNA fecha de un turno a otra fecha de otro turno de la misma agenda (o del mismo), con sus faltas, cuota, marcas
   "Adeuda" y recuperaciones. Modifica las agendas recibidas y devuelve { origenes, compensados }. */
const pasarUnaFecha = (agendas, instructor, idViejo, idNuevo, fechaVieja, fechaNueva) => {
  const fijos = agendas[instructor].clases[idViejo].alumnos || [];
  return mudarFechas({
    agendas,
    instViejo: instructor,
    instNuevo: instructor,
    idViejo,
    idNuevo,
    fijosViejos: fijos,
    fijos,
    nuevaDe: f => (f === fechaVieja ? fechaNueva : '')
  });
};

/* "Solo esta fecha" (2.3.0): mueve la clase de una fecha a otro día u hora sin tocar las demás. Crea un turno de un
   solo día (con movidaDe: 'idOriginal|fechaOriginal') y deja la fecha original cancelada con movidaA:
   'idNuevo|fechaNueva' (esas fechas no se muestran ni cuentan). Mover de nuevo una clase movida actualiza ese mismo
   turno; si vuelve a su día, hora y sede originales, todo queda como antes.
   Datos: { agendas (copias; se MODIFICAN), instructor, idClase, fecha (la que se mueve), fechaNueva, hora, idNuevo,
   noVolver (desde el formulario: aunque caiga en su horario original, sigue siendo una clase movida) }.
   Devuelve { origenes, compensados, idClase (la que queda con la fecha), deshecha (true si volvió al original) } */
export function moverSoloEstaFecha({ agendas, instructor, idClase, fecha, fechaNueva, hora, idNuevo, noVolver }) {
  const agenda = agendas[instructor],
    clase = agenda.clases[idClase],
    dia = diaDe(fechaNueva);
  agenda.exc = agenda.exc || {};
  if (clase.movidaDe) {
    const [idOriginal, fechaOriginal] = clase.movidaDe.split('|'),
      original = agenda.clases[idOriginal],
      vuelve =
        !noVolver &&
        !!original &&
        fechaNueva === fechaOriginal &&
        hora === original.hora &&
        (original.sede || '') === (clase.sede || '') &&
        diaDe(fechaOriginal) === +original.dia;
    if (vuelve) {
      delete agenda.exc[idOriginal + '|' + fechaOriginal];
      const resultado = pasarUnaFecha(agendas, instructor, idClase, idOriginal, fecha, fechaOriginal);
      delete agenda.clases[idClase];
      for (const clave of Object.keys(agenda.exc)) if (clave.startsWith(idClase + '|')) delete agenda.exc[clave];
      return { ...resultado, idClase: idOriginal, deshecha: true };
    }
    const resultado = pasarUnaFecha(agendas, instructor, idClase, idClase, fecha, fechaNueva);
    agenda.clases[idClase] = { ...clase, dia, hora, desde: fechaNueva, hasta: fechaNueva };
    const claveOriginal = idOriginal + '|' + fechaOriginal;
    if (agenda.exc[claveOriginal]) agenda.exc[claveOriginal].movidaA = idClase + '|' + fechaNueva;
    return { ...resultado, idClase, deshecha: false };
  }
  agenda.clases[idNuevo] = {
    ...copiaProfunda(clase),
    dia,
    hora,
    desde: fechaNueva,
    hasta: fechaNueva,
    movidaDe: idClase + '|' + fecha
  };
  const resultado = pasarUnaFecha(agendas, instructor, idClase, idNuevo, fecha, fechaNueva),
    claveVieja = idClase + '|' + fecha;
  /* si la cuota se quedó en esa fecha (otro mes), la excepción ya trae la recuperación: se le suma la marca */
  agenda.exc[claveVieja] = {
    cancelada: true,
    ausentes: [],
    extra: [],
    ...agenda.exc[claveVieja],
    movidaA: idNuevo + '|' + fechaNueva
  };
  return { ...resultado, idClase: idNuevo, deshecha: false };
}

/* "De acá en adelante" al arrastrar una clase (2.3.0): lo mismo que "Editar clase" al cambiar el día o la hora. La
   semana de 'fecha' (la de destino) es la primera con el horario nuevo y las anteriores quedan como estaban.
   Datos: { agendas (copias; se MODIFICAN), instructor, idClase, fecha, hora, idNuevo }.
   Devuelve { origenes, compensados, idClase (la que sigue), dividido } */
export function cambiarHorarioDesde({ agendas, instructor, idClase, fecha, hora, idNuevo }) {
  const agenda = agendas[instructor],
    guardada = agenda.clases[idClase],
    corte = corteDe(fecha),
    dia = diaDe(fecha),
    clase = { ...guardada, dia, hora },
    nuevo = { dia, hora, sede: guardada.sede, fijos: guardada.alumnos || [] },
    dividir = cambiaElTurno(guardada, nuevo, false) && tieneFechasAntes(guardada, corte),
    id = dividir ? idNuevo : idClase;
  if (dividir || !clase.desde || fecha < clase.desde) clase.desde = fecha;
  if (clase.hasta && fecha > clase.hasta) delete clase.hasta;
  const resultado =
    dividir || dia !== +guardada.dia
      ? dividirTurno({
          agendas,
          instViejo: instructor,
          instNuevo: instructor,
          idViejo: idClase,
          idNuevo: id,
          fecha,
          dia,
          fijos: nuevo.fijos,
          dividir
        })
      : { origenes: {}, compensados: {} };
  agenda.clases[id] = clase;
  return { ...resultado, idClase: id, dividido: dividir };
}

/* cambia, en TODAS las agendas, lo que apuntaba a una fecha mudada: el origen de las recuperaciones usadas (usaRecup)
   y el destino de los alumnos pasados (pasaA). Modifica las agendas recibidas y devuelve los ids de instructor de las
   que cambiaron. */
export function reapuntarRecuperaciones(agendas, origenes) {
  const cambiadas = new Set();
  for (const [idInstructor, agenda] of Object.entries(agendas))
    for (const excepcion of Object.values(agenda.exc || {}))
      for (const campo of ['usaRecup', 'pasaA'])
        for (const [idAlumno, clave] of Object.entries(excepcion[campo] || {})) {
          const destino = origenes[clave];
          if (!destino || destino.salvo.includes(idAlumno) || destino.nueva === clave) continue;
          excepcion[campo][idAlumno] = destino.nueva;
          cambiadas.add(idInstructor);
        }
  return cambiadas;
}

/* ---------- pasar un alumno a otra clase (2.3.0) ---------- */
/* 'idInstructor|idClase|fecha' en sus tres partes */
const partesDe = clave => {
  const partes = String(clave).split('|'),
    fecha = partes.pop(),
    idClase = partes.pop();
  return { instructor: partes.join('|'), idClase, fecha };
};
/* la excepción de una clase en una fecha (la crea si no estaba) */
const excepcionDe = (agenda, idClase, fecha) => {
  agenda.exc = agenda.exc || {};
  return (agenda.exc[idClase + '|' + fecha] ||= { ausentes: [], extra: [], cancelada: false });
};
/* saca la excepción si ya no tiene nada para guardar */
const soltarSiVacia = (agenda, idClase, fecha) => {
  const clave = idClase + '|' + fecha;
  if (agenda.exc?.[clave] && !tieneDatos(agenda.exc[clave]) && !agenda.exc[clave].movidaA) delete agenda.exc[clave];
};
/* saca un id de una lista y de varios objetos por alumno de la excepción */
const quitarId = (excepcion, idAlumno, listas, mapas) => {
  for (const campo of listas)
    if (excepcion[campo]) {
      excepcion[campo] = excepcion[campo].filter(id => id !== idAlumno);
      if (!excepcion[campo].length && campo === 'recup') delete excepcion[campo];
    }
  for (const campo of mapas)
    if (excepcion[campo]) {
      delete excepcion[campo][idAlumno];
      if (!Object.keys(excepcion[campo]).length) delete excepcion[campo];
    }
};
/* la marca "Adeuda" de un alumno en una clase: la saca y devuelve su valor (undefined si no había) */
const sacarMarca = (agenda, idAlumno, idClase, fecha) => {
  const mes = agenda.cobros?.[mesDe(fecha)],
    deAlumno = mes?.adeudaClase?.[idAlumno],
    clave = idClase + '|' + fecha;
  if (!deAlumno || !(clave in deAlumno)) return undefined;
  const valor = deAlumno[clave];
  delete deAlumno[clave];
  if (!Object.keys(deAlumno).length) delete mes.adeudaClase[idAlumno];
  if (!Object.keys(mes.adeudaClase).length) delete mes.adeudaClase;
  if (!Object.keys(mes).length) delete agenda.cobros[mesDe(fecha)];
  return valor;
};
/* anota la marca "Adeuda" de un alumno en una clase */
const ponerMarca = (agenda, idAlumno, idClase, fecha, valor) => {
  if (valor === undefined) return;
  agenda.cobros = agenda.cobros || {};
  const mes = (agenda.cobros[mesDe(fecha)] ||= {});
  mes.adeudaClase = mes.adeudaClase || {};
  mes.adeudaClase[idAlumno] = { ...mes.adeudaClase[idAlumno], [idClase + '|' + fecha]: valor };
};
/* dónde quedó como faltante "porque pasó" a esta clase: { agenda, idClase, fecha, instructor } o null */
const paseHacia = (agendas, idAlumno, clave) => {
  for (const [instructor, agenda] of Object.entries(agendas))
    for (const [claveOrigen, excepcion] of Object.entries(agenda.exc || {}))
      if (excepcion.pasaA?.[idAlumno] === clave) {
        const [idClase, fecha] = claveOrigen.split('|');
        return { agenda, instructor, idClase, fecha };
      }
  return null;
};

/* Saca de una clase al alumno que había llegado "pasado" (o esporádico) y devuelve lo que llevaba: su recuperación y
   su marca "Adeuda". */
export function sacarDeDestino(agendas, idAlumno, clave) {
  const { instructor, idClase, fecha } = partesDe(clave),
    agenda = agendas[instructor],
    excepcion = agenda?.exc?.[idClase + '|' + fecha];
  if (!agenda) return {};
  const llevaba = { usa: excepcion?.usaRecup?.[idAlumno], marca: sacarMarca(agenda, idAlumno, idClase, fecha) };
  if (excepcion) {
    if (excepcion.reemp) delete excepcion.reemp[idAlumno];
    if (excepcion.reemp && !Object.keys(excepcion.reemp).length) delete excepcion.reemp;
    quitarId(excepcion, idAlumno, ['extra'], ['faltaExtra', 'usaRecup']);
    soltarSiVacia(agenda, idClase, fecha);
  }
  return llevaba;
}

/* "Solo esta vez": el alumno pasa de una clase a otra nada más en esa fecha, y no le cuenta como falta.
   Datos: { agendas (copias; se MODIFICAN), origen y destino ('idInstructor|idClase|fecha'), idAlumno, ganaRecup (¿esa
   falta a tiempo le da una recuperación? lo decide ganaRecuperacion) }.
   Fijo en el origen: queda ausente con pasaA y en el destino va como esporádico (usando la recuperación que ganó).
   Esporádico o reemplazo: sale del origen y entra al destino con su recuperación y su marca "Adeuda".
   Devuelve los ids de instructor de las agendas que cambiaron. */
export function pasarUnaVez({ agendas, origen, destino, idAlumno, ganaRecup }) {
  const desde = partesDe(origen),
    hacia = partesDe(destino),
    agendaDesde = agendas[desde.instructor],
    agendaHacia = agendas[hacia.instructor],
    clase = agendaDesde.clases[desde.idClase],
    esFijo = clase.tipo !== 'esp' && (clase.alumnos || []).includes(idAlumno),
    cambiadas = new Set([desde.instructor, hacia.instructor]);
  let usa = '',
    marca;
  if (esFijo) {
    const excepcion = excepcionDe(agendaDesde, desde.idClase, desde.fecha);
    excepcion.ausentes = [...new Set([...(excepcion.ausentes || []), idAlumno])];
    quitarId(excepcion, idAlumno, ['recup'], ['aviso']);
    excepcion.pasaA = { ...excepcion.pasaA, [idAlumno]: destino };
    if (ganaRecup) {
      excepcion.recup = [...(excepcion.recup || []), idAlumno];
      usa = origen;
    }
  } else {
    /* si había llegado "pasado" desde otra clase, ese origen ahora apunta al destino nuevo */
    const anterior = paseHacia(agendas, idAlumno, origen);
    ({ usa = '', marca } = sacarDeDestino(agendas, idAlumno, origen));
    if (anterior) {
      cambiadas.add(anterior.instructor);
      const excepcion = anterior.agenda.exc[anterior.idClase + '|' + anterior.fecha];
      /* vuelve a su clase: se saca el pase y todo queda como antes */
      if (destino === `${anterior.instructor}|${anterior.idClase}|${anterior.fecha}`) {
        quitarId(excepcion, idAlumno, ['ausentes', 'recup'], ['pasaA', 'aviso']);
        soltarSiVacia(anterior.agenda, anterior.idClase, anterior.fecha);
        ponerMarca(agendaHacia, idAlumno, hacia.idClase, hacia.fecha, marca);
        return cambiadas;
      }
      excepcion.pasaA[idAlumno] = destino;
    }
  }
  const excepcion = excepcionDe(agendaHacia, hacia.idClase, hacia.fecha);
  excepcion.extra = [...new Set([...(excepcion.extra || []), idAlumno])];
  quitarId(excepcion, idAlumno, [], ['faltaExtra']);
  if (usa) excepcion.usaRecup = { ...excepcion.usaRecup, [idAlumno]: usa };
  ponerMarca(agendaHacia, idAlumno, hacia.idClase, hacia.fecha, marca);
  return cambiadas;
}

/* cambia los fijos de un turno desde la semana de 'fecha' (divide si tenía fechas antes) y devuelve el id que sigue */
function cambiarFijosDesde({ agendas, instructor, idClase, fecha, fijos, idNuevo }) {
  const agenda = agendas[instructor],
    guardada = agenda.clases[idClase],
    dividir = tieneFechasAntes(guardada, corteDe(fecha)),
    id = dividir ? idNuevo : idClase,
    clase = { ...guardada, alumnos: fijos };
  if (dividir) clase.desde = enElDia(fecha, guardada.dia);
  const resultado = dividirTurno({
    agendas,
    instViejo: instructor,
    instNuevo: instructor,
    idViejo: idClase,
    idNuevo: id,
    fecha,
    dia: +guardada.dia,
    fijos,
    dividir
  });
  agenda.clases[id] = clase;
  return { ...resultado, id };
}

/* Saca de las cuotas congeladas de un turno las fechas de un alumno desde 'fecha', y sus marcas "Adeuda" */
function sacarPagasDelAlumno(agenda, idAlumno, idClase, fecha) {
  const pagas = [],
    marcas = [];
  for (const [mes, datos] of Object.entries(agenda.cobros || {})) {
    const cuota = datos.cuotas?.[idAlumno],
      turno = cuota?.clases?.[idClase];
    if (turno) {
      for (const vencida of turno.fechas.filter(f => f >= fecha))
        pagas.push({ mes, vencida, cuota, pp: turno.pp, n: turno.n });
      turno.fechas = turno.fechas.filter(f => f < fecha);
      if (!turno.fechas.length) delete cuota.clases[idClase];
    }
    for (const clave of Object.keys(datos.adeudaClase?.[idAlumno] || {})) {
      const [id, vencida] = clave.split('|');
      if (id === idClase && vencida >= fecha) marcas.push(vencida);
    }
  }
  return { pagas, marcas: marcas.map(vencida => ({ vencida, valor: sacarMarca(agenda, idAlumno, idClase, vencida) })) };
}

/* "Para siempre": el alumno deja de ser fijo en el origen desde esa fecha y pasa a serlo en el destino desde la suya.
   Sus fechas ya pagas con la cuota pasan al turno nuevo, corridas la misma cantidad de días y con el mismo precio; la
   que cae en otro mes, no existe o está cancelada se convierte en una recuperación.
   Datos: { agendas (copias; se MODIFICAN), origen y destino ('idInstructor|idClase|fecha'), idAlumno, idNuevoOrigen,
   idNuevoDestino (ids para los turnos que se dividan) }.
   Devuelve { cambiadas (ids de instructor), origenes (para reapuntarRecuperaciones), idOrigen, idDestino } */
export function pasarParaSiempre({ agendas, origen, destino, idAlumno, idNuevoOrigen, idNuevoDestino }) {
  const desde = partesDe(origen),
    hacia = partesDe(destino),
    agendaDesde = agendas[desde.instructor],
    agendaHacia = agendas[hacia.instructor],
    corridos = Math.round((parsearFecha(hacia.fecha) - parsearFecha(desde.fecha)) / 86400000),
    { pagas, marcas } = sacarPagasDelAlumno(agendaDesde, idAlumno, desde.idClase, desde.fecha),
    fijosDe = (agenda, idClase) => agenda.clases[idClase].alumnos || [];
  const primero = cambiarFijosDesde({
    agendas,
    instructor: desde.instructor,
    idClase: desde.idClase,
    fecha: desde.fecha,
    fijos: fijosDe(agendaDesde, desde.idClase).filter(id => id !== idAlumno),
    idNuevo: idNuevoOrigen
  });
  const porElPrimero = reapuntarRecuperaciones(agendas, primero.origenes);
  const segundo = cambiarFijosDesde({
    agendas,
    instructor: hacia.instructor,
    idClase: hacia.idClase,
    fecha: hacia.fecha,
    fijos: [...fijosDe(agendaHacia, hacia.idClase).filter(id => id !== idAlumno), idAlumno],
    idNuevo: idNuevoDestino
  });
  const turno = agendaHacia.clases[segundo.id],
    correr = f => formatearFecha(sumarDias(parsearFecha(f), corridos)),
    seDa = f =>
      f >= hacia.fecha &&
      diaDe(f) === +turno.dia &&
      (!turno.hasta || f <= turno.hasta) &&
      !agendaHacia.exc?.[segundo.id + '|' + f]?.cancelada;
  for (const { mes, vencida, cuota, pp, n } of pagas) {
    const nueva = correr(vencida);
    if (mesDe(nueva) === mes && seDa(nueva)) {
      agendaHacia.cobros = agendaHacia.cobros || {};
      agendaHacia.cobros[mes] = agendaHacia.cobros[mes] || {};
      const cuotas = (agendaHacia.cobros[mes].cuotas ||= {}),
        suya = (cuotas[idAlumno] ||= { ...cuota, clases: {} }),
        antes = suya.clases[segundo.id];
      suya.clases[segundo.id] = antes
        ? { ...antes, fechas: [...antes.fechas, nueva].sort() }
        : { pp, n, fechas: [nueva] };
    } else {
      /* no hay fecha nueva para darle: la paga sigue en su cuota (el total no cambia) y recibe una recuperación */
      const quedo = (cuota.clases[primero.id] ||= { pp, n, fechas: [] });
      quedo.fechas = [...quedo.fechas, vencida].sort();
      const excepcion = excepcionDe(agendaDesde, primero.id, vencida);
      excepcion.recup = [...new Set([...(excepcion.recup || []), idAlumno])];
    }
  }
  for (const { vencida, valor } of marcas) ponerMarca(agendaHacia, idAlumno, segundo.id, correr(vencida), valor);
  return {
    cambiadas: new Set([desde.instructor, hacia.instructor, ...porElPrimero]),
    origenes: segundo.origenes,
    idOrigen: primero.id,
    idDestino: segundo.id
  };
}
