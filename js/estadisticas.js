/* Cuentas del Inicio (2.0, C7): todo lo que se calcula para la pantalla Inicio. Son cuentas de SOLO LECTURA: no
   escriben en Firebase y no cambian cómo se calcula la plata (para "Cobrado" llaman a las funciones de hoy).
   Qué exporta:
     alcanceDeInicio ............ a quién mira el Inicio: { ver: 'mias' | 'academia', ids, puedeElegir }
     ocurrenciasDeHoy ........... las clases de hoy dentro del alcance (con las que ayuda), ordenadas por hora
     proximaClaseDeInicio ....... { ocurrencia, hoy } con la próxima clase con alumnos, o null
     avisosDeInicio ............. los avisos de hoy: clase cancelada, clase sin alumnos, membresías sin cobrar
     resumenDeLaSemana .......... { clasesHoy, clases, alumnos, libres, cupos } (las cuentas que tenía Semana)
     ocupacionPorDia ............ 7 días (lunes a domingo) con lugares ocupados, lugares y porcentaje
     alumnosPorCategoria ........ alumnos distintos con turno vigente, por categoría
     asistenciaDelMes ........... { vino, aTiempo, tarde, sin, total, porcentaje } de todo el alcance
     cobradoDeInicio ............ { actual, anterior } hasta hoy y el mismo tramo del mes anterior
                                (anterior puede ser null)
   Usa: js/estado.js, js/reglas.js, js/util.js, js/cobros.js (cobrosDelMes) y cobradoHasta de js/vistas/cobros.js.
   Lo usa: js/vistas/inicio.js (y tests/inicio-2-0.js).
   ¿Dónde cambio…?
     qué clases cuentan para "Alumnos" y "Ocupación" ....... resumenDeLaSemana
     qué avisos aparecen y cuándo ........................... avisosDeInicio
     a quién mira el Editor (Mis clases / Academia) ......... alcanceDeInicio */
import { estado } from './estado.js?v=1.5.0';
import {
  formatearFecha,
  sumarDias,
  lunesDe,
  parsearFecha,
  ultimoDiaDelMes,
  sumarMeses,
  conDosDigitos
} from './util.js?v=1.5.0';
import {
  clasesDelDia,
  cupoDeClase,
  horaAMinutos,
  DURACION_MIN,
  mesDe,
  tipoDeFalta,
  faltaDeAlumno,
  limiteDeMembresia,
  DIA_LIMITE_MEMBRESIA,
  listaCategorias
} from './reglas.js?v=1.5.0';
import { cobrosDelMes } from './cobros.js?v=1.5.0';
import { cobradoHasta } from './vistas/cobros.js?v=1.5.0';
import { HOY, nombreDeInstructor, nombreDeSedeDeClase } from './comunes.js?v=1.5.0';

/* minutos que pasaron hoy desde las 00:00 */
const minutosDeAhora = () => new Date().getHours() * 60 + new Date().getMinutes();
/* agendas privadas (las que se pueden leer completas): las públicas no tienen nombres ni faltas */
const idsConAgendaCompleta = ids => ids.filter(id => estado.agendas[id] && !estado.agendas[id]._pub);

/* a quién mira el Inicio. Instructor: lo suyo. Editor vinculado a un instructor: "Mis clases" o "Academia" (por
   defecto Academia). Editor sin vínculo: solo la Academia. */
export function alcanceDeInicio() {
  const miId = estado.miIdInstructor,
    propio = !!miId && !!estado.agendas[miId];
  if (estado.rol === 'inst') return { ver: 'mias', ids: propio ? [miId] : [], puedeElegir: false };
  const ver = propio && estado.verInicio === 'mias' ? 'mias' : 'academia';
  return { ver, ids: ver === 'mias' ? [miId] : Object.keys(estado.agendas), puedeElegir: propio };
}
/* ¿la clase la da quien mira? (en "Academia", todas) */
const esPropia = (ocurrencia, alcance) => alcance.ver === 'academia' || alcance.ids.includes(ocurrencia.idInstructor);
/* ¿quien mira es el ayudante de esa clase (y no el que la da)? Solo en "Mis clases" */
export const esAyudanteEnInicio = (ocurrencia, alcance) =>
  alcance.ver === 'mias' &&
  !!ocurrencia.ayudante &&
  alcance.ids.includes(ocurrencia.ayudante) &&
  !alcance.ids.includes(ocurrencia.idInstructor);
