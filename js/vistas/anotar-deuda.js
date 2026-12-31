/* Ventana "Anotar deuda" (2.0 · C6): otra puerta a la casilla "Adeuda" de cada clase del detalle de Cobros.
   Qué hace: pregunta "¿Quién quedó debiendo?" (buscador de alumnos); al elegir uno muestra "Lo que debe" (las
   clases
   marcadas) y "Clases recientes" del mes con su monto. Tocar una clase la marca o la desmarca: no guarda nada propio,
   llama a alternarAdeudaClase de js/vistas/cobros.js, así que escribe exactamente lo mismo que la casilla de siempre.
   Qué exporta: abrirAnotarDeuda(clave) (clave 'idInstructor|idAlumno' para abrirla con el alumno ya elegido, o
   vacío),
   cerrarAnotarDeuda, buscarDeuda(texto), elegirAlumnoDeuda(clave), cambiarAlumnoDeuda, marcarLineaDeuda(clave de
   clase), marcarMesDeDeuda(clave de fila),
   refrescarAnotarDeuda (la llama index.html cuando llegan datos nuevos, para que la ventana se actualice sola).
   Usa: js/estado.js, js/util.js, js/reglas.js (puedeEditar, mesDe), js/cobros.js (cobrosDelMes, solo se lee),
   js/vistas/cobros.js (alternarAdeudaClase, mesVisible, sinConexion), js/iconos.js, js/comunes.js.
   Quién la llama: index.html (la tabla "acciones": deuAbrir, deuCerrar, deuElegir, deuOtro, deuLinea), el menú + de
   js/navegacion.js y el botón "Anotar deuda" de la ficha del alumno (js/vistas/ficha-alumno.js).
   ¿Dónde cambio…? los textos de la ventana → buscadorHtml y alumnoHtml; qué clases se ofrecen → lineasDeDeuda;
   quién puede aparecer en la lista → filasQueSePuedenMarcar. */
import { $, escaparHtml, fechaConDia, formatearPrecio, normalizarTexto } from '../util.js?v=2.2.0';
import { estado } from '../estado.js?v=2.2.0';
import { mesDe, puedeEditar, sedePorId } from '../reglas.js?v=2.2.0';
import { cobrosDelMes } from '../cobros.js?v=2.2.0';
import { icono } from '../iconos.js?v=2.2.0';
import { HOY, listaInstructores, nombreCompleto, nombreDeInstructor } from '../comunes.js?v=2.2.0';
import { alternarAdeuda, alternarAdeudaClase, mesVisible, nombreLargoDeMes, sinConexion } from './cobros.js?v=2.2.0';

/* lo que se está haciendo en la ventana: el alumno elegido ('idInstructor|idAlumno') y lo escrito en el buscador */
let eleccion = '';
let busqueda = '';
const MINIMO_DE_LETRAS = 2;
const MAXIMO_DE_RESULTADOS = 8;
const TILDE =
  '<svg width="13" height="13" viewBox="0 0 24 24" aria-hidden="true"><path d="M5.5 12.5 L10 17 L18.5 7.5" ' +
  'fill="none" stroke="currentColor" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round"/></svg>';

/* la ventana (se crea una vez, fuera de #main) */
function ventana() {
  let dialogo = $('#deuDlg');
  if (dialogo) return dialogo;
  dialogo = document.createElement('dialog');
  dialogo.id = 'deuDlg';
  dialogo.className = 'alu-ventana deu-ventana';
  dialogo.setAttribute('aria-labelledby', 'deuT');
  dialogo.addEventListener('cancel', e => {
    e.preventDefault();
    cerrarAnotarDeuda();
  });
  document.body.appendChild(dialogo);
  return dialogo;
}
/* las filas del mes de los alumnos cuyas deudas puede marcar el usuario: todos los instructores (Editor) o el propio */
function filasQueSePuedenMarcar() {
  return listaInstructores()
    .filter(([id]) => puedeEditar(id))
    .flatMap(([id]) => cobrosDelMes(mesVisible(), id, HOY))
    .filter(fila => !fila.sinFicha);
}
/* clave de una fila ('idInstructor|idAlumno') */
const claveDeFila = fila => fila.idInstructor + '|' + fila.idAlumno;
/* la fila elegida (o null si ya no existe) */
const filaElegida = () =>
  eleccion ? filasQueSePuedenMarcar().find(fila => claveDeFila(fila) === eleccion) || null : null;
/* las clases del mes de esa fila: las marcadas ("Lo que debe") y las otras de hasta hoy ("Clases recientes", las más
   nuevas primero) */
