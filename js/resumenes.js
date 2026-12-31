// js/resumenes.js — los textos que salen del menú ⋯ de los modales de Cobros: "Copiar resumen" y "Enviar por WhatsApp"
// (2.2.0).
// Qué hace: cinco funciones puras, una por modal. Reciben los datos ya calculados (los mismos que se ven en pantalla) y
//   devuelven el texto. No leen la agenda ni guardan nada, y nunca incluyen notas ni datos internos.
// Qué exporta: resumenDeAlumno, resumenDeCancha, resumenDeAyudante, resumenDeComision, resumenDeGanancias.
// Qué usa: js/util.js (formatearPrecio). Quién lo usa: las vistas de Cobros. Pruebas: tests/resumenes.test.mjs.
// ¿Dónde cambio…? el texto de un mensaje → su función.
import { formatearPrecio, pluralizar } from './util.js?v=2.2.0';

/* " (estimado)" cuando corresponde */
const estimadoSi = si => (si ? ' (estimado)' : '');
/* junta los párrafos con una línea en blanco; cada párrafo es una lista de renglones */
const armar = (...parrafos) =>
  parrafos
    .map(p => [].concat(p).filter(Boolean).join('\n'))
    .filter(Boolean)
    .join('\n\n');
/* un monto con + o − */
const conSigno = monto => (monto > 0 ? '+ ' : monto < 0 ? '− ' : '') + formatearPrecio(Math.abs(monto));

/* { nombre (de pila), mes ('diciembre'), renglones: [{ texto, monto }], total, estimado }. Solo lo que debe */
export function resumenDeAlumno({ nombre, mes, renglones, total, estimado }) {
  if (!renglones.length) return `Hola ${nombre}, no tenés nada pendiente de ${mes}.`;
  return armar(
    `Hola ${nombre}! Te paso tu cuenta de ${mes}:`,
    renglones.map(r => `${r.texto}: ${formatearPrecio(r.monto)}`),
    `Total: ${formatearPrecio(total)}${estimadoSi(estimado)}`
  );
}
/* las horas de un día, en orden: "9:00, 18:00 (2 canchas), 20:00 (cancelada)" */
const horasDelDia = clases =>
  [...new Set(clases.map(c => c.hora))]
    .sort()
    .map(hora => {
      const esas = clases.filter(c => c.hora === hora),
        nota = esas.length > 1 ? ` (${esas.length} canchas)` : esas[0].cancelada ? ' (cancelada)' : '';
      return hora.replace(/^0/, '') + nota;
    })
    .join(', ');
/* para el club. { sede ('' = sin sede), semana ('del 14 al 20 de diciembre'), abierto (¿se ven las clases?),
   clases: [{ fecha, dia ('Lunes 14'), hora, cancelada }] (solo las que se pagan), total } */
export function resumenDeCancha({ sede, semana, abierto, clases, total }) {
  const fechas = [...new Set(clases.map(c => c.fecha))].sort(),
    porDia = fechas.map(fecha => {
      const delDia = clases.filter(c => c.fecha === fecha);
      return `${delDia[0].dia}: ${horasDelDia(delDia)}`;
    });
  return armar(
    `Hola, te paso las canchas${sede ? ' de ' + sede : ''} ${semana}:`,
    abierto ? porDia : [],
    [pluralizar(clases.length, 'hora', 'horas'), `Total: ${formatearPrecio(total)}`]
  );
}
/* el total visto desde quien recibe el mensaje: si le pagan, o si paga */
const totalPara = (recibe, total, estimado) =>
  `${recibe ? '🟢 Recibís' : '🔴 Pagás'}: ${formatearPrecio(total)}${estimadoSi(estimado)}`;
/* { saludo (a quién va), propias (lo manda el ayudante), mes, clases: [{ texto, monto }], total, estimado } */
export function resumenDeAyudante({ saludo, propias, mes, clases, total, estimado }) {
  return armar(
    `Hola ${saludo}! Te paso ${propias ? 'mis' : 'tus'} clases como ayudante de ${mes}:`,
    clases.map(c => `${c.texto}: ${formatearPrecio(c.monto)}`),
    totalPara(!propias, total, estimado)
  );
}
/* { saludo (a quién va, puede ir vacío), recibe (¿quien lo recibe es quien cobra?), mes, total, estimado,
   sedes: [{ sede, porcentaje, base, comision }] } */
export function resumenDeComision({ saludo, recibe, mes, total, estimado, sedes }) {
  return armar(
    `Hola${saludo ? ' ' + saludo : ''}! Te paso ${recibe ? 'tu' : 'la'} comisión de ${mes}:`,
    sedes.map(s => `${s.sede}: ${s.porcentaje}% de ${formatearPrecio(s.base)} = ${formatearPrecio(s.comision)}`),
    totalPara(recibe, total, estimado)
  );
}
/* { titulo ('Mis ganancias'), mes, total, estimado, renglones: [{ texto, monto, signo? }] }. Con `signo: true` el
   renglón sale con + o − (comisiones, ayudantes) */
export function resumenDeGanancias({ titulo, mes, total, estimado, renglones }) {
  return armar(
    `${titulo} de ${mes}: ${formatearPrecio(total)}${estimadoSi(estimado)}`,
    renglones.map(r => `${r.texto}: ${r.signo ? conSigno(r.monto) : formatearPrecio(r.monto)}`)
  );
}
