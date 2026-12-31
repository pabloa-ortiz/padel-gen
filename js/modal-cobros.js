// js/modal-cobros.js — la ventana (modal) de Cobros: una sola, reusable (2.2.0).
// Qué hace: encabezado fijo (título, monto, ⋯ y cruz), el medio que se desliza y, abajo y fijo, "Guardar cambios".
//   Nada se guarda hasta tocarlo (gris si no hay cambios o no hay conexión). Cerrar con cambios (cruz, Escape o tocando
//   afuera) pregunta antes. Los de solo lectura no tienen pie.
// Qué exporta: abrirModal(definicion), refrescarModal() (llegaron datos nuevos), cerrarModal (preguntando si hay
//   cambios), cerrarModalYa (sin preguntar), modalAbierto(), preguntar (una pregunta al frente) y sinConexion.
// La definición es un objeto:
//   vista()   devuelve { sobre, titulo, extra, monto, signo, etiqueta, cuerpo, guardar, ficha, volver }
//   clic(el)  un botón del cuerpo con data-mc (el.dataset.mc es la acción)
//   sucio()   ¿hay cambios sin guardar?     guardar()  devuelve una promesa
//   resumen() opcional: { texto, telefono } para el menú ⋯ (Copiar resumen / Enviar por WhatsApp)
//   volverA   selector del botón que abrió (para devolverle el foco al cerrar)
// Ojo: los botones de adentro se manejan acá (data-mc); los data-a de la ficha del alumno sí llegan al escuchador de
//   index.html. Qué usa: js/util.js, js/iconos.js, js/movimiento.js, js/comunes.js. Quién lo usa: las vistas de Cobros.
import { $, escaparHtml } from './util.js?v=2.2.0';
import { icono } from './iconos.js?v=2.2.0';
import { rodar, despedir } from './movimiento.js?v=2.2.0';
import { mostrarAviso, PUNTOS_SVG, numeroWhatsApp } from './comunes.js?v=2.2.0';

/* ¿el navegador avisa que no hay internet? */
export const sinConexion = () => navigator.onLine === false;
let actual = null,
  guardando = false;

