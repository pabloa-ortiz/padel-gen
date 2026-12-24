/* Animaciones de la grilla Semana (etapa 5d): marquesina de texto, carrusel de clases superpuestas y deslizar con el
   dedo.
   Qué exporta: iniciarMarquesina / detenerMarquesina (marquesina WAAPI: con el mouse sobre una tarjeta se deslizan los
   renglones cortados con "…"; quieta si hay "reducir movimiento"),
   moverCarrusel (pasar de tarjeta en un carrusel, con animación), deslizamientoConsumido (¿el último toque fue un
   deslizamiento? entonces el clic no abre nada),
   CONSULTA_SIN_HOVER (celular o pantalla táctil) e iniciarEfectos (recibe cerrarCancelacionRapida para cerrar el
   cartelito de cancelar al mover el carrusel).
   Usa: js/estado.js (estado). No importa ninguna vista (así no hay imports en círculo).
   Los listeners de mouse y dedo (pointerover, pointerout, pointerdown, pointerup, pointercancel) se registran al cargar
   este archivo.
   Lo usa: index.html (clics en las flechas del carrusel) y js/vistas/semana.js indirectamente (las clases .mq, .mi,
   .ev.car que dibuja). */
import { estado } from './estado.js?v=1.4.1';

/* función que cierra el cartelito de cancelar; la entrega index.html con iniciarEfectos */
let cerrarCancelacionRapida = () => {};
/* recibe desde index.html lo que estos efectos necesitan de afuera */
export const iniciarEfectos = opciones => {
  if (opciones?.cerrarCancelacionRapida) cerrarCancelacionRapida = opciones.cerrarCancelacionRapida;
};
/* devuelve true una sola vez después de un deslizamiento (para ignorar el clic que lo sigue) */
export const deslizamientoConsumido = () => {
  if (carruselDeslizado) {
    carruselDeslizado = false;
    return true;
  }
  return false;
};

/* carrusel: pasar de tarjeta con las flechas o deslizando con el dedo */
export const CONSULTA_SIN_HOVER = matchMedia('(hover: none)');
let carruselDeslizado = false;
/* pasa a la tarjeta anterior (d = -1) o siguiente (d = 1) del carrusel, con animación */
export function moverCarrusel(car, direccion) {
  if (!car) return;
  cerrarCancelacionRapida();
  const tarjetas = [...car.querySelectorAll(':scope>.cs')],
    cantidad = tarjetas.length,
    cur = tarjetas.findIndex(x => !x.hidden),
    indiceNuevo = (((cur + direccion) % cantidad) + cantidad) % cantidad;
  if (indiceNuevo === cur) return;
  detenerMarquesina(car);
  tarjetas.forEach((x, i) => (x.hidden = i !== indiceNuevo));
  estado.carruseles[car.dataset.car] = { id: tarjetas[indiceNuevo].dataset.id, i: indiceNuevo };
  car.querySelector('.cnav .cc').textContent = `${indiceNuevo + 1}/${cantidad}`;
  car.querySelector('[data-cv="-1"]').setAttribute('aria-label', `Clase anterior (${indiceNuevo + 1} de ${cantidad})`);
  car.querySelector('[data-cv="1"]').setAttribute('aria-label', `Clase siguiente (${indiceNuevo + 1} de ${cantidad})`);
  const tarjeta = tarjetas[indiceNuevo];
  if (CONSULTA_MENOS_MOVIMIENTO.matches)
    tarjeta.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 120, easing: 'ease-out' });
  else
    tarjeta.animate(
      [
        { transform: `translateX(${direccion > 0 ? 24 : -24}px)`, opacity: 0.3 },
        { transform: 'translateX(0)', opacity: 1 }
      ],
      { duration: 180, easing: 'cubic-bezier(.2,.7,.2,1)' }
    );
  if (car.matches(':hover')) iniciarMarquesina(car);
}
let temporizadorCarrusel = null;
document.addEventListener('pointerdown', e => {
  if (e.pointerType === 'mouse') return;
  const car = e.target.closest?.('.ev.car');
  temporizadorCarrusel = car && !e.target.closest('[data-cv],.cx') ? { car, x: e.clientX, y: e.clientY } : null;
});
document.addEventListener('pointerup', e => {
  if (!temporizadorCarrusel) return;
  const toque = temporizadorCarrusel;
  temporizadorCarrusel = null;
  const dx = e.clientX - toque.x,
    dy = e.clientY - toque.y;
  if (Math.abs(dx) > 40 && Math.abs(dx) > Math.abs(dy)) {
    moverCarrusel(toque.car, dx < 0 ? 1 : -1);
    carruselDeslizado = true;
    setTimeout(() => {
      carruselDeslizado = false;
    }, 400);
  }
});
document.addEventListener('pointercancel', () => {
  temporizadorCarrusel = null;
});

/* marquesina: con el mouse sobre una tarjeta, se deslizan solo los renglones cortados con "…" */
const CONSULTA_CON_HOVER = matchMedia('(hover:hover) and (pointer:fine)'),
  CONSULTA_MENOS_MOVIMIENTO = matchMedia('(prefers-reduced-motion: reduce)');
/* con el mouse sobre una tarjeta, desliza los textos cortados con '…' para poder leerlos */
export function iniciarMarquesina(tarjeta) {
  if (!CONSULTA_CON_HOVER.matches || CONSULTA_MENOS_MOVIMIENTO.matches) return;
  tarjeta.querySelectorAll('.cw,.cn').forEach(r => {
    const marco = r.querySelector('.mq'),
      texto = r.querySelector('.mi');
    if (!marco || !texto) return;
    let over = texto.scrollWidth - texto.clientWidth;
    const nombre = texto.querySelector('.nm');
    if (nombre) over += nombre.scrollWidth - nombre.clientWidth;
    if (over < 2) return;
    r.classList.add('run');
    const sobrante = texto.offsetWidth - marco.clientWidth + 2;
    if (sobrante < 3) {
      r.classList.remove('run');
      return;
    }
    const duracion = (sobrante / 40) * 1000,
      pausaInicial = 600,
      pausaFinal = 1000,
      back = Math.max(400, duracion / 2),
      tot = pausaInicial + duracion + pausaFinal + back,
      desplazamiento = `translateX(${-sobrante}px)`;
    texto._mq = texto.animate(
      [
        { transform: 'translateX(0)', offset: 0 },
        { transform: 'translateX(0)', offset: pausaInicial / tot },
        { transform: desplazamiento, offset: (pausaInicial + duracion) / tot },
        { transform: desplazamiento, offset: (pausaInicial + duracion + pausaFinal) / tot },
        { transform: 'translateX(0)', offset: 1 }
      ],
      { duration: tot, iterations: Infinity, easing: 'linear' }
    );
  });
}
/* frena el deslizamiento de los textos de la tarjeta y los deja en su lugar */
export function detenerMarquesina(tarjeta) {
  tarjeta.querySelectorAll('.run').forEach(r => {
    const texto = r.querySelector('.mi');
    texto?._mq?.cancel();
    if (texto) texto._mq = null;
    r.classList.remove('run');
  });
}
document.addEventListener('pointerover', e => {
  if (e.pointerType !== 'mouse') return;
  const tarjeta = e.target.closest?.('.ev');
  if (tarjeta && !tarjeta.contains(e.relatedTarget)) iniciarMarquesina(tarjeta);
});
document.addEventListener('pointerout', e => {
  const tarjeta = e.target.closest?.('.ev');
  if (tarjeta && !tarjeta.contains(e.relatedTarget)) detenerMarquesina(tarjeta);
});
