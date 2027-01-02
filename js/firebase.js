// js/firebase.js — todo lo que habla con Firebase: la conexión, el login y las lecturas/escrituras de datos.
// Qué hace:
//   1. CONECTAR: conectar() abre la conexión con la base (baseDatos) y con el login de Google (autenticacion).
//   2. LOGIN: ingresar() / salir() / alCambiarSesion() / esAdmin() / leerStaff().
//   3. LEER EN VIVO: suscribir() se "engancha" a las colecciones y actualiza estado cuando algo cambia (también a
//      privado/main, solo para el staff).
//   4. ESCRIBIR: guardarLote() guarda varias escrituras juntas (un "batch": o se guardan todas o ninguna);
//      copiaPublica(), escribirAgenda(), escribirAlumno() arman esas escrituras; guardarAgenda() y guardarConfig() son
//      atajos; guardarPrivado() guarda privado/main (% y costos de cancha).
// Qué usa: el SDK de Firebase (por CDN, SOLO se importa acá), ../config.js, js/util.js, js/reglas.js, js/estado.js.
// Quién lo usa: index.html (más adelante, las vistas y main.js).
// Regla de oro de este archivo: NO cambiar qué se escribe, en qué documento ni en qué orden. La "huella de
// escrituras" de tests/huella-1.2.0.json tiene que seguir saliendo idéntica.
// Cómo se importa: import { guardarLote, referencia, suscribir } from './js/firebase.js?v=2.3.0';

import { initializeApp } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js';
import {
  getAuth,
  GoogleAuthProvider,
  signInWithPopup,
  signOut,
  onAuthStateChanged
} from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js';
import {
  initializeFirestore,
  doc,
  collection,
  onSnapshot,
  getDoc,
  writeBatch
} from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js';
import { FIREBASE_CONFIG, ADMIN_EMAILS } from '../config.js';
import { copiaProfunda } from './util.js?v=2.3.0';
import { esIdDeAlumno, valorDeAlumno, esStaff } from './reglas.js?v=2.3.0';
import { estado, CONFIG_POR_DEFECTO } from './estado.js?v=2.3.0';

/* ---------- conexión ---------- */
// baseDatos y autenticacion empiezan vacíos (null) y se completan al llamar a conectar(). Solo este archivo los toca.
let baseDatos = null,
  autenticacion = null,
  unsubs = [],
  timerCarga = 0;
const CORREOS_EDITORES = (ADMIN_EMAILS || []).map(x => String(x).trim().toLowerCase());
// mostrarAviso (el cartelito) vive en index.html; acá guardamos la función que nos pasan para poder avisar.
let avisar = () => {};
/* recibe la función que muestra avisos en pantalla (así este archivo no depende de ninguna pantalla) */
export const usarAvisos = funcion => {
  avisar = funcion;
};

/* ¿config.js tiene datos reales de Firebase? (si todavía dice "PEGAR…", la app muestra la guía de instalación) */
export const hayConfig = () => !(!FIREBASE_CONFIG || String(FIREBASE_CONFIG.apiKey || '').includes('PEGAR'));
/* arranca Firebase con los datos de config.js (sesión de Google y base de datos) */
export function conectar() {
  const app = initializeApp(FIREBASE_CONFIG);
  autenticacion = getAuth(app);
  baseDatos = initializeFirestore(app, { ignoreUndefinedProperties: true });
}
/* referencia('alumnos', id) = "la dirección" de un documento: colección + id. Reemplaza a doc(baseDatos, …) */
export const referencia = (col, id) => doc(baseDatos, col, id);

/* ---------- login ---------- */
/* abre la ventana de Google; con elegirCuenta pide elegir la cuenta aunque ya haya una ("Probar con otro correo") */
export const ingresar = (elegirCuenta = false) => {
  const proveedor = new GoogleAuthProvider();
  if (elegirCuenta) proveedor.setCustomParameters({ prompt: 'select_account' });
  return signInWithPopup(autenticacion, proveedor);
};
/* cierra la sesión de Google */
export const salir = () => signOut(autenticacion);
/* avisa (cb) cada vez que alguien entra o sale con Google */
export const alCambiarSesion = funcion => onAuthStateChanged(autenticacion, funcion);
/* ¿este correo es de un Editor? (la lista está en config.js: ADMIN_EMAILS) */
export const esAdmin = email => CORREOS_EDITORES.includes(email);
/* lee de Firestore a qué instructor está vinculado un correo (colección staff) */
export const leerStaff = email => getDoc(doc(baseDatos, 'staff', email));

