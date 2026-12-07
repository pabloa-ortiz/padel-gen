// js/reglas.js — las reglas del negocio de Padel Gen: cómo se calcula cada cosa.
// Qué hace: nivel del turno (promedio, damas +1, tope 9), aviso de niveles dispares, objetivo del turno,
//   cupo, canchas y ocupación, horarios cada 30 min (horaAMinutos/minutosAHora/seSuperponen/horariosPosibles), franjas y permisos
//   (franjaCubre, permitidoEnFranja, puedeEditar, puedeCrear), plazo de cancelación (limiteCancelacion, aunSePuedeAvisar), las clases de
//   cada fecha (clasesDelDia) y los filtros (pasaFiltros).
// Qué usa: js/util.js (fechas y colores) y js/estado.js (estado, el estado compartido de la app).
// Quién lo usa: index.html (por ahora; más adelante las vistas y js/main.js) y tests/reglas.test.mjs.
// Ojo: casi todas leen estado (por ejemplo estado.cfg, estado.ag, estado.f). No cambian nada: solo calculan y devuelven.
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
export const objetivoDeAlumno = x => estado.alu[x]?.obj || estado.aluPub[x]?.obj || '';
/* objetivo de un grupo: el común a todos los que tienen uno cargado; 'mix' si hay de los dos; '' si nadie tiene */
export const objetivoDeGrupo = ids => { const v = new Set((ids || []).map(objetivoDeAlumno).filter(Boolean)); return v.size === 1 ? [...v][0] : v.size > 1 ? 'mix' : '' };
/* cupo de un turno: entre 1 y 4 lugares (4 si no tiene dato) */
export const cupoDeClase = c => Math.min(4, Math.max(1, parseInt(c?.cupo) || 4));
/* ¿es un id de ficha de alumno? (empieza con "a-"; los viejos eran nombres sueltos) */
export const esIdDeAlumno = x => String(x).startsWith('a-');

/* ===== Sedes, canchas y categorías ===== */
export const listaSedes = () => Array.isArray(estado.cfg.sedes) ? estado.cfg.sedes : [];
export const NOMBRES_CATEGORIA = ['1ra', '2da', '3ra', '4ta', '5ta', '6ta', '7ma', '8va', 'Inicial'];
export const COLORES_CATEGORIA = { 9: '#d4d4d4', 8: '#9bc53d', 7: '#fde74c', 6: '#fa7921', 5: '#e55934', 4: '#ff8fa3', 3: '#c77dff', 2: '#5bc0eb', 1: '#2ec4b6' };
/* categorías fijas: Inicial (9) … 1ra (1); el Editor solo elige el color */
export const listaCategorias = () => [9, 8, 7, 6, 5, 4, 3, 2, 1].map(v => ({ id: String(v), nombre: NOMBRES_CATEGORIA[v - 1], color: colorValido((estado.cfg.catColors || {})[v] || COLORES_CATEGORIA[v]) }));
/* busca una sede por su id */
export const sedePorId = id => listaSedes().find(s => s.id === id);
/* canchas de una sede = turnos simultáneos posibles (0 = sin límite) */
export const canchasDeSede = sid => { const s = sedePorId(sid); if (!s) return 0; const n = parseInt(s.n); return n > 0 ? n : (s.canchas || []).length };
/* canchas: cada turno dura 1 h desde su hora; cuenta el máximo de turnos simultáneos mientras duraría uno nuevo a esa hora */
export const canchasOcupadas = (ds, hora, sid, skipCid) => {
  const m = horaAMinutos(hora), os = clasesDelDia(ds).filter(o => o.cid !== skipCid && !o.canc && o.c.sede === sid && seSuperponen(o.hora, hora));
  const pts = [m].concat(os.map(o => horaAMinutos(o.hora)).filter(t => t > m && t < m + DURACION_MIN)); return Math.max(0, ...pts.map(t => os.filter(o => horaAMinutos(o.hora) <= t && t < horaAMinutos(o.hora) + DURACION_MIN).length))
};
/* categoría por id ("1"…"9") con su nombre y color; undefined si no es válida */
export const categoriaPorId = id => /^[1-9]$/.test(String(id ?? '')) ? listaCategorias()[9 - (+id)] : undefined;

