/* ============================================================================
   js/vistas/bienvenida.js — La pantalla de bienvenida y acceso de Padel Gen 2.0 (C2, ficha 5.1 del lienzo).

   Qué hace: es la primera pantalla que ve quien no entró todavía. Muestra la pelota de la academia (con sus iniciales),
   deja elegir "Soy alumno" o "Soy del equipo", busca al alumno por nombre, entra con Google y avisa cuando un correo
   no tiene permiso. También es la "pantalla de carga" de cada apertura de la app: la pelota cae mientras llegan los
   datos y, si la persona ya había entrado, se va sola hacia la app.
   Pasos (se cambian con abrirBienvenida):
     'cargando'     solo la pelota (mientras llegan la sesión y los datos). 'rol' es el nombre viejo de 'entrada'.
     'entrada'      nombre de la academia + "Soy alumno" / "Soy del equipo" + "con Padel Gen".
     'equipo'       "Entrar con Google" para instructores y administración.
     'buscar'       el alumno busca su nombre (3+ letras, por comienzo de palabra) y ve los días de sus turnos.
     'sin-permiso'  alguien entró con Google pero su correo no es del equipo.
   Qué exporta: abrirBienvenida(paso, { desdeApp }), cerrarBienvenida({ salida }), bienvenidaAbierta(), terminarCarga()
     (la llama index.html cuando llegan los datos), refrescarBusqueda() (actualiza la búsqueda, las iniciales y el
     ícono de la pestaña cuando cambian los datos), iniciarBienvenida({ dibujar }) y dibujarBienvenida().
   Usa: js/estado.js, js/util.js, js/iconos.js, js/firebase.js (ingresar, salir) y js/comunes.js (nombres, iniciales,
   turnos de un alumno, WhatsApp). Los estilos están en css/estilos.css, sección "Bienvenida".
   Lo llaman: index.html (arranque, sesión y datos) y js/navegacion.js (menú del perfil del alumno).

   ¿Dónde cambio…? (ver también notas/ARQUITECTURA.md, "Bienvenida (2.0)")
     un texto de la entrada ........ las funciones htmlEntrada / htmlEquipo / htmlBuscar / htmlSinPermiso de más abajo
     la duración de la pelota ....... DURACION en este archivo y los keyframes "Bienvenida" de css/estilos.css
     cuándo va completa o corta ..... elegirModo()
     cómo busca el alumno ........... rellenarBusqueda() y coincide()
     el diseño (colores, medidas) ... la sección "Bienvenida" de css/estilos.css (clases que empiezan con bv-)
   ============================================================================ */
import { $, escaparHtml, normalizarTexto, formatearFecha } from '../util.js?v=2.3.0';
import {
  estado,
  almacenLocal,
  CLAVE_ALUMNO_LOCAL,
  CLAVE_PELOTA_VISTA,
  CLAVE_EQUIPO_ADENTRO
} from '../estado.js?v=2.3.0';
import { icono } from '../iconos.js?v=2.3.0';
import { ingresar, salir } from '../firebase.js?v=2.3.0';
import {
  mostrarAviso,
  nombreCompleto,
  compararAlumnos,
  inicialesDe,
  turnosFijosDeAlumno,
  textoDiasDeTurnos,
  urlWhatsAppInstructor
} from '../comunes.js?v=2.3.0';

const dialogoBienvenida = $('#wel');
/* a los cuánto de abrir, sin datos, se entra igual a la app con el esqueleto (solo si el navegador ya lo conoce) */
const ESPERA_MAXIMA = 3000;
let entroSinDatos = false;