/* ---------- leer en vivo ---------- */
// pantalla = funciones de la pantalla que hay que avisarles cuando llegan datos: { refrescar, armarAgendas,
// revisarDobleRol, dibujarRol, dibujar, listo }
export function suscribir(pantalla) {
  const { refrescar, armarAgendas, revisarDobleRol, dibujarRol, dibujar, listo } = pantalla;
  unsubs.forEach(u => u());
  unsubs = [];
  const recibidos = new Set();
  estado.datosListos = false;
  const staff = esStaff(),
    necesarios = estado.correoEsEditor ? 5 : 4;
  const llegoDato = clave => {
    recibidos.add(clave);
    if (recibidos.size >= necesarios && !estado.datosListos) {
      estado.datosListos = true;
      clearTimeout(timerCarga);
      if (estado.aviso.startsWith('No se pudieron')) estado.aviso = '';
      listo();
    }
  };
  const fallo = error => {
    estado.aviso =
      error?.code === 'permission-denied'
        ? 'No hay permiso para leer estos datos. Revisá las reglas de Firestore (LEEME.md).'
        : 'Se perdió la conexión con la agenda. Recargá la página.';
    estado.datosListos = true;
    dibujar();
  };
  clearTimeout(timerCarga);
  timerCarga = setTimeout(() => {
    if (!estado.datosListos) {
      estado.aviso = 'No se pudieron cargar los datos todavía. Revisá la conexión.';
      estado.datosListos = true;
      dibujar();
    }
  }, 10000);
  unsubs.push(
    onSnapshot(
      doc(baseDatos, 'config', 'main'),
      s => {
        estado.config = { ...CONFIG_POR_DEFECTO, ...(s.exists() ? s.data() : {}) };
        llegoDato('c');
        refrescar();
      },
      fallo
    )
  );
  unsubs.push(
    onSnapshot(
      collection(baseDatos, 'instructores'),
      q => {
        const porId = {};
        q.forEach(d => {
          porId[d.id] = d.data();
        });
        estado.instructores = porId;
        llegoDato('i');
        armarAgendas();
      },
      fallo
    )
  );
  unsubs.push(
    onSnapshot(
      collection(baseDatos, staff ? 'agendas' : 'publico'),
      q => {
        const porId = {};
        q.forEach(d => {
          porId[d.id] = d.data();
        });
        estado.agendasCrudas = porId;
        estado.vistaPublica = !staff;
        llegoDato('a');
        armarAgendas();
      },
      fallo
    )
  );
  if (staff)
    unsubs.push(
      onSnapshot(
        collection(baseDatos, 'alumnos'),
        q => {
          const porId = {};
          q.forEach(d => {
            porId[d.id] = d.data();
          });
          estado.alumnos = porId;
          estado.alumnosPublicos = {};
          llegoDato('u');
          refrescar();
        },
        fallo
      )
    );
  else
    unsubs.push(
      onSnapshot(
        collection(baseDatos, 'alumnosPub'),
        q => {
          const porId = {};
          q.forEach(d => {
            porId[d.id] = d.data();
          });
          estado.alumnosPublicos = porId;
          estado.alumnos = {};
          llegoDato('u');
          refrescar();
        },
        fallo
      )
    );
  /* privado/main (1.5.0 · C2): los % y los costos de cancha. Solo lo leen el Editor y los instructores. NO cuenta para
     "datos listos" y tiene su propio error: si falta publicar la regla, la app carga igual y solo la tarjeta de
     Ajustes avisa. */
  if (staff)
    unsubs.push(
      onSnapshot(
        doc(baseDatos, 'privado', 'main'),
        s => {
          estado.privado = s.exists() ? s.data() : {};
          estado.privadoError = '';
          refrescar();
        },
        error => {
          estado.privado = {};
          estado.privadoError = error?.code === 'permission-denied' ? 'reglas' : 'conexion';
          refrescar();
        }
      )
    );
  if (estado.correoEsEditor)
    unsubs.push(
      onSnapshot(
        collection(baseDatos, 'staff'),
        q => {
          const porId = {};
          q.forEach(d => {
            porId[d.id] = d.data().instId;
          });
          estado.staff = porId;
          estado.miIdInstructor = porId[estado.correo] || null;
          llegoDato('s');
          revisarDobleRol();
          dibujarRol();
          refrescar();
        },
        fallo
      )
    );
}