/* ===== Nivel del turno y dispersión ===== */
/* valor para el promedio: categoría, y las damas una más (tope Inicial = 9) */
export const valorDeAlumno = a => categoriaPorId(a?.cat) ? Math.min(9, +a.cat + (a.genero === 'dama' ? 1 : 0)) : 0;
export const valorPorId = x => estado.pub ? (+estado.aluPub[x]?.nv || 0) : valorDeAlumno(estado.alu[x]);
/* nivel del turno: promedio redondeado (común) de los que van; si todas son damas (solo vista interna) se muestra en escala damas */
export function nivelDelGrupo(ids) {
  const xs = (ids || []).filter(x => valorPorId(x)); if (!xs.length) return null;
  const avg = xs.reduce((t, x) => t + valorPorId(x), 0) / xs.length, cv = Math.min(9, Math.max(1, Math.round(avg)));
  const dam = !estado.pub && xs.every(x => estado.alu[x]?.genero === 'dama');
  const davg = dam ? xs.reduce((t, x) => t + (+estado.alu[x].cat), 0) / xs.length : 0;
  return { cv, avg, dam, davg, dv: dam ? Math.min(9, Math.max(1, Math.round(davg))) : 0 };
}
/* niveles dispares (solo staff): {min,max,dif,xs} si los que van difieren en DISPERSION_MINIMA o más categorías (valor ajustado), si no null */
export function dispersionDelGrupo(ids) {
  if (estado.pub || !esStaff()) return null;
  const xs = (ids || []).filter(x => valorDeAlumno(estado.alu[x])); if (xs.length < 2) return null;
  const v = xs.map(x => valorDeAlumno(estado.alu[x])), min = Math.min(...v), max = Math.max(...v);
  return max - min >= DISPERSION_MINIMA ? { min, max, dif: max - min, xs } : null
}
/* texto corto del aviso: "Niveles dispares: de 6ta a 4ta cab" (de la más baja a la más alta) */
export const textoDispersion = d => `Niveles dispares: de ${NOMBRES_CATEGORIA[d.max - 1]} a ${NOMBRES_CATEGORIA[d.min - 1]} cab`;
export const dispersionDeClase = o => o.canc || !o.cnt ? null : dispersionDelGrupo(o.al);
/* número del nivel del turno: en escala damas si todas son damas, si no en escala caballeros */
export const numeroDeNivel = n => n ? (n.dam ? n.dv : n.cv) : 0;
/* texto del nivel, por ejemplo "7ma cab" o "6ta dam" */
export const etiquetaDeNivel = n => n ? `${NOMBRES_CATEGORIA[numeroDeNivel(n) - 1]} ${n.dam ? 'dam' : 'cab'}` : '';
/* nivel como {nombre,color}, para pintar la ficha */
export const nivelComoCategoria = n => n ? { nombre: etiquetaDeNivel(n), color: categoriaPorId(String(numeroDeNivel(n))).color } : null;

/* ===== Horarios (cada 30 min) y duración del turno ===== */
export const horasEnPunto = () => { const a = []; for (let h = +estado.cfg.horaInicio || 7; h < (+estado.cfg.horaFin || 23); h++)a.push(conDosDigitos(h) + ':00'); return a };
/* horarios cada 30 min: 'HH:MM' <-> minutos. Los turnos duran 1 h; las franjas guardan horas como número (8 = 08:00, 8.5 = 08:30) */
export const DURACION_MIN = 60;
/* "18:30" → 1110 (minutos desde las 00:00) */
export const horaAMinutos = h => { const [a, b] = String(h || '').split(':'); return (parseInt(a) || 0) * 60 + (parseInt(b) || 0) };
/* 1110 → "18:30" (al revés de horaAMinutos) */
export const minutosAHora = m => conDosDigitos(Math.floor(m / 60)) + ':' + conDosDigitos(m % 60);
/* ¿dos horas se pisan? (cada turno dura DURACION_MIN minutos) */
export const seSuperponen = (h1, h2) => Math.abs(horaAMinutos(h1) - horaAMinutos(h2)) < DURACION_MIN;
/* todos los horarios posibles de un turno, cada 30 min, que entran antes del cierre */
export const horariosPosibles = () => { const a = []; for (let m = (+estado.cfg.horaInicio || 7) * 60; m + DURACION_MIN <= (+estado.cfg.horaFin || 23) * 60; m += 30)a.push(minutosAHora(m)); return a };
/* hora de una franja (número) a texto: 8 → "08", 8.5 → "08:30" */
export const textoHoraFranja = v => { const m = Math.round(+v * 60); return m % 60 ? minutosAHora(m) : conDosDigitos(m / 60) };

