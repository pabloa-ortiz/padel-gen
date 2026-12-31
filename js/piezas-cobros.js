// js/piezas-cobros.js — las piezas que se repiten en las tres pestañas de Cobros (2.2.0).
// Qué hace: arma la tarjeta clara con los números ("Más números del mes"), la tarjeta "Avisos", las tarjetas de la
//   lista (nombre, monto y una sola fila de etiquetas), las iniciales de los instructores, la fila que se marca
//   (cruz roja / tilde verde) y los números que ruedan cuando cambian.
// Qué exporta: cajaHtml, alternarNumeros, avisosDeCobrosHtml, ponerAvisos, ponerRodando, etiquetaHtml,
//   etiquetaMesesHtml,
//   activarEtiquetas, tarjetaHtml, inicialesHtml, filaMarcarHtml, instructoresHtml, DIAS_PARA_ROJO.
// Qué usa: js/util.js, js/iconos.js, js/movimiento.js, js/fila-deslizable.js y js/comunes.js.
// Quién lo usa: js/vistas/cobros.js, cobros-canchas.js, cobros-ganancias.js y los modales de Cobros.
// ¿Dónde cambio…? el texto de "Más números del mes" → cajaHtml. El diseño → sección "Cobros 2.2" de css/estilos.css.
import { $, escaparHtml } from './util.js?v=2.2.0';
import { estado } from './estado.js?v=2.2.0';
import { icono } from './iconos.js?v=2.2.0';
import { desplegar, rodar, sinMovimiento } from './movimiento.js?v=2.2.0';
import { filaDeslizableHtml, activarFilas } from './fila-deslizable.js?v=2.2.0';
import { inicialesDe, listaInstructores, nombreDeInstructor } from './comunes.js?v=2.2.0';

/* ---------- la tarjeta clara con los números ---------- */
const pantallaAncha = matchMedia('(min-width: 900px)');
/* null = todavía no tocó el botón: abierta en compu, cerrada en celular. Se recuerda mientras dure la sesión */
let abiertaPorLaPersona = null;
/* ¿se ven los números? */
const cajaAbierta = () => abiertaPorLaPersona ?? pantallaAncha.matches;
/* el texto del botón que los abre o cierra */
const textoDelBoton = abierta => (abierta ? 'Menos números' : 'Más números del mes');
/* el número grande; si al tocarlo se abre algo, es un botón con la línea debajo */
const numeroHtml = (id, abre) =>
  abre
    ? `<button type="button" class="cnum-abre" data-a="${abre}" title="Ver el detalle"><span
  class="cob-gran sub-linea" id="${id}">$0</span></button>`
    : `<span class="cob-gran" id="${id}">$0</span>`;
/* la tarjeta clara: k (título chico), idNumero y idSub (lo grande y lo que va al lado), abre (la acción al
   tocar el número: entonces va subrayado),
   extra (HTML debajo, como "Anotar deuda") y numeros (las filas de "Más números del mes") */
export function cajaHtml({ id = '', k, idK = '', idNumero, idSub, abre = '', extra = '', numeros }) {
  const abierta = cajaAbierta();
  return `<section class="cnum hueso"${id ? ` id="${id}"` : ''}><div class="cnum-arriba"><span class="k"${
    idK ? ` id="${idK}"` : ''
  }>${k}</span><button type="button" class="cnum-aviso" data-a="cobAvisos" hidden></button></div>
  <div class="cnum-total"><span class="cnum-gran-caja">${numeroHtml(idNumero, abre)}</span><span
  class="cob-sub" id="${idSub}"></span></div>${extra}<div class="cnum-mas"${abierta ? '' : ' hidden'}><div
  class="cnum-filas">${numeros}</div></div><button type="button" class="cnum-tog" aria-expanded="${abierta}"
  data-a="cobNumeros"><span>${textoDelBoton(abierta)}</span>${icono('desplegar', 20)}</button></section>`;
}
/* abre o cierra los números (el botón de la tarjeta) */
export function alternarNumeros() {
  const abierta = !cajaAbierta();
  abiertaPorLaPersona = abierta;
  const boton = $('.cnum-tog');
  if (!boton) return;
  boton.setAttribute('aria-expanded', String(abierta));
  boton.querySelector('span').textContent = textoDelBoton(abierta);
  desplegar($('.cnum-mas'), abierta);
}
/* girar una tablet o achicar la ventana: si la persona no eligió, vuelve a lo que toca por el ancho */
pantallaAncha.addEventListener('change', () => {
  const caja = $('.cnum-mas');
  if (!caja || abiertaPorLaPersona !== null) return;
  caja.hidden = !pantallaAncha.matches;
  const boton = $('.cnum-tog');
  boton.setAttribute('aria-expanded', String(!caja.hidden));
  boton.querySelector('span').textContent = textoDelBoton(!caja.hidden);
});

