// js/firebase.js — todo lo que habla con Firebase: la conexión, el login y las lecturas/escrituras de datos.
// Qué hace:
//   1. CONECTAR: conectar() abre la conexión con la base (baseDatos) y con el login de Google (autenticacion).
//   2. LOGIN: ingresar() / salir() / alCambiarSesion() / esAdmin() / leerStaff().
//   3. LEER EN VIVO: suscribir() se "engancha" a las colecciones y actualiza estado cuando algo cambia.
//   4. ESCRIBIR: guardarLote() guarda varias escrituras juntas (un "batch": o se guardan todas o ninguna);
//      copiaPublica(), escribirAgenda(), escribirAlumno() arman esas escrituras; guardarAgenda() y guardarConfig() son atajos.
// Qué usa: el SDK de Firebase (por CDN, SOLO se importa acá), ../config.js, js/util.js, js/reglas.js, js/estado.js.
// Quién lo usa: index.html (más adelante, las vistas y main.js).
// Regla de oro de este archivo: NO cambiar qué se escribe, en qué documento ni en qué orden. La "huella de
// escrituras" de tests/huella-1.2.0.json tiene que seguir saliendo idéntica.
// Cómo se importa: import { guardarLote, referencia, suscribir } from './js/firebase.js?v=1.3.0';

import { initializeApp } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js';
import { getAuth, GoogleAuthProvider, signInWithPopup, signOut, onAuthStateChanged } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js';
import { initializeFirestore, doc, collection, onSnapshot, getDoc, writeBatch } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js';
import { FIREBASE_CONFIG, ADMIN_EMAILS } from '../config.js';
import { copiaProfunda } from './util.js?v=1.3.0';
import { esIdDeAlumno, valorDeAlumno, esStaff } from './reglas.js?v=1.3.0';
import { estado, CONFIG_POR_DEFECTO } from './estado.js?v=1.3.0';

/* ---------- conexión ---------- */
// baseDatos y autenticacion empiezan vacíos (null) y se completan al llamar a conectar(). Solo este archivo los toca.
let baseDatos = null, autenticacion = null, unsubs = [], timerCarga = 0;
const CORREOS_EDITORES = (ADMIN_EMAILS || []).map(x => String(x).trim().toLowerCase());
// mostrarAviso (el cartelito) vive en index.html; acá guardamos la función que nos pasan para poder avisar.
let avisar = () => { };
export const usarAvisos = fn => { avisar = fn };

/* ¿config.js tiene datos reales de Firebase? (si todavía dice "PEGAR…", la app muestra la guía de instalación) */
export const hayConfig = () => !(!FIREBASE_CONFIG || String(FIREBASE_CONFIG.apiKey || '').includes('PEGAR'));
export function conectar() {
  const app = initializeApp(FIREBASE_CONFIG);
  autenticacion = getAuth(app); baseDatos = initializeFirestore(app, { ignoreUndefinedProperties: true });
}
/* referencia('alumnos', id) = "la dirección" de un documento: colección + id. Reemplaza a doc(baseDatos, …) */
export const referencia = (col, id) => doc(baseDatos, col, id);

/* ---------- login ---------- */
export const ingresar = () => signInWithPopup(autenticacion, new GoogleAuthProvider());
export const salir = () => signOut(autenticacion);
export const alCambiarSesion = cb => onAuthStateChanged(autenticacion, cb);
export const esAdmin = email => CORREOS_EDITORES.includes(email);
export const leerStaff = email => getDoc(doc(baseDatos, 'staff', email));

