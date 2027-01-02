/* js/pestanas.js — La burbuja que se desliza en las pestañas (Semana / Lugares libres y las de Cobros) (2.3.0).
   Qué hace: cada vez que se redibuja la pantalla, pone una pastilla detrás de la pestaña elegida y, si antes estaba en
   otra, la desliza desde ahí. Con "menos animaciones" no se mueve.
   Qué exporta: iniciarPestanas (una sola vez, desde index.html).
   Usa: js/movimiento.js. Estilos: .seg-burbuja en css/estilos.css.
   ¿Dónde cambio…?  qué grupos de pestañas llevan burbuja ........ GRUPOS, acá abajo */
import { sinMovimiento, FRENADA } from './movimiento.js?v=2.3.0';

/* [selector del grupo, selector de la pestaña elegida] */
const GRUPOS = [
  ['.calendario-tabs', 'a.on'],
  ['.cob-vista', '[aria-pressed=true]']
];
/* dónde estaba la burbuja de cada grupo la última vez: { x, ancho } */
const anteriores = new Map();

/* pone (y si hace falta mueve) la burbuja de cada grupo que esté en pantalla. Si el grupo todavía no mide nada
   (la app está tapada por la bienvenida), no hace nada: se vuelve a llamar cuando #main cambia de tamaño */
function colocar() {
  for (const [selector, elegida] of GRUPOS) {
    const grupo = document.querySelector('#main ' + selector);
    if (!grupo) {
      anteriores.delete(selector);
      continue;
    }
    const pestana = grupo.querySelector(elegida);
    if (!pestana?.offsetWidth) continue;
    /* la clase va antes de medir: recién con ella las posiciones se cuentan desde el grupo */
    grupo.classList.add('con-burbuja');
    const ahora = { x: pestana.offsetLeft, ancho: pestana.offsetWidth };
    let burbuja = grupo.querySelector('.seg-burbuja');
    const nueva = !burbuja;
    if (nueva) {
      burbuja = document.createElement('i');
      burbuja.className = 'seg-burbuja';
      burbuja.setAttribute('aria-hidden', 'true');
      grupo.prepend(burbuja);
    }
    Object.assign(burbuja.style, {
      left: ahora.x + 'px',
      width: ahora.ancho + 'px',
      top: pestana.offsetTop + 'px',
      height: pestana.offsetHeight + 'px'
    });
    const antes = anteriores.get(selector);
    anteriores.set(selector, ahora);
    if (nueva && antes && antes.x !== ahora.x && !sinMovimiento())
      burbuja.animate(
        [
          { left: antes.x + 'px', width: antes.ancho + 'px' },
          { left: ahora.x + 'px', width: ahora.ancho + 'px' }
        ],
        { duration: 300, easing: FRENADA }
      );
  }
}
/* mira los redibujos de #main, sus cambios de tamaño y la carga de las letras */
export function iniciarPestanas() {
  const principal = document.querySelector('#main');
  new MutationObserver(colocar).observe(principal, { childList: true });
  new ResizeObserver(colocar).observe(principal);
  addEventListener('resize', colocar);
  document.fonts?.ready.then(colocar);
}
