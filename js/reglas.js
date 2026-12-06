// js/reglas.js — las reglas del negocio de Padel Gen: cómo se calcula cada cosa.
// Qué hace: nivel del turno (promedio, damas +1, tope 9), aviso de niveles dispares, objetivo del turno,
//   cupo, canchas y ocupación, horarios cada 30 min (hm/mh/solapa/slots), franjas y permisos
//   (frCubre, permitido, canEdit, canCreate), plazo de cancelación (cancLim, cancOk), las clases de
//   cada fecha (occ) y los filtros (pass).
// Qué usa: js/util.js (fechas y colores) y js/estado.js (S, el estado compartido de la app).
// Quién lo usa: index.html (por ahora; más adelante las vistas y js/main.js) y tests/reglas.test.mjs.
// Ojo: casi todas leen S (por ejemplo S.cfg, S.ag, S.f). No cambian nada: solo calculan y devuelven.
//   Hacerlas 100 % "puras" (que reciban todo por parámetro) queda para la etapa 6.
// Cómo se importa: import { nivelOf, hm, occ } from './js/reglas.js?v=1.3.0';

import { okColor, pad, wd, pd, add } from './util.js?v=1.3.0';
import { S } from './estado.js?v=1.3.0';

/* ===== Constantes y textos fijos ===== */
/* aviso de niveles dispares (solo staff): diferencia mínima de categorías entre los que van */
export const DISP_MIN = 2;
/* textos de los dos objetivos posibles de un alumno o turno */
export const EST = { comp: 'Competitivo', recr: 'Recreativo' };
export const GEN = { dama: 'Dama', caballero: 'Caballero' };

/* ===== Alumnos: objetivo, cupo e id ===== */
export const objAlu = x => S.alu[x]?.obj || S.aluPub[x]?.obj || '';
/* objetivo de un grupo: el común a todos los que tienen uno cargado; 'mix' si hay de los dos; '' si nadie tiene */
export const objOf = ids => { const v = new Set((ids || []).map(objAlu).filter(Boolean)); return v.size === 1 ? [...v][0] : v.size > 1 ? 'mix' : '' };
/* cupo de un turno: entre 1 y 4 lugares (4 si no tiene dato) */
export const cupoOf = c => Math.min(4, Math.max(1, parseInt(c?.cupo) || 4));
/* ¿es un id de ficha de alumno? (empieza con "a-"; los viejos eran nombres sueltos) */
export const isAid = x => String(x).startsWith('a-');

/* ===== Sedes, canchas y categorías ===== */
export const sedes = () => Array.isArray(S.cfg.sedes) ? S.cfg.sedes : [];
export const CATN = ['1ra', '2da', '3ra', '4ta', '5ta', '6ta', '7ma', '8va', 'Inicial'];
export const CDEF = { 9: '#d4d4d4', 8: '#9bc53d', 7: '#fde74c', 6: '#fa7921', 5: '#e55934', 4: '#ff8fa3', 3: '#c77dff', 2: '#5bc0eb', 1: '#2ec4b6' };
/* categorías fijas: Inicial (9) … 1ra (1); el Editor solo elige el color */
export const cats = () => [9, 8, 7, 6, 5, 4, 3, 2, 1].map(v => ({ id: String(v), nombre: CATN[v - 1], color: okColor((S.cfg.catColors || {})[v] || CDEF[v]) }));
/* busca una sede por su id */
export const sede = id => sedes().find(s => s.id === id);
/* (viejo) busca una cancha por id dentro de una sede */
export const cancha = (sid, cid) => (sede(sid)?.canchas || []).find(c => c.id === cid);
/* canchas de una sede = turnos simultáneos posibles (0 = sin límite) */
export const capOf = sid => { const s = sede(sid); if (!s) return 0; const n = parseInt(s.n); return n > 0 ? n : (s.canchas || []).length };
/* canchas: cada turno dura 1 h desde su hora; cuenta el máximo de turnos simultáneos mientras duraría uno nuevo a esa hora */
export const ocupadas = (ds, hora, sid, skipCid) => {
  const m = hm(hora), os = occ(ds).filter(o => o.cid !== skipCid && !o.canc && o.c.sede === sid && solapa(o.hora, hora));
  const pts = [m].concat(os.map(o => hm(o.hora)).filter(t => t > m && t < m + DUR)); return Math.max(0, ...pts.map(t => os.filter(o => hm(o.hora) <= t && t < hm(o.hora) + DUR).length))
};
/* categoría por id ("1"…"9") con su nombre y color; undefined si no es válida */
export const cat = id => /^[1-9]$/.test(String(id ?? '')) ? cats()[9 - (+id)] : undefined;

