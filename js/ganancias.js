// js/ganancias.js — cuánto gana cada instructor en un mes: facturado, cancha, ayudante y comisión (1.5.0 · C4).
// Qué hace:
//   1. valoresDelMes parte lo FACTURADO de un instructor en un mes (lo mismo que Cobros, sin la deuda anterior) por
//      sede y por clase. La cuota se reparte por turno: cada fecha de la cuota vale precio × (1 − descuento) y va a
//      la sede de ese turno. Una clase "En la cuota" vale eso mismo; "Usa recuperación" vale $0 (ya se cobró en la
//      cuota).
//   2. ayudantesDelLider arma, por cada ayudante, las clases en conjunto del mes: valor de la clase − cancha de esa
//      clase = neto; el ayudante cobra el % del ayudante sobre el neto (nunca negativo) y el líder se queda con el
//      resto.
//   3. comisionDelMes calcula la comisión de la academia por sede: (facturado de la sede − cancha de la sede) × % de
//      esa sede en ese mes. La pagan todos los instructores menos el vinculado a la academia
//      (config/main.academiaInst).
//   4. gananciasDelMes junta todo para UN instructor: facturado, cancha, comisión, ayudantes, lo que ganó como
//      ayudante y lo que le queda. academiaDelMes suma las comisiones de todos (la tarjeta "Academia" y lo que cobra
//      el vinculado).
//   5. Las marcas "Pagado al ayudante" (agendas/{líder}.pagoAyudante['AAAA-MM|idAyudante'] = { m: monto }) y
//      "Comisión pagada" (agendas/{autónomo}.pagoComision['AAAA-MM'] = { m: monto }) se leen con estadoDePago.
// Qué usa: js/util.js (fechas), js/estado.js (estado), js/reglas.js (clasesDelDia, porcentajes, sedes), js/cobros.js
//   (cobrosDelMes, las líneas de cada alumno) y js/canchas.js (canchaDeClase, canchasDelMes, semanasDelMes).
// Quién lo usa: js/vistas/cobros-ganancias.js (la pantalla).
// Todas LEEN estado y devuelven datos: no escriben nada en Firebase. Los meses se respetan igual que en Canchas: la
// cancha (y las clases del ayudante) van por semana, y una semana que cruza meses va ENTERA al mes de su lunes, pero
// cada clase usa el costo y los % del mes de su propia fecha. Lo facturado va por mes calendario, como Cobros.
// Cómo se importa: import { gananciasDelMes, academiaDelMes } from './js/ganancias.js?v=1.4.1';

import { formatearFecha, parsearFecha, sumarDias, ultimoDiaDelMes } from './util.js?v=1.4.1';
import { estado } from './estado.js?v=1.4.1';
import { clasesDelDia, listaDeCanchas, listaSedes, mesDe, porcentajes, sedePorId } from './reglas.js?v=1.4.1';
import { cobrosDelMes } from './cobros.js?v=1.4.1';
import { canchaDeClase, canchasDelMes, semanasDelMes } from './canchas.js?v=1.4.1';

/* ids de instructores que hay en la app */
const idsDeInstructores = () => Object.keys(estado.agendas || {});
/* id del instructor vinculado a la academia ('' si no hay o ya no existe) */
export const instructorVinculado = () =>
  estado.config.academiaInst && estado.agendas[estado.config.academiaInst] ? estado.config.academiaInst : '';
/* ¿ese instructor paga comisión a la academia? (todos menos el vinculado) */
export const pagaComision = idInstructor => instructorVinculado() !== idInstructor;
/* nombre de una sede */
const nombreDeSede = idSede => sedePorId(idSede)?.nombre || (idSede ? 'Sede' : 'Sin sede');
/* orden de las sedes como en Ajustes */
const ordenDeSede = idSede => Math.max(0, listaSedes().findIndex(sede => sede.id === idSede));
/* ¿el mes todavía no terminó? (entonces las cuentas son estimadas) */
const mesEnCurso = (mes, hoy) => hoy <= ultimoDiaDelMes(mes + '-01');
/* guarda el resultado de una cuenta en 'cache' (un objeto que se pasa de una función a otra para no repetirla) */
const recordar = (cache, clave, calcular) => (clave in cache ? cache[clave] : (cache[clave] = calcular()));

