/* js/arrastre.js — El gesto de "agarrar y soltar" del Calendario (2.3.0).
   Qué hace: en el celular se mantiene apretado 420 ms (si el dedo se corre más de 10 px antes, es desplazamiento); con
   el mouse se despega a los 6 px. Mientras está despegado no se desplaza la pantalla con el dedo; al arrimarse a un
   borde de costado avanza solo (después de un rato) y cerca del borde de arriba o de abajo desplaza de a poco. Escape
   cancela y el toque que sigue no abre nada. Si el toque se corta, queda despegado y se ubica tocando (la sesión
   muestra Cancelar y Listo).
   Qué exporta: iniciarArrastre({ puede, levantar }) y hayArrastre (¿hay algo despegado?).
     puede(evento) devuelve lo que se puede agarrar (o null).
     levantar(cosa, { x, y, tactil, terminar }) devuelve la sesión:
       mover(x, y)            el dedo o el mouse está ahí
       borde(x, y)            'izq' | 'der' | '' (¿está sobre un borde que avanza?)
       marcarBorde(lado, ms)  muestra cómo se llena ese borde ('' = ninguno)
       avanzar(lado)          pasa al día o la semana de al lado
       soltar()               se soltó: aplicar
       quedar()               el toque se cortó: mostrar Cancelar / Listo
       cancelar()             se canceló con Escape
       desplazable()          qué se desplaza hacia arriba o abajo (la página o una lista); sin ella, nada
       alDesplazar()          se desplazó: reacomodar lo que quedó fijo
       cerrar()               sacar todo lo que puso en pantalla
     terminar() la llama la sesión cuando la cierra un botón propio.
   Lo usan: js/mover-clase.js y js/pasar-alumno.js. Cómo se ve: cada uno dibuja lo suyo. */
import { altoFijo } from './encabezado-fijo.js?v=2.3.0';

const APRETAR_MS = 420,
  TOLERANCIA_DEDO = 10,
  TOLERANCIA_MOUSE = 6,
  /* cuánto tarda en avanzar al arrimarse al borde: [primera vez, repetición] */
  BORDE_DEDO = [800, 1100],
  BORDE_MOUSE = [1300, 1300],
  /* desplazamiento vertical: a cuánto del borde de arriba o de abajo empieza, y cuánto avanza como mucho por cuadro */
  ZONA_SCROLL = 90,
  PASO_SCROLL = 10;

let actual = null,
  pendiente = null,
  comeClic = false,
  /* dónde está el dedo o el mouse, y el cuadro pendiente del desplazamiento */
  puntero = null,
  cuadro = 0;

/* ¿hay algo despegado? (para que no se dispare el deslizamiento de día) */
export const hayArrastre = () => !!actual;

