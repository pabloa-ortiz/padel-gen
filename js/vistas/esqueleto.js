/* js/vistas/esqueleto.js — El esqueleto que se ve mientras llegan los datos (2.3.0).
   Qué hace: arma la pantalla que se va a abrir con los mismos contenedores y clases que la de verdad, pero con barras
   grises en vez de textos. Así, cuando llegan los datos, nada cambia de lugar (salvo lo que depende de cuántas clases
   haya). El truco: cada texto es un texto de ejemplo, invisible y con fondo gris (.esqt), y mide igual que el real.
   Qué exporta: esqueletoHtml(pestana).
   Usa: js/comunes.js (la tarjeta de encabezado). Estilos: "Esqueleto" en css/estilos.css.
   ¿Dónde cambio…?
     la forma de una pantalla ............ la función con su nombre (inicio, calendario, alumnos…)
     el color y el latido ................ css/estilos.css, sección "Esqueleto" */
import { encabezadoSeccionHtml } from '../comunes.js?v=2.3.0';
import { estado, almacenLocal, CLAVE_CON_CLASES_PROPIAS } from '../estado.js?v=2.3.0';

/* un texto de ejemplo que se ve como una barra gris */
const gris = texto => `<span class="esqt">${texto}</span>`;
/* lo mismo repetido 'n' veces (i = número de vuelta) */
const veces = (n, armar) => Array.from({ length: n }, (_, i) => armar(i)).join('');
/* un botón gris */
const boton = (clase, texto) => `<button type="button" class="${clase}" tabindex="-1">${gris(texto)}</button>`;
/* la tarjeta de título de la pantalla */
const encabezado = (titulo, opciones = {}) =>
  encabezadoSeccionHtml(gris(titulo), { etiqueta: gris('Miércoles 23 de diciembre'), ...opciones });

/* ---------- Inicio ---------- */
/* una clase de la lista "Clases de hoy" */
const filaDeHoy = () =>
  `<li><button type="button" class="ini-fila" tabindex="-1"><span class="ini-fila-h">${gris('09:00')}</span><span
  class="ini-fila-t"><b>${gris('8va cab')}</b><small>${gris('Nombre de la sede, con Pablo')}</small></span><span
  class="dots">${veces(4, () => '<i></i>')}</span></button></li>`;
/* un número del encabezado (Clases hoy, Alumnos, Ocupación) */
const numero = () =>
  `<section class="card ini-num"><span class="k">${gris('Clases hoy')}</span><b>${gris('47')}</b><span
  class="sub">${gris('de los lugares')}</span></section>`;
/* una tarjeta de estadísticas con 'n' barras */
const estadistica = (columnas, barras) =>
  `<section class="card ini-est"><div class="ch"><span class="k">${gris('Alumnos por categoría')}</span><span
  class="sub">${gris('Esta semana')}</span></div><div class="ini-barras ${columnas}">${veces(
    barras,
    () =>
      `<div class="ini-barra"><span class="ini-barra-n">${gris('56')}</span><span class="ini-pista"><i
      style="height:40%"></i></span><span class="k">${gris('Lun')}</span></div>`
  )}</div><p class="ini-texto">${gris('La categoría con más alumnos es la séptima.')}</p></section>`;
/* la pantalla de Inicio */
function inicio() {
  /* "Mis clases / Academia" solo lo tiene el Editor que además da clases (se recuerda de la última vez) */
  const elegir =
    estado.rol === 'admin' && almacenLocal.get(CLAVE_CON_CLASES_PROPIAS) === '1'
      ? `<div class="ini-ver">${boton('ghost', 'Mis clases')}${boton('ghost', 'Academia')}</div>`
      : '';
  const arriba = {
    clase: 'ini-enc',
    enLaFila: elegir + boton('ini-buscar', '') + boton('pri ini-nueva', 'Nueva clase'),
    abajo: `<div class="ini-tiles"><button type="button" class="card ini-prox" tabindex="-1"><span class="k">${gris(
      'Próxima clase'
    )}</span><span class="ini-prox-h">${gris('17:00')}</span><span class="ini-prox-s">${gris(
      '7ma cab en Paraná Soccer Club Norte'
    )}</span></button><div class="ini-nums">${veces(3, numero)}</div></div>`
  };
  return `<div class="ini" data-pg="hoy">${encabezado('Hola, Pablo', arriba)}<div class="ini-tabs">${boton(
    'ghost',
    'Inicio'
  )}${boton('ghost', 'Estadísticas')}</div><div class="ini-cuerpo"><div class="ini-avi"><section
  class="card ini-avisos"><span class="k">${gris('Avisos')}</span><ul><li><button type="button" class="ini-aviso"
  tabindex="-1"><span class="ini-ic esq-punto"></span><span class="ini-aviso-t"><b>${gris(
    'La clase de las 19:00 no tiene alumnos'
  )}</b><small>${gris('Nombre de la sede')}</small></span></button></li></ul></section></div><div
  class="ini-col-hoy"><section class="ini-hoy-lista"><div class="ch"><h2>${gris(
    'Clases de hoy'
  )}</h2><span class="sub">${gris('6 clases')}</span>${boton('ini-est-btn', '')}</div><ul class="ini-filas">${veces(
    6,
    filaDeHoy
  )}</ul></section></div><div class="ini-estadisticas">${estadistica('siete', 7)}<div class="ini-est3">${veces(3, () =>
    estadistica('nueve', 9)
  )}</div></div></div></div>`;
}

