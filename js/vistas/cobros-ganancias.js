/* Vista Cobros · Ganancias (1.5.0 · C4): por instructor y mes, lo facturado, la cancha, lo del ayudante, la comisión
   de la academia y lo que le queda, más las marcas "Pagado" al ayudante y "Comisión pagada".
   Qué exporta: dibujarGanancias (arma la pantalla en #main; la llama dibujarCobros cuando se elige "Ganancias"),
   rellenarGanancias (rellena las tarjetas y el cuerpo), verAyudante / cerrarAyudante (abrir y cerrar el detalle por
   clase de un ayudante), alternarPagoAyudante (agendas/{líder}.pagoAyudante['AAAA-MM|idAyudante'] = { m: monto }) y
   alternarPagoComision (agendas/{autónomo}.pagoComision['AAAA-MM'] = { m: monto }). Las marcas guardan el monto de
   ese momento: si después cambia, la fila avisa "Antes $X, ahora $Y" sin tocar la marca.
   Las cuentas están en js/ganancias.js; acá solo se dibuja y se guarda.
   Usa: js/estado.js (estado), js/util.js, js/reglas.js (puedeEditar, mesDe), js/ganancias.js (el cálculo),
   js/firebase.js (guardarLote, escribirAgenda) y js/comunes.js (HOY, encabezado, nombres).
   Lo llama: js/vistas/cobros.js (dibujarCobros y rellenarTablaCobros). Los clics (ganVer, ganCerrar, ganPagoAyu,
   ganPagoCom y ganInst son claves de la tabla "acciones") siguen en index.html. Usa el mismo mes y el mismo
   instructor que las otras vistas de Cobros (estado.mesDeCobros, estado.instructorDeCobros). */
import {
  $,
  escaparHtml,
  copiaProfunda,
  fechaConDia,
  formatearPrecio,
  opcionHtml,
  pluralizar
} from '../util.js?v=1.5.0';
import { estado } from '../estado.js?v=1.5.0';
import { mesDe, puedeEditar } from '../reglas.js?v=1.5.0';
import {
  academiaDelMes,
  ayudantesDelLider,
  comisionDelMes,
  gananciasDelMes
} from '../ganancias.js?v=1.5.0';
import { guardarLote, escribirAgenda } from '../firebase.js?v=1.5.0';
import { HOY, avisosHtml, encabezadoPaginaHtml, listaInstructores, nombreDeInstructor } from '../comunes.js?v=1.5.0';

/* aviso cuando falta la lista de % del mes */
const TEXTO_SIN_PORCENTAJES = 'No hay porcentajes cargados para este mes (Ajustes → Canchas y porcentajes).';
/* mes que se está viendo ('AAAA-MM') */
const mesVisible = () => estado.mesDeCobros || mesDe(HOY);
/* ids de los instructores que se ven: el propio (instructor), o el elegido (Editor); '' = Editor viendo a todos */
const instructorElegido = () =>
  estado.rol === 'inst'
    ? estado.agendas[estado.miIdInstructor]
      ? estado.miIdInstructor
      : null
    : estado.instructorDeCobros && estado.agendas[estado.instructorDeCobros]
      ? estado.instructorDeCobros
      : '';
/* un monto como $12.345 */
const precio = monto => formatearPrecio(monto);
/* una celda de la tabla (la etiqueta se ve en el celular) */
const celda = (etiqueta, contenido, clase = '') =>
  `<td${clase ? ` class="${clase}"` : ''} data-l="${etiqueta}">${contenido}</td>`;
/* una tabla: 'columnas' = [[título, ¿número?]] y 'filas' = el HTML de las filas */
const tabla = (columnas, filas) =>
  `<div class="scroll"><table class="tbl stack cobros"><thead><tr>${columnas
    .map(([titulo, numero]) => `<th${numero ? ' class="num"' : ''}>${titulo}</th>`)
    .join('')}</tr></thead><tbody>${filas}</tbody></table></div>`;
/* "Antes $X, ahora $Y" si cambió el monto después de marcar */
const avisoDeCambio = (pago, total) =>
  pago.cambio
    ? `<span class="sub cob-ncl">Antes ${precio(pago.montoPagado)}, ahora ${precio(total)}</span>`
    : '';