/* cuánto dura cada animación, en milisegundos (los keyframes y las demoras están en css/estilos.css) */
const DURACION = {
  completa: { bola: 2200, intro: 2700, contenido: 1920 }, // cae, pica, aparecen las iniciales y entran los botones
  corta: { bola: 400, intro: 700, contenido: 180 }, // la pelota aparece de golpe y entran los botones
  salida: 780, // la pelota vuela hasta el ícono de la academia (compu) o del perfil (celular)
  salidaCorta: 480 // lo mismo, pero más rápido cuando la pelota no hizo la caída completa (× 0,62)
};
const PASOS = ['cargando', 'entrada', 'equipo', 'buscar', 'sin-permiso'];
const NOMBRES_VIEJOS = { rol: 'entrada' };
const MENSAJE_WHATSAPP = 'Hola, quiero ver mis clases en la app y no encuentro mi nombre.';

let paso = null; // paso que se ve ahora (null = cerrada)
let desdeApp = false; // abierta desde el menú de la app: "Volver" y Esc cierran y vuelven a la app
let intro = { modo: 'sinmov', t0: 0, bolaLista: true }; // cómo arrancó la pelota y si ya terminó de caer
let temporizadores = [];
let pendiente = null; // qué hacer cuando la pelota termine de caer (por ejemplo, irse hacia la app)
let entrando = false; // la ventana de Google está abierta
let consulta = ''; // lo escrito en el buscador (sobrevive a volver a dibujar)

/* el contenedor de toda la pantalla de bienvenida */
const marco = () => $('#bv');
/* ¿la persona pidió reducir el movimiento en su aparato? */
const reducirMovimiento = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
/* programa algo para más tarde y lo anota para poder cancelarlo */
const demora = (funcion, ms) => temporizadores.push(setTimeout(funcion, ms));
/* cancela todo lo que estaba programado */
const limpiarTemporizadores = () => {
  temporizadores.forEach(clearTimeout);
  temporizadores = [];
};

/* ---------- Cómo arranca la pelota ---------- */
/* 'sinmov' = sin animaciones (reducir movimiento), 'quieta' = aparece sin caer (abierta desde la app), 'corta' = la
   pelota aparece de golpe (ya entró, o ya cayó hoy) y 'completa' = cae y pica (primera vez del día) */
function elegirModo({ yaEntro, delMenu }) {
  if (reducirMovimiento()) return 'sinmov';
  if (delMenu) return 'quieta';
  if (yaEntro) return 'corta';
  return almacenLocal.get(CLAVE_PELOTA_VISTA) === formatearFecha(new Date()) ? 'corta' : 'completa';
}
/* arranca la animación de la pelota; el contenido (botones, textos) entra después con la clase fu */
function iniciarIntro(modo) {
  const caja = marco();
  limpiarTemporizadores();
  pendiente = null;
  intro = { modo, t0: 0, bolaLista: false };
  $('#bvIni').style.removeProperty('--ini-d');
  if (modo === 'sinmov' || modo === 'quieta') {
    caja.className = 'bv ' + (modo === 'sinmov' ? 'sinmov' : 'still');
    intro.bolaLista = true;
    return;
  }
  if (modo === 'completa') almacenLocal.set(CLAVE_PELOTA_VISTA, formatearFecha(new Date()));
  const tiempos = DURACION[modo];
  caja.className = 'bv wait5 bloq'; // todo dibujado e invisible antes de soltar la pelota
  demora(() => {
    caja.classList.remove('wait5');
    caja.classList.add(modo === 'completa' ? 'full' : 'quick');
    intro.t0 = performance.now();
  }, 60);
  demora(alPicar, 60 + tiempos.bola);
  demora(quedarQuieta, 60 + tiempos.intro);
}
/* La pelota que el HTML ya puso en pantalla (ver el <script> chico de index.html) sigue desde donde va: no se vuelve a
   armar ni arranca dos veces. Además programa la entrada a la app con el esqueleto si los datos tardan. */
