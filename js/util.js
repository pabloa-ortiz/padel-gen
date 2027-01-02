// js/util.js — herramientas chicas de fechas y textos, sin nada de Padel Gen adentro.
// Qué hace: DIAS_CORTOS/DIAS_LARGOS (nombres de días),
// conDosDigitos/formatearFecha/parsearFecha/sumarDias/diaDeSemana/lunesDe/fechaCorta/fechaLarga (fechas),
//   fechaConDia/fechaDiaMes/ultimoDiaDelMes/sumarMeses/nombreDeMes (días y meses, para precios y membresías),
//   formatearPrecio ($ con puntos de miles),
//   escaparHtml/normalizarTexto/opcionHtml/pluralizar/colorValido (textos y HTML), crearId/copiaProfunda (ids y
//   copias), $ (querySelector).
// Qué usa: nada (no importa otros archivos).
// Quién lo usa: index.html (por ahora; más adelante casi todos los módulos).
// Son funciones "puras": con los mismos datos dan siempre el mismo resultado y no tocan el objeto estado.
// Cómo se importa: import { formatearFecha, parsearFecha, escaparHtml } from './js/util.js?v=2.3.0';

/* selector corto: $('#main') = document.querySelector('#main') */
export const $ = selector => document.querySelector(selector);
/* convierte & < > " ' en entidades para meter texto de forma segura dentro de HTML */
export const escaparHtml = valor =>
  String(valor ?? '').replace(
    /[&<>"']/g,
    c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]
  );
export const DIAS_CORTOS = ['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom'];
export const DIAS_LARGOS = ['Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado', 'Domingo'];
/* número con al menos dos cifras: 7 → '07' */
export const conDosDigitos = numero => String(numero).padStart(2, '0');
/* Date → texto 'AAAA-MM-DD' (así se guardan las fechas) */
export const formatearFecha = fecha =>
  fecha.getFullYear() + '-' + conDosDigitos(fecha.getMonth() + 1) + '-' + conDosDigitos(fecha.getDate());
/* texto 'AAAA-MM-DD' → Date (a medianoche, hora local) */
export const parsearFecha = texto => {
  const [anio, mes, dia] = String(texto).split('-').map(Number);
  return new Date(anio, (mes || 1) - 1, dia || 1);
};
/* devuelve una fecha nueva, n días después (n puede ser negativo) */
export const sumarDias = (fecha, dias) => {
  const resultado = new Date(fecha);
  resultado.setDate(resultado.getDate() + dias);
  return resultado;
};
/* día de la semana de una fecha con Lunes = 0 … Domingo = 6 */
export const diaDeSemana = fecha => (fecha.getDay() + 6) % 7;
/* el lunes de la semana de una fecha */
export const lunesDe = fecha => {
  const inicioDelDia = new Date(fecha.getFullYear(), fecha.getMonth(), fecha.getDate());
  return sumarDias(inicioDelDia, -diaDeSemana(inicioDelDia));
};
/* la fecha, salvo que sea domingo: los domingos no hay clases, así que pasa al lunes siguiente */
export const diaHabil = (fecha = new Date()) => (diaDeSemana(fecha) === 6 ? sumarDias(fecha, 1) : fecha);
/* id nuevo y único: el prefijo + la hora + unas letras al azar */
export const crearId = prefijo => prefijo + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
/* copia independiente de un objeto (los cambios en la copia no tocan el original) */
export const copiaProfunda = objeto => JSON.parse(JSON.stringify(objeto || {}));
/* fecha para mostrar corta, por ejemplo '3 dic' */
export const fechaCorta = fecha => fecha.toLocaleDateString('es-AR', { day: 'numeric', month: 'short' });
/* texto 'AAAA-MM-DD' → 'miércoles 3/12' */
export const fechaLarga = fechaTexto => {
  const fecha = parsearFecha(fechaTexto);
  return DIAS_LARGOS[diaDeSemana(fecha)].toLowerCase() + ' ' + fecha.getDate() + '/' + (fecha.getMonth() + 1);
};
/* devuelve el color si es '#rrggbb'; si no, un gris por defecto */
export const colorValido = color => (/^#[0-9a-f]{6}$/i.test(color || '') ? color : '#8a97a8');
/* una <option> de un <select>: valor, texto y si está elegida */
export const opcionHtml = (valor, texto, sel) =>
  `<option value="${escaparHtml(valor)}"${String(valor) === String(sel) ? ' selected'
  : ''}>${escaparHtml(texto)}</option>`;
/* '1 turno' / '2 turnos': el número y la palabra en singular o plural */
export const pluralizar = (cantidad, singular, plural) => cantidad + ' ' + (cantidad === 1 ? singular : plural);
/* texto en minúsculas y sin tildes, para comparar o buscar */
export const normalizarTexto = texto =>
  String(texto || '')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
/* texto 'AAAA-MM-DD' → 'mié 3/12' (día corto de la semana + día/mes) */
export const fechaConDia = fechaTexto => {
  const fecha = parsearFecha(fechaTexto);
  return DIAS_CORTOS[diaDeSemana(fecha)].toLowerCase() + ' ' + fecha.getDate() + '/' + (fecha.getMonth() + 1);
};
/* texto 'AAAA-MM-DD' → '3/12' (día/mes, sin año) */
export const fechaDiaMes = fechaTexto => {
  const fecha = parsearFecha(fechaTexto);
  return fecha.getDate() + '/' + (fecha.getMonth() + 1);
};
/* último día del mes de una fecha: '2026-12-05' → '2026-12-31' */
export const ultimoDiaDelMes = fechaTexto => {
  const fecha = parsearFecha(fechaTexto);
  return formatearFecha(new Date(fecha.getFullYear(), fecha.getMonth() + 1, 0));
};
/* mes 'AAAA-MM' más n meses (n puede ser negativo): ('2026-12', 2) → '2027-02' */
export const sumarMeses = (mes, cantidad) => {
  const [anio, numeroDeMes] = String(mes).split('-').map(Number);
  const fecha = new Date(anio, numeroDeMes - 1 + cantidad, 1);
  return fecha.getFullYear() + '-' + conDosDigitos(fecha.getMonth() + 1);
};
const NOMBRES_DE_MES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
/* mes 'AAAA-MM' → 'dic 2026' */
export const nombreDeMes = mes => {
  const [anio, numeroDeMes] = String(mes).split('-').map(Number);
  return (NOMBRES_DE_MES[numeroDeMes - 1] || '?') + ' ' + anio;
};
/* número → '$30.000' (con puntos de miles; sin decimales) */
export const formatearPrecio = numero => '$' + String(Math.round(+numero || 0)).replace(/\B(?=(\d{3})+(?!\d))/g, '.');