/* ---------- acciones ---------- */
/* abre (o cierra, si ya estaba abierto) el detalle de un ayudante (clave 'idLider|idAyudante') */
export function verAyudante(clave) {
  estado.gananciaAbierta = estado.gananciaAbierta === clave ? '' : clave;
  rellenarGanancias();
  if (estado.gananciaAbierta) $('#ganDet')?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
}
/* cierra el detalle abierto (tocar al mismo ayudante otra vez lo cierra) */
export const cerrarAyudante = () => verAyudante(estado.gananciaAbierta);
/* guarda o saca una marca en la agenda de quien paga; 'campo' = pagoAyudante | pagoComision */
function alternarMarca(idInstructor, campo, clave, monto, avisoSi, avisoNo, estaba) {
  const agenda = estado.agendas[idInstructor];
  if (!agenda || !puedeEditar(idInstructor)) return;
  const copia = copiaProfunda(agenda);
  copia[campo] = copia[campo] || {};
  if (copia[campo][clave]) delete copia[campo][clave];
  else copia[campo][clave] = { m: monto };
  guardarLote(b => escribirAgenda(b, idInstructor, copia), estaba ? avisoNo : avisoSi).catch(() => {});
}
/* marca o desmarca "Pagado" al ayudante (clave 'idLider|idAyudante'). Solo el líder (el que paga) o el Editor. */
export function alternarPagoAyudante(clave) {
  const [idLider, idAyudante] = clave.split('|'),
    mes = mesVisible(),
    ayudante = ayudantesDelLider(idLider, mes, HOY)[idAyudante],
    marca = estado.agendas[idLider]?.pagoAyudante?.[mes + '|' + idAyudante];
  if (!ayudante && !marca) return;
  alternarMarca(
    idLider,
    'pagoAyudante',
    mes + '|' + idAyudante,
    ayudante ? ayudante.total : 0,
    'Pago al ayudante marcado',
    'Pago al ayudante desmarcado',
    !!marca
  );
}
/* marca o desmarca "Comisión pagada" del mes (un instructor que paga comisión). Solo él o el Editor. */
export function alternarPagoComision(idInstructor) {
  const mes = mesVisible(),
    comision = comisionDelMes(idInstructor, mes, HOY),
    marca = estado.agendas[idInstructor]?.pagoComision?.[mes];
  if (!comision && !marca) return;
  alternarMarca(
    idInstructor,
    'pagoComision',
    mes,
    comision ? comision.total : 0,
    'Comisión marcada como pagada',
    'Comisión desmarcada',
    !!marca
  );
}