function tomarPelota() {
  const caja = marco(),
    modo = caja.dataset.arranque,
    inicio = window.padelArranque || performance.now(),
    pasado = performance.now() - inicio,
    falta = ms => Math.max(0, ms - pasado);
  delete caja.dataset.arranque;
  limpiarTemporizadores();
  pendiente = null;
  intro = { modo, t0: inicio, bolaLista: modo === 'sinmov' };
  if (modo !== 'sinmov') {
    if (modo === 'completa') almacenLocal.set(CLAVE_PELOTA_VISTA, formatearFecha(new Date()));
    const tiempos = DURACION[modo];
    caja.classList.add('bloq');
    demora(alPicar, falta(tiempos.bola));
    demora(quedarQuieta, falta(tiempos.intro));
  }
  demora(entrarSinDatos, falta(ESPERA_MAXIMA));
}
/* a los 3 segundos sin datos: si el navegador recuerda al equipo o a un alumno, entra a la app (se ve el esqueleto) */
function entrarSinDatos() {
  const conocido = !!estado.alumnoActual || almacenLocal.get(CLAVE_EQUIPO_ADENTRO) === '1';
  if (paso !== 'cargando' || estado.datosListos || desdeApp || !conocido) return;
  entroSinDatos = true;
  cerrarBienvenida({ salida: true });
}
/* la pelota terminó de caer: si había algo esperando (irse a la app), se hace ahora */
function alPicar() {
  const caja = marco();
  intro.bolaLista = true;
  caja.classList.remove('bloq');
  if (pendiente) {
    const accion = pendiente;
    pendiente = null;
    accion();
  } else if (paso === 'cargando') caja.classList.add('respira'); // sigue esperando los datos
}
/* terminó la animación de entrada: los pasos siguientes entran con la animación suave de 340 ms */
function quedarQuieta() {
  marco().classList.remove('full', 'quick');
  marco().classList.add('still');
}
/* demora (ms) que le falta a un elemento nuevo para entrar, según cuánto lleva la animación de la pelota */
function demoraDeContenido() {
  if (intro.modo !== 'completa' && intro.modo !== 'corta') return 0;
  if (!intro.t0) return DURACION[intro.modo].contenido;
  return Math.max(0, DURACION[intro.modo].contenido - (performance.now() - intro.t0));
}

/* ---------- Abrir y cerrar ---------- */
/* abre la bienvenida (o cambia de paso si ya está abierta). opciones.desdeApp: se abrió desde el menú de la app. */
export function abrirBienvenida(pedido, opciones = {}) {
  const nuevo = NOMBRES_VIEJOS[pedido] || pedido || 'entrada';
  /* la primera vez la ventana ya viene abierta desde el HTML: se la vuelve a abrir como modal, sin reiniciar nada */
  const precargada = !!marco().dataset.arranque;
  if (precargada) dialogoBienvenida.removeAttribute('open');
  const ya = dialogoBienvenida.open;
  paso = PASOS.includes(nuevo) ? nuevo : 'entrada';
  if (ya && marco().classList.contains('saliendo')) cancelarSalida();
  if (!ya) {
    desdeApp = !!opciones.desdeApp;
    /* "ya entró": un alumno recordado o un navegador donde el equipo ya había entrado */
    const yaEntro =
      paso === 'cargando' && (!!estado.alumnoActual || almacenLocal.get(CLAVE_EQUIPO_ADENTRO) === '1');
    try {
      dialogoBienvenida.showModal();
    } catch (e) {
      dialogoBienvenida.setAttribute('open', '');
    }
    if (precargada) tomarPelota();
    else iniciarIntro(elegirModo({ yaEntro, delMenu: desdeApp }));
    dibujarBienvenida();
  } else {
    if (opciones.desdeApp !== undefined) desdeApp = !!opciones.desdeApp;
    entrando = false;
    dibujarBienvenida();
  }
}
/* cierra la bienvenida. Con salida: la pelota vuela hasta el ícono de la academia (compu) o del perfil (celular)
   mientras la pantalla se desvanece, y recién después se cierra la ventana. */
