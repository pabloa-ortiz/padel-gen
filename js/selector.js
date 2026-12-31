/* ============================================================================
   js/selector.js — La lista desplegable propia de Padel Gen para los <select> (2.0 · detalles finales).

   Qué hace: cuando se toca un <select> (filtros, ordenar, horas, sedes…) en vez de la lista del navegador abre
             una lista con el diseño de la app: en la compu un panel de vidrio pegado al campo, con la opción elegida
             en una píldora de acento; en el celular una hoja que sube desde abajo con el título del campo.
   Qué exporta: iniciarSelectores() (se llama una sola vez desde index.html).
   Cómo anda: el <select> sigue siendo el de siempre. Al elegir, esta lista le pone el valor y dispara los eventos
              "input" y "change", así que el resto del código no se entera. Un <select> con data-nativo, múltiple o
              apagado queda con la lista del navegador.
   Teclado y lector de pantalla: Enter, Espacio, Alt+↓ o F4 sobre el campo abren la lista; adentro ↑ ↓ Inicio Fin
              mueven, Enter o Espacio eligen, Esc y Tab cierran. Es un role="listbox" con role="option" y aria-selected.
   Quién lo usa: index.html.
   ¿Dónde cambio…? el aspecto → sección "Lista desplegable" de css/estilos.css · cuándo es hoja y cuándo panel →
                   esCelular() acá abajo (menos de 900 px, igual que la navegación).
   ============================================================================ */
import { escaparHtml } from './util.js?v=2.2.0';

let abierta = null; // { select, caja, cerrar } mientras haya una lista abierta

/* ¿pantalla de celular? (la misma regla que la navegación: menos de 900 px) */
const esCelular = () => matchMedia('(max-width: 899px)').matches;
/* ¿este <select> usa la lista propia? */
const usaListaPropia = el =>
  el instanceof HTMLSelectElement && !el.multiple && !el.disabled && !el.hasAttribute('data-nativo');
