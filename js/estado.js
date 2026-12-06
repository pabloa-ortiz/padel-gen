// js/estado.js — el estado compartido de la app: S (todo lo que la app "sabe" en este momento).
// Qué hace: define S (config, instructores, agendas, alumnos, rol, filtros, pestaña, semana…),
//   DEF (la configuración por defecto) y LS (guardar/leer cosas en el navegador sin romper si no se puede).
// Qué usa: js/util.js (monday, wd).
// Quién lo usa: js/reglas.js e index.html (más adelante, todos los módulos).
// S es un objeto único: todos los archivos que lo importan ven y cambian el MISMO objeto.
// La conexión a Firebase (db, auth) todavía vive en index.html; pasa a js/firebase.js en la etapa 4.
// Cómo se importa: import { S, LS } from './js/estado.js?v=1.3.0';

import { monday, wd } from './util.js?v=1.3.0';

/* localStorage seguro: si el navegador no deja guardar (modo privado), no falla */
export const LS = { get(k) { try { return localStorage.getItem(k) } catch (e) { return null } }, set(k, v) { try { v == null ? localStorage.removeItem(k) : localStorage.setItem(k, v) } catch (e) { } } };
export const LSK = 'agendaPadel.alumno';
export const DEF = { academia: 'Academia de pádel', horaInicio: 7, horaFin: 23, sedes: [], categorias: [] };
export const S = {
  cfg: { ...DEF }, inst: {}, agd: {}, staff: {}, ag: {}, alu: {}, aluPub: {}, pub: true, role: 'alumno', email: null, myId: null, isAdm: false, authed: false,
  me: LS.get(LSK), tab: null, week: monday(new Date()), day: wd(new Date()), f: { sede: '', inst: '', cat: '', rama: '', estilo: '' }, fOn: new Set(),
  aq: '', af: { cat: '', gen: '', obj: '' }, as: { col: 'nom', dir: 1 }, aluEdit: null, aluDel: null, aluVer: null,
  car: {}, ready: false, dirty: false, editInst: null, pf: null, frE: null, frC: null, delInst: null, confirmImp: null, note: '', setup: false
};