export function cerrarBienvenida({ salida = false } = {}) {
  if (!dialogoBienvenida.open) return;
  if (salida && intro.modo !== 'sinmov') {
    const ms = intro.modo === 'completa' ? DURACION.salida : DURACION.salidaCorta;
    marco().classList.add('saliendo');
    marco().classList.remove('respira');
    volarPelota(ms);
    demora(cerrarYa, ms);
  } else cerrarYa();
}
/* el ícono al que llega la pelota: el logo de la barra (compu) o el avatar del perfil (celular); null si no se ve */
function destinoDeLaPelota() {
  const esCompu = matchMedia('(min-width: 900px)').matches;
  const elemento = document.querySelector(esCompu ? '#barra .barra-marca .logo' : '.enc-perfil');
  return elemento && elemento.getClientRects().length ? { elemento, esCompu } : null;
}
let vuelos = []; // animaciones de la salida en curso (para cancelarlas si se vuelve a abrir)
/* anima la pelota hasta el ícono de destino: X y Y con curvas distintas, baja 8 px y crece a 1,05 antes de achicarse.
   Si no hay destino a la vista, solo se achica y se desvanece. */
function volarPelota(ms) {
  const bola = $('.bv-bola'),
    lugar = $('.bv-pos'),
    ancho = $('.bv-lgw');
  const destino = destinoDeLaPelota();
  const rectBola = bola.getBoundingClientRect();
  const ida = destino ? destino.elemento.getBoundingClientRect() : null;
  const dx = ida ? ida.left + ida.width / 2 - (rectBola.left + rectBola.width / 2) : 0;
  const dy = ida ? ida.top + ida.height / 2 - (rectBola.top + rectBola.height / 2) : 0;
  const fin = ida ? Math.min(ida.width, ida.height) / bola.offsetWidth : 0.6;
  const dura = { duration: ms, fill: 'forwards' };
  const desvanece = !destino || !destino.esCompu; // en compu se funde con el ícono; en celular se desvanece al final
  vuelos = [
    ancho.animate([{ translate: '0 0' }, { translate: `${dx}px 0` }], { ...dura, easing: 'cubic-bezier(.5,0,.2,1)' }),
    lugar.animate(
      [{ translate: '0 0' }, { translate: '0 8px', offset: 0.18 }, { translate: `0 ${dy}px` }],
      { ...dura, easing: 'cubic-bezier(.65,0,.25,1)' }
    ),
    bola.animate(
      [
        { scale: 1, opacity: 1 },
        { scale: 1.05, opacity: 1, offset: 0.18 },
        { scale: fin, opacity: 1, offset: 0.78 },
        { scale: fin, opacity: desvanece ? 0 : 1 }
      ],
      { ...dura, easing: 'cubic-bezier(.65,0,.25,1)' }
    )
  ];
}
/* cierra la ventana ahora mismo y limpia el estado */
function cerrarYa() {
  limpiarTemporizadores();
  vuelos.forEach(animacion => animacion.cancel());
  vuelos = [];
  try {
    dialogoBienvenida.close();
  } catch (e) {
    dialogoBienvenida.removeAttribute('open');
  }
  alCerrar();
}
/* si se pidió volver a abrir mientras se estaba yendo, cancela la salida */
function cancelarSalida() {
  limpiarTemporizadores();
  vuelos.forEach(animacion => animacion.cancel());
  vuelos = [];
  marco().classList.remove('saliendo');
}
/* deja todo en blanco cuando la ventana ya se cerró */
function alCerrar() {
  paso = null;
  pendiente = null;
  entrando = false;
  consulta = '';
  desdeApp = false;
  marco().classList.remove('saliendo', 'respira', 'bloq');
}
/* ¿está abierta la bienvenida? */
export const bienvenidaAbierta = () => dialogoBienvenida.open;

/* Para index.html: llegaron los datos. Si no hay sesión ni alumno elegido, muestra la entrada; si ya había entrado, la
   pelota se va hacia la app. Si la bienvenida está en otro paso (por ejemplo "sin permiso") no la toca. */
export function terminarCarga() {
  actualizarMarca();
  /* se entró con el esqueleto pero resultó que no había nadie: ahora sí, la entrada */
  if (entroSinDatos && !dialogoBienvenida.open && !estado.conSesion && !estado.alumnoActual && !estado.aviso) {
    entroSinDatos = false;
    abrirBienvenida('entrada');
    return;
  }
  if (!dialogoBienvenida.open || paso !== 'cargando') return;
  if (!estado.conSesion && !estado.alumnoActual && !estado.aviso) {
    abrirBienvenida('entrada');
    return;
  }
  const irse = () => cerrarBienvenida({ salida: true });
  if (intro.bolaLista) irse();
  else pendiente = irse;
}