/* ===== Permisos y franjas ===== */
export const esStaff = () => estado.role === 'admin' || estado.role === 'inst';
/* ¿es Editor y además tiene ficha de instructor? (puede cambiar de vista con ⇄) */
export const esEditorInstructor = () => estado.isAdm && !!estado.myId && !!estado.ag[estado.myId];
/* ¿puede editar los turnos de ese instructor? El Editor todos; un instructor solo los suyos */
export const puedeEditar = id => estado.role === 'admin' || (!!id && id === estado.myId);
/* ¿puede crear turnos? El Editor si hay instructores; un instructor si tiene franjas */
export const puedeCrear = () => estado.role === 'admin' ? Object.keys(estado.ag).length > 0 : !!estado.myId && (estado.ag[estado.myId]?.franjas || []).length > 0;
/* franjas: una franja con sede concreta habilita solo esa sede; sin sede, cualquiera */
/* franjaCubre: el turno entero (m a m+1 h, en minutos) entra en la franja; con tramo=true alcanza con que la toque (rayado de la grilla) */
export const franjaCubre = (z, dia, m, sid, tramo) => +z.dia === dia && (tramo ? m < +z.hasta * 60 && m + (tramo === true ? DURACION_MIN : tramo) > +z.desde * 60 : m >= +z.desde * 60 && m + DURACION_MIN <= +z.hasta * 60) && (!sid || !z.sede || z.sede === sid);
/* ¿el instructor puede tener un turno ese día, hora y sede? (tiene que entrar en una franja suya) */
export const permitidoEnFranja = (iid, ds, hora, sid) => (estado.ag[iid]?.franjas || []).some(z => franjaCubre(z, diaDeSemana(parsearFecha(ds)), horaAMinutos(hora), sid));
/* hora cubierta por alguna franja (según filtro de instructor y sede) */
export function horaCubierta(ds, hora, len = true) { const ids = estado.f.inst ? [estado.f.inst] : Object.keys(estado.ag); return ids.some(id => (estado.ag[id]?.franjas || []).some(z => franjaCubre(z, diaDeSemana(parsearFecha(ds)), horaAMinutos(hora), estado.f.sede || '', len))) }

/* ===== Cancelaciones (plazo y política) ===== */
/* cancelaciones: horas mínimas de aviso (config/main.cancelHs, por defecto 24; 0 = sin límite) */
/* cancelaciones: plazo para que el alumno avise la falta desde "Mis horarios" (config/main.cancel)
   'd17' = hasta las 17:00 del día anterior (por defecto) · 'h24' = hasta 24 h antes · '0' = hasta que empieza la clase */
