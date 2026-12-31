/* js/navegacion.js — La navegación de la app (2.0, C1): la barra de secciones, la burbuja, los tres menús y el desliz.
   Qué hace:
     · Barra: abajo en el celular (menos de 900 px) y al costado en la compu. Es UNA sola barra (<nav id="barra"> en
       index.html); el CSS (sección "Navegación" de css/estilos.css) la acomoda según el ancho.
     · Burbuja: la píldora del color de la academia que marca la sección elegida y se desliza a la nueva.
     · Tres menús chicos: el del perfil (iniciales), "Más opciones" (⋯) y "Nueva…" (+). Los tres usan el mismo cuadro
       (#menu): un solo menú abierto a la vez; se cierran con Esc, tocando afuera o al elegir una opción.
     · Desliz al cambiar de sección, franja de vidrio con el título al bajar (celular) y "Agrandar menú" (compu
       angosta).
   Qué exporta: iniciarNavegacion (deja andando los clics y el teclado; recibe de index.html lo que no puede importar
     sin dar vueltas: permitidas, cambiarVista, nuevaClase y nuevoAlumno), dibujarNavegacion (la repinta según el rol
     y la sección), actualizarFranja (copia el título a la franja de arriba), cerrarMenus (la llama
     cerrarTodosLosDialogos de index.html) y abrirNovedades (diálogo #nov).
   Usa: js/estado.js, js/util.js, js/iconos.js, js/reglas.js (esStaff), js/version.js (APP_VERSION y NOVEDADES),
     js/firebase.js (salir), js/vistas/bienvenida.js (abrirBienvenida) y js/comunes.js (perfilActual, inicialesDe…).
   Quién lo usa: index.html (dibujar() llama a dibujarNavegacion; iniciarNavegacion se llama una vez al arrancar).
   Dónde cambio…
     · qué secciones ve cada rol → pestanasPermitidas() en index.html (y, para la barra, el atributo data-para de cada
       <a data-tab> en index.html: "equipo", "alumno" o "todos");
     · el nombre o el ícono de una sección de la barra → el <a data-tab="…"> en index.html (data-ico = el ícono);
     · lo que dice cada menú → las funciones menuPerfil, menuMas y menuNueva de este archivo;
     · qué hace cada opción de un menú → accionDeMenu, más abajo;
     · colores, medidas y movimiento → css/estilos.css, sección "Navegación 2.0". */
import { $, escaparHtml } from './util.js?v=2.2.0';
import { estado, almacenLocal } from './estado.js?v=2.2.0';
import { icono } from './iconos.js?v=2.2.0';
import { despedir } from './movimiento.js?v=2.2.0';
import { esStaff } from './reglas.js?v=2.2.0';
import { APP_VERSION, NOVEDADES } from './version.js?v=2.2.0';
import { salir } from './firebase.js?v=2.2.0';
import { abrirBienvenida } from './vistas/bienvenida.js?v=2.2.0';
import {
  perfilActual,
  inicialesDe,
  hayNovedadesSinVer,
  CLAVE_NOVEDADES_VISTAS,
  PUNTOS_SVG,
  contenidoDeAvatar
} from './comunes.js?v=2.2.0';

/* lo que index.html nos entrega al arrancar (iniciarNavegacion) */
let desdeIndex = { permitidas: () => [], cambiarVista() {}, nuevaClase() {}, nuevoAlumno() {}, anotarDeuda() {} };
/* sección que se estaba viendo la última vez (para animar solo cuando cambia) */
let pestanaAnterior = null;
/* última posición de la burbuja (para estirarla desde la vieja hasta la nueva) */
let burbujaAnterior = null;
let marcadaAnterior = null;
let temporizadorBurbuja = 0;
/* menú abierto: { tipo: 'perfil' | 'mas' | 'nueva', ancla: <botón que lo abrió> } o null */
let menuAbierto = null;

