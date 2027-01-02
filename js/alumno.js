/* js/alumno.js — Las cuentas de la vista del alumno (2.0, C8): cuánto se paga al avisar una falta, los lugares libres
   de los próximos 7 días, el orden de "Para vos" y lo que el navegador recuerda.
   Qué hace: solo cálculos, no dibuja nada. Lee lo que el alumno ya puede leer (agendas públicas, alumnosPub, config);
   no escribe en Firebase. Lo único que guarda es en el navegador (almacenLocal).
   Qué exporta:
     cargoPorAvisar(fecha, hora, ahora)   { tipo, porcentaje, limite, empezo }: lo que le toca si avisa ahora.
     momentoDeHora(hora)                  'man' | 'tar' | 'noc' (Mañana hasta 12, Tarde 12 a 18, Noche desde 18).
     MOMENTOS, leerCuando, guardarCuando, pasaCuando   el filtro "¿Cuándo podés?".
     lugaresDeLaSemana(idAlumno)          { cupos, libres }: lugares de clases armadas y horas libres de franja.
     paraVos(cupos, idAlumno)             hasta 3 lugares, los que mejor le quedan.
     precioPorPersona(lugar, cuantos)     precio por persona (null si no hay precio cargado).
     marcaLeer, marcaPoner, marcaQuitar   "ya avisé" / "ya pedí", guardado en este navegador.
     mensajeDeFalta, mensajeDePedido      los textos de WhatsApp.
   Usa: js/estado.js, js/util.js, js/reglas.js y js/vistas/disponibles.js (lugaresDisponibles).
   Quién lo usa: js/vistas/mis-horarios.js y js/vistas/lugares.js.
   ¿Dónde cambio…?
     el orden de "Para vos" ........................ paraVos
     cuánto se cobra al avisar tarde ............... cargoPorAvisar (los porcentajes están en PORCENTAJE_DE_TIPO)
     los textos de WhatsApp ........................ mensajeDeFalta y mensajeDePedido */
import { estado, almacenLocal } from './estado.js?v=2.3.0';
import { formatearFecha, parsearFecha, sumarDias, diaDeSemana, fechaLarga, fechaDiaMes } from './util.js?v=2.3.0';
import {
  OBJETIVOS,
  horaAMinutos,
  seSuperponen,
  clasesDelDia,
  tipoDeFaltaPorDefecto,
  limiteCancelacion,
  precioDeClase,
  nivelComoCategoria
} from './reglas.js?v=2.3.0';
import { HOY, nombreDeInstructor, nombreDeAlumno, turnosFijosDeAlumno } from './comunes.js?v=2.3.0';
import { lugaresDisponibles } from './vistas/disponibles.js?v=2.3.0';

/* ---------- Cuánto se paga al avisar ---------- */
/* a tiempo 0 %, tarde 50 %, sin aviso o clase empezada 100 % (los mismos de js/cobros.js) */
export const PORCENTAJE_DE_TIPO = { ok: 0, tarde: 50, sin: 100 };
/* lo que le toca al alumno si avisa en ese momento. 'ahora' se puede pasar a mano para probar sin depender del
reloj. */
export function cargoPorAvisar(fechaTexto, hora, ahora = Date.now()) {
  const tipo = tipoDeFaltaPorDefecto(fechaTexto, hora, ahora),
    inicio = parsearFecha(fechaTexto).getTime() + horaAMinutos(hora) * 60000;
  return {
    tipo,
    porcentaje: PORCENTAJE_DE_TIPO[tipo],
    limite: limiteCancelacion(fechaTexto, hora),
    empezo: ahora >= inicio
  };
}

