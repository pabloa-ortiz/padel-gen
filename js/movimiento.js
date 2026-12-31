/* ============================================================
   js/movimiento.js — Las animaciones que se reusan en toda la app (2.1.0).
   Qué exporta:
     sinMovimiento() ............. true si la persona pidió "menos animaciones": en ese caso no se anima nada
     rodar(elemento, viejo) ...... un número o texto que cambia: el viejo se apaga y el nuevo sube
     acomodar(elementos, dx) ..... algo que quedó en otro lugar porque cambió el ancho de lo de al lado: se desliza
                                   desde donde estaba en vez de saltar
     hundir(boton) ............... el botón se ve apretar aunque la pantalla se haya vuelto a dibujar
     desplegar(caja, abrir) ...... abre (260 ms) o cierra (200 ms) una caja que estaba escondida; se puede cortar
     despedir(caja) .............. algo que se cierra (un menú): queda una copia 90 ms que se achica y se apaga
   Cómo se usan: SIEMPRE después de volver a dibujar, comparando con lo que había antes.
   Regla de uso: si cambia un dato que la persona está mirando, usar estas funciones; no escribir otra animación.
   Las usa: js/dialogo-clase.js (Nueva clase), js/fila-deslizable.js, js/navegacion.js y las piezas de Cobros.
   ¿Dónde cambio…?
     cuánto duran y con qué rebote ... DURACION, REBOTE y FRENADA, acá abajo
   ============================================================ */
/* milisegundos de cada movimiento */
export const DURACION = { rueda: 340, acomodo: 260, hundido: 320, abre: 260, cierra: 200, despide: 90 };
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

/* Despliegue: la caja crece (o se achica) y el contenido aparece. `caja` tiene que envolver todo lo que se abre. Si se
   toca de nuevo en la mitad, sigue desde donde iba. Deja la caja con `hidden` puesto cuando quedó cerrada */
export function desplegar(caja, abrir) {
  if (!caja) return;
  const anterior = caja.despliegue,
    altoDeAntes = caja.hidden ? 0 : caja.getBoundingClientRect().height;
  anterior?.cancel();
  caja.despliegue = null;
  if (sinMovimiento() || !caja.animate) {
    caja.hidden = !abrir;
    return;
  }
  caja.hidden = false;
  const altoFinal = abrir ? caja.getBoundingClientRect().height : 0;
  caja.style.overflow = 'hidden';
  const animacion = caja.animate(
    [
      { height: altoDeAntes + 'px', opacity: abrir ? 0 : 1 },
      { height: altoFinal + 'px', opacity: abrir ? 1 : 0 }
    ],
    { duration: abrir ? DURACION.abre : DURACION.cierra, easing: FRENADA, fill: 'forwards' }
  );
  caja.despliegue = animacion;
  animacion.onfinish = () => {
    if (!abrir) caja.hidden = true;
    caja.style.overflow = '';
    animacion.cancel();
    caja.despliegue = null;
  };
}

/* Lo que se cierra se va de a poco: queda una copia encima, sin poder tocarse, que se achica hacia donde nació */
export function despedir(caja) {
  if (!caja || caja.hidden || sinMovimiento() || !caja.animate) return;
  const copia = caja.cloneNode(true);
  copia.removeAttribute('id');
  copia.removeAttribute('role');
  copia.setAttribute('aria-hidden', 'true');
  copia.inert = true;
  copia.classList.add('despedida');
  copia.style.pointerEvents = 'none';
  caja.parentNode.appendChild(copia);
  copia
    .animate(
      [
        { opacity: 1, transform: 'scale(1)' },
        { opacity: 0, transform: 'scale(.92)' }
      ],
      { duration: DURACION.despide, easing: 'cubic-bezier(.2, .6, .4, 1)', fill: 'forwards' }
    )
    .finished.then(
      () => copia.remove(),
      () => copia.remove()
    );
}

/* ---------- toda la superficie de un botón responde ---------- */
/* Al apretar, el botón se achica y deja de estar bajo el dedo en los bordes: el navegador manda ese toque a lo de
   atrás. Se anota dónde estaba el botón en reposo y, si el toque terminó ahí, el toque es suyo. */
function cuidarBordes() {
  let apretado = null;
  const olvidar = () => (apretado = null);
  const anotar = evento => {
    const boton = evento.target.closest?.('button');
    apretado = boton && !boton.disabled ? { boton, caja: boton.getBoundingClientRect() } : null;
  };
  const devolver = evento => {
    const toque = apretado;
    apretado = null;
    if (!toque || !evento.isTrusted || toque.boton.contains(evento.target) || !toque.boton.isConnected) return;
    const { left, right, top, bottom } = toque.caja,
      { clientX, clientY } = evento;
    if (clientX < left || clientX > right || clientY < top || clientY > bottom) return;
    evento.stopImmediatePropagation();
    evento.preventDefault();
    toque.boton.dispatchEvent(
      new MouseEvent('click', { bubbles: true, cancelable: true, view: window, detail: 1, clientX, clientY })
    );
  };
  window.addEventListener('pointerdown', anotar, true);
  window.addEventListener('pointercancel', olvidar, true);
  window.addEventListener('keydown', olvidar, true);
  window.addEventListener('click', devolver, true);
}
if (typeof window !== 'undefined') cuidarBordes();