/* la barra de secciones (<nav id="barra"> de index.html) */
const barra = () => $('#barra');
/* el cuadro donde se dibujan los tres menús (<div id="menu"> de index.html) */
const menu = () => $('#menu');
/* ¿es la compu (barra al costado)? */
const esCompu = () => matchMedia('(min-width:900px)').matches;
/* ¿la persona pidió "reducir movimiento"? */
const sinMovimiento = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
/* el + del botón "Nueva…" */
const PLUS_SVG =
  '<svg width="26" height="26" viewBox="0 0 24 24" fill="none" aria-hidden="true">' +
  '<path d="M12 5 V19 M5 12 H19" stroke="currentColor" stroke-width="2.25" stroke-linecap="round"/></svg>';

/* ---------- Novedades (el diálogo #nov; el pie de antes pasó al menú del perfil) ---------- */
/* abre el diálogo de Novedades y marca la versión actual como vista */
export function abrirNovedades() {
  $('#novL').innerHTML = NOVEDADES.map(
    n =>
      `<section><h3>Versión ${escaparHtml(n.v)}<small>${escaparHtml(n.f)}</small></h3><ul>${n.items
        .map(i => `<li>${escaparHtml(i)}</li>`)
        .join('')}</ul></section>`
  ).join('');
  const dialogo = $('#nov');
  try {
    dialogo.showModal();
  } catch (e) {
    dialogo.setAttribute('open', '');
  }
  almacenLocal.set(CLAVE_NOVEDADES_VISTAS, APP_VERSION);
  dibujarNavegacion();
}

/* ---------- La barra ---------- */
/* sección de la barra que se marca: Calendario vale para Semana y para Lugares libres del equipo; Mi perfil, Ajustes y
   las demás que no están en la barra no marcan ninguna */
function seccionMarcada() {
  if (esStaff() && estado.pestana === 'disponibles') return 'semana';
  return estado.pestana;
}
/* dibuja la barra: qué secciones se ven según el rol, cuál está marcada, el logo, el perfil y los botones */
export function dibujarNavegacion() {
  const nav = barra();
  if (!nav) return;
  const permitidas = desdeIndex.permitidas(),
    equipo = esStaff(),
    marcada = seccionMarcada(),
    perfil = perfilActual();
  nav.classList.toggle('sin-mas', !equipo);
  nav.querySelectorAll('[data-tab]').forEach(a => {
    const rolOk = a.dataset.para === 'todos' || (a.dataset.para === 'equipo') === equipo;
    a.hidden = !(permitidas.includes(a.dataset.tab) && rolOk);
    a.classList.toggle('on', a.dataset.tab === marcada);
    if (a.dataset.tab === marcada) a.setAttribute('aria-current', 'page');
    else a.removeAttribute('aria-current');
  });
  nav.querySelectorAll('[data-hueco], [data-menu="nueva"]').forEach(x => (x.hidden = !equipo));
  nav.querySelectorAll('[data-menu="mas"]').forEach(x => (x.hidden = !equipo));
  /* logo y nombre de la academia: las iniciales; si no hay nombre cargado, la pelota */
  const academia = estado.config.academia || '';
  $('#logo').innerHTML = inicialesDe(academia) ? escaparHtml(inicialesDe(academia)) : icono('pelota', 26);
  $('#acad').textContent = academia || 'Academia de pádel';
  document.title = 'Padel Gen · ' + ($('#acad').textContent || '');
  /* perfil abajo de la barra (compu) */
  $('#yo-avatar').innerHTML =
    contenidoDeAvatar(perfil) + (hayNovedadesSinVer() ? '<i class="dot" aria-label="Hay novedades"></i>' : '');
  $('#yo-nombre').textContent = perfil.nombre || (estado.datosListos ? 'Visita' : 'Cargando…');
  $('#yo-rol').textContent = perfil.rol || (perfil.tipo === 'alumno' ? 'Alumno' : '');
  /* si había un menú abierto y la pantalla se redibujó, se vuelve a anclar al botón nuevo */
  if (menuAbierto) {
    const ancla = botonVisible(menuAbierto.tipo);
    if (ancla) {
      menuAbierto.ancla = ancla;
      ancla.setAttribute('aria-expanded', 'true');
    } else cerrarMenus();
  }
  /* desliz de la pantalla cuando cambia de sección (no la primera vez ni en cada refresco de datos) */
  if (pestanaAnterior !== null && estado.pestana !== pestanaAnterior && !sinMovimiento()) {
    const principal = $('#main');
    principal.classList.remove('entra');
    void principal.offsetWidth;
    principal.classList.add('entra');
  }
  pestanaAnterior = estado.pestana;
  moverBurbuja(marcada);
  actualizarFranja();
}
/* los botones de un menú que se ven ahora (hay uno en la barra y otro en el encabezado; solo uno es visible) */
const botonVisible = tipo =>
  [...document.querySelectorAll(`[data-menu="${tipo}"]`)].find(b => b.offsetParent !== null && !b.hidden) || null;

