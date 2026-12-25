// js/canchas.js — cuánto paga cada instructor de cancha por sus clases (1.5.0 · C3).
// Qué hace:
//   1. canchaDeClase dice si una clase (una ocurrencia de clasesDelDia) paga cancha, por qué y cuánto cuesta.
//      Paga: la clase dada, el turno vacío (sirve para reservar) y la cancelada "sobre la hora" (exc.cancha = 'si').
//      No paga: la cancelada con tiempo (o cancelada sin dato guardado) y la clase donde todos los alumnos anotados
//      avisaron a tiempo que faltan.
//   2. semanasDelMes devuelve los lunes de las semanas de un mes: una semana que cruza meses va ENTERA al mes de su
//      lunes, pero cada clase usa el costo de cancha del mes de su propia fecha.
//   3. canchasDelMes arma, para un instructor y un mes, una fila por semana y sede con sus clases, el total y el estado
//      del pago ("Pagado" vive en agendas/{instructor}.pagoCanchas['AAAA-MM-DD|idSede'] = { m: monto }).
//   4. resumenDeCanchas suma las filas: total, pagado y falta pagar.
// Qué usa: js/util.js (fechas), js/estado.js (estado) y js/reglas.js (clasesDelDia, costoDeCancha, mesDe, sedes).
// Quién lo usa: js/vistas/cobros-canchas.js (la pantalla) y, más adelante, las ganancias (C4).
// Todas LEEN estado y devuelven datos: no escriben nada en Firebase. Solo cuentan las clases PROPIAS del instructor (la
// cancha de una clase en conjunto la paga el líder; al ayudante no le toca nada).
// Cómo se importa: import { canchasDelMes, canchaDeClase } from './js/canchas.js?v=1.5.0';

import { diaDeSemana, formatearFecha, parsearFecha, sumarDias } from './util.js?v=1.5.0';
import { estado } from './estado.js?v=1.5.0';
import { clasesDelDia, costoDeCancha, listaSedes, sedePorId } from './reglas.js?v=1.5.0';

/* los motivos que ve el usuario en el detalle */
export const MOTIVOS_DE_CANCHA = {
  dada: 'Clase dada',
  vacio: 'Turno vacío',
  sobreLaHora: 'Cancelada sobre la hora',
  conTiempo: 'Cancelada con tiempo',
  avisaron: 'Todos avisaron a tiempo',
  sinAviso: 'Faltas sin aviso'
};

/* ¿esta ocurrencia paga cancha? Devuelve { paga, motivo, costo, sinCosto }:
   costo = lo que cuesta la cancha (el costo por hora del mes de ESA fecha); 0 si no paga o si no hay costo cargado
   (en ese caso sinCosto es true). */
export function canchaDeClase(ocurrencia) {
  const resultado = (paga, motivo) => {
    const costo = paga ? costoDeCancha(ocurrencia.clase.sede, ocurrencia.hora, ocurrencia.fechaTexto) : null;
    return { paga, motivo, costo: costo ?? 0, sinCosto: paga && costo === null };
  };
  if (ocurrencia.cancelada)
    return ocurrencia.excepcion.cancha === 'si'
      ? resultado(true, MOTIVOS_DE_CANCHA.sobreLaHora)
      : resultado(false, MOTIVOS_DE_CANCHA.conTiempo);
  /* fijos ausentes que de verdad siguen anotados en el turno (como en js/cobros.js) */
  const fijosDelTurno = ocurrencia.clase.tipo === 'esp' ? [] : ocurrencia.clase.alumnos || [],
    fijosAusentes = ocurrencia.ausentes.filter(id => fijosDelTurno.includes(id)),
    presentes = ocurrencia.alumnosQueVan.length,
    anotados = presentes + fijosAusentes.length + ocurrencia.ausentesExtra.length;
  if (!anotados) return resultado(true, MOTIVOS_DE_CANCHA.vacio);
  if (presentes) return resultado(true, MOTIVOS_DE_CANCHA.dada);
  const todosATiempo =
    fijosAusentes.every(id => (ocurrencia.aviso[id] || 'ok') === 'ok') &&
    ocurrencia.ausentesExtra.every(id => ocurrencia.faltaExtra[id] === 'ok');
  return todosATiempo ? resultado(false, MOTIVOS_DE_CANCHA.avisaron) : resultado(true, MOTIVOS_DE_CANCHA.sinAviso);
}