/* Estado de una marca de pago: { pagado, montoPagado, cambio } (cambio = el monto de hoy es distinto del de la marca)
*/
export function estadoDePago(marca, montoActual) {
  const pagado = !!marca,
    montoPagado = pagado ? +marca.m || 0 : null;
  return { pagado, montoPagado, cambio: pagado && montoPagado !== Math.round(montoActual) };
}

/* ===== 1. Lo facturado, por sede y por clase ===== */
/* { porSede: { idSede: monto exacto }, porClase: { 'idClase|fecha': valor exacto }, sinPrecio } del mes de UN
instructor,
   a partir de las mismas filas de Cobros (cobrosDelMes). */
export function valoresDelMes(idInstructor, mes, hoy, cache = {}) {
  return recordar(cache, 'v|' + idInstructor + '|' + mes, () => {
    const agenda = estado.agendas[idInstructor],
      porSede = {},
      porClase = {};
    let sinPrecio = 0;
    const sumar = (objeto, clave, valor) => (objeto[clave] = (objeto[clave] || 0) + valor);
    for (const fila of cobrosDelMes(mes, idInstructor, hoy)) {
      sinPrecio += fila.sinPrecio;
      const descuento = fila.cuota ? 1 - (+fila.cuota.desc || 0) / 100 : 1,
        turnos = {};
      for (const turno of fila.cuota?.turnos || []) turnos[turno.idClase] = turno;
      /* la cuota va a la sede de cada turno, fecha por fecha (un miembro que pasó a por clase no usa su cuota) */
      if (fila.cuota && !fila.pasoAPorClase)
        for (const turno of fila.cuota.turnos)
          if (turno.pp !== null && turno.pp !== undefined)
            sumar(porSede, agenda?.clases?.[turno.idClase]?.sede || '', turno.pp * descuento * turno.fechas.length);
      for (const linea of fila.lineas) {
        let valor = linea.importe;
        if (linea.tipo === 'cuota') {
          const turno = turnos[linea.idClase];
          valor = turno && turno.pp !== null && turno.pp !== undefined ? turno.pp * descuento : 0;
        } else sumar(porSede, linea.sede || '', linea.importe);
        sumar(porClase, linea.idClase + '|' + linea.fecha, valor);
      }
    }
    return { porSede, porClase, sinPrecio };
  });
}

/* ===== 2. La cancha del mes, por sede (las mismas filas de la pantalla Canchas) ===== */
function canchaDelMes(idInstructor, mes, cache = {}) {
  return recordar(cache, 'c|' + idInstructor + '|' + mes, () => {
    const porSede = {};
    let sinCosto = 0;
    for (const fila of canchasDelMes(idInstructor, mes)) {
      porSede[fila.idSede] = (porSede[fila.idSede] || 0) + fila.total;
      sinCosto += fila.sinCosto;
    }
    return { porSede, total: Object.values(porSede).reduce((suma, monto) => suma + monto, 0), sinCosto };
  });
}

/* ===== 3. Ayudantes (clases en conjunto) ===== */
/* Lo que cobra cada ayudante de un líder en un mes: { idAyudante: { idAyudante, clases: [{ fecha, hora, sede, idClase,
   valor, cancha, neto, porcentaje, monto, motivo }], totalExacto, total, pago: { pagado, montoPagado, cambio },
   sinPorcentajes } }. Neto = valor − cancha de esa clase; si es cero o negativo el ayudante cobra $0 en esa clase.
   Solo cuentan las clases NO canceladas. */