/* ---------- dibujo ---------- */
/* botón "Pagado" (o la marca sola, sin botón, para quien solo mira) */
function botonDePago(accion, clave, pago, texto, sePuede) {
  return `<button class="ghost" data-a="${accion}" data-k="${escaparHtml(clave)}" aria-pressed="${pago.pagado}"${
    sePuede ? '' : ' disabled'
  }>${pago.pagado ? '✓ ' + texto : texto}</button>`;
}
/* detalle de un ayudante: cada clase con valor, cancha, neto y monto; las de $0, en gris con su motivo */
function detalleHtml(idLider, ayudante) {
  return `<section class="card span4" id="ganDet"><div class="ch"><h2>${escaparHtml(
    nombreDeInstructor(ayudante.idAyudante)
  )}<span class="sub"> · ayudante de ${escaparHtml(nombreDeInstructor(idLider))}</span></h2><button class="ghost"
  data-a="ganCerrar">Cerrar</button></div><ul class="cob-lineas can-lineas">${ayudante.clases
    .map(
      clase =>
        `<li class="${clase.monto > 0 ? '' : 'no-paga'}"><span>${escaparHtml(fechaConDia(clase.fecha))} · ${escaparHtml(
          clase.hora
        )} · Clase ${precio(clase.valor)} − cancha ${precio(clase.cancha)} = ${precio(clase.neto)}${
          clase.porcentaje ? ` (${clase.porcentaje}%)` : ''
        }${clase.motivo ? ' · ' + escaparHtml(clase.motivo) : ''}</span><b>${precio(clase.monto)}</b></li>`
    )
    .join('')}</ul></section>`;
}
/* la tabla de sedes de un instructor: facturado, cancha y neto (y % y comisión si paga comisión) */
function tablaDeSedes(datos) {
  const paga = !!datos.comision,
    columnas = [['Sede'], ['Facturado', 1], ['Cancha', 1], ['Neto', 1]].concat(paga ? [['%', 1], ['Comisión', 1]] : []),
    filas = datos.porSede
      .map(
        fila =>
          '<tr>' +
          celda('Sede', escaparHtml(fila.sede)) +
          celda('Facturado', precio(fila.facturado), 'num') +
          celda('Cancha', precio(fila.cancha), 'num') +
          celda('Neto', precio(fila.base), 'num') +
          (paga
            ? celda('%', fila.porcentaje + '%', 'num') + celda('Comisión', `<b>${precio(fila.comision)}</b>`, 'num')
            : '') +
          '</tr>'
      )
      .join('');
  return tabla(columnas, filas);
}
/* lo que cobra el instructor vinculado: la comisión de cada uno de los demás y si ya la pagó */
function comisionesQueCobra(mes) {
  const academia = academiaDelMes(mes, HOY),
    filas = academia.instructores
      .map(fila => {
        const comision = fila.comision;
        return (
          '<tr>' +
          celda('Instructor', escaparHtml(nombreDeInstructor(fila.idInstructor))) +
          celda('Comisión', `<b>${precio(comision.total)}</b>`, 'num') +
          celda(
            'Estado',
            comision.pago.pagado ? '✓ Pagada' + avisoDeCambio(comision.pago, comision.total) : 'Sin pagar'
          ) +
          '</tr>'
        );
      })
      .join('');
  return (
    '<div class="ch"><h2>Comisiones que cobrás</h2></div>' +
    (academia.instructores.length
      ? tabla([['Instructor'], ['Comisión', 1], ['Estado']], filas)
      : '<p class="muted">No hay otros instructores.</p>')
  );
}
/* los ayudantes de un líder: una fila por ayudante con su total y el botón Pagado */
function tablaDeAyudantes(datos, sePuede) {
  const filas = datos.ayudantes
    .map(ayudante => {
      const clave = datos.idInstructor + '|' + ayudante.idAyudante,
        nombre = escaparHtml(nombreDeInstructor(ayudante.idAyudante));
      return (
        `<tr${clave === estado.gananciaAbierta ? ' class="abierta"' : ''}>` +
        celda('Ayudante', `<button class="linkb" data-a="ganVer" data-k="${escaparHtml(clave)}">${nombre}</button>`) +
        celda('Clases', pluralizar(ayudante.clases.length, 'clase', 'clases')) +
        celda('Total', `<b>${precio(ayudante.total)}</b>${avisoDeCambio(ayudante.pago, ayudante.total)}`, 'num') +
        celda('Pagado', botonDePago('ganPagoAyu', clave, ayudante.pago, 'Pagado', sePuede), 'can-pago') +
        '</tr>'
      );
    })
    .join('');
  const columnas = [['Ayudante'], ['Clases'], ['Total', 1], ['Pagado']];
  return '<div class="ch"><h2>Ayudantes</h2></div>' + tabla(columnas, filas);
}
/* lo que ganó como ayudante de otros (solo lectura) */
function tablaComoAyudante(datos) {
  const filas = datos.comoAyudante
    .map(
      ayuda =>
        '<tr>' +
        celda('De', escaparHtml(nombreDeInstructor(ayuda.idLider))) +
        celda('Clases', pluralizar(ayuda.clases.length, 'clase', 'clases')) +
        celda('Total', `<b>${precio(ayuda.total)}</b>`, 'num') +
        celda('Estado', ayuda.pago.pagado ? '✓ Pagado' + avisoDeCambio(ayuda.pago, ayuda.total) : 'Sin pagar') +
        '</tr>'
    )
    .join('');
  return '<div class="ch"><h2>Como ayudante</h2></div>' + tabla([['De'], ['Clases'], ['Total', 1], ['Estado']], filas);
}
/* el cuerpo de un instructor */
function cuerpoDeUno(datos) {
  const sePuede = puedeEditar(datos.idInstructor),
    avisos = [
      datos.sinPrecio ? 'Hay clases sin precio cargado.' : '',
      datos.sinCosto ? 'Hay clases sin costo de cancha cargado.' : '',
      datos.sinPorcentajes ? TEXTO_SIN_PORCENTAJES : ''
    ].filter(Boolean);
  let html = avisos.map(texto => `<p class="note">${escaparHtml(texto)}</p>`).join('');
  html += datos.porSede.length ? tablaDeSedes(datos) : '<p class="muted">No hay clases en este mes.</p>';
  if (datos.comision) {
    const { total, pago } = datos.comision,
      puede = sePuede && (total > 0 || pago.pagado),
      boton = botonDePago('ganPagoCom', datos.idInstructor, pago, 'Comisión pagada', puede);
    html += `<div class="ch"><h2>Comisión del mes<span class="sub"> · ${precio(total)}</span>${avisoDeCambio(
      pago,
      total
    )}</h2>${boton}</div>`;
  } else html += comisionesQueCobra(datos.mes);
  if (datos.ayudantes.length) html += tablaDeAyudantes(datos, sePuede);
  if (datos.comoAyudante.length) html += tablaComoAyudante(datos);
  return html;
}
/* la tabla "Academia": la comisión de cada instructor por sede y el total */
function tablaDeAcademia(academia) {
  const fila = (instructor, sede, monto) =>
      '<tr>' + celda('Instructor', instructor) + celda('Sede', sede) + celda('Comisión', monto, 'num') + '</tr>',
    filas = academia.instructores
      .flatMap(item => {
        const nombre = escaparHtml(nombreDeInstructor(item.idInstructor));
        return item.comision.porSede.length
          ? item.comision.porSede.map(sede => fila(nombre, escaparHtml(sede.sede), precio(sede.comision)))
          : [fila(nombre, '—', precio(0))];
      })
      .join('');
  return (
    `<div class="ch"><h2>Academia<span class="sub"> · ${precio(academia.total)}</span></h2></div>` +
    tabla(
      [['Instructor'], ['Sede'], ['Comisión', 1]],
      filas + fila('<b>Total</b>', '', `<b>${precio(academia.total)}</b>`)
    )
  );
}
/* la comisión de una fila de "Todos": lo que paga, o con un + lo que cobra el vinculado */
const textoDeComision = datos =>
  datos.comision ? precio(datos.comision.total) : '+' + precio(datos.comisionesRecibidas);
