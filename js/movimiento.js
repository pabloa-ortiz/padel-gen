/* ============================================================
   js/movimiento.js — Las animaciones que se reusan en toda la app (2.1.0).
   Qué exporta:
     sinMovimiento() ............. true si la persona pidió "menos animaciones": en ese caso no se anima nada
     rodar(elemento, viejo) ...... un número o texto que cambia: el viejo se apaga y el nuevo sube
     acomodar(elementos, dx) ..... algo que quedó en otro lugar porque cambió el ancho de lo de al lado: se desliza
                                   desde donde estaba en vez de saltar
     hundir(boton) ............... el botón se ve apretar aunque la pantalla se haya vuelto a dibujar
   Cómo se usan: SIEMPRE después de volver a dibujar, comparando con lo que había antes.
   Regla de uso: si cambia un dato que la persona está mirando, usar estas funciones; no escribir otra animación.
   Las usa: js/dialogo-clase.js (Nueva clase) y js/fila-deslizable.js.
   ¿Dónde cambio…?
     cuánto duran y con qué rebote ... DURACION, REBOTE y FRENADA, acá abajo
   ============================================================ */
/* milisegundos de cada movimiento */
export const DURACION = { rueda: 340, acomodo: 260, hundido: 320 };
/* curvas: REBOTE se pasa un poco y vuelve; FRENADA llega suave */
export const REBOTE = 'cubic-bezier(.34,1.56,.64,1)';
export const FRENADA = 'cubic-bezier(.3,.7,.3,1)';

/* ¿la persona pidió menos animaciones? */
export const sinMovimiento = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

/* El número viejo se desvanece y el nuevo sube (ficha N2-Etiquetas, "Contadores": roll, 340 ms con rebote). El viejo se
   deja un instante encima, en el mismo lugar, como una copia que se apaga */
export function rodar(elemento, textoViejo) {
  if (!elemento || sinMovimiento() || textoViejo === elemento.textContent) return;
  elemento.animate(
    [
      { transform: 'translateY(70%)', opacity: 0 },
      { transform: 'none', opacity: 1 }
    ],
    {
      duration: DURACION.rueda,
      easing: REBOTE
    }
  );
  const fantasma = elemento.cloneNode(false);
  fantasma.textContent = textoViejo;
  fantasma.setAttribute('aria-hidden', 'true');
  fantasma.classList.add('rueda-fantasma');
  Object.assign(fantasma.style, { left: elemento.offsetLeft + 'px', top: elemento.offsetTop + 'px' });
  elemento.parentNode.appendChild(fantasma);
  fantasma
    .animate([{ opacity: 1 }, { opacity: 0 }], { duration: 120, easing: 'ease-out', fill: 'forwards' })
    .finished.then(
      () => fantasma.remove(),
      () => fantasma.remove()
    );
}

/* Los elementos arrancan corridos `distancia` píxeles (donde estaban antes) y se deslizan hasta su lugar nuevo.
   Necesitan position:relative en el CSS; se mueve `left` para no pisar a rodar(), que usa transform */
export function acomodar(elementos, distancia) {
  if (!distancia || sinMovimiento()) return;
  elementos
    .filter(Boolean)
    .forEach(elemento =>
      elemento.animate([{ left: `${distancia}px` }, { left: '0px' }], { duration: DURACION.acomodo, easing: FRENADA })
    );
}

/* el botón vuelve de apretado a su tamaño (para los que se redibujan en el mismo toque) */
export function hundir(boton) {
  if (!boton || sinMovimiento()) return;
  boton.animate([{ transform: 'scale(.95)' }, { transform: 'scale(1)' }], {
    duration: DURACION.hundido,
    easing: REBOTE
  });
}
