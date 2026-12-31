// js/marcas-cobros.js — lo que Cobros escribe en una agenda: las marcas de "debe", "pagó", "cancha paga", etc.
// Qué hace: cada marca se describe como un "cambio" ({ tipo, idInstructor, ...}) y aplicarCambio lo escribe sobre una
//   COPIA de la agenda. Así los modales de Cobros pueden probar los cambios en pantalla sin guardar nada, y recién al
//   tocar "Guardar cambios" se escriben todos juntos (guardarCambios, una sola escritura).
// Tipos de cambio:
//   'mes'        { idAlumno, mes, valor }         marca "Adeuda" del mes (true = debe)
//   'clase'      { idAlumno, mes, clave, valor }  marca "Adeuda" de una clase 'idClase|AAAA-MM-DD' (true = debe)
//   'todo'       { idAlumno, mes }                "Pagó todo el mes": saca la marca del mes y las de las clases
//   'volver'     { idAlumno, mes }                "Volver a membresía"
//   'recalcular' { idAlumno, mes, cuota }         cambia la cuota congelada por otra
//   'cancelada'  { clave, valor }                 ¿se paga la cancha de la clase cancelada 'idClase|fecha'? 'si'|'no'
//   'cancha'     { clave, valor, monto }          semana y sede 'lunes|sede' pagada (true) o no
//   'comision'   { mes, valor, monto }            comisión del mes pagada
//   'ayudante'   { clave, valor, monto }          pago al ayudante 'AAAA-MM|idAyudante'
// Qué usa: js/estado.js, js/util.js, js/reglas.js (el día 10), js/cobros.js (congelarCuota) y js/firebase.js.
// Quién lo usa: js/vistas/cobros.js y los modales de Cobros.
import { copiaProfunda } from './util.js?v=2.2.0';
import { estado } from './estado.js?v=2.2.0';
import { diaDePasoAPorClase, puedeEditar } from './reglas.js?v=2.2.0';
import { congelarCuota } from './cobros.js?v=2.2.0';
import { guardarLote, escribirAgenda } from './firebase.js?v=2.2.0';

/* la entrada de un mes en agenda.cobros (la crea si no existe) */
export const entradaDelMes = (agenda, mes, hoy) => {
  agenda.cobros = agenda.cobros || {};
  agenda.cobros[mes] = agenda.cobros[mes] || { creada: hoy };
  return agenda.cobros[mes];
};
/* saca del mes lo que quedó vacío (adeuda, porClase, adeudaClase, el mes entero) para no guardar campos vacíos */
export function limpiarEntradaDelMes(agenda, mes) {
  const entrada = agenda.cobros?.[mes];
  if (!entrada) return;
  for (const idAlumno of Object.keys(entrada.adeudaClase || {}))
    if (!Object.keys(entrada.adeudaClase[idAlumno] || {}).length) delete entrada.adeudaClase[idAlumno];
  for (const campo of ['adeuda', 'porClase', 'adeudaClase'])
    if (entrada[campo] && !Object.keys(entrada[campo]).length) delete entrada[campo];
  if (!Object.keys(entrada.cuotas || {}).length && !entrada.adeuda && !entrada.porClase && !entrada.adeudaClase)
    delete agenda.cobros[mes];
}
/* un miembro que adeudó pasado el día 10 se anota como "pasó a por clase" (así sacar la marca no lo devuelve a la
   cuota) */
function anotarPasoAPorClase(entrada, idInstructor, idAlumno, mes, hoy) {
  const esMiembro = !!entrada.cuotas?.[idAlumno] || !!congelarCuota(idInstructor, idAlumno, mes, hoy);
  if (!esMiembro || hoy < diaDePasoAPorClase(mes)) return;
  entrada.porClase = entrada.porClase || {};
  entrada.porClase[idAlumno] = entrada.porClase[idAlumno] || diaDePasoAPorClase(mes);
}
/* pone o saca una marca { m: monto } en agenda[campo][clave] */
function marcarPago(agenda, campo, clave, valor, monto) {
  if (valor) {
    agenda[campo] = agenda[campo] || {};
    agenda[campo][clave] = { m: monto };
  } else if (agenda[campo]) delete agenda[campo][clave];
}
/* escribe un cambio sobre la copia de una agenda */
export function aplicarCambio(agenda, cambio, hoy) {
  const { tipo, idInstructor, idAlumno, mes, clave, valor, monto } = cambio;
  if (tipo === 'cancha') return marcarPago(agenda, 'pagoCanchas', clave, valor, monto);
  if (tipo === 'comision') return marcarPago(agenda, 'pagoComision', mes, valor, monto);
  if (tipo === 'ayudante') return marcarPago(agenda, 'pagoAyudante', clave, valor, monto);
  if (tipo === 'cancelada') {
    const excepcion = agenda.exc?.[clave];
    if (excepcion?.cancelada) excepcion.cancha = valor;
    return;
  }
  const entrada = entradaDelMes(agenda, mes, hoy);
  if (tipo === 'mes') {
    anotarPasoAPorClase(entrada, idInstructor, idAlumno, mes, hoy);
    entrada.adeuda = entrada.adeuda || {};
    if (valor) entrada.adeuda[idAlumno] = true;
    else delete entrada.adeuda[idAlumno];
  } else if (tipo === 'clase') {
    entrada.adeudaClase = entrada.adeudaClase || {};
    entrada.adeudaClase[idAlumno] = entrada.adeudaClase[idAlumno] || {};
    if (valor) entrada.adeudaClase[idAlumno][clave] = true;
    else delete entrada.adeudaClase[idAlumno][clave];
  } else if (tipo === 'todo') {
    if (entrada.adeuda?.[idAlumno]) anotarPasoAPorClase(entrada, idInstructor, idAlumno, mes, hoy);
    if (entrada.adeuda) delete entrada.adeuda[idAlumno];
    if (entrada.adeudaClase) delete entrada.adeudaClase[idAlumno];
  } else if (tipo === 'volver') {
    if (entrada.porClase) delete entrada.porClase[idAlumno];
  } else if (tipo === 'recalcular') {
    entrada.cuotas = entrada.cuotas || {};
    entrada.cuotas[idAlumno] = cambio.cuota;
  }
  limpiarEntradaDelMes(agenda, mes);
}
/* las copias de las agendas con los cambios puestos: { idInstructor: agenda }. Solo las que el usuario puede
   escribir */