export const reglaCancelacion = () => { const v = String(estado.cfg.cancel ?? 'd17'); return /^(d\d{1,2}|h\d{1,3}|0)$/.test(v) ? v : 'd17' };
export const textoReglaCancelacion = v => v === '0' ? 'Hasta que empieza la clase' : v[0] === 'd' ? `Hasta las ${conDosDigitos(+v.slice(1))}:00 del día anterior` : `Hasta ${v.slice(1)} h antes de la clase`;
export const POLITICA_POR_DEFECTO = '• Hasta las 17:00 hs del día anterior: sin cargo.\n• Después de las 17:00 hs del día anterior y hasta el horario de la clase: se abona el 50%.\n• Sin aviso previo o una vez iniciado el horario de clase: se abona el 100%.';
/* texto de la política de cancelaciones: el del Editor o, si no hay, el estándar */
export const textoPolitica = () => String(estado.cfg.politica || '').trim() || POLITICA_POR_DEFECTO;
/* momento límite para avisar (usa fecha, hora y minutos de la clase) */
export const limiteCancelacion = (ds, hora) => {
  const v = reglaCancelacion(), t0 = parsearFecha(ds).getTime() + horaAMinutos(hora) * 60000;
  if (v[0] === 'd') { const d = sumarDias(parsearFecha(ds), -1); d.setHours(+v.slice(1), 0, 0, 0); return Math.min(d.getTime(), t0) }
  return v[0] === 'h' ? t0 - (+v.slice(1)) * 3600000 : t0
};
/* minutos que faltan para que empiece la clase (negativo si ya empezó) */
export const minutosHastaClase = (ds, hora) => (parsearFecha(ds).getTime() + horaAMinutos(hora) * 60000 - Date.now()) / 60000;
/* ¿todavía se puede avisar la falta (antes del momento límite)? */
export const aunSePuedeAvisar = (ds, hora) => Date.now() < limiteCancelacion(ds, hora);

/* ===== Ocurrencias de clases por fecha y filtros ===== */
export function clasesDelDia(ds) {
  const w = diaDeSemana(parsearFecha(ds)), out = [];
  for (const [iid, a] of Object.entries(estado.ag)) {
    for (const [cid, c] of Object.entries(a.clases || {})) {
      const legacy = c.tipo === 'esp';
      const hit = legacy ? c.fecha === ds : (+c.dia === w && (!c.desde || ds >= c.desde) && (!c.hasta || ds <= c.hasta));
      if (!hit) continue;
      const ex = (a.exc || {})[cid + '|' + ds] || {};
      let fij, aus, extra, cnt;
      if (a._pub) { aus = ex.aus || []; fij = legacy ? [] : (c.ids || []).filter(x => !aus.includes(x)); extra = (legacy ? (c.ids || []) : []).concat(ex.extra || []); cnt = +(ex.n ?? c.n ?? 0) }
      else { aus = ex.ausentes || []; fij = legacy ? [] : (c.alumnos || []).filter(x => !aus.includes(x)); extra = (legacy ? (c.alumnos || []) : []).concat(ex.extra || []); cnt = fij.length + extra.length }
      const nEsp = Math.min(cnt, extra.length), reps = a._pub ? (ex.rep || []) : Object.keys(ex.reemp || {});
      out.push({
        iid, cid, c, ds, hora: c.hora, canc: !!(ex.cancelada || c.cancelada), al: fij.concat(extra), fij, aus, extra, reps, cnt, nFij: cnt - nEsp, nEsp, ex, obj: objetivoDeGrupo(fij.concat(extra)), niv: nivelDelGrupo(fij.concat(extra)),
        gd: a._pub ? (ex.gd || c.gd || { d: false, c: false }) : { d: fij.concat(extra).some(x => estado.alu[x]?.genero === 'dama'), c: fij.concat(extra).some(x => estado.alu[x]?.genero === 'caballero') },
        fijTot: legacy ? 0 : (a._pub ? (+c.n || 0) : (c.alumnos || []).length)
      });
    }
  }
  return out;
}
/* ¿la ocurrencia pasa los filtros activos de la pantalla (sede, instructor, categoría, "juega en", objetivo)? */
export const pasaFiltros = o => { const f = estado.f; return (!f.sede || o.c.sede === f.sede) && (!f.inst || o.iid === f.inst) && (!f.cat || (!!o.niv && numeroDeNivel(o.niv) === +f.cat)) && (!f.rama || (f.rama === 'd' ? !!o.gd?.d : !!o.gd?.c)) && (!f.estilo || o.obj === f.estilo || o.obj === 'mix') };