/* ---------- leer en vivo ---------- */
// pantalla = funciones de la pantalla que hay que avisarles cuando llegan datos: { refrescar, armarAgendas, revisarDobleRol, dibujarRol, dibujar, listo }
export function suscribir(pantalla) {
  const { refrescar, armarAgendas, revisarDobleRol, dibujarRol, dibujar, listo } = pantalla;
  unsubs.forEach(u => u()); unsubs = []; const recibidos = new Set(); estado.ready = false;
  const staff = esStaff(), necesarios = estado.isAdm ? 5 : 4;
  const llegoDato = k => { recibidos.add(k); if (recibidos.size >= necesarios && !estado.ready) { estado.ready = true; clearTimeout(timerCarga); if (estado.note.startsWith('No se pudieron')) estado.note = ''; listo() } };
  const fallo = e => { estado.note = e?.code === 'permission-denied' ? 'No hay permiso para leer estos datos. Revisá las reglas de Firestore (LEEME.md).' : 'Se perdió la conexión con la agenda. Recargá la página.'; estado.ready = true; dibujar() };
  clearTimeout(timerCarga); timerCarga = setTimeout(() => { if (!estado.ready) { estado.note = 'No se pudieron cargar los datos todavía. Revisá la conexión.'; estado.ready = true; dibujar() } }, 10000);
  unsubs.push(onSnapshot(doc(baseDatos, 'config', 'main'), s => { estado.cfg = { ...CONFIG_POR_DEFECTO, ...(s.exists() ? s.data() : {}) }; llegoDato('c'); refrescar() }, fallo));
  unsubs.push(onSnapshot(collection(baseDatos, 'instructores'), q => { const m = {}; q.forEach(d => { m[d.id] = d.data() }); estado.inst = m; llegoDato('i'); armarAgendas() }, fallo));
  unsubs.push(onSnapshot(collection(baseDatos, staff ? 'agendas' : 'publico'), q => { const m = {}; q.forEach(d => { m[d.id] = d.data() }); estado.agd = m; estado.pub = !staff; llegoDato('a'); armarAgendas() }, fallo));
  if (staff) unsubs.push(onSnapshot(collection(baseDatos, 'alumnos'), q => { const m = {}; q.forEach(d => { m[d.id] = d.data() }); estado.alu = m; estado.aluPub = {}; llegoDato('u'); refrescar() }, fallo));
  else unsubs.push(onSnapshot(collection(baseDatos, 'alumnosPub'), q => { const m = {}; q.forEach(d => { m[d.id] = d.data() }); estado.aluPub = m; estado.alu = {}; llegoDato('u'); refrescar() }, fallo));
  if (estado.isAdm) unsubs.push(onSnapshot(collection(baseDatos, 'staff'), q => { const m = {}; q.forEach(d => { m[d.id] = d.data().instId }); estado.staff = m; estado.myId = m[estado.email] || null; llegoDato('s'); revisarDobleRol(); dibujarRol(); refrescar() }, fallo));
}

/* ---------- escribir ---------- */
/* Texto del error al guardar */
function textoDeError(e) { return e?.code === 'permission-denied' ? 'No tenés permiso para hacer este cambio.' : 'No se pudo guardar. Revisá la conexión y probá de nuevo.' }
/* Copia de una agenda SIN nombres de alumnos (solo cantidades e ids): es lo que ve el público en publico/{instId} */
export function copiaPublica(a) {
  const pc = {}, pe = {}, gd = ids => { const g = (ids || []).map(x => estado.alu[x]?.genero); return { d: g.includes('dama'), c: g.includes('caballero') } };
  for (const [cid, c] of Object.entries(a.clases || {})) { const { alumnos, notas, ...r } = c; pc[cid] = { ...r, n: (alumnos || []).length, ids: (alumnos || []).filter(esIdDeAlumno), gd: gd(c.tipo === 'esp' ? alumnos : alumnos) } }
  for (const [k, e] of Object.entries(a.exc || {})) {
    const c = a.clases?.[k.split('|')[0]]; if (!c) continue;
    const al = c.alumnos || [], aus = (e.ausentes || []).filter(x => al.includes(x));
    pe[k] = { cancelada: !!e.cancelada, n: al.length - aus.length + (e.extra || []).length, aus: aus.filter(esIdDeAlumno), extra: (e.extra || []).filter(esIdDeAlumno), rep: Object.keys(e.reemp || {}).filter(esIdDeAlumno), gd: gd(al.filter(x => !aus.includes(x)).concat(e.extra || [])) }
  }
  return { clases: pc, exc: pe };
}
/* Agrega a un batch las 2 escrituras de una agenda: la privada (agendas) y la pública (publico) */
export function escribirAgenda(b, id, a) { const priv = copiaProfunda({ clases: a.clases || {}, exc: a.exc || {} }); b.set(doc(baseDatos, 'agendas', id), priv); b.set(doc(baseDatos, 'publico', id), copiaProfunda(copiaPublica(priv))) }
/* el teléfono va solo en la ficha privada (alumnos), nunca en alumnosPub; si no viene, se conserva el que había */
export function escribirAlumno(b, id, p) { const ap = String(p.apellido || '').trim(); b.set(doc(baseDatos, 'alumnos', id), { nombre: p.nombre, apellido: ap, cat: p.cat || '', genero: p.genero || '', obj: p.obj || '', telefono: String(p.telefono ?? estado.alu[id]?.telefono ?? '').trim() }); b.set(doc(baseDatos, 'alumnosPub', id), { nombre: p.nombre, apellido: ap, obj: p.obj || '', nv: valorDeAlumno(p) }) }
/* Guarda un batch: fn recibe el batch (b) y le agrega escrituras (b.set / b.delete); ok = cartel de éxito */
export async function guardarLote(fn, ok) {
  if (!baseDatos) { avisar('La app no está conectada a la base de datos'); throw 0 }
  const b = writeBatch(baseDatos); fn(b);
  try { await b.commit(); if (ok) avisar(ok) } catch (e) { avisar(textoDeError(e)); throw e }
}
export const guardarAgenda = (id, a, ok) => guardarLote(b => escribirAgenda(b, id, a), ok);
/* Guarda config/main (academia, sedes, cancelaciones…). Lo que pasa después en pantalla lo decide quien llama. */
export const guardarConfig = c => guardarLote(b => b.set(doc(baseDatos, 'config', 'main'), copiaProfunda(c)), 'Ajustes guardados');