/* ---------- avisos ---------- */
export const avisosDeCobrosHtml = () =>
  `<section class="cnum hueso cav" id="cobAviso" hidden><span class="k">Avisos</span><ul></ul></section>`;
/* `avisos`: [{ corto: '2 sin precio', largo: '2 clases sin precio, no suman al total' }]. La compu los muestra en su
   tarjeta y el celular como una etiqueta en la tarjeta clara que abre un cuadro. Sin avisos no se dibuja nada */
let avisosActuales = [];
/* los avisos que están puestos ahora */
export const avisosVigentes = () => avisosActuales;
/* pone los avisos en la tarjeta (compu) y en la etiqueta (celular) */
export function ponerAvisos(avisos) {
  avisosActuales = avisos;
  const tarjeta = $('#cobAviso'),
    etiqueta = $('.cnum-aviso');
  if (tarjeta) {
    tarjeta.hidden = !avisos.length;
    tarjeta.querySelector('ul').innerHTML = avisosListaHtml(avisos);
  }
  if (etiqueta) {
    etiqueta.hidden = !avisos.length;
    etiqueta.innerHTML = avisos.length
      ? `${icono('alerta', 16)} ${escaparHtml(avisos.length === 1 ? avisos[0].corto : avisos.length + ' avisos')}`
      : '';
  }
}
/* los renglones de los avisos */
export const avisosListaHtml = avisos =>
  avisos.map(aviso => `<li>${icono('alerta', 20)}<span>${escaparHtml(aviso.largo)}</span></li>`).join('');

/* ---------- números que ruedan ---------- */
/* pone `texto` en el elemento de ese id; si cambió a la vista, rueda */
export function ponerRodando(id, texto) {
  const elemento = typeof id === 'string' ? $('#' + id) : id;
  if (!elemento) return;
  const antes = elemento.textContent;
  elemento.textContent = texto;
  /* la primera vez (sin dibujar todavía) no se anima */
  if (elemento.dataset.puesto) rodar(elemento, antes);
  elemento.dataset.puesto = '1';
}

/* ---------- etiquetas, iniciales y tarjetas ---------- */
/* más de 30 días de deuda: la etiqueta de días va en rojo */
export const DIAS_PARA_ROJO = 30;
/* una etiqueta con ícono; tono: rojo, ambar u ok */
export const etiquetaHtml = (nombreIcono, texto, tono = '') =>
  `<span class="etq${tono ? ' ' + tono : ''}">${icono(nombreIcono, 16)}<span>${escaparHtml(texto)}</span></span>`;
/* la etiqueta de los meses que debe: si no entran, el texto se desliza solo de ida y vuelta (con "menos
   animaciones" queda fijo y corto: "Nov +1") */