/* el cuerpo de "Todos" (Editor): una fila por instructor y, si la academia no está vinculada, la tarjeta Academia */
function cuerpoDeTodos(lista, academia) {
  const filas = lista
    .map(
      datos =>
        '<tr>' +
        celda(
          'Instructor',
          `<button class="linkb" data-a="ganInst" data-k="${escaparHtml(datos.idInstructor)}">${escaparHtml(
            nombreDeInstructor(datos.idInstructor)
          )}</button>`
        ) +
        celda('Facturado', precio(datos.facturado), 'num') +
        celda('Cancha', precio(datos.cancha), 'num') +
celda('Comisión', datos.comision ? precio(datos.comision.total) : '+' + precio(datos.comisionesRecibidas), 'num') +
        celda('Ayudantes', precio(datos.totalAyudantes), 'num') +
        celda('Le queda', `<b>${precio(datos.queda)}</b>`, 'num') +
        '</tr>'
    )
    .join('');
  const columnas = [['Instructor'], ['Facturado', 1], ['Cancha', 1], ['Comisión', 1], ['Ayudantes', 1]].concat([
    ['Le queda', 1]
  ]);
  return tabla(columnas, filas) + (academia.vinculado ? '' : tablaDeAcademia(academia));
}
/* llena las tarjetas y el cuerpo sin redibujar toda la pantalla */
export function rellenarGanancias() {
  const cuerpo = $('#ganCont');
  if (!cuerpo) return;
  const mes = mesVisible(),
    elegido = instructorElegido(),
    cache = {},
    ponerTexto = (id, valor) => {
      const elemento = $('#' + id);
      if (elemento) elemento.innerHTML = valor;
    },
    mostrar = (id, visible) => {
      const elemento = $('#' + id);
      if (elemento) elemento.hidden = !visible;
    };
  const detalleAnterior = $('#ganDet');
  if (detalleAnterior) detalleAnterior.remove();
  if (elegido === null) {
    cuerpo.innerHTML = '<p class="muted">No hay datos para mostrar.</p>';
    return;
  }
  let estimado = false;
  if (elegido) {
    const datos = gananciasDelMes(elegido, mes, HOY, cache);
    estimado = datos.estimado;
    ponerTexto('ganFac', precio(datos.facturado));
    ponerTexto('ganCan', precio(datos.cancha));
    ponerTexto('ganComEt', datos.comision ? 'Comisión' : 'Comisiones que cobrás');
    ponerTexto('ganCom', precio(datos.comision ? datos.comision.total : datos.comisionesRecibidas));
    mostrar('ganAyuCard', datos.ayudantes.length > 0 || datos.comoAyudante.length > 0);
    ponerTexto('ganAyuEt', datos.ayudantes.length ? 'Ayudantes' : 'Como ayudante');
    ponerTexto('ganAyu', precio(datos.ayudantes.length ? datos.totalAyudantes : datos.totalComoAyudante));
    ponerTexto('ganQue', precio(datos.queda));
    cuerpo.innerHTML = cuerpoDeUno(datos);
    const abierta = estado.gananciaAbierta.split('|'),
      ayudante = abierta[0] === elegido ? ayudantesDelLider(elegido, mes, HOY, cache)[abierta[1]] : null;
    if (ayudante) $('#ganLista').insertAdjacentHTML('beforebegin', detalleHtml(elegido, ayudante));
    else estado.gananciaAbierta = '';
  } else {
    const ids = listaInstructores().map(([id]) => id),
      lista = ids.map(id => gananciasDelMes(id, mes, HOY, cache)),
      academia = academiaDelMes(mes, HOY, cache),
      suma = campo => lista.reduce((total, datos) => total + datos[campo], 0);
    estimado = lista.some(datos => datos.estimado);
    ponerTexto('ganFac', precio(suma('facturado')));
    ponerTexto('ganCan', precio(suma('cancha')));
    ponerTexto('ganComEt', 'Comisiones');
    ponerTexto('ganCom', precio(academia.total));
    mostrar('ganAyuCard', lista.some(datos => datos.ayudantes.length > 0));
    ponerTexto('ganAyuEt', 'Ayudantes');
    ponerTexto('ganAyu', precio(suma('totalAyudantes')));
    ponerTexto('ganQue', precio(suma('queda')));
    const avisos = [
      lista.some(datos => datos.sinPrecio) ? 'Hay clases sin precio cargado.' : '',
      lista.some(datos => datos.sinCosto) ? 'Hay clases sin costo de cancha cargado.' : '',
      lista.some(datos => datos.sinPorcentajes) ? TEXTO_SIN_PORCENTAJES : ''
    ].filter(Boolean);
    cuerpo.innerHTML =
      avisos.map(texto => `<p class="note">${escaparHtml(texto)}</p>`).join('') + cuerpoDeTodos(lista, academia);
    estado.gananciaAbierta = '';
  }
  ponerTexto('ganQueEt', estimado ? 'Te queda · estimado' : 'Te queda');
}
/* dibuja la pantalla de ganancias. 'selector' es el "Alumnos | Canchas | Ganancias" y 'accionesMes' los botones ‹ › del
   mes (los arma js/vistas/cobros.js, así se ven igual en todas las vistas). */
