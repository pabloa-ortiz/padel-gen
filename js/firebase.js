// js/firebase.js — todo lo que habla con Firebase: la conexión, el login y las lecturas/escrituras de datos.
// Qué hace:
//   1. CONECTAR: conectar() abre la conexión con la base (db) y con el login de Google (auth).
//   2. LOGIN: ingresar() / salir() / alCambiarSesion() / esAdmin() / leerStaff().
//   3. LEER EN VIVO: suscribir() se "engancha" a las colecciones y actualiza S cuando algo cambia.
//   4. ESCRIBIR: commit() guarda varias escrituras juntas (un "batch": o se guardan todas o ninguna);
//      toPublic(), agendaOps(), aluOps() arman esas escrituras; saveAgenda() y guardarConfig() son atajos.
// Qué usa: el SDK de Firebase (por CDN, SOLO se importa acá), ../config.js, js/util.js, js/reglas.js, js/estado.js.
// Quién lo usa: index.html (más adelante, las vistas y main.js).
// Regla de oro de este archivo: NO cambiar qué se escribe, en qué documento ni en qué orden. La "huella de
// escrituras" de tests/huella-1.2.0.json tiene que seguir saliendo idéntica.
// Cómo se importa: import { commit, ref, suscribir } from './js/firebase.js?v=1.3.0';

import { initializeApp } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js';
import { getAuth, GoogleAuthProvider, signInWithPopup, signOut, onAuthStateChanged } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js';
import { initializeFirestore, doc, collection, onSnapshot, getDoc, writeBatch } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js';
import { FIREBASE_CONFIG, ADMIN_EMAILS } from '../config.js';
import { clone } from './util.js?v=1.3.0';
import { isAid, evAlu, isStaff } from './reglas.js?v=1.3.0';
import { S, DEF } from './estado.js?v=1.3.0';

/* ---------- conexión ---------- */
// db y auth empiezan vacíos (null) y se completan al llamar a conectar(). Solo este archivo los toca.
let db = null, auth = null, unsubs = [], timerCarga = 0;
const ADMINS = (ADMIN_EMAILS || []).map(x => String(x).trim().toLowerCase());
// toast (el cartelito) vive en index.html; acá guardamos la función que nos pasan para poder avisar.
let avisar = () => { };
export const usarAvisos = fn => { avisar = fn };

/* ¿config.js tiene datos reales de Firebase? (si todavía dice "PEGAR…", la app muestra la guía de instalación) */
export const hayConfig = () => !(!FIREBASE_CONFIG || String(FIREBASE_CONFIG.apiKey || '').includes('PEGAR'));
export function conectar() {
  const app = initializeApp(FIREBASE_CONFIG);
  auth = getAuth(app); db = initializeFirestore(app, { ignoreUndefinedProperties: true });
}
/* ref('alumnos', id) = "la dirección" de un documento: colección + id. Reemplaza a doc(db, …) */
export const ref = (col, id) => doc(db, col, id);

/* ---------- login ---------- */
export const ingresar = () => signInWithPopup(auth, new GoogleAuthProvider());
export const salir = () => signOut(auth);
export const alCambiarSesion = cb => onAuthStateChanged(auth, cb);
export const esAdmin = email => ADMINS.includes(email);
export const leerStaff = email => getDoc(doc(db, 'staff', email));

