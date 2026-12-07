// js/reglas.js — las reglas del negocio de Padel Gen: cómo se calcula cada cosa.
// Qué hace: nivel del turno (promedio, damas +1, tope 9), aviso de niveles dispares, objetivo del turno,
//   cupo, canchas y ocupación, horarios cada 30 min (horaAMinutos/minutosAHora/seSuperponen/horariosPosibles), franjas
//   y permisos
//   (franjaCubre, permitidoEnFranja, puedeEditar, puedeCrear), plazo de cancelación (limiteCancelacion,
//   aunSePuedeAvisar), las clases de
//   cada fecha (clasesDelDia) y los filtros (pasaFiltros).
// Qué usa: js/util.js (fechas y colores) y js/estado.js (estado, el estado compartido de la app).
// Quién lo usa: index.html (por ahora; más adelante las vistas y js/main.js) y tests/reglas.test.mjs.
// Ojo: casi todas leen estado (por ejemplo estado.cfg, estado.ag, estado.f). No cambian nada: solo calculan y
// devuelven.
//   Hacerlas 100 % "puras" (que reciban todo por parámetro) queda para la etapa 6.
// Cómo se importa: import { nivelDelGrupo, horaAMinutos, clasesDelDia } from './js/reglas.js?v=1.3.0';

import { colorValido, conDosDigitos, diaDeSemana, parsearFecha, sumarDias } from './util.js?v=1.3.0';
import { estado } from './estado.js?v=1.3.0';

/* ===== Constantes y textos fijos ===== */
/* aviso de niveles dispares (solo staff): diferencia mínima de categorías entre los que van */
export const DISPERSION_MINIMA = 2;
/* textos de los dos objetivos posibles de un alumno o turno */
export const OBJETIVOS = { comp: 'Competitivo', recr: 'Recreativo' };
export const GENEROS = { dama: 'Dama', caballero: 'Caballero' };

/* ===== Alumnos: objetivo, cupo e id ===== */
export const objetivoDeAlumno = idAlumno => estado.alu[idAlumno]?.obj || estado.aluPub[idAlumno]?.obj || '';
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
export const listaSedes = () => (Array.isArray(estado.cfg.sedes) ? estado.cfg.sedes : []);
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
    color: colorValido((estado.cfg.catColors || {})[v] || COLORES_CATEGORIA[v])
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
      o => o.cid !== idClaseOmitida && !o.canc && o.c.sede === idSede && seSuperponen(o.hora, hora)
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
  estado.pub ? +estado.aluPub[idAlumno]?.nv || 0 : valorDeAlumno(estado.alu[idAlumno]);
/* nivel del turno: promedio redondeado (común) de los que van; si todas son damas (solo vista interna) se muestra en
   escala damas */
export function nivelDelGrupo(ids) {
  const idsConNivel = (ids || []).filter(x => valorPorId(x));
  if (!idsConNivel.length) return null;
  const avg = idsConNivel.reduce((t, x) => t + valorPorId(x), 0) / idsConNivel.length,
    cv = Math.min(9, Math.max(1, Math.round(avg)));
  const dam = !estado.pub && idsConNivel.every(x => estado.alu[x]?.genero === 'dama');
  const davg = dam ? idsConNivel.reduce((t, x) => t + +estado.alu[x].cat, 0) / idsConNivel.length : 0;
  return { cv, avg, dam, davg, dv: dam ? Math.min(9, Math.max(1, Math.round(davg))) : 0 };
}
/* niveles dispares (solo staff): {min,max,dif,xs} si los que van difieren en DISPERSION_MINIMA o más categorías (valor
   ajustado), si no null */
export function dispersionDelGrupo(ids) {
  if (estado.pub || !esStaff()) return null;
  const idsConNivel = (ids || []).filter(x => valorDeAlumno(estado.alu[x]));
  if (idsConNivel.length < 2) return null;
  const valores = idsConNivel.map(x => valorDeAlumno(estado.alu[x])),
    min = Math.min(...valores),
    max = Math.max(...valores);
  return max - min >= DISPERSION_MINIMA ? { min, max, dif: max - min, xs: idsConNivel } : null;
}
/* texto corto del aviso: "Niveles dispares: de 6ta a 4ta cab" (de la más baja a la más alta) */
export const textoDispersion = dispersion =>
  `Niveles dispares: de ${NOMBRES_CATEGORIA[dispersion.max - 1]} a ${NOMBRES_CATEGORIA[dispersion.min - 1]} cab`;