/* ---------- las otras pantallas ---------- */
/* Calendario (Semana y Lugares libres del equipo): filtros, y en el celular la tira de días con sus clases; en la
   compu, la grilla */
function calendario() {
  const dias = veces(6, () => `<span class="esq-dia">${gris('Lun')}${gris('23')}</span>`);
  return `${encabezado('Calendario', { clase: 'cal-enc' })}<div class="cal-filtros"><div
  class="cal-filtros-izq">${boton(
    'ghost',
    'Todas'
  )}${boton('ghost', 'Nombre de la sede')}${boton('ghost', 'Club')}</div></div><section class="card cal esq-cal"><div
  class="esq-dias">${dias}</div><div class="esq-grilla">${veces(18, () => '<i></i>')}</div></section>`;
}
/* Alumnos: buscador y la lista */
function alumnos() {
  const fila = () =>
    `<div class="alu-fila"><span class="avatar esq-punto"></span><span class="esq-textos">${gris(
      'Nombre y apellido'
    )}${gris('7ma, competitivo')}</span></div>`;
  return `${encabezado('Alumnos', {
    clase: 'alu-enc',
    enLaFila: `<div class="alu-acts">${boton('pri', 'Nuevo alumno')}</div>`,
    abajo: `<div class="alu-barra"><div class="alu-busca"><input disabled tabindex="-1" aria-hidden="true"></div></div>`
  })}<div class="alu"><section class="card alu-lista"><div class="alu-filas">${veces(8, fila)}</div></section></div>`;
}
/* Cobros: pestañas, el total y las filas */
function cobros() {
  return `${encabezado('Cobros', {
    clase: 'cob-enc',
    abajo: `<div class="cob-vista">${boton('ghost', 'Alumnos')}${boton('ghost', 'Cancha')}${boton(
      'ghost',
      'Comisiones'
    )}</div>`
  })}<div class="cobh"><div class="cobh-lado"><section class="cnum card"><span class="k">${gris(
    'Debe hasta hoy'
  )}</span><div class="cnum-total"><b>${gris('$ 2.198.000')}</b></div></section></div><div class="cobh-lista">${veces(
    5,
    () => tarjeta()
  )}</div></div>`;
}
/* Ajustes: el menú de temas */
function ajustes() {
  const tema = () =>
    `<button type="button" class="aj-tema" tabindex="-1"><span class="aj-ic esq-punto"></span><span
    class="aj-tx"><b>${gris(
      'Academia'
    )}</b><small>${gris('Nombre, colores y sedes')}</small></span></button>`;
  return `${encabezado('Ajustes', { clase: 'aj-enc' })}<div class="set aj"><nav class="aj-lista">${veces(
    7,
    tema
  )}</nav></div>`;
}
/* una tarjeta común de tres renglones */
const tarjeta = () =>
  `<section class="card esq-bloque"><span class="k">${gris('Miércoles 23')}</span><b>${gris(
    '17:00 a 18:00'
  )}</b><span>${gris('Nombre de la sede, con el instructor')}</span></section>`;
/* Mis clases, Lugares, Academia y Mi perfil: el título y sus tarjetas */
const conTarjetas = titulo => `${encabezado(titulo)}<div class="esq-bloques">${veces(5, tarjeta)}</div>`;

/* el esqueleto de la pantalla de esa pestaña */
export function esqueletoHtml(pestana) {
  const equipo = estado.rol !== 'alumno';
  const pantallas = {
    inicio,
    semana: calendario,
    disponibles: equipo ? calendario : () => conTarjetas('Lugares'),
    alumnos,
    cobros,
    ajustes,
    mis: () => conTarjetas('Mis clases'),
    academia: () => conTarjetas('Academia'),
    perfil: () => conTarjetas('Mi perfil')
  };
  const cuerpo = (pantallas[pestana] || inicio)();
  return `<div class="esq esq-pant" role="status" aria-busy="true"><span
  class="solo-lectores">Cargando agenda…</span>${cuerpo}</div>`;
}