/* ---------- escribir ---------- */
/* Texto del error al guardar */
function textoDeError(error) {
  return error?.code === 'permission-denied'
    ? 'No tenés permiso para hacer este cambio.'
    : 'No se pudo guardar. Revisá la conexión y probá de nuevo.';
}
/* Copia de una agenda SIN nombres de alumnos (solo cantidades e ids): es lo que ve el público en publico/{instId}.
   No copia los cobros (cuotas, adeuda, porClase), el pago de canchas (pagoCanchas, cancha), las marcas de ganancias
   (pagoAyudante, pagoComision) ni el tipo de falta (aviso, faltaExtra). */
export function copiaPublica(agenda) {
  const clasesPublicas = {},
    excepcionesPublicas = {},
    generosDe = ids => {
      const generos = (ids || []).map(x => estado.alumnos[x]?.genero);
      return { d: generos.includes('dama'), c: generos.includes('caballero') };
    };
  for (const [idClase, clase] of Object.entries(agenda.clases || {})) {
    const { alumnos, notas, ...resto } = clase;
    clasesPublicas[idClase] = {
      ...resto,
      n: (alumnos || []).length,
      ids: (alumnos || []).filter(esIdDeAlumno),
      gd: generosDe(clase.tipo === 'esp' ? alumnos : alumnos)
    };
  }
  for (const [clave, excepcion] of Object.entries(agenda.exc || {})) {
    const clase = agenda.clases?.[clave.split('|')[0]];
    if (!clase) continue;
    const fijos = clase.alumnos || [],
      aus = (excepcion.ausentes || []).filter(x => fijos.includes(x)),
      /* esporádicos y reemplazos que avisaron que faltan (faltaExtra): no cuentan como presentes en la copia pública */
      faltaExtra = excepcion.faltaExtra || {},
      presentes = (excepcion.extra || []).filter(x => !faltaExtra[x]);
    excepcionesPublicas[clave] = {
      cancelada: !!excepcion.cancelada,
      n: fijos.length - aus.length + presentes.length,
      aus: aus.filter(esIdDeAlumno),
      extra: presentes.filter(esIdDeAlumno),
      rep: Object.keys(excepcion.reemp || {})
        .filter(x => !faltaExtra[x])
        .filter(esIdDeAlumno),
      gd: generosDe(fijos.filter(x => !aus.includes(x)).concat(presentes))
    };
    /* fecha movida a otro día u hora (2.3.0): la vista del alumno tampoco la muestra (no dice a cuál) */
    if (excepcion.movidaA) excepcionesPublicas[clave].movida = true;
    /* quienes pasaron a otra clase (2.3.0): solo ids, para que en su vista no figure como falta */
    const pasaron = Object.keys(excepcion.pasaA || {}).filter(x => aus.includes(x) && esIdDeAlumno(x));
    if (pasaron.length) excepcionesPublicas[clave].pa = pasaron;
    /* recuperaciones (1.4.0): rc = quiénes ganaron una; ru = quién usa una y de qué falta viene. Solo ids, nunca
       vacíos. rc NO incluye a quien adeuda (o pasó a por clase) ese mes: así el alumno no ve recuperaciones mientras
       debe, y la deuda no se publica. */
    const cobroDelMes = agenda.cobros?.[clave.split('|')[1].slice(0, 7)],
      debe = id => !!(cobroDelMes?.adeuda?.[id] || cobroDelMes?.porClase?.[id]),
      ganaron = (excepcion.recup || []).filter(esIdDeAlumno).filter(id => !debe(id)),
      usaron = Object.fromEntries(Object.entries(excepcion.usaRecup || {}).filter(([id]) => esIdDeAlumno(id)));
    if (ganaron.length) excepcionesPublicas[clave].rc = ganaron;
    if (Object.keys(usaron).length) excepcionesPublicas[clave].ru = usaron;
    /* ae = ids de esporádicos y reemplazos que faltan (sin el tipo de falta, que es privado). Mis horarios les muestra
       "Avisaste que faltás". Nunca vacío. */
    const avisaron = (excepcion.extra || []).filter(x => faltaExtra[x] && esIdDeAlumno(x));
    if (avisaron.length) excepcionesPublicas[clave].ae = avisaron;
  }
  return { clases: clasesPublicas, exc: excepcionesPublicas };
}
/* Agrega a un batch las 2 escrituras de una agenda: la privada (agendas) y la pública (publico) */
export function escribirAgenda(lote, id, agenda) {
  const priv = copiaProfunda({ clases: agenda.clases || {}, exc: agenda.exc || {} });
  /* cobros (1.4.0): las cuotas congeladas y las marcas adeuda / porClase viven solo en la agenda privada; se conservan
     al guardar y nunca van a publico. Si no hay ninguno, no se escribe el campo (la huella de 1.2.0 sigue igual). */
  if (Object.keys(agenda.cobros || {}).length) priv.cobros = copiaProfunda(agenda.cobros);
  /* pago de canchas (1.5.0, C3): las marcas "Pagado" por semana y sede; igual que cobros, solo en la agenda privada */
  if (Object.keys(agenda.pagoCanchas || {}).length) priv.pagoCanchas = copiaProfunda(agenda.pagoCanchas);
  /* ganancias (1.5.0, C4): "Pagado al ayudante" (por mes y ayudante) y "Comisión pagada" (por mes); también privadas */
  if (Object.keys(agenda.pagoAyudante || {}).length) priv.pagoAyudante = copiaProfunda(agenda.pagoAyudante);
  if (Object.keys(agenda.pagoComision || {}).length) priv.pagoComision = copiaProfunda(agenda.pagoComision);
  lote.set(doc(baseDatos, 'agendas', id), priv);
  lote.set(doc(baseDatos, 'publico', id), copiaProfunda(copiaPublica(priv)));
}
/* el teléfono y la membresía van solo en la ficha privada (alumnos), nunca en alumnosPub; si no vienen, se conserva lo
   que había (así Completar, Separar apellidos, Importar, etc. no los borran) */