export function ayudantesDelLider(idLider, mes, hoy, cache = {}) {
  return recordar(cache, 'a|' + idLider + '|' + mes, () => {
    const resultado = {};
    for (const lunes of semanasDelMes(mes))
      for (let desplazamiento = 0; desplazamiento < 7; desplazamiento++) {
        const fecha = formatearFecha(sumarDias(parsearFecha(lunes), desplazamiento));
        for (const ocurrencia of clasesDelDia(fecha)) {
          if (ocurrencia.idInstructor !== idLider || !ocurrencia.ayudante || ocurrencia.cancelada) continue;
          const sede = ocurrencia.clase.sede || '',
            valor = valoresDelMes(idLider, mesDe(fecha), hoy, cache).porClase[ocurrencia.idClase + '|' + fecha] || 0,
            cancha = canchaDeClase(ocurrencia).costo,
            neto = valor - cancha,
            porcentaje = porcentajes(fecha, sede),
            monto = neto > 0 && porcentaje ? (neto * porcentaje.ayudante) / 100 : 0,
            ayudante = (resultado[ocurrencia.ayudante] = resultado[ocurrencia.ayudante] || {
              idAyudante: ocurrencia.ayudante,
              clases: [],
              sinPorcentajes: false
            });
          if (!porcentaje) ayudante.sinPorcentajes = true;
          ayudante.clases.push({
            fecha,
            hora: ocurrencia.hora,
            sede,
            idClase: ocurrencia.idClase,
            valor,
            cancha,
            neto,
            porcentaje: porcentaje ? porcentaje.ayudante : 0,
            monto,
            motivo: !porcentaje ? 'Sin porcentaje cargado' : neto <= 0 ? 'La cancha cubre todo' : ''
          });
        }
      }
    const pagos = estado.agendas[idLider]?.pagoAyudante || {};
    for (const ayudante of Object.values(resultado)) {
      ayudante.clases.sort((a, b) => a.fecha.localeCompare(b.fecha) || a.hora.localeCompare(b.hora));
      ayudante.totalExacto = ayudante.clases.reduce((suma, clase) => suma + clase.monto, 0);
      ayudante.total = Math.round(ayudante.totalExacto);
      ayudante.pago = estadoDePago(pagos[mes + '|' + ayudante.idAyudante], ayudante.total);
    }
    return resultado;
  });
}

/* ===== 4. Comisión de la academia ===== */
/* La comisión de UN instructor en un mes, por sede: { porSede: [{ idSede, sede, facturado, cancha, base, porcentaje,
   comisionExacta, comision }], totalExacto, total, pago: { pagado, montoPagado, cambio }, sinPorcentajes } o null si
   el instructor no paga comisión (el vinculado). Base cero o negativa: comisión $0 en esa sede. El % es el del mes. */
export function comisionDelMes(idInstructor, mes, hoy, cache = {}) {
  if (!pagaComision(idInstructor)) return null;
  const facturado = valoresDelMes(idInstructor, mes, hoy, cache).porSede,
    cancha = canchaDelMes(idInstructor, mes, cache).porSede,
    sedes = [...new Set([...Object.keys(facturado), ...Object.keys(cancha)])].sort(
      (a, b) => ordenDeSede(a) - ordenDeSede(b)
    ),
    sinLista = !listaDeCanchas(mes);
  const porSede = sedes.map(idSede => {
    const montoFacturado = Math.round(facturado[idSede] || 0),
      montoCancha = cancha[idSede] || 0,
      base = montoFacturado - montoCancha,
      porcentaje = porcentajes(mes + '-01', idSede)?.comision || 0,
      comisionExacta = base > 0 ? (base * porcentaje) / 100 : 0;
    return {
      idSede,
      sede: nombreDeSede(idSede),
      facturado: montoFacturado,
      cancha: montoCancha,
      base,
      porcentaje,
      comisionExacta,
      comision: Math.round(comisionExacta)
    };
  });
  const totalExacto = porSede.reduce((suma, fila) => suma + fila.comisionExacta, 0),
    total = Math.round(totalExacto);
  return {
    porSede,
    totalExacto,
    total,
    pago: estadoDePago(estado.agendas[idInstructor]?.pagoComision?.[mes], total),
    sinPorcentajes: sinLista && porSede.some(fila => fila.facturado > 0)
  };
}

