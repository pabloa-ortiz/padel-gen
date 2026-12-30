/* ============================================================================
   js/estados.js — Los estados generales de una pantalla: cargando, vacío, error y sin conexión.

   Qué hace: arma el HTML de cada estado con el estilo del diseño 2.0 (clases .esq, .vacio,
             .error-pantalla y .aviso-conexion de css/estilos.css) y avisa cuando se corta internet.
   Qué exporta:
     cargandoHtml(forma)   esqueleto con la forma del contenido ('lista', 'tarjetas' o 'grilla'); "respira".
     vacioHtml({ icono, titulo, texto, boton })   ícono grande, título, una frase y un botón opcional.
     errorHtml({ titulo, texto })   qué pasó en palabras simples y un botón "Reintentar" (data-x="reintentar").
     iniciarAvisoConexion(alCambiar)   muestra arriba "Sin conexión…" mientras no haya internet y apaga los botones que
                              escriben (lista ACCIONES_QUE_ESCRIBEN). Cada pantalla además apaga los suyos.
   Usa: js/iconos.js (los íconos) y js/util.js (escaparHtml).
   Quién lo usa: index.html (error al conectar y aviso de conexión) y tests/muestrario.html.
   El botón Reintentar (cualquier elemento con data-x="reintentar") recarga la página; este archivo
   registra ese clic al cargarse. En el muestrario no recarga (<body data-sin-reintento>).
   ============================================================================ */
import { icono } from './iconos.js?v=2.0.1';
import { escaparHtml } from './util.js?v=2.0.1';

const TEXTO_SIN_CONEXION = 'Sin conexión. Mostramos lo último que se cargó; para hacer cambios, conectate.';

/* una barra del esqueleto: ancho y alto en px */
const barraEsqueleto = (ancho, alto = 10) =>
   `<span class="esq-barra" style="width:${ancho}px;height:${alto}px"></span>`;

/* una fila de lista del esqueleto: círculo + dos barras */
const filaEsqueleto = () =>
   `<div class="esq-fila">${barraEsqueleto(34, 34)}<span class="esq-textos">${barraEsqueleto(160)}${barraEsqueleto(
      100,
      8
   )}</span></div>`;

/* una tarjeta del esqueleto: tres barras */
const tarjetaEsqueleto = () =>
   `<div class="esq-tarjeta">${barraEsqueleto(120)}${barraEsqueleto(180, 28)}${barraEsqueleto(100, 8)}</div>`;

/* Esqueleto de carga con la forma del contenido. El texto "Cargando agenda…" queda oculto para
   lectores de pantalla (y es la señal que usan las pruebas de que la app está cargando). */
export function cargandoHtml(forma = 'lista') {
   let cuerpo;
   if (forma === 'tarjetas') cuerpo = `<div class="esq-tarjetas">${tarjetaEsqueleto().repeat(4)}</div>`;
   else if (forma === 'grilla') cuerpo = `<div class="esq-grilla">${'<i></i>'.repeat(28)}</div>`;
   else cuerpo = `<div class="esq-lista">${filaEsqueleto().repeat(5)}</div>`;
   const aviso = '<span class="solo-lectores">Cargando agenda…</span>';
   return `<div class="esq" role="status" aria-busy="true">${aviso}${cuerpo}</div>`;
}

/* Estado vacío: { icono: 'alumnos', titulo, texto, boton: { texto, accion } (opcional) } */
export function vacioHtml({ icono: nombreIcono = 'info', titulo = '', texto = '', boton } = {}) {
   const textoBoton = boton ? escaparHtml(boton.texto || '') : '';
   const datoAccion = boton ? escaparHtml(boton.accion || '') : '';
   const accion = boton ? `<button type="button" class="pri" data-a="${datoAccion}">${textoBoton}</button>` : '';
   const frase = texto ? `<p>${escaparHtml(texto)}</p>` : '';
   const circulo = `<span class="vacio-ic">${icono(nombreIcono, 40)}</span>`;
   return `<div class="vacio">${circulo}<h2>${escaparHtml(titulo)}</h2>${frase}${accion}</div>`;
}