/* ---------- ¿Cuándo podés? ---------- */
export const MOMENTOS = [
  ['man', 'Mañana', 'hasta 12'],
  ['tar', 'Tarde', '12 a 18'],
  ['noc', 'Noche', 'desde 18']
];
export const CLAVE_CUANDO = 'padelGen.alumnoCuando';
/* mañana (antes de las 12), tarde (12 a 18) o noche (desde las 18) */
export const momentoDeHora = (hora) => {
  const minutos = horaAMinutos(hora);
  return minutos < 720 ? 'man' : minutos < 1080 ? 'tar' : 'noc';
};
/* lo que eligió la última vez: { dia: '' o 0 a 6, momento: '' | 'man' | 'tar' | 'noc' } */
export function leerCuando() {
  try {
    const guardado = JSON.parse(almacenLocal.get(CLAVE_CUANDO) || '{}');
    const dia = Number.isInteger(guardado.dia) && guardado.dia >= 0 && guardado.dia <= 6 ? guardado.dia : '';
    return { dia, momento: MOMENTOS.some((m) => m[0] === guardado.momento) ? guardado.momento : '' };
  } catch (e) {
    return { dia: '', momento: '' };
  }
}
/* guarda lo que eligió en ¿Cuándo podés? */
export const guardarCuando = (cuando) => almacenLocal.set(CLAVE_CUANDO, JSON.stringify(cuando));
/* ¿una fecha y hora entran en lo que eligió? */
export const pasaCuando = (fechaTexto, hora, cuando) =>
  (cuando.dia === '' || diaDeSemana(parsearFecha(fechaTexto)) === cuando.dia) &&
  (!cuando.momento || momentoDeHora(hora) === cuando.momento);

/* ---------- Lugares de los próximos 7 días ---------- */
/* Cuenta los lugares con los filtros de Calendario apagados (el alumno no los ve en esta pantalla). Cada lugar trae
   fecha y n (cuántos van hoy a esa clase). Deja afuera las clases donde ya va y los horarios que se pisan con los
   suyos. */
export function lugaresDeLaSemana(idAlumno) {
  const guardados = { ...estado.filtros },
    cupos = [],
    libres = [];
  Object.assign(estado.filtros, { sede: '', instructor: '', categoria: '', juegaEn: '', objetivo: '' });
  try {
    for (let i = 0; i < 7; i++) {
      const fecha = formatearFecha(sumarDias(parsearFecha(HOY), i)),
        ocurrencias = clasesDelDia(fecha),
        suyas = ocurrencias.filter(
          (o) => !o.cancelada && (o.alumnosQueVan.includes(idAlumno) || o.fijos.includes(idAlumno))
        );
      for (const lugar of lugaresDisponibles(fecha)) {
        if (suyas.some((o) => seSuperponen(o.hora, lugar.h))) continue;
        const ocurrencia = ocurrencias.find(
          (o) => o.idInstructor === lugar.idInstructor && o.hora === lugar.h && !o.cancelada
        );
        (lugar.kind === 'cupo' ? cupos : libres).push({ ...lugar, fecha, n: ocurrencia ? ocurrencia.cantidad : 0 });
      }
    }
  } finally {
    Object.assign(estado.filtros, guardados);
  }
  return { cupos, libres };
}

/* cuántas categorías se aleja el turno del alumno (escala caballeros). Sin dato de alguno de los dos: 1. */
function distanciaDeCategoria(lugar, idAlumno) {
  const suya = +estado.alumnosPublicos[idAlumno]?.nv || 0,
    delTurno = lugar.nivel?.cv || 0;
  return suya && delTurno ? Math.abs(suya - delTurno) : 1;
}
/* minutos entre el horario del lugar y el turno fijo más cercano del alumno (sin importar el día) */
function distanciaAHorarios(lugar, turnos) {
  if (!turnos.length) return 0;
  return Math.min(...turnos.map((t) => Math.abs(horaAMinutos(lugar.h) - horaAMinutos(t.hora))));
}
/* "Para vos": hasta 3 lugares de clases armadas. Orden: categoría más parecida, mismo objetivo, lugar de reemplazo
   primero si empatan, cerca de los horarios a los que ya va, y por último la fecha. Sin id (alumno "nuevo") ordena solo
   por fecha. */