export function etiquetaMesesHtml(meses) {
  const texto = meses.join(' / '),
    corto = meses.length > 1 ? `${meses[0]} +${meses.length - 1}` : texto;
  return `<span class="etq meses" data-corto="${escaparHtml(corto)}">${icono('semana', 16)}<span class="etq-v"
  ><span class="etq-t">${escaparHtml(texto)}</span></span></span>`;
}
/* marca las etiquetas de meses que no entran para que se deslicen */
export function activarEtiquetas(raiz) {
  raiz.querySelectorAll('.etq.meses').forEach(etiqueta => {
    const ventana = etiqueta.querySelector('.etq-v'),
      texto = etiqueta.querySelector('.etq-t'),
      sobra = texto.scrollWidth - ventana.clientWidth;
    etiqueta.classList.toggle('desliza', sobra > 1 && !sinMovimiento());
    if (sobra > 1 && sinMovimiento()) texto.textContent = etiqueta.dataset.corto;
    etiqueta.style.setProperty('--sobra', `-${Math.max(0, sobra)}px`);
  });
}
/* los instructores en el orden en que se muestran en Cobros: primero el propio, después los demás */
export function ordenDeInstructores(ids) {
  const orden = listaInstructores()
    .map(([id]) => id)
    .sort((a, b) => (b === estado.miIdInstructor) - (a === estado.miIdInstructor));
  return [...ids].sort((a, b) => orden.indexOf(a) - orden.indexOf(b));
}
/* iniciales de los instructores, una encima de la otra */
export const inicialesHtml = ids => `<span class="inis">${ordenDeInstructores(ids).map(inicialHtml).join('')}</span>`;
/* la inicial de uno: la del primero (el propio) va en el color de la academia */
export function inicialHtml(id) {
  const primero = ordenDeInstructores(listaInstructores().map(([otro]) => otro))[0] === id,
    nombre = nombreDeInstructor(id);
  return `<span class="cini${primero ? '' : ' claro'}" title="${escaparHtml(nombre)}">${escaparHtml(
    inicialesDe(nombre).slice(0, 1)
  )}</span>`;
}
/* la tarjeta de la lista: toda se toca (el botón va por encima de todo menos de las flechas de las etiquetas).
   etiquetas: HTML; iniciales: HTML ('' = sin) */
export function tarjetaHtml({ accion, clave, nombre, monto, etiquetas, iniciales = '', signo = '', etiquetaDeBoton }) {
  const tono = signo === '+' ? ' monto-entra' : signo === '−' ? ' monto-sale' : '';
  return `<li class="ctar" data-k="${escaparHtml(clave)}"><button type="button" class="ctar-abre" data-a="${accion}"
  data-k="${escaparHtml(clave)}"
  aria-label="${escaparHtml(etiquetaDeBoton || 'Ver el detalle de ' + nombre)}"></button><b
  class="ctar-n">${escaparHtml(nombre)}</b><span class="ctar-m${tono}">${
    signo ? signo + ' ' : ''
  }<span class="ctar-v">${escaparHtml(monto)}</span></span><div class="ctar-pie">${filaDeslizableHtml(
    accion + '|' + clave,
    etiquetas
  )}${iniciales}</div></li>`;
}
/* después de dibujar tarjetas: las filas de etiquetas se deslizan y tocarlas abre la tarjeta (las flechas no) */
const posiciones = {};
/* deja deslizables las etiquetas de las tarjetas de `raiz` */
export function activarTarjetas(raiz) {
  if (!raiz) return;
  activarFilas(raiz, posiciones);
  activarEtiquetas(raiz);
  raiz.querySelectorAll('.ctar .fila-des').forEach(fila =>
    fila.addEventListener('click', e => {
      e.stopPropagation();
      if (!e.target.closest('.fila-fl')) fila.closest('.ctar').querySelector('.ctar-abre').click();
    })
  );
}

/* ---------- la fila que se marca (en los modales) ---------- */
const CRUZ = `<svg class="mk-cruz" viewBox="0 0 24 24" aria-hidden="true"><path d="M7 7L17 17M17 7L7 17" fill="none"
stroke="currentColor" stroke-width="3" stroke-linecap="round"/></svg>`;
const TILDE = `<svg class="mk-tilde" viewBox="0 0 24 24" aria-hidden="true"><path d="M5.5 12.5 L10 17 L18.5 7.5"
fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
/* k = clave de la fila; pagado = tilde verde; puede = se puede tocar; texto, detalle (gris) y monto (ya escrito);
   nombre = lo que lee el lector de pantalla */
export const filaMarcarHtml = ({ k, pagado, puede, texto, detalle = '', monto = '', nombre, delante = '' }) =>
  `<button type="button" class="mk-fila${pagado ? ' pagada' : ''}" data-mc="marcar" data-k="${escaparHtml(
    k
  )}" aria-pressed="${pagado}" aria-label="${escaparHtml(nombre)}: ${pagado ? 'pagado' : 'debe'}"${
    puede ? '' : ' disabled'
  }><span class="mk">${CRUZ}${TILDE}</span>${delante}<span class="mk-t">${escaparHtml(texto)}${
    detalle ? ` <em>${escaparHtml(detalle)}</em>` : ''
  }</span><b class="mk-m">${escaparHtml(monto)}</b></button>`;