/* la burbuja: se estira desde la posición vieja hasta la nueva y se acomoda (ficha 4.1 y 4.2) */
function moverBurbuja(marcada) {
  const nav = barra(),
    burbuja = $('#burbuja'),
    item = marcada ? nav.querySelector(`[data-tab="${marcada}"]:not([hidden])`) : null;
  if (!item) {
    burbuja.classList.remove('visible');
    burbujaAnterior = null;
    marcadaAnterior = null;
    return;
  }
  const caja = nav.getBoundingClientRect(),
    rectItem = (esCompu() ? item : item.querySelector('.icw')).getBoundingClientRect(),
    destino = { l: rectItem.left - caja.left, w: rectItem.width, t: rectItem.top - caja.top, h: rectItem.height };
  const poner = g => {
    burbuja.style.top = g.t + 'px';
    burbuja.style.height = g.h + 'px';
    if (esCompu()) {
      burbuja.style.left = '';
      burbuja.style.width = '';
    } else {
      burbuja.style.left = g.l + 'px';
      burbuja.style.width = g.w + 'px';
    }
  };
  clearTimeout(temporizadorBurbuja);
  /* solo se estira cuando cambia la sección (no cuando la barra cambia de tamaño) */
  const veniaDeOtra = burbujaAnterior && burbuja.classList.contains('visible') && marcadaAnterior !== marcada;
  if (veniaDeOtra && !sinMovimiento()) {
    /* primero cubre desde la vieja hasta la nueva; 180 ms después se acomoda en la nueva */
    const desde = burbujaAnterior;
    poner({
      l: Math.min(desde.l, destino.l),
      t: Math.min(desde.t, destino.t),
      w: Math.max(desde.l + desde.w, destino.l + destino.w) - Math.min(desde.l, destino.l),
      h: Math.max(desde.t + desde.h, destino.t + destino.h) - Math.min(desde.t, destino.t)
    });
    temporizadorBurbuja = setTimeout(() => poner(destino), 180);
  } else {
    if (!burbuja.classList.contains('visible')) burbuja.classList.add('sin-transicion');
    poner(destino);
    burbuja.classList.add('visible');
    void burbuja.offsetWidth;
    burbuja.classList.remove('sin-transicion');
  }
  burbujaAnterior = destino;
  marcadaAnterior = marcada;
}

/* franja de vidrio con el título, fija arriba al bajar (solo celular); la ficha 4.3 la llama "Al bajar" */
export function actualizarFranja() {
  const bajo = scrollY > 90;
  document.body.classList.toggle('bajo', bajo);
  if (bajo) $('#franja').textContent = $('#main h1')?.textContent || '';
}

/* ---------- Los tres menús ---------- */
const itemMenu = (accion, icono_, texto, extra = '') =>
  `<button type="button" class="menu-op" role="menuitem" data-m="${accion}" ${extra}><span class="menu-ic">${icono(
    icono_,
    20
  )}</span><span class="menu-tx">${texto}</span></button>`;
