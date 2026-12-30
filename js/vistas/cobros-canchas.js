/* Vista Cobros · Canchas (1.5.0 · C3): cuánto paga de cancha cada instructor por semana y sede, y si ya lo pagó.
   Qué exporta: dibujarCanchas (arma la pantalla en #main; la llama dibujarCobros cuando se elige "Canchas"),
   rellenarCanchas (rellena solo las tarjetas, la tabla y el detalle), verCancha / cerrarCancha (abrir y cerrar el
   detalle de una fila), elegirPagoDeCanchaCancelada ("¿Se paga la cancha?" de una clase cancelada) y
   alternarPagoCancha (el círculo de "pagada": guarda o saca la marca en
   agendas/{instructor}.pagoCanchas con el monto de ese momento).
   Qué muestra: una fila por semana y sede con las clases que pagan cancha, el total y el botón "Pagado". Si después de
   marcar cambia el total (se canceló una clase, por ejemplo) la fila avisa "Antes $X, ahora $Y" sin tocar la marca.
   Las cuentas están en js/canchas.js; acá solo se dibuja y se guarda.
   Usa: js/estado.js (estado), js/util.js, js/reglas.js (puedeEditar, listaDeCanchas), js/canchas.js (el cálculo),
   js/firebase.js (guardarLote, escribirAgenda) y js/comunes.js (HOY, encabezado, nombres).
   Lo llama: js/vistas/cobros.js (dibujarCobros y rellenarCobros). Los clics (canVer, canPago, canCerrar son claves
   de la tabla "acciones") siguen en index.html. Usa el mismo mes y el mismo instructor que la vista Alumnos
   (estado.mesDeCobros, estado.instructorDeCobros). */
import {
  $,
  escaparHtml,
  copiaProfunda,
  fechaConDia,
  formatearPrecio,
  nombreDeMes,
  formatearFecha,
  parsearFecha,
  pluralizar,
  sumarDias
} from '../util.js?v=1.5.0';
import { estado } from '../estado.js?v=1.5.0';
import { icono } from '../iconos.js?v=1.5.0';
import { costoDeCancha, listaDeCanchas, mesDe, puedeEditar } from '../reglas.js?v=1.5.0';
import { canchasDelMes, clavePagoCancha, resumenDeCanchas } from '../canchas.js?v=1.5.0';
import { guardarLote, escribirAgenda } from '../firebase.js?v=1.5.0';
import {
  HOY,
  avisosHtml,
  masNumerosHtml,
  subtituloDeCobrosHtml,
  listaInstructores,
  nombreDeInstructor
} from '../comunes.js?v=1.5.0';

const TEXTO_SIN_COSTO = 'Hay clases sin costo cargado';
/* mes que se está viendo ('AAAA-MM') */
const mesVisible = () => estado.mesDeCobros || mesDe(HOY);
/* ids de los instructores que se ven: el propio (instructor), o todos / el elegido (Editor) */
const instructoresVisibles = () =>
  estado.rol === 'inst'
    ? [estado.miIdInstructor].filter(id => estado.agendas[id])
    : estado.instructorDeCobros && estado.agendas[estado.instructorDeCobros]
      ? [estado.instructorDeCobros]
      : listaInstructores().map(([id]) => id);
/* clave de una fila ('idInstructor|lunes|idSede') */
const claveDeFila = fila => [fila.idInstructor, fila.lunes, fila.idSede].join('|');
/* 'Semana 7–13 dic' (o '28 dic – 3 ene' si cruza de mes) */
function textoDeSemana(lunes) {
  const inicio = parsearFecha(lunes),
    fin = sumarDias(inicio, 6),
    mes = fecha => nombreDeMes(formatearFecha(fecha).slice(0, 7)).slice(0, 3);
  return mes(inicio) === mes(fin)
    ? `Semana ${inicio.getDate()}–${fin.getDate()} ${mes(fin)}`
    : `Semana ${inicio.getDate()} ${mes(inicio)} – ${fin.getDate()} ${mes(fin)}`;
}
/* las filas del mes de los instructores visibles */
const filasDelMes = () => instructoresVisibles().flatMap(id => canchasDelMes(id, mesVisible()));

/* ---------- acciones ---------- */
/* abre (o cierra, si ya estaba abierto) el detalle de una fila */
export function verCancha(clave) {
  estado.canchaAbierta = estado.canchaAbierta === clave ? '' : clave;
  rellenarCanchas();
  if (estado.canchaAbierta) $('#canDet')?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
}
/* cierra el detalle abierto (tocar la misma fila otra vez lo cierra) */
export const cerrarCancha = () => verCancha(estado.canchaAbierta);
/* marca o desmarca "Pagado" en una fila (clave 'idInstructor|lunes|idSede'). Al marcar guarda el total de ese momento.
   Solo el propio instructor o el Editor. */