/* ---------- Dibujo de cada paso ---------- */
const nombreAcademia = () => estado.config.academia || 'Academia de pádel';
/* el nombre de la academia en letras grandes */
const nombreHtml = () =>
  `<div class="bv-nombre fu"><div class="bv-big">${escaparHtml(nombreAcademia())}</div></div>`;
/* el "con Padel Gen" chico de abajo */
const marcaHtml = () => '<div class="bv-marca fu" style="--d:240ms">con <b>Padel Gen</b></div>';
/* el botón "Entrar con Google" (con el círculo de la G y el relleno que sube) */
const botonGoogleHtml = () =>
  `<button type="button" class="bv-pri bv-google" data-w="equipo-google"><span class="bv-llena"></span><span
  class="bv-gc" aria-hidden="true">G</span><span class="bv-gt">Entrar con Google</span></button>`;

/* Entrada: celular = nombre al medio y botones abajo; compu = panel a la derecha con título */
function htmlEntrada() {
  return `${nombreHtml()}<div class="bv-panel"><div class="bv-pila">
    <div class="bv-cab bv-solo-compu fu"><h2 id="welT" class="bv-titulo">Entrá a la academia</h2>
    <p class="bv-p">Elegí cómo querés entrar.</p></div>
    <div class="bv-botones fu" style="--d:100ms">
    <button type="button" class="bv-pri" data-w="alumno">Soy alumno</button>
    <button type="button" class="bv-sec" data-w="inst">Soy del equipo</button></div></div></div>${marcaHtml()}`;
}
/* Equipo: Google para instructores y administración */
function htmlEquipo() {
  return `${nombreHtml()}<div class="bv-panel"><div class="bv-pila">
    <div class="bv-cab fu"><h2 id="welT" class="bv-titulo bv-solo-compu">Soy del equipo</h2>
    <p class="bv-p">Instructores y administración entran con su correo de Google.</p></div>
    <div class="bv-botones fu" style="--d:80ms">${botonGoogleHtml()}
    <button type="button" class="bv-sec" data-w="volver">Volver</button></div></div></div>${marcaHtml()}`;
}
/* Buscar: el alumno escribe su nombre; la lista se llena en rellenarBusqueda() */
function htmlBuscar() {
  return `${nombreHtml()}<div class="bv-panel"><div class="bv-pila">
    <div class="bv-cab fu"><h2 id="welT" class="bv-titulo">¿Cómo te llamás?</h2>
    <p class="bv-p bv-solo-compu">Buscá tu nombre para ver tus clases.</p></div>
    <div class="bv-cuerpo fu" style="--d:80ms"><div class="bv-fld">${icono('buscar', 20)}<input id="wq"
    autocomplete="off" aria-label="Tu nombre" placeholder="Nombre o apellido" value="${escaparHtml(consulta)}"></div>
    <p class="bv-nota" id="wn" aria-live="polite"></p>
    <div class="bv-res" id="wr" aria-live="polite"></div>
    <button type="button" class="bv-enlace" data-w="nuevo">Nunca vine: ver lugares libres</button>
    <div id="ww"></div></div>
    <div class="bv-botones fu" style="--d:120ms"><button type="button" class="bv-sec" data-w="volver">Volver</button>
    </div></div></div>${marcaHtml()}`;
}
/* Sin permiso: el correo con el que entró no es del equipo */
function htmlSinPermiso() {
  return `${nombreHtml()}<div class="bv-panel"><div class="bv-st" aria-hidden="true">${icono('alerta', 47)}</div>
    <div class="bv-pila"><div class="bv-cab bv-cab-s fu"><h2 id="welT" class="bv-titulo bv-titulo-s">Este correo no está
    habilitado</h2><span class="bv-correo">${escaparHtml(estado.correo || '')}</span>
    <p class="bv-p">Pedile al dueño que te agregue con este correo.</p></div>
    <div class="bv-botones fu" style="--d:80ms"><button type="button" class="bv-pri" data-w="otro-correo"><span
    class="bv-llena"></span><span class="bv-gt">Probar con otro correo</span></button>
    <button type="button" class="bv-sec" data-w="volver">Volver</button></div></div></div>${marcaHtml()}`;
}
const HTML_DE_PASO = {
  cargando: () => '<h2 id="welT" class="solo-lectores">Cargando</h2>',
  entrada: htmlEntrada,
  equipo: htmlEquipo,
  buscar: htmlBuscar,
  'sin-permiso': htmlSinPermiso
};

