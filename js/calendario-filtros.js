/* js/calendario-filtros.js — La fila de filtros del Calendario y su panel (2.3.0).
   Qué hay: la fila de arriba del calendario (botón redondo de filtros, las sedes, los filtros puestos con su cruz y, en
   la compu, las flechas de semana y "Hoy") y el panel flotante (hoja desde abajo en el celular) con Instructor, Juega
   en, Objetivo y Categoría, cada uno en una sola fila. Lo que se toca se aplica en el momento.
   Qué exporta: filaDeFiltrosHtml (el HTML de la fila), activarFiltros (se llama después de dibujar la pantalla),
   textoDeSemana (el rango lunes – sábado) e iniciarFiltros (una sola vez, con la función que redibuja).
   Usa: js/estado.js, js/util.js, js/reglas.js, js/comunes.js, js/fila-deslizable.js,
   js/iconos.js y js/encabezado-fijo.js.
   Lo usan: js/vistas/semana.js y js/vistas/disponibles.js; index.html (iniciarFiltros).
   ¿Dónde cambio…?
     qué filtros hay y sus opciones ..... GRUPOS, acá abajo
     cómo se ve ........................ .cal-filtros, .cal-panel y .cal-opc en css/estilos.css */
import { $, escaparHtml, fechaCorta, sumarDias } from './util.js?v=2.3.0';
import { estado } from './estado.js?v=2.3.0';
import { listaSedes, listaCategorias } from './reglas.js?v=2.3.0';
import { listaInstructores, nombreDeInstructor } from './comunes.js?v=2.3.0';
import { filaDeslizableHtml, activarFilas } from './fila-deslizable.js?v=2.3.0';
import { icono } from './iconos.js?v=2.3.0';
import { actualizarFijos, iniciarFijos } from './encabezado-fijo.js?v=2.3.0';
import { rodar } from './movimiento.js?v=2.3.0';

/* los cuatro grupos del panel: campo de estado.filtros, título y opciones [valor, texto] (la primera: sin filtro) */
const GRUPOS = [
  ['instructor', 'Instructor', () => [['', 'Todos']].concat(listaInstructores().map(([id]) => [id, nombreCorto(id)]))],
  [
    'juegaEn',
    'Juega en',
    () => [['', 'Todas'], ['c', 'Caballeros'], ['d', 'Damas']]
  ],
  ['objetivo', 'Objetivo', () => [['', 'Todos'], ['comp', 'Competitivo'], ['recr', 'Recreativo']]],
  ['categoria', 'Categoría', () => [['', 'Todas']].concat(listaCategorias().map(c => [c.id, c.nombre]))]
];
/* el nombre de pila, o entero si hay otro que se llama igual */
function nombreCorto(id) {
  const pila = otro => nombreDeInstructor(otro).split(' ')[0];
  return listaInstructores().some(([otro]) => otro !== id && pila(otro) === pila(id))
    ? nombreDeInstructor(id)
    : pila(id);
}
/* el rango que se ve en el Calendario, de lunes a sábado: '21 dic – 26 dic' */
export const textoDeSemana = () =>
  `${fechaCorta(estado.lunesSemana)} – ${fechaCorta(sumarDias(estado.lunesSemana, 5))}`;

/* los filtros puestos (sin la sede, que ya tiene su fila): [{ campo, titulo, texto }] */
const puestos = () =>
  GRUPOS.filter(([campo]) => estado.filtros[campo]).map(([campo, titulo, opciones]) => ({
    campo,
    titulo,
    texto: (opciones().find(([valor]) => valor === estado.filtros[campo]) || ['', titulo])[1]
  }));

/* las flechas de semana y "Hoy". En la compu se ven; en el celular solo si conFlechas (Lugares libres) */
const semanasHtml = () =>
  `<div class="cal-semanas"><button type="button" class="ic" data-a="prev" aria-label="Semana anterior">${icono(
    'siguiente',
    20
  )}<span class="solo-lectores">‹</span></button><span class="wl">${textoDeSemana()}</span><button type="button"
  class="ic" data-a="next" aria-label="Semana siguiente">${icono('siguiente', 20)}<span
  class="solo-lectores">›</span></button><button type="button" class="ghost cal-hoy" data-a="hoy">Hoy</button></div>`;