/* las clases de una fecha dentro del alcance: las propias y, en "Mis clases", las que ayuda */
const clasesDeLaFecha = (fecha, alcance) =>
  clasesDelDia(fecha).filter(o => esPropia(o, alcance) || esAyudanteEnInicio(o, alcance));
/* las clases de hoy (canceladas incluidas), ordenadas por hora */
export const ocurrenciasDeHoy = alcance =>
  clasesDeLaFecha(HOY, alcance).sort((a, b) => horaAMinutos(a.hora) - horaAMinutos(b.hora));

/* la próxima clase con alumnos: la primera de hoy que no terminó o, si no hay más hoy, la primera de los próximos 7
   días. Devuelve { ocurrencia, hoy: true | false } o null. */
export function proximaClaseDeInicio(alcance) {
  const viva = o => !o.cancelada && o.cantidad > 0;
  const deHoy = ocurrenciasDeHoy(alcance).filter(
    o => viva(o) && horaAMinutos(o.hora) + DURACION_MIN > minutosDeAhora()
  );
  if (deHoy[0]) return { ocurrencia: deHoy[0], hoy: true };
  for (let i = 1; i <= 7; i++) {
    const siguiente = clasesDeLaFecha(formatearFecha(sumarDias(parsearFecha(HOY), i)), alcance)
      .filter(viva)
      .sort((a, b) => horaAMinutos(a.hora) - horaAMinutos(b.hora))[0];
    if (siguiente) return { ocurrencia: siguiente, hoy: false };
  }
  return null;
}

/* las membresías del mes en curso que figuran sin pagar, dentro del alcance (las mismas filas que ve Cobros) */
export function membresiasSinCobrar(alcance) {
  const mes = mesDe(HOY);
  let cantidad = 0;
  for (const id of idsConAgendaCompleta(alcance.ids))
    cantidad += cobrosDelMes(mes, id, HOY).filter(fila => fila.esMiembro && fila.adeuda).length;
  return cantidad;
}
/* los avisos de hoy: [{ clave, icono, texto, detalle, destino }]. destino: 'semana' (Calendario en hoy) o 'cobros' */
export function avisosDeInicio(alcance) {
  const avisos = [],
    deHoy = ocurrenciasDeHoy(alcance).filter(o => esPropia(o, alcance));
  for (const o of deHoy.filter(x => x.cancelada))
    avisos.push({
      clave: 'cancelada|' + o.idClase,
      icono: 'alerta',
      texto: `Se canceló la clase de las ${o.hora}`,
      detalle: nombreDeSedeDeClase(o.clase),
      destino: 'semana'
    });
  for (const o of deHoy.filter(x => !x.cancelada && x.cantidad === 0))
    avisos.push({
      clave: 'vacia|' + o.idClase,
      icono: 'alumnos',
      texto: `La clase de las ${o.hora} no tiene alumnos`,
      detalle: nombreDeSedeDeClase(o.clase),
      destino: 'semana'
    });
  const sinCobrar = HOY <= limiteDeMembresia(mesDe(HOY)) ? membresiasSinCobrar(alcance) : 0;
  if (sinCobrar)
    avisos.push({
      clave: 'membresias',
      icono: 'membresia',
      texto: `${sinCobrar} ${sinCobrar === 1 ? 'membresía sin cobrar' : 'membresías sin cobrar'}`,
      detalle: `Vencen el día ${DIA_LIMITE_MEMBRESIA}`,
      destino: 'cobros'
    });
  return avisos;
}

/* las cuentas de la semana en curso (lunes a domingo): las clases de hoy y las mismas cuatro cuentas que tenía la
   tarjeta de estadísticas de Semana. Las clases donde solo se ayuda no suman. */
export function resumenDeLaSemana(alcance) {
  const total = { clasesHoy: 0, clases: 0, alumnos: 0, libres: 0, cupos: 0 },
    lunes = lunesDe(parsearFecha(HOY));
  for (let i = 0; i < 7; i++) {
    const fecha = formatearFecha(sumarDias(lunes, i));
    for (const o of clasesDelDia(fecha)) {
      if (!esPropia(o, alcance) || o.cancelada) continue;
      total.libres += Math.max(0, cupoDeClase(o.clase) - o.cantidad);
      if (o.cantidad > 0) {
        total.clases++;
        total.alumnos += o.cantidad;
        total.cupos += cupoDeClase(o.clase);
        if (fecha === HOY) total.clasesHoy++;
      }
    }
  }
  return total;
}
/* ocupación de cada día de la semana en curso (lunes a domingo): { dia, ocupados, cupos, porcentaje } */
export function ocupacionPorDia(alcance) {
  const lunes = lunesDe(parsearFecha(HOY));
  return [0, 1, 2, 3, 4, 5, 6].map(dia => {
    let ocupados = 0,
      cupos = 0;
    for (const o of clasesDelDia(formatearFecha(sumarDias(lunes, dia)))) {
      if (!esPropia(o, alcance) || o.cancelada || o.cantidad === 0) continue;
      ocupados += o.cantidad;
      cupos += cupoDeClase(o.clase);
    }
    return { dia, ocupados, cupos, porcentaje: cupos ? Math.round((ocupados / cupos) * 100) : 0 };
  });
}