export function alternarPagoCancha(clave) {
  const [idInstructor, lunes, ...resto] = clave.split('|'),
    idSede = resto.join('|'),
    agenda = estado.agendas[idInstructor];
  if (!agenda || !puedeEditar(idInstructor)) return;
  const fila = canchasDelMes(idInstructor, mesVisible()).find(f => f.lunes === lunes && f.idSede === idSede);
  if (!fila) return;
  const copia = copiaProfunda(agenda),
    claveDePago = clavePagoCancha(lunes, idSede);
  copia.pagoCanchas = copia.pagoCanchas || {};
  if (copia.pagoCanchas[claveDePago]) delete copia.pagoCanchas[claveDePago];
  else copia.pagoCanchas[claveDePago] = { m: fila.total };
  guardarLote(
    b => escribirAgenda(b, idInstructor, copia),
    fila.pagado ? 'Pago de cancha desmarcado' : 'Cancha marcada como pagada'
  ).catch(() => {});
}

/* "¿Se paga la cancha?" de una clase cancelada (clave 'idInstructor|fecha|idClase|si' o '...|no'): lo mismo que la fila
   "Cancha" de la ventana de la clase. Solo el propio instructor o el Editor. */
export function elegirPagoDeCanchaCancelada(clave) {
  const [idInstructor, fecha, idClase, valor] = clave.split('|'),
    agenda = estado.agendas[idInstructor];
  if (!agenda || !puedeEditar(idInstructor) || !['si', 'no'].includes(valor)) return;
  const copia = copiaProfunda(agenda),
    excepcion = copia.exc?.[idClase + '|' + fecha];
  if (!excepcion?.cancelada || excepcion.cancha === valor) return;
  excepcion.cancha = valor;
  guardarLote(b => escribirAgenda(b, idInstructor, copia), 'Cancha de la clase cancelada actualizada').catch(() => {});
}

