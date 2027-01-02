/* Lo que queda a mano al bajar en el Calendario (2.3.0).
   Compu: la fila de filtros y semana y, debajo, los nombres de los días quedan fijos arriba, como una sola franja.
   Celular: la tira de días sube con la página y se funde con la franja del título ("Calendario" se apaga y los días
   ocupan su lugar). El movimiento va atado al dedo: p vale 0 arriba y 1 con los días ya en la franja.
   Qué exporta: iniciarFijos (una sola vez), actualizarFijos (después de dibujar) y altoFijo (cuánto tapa arriba).
   Usa: js/util.js. Lo usan: js/calendario-filtros.js, js/arrastre.js y js/mover-clase.js.
   ¿Dónde cambio…?
     cuánto recorrido tarda en fundirse en el celular ..... RECORRIDO, acá abajo
     cómo se ve ........................................... "al bajar" en css/estilos.css */
import { $ } from './util.js?v=2.3.0';

/* celular: píxeles de desplazamiento que dura la fusión, y a qué altura queda la tira (igual que en el CSS) */
const RECORRIDO = 120,
  TIRA_ARRIBA = 6;

/* deja el número entre 0 y 1 */
const entre = valor => Math.max(0, Math.min(1, valor));
/* ¿pantalla de celular? (mismo corte que el CSS) */
const celular = () => matchMedia('(max-width:899px)').matches;

/* celular: cuánto falta para que la tira llegue arriba, convertido en las variables que usa el CSS */
function fundirDias(raiz) {
  const tira = $('#main .cal-tira');
  let avance = 0;
  if (tira && celular()) {
    /* la tira pegada ya no dice dónde estaría: se mide desde la tarjeta, que sí se mueve con la página */
    const tarjeta = tira.parentElement,
      arriba = tarjeta.getBoundingClientRect().top + parseFloat(getComputedStyle(tarjeta).paddingTop);
    avance = entre((TIRA_ARRIBA + RECORRIDO - arriba) / RECORRIDO);
  }
  const suave = avance * avance * (3 - 2 * avance);
  /* p: el tamaño; px: nombre y número se separan primero a los costados; py: después suben a la misma línea */
  raiz.style.setProperty('--p', suave.toFixed(3));
  raiz.style.setProperty('--px', entre(suave * 1.9).toFixed(3));
  raiz.style.setProperty('--py', entre((suave - 0.4) / 0.6).toFixed(3));
}
/* compu: marca la fila de filtros cuando quedó pegada arriba y le dice al CSS cuánto miden ella y los días */
function pegarFila(raiz) {
  const fila = $('#main .cal-filtros'),
    pegada = !!fila && !celular() && scrollY > 0 && fila.getBoundingClientRect().top <= 0.5;
  fila?.classList.toggle('pegada', pegada);
  if (!fila || celular()) return;
  raiz.style.setProperty('--alto-fila', fila.offsetHeight + 'px');
  raiz.style.setProperty('--alto-dias', ($('#main .cal-grid > .dh')?.offsetHeight || 12) + 'px');
}
/* pone al día lo fijo: la fusión de los días (celular) y la fila pegada (compu) */
export function actualizarFijos() {
  const raiz = document.documentElement;
  fundirDias(raiz);
  pegarFila(raiz);
}
/* hasta dónde tapa lo fijo, medido desde arriba de la pantalla (0 si no hay nada fijo) */
export function altoFijo() {
  const fila = $('#main .cal-filtros.pegada');
  if (fila) {
    const dias = $('#main .cal-grid > .dh');
    return Math.max(fila.getBoundingClientRect().bottom, dias?.getBoundingClientRect().bottom || 0);
  }
  return document.body.classList.contains('bajo') && celular() ? $('#franja').offsetHeight : 0;
}
/* una sola vez: a partir de acá acompaña al desplazamiento de la página */
export function iniciarFijos() {
  addEventListener('scroll', actualizarFijos, { passive: true });
  addEventListener('resize', actualizarFijos);
  /* al cambiar de pantalla las variables vuelven a cero */
  addEventListener('hashchange', () => requestAnimationFrame(actualizarFijos));
}