/* dibuja el paso actual dentro de #wb (la pelota y el fondo no se vuelven a dibujar: así no se repite la animación) */
export function dibujarBienvenida() {
  if (!paso) return;
  const caja = marco();
  caja.dataset.paso = paso;
  caja.style.setProperty('--base', Math.round(demoraDeContenido()) + 'ms');
  /* la pelota "respira" solo mientras espera los datos */
  caja.classList.toggle('respira', paso === 'cargando' && intro.bolaLista && intro.modo !== 'sinmov');
  $('#wb').innerHTML = HTML_DE_PASO[paso]();
  actualizarMarca();
  if (paso === 'buscar') {
    rellenarBusqueda();
    setTimeout(() => $('#wq')?.focus(), 30);
  }
}

/* ---------- La marca: iniciales de la pelota e ícono de la pestaña ---------- */
/* pone las iniciales de la academia en la pelota y en el ícono de la pestaña (cuando ya llegaron los datos) */
function actualizarMarca() {
  const bola = $('#bvIni');
  if (!bola || !estado.datosListos) return;
  const iniciales = inicialesDe(estado.config.academia);
  const contenido = iniciales ? escaparHtml(iniciales) : icono('pelota', 56);
  if (bola.dataset.contenido !== contenido) {
    bola.dataset.contenido = contenido;
    bola.innerHTML = contenido;
    bola.style.setProperty('--ini-d', Math.round(Math.max(0, demoraDeContenido() - 480)) + 'ms');
    bola.classList.add('listo');
  }
  actualizarIconoDePestana(iniciales);
  const nombre = $('.bv-nombre .bv-big');
  if (nombre) nombre.textContent = nombreAcademia(); // por si el nombre se dibujó antes de que llegara la configuración
}
/* el ícono de la pestaña: un círculo con el color de la academia y sus iniciales (se arma como SVG, sin archivo) */
function actualizarIconoDePestana(iniciales) {
  const enlace = document.querySelector('link[rel="icon"]');
  if (!enlace || !iniciales) return;
  const estilo = getComputedStyle(document.documentElement);
  const fondo = estilo.getPropertyValue('--acento').trim() || '#C1F802',
    letras = estilo.getPropertyValue('--sobre-acento').trim() || '#0E0F0C';
  const svg =
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><circle cx="32" cy="32" r="32" fill="${fondo}"/>` +
    `<text x="32" y="34" text-anchor="middle" dominant-baseline="central" font-family="Arial, sans-serif" ` +
    `font-weight="900" font-size="${iniciales.length > 1 ? 30 : 38}" fill="${letras}">` +
    `${escaparHtml(iniciales)}</text></svg>`;
  enlace.setAttribute('type', 'image/svg+xml');
  enlace.setAttribute('href', 'data:image/svg+xml,' + encodeURIComponent(svg));
}

/* ---------- Búsqueda del alumno ---------- */
/* ¿cada palabra escrita es el comienzo de una palabra del nombre? ("mar" encuentra Martín y María, no Tamara) */
function coincide(nombre, palabras) {
  const partes = normalizarTexto(nombre).split(/\s+/);
  return palabras.every(palabra => partes.some(parte => parte.startsWith(palabra)));
}
/* el botón de WhatsApp a la academia: solo si el instructor vinculado a la academia tiene teléfono */
function botonWhatsAppHtml() {
  const url = urlWhatsAppInstructor(estado.config.academiaInst, MENSAJE_WHATSAPP);
  return url
    ? `<a class="bv-sec" data-w="whatsapp" href="${escaparHtml(url)}" target="_blank" rel="noopener">Escribir por
    WhatsApp</a>`
    : '';
}
/* muestra los alumnos que coinciden con lo escrito (desde 3 letras), con los días de sus turnos fijos */
function rellenarBusqueda() {
  const lista = $('#wr'),
    nota = $('#wn'),
    whatsapp = $('#ww');
  if (!lista || !nota) return;
  consulta = $('#wq')?.value || '';
  const escrito = normalizarTexto(consulta).trim();
  lista.innerHTML = '';
  whatsapp.innerHTML = '';
  nota.textContent = '';
  if (!estado.datosListos) {
    nota.textContent = 'Cargando nombres…';
    return;
  }
  if (escrito.length < 3) {
    nota.textContent = 'Con tres letras ya te buscamos.';
    return;
  }
  const palabras = escrito.split(/\s+/);
  const claveDe = alumno => normalizarTexto(nombreCompleto(alumno));
  const coinciden = Object.entries(estado.alumnosPublicos)
    .filter(([, alumno]) => coincide(nombreCompleto(alumno), palabras))
    .sort((a, b) => compararAlumnos(a[1], b[1]));
  /* hasta 6; si hay nombres repetidos se muestran todos, para que cada uno pueda elegirse */
  const primeros = coinciden.slice(0, 6);
  const claves = new Set(primeros.map(([, alumno]) => claveDe(alumno)));
  const mostrados = coinciden.filter((par, i) => i < 6 || claves.has(claveDe(par[1])));
  if (!mostrados.length) {
    lista.innerHTML = `<p class="bv-nada"><b>No te encontramos.</b><br>Probá con tu apellido. Si seguís sin
      aparecer, escribile a la academia y te agregan.</p>`;
    whatsapp.innerHTML = botonWhatsAppHtml();
    return;
  }
  /* los días de cada uno; si dos con el mismo nombre tienen los mismos días, se suma la hora del primer turno */
  const datos = mostrados.map(([id, alumno]) => ({ id, alumno, turnos: turnosFijosDeAlumno(id) }));
  const textoSinHora = d => textoDiasDeTurnos(d.turnos);
  lista.innerHTML = datos
    .map(({ id, alumno, turnos }) => {
      const mismoNombreYDias = datos.filter(
        o => claveDe(o.alumno) === claveDe(alumno) && textoSinHora(o) === textoDiasDeTurnos(turnos)
      );
      const dias = textoDiasDeTurnos(turnos, mismoNombreYDias.length > 1 && turnos.length > 0);
      return `<button type="button" class="bv-res5" data-w="pick" data-id="${escaparHtml(id)}"><span class="bv-ini5"
      aria-hidden="true">${escaparHtml(inicialesDe(nombreCompleto(alumno)))}</span><span><b>${escaparHtml(
        nombreCompleto(alumno)
      )}</b><small>${escaparHtml(dias)}</small></span></button>`;
    })
    .join('');
}
/* si la búsqueda está abierta la actualiza, y siempre pone las iniciales y el ícono de la pestaña (cuando cambian los
   datos de la academia) */
export function refrescarBusqueda() {
  if (dialogoBienvenida.open && paso === 'buscar') rellenarBusqueda();
  actualizarMarca();
}

/* ---------- Entrar con Google ---------- */
const ESPERA_CANCELADO = 1000; // ms entre volver a la app y dar el ingreso por cancelado
let intentoGoogle = 0; // número del último intento: una respuesta vieja no pisa al intento nuevo
/* abre la ventana de Google. El botón se llena de abajo hacia arriba y dice "Entrando…" mientras está abierta. Si
   falla, vuelve a su estado y avisa qué pasó. Si se cierra la ventana a propósito, Firebase tarda unos segundos en
   avisar: por eso, cuando la app recupera el foco y pasa ~1 s sin que cambie el correo, se da por cancelado y el
   botón vuelve ya. */
function entrarConGoogle(boton, elegirCuenta) {
  if (entrando) return;
  entrando = true;
  const mio = ++intentoGoogle,
    correoAntes = estado.correo || '';
  boton.classList.add('ld');
  const texto = boton.querySelector('.bv-gt'),
    textoAntes = texto.textContent;
  texto.textContent = 'Entrando…';
  /* deja el botón como estaba, solo si este intento sigue siendo el último */
  const soltar = () => {
    if (mio !== intentoGoogle) return;
    window.removeEventListener('focus', alVolver);
    entrando = false;
    if (boton.isConnected) {
      boton.classList.remove('ld');
      texto.textContent = textoAntes;
    }
  };
  /* la app recuperó el foco: si en ~1 s no hubo ingreso, se cerró la ventana de Google */
  function alVolver() {
    demora(() => {
      if (mio === intentoGoogle && (estado.correo || '') === correoAntes) soltar();
    }, ESPERA_CANCELADO);
  }
  window.addEventListener('focus', alVolver);
  ingresar(elegirCuenta)
    .catch(e => {
      if (mio !== intentoGoogle) return;
      if (e?.code !== 'auth/popup-closed-by-user' && e?.code !== 'auth/cancelled-popup-request')
        mostrarAviso(
          e?.code === 'auth/unauthorized-domain'
            ? 'Este dominio no está autorizado en Firebase (ver LEEME.md)'
            : 'No se pudo ingresar. Si el navegador bloqueó la ventana, permitila y probá de nuevo.'
        );
    })
    .finally(soltar);
}

/* ---------- Clics y teclado ---------- */
/* iniciarBienvenida: conecta los clics de la ventana. index.html le pasa dibujar (para volver a dibujar
   la app sin importarla en círculo). */
export function iniciarBienvenida({ dibujar }) {
  dialogoBienvenida.addEventListener('click', e => {
    const boton = e.target.closest('[data-w]');
    if (!boton) return;
    const eleccion = boton.dataset.w;
    if (eleccion === 'alumno') abrirBienvenida('buscar');
    else if (eleccion === 'inst') abrirBienvenida('equipo');
    else if (eleccion === 'volver') {
      if (paso === 'sin-permiso') {
        abrirBienvenida('entrada', { desdeApp: false });
        salir().catch(() => {});
      } else if (desdeApp) cerrarBienvenida();
      else abrirBienvenida('entrada');
    } else if (eleccion === 'equipo-google') entrarConGoogle(boton, false);
    else if (eleccion === 'otro-correo') entrarConGoogle(boton, true);
    else if (eleccion === 'nuevo') {
      estado.alumnoActual = 'nuevo';
      almacenLocal.set(CLAVE_ALUMNO_LOCAL, 'nuevo');
      cerrarBienvenida({ salida: true });
      estado.pestana = 'disponibles';
      location.hash = 'disponibles';
      dibujar();
    } else if (eleccion === 'pick') {
      estado.alumnoActual = boton.dataset.id;
      almacenLocal.set(CLAVE_ALUMNO_LOCAL, estado.alumnoActual);
      cerrarBienvenida({ salida: true });
      estado.pestana = 'mis';
      location.hash = 'mis';
      dibujar();
    }
  });
  dialogoBienvenida.addEventListener('input', e => {
    if (e.target.id === 'wq') rellenarBusqueda();
  });
  /* Esc: solo cierra si se abrió desde el menú de la app (si no, la persona todavía no eligió cómo entrar) */
  dialogoBienvenida.addEventListener('cancel', e => {
    if (!desdeApp) e.preventDefault();
  });
  dialogoBienvenida.addEventListener('close', () => {
    if (!dialogoBienvenida.open) alCerrar(); // (si ya se volvió a abrir, no se pisa)
  });
}