/* ---------- dibujo ---------- */
/* detalle de una fila: cada clase con día, hora, costo y motivo; las que no pagan, en gris */
function detalleHtml(fila) {
  return `<section class="card span4" id="canDet"><div class="ch"><h2>${escaparHtml(textoDeSemana(fila.lunes))}<span
  class="sub"> ${escaparHtml(fila.sede)}, ${escaparHtml(
    nombreDeInstructor(fila.idInstructor)
  )}</span></h2><button class="ghost" data-a="canCerrar">Cerrar</button></div><ul
  class="cob-lineas can-lineas">${fila.clases
    .map(
      clase =>
        `<li class="${clase.paga ? '' : 'no-paga'}"><span>${escaparHtml(fechaConDia(clase.fecha))}, ${escaparHtml(
          clase.hora
        )}, ${escaparHtml(clase.motivo)}${
          clase.sinCosto ? `, <span class="sin-precio">${icono('alerta', 16)} sin costo cargado</span>` : ''
        }</span><b>${clase.paga ? formatearPrecio(clase.costo) : 'No paga'}</b></li>`
    )
    .join('')}</ul></section>`;
}
/* "Del 1 al 6": los días de la semana que caen dentro del mes que se mira */
function rangoDeSemana(lunes, mes) {
  const [anio, numero] = mes.split('-').map(Number),
    desde = Math.max(parsearFecha(lunes), parsearFecha(mes + '-01')),
    hasta = Math.min(sumarDias(parsearFecha(lunes), 6), new Date(anio, numero, 0));
  const primero = new Date(desde).getDate();
  return desde === hasta ? `El ${primero}` : `Del ${primero} al ${new Date(hasta).getDate()}`;
}
/* cómo está una semana respecto de hoy: 'futura' (no empezó), 'curso' o 'terminada' */
function momentoDeSemana(lunes) {
  if (lunes > HOY) return 'futura';
  return formatearFecha(sumarDias(parsearFecha(lunes), 6)) >= HOY ? 'curso' : 'terminada';
}
/* los avisos de una semana: cada clase que no se paga "normal" con su motivo; en las canceladas, ¿se paga la cancha? */
function notasDeFila(fila) {
  const puede = puedeEditar(fila.idInstructor) && navigator.onLine !== false;
  return fila.clases
    .filter(clase => !['Clase dada', 'Turno vacío'].includes(clase.motivo))
    .map(clase => {
      const cancelada = /^Cancelada/.test(clase.motivo),
        cuando = `${escaparHtml(fechaConDia(clase.fecha))}, ${escaparHtml(clase.hora)}`,
        motivo = clase.motivo[0].toLowerCase() + clase.motivo.slice(1),
        cabecera = `${cuando[0].toUpperCase()}${cuando.slice(1)}, ${escaparHtml(motivo)}`,
        base = valor =>
          `data-a="canPaga" data-k="${escaparHtml(fila.idInstructor)}|${clase.fecha}|${clase.idClase}|${valor}"`,
        opcion = (valor, texto) =>
          `<button type="button" class="can-sn${(clase.paga ? 'si' : 'no') === valor ? ' on' : ''}" ${base(valor)}${
            puede ? '' : ' disabled'
          } aria-pressed="${(clase.paga ? 'si' : 'no') === valor}">${texto}</button>`;
      return `<li class="can-nota"><span>${cabecera}${
        cancelada ? '.<br>¿Se paga la cancha?' : clase.paga ? '. La cancha se paga.' : '. No se paga.'
      }</span>${cancelada ? `<span class="can-sn-g">${opcion('si', 'Sí')}${opcion('no', 'No')}</span>` : ''}</li>`;
    })
    .join('');
}
/* el tilde del círculo de "pagada" (el mismo dibujo de la ficha 5.5) */
const TILDE = `<svg width="13" height="13" viewBox="0 0 24 24" aria-hidden="true"><path d="M5.5 12.5 L10 17 L18.5 7.5"
  fill="none" stroke="currentColor" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
/* una semana de una sede: círculo de pagado, "Del 1 al 6", cuántas horas y cómo va, y el monto */
function filaDeSemanaHtml(fila, mes, varios) {
  const clave = claveDeFila(fila),
    momento = momentoDeSemana(fila.lunes),
    sePuede = puedeEditar(fila.idInstructor) && (fila.cantidad > 0 || fila.pagado) && navigator.onLine !== false,
    horas = pluralizar(fila.cantidad, 'hora', 'horas'),
    falta = momento === 'terminada' && !fila.pagado && fila.cantidad > 0,
    estadoTexto =
      momento === 'futura'
        ? 'Todavía no empezó'
        : `${horas}, ${momento === 'curso' ? 'en curso' : fila.pagado ? 'pagada' : 'falta pagar'}`,
    notas = notasDeFila(fila);
  const abierta = clave === estado.canchaAbierta ? ' abierta' : '';
  return `<li class="can-fila ${momento}${fila.pagado ? ' pagada' : ''}${abierta}">
  <button type="button" class="can-chk" data-a="canPago" data-k="${escaparHtml(clave)}" aria-pressed="${fila.pagado}"
  aria-label="Marcar como pagada la ${escaparHtml(textoDeSemana(fila.lunes).toLowerCase())}"${
    sePuede ? '' : ' disabled'
  }>${
    fila.pagado ? TILDE : ''
  }</button><button type="button" class="can-sem" data-a="canVer" data-k="${escaparHtml(clave)}"
  aria-label="Ver las clases de la ${escaparHtml(textoDeSemana(fila.lunes).toLowerCase())}"><b>${rangoDeSemana(
    fila.lunes,
    mes
  )}</b><small class="${falta ? 'falta' : ''}">${estadoTexto}</small>${
    varios ? `<small>${escaparHtml(nombreDeInstructor(fila.idInstructor))}</small>` : ''
  }${
    fila.sinCosto
      ? `<small class="can-sin" title="${TEXTO_SIN_COSTO}">${icono('alerta', 14)}sin costo cargado</small>`
      : ''
  }</button><span class="can-monto">${
    momento === 'futura' && !fila.pagado ? '' : `<b>${formatearPrecio(fila.total)}</b>`
  }${
    fila.cambio
      ? `<small class="cob-ncl">Antes ${formatearPrecio(fila.montoPagado)}, ahora ${formatearPrecio(
          fila.total
        )}</small>`
      : ''
  }</span>${notas ? `<ul class="can-notas">${notas}</ul>` : ''}</li>`;
}
/* una tarjeta por sede con sus semanas */
function sedesHtml(filas, mes, varios) {
  const sedes = [];
  for (const fila of filas) {
    let sede = sedes.find(item => item.id === fila.idSede);
    if (!sede) sedes.push((sede = { id: fila.idSede, nombre: fila.sede, filas: [] }));
    sede.filas.push(fila);
  }
  return sedes
    .map(sede => {
      const costo = costoDeCancha(sede.id, '18:00', mes + '-01');
      return `<section class="card can-sede"><div class="can-sede-t"><h3>${escaparHtml(sede.nombre)}</h3>${
        costo ? `<small>${formatearPrecio(costo)} la hora</small>` : ''
      }</div><ul class="can-semanas">${sede.filas
        .sort((a, b) => a.lunes.localeCompare(b.lunes))
        .map(fila => filaDeSemanaHtml(fila, mes, varios))
        .join('')}</ul></section>`;
    })
    .join('');
}
/* llena las tarjetas, la tabla y el detalle sin redibujar toda la pantalla */
export function rellenarCanchas() {
  const body = $('#canBody');
  if (!body) return;
  const mes = mesVisible(),
    filas = filasDelMes(),
    resumen = resumenDeCanchas(filas),
    sinPagar = filas.filter(
      fila => !fila.pagado && fila.cantidad > 0 && formatearFecha(sumarDias(parsearFecha(fila.lunes), 6)) < HOY
    ).length,
    ponerTexto = (id, valor) => {
      const elemento = $('#' + id);
      if (elemento) elemento.innerHTML = valor;
    },
    pagan = filas.reduce((suma, fila) => suma + fila.cantidad, 0),
    sinCosto = filas.reduce((suma, fila) => suma + fila.sinCosto, 0),
    varios = instructoresVisibles().length > 1;
  ponerTexto('canTot', formatearPrecio(resumen.total));
  ponerTexto('canPag', formatearPrecio(resumen.pagado));
  ponerTexto('canFal', formatearPrecio(resumen.falta));
  ponerTexto(
    'canFalN',
    sinPagar
      ? pluralizar(sinPagar, 'semana terminada', 'semanas terminadas') + ' sin pagar.'
      : 'Todas las semanas terminadas están pagas.'
  );
  const aviso = $('#canAviso');
  aviso.hidden = !(filas.length && (!listaDeCanchas(mes) || (pagan && sinCosto === pagan)));
  body.innerHTML = filas.length ? sedesHtml(filas, mes, varios) : '<p class="muted">No hay clases en este mes.</p>';
  const abierta = filas.find(fila => claveDeFila(fila) === estado.canchaAbierta),
    detalle = $('#canDet');
  if (detalle) detalle.remove();
  if (abierta) $('#canLista').insertAdjacentHTML('beforebegin', detalleHtml(abierta));
  else estado.canchaAbierta = '';
}
/* dibuja la pantalla de canchas. 'selector' es la tarjeta de arriba (título, mes ‹ ›, "Ver" y pestañas: la arma
   js/vistas/cobros.js, así se ve igual en las tres vistas). */
export function dibujarCanchas(selector) {
  const stat = (id, etiqueta, lime) =>
    `<section class="card stat din"><span class="k${lime ? ' lime' : ''}" id="${id}">$ 0</span><span
      class="sub">${etiqueta}</span></section>`;
  estado.cambiosSinGuardar = false;
  $('#main').innerHTML =
    avisosHtml() +
    selector +
    subtituloDeCobrosHtml('Lo que se paga de cancha por semana y por sede.') +
    `<div class="cob-arriba"><div class="cob-izq cob-izq-pleno"><section id="canLista"><p class="note" id="canAviso"
    hidden>No hay costos de cancha cargados para este mes (Ajustes, Comisiones).</p><div class="can-sedes"
    id="canBody"></div><details class="ayuda"><summary>¿Cómo se calcula?</summary><p>Cada clase usa el costo de cancha
    de su sede y su horario, del mes de su fecha. Paga la clase dada, el turno vacío (sirve para reservar) y la clase
    cancelada sobre la hora. No paga la clase cancelada con tiempo ni la que se queda sin nadie porque todos avisaron a
    tiempo. Una semana que cruza de mes se cuenta entera en el mes de su lunes. Al tocar "Pagado" queda anotado el total
    de ese momento: si después cambia, la fila avisa cuánto era antes.</p></details></section></div><section
    class="card hueso cob-deben"><span class="k">${
      estado.rol === 'admin' && !estado.instructorDeCobros ? 'Falta pagar de cancha' : 'Te falta pagar'
    }</span><span class="cob-gran" id="canFal">$0</span><span class="cob-sub" id="canFalN"></span
    ></section>${masNumerosHtml(
      stat('canTot', 'Total del mes', true) + stat('canPag', 'Pagado')
    )}</div>`;
  rellenarCanchas();
}