/* el título de la hoja: el aria-label del campo o el texto de su <label> sin las opciones */
function tituloDelCampo(select) {
  const propio = select.getAttribute('aria-label');
  if (propio) return propio;
  const rotulo = select.closest('label');
  if (!rotulo) return '';
  const copia = rotulo.cloneNode(true);
  copia.querySelectorAll('select, .solo-lectores').forEach(nodo => nodo.remove());
  return copia.textContent.replace(/\s+/g, ' ').trim();
}
/* una opción de la lista como botón */
function opcionHtml(opcion, indice) {
  const elegida = opcion.selected,
    apagada = opcion.disabled;
  return `<button type="button" class="sel-op${elegida ? ' on' : ''}" role="option" data-i="${indice}"
    aria-selected="${elegida}"${apagada ? ' aria-disabled="true" disabled' : ''} tabindex="-1"><span>${escaparHtml(
      opcion.textContent
    )}</span>${elegida ? '<i class="sel-tilde" aria-hidden="true"></i>' : ''}</button>`;
}
/* cierra la lista abierta; con devolverFoco vuelve el foco al campo */
function cerrarLista(devolverFoco = true) {
  if (!abierta) return;
  const { select, caja } = abierta;
  abierta = null;
  caja.classList.add('saliendo');
  setTimeout(() => caja.remove(), 140);
  select.removeAttribute('aria-expanded');
  if (devolverFoco && select.isConnected) select.focus({ preventScroll: true });
}
/* pone el valor elegido en el <select> y avisa como lo haría el navegador */
function elegir(select, indice) {
  const opcion = select.options[indice];
  if (!opcion || opcion.disabled) return;
  const cambio = select.selectedIndex !== indice;
  select.selectedIndex = indice;
  cerrarLista();
  if (!cambio) return;
  select.dispatchEvent(new Event('input', { bubbles: true }));
  select.dispatchEvent(new Event('change', { bubbles: true }));
}
/* ubica el panel de la compu pegado al campo: abajo si entra, si no arriba */
function ubicarPanel(panel, select, ancla = select) {
  const campo = ancla.getBoundingClientRect();
  panel.style.minWidth = Math.max(campo.width, 200) + 'px';
  panel.style.left = Math.min(campo.left, innerWidth - panel.offsetWidth - 8) + 'px';
  const alto = panel.offsetHeight,
    abajo = innerHeight - campo.bottom - 12,
    arriba = campo.top - 12;
  if (alto > abajo && arriba > abajo) {
    panel.style.maxHeight = Math.min(alto, arriba) + 'px';
    panel.style.top = campo.top - Math.min(alto, arriba) - 6 + 'px';
  } else {
    panel.style.maxHeight = Math.max(160, Math.min(alto, abajo)) + 'px';
    panel.style.top = campo.bottom + 6 + 'px';
  }
}
/* mueve el foco a la opción de al lado (paso 1 o -1) o a un extremo (paso 'inicio' o 'fin') */
function moverFoco(lista, paso) {
  const ops = [...lista.querySelectorAll('.sel-op:not([disabled])')];
  if (!ops.length) return;
  const ahora = ops.indexOf(document.activeElement);
  let destino = ahora + paso;
  if (paso === 'inicio') destino = 0;
  else if (paso === 'fin') destino = ops.length - 1;
  else if (ahora < 0) destino = paso > 0 ? 0 : ops.length - 1;
  ops[Math.max(0, Math.min(ops.length - 1, destino))].focus();
}
/* teclas adentro de la lista abierta */
function alTeclearEnLista(e, select, lista) {
  const PASOS = { ArrowDown: 1, ArrowUp: -1, Home: 'inicio', End: 'fin' };
  if (e.key in PASOS) {
    e.preventDefault();
    moverFoco(lista, PASOS[e.key]);
  } else if (e.key === 'Escape') {
    e.preventDefault();
    e.stopPropagation();
    cerrarLista();
  } else if (e.key === 'Tab') cerrarLista(false);
}
/* abre la lista del <select>: panel en la compu, hoja en el celular */
function abrirLista(select, ancla = select, tituloPropio = '') {
  cerrarLista(false);
  const celular = esCelular(),
    titulo = tituloPropio || tituloDelCampo(select),
    opciones = [...select.options].map(opcionHtml).join('');
  const caja = document.createElement('div');
  caja.className = 'sel-caja ' + (celular ? 'sel-celu' : 'sel-compu');
  caja.innerHTML = `<div class="sel-velo" data-sel="velo"></div><div class="sel-lista vidrio" role="listbox"
    aria-label="${escaparHtml(titulo || 'Opciones')}">${
      celular ? `<div class="sel-asa" aria-hidden="true"></div><h3 class="sel-titulo">${escaparHtml(titulo)}</h3>` : ''
    }<div class="sel-ops">${opciones}</div></div>`;
  (select.closest('dialog[open]') || document.body).appendChild(caja);
  const lista = caja.querySelector('.sel-lista');
  if (!celular) ubicarPanel(lista, select, ancla);
  select.setAttribute('aria-expanded', 'true');
  abierta = { select, caja };
  caja.addEventListener('click', e => {
    const op = e.target.closest('.sel-op');
    if (op) elegir(select, +op.dataset.i);
    else if (e.target.dataset.sel === 'velo') cerrarLista();
  });
  caja.addEventListener('keydown', e => alTeclearEnLista(e, select, lista));
  const elegida = lista.querySelector('.sel-op.on') || lista.querySelector('.sel-op:not([disabled])');
  elegida?.focus({ preventScroll: true });
  elegida?.scrollIntoView({ block: 'center' });
}
/* abre la lista de un <select> desde otro elemento visible (`ancla`), por ejemplo la hora de "Nueva clase" cuando el
   <select> está oculto */
export const abrirSelectorDesde = (select, ancla, titulo) =>
  usaListaPropia(select) && abrirLista(select, ancla, titulo);
/* iniciarSelectores: conecta los toques y el teclado de todos los <select> de la página */
export function iniciarSelectores() {
  let ultimoToque = 0; // un toque en el celular dispara touchend y después mousedown: se abre una sola vez
  const alTocar = e => {
    const select = e.target.closest?.('select');
    if (!select || !usaListaPropia(select)) return;
    e.preventDefault();
    if (e.type === 'mousedown' && Date.now() - ultimoToque < 700) return;
    if (e.type === 'touchend') ultimoToque = Date.now();
    abierta?.select === select ? cerrarLista() : abrirLista(select);
  };
  document.addEventListener('mousedown', alTocar, true);
  document.addEventListener('touchend', alTocar, { capture: true, passive: false });
  document.addEventListener(
    'keydown',
    e => {
      const select = e.target instanceof HTMLSelectElement ? e.target : null;
      if (!select || !usaListaPropia(select)) return;
      if (['Enter', ' ', 'F4'].includes(e.key) || (e.key === 'ArrowDown' && e.altKey)) {
        e.preventDefault();
        abrirLista(select);
      }
    },
    true
  );
  window.addEventListener('resize', () => cerrarLista(false));
  document.addEventListener(
    'scroll',
    e => !abierta?.caja.contains(e.target) && !esCelular() && cerrarLista(false),
    true
  );
}