/* la ventana (se crea una vez, fuera de #main) */
function ventana() {
  let dialogo = $('#cobm');
  if (dialogo) return dialogo;
  dialogo = document.createElement('dialog');
  dialogo.id = 'cobm';
  dialogo.className = 'cobm';
  dialogo.setAttribute('aria-labelledby', 'cobmT');
  dialogo.innerHTML = `<div class="cobm-hoja"><header class="cobm-cab"></header><div class="cobm-cuerpo"></div><footer
  class="cobm-pie" hidden><button type="button" class="pri lg" data-mc="guardar">Guardar cambios</button></footer></div>
  <div class="cobm-frente"></div><div class="cobm-menu menu vidrio" role="menu" hidden></div>`;
  dialogo.addEventListener('click', alHacerClic);
  dialogo.addEventListener('keydown', alTeclear);
  /* Escape del sistema (el teclado ya lo frena alTeclear; esto es por las dudas) */
  dialogo.addEventListener('cancel', e => e.preventDefault());
  document.body.appendChild(dialogo);
  return dialogo;
}
/* ¿hay una ventana de Cobros abierta? */
export const modalAbierto = () => !!actual;
/* abre la ventana con esa definición (si ya había una, la reemplaza) */
export function abrirModal(definicion) {
  const dialogo = ventana();
  actual = definicion;
  cerrarMenu(true);
  cerrarPregunta();
  dibujar(true);
  if (!dialogo.open) dialogo.showModal();
  /* el cartel de avisos va adentro, si no queda tapado */
  dialogo.appendChild($('#toast'));
  dialogo.querySelector('.cobm-cerrar')?.focus({ preventScroll: true });
}
/* vuelve a dibujar sin perder el desplazamiento, el foco ni las animaciones de los números */
export function refrescarModal() {
  if (actual && ventana().open) dibujar(false);
}
/* dibuja la ventana: deCero = recién abierta (arriba de todo y sin animar números) */
function dibujar(deCero) {
  const dialogo = ventana(),
    cuerpo = dialogo.querySelector('.cobm-cuerpo'),
    vista = actual.vista();
  if (!vista) return cerrarModalYa();
  const foco = document.activeElement,
    focoK = foco && dialogo.contains(foco) ? [foco.dataset.mc, foco.dataset.k, foco.dataset.a, foco.dataset.id] : null,
    scroll = cuerpo.scrollTop,
    numeros = new Map([...dialogo.querySelectorAll('[data-rueda]')].map(e => [e.dataset.rueda, e.textContent]));
  dialogo.querySelector('.cobm-cab').innerHTML = cabeceraHtml(vista);
  /* la línea bajo el nombre se dibuja solo al abrir, no con cada cambio */
  dialogo.querySelector('.cobm-cab').classList.toggle('recien', deCero);
  cuerpo.innerHTML = vista.cuerpo;
  dialogo.querySelector('.cobm-hoja').classList.toggle('es-ficha', !!vista.ficha);
  const pie = dialogo.querySelector('.cobm-pie'),
    boton = pie.querySelector('button');
  pie.hidden = !vista.guardar;
  boton.disabled = guardando || sinConexion() || !actual.sucio?.();
  if (deCero) {
    cuerpo.scrollTop = 0;
    return;
  }
  cuerpo.scrollTop = scroll;
  dialogo.querySelectorAll('[data-rueda]').forEach(e => {
    if (numeros.has(e.dataset.rueda)) rodar(e, numeros.get(e.dataset.rueda));
  });
  if (focoK) {
    const [mc, k, a, id] = focoK,
      nuevo = [...dialogo.querySelectorAll('button, a')].find(
        e => e.dataset.mc === mc && e.dataset.k === k && e.dataset.a === a && e.dataset.id === id
      );
    nuevo?.focus({ preventScroll: true });
  }
}
/* el encabezado: título, ⋯, cruz y el monto grande */
function cabeceraHtml({ sobre, titulo, extra = '', monto, signo = '', etiqueta = '', volver }) {
  const tono = signo === '+' ? ' monto-entra' : signo === '−' ? ' monto-sale' : '';
  return `<div class="cobm-titulos">${
    volver
      ? `<button type="button" class="ic cerrar-plano cobm-volver" data-mc="volver" aria-label="Volver">${icono(
          'siguiente',
          20
        )}</button>`
      : ''
  }<div class="cobm-nombre">${sobre ? `<span class="cobm-sobre">${escaparHtml(sobre)}</span>` : ''}<div
  class="cobm-linea"><h2 id="cobmT">${titulo}</h2>${extra}</div></div>${
    actual.resumen && !volver
      ? `<button type="button" class="ic cerrar-plano cobm-mas" data-mc="menu" aria-haspopup="menu"
  aria-expanded="false" aria-label="Compartir el resumen">${PUNTOS_SVG}</button>`
      : ''
  }<button type="button" class="ic cerrar-plano cobm-cerrar" data-mc="cerrar" aria-label="Cerrar">${icono(
    'quitar',
    22
  )}</button></div>${
    monto === undefined
      ? ''
      : `<div class="cobm-monto"><span class="cobm-gran-caja"><span class="cobm-gran${tono}" data-rueda="total">${
          signo ? signo + ' ' : ''
        }${escaparHtml(monto)}</span></span>${etiqueta}</div>`
  }`;
}
/* ---------- cerrar y guardar ---------- */
export function cerrarModalYa() {
  if (!actual) return;
  const volverA = actual.volverA;
  actual = null;
  const dialogo = $('#cobm');
  cerrarMenu(true);
  cerrarPregunta();
  document.body.appendChild($('#toast'));
  if (dialogo?.open) dialogo.close();
  if (volverA) document.querySelector(volverA)?.focus({ preventScroll: true });
}
/* cierra preguntando si quedan cambios sin guardar; `despues` corre cuando ya cerró (o dejó de tener cambios) */
export function cerrarModal(despues) {
  if (!actual) return despues?.();
  const seguir = () => {
    cerrarModalYa();
    despues?.();
  };
  if (!actual.sucio?.()) return seguir();
  preguntarPorCambios(seguir);
}
/* "¿Guardar los cambios?": Guardar, Descartar o Seguir editando. `despues` corre si se guardó o descartó */
export function preguntarPorCambios(despues) {
  preguntar({
    titulo: '¿Guardar los cambios?',
    opciones: [
      ['Guardar', 'pri', () => guardar(despues)],
      [
        'Descartar',
        'ghost',
        () => {
          actual?.descartar?.();
          despues();
        }
      ],
      ['Seguir editando', 'ghost', null]
    ]
  });
}
/* guarda el borrador y después cierra (o corre `despues`) */
function guardar(despues) {
  if (!actual || guardando) return;
  if (sinConexion()) return mostrarAviso('Sin conexión: para guardar, conectate.');
  const definicion = actual;
  guardando = true;
  definicion
    .guardar()
    .then(() => {
      definicion.descartar?.();
      if (actual !== definicion) return;
      if (despues) despues();
      else cerrarModalYa();
    })
    .catch(() => {})
    .finally(() => {
      guardando = false;
      refrescarModal();
    });
}
/* ---------- preguntas al frente ---------- */
/* opciones: [[texto, clase del botón, qué hacer (null = solo cerrar)]] */
export function preguntar({ titulo, texto = '', opciones }) {
  const frente = ventana().querySelector('.cobm-frente');
  frente.innerHTML = `<div class="salida-m"><button type="button" class="salida-velo" data-mc="seguir" tabindex="-1"
  aria-label="Cerrar la pregunta"></button><div class="salida" role="alertdialog" aria-modal="true"
  aria-label="${escaparHtml(titulo)}"><b>${escaparHtml(titulo)}</b>${
    texto ? `<p>${escaparHtml(texto)}</p>` : ''
  }<div class="acts">${opciones
    .map(([t, clase], i) => `<button type="button" class="${clase}" data-mc="respuesta" data-k="${i}">${t}</button>`)
    .join('')}</div></div></div>`;
  frente.opciones = opciones;
  frente.anterior = document.activeElement;
  frente.querySelector('.acts button:last-child').focus({ preventScroll: true });
}
/* saca la pregunta del frente; devuelve true si había una */
function cerrarPregunta() {
  const frente = $('#cobm .cobm-frente');
  if (!frente?.firstChild) return false;
  frente.innerHTML = '';
  if (frente.anterior?.isConnected) frente.anterior.focus({ preventScroll: true });
  return true;
}
/* ---------- menú ⋯ ---------- */
const menuDeAdentro = () => $('#cobm .cobm-menu');
/* cierra el menú ⋯; devuelve true si estaba abierto */
function cerrarMenu(sinAnimar) {
  const menu = menuDeAdentro();
  if (!menu || menu.hidden) return false;
  if (!sinAnimar) despedir(menu);
  menu.hidden = true;
  menu.innerHTML = '';
  clearTimeout(menu.espera);
  $('#cobm .cobm-mas')?.setAttribute('aria-expanded', 'false');
  return true;
}
/* una opción del menú ⋯ */
const opcionHtml = (etiqueta, atributos, nombreIcono, texto) =>
  `<${etiqueta} class="menu-op" role="menuitem" ${atributos}><span class="menu-ic">${icono(
    nombreIcono,
    20
  )}</span><span class="menu-tx">${texto}</span></${etiqueta}>`;