/* la línea chica de abajo de los menús del perfil: la versión de la app */
const pieDelMenu = () => `<p class="menu-version">Padel Gen v${escaparHtml(APP_VERSION)}</p>`;

/* menú del perfil: el equipo ve Mis datos, Ver como…, Novedades y Cerrar sesión; el alumno, cambiar de alumno */
function menuPerfil() {
  const perfil = perfilActual(),
    cabecera = `<div class="menu-cab"><span class="avatar grande">${contenidoDeAvatar(
      perfil,
      24
    )}</span><div class="menu-quien">${
      perfil.nombre ? `<b>${escaparHtml(perfil.nombre)}</b>` : '<b>Sin nombre elegido</b>'
    }${perfil.rol ? `<small>${escaparHtml(perfil.rol)}</small>` : ''}${
      perfil.telefono ? `<small>${escaparHtml(perfil.telefono)}</small>` : ''
    }</div></div>`;
  if (perfil.tipo === 'equipo')
    return (
      cabecera +
      itemMenu('datos', 'instructor', 'Mis datos') +
      (perfil.dual
        ? itemMenu('vista', 'cambiar', estado.rol === 'admin' ? 'Ver como Instructor' : 'Ver como Editor')
        : '') +
      itemMenu(
        'novedades',
        'aviso',
        `Novedades${hayNovedadesSinVer() ? '<i class="dot" aria-label="nuevo"></i>' : ''}`,
        'data-nov="open"'
      ) +
      itemMenu('salir', 'salir', 'Cerrar sesión', 'data-peligro') +
      pieDelMenu()
    );
  return (
    cabecera +
    itemMenu('alumno', 'alumnos', perfil.tipo === 'alumno' ? 'Cambiar de alumno' : 'Buscar mi nombre') +
    itemMenu('equipo', 'instructor', 'Soy del equipo') +
    (estado.conSesion ? itemMenu('salir', 'salir', 'Cerrar sesión', 'data-peligro') : '') +
    pieDelMenu()
  );
}
/* ⋯ Más opciones (equipo): Ajustes (solo Editor) y Torneos americanos, que todavía no existe */
function menuMas() {
  return (
    (estado.rol === 'admin' ? itemMenu('ajustes', 'ajustes', 'Ajustes') : '') +
    `<button type="button" class="menu-op" role="menuitem" aria-disabled="true" data-m="torneos"><span
    class="menu-ic">${icono('paleta', 20)}</span><span class="menu-tx">Torneos americanos</span><span
    class="etiqueta-pronto">Pronto</span></button>`
  );
}
/* + Nueva… (equipo) */
const menuNueva = () =>
  itemMenu('clase', 'semana', 'Nueva clase') +
  itemMenu('alumno-nuevo', 'alumnos', 'Nuevo alumno') +
  itemMenu('deuda', 'pago', 'Anotar deuda');

/* abre el menú de ese tipo junto al botón que se tocó (si ya estaba abierto ese mismo, lo cierra) */
function abrirMenu(tipo, ancla) {
  if (menuAbierto && menuAbierto.tipo === tipo && menuAbierto.ancla === ancla) {
    cerrarMenus();
    return;
  }
  cerrarMenus();
  const caja = menu();
  caja.innerHTML = tipo === 'perfil' ? menuPerfil() : tipo === 'mas' ? menuMas() : menuNueva();
  caja.setAttribute('aria-label', tipo === 'perfil' ? 'Mi perfil' : tipo === 'mas' ? 'Más opciones' : 'Nueva');
  caja.dataset.tipo = tipo;
  caja.hidden = false;
  menuAbierto = { tipo, ancla };
  document.querySelectorAll(`[data-menu="${tipo}"]`).forEach(b => b.setAttribute('aria-expanded', String(b === ancla)));
  ubicarMenu(caja, ancla, tipo);
  caja.querySelector('[role=menuitem]')?.focus();
}
/* cierra el menú abierto (y lo deja listo para la próxima vez) */
export function cerrarMenus(devolverFoco = false) {
  const caja = menu();
  if (!caja || caja.hidden) {
    menuAbierto = null;
    return;
  }
  despedir(caja);
  caja.hidden = true;
  caja.innerHTML = '';
  document.querySelectorAll('[data-menu]').forEach(b => b.setAttribute('aria-expanded', 'false'));
  if (devolverFoco && menuAbierto?.ancla?.isConnected) menuAbierto.ancla.focus();
  menuAbierto = null;
}
/* pone el menú pegado al botón: en la compu, a la derecha de la barra; en el celular, el + lo abre hacia arriba y los
   botones del encabezado hacia abajo; siempre adentro de la pantalla */
