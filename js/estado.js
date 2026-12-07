// js/estado.js — el estado compartido de la app: estado (todo lo que la app "sabe" en este momento).
// Qué hace: define estado (config, instructores, agendas, alumnos, rol, filtros, pestaña, semana…),
//   CONFIG_POR_DEFECTO (la configuración por defecto) y almacenLocal (guardar/leer cosas en el navegador sin romper si
//   no se puede).
// Qué usa: js/util.js (lunesDe, diaDeSemana).
// Quién lo usa: js/reglas.js e index.html (más adelante, todos los módulos).
// estado es un objeto único: todos los archivos que lo importan ven y cambian el MISMO objeto.
// La conexión a Firebase (baseDatos, autenticacion) vive en js/firebase.js.
// Cómo se importa: import { estado, almacenLocal } from './js/estado.js?v=1.3.0';

import { lunesDe, diaDeSemana } from './util.js?v=1.3.0';

/* localStorage seguro: si el navegador no deja guardar (modo privado), no falla */
export const almacenLocal = {
  get(clave) {
    try {
      return localStorage.getItem(clave);
    } catch (e) {
      return null;
    }
  },
  set(clave, valor) {
    try {
      valor == null ? localStorage.removeItem(clave) : localStorage.setItem(clave, valor);
    } catch (e) {}
  }
};
export const CLAVE_ALUMNO_LOCAL = 'agendaPadel.alumno';
export const CONFIG_POR_DEFECTO = {
  academia: 'Academia de pádel',
  horaInicio: 7,
  horaFin: 23,
  sedes: [],
  categorias: []
};
export const estado = {
  cfg: { ...CONFIG_POR_DEFECTO },
  inst: {},
  agd: {},
  staff: {},
  ag: {},
  alu: {},
  aluPub: {},
  pub: true,
  role: 'alumno',
  email: null,
  myId: null,
  isAdm: false,
  authed: false,
  me: almacenLocal.get(CLAVE_ALUMNO_LOCAL),
  tab: null,
  week: lunesDe(new Date()),
  day: diaDeSemana(new Date()),
  f: { sede: '', inst: '', cat: '', rama: '', estilo: '' },
  fOn: new Set(),
  aq: '',
  af: { cat: '', gen: '', obj: '' },
  as: { col: 'nom', dir: 1 },
  aluEdit: null,
  aluDel: null,
  aluVer: null,
  car: {},
  ready: false,
  dirty: false,
  editInst: null,
  pf: null,
  frE: null,
  frC: null,
  delInst: null,
  confirmImp: null,
  note: '',
  setup: false
};