/* ---------- leer en vivo ---------- */
// cb = funciones de la pantalla que hay que avisarles cuando llegan datos: { refresh, rebuild, checkDual, renderRole, render, listo }
export function suscribir(cb) {
  const { refresh, rebuild, checkDual, renderRole, render, listo } = cb;
  unsubs.forEach(u => u()); unsubs = []; const got = new Set(); S.ready = false;
  const staff = isStaff(), need = S.isAdm ? 5 : 4;
  const done = k => { got.add(k); if (got.size >= need && !S.ready) { S.ready = true; clearTimeout(timerCarga); if (S.note.startsWith('No se pudieron')) S.note = ''; listo() } };
  const fail = e => { S.note = e?.code === 'permission-denied' ? 'No hay permiso para leer estos datos. Revisá las reglas de Firestore (LEEME.md).' : 'Se perdió la conexión con la agenda. Recargá la página.'; S.ready = true; render() };
  clearTimeout(timerCarga); timerCarga = setTimeout(() => { if (!S.ready) { S.note = 'No se pudieron cargar los datos todavía. Revisá la conexión.'; S.ready = true; render() } }, 10000);
  unsubs.push(onSnapshot(doc(db, 'config', 'main'), s => { S.cfg = { ...DEF, ...(s.exists() ? s.data() : {}) }; done('c'); refresh() }, fail));
  unsubs.push(onSnapshot(collection(db, 'instructores'), q => { const m = {}; q.forEach(d => { m[d.id] = d.data() }); S.inst = m; done('i'); rebuild() }, fail));
  unsubs.push(onSnapshot(collection(db, staff ? 'agendas' : 'publico'), q => { const m = {}; q.forEach(d => { m[d.id] = d.data() }); S.agd = m; S.pub = !staff; done('a'); rebuild() }, fail));
  if (staff) unsubs.push(onSnapshot(collection(db, 'alumnos'), q => { const m = {}; q.forEach(d => { m[d.id] = d.data() }); S.alu = m; S.aluPub = {}; done('u'); refresh() }, fail));
  else unsubs.push(onSnapshot(collection(db, 'alumnosPub'), q => { const m = {}; q.forEach(d => { m[d.id] = d.data() }); S.aluPub = m; S.alu = {}; done('u'); refresh() }, fail));
  if (S.isAdm) unsubs.push(onSnapshot(collection(db, 'staff'), q => { const m = {}; q.forEach(d => { m[d.id] = d.data().instId }); S.staff = m; S.myId = m[S.email] || null; done('s'); checkDual(); renderRole(); refresh() }, fail));
}

/* ---------- escribir ---------- */
/* Texto del error al guardar */
function errMsg(e) { return e?.code === 'permission-denied' ? 'No tenés permiso para hacer este cambio.' : 'No se pudo guardar. Revisá la conexión y probá de nuevo.' }
/* Copia de una agenda SIN nombres de alumnos (solo cantidades e ids): es lo que ve el público en publico/{instId} */
export function toPublic(a) {
  const pc = {}, pe = {}, gd = ids => { const g = (ids || []).map(x => S.alu[x]?.genero); return { d: g.includes('dama'), c: g.includes('caballero') } };
  for (const [cid, c] of Object.entries(a.clases || {})) { const { alumnos, notas, ...r } = c; pc[cid] = { ...r, n: (alumnos || []).length, ids: (alumnos || []).filter(isAid), gd: gd(c.tipo === 'esp' ? alumnos : alumnos) } }
  for (const [k, e] of Object.entries(a.exc || {})) {
    const c = a.clases?.[k.split('|')[0]]; if (!c) continue;
    const al = c.alumnos || [], aus = (e.ausentes || []).filter(x => al.includes(x));
    pe[k] = { cancelada: !!e.cancelada, n: al.length - aus.length + (e.extra || []).length, aus: aus.filter(isAid), extra: (e.extra || []).filter(isAid), rep: Object.keys(e.reemp || {}).filter(isAid), gd: gd(al.filter(x => !aus.includes(x)).concat(e.extra || [])) }
  }
  return { clases: pc, exc: pe };
}
/* Agrega a un batch las 2 escrituras de una agenda: la privada (agendas) y la pública (publico) */
export function agendaOps(b, id, a) { const priv = clone({ clases: a.clases || {}, exc: a.exc || {} }); b.set(doc(db, 'agendas', id), priv); b.set(doc(db, 'publico', id), clone(toPublic(priv))) }
/* el teléfono va solo en la ficha privada (alumnos), nunca en alumnosPub; si no viene, se conserva el que había */
export function aluOps(b, id, p) { const ap = String(p.apellido || '').trim(); b.set(doc(db, 'alumnos', id), { nombre: p.nombre, apellido: ap, cat: p.cat || '', genero: p.genero || '', obj: p.obj || '', telefono: String(p.telefono ?? S.alu[id]?.telefono ?? '').trim() }); b.set(doc(db, 'alumnosPub', id), { nombre: p.nombre, apellido: ap, obj: p.obj || '', nv: evAlu(p) }) }
/* Guarda un batch: fn recibe el batch (b) y le agrega escrituras (b.set / b.delete); ok = cartel de éxito */
export async function commit(fn, ok) {
  if (!db) { avisar('La app no está conectada a la base de datos'); throw 0 }
  const b = writeBatch(db); fn(b);
  try { await b.commit(); if (ok) avisar(ok) } catch (e) { avisar(errMsg(e)); throw e }
}
export const saveAgenda = (id, a, ok) => commit(b => agendaOps(b, id, a), ok);
/* Guarda config/main (academia, sedes, cancelaciones…). Lo que pasa después en pantalla lo decide quien llama. */
export const guardarConfig = c => commit(b => b.set(doc(db, 'config', 'main'), clone(c)), 'Ajustes guardados');