export function dibujarGanancias(selector, accionesMes) {
  const esEditor = estado.rol === 'admin',
    stat = (id, etiqueta, lime, idEtiqueta) =>
      `<section class="card stat din${id === 'ganQue' ? ' span2' : ''}"${
        id === 'ganAyu' ? ' id="ganAyuCard" hidden' : ''
      }><span class="k${
        lime ? ' lime' : ''
      }" id="${id}">$ 0</span><span class="sub" id="${idEtiqueta}">${etiqueta}</span></section>`;
  estado.cambiosSinGuardar = false;
  $('#main').innerHTML =
    avisosHtml() +
    encabezadoPaginaHtml('Cobros', 'Lo que facturás, la cancha, la comisión y lo que te queda.', accionesMes) +
    selector +
    `<div class="bento">${stat('ganFac', 'Facturado', false, 'ganFacEt')}${stat(
      'ganCan',
      'Cancha',
      false,
      'ganCanEt'
    )}${stat('ganCom', 'Comisión', false, 'ganComEt')}${stat('ganAyu', 'Ayudantes', false, 'ganAyuEt')}${stat(
      'ganQue',
      'Te queda',
      true,
      'ganQueEt'
    )}<section class="card span4" id="ganLista">${
      esEditor
        ? `<div class="fl" style="margin:0"><label>Instructor<select data-ci>${opcionHtml(
            '',
            'Todos',
            estado.instructorDeCobros
          )}${listaInstructores()
            .map(([id, agenda]) => opcionHtml(id, agenda.nombre || 'Instructor', estado.instructorDeCobros))
            .join('')}</select></label></div>`
        : ''
    }<div id="ganCont"></div>
    <details class="ayuda"><summary>¿Cómo se calcula?</summary><p>Facturado es lo mismo que ves en Alumnos (cuota y
    clases sueltas del mes, sin la deuda anterior), se haya cobrado o no. Cancha es lo mismo que ves en Canchas. Si una
    clase tiene ayudante, a lo que factura la clase se le resta su cancha y el ayudante cobra su porcentaje de lo que
    queda (si la cancha cubre todo, cobra $0). Los autónomos pagan a la academia un porcentaje (por sede) de lo
facturado menos la cancha; el instructor vinculado a la academia no paga, y cobra esas comisiones. Mientras el mes no
    termina, los números son estimados porque cuentan todas las clases agendadas. Al tocar "Pagado" queda anotado el
    monto de ese momento: si después cambia, la fila avisa cuánto era antes.</p></details></section></div>`;
  rellenarGanancias();
}
