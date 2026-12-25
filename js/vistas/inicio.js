/* Vista Inicio (2.0, C1) — PROVISORIA: solo el marco. C7 arma el Inicio completo (próxima clase, estadísticas).
   Qué hace: dibuja "Hola, {nombre de pila}" con la fecha de hoy y, debajo, la tarjeta "Tus próximas clases de hoy".
   Qué exporta: dibujarInicio (arma la pantalla en #main).
   Usa: js/comunes.js (avisosHtml, encabezadoPaginaHtml, perfilActual), js/util.js y la tarjeta de próximas clases de
   js/vistas/semana.js (tarjetaProximasClasesHtml: es la MISMA que se ve en Semana, no se duplicó).
   Lo llama: dibujar() en index.html cuando la pestaña es "inicio" (solo el equipo: Editor e instructores).
   Dónde cambiar el título: acá, en encabezadoPaginaHtml(...). */
import { $, escaparHtml } from '../util.js?v=1.5.0';
import { avisosHtml, encabezadoPaginaHtml, perfilActual } from '../comunes.js?v=1.5.0';
import { tarjetaProximasClasesHtml, estadisticasHtml } from './semana.js?v=1.5.0';

/* dibuja "Hola, {nombre de pila}" con la fecha de hoy y la tarjeta de próximas clases */
export function dibujarInicio() {
  const { nombrePila } = perfilActual();
  $('#main').innerHTML =
    avisosHtml() +
    encabezadoPaginaHtml(`Hola, ${escaparHtml(nombrePila || 'equipo')}`) +
    `<div class="bento inicio-bento">${tarjetaProximasClasesHtml()}${estadisticasHtml()}</div>`;
}
