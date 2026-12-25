/* Vista Cobros · Canchas (1.5.0 · C3): cuánto paga de cancha cada instructor por semana y sede, y si ya lo pagó.
   Qué exporta: dibujarCanchas (arma la pantalla en #main; la llama dibujarCobros cuando se elige "Canchas"),
   rellenarCanchas (rellena solo las tarjetas, la tabla y el detalle), verCancha / cerrarCancha (abrir y cerrar el
   detalle de una fila) y alternarPagoCancha (el botón "Pagado": guarda o saca la marca en
   agendas/{instructor}.pagoCanchas con el monto de ese momento).
   Qué muestra: una fila por semana y sede con las clases que pagan cancha, el total y el botón "Pagado". Si después de
   marcar cambia el total (se canceló una clase, por ejemplo) la fila avisa "Antes $X, ahora $Y" sin tocar la marca.
   Las cuentas están en js/canchas.js; acá solo se dibuja y se guarda.
   Usa: js/estado.js (estado), js/util.js, js/reglas.js (puedeEditar, listaDeCanchas), js/canchas.js (el cálculo),
   js/firebase.js (guardarLote, escribirAgenda) y js/comunes.js (HOY, encabezado, nombres).
   Lo llama: js/vistas/cobros.js (dibujarCobros y rellenarTablaCobros). Los clics (canVer, canPago, canCerrar son claves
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
import { listaDeCanchas, mesDe, puedeEditar } from '../reglas.js?v=1.5.0';
import { canchasDelMes, clavePagoCancha, resumenDeCanchas } from '../canchas.js?v=1.5.0';
import { guardarLote, escribirAgenda } from '../firebase.js?v=1.5.0';
import { HOY, avisosHtml, encabezadoPaginaHtml, listaInstructores, nombreDeInstructor } from '../comunes.js?v=1.5.0';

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

/* ---------- dibujo ---------- */
/* detalle de una fila: cada clase con día, hora, costo y motivo; las que no pagan, en gris */
function detalleHtml(fila) {
  return `<section class="card span4" id="canDet"><div class="ch"><h2>${escaparHtml(textoDeSemana(fila.lunes))}<span
  class="sub"> · ${escaparHtml(fila.sede)} · ${escaparHtml(
    nombreDeInstructor(fila.idInstructor)
  )}</span></h2><button class="ghost" data-a="canCerrar">Cerrar</button></div><ul
  class="cob-lineas can-lineas">${fila.clases
    .map(
      clase =>
        `<li class="${clase.paga ? '' : 'no-paga'}"><span>${escaparHtml(fechaConDia(clase.fecha))} · ${escaparHtml(
          clase.hora
        )} · ${escaparHtml(clase.motivo)}${
          clase.sinCosto ? ` · <span class="sin-precio">${icono('alerta', 16)} sin costo cargado</span>` : ''
        }</span><b>${clase.paga ? formatearPrecio(clase.costo) : 'No paga'}</b></li>`
    )
    .join('')}</ul></section>`;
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
  body.innerHTML = filas.length
    ? filas
        .map(fila => {
          const clave = claveDeFila(fila),
            sePuede =
              puedeEditar(fila.idInstructor) && (fila.cantidad > 0 || fila.pagado) && navigator.onLine !== false;
          return `<tr${clave === estado.canchaAbierta ? ' class="abierta"' : ''}><td data-l="Semana"><button
          class="linkb" data-a="canVer" data-k="${escaparHtml(clave)}" aria-label="Ver las clases de la ${escaparHtml(
            textoDeSemana(fila.lunes).toLowerCase()
          )}">${escaparHtml(textoDeSemana(fila.lunes))}</button>${
            varios ? `<span class="sub"> · ${escaparHtml(nombreDeInstructor(fila.idInstructor))}</span>` : ''
          }</td><td data-l="Sede">${escaparHtml(fila.sede)}</td><td data-l="Clases">${pluralizar(
            fila.cantidad,
            'clase',
            'clases'
          )}${
            fila.cantidad < fila.clases.length
              ? `<span class="sub"> · ${fila.clases.length - fila.cantidad} no paga</span>`
              : ''
          }</td><td class="num" data-l="Total"><b>${formatearPrecio(fila.total)}</b>${
            fila.sinCosto
              ? ` <span class="sin-precio" title="${TEXTO_SIN_COSTO}">${icono('alerta', 16)} sin costo cargado</span>`
              : ''
          }${
            fila.cambio
              ? `<span class="sub cob-ncl">Antes ${formatearPrecio(fila.montoPagado)}, ahora ${formatearPrecio(
                  fila.total
                )}</span>`
              : ''
          }</td><td class="can-pago" data-l="Pagado"><button class="ghost" data-a="canPago" data-k="${escaparHtml(
            clave
          )}" aria-pressed="${fila.pagado}"${sePuede ? '' : ' disabled'}>${
            fila.pagado ? '✓ Pagado' : 'Pagado'
          }</button></td></tr>`;
        })
        .join('')
    : '<tr><td colspan="5" class="muted">No hay clases en este mes.</td></tr>';
  const abierta = filas.find(fila => claveDeFila(fila) === estado.canchaAbierta),
    detalle = $('#canDet');
  if (detalle) detalle.remove();
  if (abierta) $('#canLista').insertAdjacentHTML('beforebegin', detalleHtml(abierta));
  else estado.canchaAbierta = '';
}
/* dibuja la pantalla de canchas. 'selector' es el "Alumnos | Canchas" y 'accionesMes' los botones ‹ › del mes (los arma
   js/vistas/cobros.js, así los dos se ven igual en las dos vistas). */
export function dibujarCanchas(selector, accionesMes) {
  const stat = (id, etiqueta, lime) =>
    `<section class="card stat din"><span class="k${lime ? ' lime' : ''}" id="${id}">$ 0</span><span
      class="sub">${etiqueta}</span></section>`;
  estado.cambiosSinGuardar = false;
  $('#main').innerHTML =
    avisosHtml() +
    encabezadoPaginaHtml('Cobros', 'Lo que se paga de cancha por semana y por sede.', accionesMes) +
    selector +
    `<div class="cob-arriba"><section class="card hueso cob-deben"><span class="k">${
      estado.rol === 'admin' && !estado.instructorDeCobros ? 'Falta pagar de cancha' : 'Te falta pagar'
    }</span><span class="cob-gran" id="canFal">$0</span><span class="cob-sub" id="canFalN"></span></section><div
    class="cob-lados">${stat('canTot', 'Total del mes', true)}${stat('canPag', 'Pagado')}</div></div><section
    class="card span4" id="canLista"><p class="note" id="canAviso" hidden>No hay costos de cancha cargados para este mes
    (Ajustes, Comisiones).</p>
    <div class="scroll"><table class="tbl stack cobros"><thead><tr><th>Semana</th><th>Sede</th><th>Clases</th><th
    class="num">Total</th><th>Pagado</th></tr></thead><tbody id="canBody"></tbody></table></div>
    <details class="ayuda"><summary>¿Cómo se calcula?</summary><p>Cada clase usa el costo de cancha de su sede y su
    horario, del mes de su fecha. Paga la clase dada, el turno vacío (sirve para reservar) y la clase cancelada sobre
    la hora. No paga la clase cancelada con tiempo ni la que se queda sin nadie porque todos avisaron a tiempo. Una
    semana que cruza de mes se cuenta entera en el mes de su lunes. Al tocar "Pagado" queda anotado el total de ese
    momento: si después cambia, la fila avisa cuánto era antes.</p></details></section>`;
  rellenarCanchas();
}