export function paraVos(cupos, idAlumno) {
  const porFecha = (a, b) => a.fecha.localeCompare(b.fecha) || a.h.localeCompare(b.h);
  if (!idAlumno || !estado.alumnosPublicos[idAlumno]) return [...cupos].sort(porFecha).slice(0, 3);
  const objetivo = estado.alumnosPublicos[idAlumno].obj,
    turnos = turnosFijosDeAlumno(idAlumno);
  const claves = (lugar) => [
    distanciaDeCategoria(lugar, idAlumno),
    objetivo && lugar.est && lugar.est !== objetivo ? 1 : 0,
    !lugar.fr && lugar.ot ? 0 : 1,
    distanciaAHorarios(lugar, turnos)
  ];
  return [...cupos]
    .sort((a, b) => {
      const ka = claves(a),
        kb = claves(b);
      for (let i = 0; i < ka.length; i++) if (ka[i] !== kb[i]) return ka[i] - kb[i];
      return porFecha(a, b);
    })
    .slice(0, 3);
}
/* precio por persona si van `cuantos` (para una clase armada: los que van más él); null si no hay precio cargado */
export function precioPorPersona(lugar, cuantos) {
  const personas = Math.min(4, Math.max(1, cuantos ?? (lugar.n || 0) + 1));
  return lugar.sede ? (precioDeClase(lugar.sede, lugar.h, personas, lugar.fecha)?.porPersona ?? null) : null;
}

/* ---------- Lo que el navegador recuerda ("ya avisé", "ya pedí") ---------- */
export const CLAVE_AVISOS = 'padelGen.avisosFalta';
export const CLAVE_PEDIDOS = 'padelGen.pedidosLugar';
/* las marcas guardadas de una clave ({} si no hay o están rotas) */
function leerMarcas(clave) {
  try {
    const guardado = JSON.parse(almacenLocal.get(clave) || '{}');
    return guardado && typeof guardado === 'object' ? guardado : {};
  } catch (e) {
    return {};
  }
}
/* ¿hay una marca con ese id? */
export const marcaLeer = (clave, id) => !!leerMarcas(clave)[id];
/* anota la marca (con la fecha de hoy) */
export function marcaPoner(clave, id) {
  const marcas = leerMarcas(clave);
  marcas[id] = HOY;
  /* se limpian las marcas viejas (más de 60 días) para que no crezcan sin fin */
  const limite = formatearFecha(sumarDias(parsearFecha(HOY), -60));
  for (const [k, fecha] of Object.entries(marcas)) if (String(fecha) < limite) delete marcas[k];
  almacenLocal.set(clave, JSON.stringify(marcas));
}
/* borra la marca */
export function marcaQuitar(clave, id) {
  const marcas = leerMarcas(clave);
  delete marcas[id];
  almacenLocal.set(clave, JSON.stringify(marcas));
}

/* ---------- Textos de WhatsApp ---------- */
/* el aviso de falta (el mismo texto de siempre) */
export const mensajeDeFalta = (idInstructor, idAlumno, fechaTexto, hora) =>
  `Hola ${nombreDeInstructor(idInstructor)}, soy ${nombreDeAlumno(idAlumno)}. Aviso que no voy a poder ir a la clase ` +
  `del ${fechaLarga(fechaTexto)} a las ${hora}.`;
/* el pedido de un lugar en una clase armada (el "Consultar" de siempre) o, con una recuperación elegida, el de la
   recuperación. `recuperacion` es { fecha, vence } o null. */
export function mensajeDePedido(lugar, idAlumno, recuperacion) {
  const quien = nombreDeInstructor(lugar.idInstructor),
    soy = idAlumno ? ` Soy ${nombreDeAlumno(idAlumno)}.` : '';
  const categoria = nivelComoCategoria(lugar.nivel),
    detalle = [categoria?.nombre, OBJETIVOS[lugar.est]].filter(Boolean).join(', ');
  const base =
    lugar.kind === 'libre'
      ? `Hola ${quien}, quiero consultar por una clase nueva el ${fechaLarga(lugar.fecha)} a las ${lugar.h}.`
      : `Hola ${quien}, quiero consultar por ${!lugar.fr && lugar.ot ? 'un lugar por única vez en ' : ''}la clase ` +
        `del ${fechaLarga(lugar.fecha)} a las ${lugar.h}${detalle ? ` (${detalle})` : ''}.`;
  return (
    base +
    soy +
    (recuperacion
      ? ` Quiero usar mi recuperación (falta del ${fechaDiaMes(recuperacion.fecha)}, ` +
        `vence el ${fechaDiaMes(recuperacion.vence)}).`
      : '')
  );
}