/* saca la sesión de la pantalla */
function terminar() {
  if (!actual) return;
  clearTimeout(actual.reloj);
  const { sesion } = actual;
  actual = null;
  cancelAnimationFrame(cuadro);
  cuadro = 0;
  document.documentElement.classList.remove('arrastrando');
  sesion.cerrar();
}
/* despega: crea la sesión y la deja siguiendo el puntero */
function despegar(x, y) {
  const { cosa, tactil, id, levantar } = pendiente;
  clearTimeout(pendiente.reloj);
  pendiente = null;
  const sesion = levantar(cosa, { x, y, tactil, terminar });
  /* no se levantó nada (hay que preguntar algo antes): el clic de soltar no cuenta */
  if (!sesion) {
    comeClic = true;
    return;
  }
  actual = { sesion, tactil, id, lado: '', reloj: 0, quieta: false };
  document.documentElement.classList.add('arrastrando');
  navigator.vibrate?.(30);
  sesion.mover(x, y);
}
/* arranca, sigue o corta la cuenta del borde */
function vigilarBorde(x, y) {
  const lado = actual.sesion.borde(x, y);
  if (lado === actual.lado) return;
  clearTimeout(actual.reloj);
  actual.lado = lado;
  const [primera, repetir] = actual.tactil ? BORDE_DEDO : BORDE_MOUSE;
  actual.sesion.marcarBorde(lado, primera);
  if (!lado) return;
  const avanzar = () => {
    if (!actual) return;
    actual.sesion.avanzar(lado);
    actual.sesion.marcarBorde(lado, repetir);
    actual.reloj = setTimeout(avanzar, repetir);
  };
  actual.reloj = setTimeout(avanzar, primera);
}
/* con algo despegado cerca del borde de arriba o de abajo, desplaza de a poco: más rápido cuanto más al borde */
function desplazar() {
  cuadro = 0;
  const caja = actual && !actual.quieta && actual.sesion.desplazable?.();
  if (!caja) return;
  const { top, bottom } =
      caja === document.scrollingElement ? { top: altoFijo(), bottom: innerHeight } : caja.getBoundingClientRect(),
    abajo = puntero.y - (bottom - ZONA_SCROLL),
    arriba = top + ZONA_SCROLL - puntero.y,
    fuerza = abajo > 0 ? abajo : arriba > 0 ? -arriba : 0;
  if (!fuerza) return;
  const antes = caja.scrollTop,
    paso = Math.sign(fuerza) * Math.ceil(Math.min(1, Math.abs(fuerza) / ZONA_SCROLL) * PASO_SCROLL);
  caja.scrollBy({ top: paso, behavior: 'instant' });
  if (caja.scrollTop !== antes) {
    actual.sesion.alDesplazar?.();
    actual.sesion.mover(puntero.x, puntero.y);
  }
  cuadro = requestAnimationFrame(desplazar);
}
/* el puntero bajó: si hay algo para agarrar, empieza a contar */
function alBajar(e, puede, levantar) {
  comeClic = false;
  if (e.button > 0 || actual?.quieta === false) return;
  if (actual) {
    /* quedó despegado por un corte: tocar ubica (los botones propios se atienden solos) */
    if (!e.target.closest('[data-arrastre]')) actual.sesion.mover(e.clientX, e.clientY);
    return;
  }
  const cosa = puede(e);
  if (!cosa) return;
  const tactil = e.pointerType !== 'mouse';
  pendiente = { cosa, tactil, id: e.pointerId, x: e.clientX, y: e.clientY, levantar, reloj: 0 };
  if (tactil) pendiente.reloj = setTimeout(() => pendiente && despegar(pendiente.x, pendiente.y), APRETAR_MS);
}
/* el puntero se movió */
function alMover(e) {
  if (pendiente && e.pointerId === pendiente.id) {
    const corrido = Math.hypot(e.clientX - pendiente.x, e.clientY - pendiente.y);
    if (!pendiente.tactil && corrido > TOLERANCIA_MOUSE) despegar(e.clientX, e.clientY);
    else if (pendiente.tactil && corrido > TOLERANCIA_DEDO) {
      clearTimeout(pendiente.reloj);
      pendiente = null;
    }
    return;
  }
  if (!actual || actual.quieta || e.pointerId !== actual.id) return;
  actual.sesion.mover(e.clientX, e.clientY);
  vigilarBorde(e.clientX, e.clientY);
  puntero = { x: e.clientX, y: e.clientY };
  cuadro = cuadro || requestAnimationFrame(desplazar);
}
/* el puntero subió (soltar) o el navegador lo cortó (quedar) */
function alSubir(e, cortado) {
  if (pendiente && e.pointerId === pendiente.id) {
    clearTimeout(pendiente.reloj);
    pendiente = null;
    return;
  }
  if (!actual || e.pointerId !== actual.id) return;
  e.stopPropagation();
  comeClic = true;
  if (actual.quieta) return;
  clearTimeout(actual.reloj);
  actual.sesion.marcarBorde('', 0);
  actual.lado = '';
  if (cortado) {
    actual.quieta = true;
    actual.sesion.quedar();
    return;
  }
  const { sesion } = actual;
  /* 'quedar' = soltó sin elegir y lo levantado sigue en la pantalla para elegir tocando */
  if (sesion.soltar() === 'quedar') {
    actual.quieta = true;
    sesion.quedar();
    return;
  }
  terminar();
}

/* una sola vez por cada cosa que se puede agarrar */
export function iniciarArrastre({ puede, levantar }) {
  /* en captura sobre window: así corre antes que el deslizamiento de día y que los clics de index.html */
  addEventListener('pointerdown', e => alBajar(e, puede, levantar), true);
  if (iniciarArrastre.listo) return;
  iniciarArrastre.listo = true;
  addEventListener('pointermove', alMover, true);
  addEventListener('pointerup', e => alSubir(e, false), true);
  addEventListener('pointercancel', e => alSubir(e, true), true);
  addEventListener(
    'click',
    e => {
      if (e.target.closest?.('[data-arrastre]')) return;
      if (comeClic || actual) {
        e.stopPropagation();
        e.preventDefault();
        comeClic = false;
      }
    },
    true
  );
  addEventListener(
    'keydown',
    e => {
      if (e.key !== 'Escape' || !actual) return;
      e.stopPropagation();
      e.preventDefault();
      actual.sesion.cancelar?.();
      terminar();
    },
    true
  );
  /* con algo despegado, el dedo no desplaza la pantalla ni abre el menú del navegador */
  document.addEventListener('touchmove', e => actual && !actual.quieta && e.preventDefault(), { passive: false });
  addEventListener('contextmenu', e => (actual || pendiente) && e.preventDefault(), true);
  addEventListener('hashchange', terminar);
}