/* alumnos distintos con un turno fijo vigente hoy, por categoría: { porCategoria: [{ id, nombre, color, cantidad }],
   total, sinCategoria }. Solo con agendas completas (el equipo). */
export function alumnosPorCategoria(alcance) {
  const alumnos = new Set();
  for (const id of idsConAgendaCompleta(alcance.ids))
    for (const clase of Object.values(estado.agendas[id].clases || {})) {
      if (clase.tipo === 'esp' || (clase.hasta && clase.hasta < HOY)) continue;
      for (const idAlumno of clase.alumnos || []) alumnos.add(idAlumno);
    }
  const categorias = listaCategorias().map(c => ({ ...c, cantidad: 0 }));
  let sinCategoria = 0;
  for (const idAlumno of alumnos) {
    const categoria = categorias.find(c => c.id === String(estado.alumnos[idAlumno]?.cat ?? ''));
    if (categoria) categoria.cantidad++;
    else sinCategoria++;
  }
  return { porCategoria: categorias, total: alumnos.size - sinCategoria, sinCategoria };
}

/* la asistencia del mes en curso de todo el alcance. Misma regla que asistenciaDelMes de la ficha del alumno: cuenta
   las clases ya terminadas (no canceladas); si el alumno estuvo, "vino"; si faltó, según el aviso (a tiempo, tarde o
   sin aviso). */
export function asistenciaDelMes(alcance) {
  const cuenta = { vino: 0, aTiempo: 0, tarde: 0, sin: 0 },
    mes = mesDe(HOY);
  for (let dia = 1; dia <= +HOY.slice(8); dia++) {
    const fecha = mes + '-' + conDosDigitos(dia);
    for (const o of clasesDelDia(fecha)) {
      const sinTerminar = fecha === HOY && horaAMinutos(o.hora) + DURACION_MIN > minutosDeAhora();
      if (!esPropia(o, alcance) || o.cancelada || sinTerminar) continue;
      cuenta.vino += o.alumnosQueVan.length;
      const faltaron = new Set([...o.ausentes, ...o.ausentesExtra]);
      for (const idAlumno of faltaron) {
        if (!faltaDeAlumno(o, idAlumno)) continue;
        const tipo = tipoDeFalta(o, idAlumno) || o.faltaExtra[idAlumno] || 'ok';
        cuenta[tipo === 'tarde' ? 'tarde' : tipo === 'sin' ? 'sin' : 'aTiempo']++;
      }
    }
  }
  const total = cuenta.vino + cuenta.aTiempo + cuenta.tarde + cuenta.sin;
  return { ...cuenta, total, porcentaje: total ? Math.round((cuenta.vino / total) * 100) : null };
}

/* lo cobrado del 1 hasta hoy (la misma cifra que "Cobrado" de Cobros) y lo del mismo tramo del mes anterior. Si el mes
   anterior no se puede armar, anterior queda en null. Sin agendas completas: { actual: null, anterior: null }. */
export function cobradoDeInicio(alcance) {
  const ids = idsConAgendaCompleta(alcance.ids);
  if (!ids.length) return { actual: null, anterior: null };
  const sumar = (mes, hoy) => ids.reduce((suma, id) => suma + cobradoHasta(cobrosDelMes(mes, id, hoy)), 0);
  const actual = sumar(mesDe(HOY), HOY);
  let anterior = null;
  try {
    const mesAnterior = sumarMeses(mesDe(HOY), -1),
      ultimo = +ultimoDiaDelMes(mesAnterior + '-01').slice(8),
      hasta = mesAnterior + '-' + conDosDigitos(Math.min(+HOY.slice(8), ultimo));
    anterior = sumar(mesAnterior, hasta);
  } catch (e) {
    anterior = null;
  }
  return { actual, anterior };
}
/* nombre del instructor que da una clase (para la lista de la Academia) */
export const instructorDeClase = o => nombreDeInstructor(o.idInstructor);