/* la fila de filtros. conSemanas: agrega ‹ rango › y "Hoy" */
export function filaDeFiltrosHtml({ conSemanas = true } = {}) {
  const sedes = [{ id: '', nombre: 'Todas' }, ...listaSedes()]
      .map(
        sede => `<button type="button" class="ghost cal-opc${estado.filtros.sede === sede.id ? ' on' : ''}"
  data-sedef="${escaparHtml(sede.id)}" aria-pressed="${estado.filtros.sede === sede.id}">${escaparHtml(
    sede.nombre
  )}</button>`
      )
      .join(''),
    elegidos = puestos()
      .map(
        x => `<button type="button" class="ghost cal-opc on cal-puesto" data-fq="${x.campo}"
  aria-label="Quitar filtro ${x.titulo}: ${escaparHtml(x.texto)}">${escaparHtml(x.texto)}${icono(
          'quitar',
          16
        )}</button>`
      )
      .join(''),
    cantidad = puestos().length;
  return `<div class="cal-filtros" role="group" aria-label="Filtros"><div class="cal-filtros-izq">${filaDeslizableHtml(
    'cal-sedes',
    sedes + elegidos
  )}<button type="button" class="ghost cal-boton-filtro" data-fp="abrir" aria-label="Agregar filtro"
  aria-haspopup="dialog" aria-expanded="${!!estado.panelFiltros}">${icono('filtrar', 22)}${
    cantidad ? `<span class="cal-cuantos">${cantidad}</span>` : ''
  }</button></div>${conSemanas ? semanasHtml() : ''}</div>`;
}

/* dónde quedó cada fila deslizada, para que no salte al redibujar */
const posiciones = {};
/* cuánto asoma la lengüeta alrededor del botón: a los costados y arriba, y de alto hasta el panel */
const AIRE_ARRIBA = 8,
  AIRE_ABAJO = 7,
  ANCHOS = [400, 520];
let redibujar = () => {},
  /* 'N clases' u 'N opciones', abajo del panel (lo dice la pantalla que lo abre) */
  resumen = '',
  /* lo que mostraban los contadores, para que el número nuevo entre rodando (regla 16) */
  antes = {};

/* el panel (se crea una sola vez, fuera de #main) */
function panel() {
  let caja = $('#calPanel');
  if (caja) return caja;
  caja = document.createElement('dialog');
  caja.id = 'calPanel';
  caja.className = 'cal-panel vidrio';
  caja.setAttribute('aria-label', 'Filtros');
  caja.addEventListener('click', alTocarElPanel);
  caja.addEventListener('cancel', e => {
    e.preventDefault();
    cerrarPanel();
  });
  document.body.appendChild(caja);
  return caja;
}
/* en la compu, la "lengüeta" tapa el botón de filtro y lo une con el panel: es el mismo botón, y cierra */
function lenguetaHtml() {
  const cantidad = puestos().length,
    cuantos = cantidad ? `<i class="cal-cuantos">${cantidad}</i>` : '';
  return `<button type="button" class="cal-lengueta" data-fp="lengueta" aria-label="Cerrar filtros">
  <span>${icono('filtrar', 22)}${cuantos}</span></button>`;
}
/* dibuja los cuatro grupos, el "Quitar filtros" y la cantidad */
function dibujarPanel() {
  const caja = panel();
  const cabecera = `<div class="cal-panel-cab"><h2>Filtros</h2><button type="button" class="ic cerrar-plano"
  data-fp="cerrar" aria-label="Cerrar">${icono('quitar', 22)}</button></div>`;
  caja.innerHTML = `${lenguetaHtml()}<div class="cal-panel-cuerpo">${cabecera}${GRUPOS.map(
    ([campo, titulo, opciones]) =>
      `<div class="cal-grupo" role="group" aria-label="${titulo}"><span
      class="cal-grupo-t">${titulo}</span>${filaDeslizableHtml(
        'panel-' + campo,
        opciones()
          .map(
            ([valor, texto]) => `<button type="button" class="ghost cal-opc${
              estado.filtros[campo] === valor ? ' on' : ''
            }" data-fp="${campo}" data-v="${escaparHtml(valor)}" aria-pressed="${
              estado.filtros[campo] === valor
            }">${escaparHtml(texto)}</button>`
          )
          .join('')
      )}</div>`
  ).join('')}<div class="cal-panel-pie"><button type="button" class="txt" data-fp="quitar">Quitar filtros</button><span
  class="cal-total" aria-live="polite">${escaparHtml(resumen)}</span></div></div>`;
  activarFilas(caja, posiciones);
}
/* mismo corte que el resto del Calendario */
const esCelular = () => matchMedia('(max-width:899px)').matches;
/* en la compu, el panel cuelga del botón: la lengüeta queda justo encima de él. Si hacia la derecha hay poco lugar, el
   panel se angosta; si ni así entra, se corre a la izquierda y la lengüeta se queda sobre el botón */