export function escribirAlumno(lote, id, datos) {
  const apellido = String(datos.apellido || '').trim();
  lote.set(doc(baseDatos, 'alumnos', id), {
    nombre: datos.nombre,
    apellido: apellido,
    cat: datos.cat || '',
    genero: datos.genero || '',
    obj: datos.obj || '',
    telefono: String(datos.telefono ?? estado.alumnos[id]?.telefono ?? '').trim(),
    membresias: datos.membresias ?? estado.alumnos[id]?.membresias ?? []
  });
  lote.set(doc(baseDatos, 'alumnosPub', id), {
    nombre: datos.nombre,
    apellido: apellido,
    obj: datos.obj || '',
    nv: valorDeAlumno(datos)
  });
}
/* Guarda un batch: fn recibe el batch (b) y le agrega escrituras (b.set / b.delete); ok = cartel de éxito */
export async function guardarLote(escribir, mensajeOk) {
  if (!baseDatos) {
    avisar('La app no está conectada a la base de datos');
    throw 0;
  }
  const lote = writeBatch(baseDatos);
  escribir(lote);
  try {
    await lote.commit();
    if (mensajeOk) avisar(mensajeOk);
  } catch (e) {
    avisar(textoDeError(e));
    throw e;
  }
}
/* guarda la agenda de un instructor (más su copia pública sin nombres) */
export const guardarAgenda = (id, agenda, mensajeOk) => guardarLote(b => escribirAgenda(b, id, agenda), mensajeOk);
/* Guarda privado/main (los % y los costos de cancha). Solo el Editor puede (lo dicen las reglas de Firebase). */
export const guardarPrivado = datos =>
  guardarLote(b => b.set(doc(baseDatos, 'privado', 'main'), copiaProfunda(datos)), 'Ajustes guardados');
/* Guarda config/main (academia, sedes, cancelaciones…). Lo que pasa después en pantalla lo decide quien llama. */
export const guardarConfig = config =>
  guardarLote(b => b.set(doc(baseDatos, 'config', 'main'), copiaProfunda(config)), 'Ajustes guardados');