/* ===== 5. Todo junto ===== */
/* Las ganancias de UN instructor en un mes. Forma:
   { idInstructor, mes, estimado, facturado, porSede (las filas de la comisión, o las sedes con su facturado y cancha si
no paga), cancha, comision: {…comisionDelMes} | null (el vinculado), comisionesRecibidas (lo que cobra el vinculado:
     la suma de las comisiones de los demás), ayudantes: [{…ayudantesDelLider}], totalAyudantes, comoAyudante: [{
     idLider, clases, total, pago }], totalComoAyudante, queda, sinPrecio, sinCosto, sinPorcentajes }
   Autónomo: queda = facturado − cancha − comisión − ayudantes + lo ganado como ayudante.
   Vinculado a la academia: queda = facturado − cancha − ayudantes + las comisiones de los autónomos. */
export function gananciasDelMes(idInstructor, mes, hoy, cache = {}) {
  const valores = valoresDelMes(idInstructor, mes, hoy, cache),
    cancha = canchaDelMes(idInstructor, mes, cache),
    comision = comisionDelMes(idInstructor, mes, hoy, cache),
    ayudantes = Object.values(ayudantesDelLider(idInstructor, mes, hoy, cache)),
    comoAyudante = [];
  for (const idLider of idsDeInstructores()) {
    if (idLider === idInstructor) continue;
    const mio = ayudantesDelLider(idLider, mes, hoy, cache)[idInstructor];
    if (mio)
comoAyudante.push({ idLider, clases: mio.clases, total: mio.total, pago: mio.pago, sinPorcentajes: mio.sinPorcentajes
      });
  }
  const facturado = Math.round(Object.values(valores.porSede).reduce((suma, monto) => suma + monto, 0)),
    totalAyudantes = Math.round(ayudantes.reduce((suma, ayudante) => suma + ayudante.totalExacto, 0)),
    totalComoAyudante = comoAyudante.reduce((suma, ayuda) => suma + ayuda.total, 0),
    comisionesRecibidas = pagaComision(idInstructor) ? 0 : academiaDelMes(mes, hoy, cache).total,
    sedes = [...new Set([...Object.keys(valores.porSede), ...Object.keys(cancha.porSede)])]
      .sort((a, b) => ordenDeSede(a) - ordenDeSede(b))
      .map(idSede => ({
        idSede,
        sede: nombreDeSede(idSede),
        facturado: Math.round(valores.porSede[idSede] || 0),
        cancha: cancha.porSede[idSede] || 0
      })),
    queda = comision
      ? facturado - cancha.total - comision.total - totalAyudantes + totalComoAyudante
      : facturado - cancha.total - totalAyudantes + comisionesRecibidas + totalComoAyudante;
  return {
    idInstructor,
    mes,
    estimado: mesEnCurso(mes, hoy),
    facturado,
    porSede: comision ? comision.porSede : sedes.map(sede => ({ ...sede, base: sede.facturado - sede.cancha })),
    cancha: cancha.total,
    comision,
    comisionesRecibidas,
    ayudantes,
    totalAyudantes,
    comoAyudante,
    totalComoAyudante,
    queda,
    sinPrecio: valores.sinPrecio > 0,
    sinCosto: cancha.sinCosto > 0,
    sinPorcentajes:
      !listaDeCanchas(mes) &&
      ((comision ? comision.porSede.some(fila => fila.facturado > 0) : false) ||
        ayudantes.length > 0 ||
        comoAyudante.length > 0)
  };
}

/* Las comisiones de todos los instructores que pagan en un mes: { vinculado ('' si la academia no está vinculada),
   instructores: [{ idInstructor, comision }], total, sinPorcentajes }. Es la tarjeta "Academia" (si no está vinculada)
   y lo que cobra el instructor vinculado. */
export function academiaDelMes(mes, hoy, cache = {}) {
  const instructores = idsDeInstructores()
    .filter(pagaComision)
    .map(idInstructor => ({ idInstructor, comision: comisionDelMes(idInstructor, mes, hoy, cache) }));
  return {
    vinculado: instructorVinculado(),
    instructores,
    total: Math.round(instructores.reduce((suma, fila) => suma + fila.comision.totalExacto, 0)),
    sinPorcentajes: instructores.some(fila => fila.comision.sinPorcentajes)
  };
}