/* Estado de error: qué pasó en palabras simples, sin códigos, y Reintentar. */
export function errorHtml({
   titulo = 'No pudimos cargar los datos',
   texto = 'Puede ser algo momentáneo. Probá de nuevo en unos segundos; tus datos están a salvo.'
} = {}) {
   const boton = '<button type="button" class="ghost" data-x="reintentar">Reintentar</button>';
   const circulo = `<span class="vacio-ic">${icono('alerta', 40)}</span>`;
   const cuerpo = `${circulo}<h2>${escaparHtml(titulo)}</h2><p>${escaparHtml(texto)}</p>${boton}`;
   return `<div class="vacio error-pantalla" role="alert">${cuerpo}</div>`;
}

/* Muestra u oculta el aviso fijo de arriba según haya internet */
function mostrarAvisoConexion(hayInternet) {
   let aviso = document.getElementById('avisoConexion');
   if (hayInternet) {
      aviso?.remove();
      return;
   }
   if (aviso) return;
   aviso = document.createElement('div');
   aviso.id = 'avisoConexion';
   aviso.className = 'aviso-conexion';
   aviso.setAttribute('role', 'status');
   aviso.innerHTML = `${icono('aviso', 20)}<span>${TEXTO_SIN_CONEXION}</span>`;
   document.body.prepend(aviso);
}

/* Los botones (data-a) que escriben en Firebase: sin conexión quedan apagados (se ven apagados y no hacen nada).
   Si agregás un botón que guarda, sumá su data-a acá. */
const ACCIONES_QUE_ESCRIBEN = [
   'aluSave', 'aluDel', 'compSave', 'delInst', 'newInst', 'savePerfil', 'saveAcad', 'saveCanc', 'saveCanchas',
   'saveCats', 'savePrecios', 'saveSedes', 'apeMig', 'catMig', 'objMig', 'migrar', 'importar', 'cobAdeClase',
   'cobPagoMes', 'cobRecalcular', 'cobVolver', 'canPago', 'canPaga', 'ganPagoAyu', 'ganPagoCom', 'deuLinea', 'deuMes'
];
/* el selector de CSS de cada uno; los tres últimos son de la ventana de la clase (eliminar, dar de baja y cancelar) */
const SELECTORES_QUE_ESCRIBEN = [
   ...ACCIONES_QUE_ESCRIBEN.map(accion => `[data-a="${accion}"]`),
   '[data-x="del"]',
   '[data-x="fin"]',
   '[data-cxok]'
];

/* apaga los botones que escriben mientras no haya internet (los estilos se ponen una sola vez) */
function prepararBotonesSinConexion() {
   const estilo = document.createElement('style');
   const apagados = SELECTORES_QUE_ESCRIBEN.map(selector => 'body.sin-red ' + selector).join(',');
   estilo.textContent = `${apagados}{opacity:.45;cursor:not-allowed}`;
   document.head.append(estilo);
   document.addEventListener(
      'click',
      e => {
         if (navigator.onLine !== false || !e.target.closest(SELECTORES_QUE_ESCRIBEN.join(','))) return;
         e.preventDefault();
         e.stopImmediatePropagation();
      },
      true
   );
}

/* marca el <body> con "sin-red" mientras no haya internet y muestra u oculta el aviso */
function cambioDeConexion(hayInternet) {
   document.body.classList.toggle('sin-red', !hayInternet);
   mostrarAvisoConexion(hayInternet);
}

/* Escucha online y offline y muestra u oculta el aviso. Se llama una sola vez al arrancar. 'alCambiar' (opcional) se
   llama cuando se corta o vuelve internet: index.html lo usa para redibujar la pantalla. */
export function iniciarAvisoConexion(alCambiar = () => {}) {
   prepararBotonesSinConexion();
   window.addEventListener('offline', () => {
      cambioDeConexion(false);
      alCambiar();
   });
   window.addEventListener('online', () => {
      cambioDeConexion(true);
      alCambiar();
   });
   if (navigator.onLine === false) cambioDeConexion(false);
}

/* Reintentar: recarga la página */
document.addEventListener('click', e => {
   if (!e.target.closest('[data-x="reintentar"]')) return;
   if (document.body.hasAttribute('data-sin-reintento')) return;
   location.reload();
});