function ubicarMenu(caja, ancla, tipo) {
  const rect = ancla.getBoundingClientRect(),
    ancho = caja.offsetWidth,
    alto = caja.offsetHeight,
    margen = 8;
  let izquierda, arriba;
  if (esCompu()) {
    izquierda = rect.right + 12;
    arriba = tipo === 'nueva' ? rect.top : rect.bottom - alto;
  } else if (tipo === 'nueva') {
    izquierda = rect.left + rect.width / 2 - ancho / 2;
    arriba = rect.top - alto - 14;
  } else {
    izquierda = rect.right - ancho;
    arriba = rect.bottom + 8;
  }
  izquierda = Math.max(margen, Math.min(izquierda, innerWidth - ancho - margen));
  arriba = Math.max(margen, Math.min(arriba, innerHeight - alto - margen));
  caja.style.left = izquierda + 'px';
  caja.style.top = arriba + 'px';
  const origenX = Math.max(0, rect.left + rect.width / 2 - izquierda),
    origenY = Math.max(0, rect.top + rect.height / 2 - arriba);
  caja.style.transformOrigin = `${origenX}px ${origenY}px`;
}
/* qué hace cada opción de los menús */
function accionDeMenu(accion) {
  if (accion === 'datos') location.hash = 'perfil';
  else if (accion === 'ajustes') location.hash = 'ajustes';
  else if (accion === 'vista') desdeIndex.cambiarVista();
  else if (accion === 'novedades') abrirNovedades();
  else if (accion === 'salir') salir();
  else if (accion === 'alumno') abrirBienvenida('buscar', { desdeApp: true });
  else if (accion === 'equipo') abrirBienvenida('equipo', { desdeApp: true });
  else if (accion === 'clase') desdeIndex.nuevaClase();
  else if (accion === 'alumno-nuevo') desdeIndex.nuevoAlumno();
  else if (accion === 'deuda') desdeIndex.anotarDeuda();
}

/* ---------- Compu angosta: "Agrandar menú" ---------- */
function alternarBarraAbierta(abrir) {
  const nav = barra(),
    boton = $('#agrandar');
  const nuevo = abrir ?? !nav.classList.contains('abierta');
  nav.classList.toggle('abierta', nuevo);
  boton.setAttribute('aria-expanded', String(nuevo));
  boton.setAttribute('aria-label', nuevo ? 'Achicar menú' : 'Agrandar menú');
  boton.title = nuevo ? 'Achicar menú' : 'Agrandar menú';
}

/* ---------- Compu ancha: "Achicar menú" ---------- */
const CLAVE_MENU_CHICO = 'padelGen.menuChico';
/* ¿la pantalla es de compu ancha (1280 px o más), donde la barra puede achicarse a solo íconos? */
const esCompuAncha = () => window.matchMedia('(min-width: 1280px)').matches;
/* achica o agranda la barra de la compu ancha; guarda la elección si la hizo la persona */
function aplicarMenuChico(chico, guardar) {
  const boton = $('#agrandar');
  barra().classList.toggle('compacta', chico);
  if (esCompuAncha()) {
    boton.setAttribute('aria-label', chico ? 'Agrandar menú' : 'Achicar menú');
    boton.title = chico ? 'Agrandar menú' : 'Achicar menú';
  }
  if (guardar) localStorage.setItem(CLAVE_MENU_CHICO, chico ? '1' : '0');
}

