// js/estado.js — el estado compartido de la app: estado (todo lo que la app "sabe" en este momento).
// Qué hace: define estado (config, instructores, agendas, alumnos, privado, rol, filtros, pestaña, semana…),
//   CONFIG_POR_DEFECTO (la configuración por defecto) y almacenLocal (guardar/leer cosas en el navegador sin romper si
//   no se puede).
// Qué usa: js/util.js (lunesDe, diaDeSemana).
// Quién lo usa: js/reglas.js e index.html (más adelante, todos los módulos).
// estado es un objeto único: todos los archivos que lo importan ven y cambian el MISMO objeto.
// La conexión a Firebase (baseDatos, autenticacion) vive en js/firebase.js.
// Cómo se importa: import { estado, almacenLocal } from './js/estado.js?v=1.5.0';

import { lunesDe, diaDeSemana } from './util.js?v=1.5.0';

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
/* Bienvenida 2.0 (C2): fecha (AAAA-MM-DD) de la última vez que la pelota cayó completa, y marca de "este navegador ya
   entró como equipo" (para mostrar la pelota corta mientras Google confirma la sesión) */
export const CLAVE_PELOTA_VISTA = 'padelGen.pelotaVista';
export const CLAVE_EQUIPO_ADENTRO = 'padelGen.equipoAdentro';
export const CONFIG_POR_DEFECTO = {
  academia: 'Academia de pádel',
  horaInicio: 7,
  horaFin: 23,
  sedes: [],
  categorias: []
};
export const estado = {
  config: { ...CONFIG_POR_DEFECTO },
  instructores: {},
  agendasCrudas: {},
  staff: {},
  agendas: {},
  alumnos: {},
  alumnosPublicos: {},
  privado: {},
  privadoError: '',
  vistaPublica: true,
  rol: 'alumno',
  correo: null,
  miIdInstructor: null,
  correoEsEditor: false,
  conSesion: false,
  alumnoActual: almacenLocal.get(CLAVE_ALUMNO_LOCAL),
  pestana: null,
  lunesSemana: lunesDe(new Date()),
  diaSeleccionado: diaDeSemana(new Date()),
  filtros: { sede: '', instructor: '', categoria: '', juegaEn: '', objetivo: '' },
  filtrosVisibles: new Set(),
  verInicio: '',
  paginaInicio: 'hoy',
  busquedaAlumnos: '',
  filtrosAlumnos: { cat: '', gen: '', obj: '', pago: '', falt: '' },
  ambitoAlumnos: '',
  ordenAlumnos: { col: 'nom', dir: 1 },
  alumnoEnEdicion: null,
  alumnoPorBorrar: null,
  alumnoSucio: false,
  recuperacionElegida: null,
  alumnoAbierto: null,
  calMas: new Set(),
  /* celular: qué clase de las que van juntas (misma hora) se está viendo, por casillero */
  calJuntas: {},
  datosListos: false,
  cambiosSinGuardar: false,
  temaAjustes: '',
  ajustesAbierto: false,
  instructorEnEdicion: null,
  borradorInstructor: null,
  franjaEnEdicion: null,
  franjaCopiando: null,
  instructorPorBorrar: null,
  confirmarImportacion: null,
  mesDePrecios: '',
  confirmarPrecios: false,
  mesDeCanchas: '',
  confirmarCanchas: false,
  mesDeCobros: '',
  instructorDeCobros: '',
  busquedaCobros: '',
  ordenCobros: { col: 'nom', dir: 1 },
  cobroAbierto: '',
  vistaDeCobros: 'alumnos',
  canchaAbierta: '',
  gananciaAbierta: '',
  recalcularCuota: '',
  volverAMembresia: '',
  pagarMes: '',
  soloDeudoresCobros: false,
  aviso: '',
  faltaConfigurar: false
};
