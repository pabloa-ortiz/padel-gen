/* ============================================================
   js/fila-deslizable.js — Una sola fila de píldoras que no baja de renglón (2.1.0).
   En celular se arrastra con el dedo; en compu aparece una flecha sobre el borde del lado donde hay más (también anda
   el trackpad). Las píldoras se desvanecen hacia ese lado. Si entran todas, no hay ni flechas ni desvanecido.
   Qué exporta:
     filaDeslizableHtml(clave, pildoras) ... el HTML: `clave` es un nombre único dentro de la pantalla
     activarFilas(raiz, posiciones) ........ se llama después de dibujar. `posiciones` es un objeto que guarda la
                                             pantalla: ahí queda hasta dónde se deslizó cada fila, así al volver a
                                             dibujar no salta al principio. La píldora elegida (.on) queda a la vista
   Regla de uso: toda fila de opciones que pueda crecer (sedes, instructores, filtros) va con esto, no en renglones.
   Usa: js/iconos.js y js/movimiento.js. Estilos: .fila-des, .fila-pista y .fila-fl en css/estilos.css.
   ¿Dónde cambio…?
     cuánto avanza la flecha ... PASO, acá abajo (parte del ancho visible)
     el largo del desvanecido .. --fila-velo en css/estilos.css
   ============================================================ */
import { icono } from './iconos.js?v=2.3.0';
import { sinMovimiento } from './movimiento.js?v=2.3.0';

const PASO = 0.7;

/* la flecha de un lado; el teclado no la necesita: con Tab se recorren las píldoras y la fila las sigue */
const flechaHtml = (lado, sentido, texto) =>
  `<button type="button" class="fila-fl ${lado}" data-mover="${sentido}" tabindex="-1" aria-label="${texto}">${icono(
    'flecha',
    18
  )}</button>`;

/* arma la fila con sus dos flechas (el CSS las muestra solo si hacen falta) */
export const filaDeslizableHtml = (clave, pildoras) =>
  `<div class="fila-des" data-fila="${clave}">${flechaHtml('izq', -1, 'Ver las anteriores')}<div
  class="chips fila-pista">${pildoras}</div>${flechaHtml('der', 1, 'Ver las que siguen')}</div>`;

/* marca en la fila de qué lado hay más (el CSS prende la flecha y el desvanecido de ese lado) */
function marcarLados(fila, pista) {
  const resto = pista.scrollWidth - pista.clientWidth;
  fila.classList.toggle('hay-izq', pista.scrollLeft > 2);
  fila.classList.toggle('hay-der', pista.scrollLeft < resto - 2);
}

/* mueve la fila lo justo para que la píldora se lea entera, sin quedar abajo del desvanecido */
function mostrarElegida(pista, conAnimacion) {
  const elegida = pista.querySelector('.on');
  if (!elegida) return;
  const margen = parseFloat(getComputedStyle(pista).scrollPaddingLeft) || 0,
    caja = pista.getBoundingClientRect(),
    pildora = elegida.getBoundingClientRect(),
    faltaIzq = pildora.left - (caja.left + margen),
    faltaDer = pildora.right - (caja.right - margen),
    corrimiento = faltaIzq < 0 ? faltaIzq : faltaDer > 0 ? Math.min(faltaDer, faltaIzq) : 0;
  if (corrimiento) pista.scrollBy({ left: corrimiento, behavior: conAnimacion ? 'smooth' : 'instant' });
}

/* conecta todas las filas que haya dentro de `raiz` */
export function activarFilas(raiz, posiciones = {}) {
  raiz.querySelectorAll('.fila-des').forEach(fila => {
    const pista = fila.querySelector('.fila-pista'),
      { fila: clave } = fila.dataset,
      antes = posiciones[clave],
      elegida = pista.querySelector('.on')?.textContent;
    let ubicada = false;
    /* si la ventana todavía no se ve no hay medidas: se ubica cuando aparece (lo avisa el medidor de abajo) */
    const ubicar = () => {
      if (!ubicada && pista.clientWidth) {
        ubicada = true;
        if (antes) pista.scrollLeft = antes.corrida;
        /* si no cambió la elegida, la fila queda donde la persona la dejó */
        if (antes?.elegida !== elegida) mostrarElegida(pista, !!antes && !sinMovimiento());
        posiciones[clave] = { corrida: pista.scrollLeft, elegida };
      }
      marcarLados(fila, pista);
    };
    ubicar();
    pista.addEventListener(
      'scroll',
      () => {
        if (!pista.isConnected) return;
        posiciones[clave] = { corrida: pista.scrollLeft, elegida };
        marcarLados(fila, pista);
      },
      { passive: true }
    );
    fila.addEventListener('click', e => {
      const flecha = e.target.closest('.fila-fl');
      if (!flecha) return;
      const sentido = +flecha.dataset.mover,
        resto = pista.scrollWidth - pista.clientWidth;
      let destino = pista.scrollLeft + sentido * pista.clientWidth * PASO;
      /* si faltaba poquito para la punta hacia la que se va, llega hasta la punta (la otra no cuenta) */
      if (sentido < 0 && destino < 60) destino = 0;
      if (sentido > 0 && destino > resto - 60) destino = resto;
      pista.scrollTo({
        left: destino,
        behavior: sinMovimiento() ? 'instant' : 'smooth'
      });
    });
    /* si cambia el ancho (girar el teléfono, achicar la ventana) o llegan las letras, se vuelve a medir */
    const medidor = new ResizeObserver(() => (pista.isConnected ? ubicar() : medidor.disconnect()));
    medidor.observe(pista);
    [...pista.children].forEach(pildora => medidor.observe(pildora));
  });
}