/* ===== Nivel del turno y dispersión ===== */
/* valor para el promedio: categoría, y las damas una más (tope Inicial = 9) */
export const evAlu = a => cat(a?.cat) ? Math.min(9, +a.cat + (a.genero === 'dama' ? 1 : 0)) : 0;
export const evOf = x => S.pub ? (+S.aluPub[x]?.nv || 0) : evAlu(S.alu[x]);
/* nivel del turno: promedio redondeado (común) de los que van; si todas son damas (solo vista interna) se muestra en escala damas */
export function nivelOf(ids) {
  const xs = (ids || []).filter(x => evOf(x)); if (!xs.length) return null;
  const avg = xs.reduce((t, x) => t + evOf(x), 0) / xs.length, cv = Math.min(9, Math.max(1, Math.round(avg)));
  const dam = !S.pub && xs.every(x => S.alu[x]?.genero === 'dama');
  const davg = dam ? xs.reduce((t, x) => t + (+S.alu[x].cat), 0) / xs.length : 0;
  return { cv, avg, dam, davg, dv: dam ? Math.min(9, Math.max(1, Math.round(davg))) : 0 };
}
/* niveles dispares (solo staff): {min,max,dif,xs} si los que van difieren en DISP_MIN o más categorías (valor ajustado), si no null */
export function dispOf(ids) {
  if (S.pub || !isStaff()) return null;
  const xs = (ids || []).filter(x => evAlu(S.alu[x])); if (xs.length < 2) return null;
  const v = xs.map(x => evAlu(S.alu[x])), min = Math.min(...v), max = Math.max(...v);
  return max - min >= DISP_MIN ? { min, max, dif: max - min, xs } : null
}
/* texto corto del aviso: "Niveles dispares: de 6ta a 4ta cab" (de la más baja a la más alta) */
export const dispTxt = d => `Niveles dispares: de ${CATN[d.max - 1]} a ${CATN[d.min - 1]} cab`;
export const dispOcc = o => o.canc || !o.cnt ? null : dispOf(o.al);
/* número del nivel del turno: en escala damas si todas son damas, si no en escala caballeros */
export const nivV = n => n ? (n.dam ? n.dv : n.cv) : 0;
/* texto del nivel, por ejemplo "7ma cab" o "6ta dam" */
export const nivLbl = n => n ? `${CATN[nivV(n) - 1]} ${n.dam ? 'dam' : 'cab'}` : '';
/* nivel como {nombre,color}, para pintar la ficha */
export const nivCat = n => n ? { nombre: nivLbl(n), color: cat(String(nivV(n))).color } : null;

/* ===== Horarios (cada 30 min) y duración del turno ===== */
export const hours = () => { const a = []; for (let h = +S.cfg.horaInicio || 7; h < (+S.cfg.horaFin || 23); h++)a.push(pad(h) + ':00'); return a };
/* horarios cada 30 min: 'HH:MM' <-> minutos. Los turnos duran 1 h; las franjas guardan horas como número (8 = 08:00, 8.5 = 08:30) */
export const DUR = 60;
/* "18:30" → 1110 (minutos desde las 00:00) */
export const hm = h => { const [a, b] = String(h || '').split(':'); return (parseInt(a) || 0) * 60 + (parseInt(b) || 0) };
/* 1110 → "18:30" (al revés de hm) */
export const mh = m => pad(Math.floor(m / 60)) + ':' + pad(m % 60);
/* ¿dos horas se pisan? (cada turno dura DUR minutos) */
export const solapa = (h1, h2) => Math.abs(hm(h1) - hm(h2)) < DUR;
/* todos los horarios posibles de un turno, cada 30 min, que entran antes del cierre */
export const slots = () => { const a = []; for (let m = (+S.cfg.horaInicio || 7) * 60; m + DUR <= (+S.cfg.horaFin || 23) * 60; m += 30)a.push(mh(m)); return a };
/* hora de una franja (número) a texto: 8 → "08", 8.5 → "08:30" */
export const frT = v => { const m = Math.round(+v * 60); return m % 60 ? mh(m) : pad(m / 60) };