function lineasDeDeuda(fila) {
  const marcadas = fila.lineas.filter(linea => linea.marcada),
    recientes = fila.lineas
      .filter(linea => !linea.marcada && linea.marcable)
      .sort((a, b) => b.fecha.localeCompare(a.fecha))
      .slice(0, 10);
  return { marcadas, recientes };
}
/* el turno de una clase en texto corto: 'mar 15/12 18:00' */
function textoDeLinea(fila, linea) {
  const clase = estado.agendas[fila.idInstructor]?.clases?.[linea.idClase],
    sede = clase && sedePorId(clase.sede) ? ', ' + sedePorId(clase.sede).nombre : '';
  return `${fechaConDia(linea.fecha)}${clase ? ' ' + clase.hora : ''}${sede}`;
}
/* una clase tocable: casilla + cuándo + cuánto */
function lineaHtml(fila, linea, apagada) {
  const clave = `${claveDeFila(fila)}|${linea.claveDeClase}`;
  return `<li><button type="button" class="deu-linea${linea.marcada ? ' on' : ''}" role="checkbox"
  aria-checked="${!!linea.marcada}" data-a="deuLinea" data-k="${escaparHtml(clave)}"${apagada ? ' disabled' : ''}><span
  class="casilla${linea.marcada ? ' on' : ''}">${TILDE}</span><span class="deu-linea-t"><b>${escaparHtml(
    textoDeLinea(fila, linea)
  )}</b><small>${escaparHtml(linea.concepto || '')}</small></span><span class="deu-linea-m">${
    linea.sinPrecio ? `${icono('alerta', 16)} sin precio` : formatearPrecio(linea.importe)
  }</span></button></li>`;
}
/* la fila "Membresía de diciembre" (solo miembros): es la casilla "Adeuda" del mes, la de la tabla de Cobros */
function filaDelMesHtml(fila, apagada) {
  const marcada = !!fila.adeuda,
    importe = fila.cuota ? fila.cuota.total : fila.total;
  return `<li><button type="button" class="deu-linea${marcada ? ' on' : ''}" role="checkbox" aria-checked="${marcada}"
  data-a="deuMes" data-k="${escaparHtml(claveDeFila(fila))}"${apagada ? ' disabled' : ''}><span
  class="casilla${marcada ? ' on' : ''}">${TILDE}</span><span class="deu-linea-t"><b>Membresía de ${escaparHtml(
    nombreLargoDeMes(mesVisible())
  )}</b><small>${marcada ? 'Todo el mes figura adeudado' : 'El mes entero'}</small></span><span
  class="deu-linea-m">${formatearPrecio(importe)}</span></button></li>`;
}
/* el paso 1: el buscador y, mientras se escribe, los alumnos que coinciden */
function buscadorHtml() {
  const palabras = normalizarTexto(busqueda).split(' ').filter(Boolean),
    escribio = normalizarTexto(busqueda).length >= MINIMO_DE_LETRAS,
    varios = listaInstructores().filter(([id]) => puedeEditar(id)).length > 1,
    resultados = escribio
      ? filasQueSePuedenMarcar()
          .filter(fila =>
            palabras.every(palabra => normalizarTexto(nombreCompleto(estado.alumnos[fila.idAlumno])).includes(palabra))
          )
          .sort((a, b) =>
            nombreCompleto(estado.alumnos[a.idAlumno]).localeCompare(nombreCompleto(estado.alumnos[b.idAlumno]))
          )
      : [],
    lista = resultados
      .slice(0, MAXIMO_DE_RESULTADOS)
      .map(
        fila =>
          `<li><button type="button" class="deu-alumno" data-a="deuElegir" data-k="${escaparHtml(
            claveDeFila(fila)
          )}"><b>${escaparHtml(nombreCompleto(estado.alumnos[fila.idAlumno]))}</b>${
            varios ? `<small>con ${escaparHtml(nombreDeInstructor(fila.idInstructor))}</small>` : ''
          }</button></li>`
      )
      .join('');
  return `<p class="deu-pregunta">¿Quién quedó debiendo?</p><label class="deu-buscar">Buscar<input id="deuQ"
  type="search"
  value="${escaparHtml(busqueda)}" placeholder="Nombre o apellido" autocomplete="off"></label><ul class="deu-lista"
  id="deuLista">${
    lista ||
    `<li class="deu-vacio">${
      escribio ? 'Ningún alumno coincide.' : 'Escribí al menos ' + MINIMO_DE_LETRAS + ' letras del nombre.'
    }</li>`
  }</ul>${
    resultados.length > MAXIMO_DE_RESULTADOS
      ? `<p class="ayuda">Hay ${resultados.length} coincidencias: escribí más letras.</p>`
      : ''
  }`;
}
/* el paso 2: el alumno elegido, lo que debe y las clases recientes */
function alumnoHtml(fila) {
  const { marcadas, recientes } = lineasDeDeuda(fila),
    futuro = mesVisible() > mesDe(HOY),
    apagadaMes = sinConexion() || futuro,
    apagada = sinConexion() || fila.adeuda,
    conMes = fila.esMiembro && !fila.pasoAPorClase,
    debeMes = conMes && fila.adeuda,
    cuantas = marcadas.length + (debeMes ? 1 : 0),
    total = debeMes ? fila.debe : marcadas.reduce((suma, linea) => suma + linea.importe, 0),
    nombre = nombreCompleto(estado.alumnos[fila.idAlumno]),
    items = [
      ...(debeMes ? [filaDelMesHtml(fila, apagadaMes)] : []),
      ...marcadas.map(linea => lineaHtml(fila, linea, apagada))
    ],
    otras = [
      ...(conMes && !fila.adeuda ? [filaDelMesHtml(fila, apagadaMes)] : []),
      ...recientes.map(linea => lineaHtml(fila, linea, apagada))
    ];
  const inicial = escaparHtml(nombre.charAt(0).toUpperCase());
  return `<div class="deu-quien"><span class="avatar" aria-hidden="true">${inicial}</span><span><b>${escaparHtml(
    nombre
  )}</b><small>${escaparHtml(nombreLargoDeMes(mesVisible()))}, con ${escaparHtml(
    nombreDeInstructor(fila.idInstructor)
  )}</small></span><button type="button" class="txt" data-a="deuOtro">Cambiar</button></div><h3>Lo que debe</h3>${
    items.length
      ? `<ul class="deu-lineas" id="deuMarcadas">${items.join('')}</ul>`
      : '<p class="deu-vacio" id="deuMarcadas">Está al día.</p>'
  }<h3>${conMes ? 'Para marcar' : 'Clases recientes'}</h3>${
    otras.length
      ? `<ul class="deu-lineas" id="deuRecientes">${otras.join('')}</ul>`
      : '<p class="deu-vacio" id="deuRecientes">No hay clases para marcar en este mes.</p>'
  }<p class="ayuda">Marcá lo que quedó debiendo. Lo demás se toma como pago.</p>${
    sinConexion()
      ? `<p class="aviso-dup" role="status">${icono('aviso', 20)}<span>Sin conexión: conectate para anotar.</span></p>`
      : ''
  }<div class="deu-pie"><b id="deuTotal">${
    cuantas ? 'Debe ' + formatearPrecio(total) : 'Está al día'
  }</b><button type="button" class="pri" data-a="deuCerrar">Listo</button></div>`;
}
/* dibuja lo que corresponde al paso en que está la ventana */
function dibujarVentana() {
  const dialogo = ventana(),
    fila = filaElegida();
  if (eleccion && !fila) eleccion = '';
  dialogo.innerHTML = `<div class="alu-form deu-form"><header class="alu-fh"><div><span class="k">Cobros</span><h2
  id="deuT">Anotar deuda</h2></div><button type="button" class="ic cerrar-plano" data-a="deuCerrar"
  aria-label="Cerrar">${icono(
    'quitar',
    22
  )}</button></header><div id="deuCuerpo">${fila ? alumnoHtml(fila) : buscadorHtml()}</div></div>`;
}
/* abre la ventana; con una clave 'idInstructor|idAlumno' ya viene con ese alumno elegido */
export function abrirAnotarDeuda(clave = '') {
  eleccion = clave;
  busqueda = '';
  dibujarVentana();
  const dialogo = ventana();
  if (!dialogo.open) dialogo.showModal();
  ($('#deuQ') || dialogo.querySelector('button'))?.focus();
}
/* cierra la ventana */
export function cerrarAnotarDeuda() {
  const dialogo = $('#deuDlg');
  if (dialogo?.open) dialogo.close();
  eleccion = '';
  busqueda = '';
}
/* lo que se escribe en el buscador: solo se rehace la lista, para no perder el foco */
export function buscarDeuda(texto) {
  busqueda = texto;
  const cuerpo = $('#deuCuerpo');
  if (!cuerpo || eleccion) return;
  const foco = $('#deuQ'),
    inicio = foco?.selectionStart;
  cuerpo.innerHTML = buscadorHtml();
  const nuevo = $('#deuQ');
  nuevo?.focus();
  if (nuevo && inicio != null) nuevo.setSelectionRange(inicio, inicio);
}
/* elige un alumno de la lista */
export function elegirAlumnoDeuda(clave) {
  eleccion = clave;
  dibujarVentana();
  $('#deuDlg button.pri')?.focus();
}
/* vuelve al buscador */
export function cambiarAlumnoDeuda() {
  eleccion = '';
  busqueda = '';
  dibujarVentana();
  $('#deuQ')?.focus();
}
/* tocar una clase: la marca o la desmarca con la misma función que la casilla "Adeuda" del detalle */
export function marcarLineaDeuda(clave) {
  if (sinConexion()) return;
  alternarAdeudaClase(clave);
  refrescarAnotarDeuda();
}
/* tocar "Membresía de…": pone o saca la marca "Adeuda" del mes, igual que la casilla de la tabla de Cobros */
export function marcarMesDeDeuda(clave) {
  if (sinConexion()) return;
  alternarAdeuda(clave);
  refrescarAnotarDeuda();
}
/* vuelve a dibujar la ventana si está abierta (llegaron datos nuevos o cambió la conexión) */
export function refrescarAnotarDeuda() {
  const dialogo = $('#deuDlg');
  if (!dialogo?.open || !eleccion) return;
  const enfocada = document.activeElement?.dataset?.k;
  dibujarVentana();
  if (enfocada) dialogo.querySelector(`[data-k="${CSS.escape(enfocada)}"]`)?.focus();
}
window.addEventListener('online', refrescarAnotarDeuda);
window.addEventListener('offline', refrescarAnotarDeuda);