function ubicarPanel() {
  const caja = panel(),
    boton = $('.cal-boton-filtro');
  if (esCelular() || !boton) {
    caja.style.cssText = '';
    caja.classList.remove('corrida');
    return;
  }
  const rect = boton.getBoundingClientRect(),
    ancho = document.documentElement.clientWidth,
    punta = rect.left - AIRE_ARRIBA,
    mide = Math.max(ANCHOS[0], Math.min(ANCHOS[1], ancho - 16 - punta)),
    izquierda = Math.max(8, Math.min(punta, ancho - 16 - mide)),
    corrida = punta - izquierda;
  caja.style.width = mide + 'px';
  caja.style.left = izquierda + 'px';
  caja.style.top = rect.bottom + AIRE_ABAJO + 'px';
  caja.style.maxHeight = Math.max(240, innerHeight - rect.bottom - 24) + 'px';
  caja.style.setProperty('--lengueta', corrida + 'px');
  /* con la lengüeta lejos de la punta, la esquina de arriba a la izquierda vuelve a ser redonda */
  caja.classList.toggle('corrida', corrida > 24);
}
/* abre el panel: modal (con fondo oscuro) en el celular, flotante en la compu */
function abrirPanel() {
  estado.panelFiltros = true;
  const caja = panel();
  dibujarPanel();
  if (!caja.open) esCelular() ? caja.showModal() : caja.show();
  ubicarPanel();
  activarFilas(caja, posiciones);
  $('.cal-boton-filtro')?.setAttribute('aria-expanded', 'true');
  caja.querySelector('[data-fp=cerrar]')?.focus({ preventScroll: true });
  if (!esCelular()) caja.querySelector('.cal-opc')?.focus({ preventScroll: true });
}
/* cierra el panel y devuelve el foco al botón */
export function cerrarPanel(devolverFoco = true) {
  const caja = $('#calPanel');
  estado.panelFiltros = false;
  if (!caja?.open) return;
  caja.close();
  const boton = $('.cal-boton-filtro');
  boton?.setAttribute('aria-expanded', 'false');
  if (devolverFoco) boton?.focus({ preventScroll: true });
}
/* un toque dentro del panel: elegir, quitar todo o cerrar. En el celular, tocar el fondo oscuro cierra */
function alTocarElPanel(e) {
  if (e.target === panel()) {
    cerrarPanel();
    return;
  }
  const boton = e.target.closest('[data-fp]');
  if (!boton) return;
  const campo = boton.dataset.fp;
  if (campo === 'cerrar' || campo === 'lengueta') return cerrarPanel();
  if (campo === 'quitar') for (const [nombre] of GRUPOS) estado.filtros[nombre] = '';
  else estado.filtros[campo] = boton.dataset.v;
  const foco = campo === 'quitar' ? '[data-fp=quitar]' : `[data-fp="${campo}"][data-v="${boton.dataset.v}"]`;
  redibujar();
  panel().querySelector(foco)?.focus({ preventScroll: true });
}

/* hace rodar el contador si cambió desde la última vez */
function rodarContador(clave, elemento) {
  if (elemento && antes[clave] !== undefined) rodar(elemento, antes[clave]);
  antes[clave] = elemento?.textContent;
}
/* se llama después de dibujar la pantalla: conecta la fila y, si el panel está abierto, lo actualiza. `texto` es la
   cantidad que se muestra abajo del panel */
export function activarFiltros(texto) {
  resumen = texto;
  const fila = $('#main .cal-filtros');
  if (fila) activarFilas(fila, posiciones);
  if (estado.panelFiltros && panel().open) {
    dibujarPanel();
    ubicarPanel();
    rodarContador('total', panel().querySelector('.cal-total'));
  } else delete antes.total;
  rodarContador('puestos', $('#main .cal-cuantos'));
  actualizarFijos();
}

/* una sola vez: recibe la función que redibuja la pantalla y conecta los botones de la fila */
export function iniciarFiltros(dibujar) {
  redibujar = dibujar;
  iniciarFijos();
  document.addEventListener('click', e => {
    /* un botón que ya no está en la pantalla (se redibujó) no cierra nada */
    if (!e.target.isConnected) return;
    const abrir = e.target.closest('[data-fp="abrir"]');
    if (abrir) {
      estado.panelFiltros && panel().open ? cerrarPanel() : abrirPanel();
      return;
    }
    const quitar = e.target.closest('[data-fq]');
    if (quitar) {
      estado.filtros[quitar.dataset.fq] = '';
      redibujar();
      $('.cal-boton-filtro')?.focus({ preventScroll: true });
      return;
    }
    if (estado.panelFiltros && !e.target.closest('#calPanel')) cerrarPanel(false);
  });
  document.addEventListener('keydown', e => {
    if (e.key === 'Escape' && estado.panelFiltros) cerrarPanel();
  });
  addEventListener('resize', () => {
    if (estado.panelFiltros) cerrarPanel(false);
  });
  addEventListener('hashchange', () => cerrarPanel(false));
  /* el panel cuelga del botón: si la página se desplaza, lo sigue */
  addEventListener('scroll', () => estado.panelFiltros && !esCelular() && ubicarPanel(), { passive: true });
}
