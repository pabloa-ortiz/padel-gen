/* Efectos del Calendario (2.0, C5): deslizar con el dedo para cambiar de día en el celular.
   Qué exporta: deslizamientoConsumido (¿el último toque fue un deslizamiento? entonces el clic que lo sigue no abre
   nada), CONSULTA_SIN_HOVER (celular o pantalla táctil) e iniciarEfectos (recibe lo que estos efectos necesitan de
   afuera: cambiarDia).
   Usa: nada de la app (no importa ninguna vista, así no hay imports en círculo).
   Los listeners de dedo (pointerdown, pointerup, pointercancel) se registran al cargar este archivo. Solo cuentan los
   toques que empiezan dentro de un elemento con data-desliza (el día del celular que dibuja js/vistas/semana.js), salvo
   los que empiezan sobre las clases que van juntas.
   En C5 se sacaron de acá el carrusel de clases superpuestas (ahora van apiladas) y la marquesina de texto.
   ¿Dónde cambio…?
     cuánto hay que deslizar para que cuente ... UMBRAL, acá abajo
     qué pasa al deslizar ..................... la función cambiarDia que entrega index.html (cambia el día elegido) */

/* funciones que entrega index.html con iniciarEfectos */
let cambiarDia = () => {};
/* recibe desde index.html lo que estos efectos necesitan de afuera */
export const iniciarEfectos = opciones => {
  if (opciones?.cambiarDia) cambiarDia = opciones.cambiarDia;
};
export const CONSULTA_SIN_HOVER = matchMedia('(hover: none)');

const UMBRAL = 50;
let deslizado = false,
  toque = null;
/* devuelve true una sola vez después de un deslizamiento (para ignorar el clic que lo sigue) */
export const deslizamientoConsumido = () => {
  if (deslizado) {
    deslizado = false;
    return true;
  }
  return false;
};
document.addEventListener('pointerdown', e => {
  if (e.pointerType === 'mouse') return;
  /* sobre las clases de la misma hora, deslizar pasa de clase (lo hace el navegador), no de día */
  const pasaDeDia = e.target.closest?.('[data-desliza]') && !e.target.closest('.cal-carril');
  toque = pasaDeDia ? { x: e.clientX, y: e.clientY } : null;
});
document.addEventListener('pointerup', e => {
  if (!toque) return;
  const inicio = toque,
    dx = e.clientX - inicio.x,
    dy = e.clientY - inicio.y;
  toque = null;
  if (Math.abs(dx) > UMBRAL && Math.abs(dx) > Math.abs(dy) * 1.5) {
    cambiarDia(dx < 0 ? 1 : -1);
    deslizado = true;
    setTimeout(() => {
      deslizado = false;
    }, 400);
  }
});
document.addEventListener('pointercancel', () => {
  toque = null;
});