/* abre el menú ⋯ debajo de su botón */
function abrirMenu(boton) {
  if (cerrarMenu()) return;
  const menu = menuDeAdentro(),
    { texto, telefono } = actual.resumen(),
    tel = numeroWhatsApp(telefono),
    url = `https://wa.me/${tel}?text=${encodeURIComponent(texto)}`;
  menu.innerHTML =
    opcionHtml('button', 'type="button" data-mc="copiar"', 'copiar', 'Copiar resumen') +
    opcionHtml(
      'a',
      `href="${escaparHtml(url)}" target="_blank" rel="noopener" data-mc="whatsapp"`,
      'mensaje',
      'Enviar por WhatsApp'
    );
  menu.hidden = false;
  menu.texto = texto;
  boton.setAttribute('aria-expanded', 'true');
  const caja = boton.getBoundingClientRect(),
    ancho = menu.offsetWidth,
    izquierda = Math.max(8, Math.min(caja.right - ancho, innerWidth - ancho - 8));
  menu.style.left = izquierda + 'px';
  menu.style.top = caja.bottom + 8 + 'px';
  menu.style.transformOrigin = `${caja.left + caja.width / 2 - izquierda}px 0`;
  menu.querySelector('.menu-op').focus({ preventScroll: true });
}
/* "Copiar resumen": copia, avisa "Copiado" y cierra */
function copiar(opcion) {
  const menu = menuDeAdentro();
  const fallo = () => {
    cerrarMenu();
    mostrarAviso('No se pudo copiar. Probá enviarlo por WhatsApp.');
  };
  if (!navigator.clipboard?.writeText) return fallo();
  navigator.clipboard.writeText(menu.texto).then(() => {
    opcion.innerHTML = `<span class="menu-ic">${icono('listo', 20)}</span><span class="menu-tx">Copiado</span>`;
    menu.espera = setTimeout(() => cerrarMenu(), 900);
  }, fallo);
}
/* ---------- clics y teclado ---------- */
function alHacerClic(e) {
  const menu = menuDeAdentro();
  if (!menu.hidden && !e.target.closest('.cobm-menu, .cobm-mas')) {
    cerrarMenu();
    return;
  }
  const boton = e.target.closest('[data-mc]');
  if (!boton) {
    /* tocar afuera de la hoja cierra */
    if (e.target === e.currentTarget) cerrarModal();
    else if (actual?.clic && e.target.closest('[data-a]')) actual.clic(e.target.closest('[data-a]'), e);
    return;
  }
  const accion = boton.dataset.mc,
    frente = $('#cobm .cobm-frente');
  if (accion === 'cerrar') cerrarModal();
  else if (accion === 'seguir') cerrarPregunta();
  else if (accion === 'respuesta') {
    const [, , hacer] = frente.opciones[+boton.dataset.k];
    cerrarPregunta();
    hacer?.();
  } else if (accion === 'guardar') guardar();
  else if (accion === 'menu') abrirMenu(boton);
  else if (accion === 'copiar') copiar(boton);
  else if (accion === 'whatsapp') setTimeout(() => cerrarMenu(), 0);
  else actual?.clic?.(boton, e);
}
/* Escape cierra de adentro hacia afuera y las flechas recorren el menú */
function alTeclear(e) {
  if (e.key !== 'Escape') {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      const opciones = [...menuDeAdentro().querySelectorAll('[role=menuitem]')];
      if (!opciones.length) return;
      e.preventDefault();
      const i = opciones.indexOf(document.activeElement) + (e.key === 'ArrowDown' ? 1 : -1);
      opciones[(i + opciones.length) % opciones.length].focus();
    }
    return;
  }
  e.preventDefault();
  e.stopPropagation();
  if (cerrarMenu()) return $('#cobm .cobm-mas')?.focus();
  if (cerrarPregunta()) return;
  cerrarModal();
}
addEventListener('online', refrescarModal);
addEventListener('offline', refrescarModal);