/* aviso de niveles dispares de un turno de una fecha (null si está cancelado o vacío) */
export const dispersionDeClase = ocurrencia =>
  ocurrencia.canc || !ocurrencia.cnt ? null : dispersionDelGrupo(ocurrencia.al);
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
  for (let hora = +estado.cfg.horaInicio || 7; hora < (+estado.cfg.horaFin || 23); hora++)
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
    let minutos = (+estado.cfg.horaInicio || 7) * 60;
    minutos + DURACION_MIN <= (+estado.cfg.horaFin || 23) * 60;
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
export const esStaff = () => estado.role === 'admin' || estado.role === 'inst';
/* ¿es Editor y además tiene ficha de instructor? (puede cambiar de vista con ⇄) */
export const esEditorInstructor = () => estado.isAdm && !!estado.myId && !!estado.ag[estado.myId];
/* ¿puede editar los turnos de ese instructor? El Editor todos; un instructor solo los suyos */
export const puedeEditar = id => estado.role === 'admin' || (!!id && id === estado.myId);
/* ¿puede crear turnos? El Editor si hay instructores; un instructor si tiene franjas */
export const puedeCrear = () =>
  estado.role === 'admin'
    ? Object.keys(estado.ag).length > 0
    : !!estado.myId && (estado.ag[estado.myId]?.franjas || []).length > 0;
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
  (estado.ag[idInstructor]?.franjas || []).some(z =>
    franjaCubre(z, diaDeSemana(parsearFecha(fechaTexto)), horaAMinutos(hora), idSede)
  );
/* hora cubierta por alguna franja (según filtro de instructor y sede) */
export function horaCubierta(fechaTexto, hora, len = true) {
  const ids = estado.f.inst ? [estado.f.inst] : Object.keys(estado.ag);
  return ids.some(id =>
    (estado.ag[id]?.franjas || []).some(z =>
      franjaCubre(z, diaDeSemana(parsearFecha(fechaTexto)), horaAMinutos(hora), estado.f.sede || '', len)
    )
  );
}

/* ===== Cancelaciones (plazo y política) ===== */
/* cancelaciones: horas mínimas de aviso (config/main.cancelHs, por defecto 24; 0 = sin límite) */
/* cancelaciones: plazo para que el alumno avise la falta desde "Mis horarios" (config/main.cancel)
   'd17' = hasta las 17:00 del día anterior (por defecto) · 'h24' = hasta 24 h antes · '0' = hasta que empieza la clase
   */
export const reglaCancelacion = () => {
  const regla = String(estado.cfg.cancel ?? 'd17');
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
export const textoPolitica = () => String(estado.cfg.politica || '').trim() || POLITICA_POR_DEFECTO;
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

/* ===== Ocurrencias de clases por fecha y filtros ===== */
export function clasesDelDia(fechaTexto) {
  const dia = diaDeSemana(parsearFecha(fechaTexto)),
    out = [];
  for (const [idInstructor, agenda] of Object.entries(estado.ag)) {
    for (const [idClase, clase] of Object.entries(agenda.clases || {})) {
      const legacy = clase.tipo === 'esp';
      const hit = legacy
        ? clase.fecha === fechaTexto
        : +clase.dia === dia &&
          (!clase.desde || fechaTexto >= clase.desde) &&
          (!clase.hasta || fechaTexto <= clase.hasta);
      if (!hit) continue;
      const excepcion = (agenda.exc || {})[idClase + '|' + fechaTexto] || {};
      let fij, aus, extra, cnt;
      if (agenda._pub) {
        aus = excepcion.aus || [];
        fij = legacy ? [] : (clase.ids || []).filter(x => !aus.includes(x));
        extra = (legacy ? clase.ids || [] : []).concat(excepcion.extra || []);
        cnt = +(excepcion.n ?? clase.n ?? 0);
      } else {
        aus = excepcion.ausentes || [];
        fij = legacy ? [] : (clase.alumnos || []).filter(x => !aus.includes(x));
        extra = (legacy ? clase.alumnos || [] : []).concat(excepcion.extra || []);
        cnt = fij.length + extra.length;
      }
      const nEsp = Math.min(cnt, extra.length),
        reps = agenda._pub ? excepcion.rep || [] : Object.keys(excepcion.reemp || {});
      out.push({
        iid: idInstructor,
        cid: idClase,
        c: clase,
        ds: fechaTexto,
        hora: clase.hora,
        canc: !!(excepcion.cancelada || clase.cancelada),
        al: fij.concat(extra),
        fij,
        aus,
        extra,
        reps,
        cnt,
        nFij: cnt - nEsp,
        nEsp,
        ex: excepcion,
        obj: objetivoDeGrupo(fij.concat(extra)),
        niv: nivelDelGrupo(fij.concat(extra)),
        gd: agenda._pub
          ? excepcion.gd || clase.gd || { d: false, c: false }
          : {
              d: fij.concat(extra).some(x => estado.alu[x]?.genero === 'dama'),
              c: fij.concat(extra).some(x => estado.alu[x]?.genero === 'caballero')
            },
        fijTot: legacy ? 0 : agenda._pub ? +clase.n || 0 : (clase.alumnos || []).length
      });
    }
  }
  return out;
}
/* ¿la ocurrencia pasa los filtros activos de la pantalla (sede, instructor, categoría, "juega en", objetivo)? */
export const pasaFiltros = ocurrencia => {
  const filtros = estado.f;
  return (
    (!filtros.sede || ocurrencia.c.sede === filtros.sede) &&
    (!filtros.inst || ocurrencia.iid === filtros.inst) &&
    (!filtros.cat || (!!ocurrencia.niv && numeroDeNivel(ocurrencia.niv) === +filtros.cat)) &&
    (!filtros.rama || (filtros.rama === 'd' ? !!ocurrencia.gd?.d : !!ocurrencia.gd?.c)) &&
    (!filtros.estilo || ocurrencia.obj === filtros.estilo || ocurrencia.obj === 'mix')
  );
};