/* los lunes ('AAAA-MM-DD') de las semanas cuyo lunes cae en ese mes ('AAAA-MM') */
export function semanasDelMes(mes) {
  const lunes = [];
  let dia = parsearFecha(mes + '-01');
  while (diaDeSemana(dia) !== 0) dia = sumarDias(dia, 1);
  while (formatearFecha(dia).slice(0, 7) === mes) {
    lunes.push(formatearFecha(dia));
    dia = sumarDias(dia, 7);
  }
  return lunes;
}

/* clave del pago de una fila: lunes de la semana + sede */
export const clavePagoCancha = (lunes, idSede) => lunes + '|' + idSede;

/* las filas de un instructor en un mes: una por semana y sede donde tuvo clases (de lunes a domingo). Cada fila:
   { idInstructor, lunes, idSede, sede, clases: [{ fecha, hora, idClase, paga, motivo, costo, sinCosto }], cantidad
   (las que pagan), total, sinCosto (cuántas pagan sin costo cargado), pagado, montoPagado, cambio (¿el total de hoy es
   distinto del monto con que se marcó?) } */
export function canchasDelMes(idInstructor, mes) {
  const pagos = estado.agendas[idInstructor]?.pagoCanchas || {},
    ordenDeSede = id => Math.max(0, listaSedes().findIndex(sede => sede.id === id)),
    filas = [];
  for (const lunes of semanasDelMes(mes)) {
    const porSede = {};
    for (let desplazamiento = 0; desplazamiento < 7; desplazamiento++) {
      const fecha = formatearFecha(sumarDias(parsearFecha(lunes), desplazamiento));
      for (const ocurrencia of clasesDelDia(fecha)) {
        if (ocurrencia.idInstructor !== idInstructor) continue;
        const idSede = ocurrencia.clase.sede || '';
        (porSede[idSede] = porSede[idSede] || []).push({
          fecha,
          hora: ocurrencia.hora,
          idClase: ocurrencia.idClase,
          ...canchaDeClase(ocurrencia)
        });
      }
    }
    for (const [idSede, clases] of Object.entries(porSede)) {
      clases.sort((a, b) => a.fecha.localeCompare(b.fecha) || a.hora.localeCompare(b.hora));
      const pagan = clases.filter(clase => clase.paga),
        total = pagan.reduce((suma, clase) => suma + clase.costo, 0),
        pago = pagos[clavePagoCancha(lunes, idSede)],
        pagado = !!pago,
        montoPagado = pagado ? +pago.m || 0 : null;
      filas.push({
        idInstructor,
        lunes,
        idSede,
        sede: sedePorId(idSede)?.nombre || 'Sin sede',
        clases,
        cantidad: pagan.length,
        total,
        sinCosto: pagan.filter(clase => clase.sinCosto).length,
        pagado,
        montoPagado,
        cambio: pagado && montoPagado !== total
      });
    }
  }
  return filas.sort((a, b) => a.lunes.localeCompare(b.lunes) || ordenDeSede(a.idSede) - ordenDeSede(b.idSede));
}

/* suma de varias filas: { total, pagado, falta } (pagado = filas con la marca; falta = las que no la tienen) */
export const resumenDeCanchas = filas => ({
  total: filas.reduce((suma, fila) => suma + fila.total, 0),
  pagado: filas.filter(fila => fila.pagado).reduce((suma, fila) => suma + fila.total, 0),
  falta: filas.filter(fila => !fila.pagado).reduce((suma, fila) => suma + fila.total, 0)
});