/* ---------- Arranque ---------- */
export function iniciarNavegacion(entrega) {
  desdeIndex = { ...desdeIndex, ...entrega };
  const nav = barra();
  /* los íconos de la barra (el nombre sale de data-ico) y el texto de ayuda de cada sección */
  nav.querySelectorAll('[data-ico]').forEach(x => {
    x.querySelector('.icw').innerHTML = icono(x.dataset.ico, 24);
    x.title = x.querySelector('.et').textContent;
  });
  nav.querySelector('[data-menu="nueva"] .ico').innerHTML = PLUS_SVG;
  nav.querySelector('[data-menu="mas"]').innerHTML = PUNTOS_SVG;
  $('#agrandar').innerHTML = `${icono('siguiente', 20)}<span class="ag-tx">Achicar menú</span>`;
  aplicarMenuChico(localStorage.getItem(CLAVE_MENU_CHICO) === '1');
  document.addEventListener('click', e => {
    const ancla = e.target.closest('[data-menu]');
    if (ancla) {
      e.preventDefault();
      abrirMenu(ancla.dataset.menu, ancla);
      return;
    }
    const opcion = e.target.closest('#menu [data-m]');
    if (opcion) {
      if (opcion.getAttribute('aria-disabled') === 'true') return;
      const accion = opcion.dataset.m;
      cerrarMenus();
      accionDeMenu(accion);
      return;
    }
    if (e.target.closest('#agrandar')) {
      if (esCompuAncha()) aplicarMenuChico(!barra().classList.contains('compacta'), true);
      else alternarBarraAbierta();
      return;
    }
    if (e.target.closest('#barra [data-tab]')) alternarBarraAbierta(false);
  });
  /* tocar afuera cierra el menú y la barra agrandada */
  document.addEventListener('pointerdown', e => {
    if (menuAbierto && !e.target.closest('#menu, [data-menu]')) cerrarMenus();
    if (nav.classList.contains('abierta') && !e.target.closest('#barra, #menu')) alternarBarraAbierta(false);
  });
  document.addEventListener('keydown', e => {
    if (e.key === 'Escape') {
      if (menuAbierto) {
        cerrarMenus(true);
        e.stopPropagation();
      }
      if (nav.classList.contains('abierta')) {
        alternarBarraAbierta(false);
        $('#agrandar').focus();
      }
      return;
    }
    /* flechas y Tab adentro de un menú */
    if (!menuAbierto) return;
    const opciones = [...menu().querySelectorAll('[role=menuitem]')],
      actual = opciones.indexOf(document.activeElement);
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      const paso = e.key === 'ArrowDown' ? 1 : -1;
      opciones[(actual + paso + opciones.length) % opciones.length]?.focus();
    } else if (e.key === 'Home' || e.key === 'End') {
      e.preventDefault();
      opciones[e.key === 'Home' ? 0 : opciones.length - 1]?.focus();
    } else if (e.key === 'Tab') cerrarMenus();
  });
  addEventListener('scroll', actualizarFranja, { passive: true });
  addEventListener('resize', () => {
    cerrarMenus();
    moverBurbuja(seccionMarcada());
  });
  /* la barra cambia de tamaño sola (angosta ↔ agrandada, fuentes que llegan tarde): la burbuja la sigue */
  if (typeof ResizeObserver === 'function') new ResizeObserver(() => moverBurbuja(seccionMarcada())).observe(nav);
  nav.addEventListener('transitionend', e => {
    if (e.propertyName === 'width') moverBurbuja(seccionMarcada());
  });
}