export function agendasConCambios(cambios, hoy) {
  const copias = {};
  for (const cambio of cambios) {
    const id = cambio.idInstructor;
    if (!estado.agendas[id] || !puedeEditar(id)) continue;
    copias[id] = copias[id] || copiaProfunda(estado.agendas[id]);
    aplicarCambio(copias[id], cambio, hoy);
  }
  return copias;
}
/* corre `cuenta` como si los cambios ya estuvieran guardados (para mostrar los montos antes de guardar) */
export function conCambios(cambios, hoy, cuenta) {
  const copias = agendasConCambios(cambios, hoy),
    originales = {};
  for (const [id, copia] of Object.entries(copias)) {
    originales[id] = estado.agendas[id];
    estado.agendas[id] = copia;
  }
  try {
    return cuenta();
  } finally {
    Object.assign(estado.agendas, originales);
  }
}
/* ¿los cambios modifican algo de lo que está guardado? */
export const hayCambiosDeVerdad = (cambios, hoy) =>
  Object.entries(agendasConCambios(cambios, hoy)).some(
    ([id, copia]) => ordenado(copia) !== ordenado(estado.agendas[id])
  );
/* texto para comparar dos objetos sin que importe el orden de los campos ni los campos vacíos */
const ordenado = valor =>
  JSON.stringify(valor, (clave, v) =>
    v && typeof v === 'object' && !Array.isArray(v)
      ? Object.fromEntries(
          Object.entries(v)
            .filter(([, x]) => !(x && typeof x === 'object' && !Array.isArray(x) && !Object.keys(x).length))
            .sort(([a], [b]) => a.localeCompare(b))
        )
      : v
  );
/* guarda en UNA escritura todas las agendas que cambiaron */
export function guardarCambios(cambios, hoy, aviso) {
  const copias = Object.entries(agendasConCambios(cambios, hoy)).filter(
    ([id, copia]) => ordenado(copia) !== ordenado(estado.agendas[id])
  );
  if (!copias.length) return Promise.resolve();
  return guardarLote(b => {
    for (const [id, agenda] of copias) escribirAgenda(b, id, agenda);
  }, aviso);
}
/* la lista de cambios sin guardar de un modal: poner(cambio) reemplaza al anterior de la misma marca; si el valor
   vuelve
   a ser el guardado, el cambio se saca */
export function crearBorrador(hoy) {
  const mapa = new Map();
  const claveDe = c => [c.tipo, c.idInstructor, c.idAlumno, c.mes, c.clave].join('~');
  return {
    lista: () => [...mapa.values()],
    tiene: cambio => mapa.has(claveDe(cambio)),
    quitar: cambio => mapa.delete(claveDe(cambio)),
    vaciar: () => mapa.clear(),
    poner(cambio) {
      mapa.delete(claveDe(cambio));
      /* "pagó todo" pisa lo que se había tocado antes de ese alumno en ese mes */
      if (cambio.tipo === 'todo')
        for (const [clave, c] of mapa)
          if (c.idAlumno === cambio.idAlumno && c.mes === cambio.mes && c.idInstructor === cambio.idInstructor)
            mapa.delete(clave);
      const antes = [...mapa.values()];
      if (hayCambiosDeVerdadDesde(antes, cambio, hoy)) mapa.set(claveDe(cambio), cambio);
    },
    sucio: () => hayCambiosDeVerdad([...mapa.values()], hoy),
    guardar: aviso => guardarCambios([...mapa.values()], hoy, aviso)
  };
}
/* ¿`cambio` modifica algo respecto de lo guardado más los cambios anteriores? */
function hayCambiosDeVerdadDesde(antes, cambio, hoy) {
  const sin = agendasConCambios(antes, hoy)[cambio.idInstructor] || estado.agendas[cambio.idInstructor],
    con = copiaProfunda(sin);
  aplicarCambio(con, cambio, hoy);
  return ordenado(sin) !== ordenado(con);
}