/* ===== Permisos y franjas ===== */
export const isStaff = () => S.role === 'admin' || S.role === 'inst';
/* ¿es Editor y además tiene ficha de instructor? (puede cambiar de vista con ⇄) */
export const isDual = () => S.isAdm && !!S.myId && !!S.ag[S.myId];
/* ¿puede editar los turnos de ese instructor? El Editor todos; un instructor solo los suyos */
export const canEdit = id => S.role === 'admin' || (!!id && id === S.myId);
/* ¿puede crear turnos? El Editor si hay instructores; un instructor si tiene franjas */
export const canCreate = () => S.role === 'admin' ? Object.keys(S.ag).length > 0 : !!S.myId && (S.ag[S.myId]?.franjas || []).length > 0;
/* franjas: una franja con sede concreta habilita solo esa sede; sin sede, cualquiera */
/* frCubre: el turno entero (m a m+1 h, en minutos) entra en la franja; con tramo=true alcanza con que la toque (rayado de la grilla) */
export const frCubre = (z, dia, m, sid, tramo) => +z.dia === dia && (tramo ? m < +z.hasta * 60 && m + (tramo === true ? DUR : tramo) > +z.desde * 60 : m >= +z.desde * 60 && m + DUR <= +z.hasta * 60) && (!sid || !z.sede || z.sede === sid);
/* ¿el instructor puede tener un turno ese día, hora y sede? (tiene que entrar en una franja suya) */
export const permitido = (iid, ds, hora, sid) => (S.ag[iid]?.franjas || []).some(z => frCubre(z, wd(pd(ds)), hm(hora), sid));
/* hora cubierta por alguna franja (según filtro de instructor y sede) */
export function cubierta(ds, hora, len = true) { const ids = S.f.inst ? [S.f.inst] : Object.keys(S.ag); return ids.some(id => (S.ag[id]?.franjas || []).some(z => frCubre(z, wd(pd(ds)), hm(hora), S.f.sede || '', len))) }

/* ===== Cancelaciones (plazo y política) ===== */
/* cancelaciones: horas mínimas de aviso (config/main.cancelHs, por defecto 24; 0 = sin límite) */
/* cancelaciones: plazo para que el alumno avise la falta desde "Mis horarios" (config/main.cancel)
   'd17' = hasta las 17:00 del día anterior (por defecto) · 'h24' = hasta 24 h antes · '0' = hasta que empieza la clase */
export const cancRule = () => { const v = String(S.cfg.cancel ?? 'd17'); return /^(d\d{1,2}|h\d{1,3}|0)$/.test(v) ? v : 'd17' };
export const cancLbl = v => v === '0' ? 'Hasta que empieza la clase' : v[0] === 'd' ? `Hasta las ${pad(+v.slice(1))}:00 del día anterior` : `Hasta ${v.slice(1)} h antes de la clase`;
export const POL_DEF = '• Hasta las 17:00 hs del día anterior: sin cargo.\n• Después de las 17:00 hs del día anterior y hasta el horario de la clase: se abona el 50%.\n• Sin aviso previo o una vez iniciado el horario de clase: se abona el 100%.';
/* texto de la política de cancelaciones: el del Editor o, si no hay, el estándar */
export const polTxt = () => String(S.cfg.politica || '').trim() || POL_DEF;
/* momento límite para avisar (usa fecha, hora y minutos de la clase) */
export const cancLim = (ds, hora) => {
  const v = cancRule(), t0 = pd(ds).getTime() + hm(hora) * 60000;
  if (v[0] === 'd') { const d = add(pd(ds), -1); d.setHours(+v.slice(1), 0, 0, 0); return Math.min(d.getTime(), t0) }
  return v[0] === 'h' ? t0 - (+v.slice(1)) * 3600000 : t0
};
/* minutos que faltan para que empiece la clase (negativo si ya empezó) */
export const minsTo = (ds, hora) => (pd(ds).getTime() + hm(hora) * 60000 - Date.now()) / 60000;
/* ¿todavía se puede avisar la falta (antes del momento límite)? */
export const cancOk = (ds, hora) => Date.now() < cancLim(ds, hora);

/* ===== Ocurrencias de clases por fecha y filtros ===== */
export function occ(ds) {
  const w = wd(pd(ds)), out = [];
  for (const [iid, a] of Object.entries(S.ag)) {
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
        iid, cid, c, ds, hora: c.hora, canc: !!(ex.cancelada || c.cancelada), al: fij.concat(extra), fij, aus, extra, reps, cnt, nFij: cnt - nEsp, nEsp, ex, obj: objOf(fij.concat(extra)), niv: nivelOf(fij.concat(extra)),
        gd: a._pub ? (ex.gd || c.gd || { d: false, c: false }) : { d: fij.concat(extra).some(x => S.alu[x]?.genero === 'dama'), c: fij.concat(extra).some(x => S.alu[x]?.genero === 'caballero') },
        fijTot: legacy ? 0 : (a._pub ? (+c.n || 0) : (c.alumnos || []).length)
      });
    }
  }
  return out;
}
/* ¿la ocurrencia pasa los filtros activos de la pantalla (sede, instructor, categoría, "juega en", objetivo)? */
export const pass = o => { const f = S.f; return (!f.sede || o.c.sede === f.sede) && (!f.inst || o.iid === f.inst) && (!f.cat || (!!o.niv && nivV(o.niv) === +f.cat)) && (!f.rama || (f.rama === 'd' ? !!o.gd?.d : !!o.gd?.c)) && (!f.estilo || o.obj === f.estilo || o.obj === 'mix') };
