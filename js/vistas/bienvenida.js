/* Vista Bienvenida (etapa 5a): la ventana de entrada ("Soy alumno / Soy instructor"), la búsqueda de nombre del alumno
   y el login con Google.
   Qué exporta: dibujarBienvenida (dibuja el paso actual), abrirBienvenida, cerrarBienvenida, iniciarBienvenida (conecta
   los clics), bienvenidaAbierta y refrescarBusqueda.
   Usa: js/estado.js (estado, almacenLocal, CLAVE_ALUMNO_LOCAL), js/util.js, js/firebase.js (ingresar) y js/comunes.js
   (mostrarAviso, nombreCompleto, compararAlumnos).
   Lo llama: index.html (main). Para volver a dibujar la app recibe dibujar como parámetro (así no se importan en
   círculo). */
import { $, escaparHtml, normalizarTexto } from '../util.js?v=1.3.0';
import { estado, almacenLocal, CLAVE_ALUMNO_LOCAL } from '../estado.js?v=1.3.0';
import { ingresar } from '../firebase.js?v=1.3.0';
import { mostrarAviso, nombreCompleto, compararAlumnos } from '../comunes.js?v=1.3.0';

const dialogoBienvenida = $('#wel');
let pasoBienvenida = { step: 'rol' };

/* ---------- Bienvenida (sin sesión) ---------- */
export function abrirBienvenida(step) {
  pasoBienvenida.step = step || 'rol';
  dibujarBienvenida();
  try {
    dialogoBienvenida.showModal();
  } catch (e) {
    dialogoBienvenida.setAttribute('open', '');
  }
}
/* cierra el diálogo de bienvenida */
export function cerrarBienvenida() {
  try {
    dialogoBienvenida.close();
  } catch (e) {
    dialogoBienvenida.removeAttribute('open');
  }
}
/* dibuja el paso actual de la bienvenida: elegir rol, buscar el nombre del alumno o ingresar como instructor */
export function dibujarBienvenida() {
  const cuadro = $('#wb');
  if (pasoBienvenida.step === 'rol') {
    cuadro.innerHTML =
      `<h2 id="welT">¡Hola! ¿Cómo querés entrar?</h2><div class="choice">
    <button type="button" data-w="alumno"><b>Soy alumno</b><span>Mirá tus horarios y los lugares ` +
      `disponibles</span></button>
    <button type="button" data-w="inst"><b>Soy instructor</b><span>Ingresá con tu cuenta de Google para manejar tus ` +
      `clases</span></button></div>`;
  } else {
    cuadro.innerHTML =
      `<h2 id="welT">Buscá tu nombre</h2><p class="muted">Si ya te anotaron en alguna clase, escribí tu ` +
      `nombre y elegilo de la lista.</p>
    <label>Nombre y apellido<input id="wq" autocomplete="off" placeholder="Escribí al menos 3 letras"></label>
    <div class="res" id="wr" aria-live="polite"></div>
    <button type="button" class="ghost" data-w="nuevo">Nunca agendé una clase</button>
    <p><button type="button" class="linkb" data-w="volver">← Volver</button></p>`;
    rellenarBusqueda();
    setTimeout(() => $('#wq')?.focus(), 30);
  }
}
/* muestra los alumnos que coinciden con lo escrito (desde 3 letras) para elegir el propio */
function rellenarBusqueda() {
  const resultados = $('#wr');
  if (!resultados) return;
  const busqueda = normalizarTexto($('#wq')?.value);
  if (!estado.datosListos) {
    resultados.innerHTML = '<p class="muted">Cargando nombres…</p>';
    return;
  }
  if (busqueda.length < 3) {
    resultados.innerHTML = '';
    return;
  }
  const words = busqueda.split(' ');
  const hits = Object.entries(estado.alumnosPublicos)
    .filter(([, a]) => {
      const nombre = normalizarTexto(nombreCompleto(a));
      return words.every(w => nombre.includes(w));
    })
    .sort((a, b) => compararAlumnos(a[1], b[1]))
    .slice(0, 8);
  resultados.innerHTML = hits.length
    ? hits
        .map(
          ([id, a]) =>
            `<button type="button" data-w="pick"
            data-id="${escaparHtml(id)}">${escaparHtml(nombreCompleto(a))}</button>`
        )
        .join('')
    : '<p class="muted">No encontramos ese nombre. Revisá cómo lo escribiste o elegí "Nunca agendé una clase".</p>';
}
/* iniciarBienvenida: conecta los clics de la ventana. main (index.html) le pasa dibujar para no importarlo en círculo.
 */
export function iniciarBienvenida({ dibujar }) {
  dialogoBienvenida.addEventListener('click', e => {
    const boton = e.target.closest('[data-w]');
    if (!boton) return;
    const eleccion = boton.dataset.w;
    if (eleccion === 'alumno') abrirBienvenida('buscar');
    else if (eleccion === 'volver') abrirBienvenida('rol');
    else if (eleccion === 'inst') {
      cerrarBienvenida();
      iniciarSesion();
    } else if (eleccion === 'nuevo') {
      estado.alumnoActual = 'nuevo';
      almacenLocal.set(CLAVE_ALUMNO_LOCAL, 'nuevo');
      cerrarBienvenida();
      estado.pestana = 'disponibles';
      location.hash = 'disponibles';
      dibujar();
    } else if (eleccion === 'pick') {
      estado.alumnoActual = boton.dataset.id;
      almacenLocal.set(CLAVE_ALUMNO_LOCAL, estado.alumnoActual);
      cerrarBienvenida();
      estado.pestana = 'mis';
      location.hash = 'mis';
      dibujar();
    }
  });
  dialogoBienvenida.addEventListener('input', e => {
    if (e.target.id === 'wq') rellenarBusqueda();
  });
}
/* iniciarSesion: abre la ventana de Google; si falla, avisa con un cartel */
function iniciarSesion() {
  ingresar().catch(e => {
    if (e?.code !== 'auth/popup-closed-by-user' && e?.code !== 'auth/cancelled-popup-request')
      mostrarAviso(
        e?.code === 'auth/unauthorized-domain'
          ? 'Este dominio no está autorizado en Firebase (ver LEEME.md)'
          : 'No se pudo ingresar. Si el navegador bloqueó la ventana, permitila y probá de nuevo.'
      );
  });
}
/* Para main: ¿está abierta la ventana? y "si está buscando nombre, actualizá la lista" (cuando llegan datos nuevos) */
export const bienvenidaAbierta = () => dialogoBienvenida.open;
/* si la búsqueda está abierta, la actualiza (por si llegaron datos nuevos) */
export function refrescarBusqueda() {
  if (dialogoBienvenida.open && pasoBienvenida.step === 'buscar') rellenarBusqueda();
}
