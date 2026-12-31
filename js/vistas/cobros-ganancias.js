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
   Lo llama: js/vistas/cobros.js (dibujarCobros y rellenarCobros). Los clics (ganVer, ganCerrar, ganPagoAyu,
   ganPagoCom y ganInst son claves de la tabla "acciones") siguen en index.html. Usa el mismo mes y el mismo
   instructor que las otras vistas de Cobros (estado.mesDeCobros, estado.instructorDeCobros). */
import { $, escaparHtml, copiaProfunda, fechaConDia, formatearPrecio, pluralizar } from '../util.js?v=2.1.1';
import { estado } from '../estado.js?v=2.1.1';
import { icono } from '../iconos.js?v=2.1.1';
import { mesDe, puedeEditar } from '../reglas.js?v=2.1.1';
import {
  academiaDelMes,
  ayudantesDelLider,
  comisionDelMes,
  gananciasDelMes,
  instructorVinculado
} from '../ganancias.js?v=2.1.1';
import { guardarLote, escribirAgenda } from '../firebase.js?v=2.1.1';
import {
  HOY,
  avisosHtml,
  masNumerosHtml,
  subtituloDeCobrosHtml,
  listaInstructores,
  nombreDeInstructor
} from '../comunes.js?v=2.1.1';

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
/* cómo se nombra a un instructor en una tarjeta: el nombre de pila, o el entero si hay otro que se llama igual */
function nombreCorto(idInstructor) {
  const pila = id => nombreDeInstructor(id).split(' ')[0],
    repetido = listaInstructores().some(([id]) => id !== idInstructor && pila(id) === pila(idInstructor));
  return escaparHtml(repetido ? nombreDeInstructor(idInstructor) : pila(idInstructor));
}
/* un grupo de tarjetas con su título arriba ('' = sin título) */
const grupoDeTarjetas = (titulo, tarjetas) =>
  `${titulo ? `<h2 class="gan-titulo">${titulo}</h2>` : ''}<div class="gan-tarjetas">${tarjetas}</div>`;
/* "Antes $X, ahora $Y" si cambió el monto después de marcar */
const avisoDeCambio = (pago, total) =>
  pago.cambio ? `<span class="sub cob-ncl">Antes ${precio(pago.montoPagado)}, ahora ${precio(total)}</span>` : '';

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
/* el ícono que va antes de "Pagado" o "Pagada" en la nota de una tarjeta */
const PAGO_LISTO = `<span class="pagado-ok">${icono('listo', 14)}</span>`;
/* botón "Pagado" (o la marca sola, sin botón, para quien solo mira) */
function botonDePago(accion, clave, pago, texto, sePuede) {
  return `<button class="ghost" data-a="${accion}" data-k="${escaparHtml(clave)}" aria-pressed="${pago.pagado}"${
    sePuede && navigator.onLine !== false ? '' : ' disabled'
  }>${pago.pagado ? `${icono('listo', 14)} ${texto}` : texto}</button>`;
}
/* detalle de un ayudante: cada clase con valor, cancha, neto y monto; las de $0, en gris con su motivo */
function detalleHtml(idLider, ayudante) {
  return `<section class="card span4" id="ganDet"><div class="ch"><h2>${escaparHtml(
    nombreDeInstructor(ayudante.idAyudante)
  )}<span class="sub"> ayudante de ${escaparHtml(nombreDeInstructor(idLider))}</span></h2><button class="ghost"
  data-a="ganCerrar">Cerrar</button></div><ul class="cob-lineas can-lineas">${ayudante.clases
    .map(
      clase =>
        `<li class="${clase.monto > 0 ? '' : 'no-paga'}"><span>${escaparHtml(fechaConDia(clase.fecha))}, ${escaparHtml(
          clase.hora
        )}, Clase ${precio(clase.valor)} − cancha ${precio(clase.cancha)} = ${precio(clase.neto)}${
          clase.porcentaje ? ` (${clase.porcentaje}%)` : ''
        }${clase.motivo ? ', ' + escaparHtml(clase.motivo) : ''}</span><b>${precio(clase.monto)}</b></li>`
    )
    .join('')}</ul></section>`;
}
/* una línea de la cuenta de una tarjeta: texto a la izquierda y monto a la derecha */
const lineaDeCuenta = (texto, monto) => `<li><span>${texto}</span><b>${monto}</b></li>`;
/* una tarjeta: título y aclaración a la izquierda, el monto grande a la derecha, la cuenta línea por línea y una nota.
   'signo' = 'suma' (verde, con +), 'resta' (rojo, con −) o '' (sin color) */
function tarjetaHtml({ titulo, sub, monto, signo = '', cuenta = '', nota = '', boton = '' }) {
  const delante = { suma: '+ ', resta: '− ' }[signo] || '';
  return `<section class="card gan-sede"><div class="gan-sede-t"><div><b>${titulo}</b><small>${sub}</small></div
  ><span class="gan-monto ${signo}">${delante}${precio(monto)}</span></div>${cuenta ? `<ul>${cuenta}</ul>` : ''}${
    nota ? `<small class="gan-nota">${nota}</small>` : ''
  }${boton}</section>`;
}
/* la nota de un mes que todavía no terminó: los números cuentan también las clases que faltan dar */
const notaDelMes = mes => (mes >= mesDe(HOY) ? 'Estimado con todo el mes. Se paga cuando termina.' : '');
/* las tarjetas de la comisión de un instructor, una por sede: quién le paga a quién, cuánto y cómo sale la cuenta.
   'neutro' = nombra a los dos, sin + ni − (la vista de toda la academia); 'estado' = texto extra de la nota */
function tarjetasDeComision(idPaga, comision, mes, neutro = false, textoDeEstado = '') {
  const idCobra = instructorVinculado(),
    pagoYo = !neutro && idPaga === estado.miIdInstructor,
    cobroYo = !neutro && !!idCobra && idCobra === estado.miIdInstructor,
    cobra = idCobra ? nombreCorto(idCobra) : 'la academia',
    titulo = pagoYo
      ? `Le pagás a ${cobra}`
      : cobroYo
        ? `Te paga ${nombreCorto(idPaga)}`
        : `${nombreCorto(idPaga)} le paga a ${cobra}`;
  return comision.porSede
    .map(fila => {
      const sede = escaparHtml(fila.sede),
        conCancha = fila.cancha > 0;
      return tarjetaHtml({
        titulo,
        sub: `${fila.porcentaje}% de ${conCancha ? 'la ganancia' : 'lo cobrado'} en ${sede}`,
        monto: fila.comision,
        signo: pagoYo ? 'resta' : cobroYo ? 'suma' : '',
        cuenta:
          lineaDeCuenta(`Cobrado en ${sede}`, precio(fila.facturado)) +
          (conCancha
            ? lineaDeCuenta('Menos la cancha', '− ' + precio(fila.cancha)) +
              lineaDeCuenta('Ganancia', precio(fila.base))
            : '') +
          lineaDeCuenta(`El ${fila.porcentaje}%`, precio(fila.comision)),
        nota: [textoDeEstado, notaDelMes(mes)].filter(Boolean).join(' ')
      });
    })
    .join('');
}
/* las tarjetas de sedes de quien no paga comisión (el vinculado): lo facturado, la cancha y lo que queda */
const tarjetasDeSedes = datos =>
  datos.porSede
    .map(fila =>
      tarjetaHtml({
        titulo: escaparHtml(fila.sede),
        sub: 'Lo cobrado menos la cancha',
        monto: fila.base,
        cuenta:
          lineaDeCuenta('Cobrado', precio(fila.facturado)) +
          (fila.cancha > 0 ? lineaDeCuenta('Menos la cancha', '− ' + precio(fila.cancha)) : '')
      })
    )
    .join('');
/* lo que cobra el instructor vinculado: la comisión de cada uno de los demás y si ya la pagó */
function comisionesQueCobra(mes) {
  const academia = academiaDelMes(mes, HOY),
    tarjetas = academia.instructores
      .map(({ idInstructor, comision }) => {
        const { pago, total } = comision;
        return tarjetasDeComision(
          idInstructor,
          comision,
          mes,
          false,
          pago.pagado ? `${PAGO_LISTO} Pagada. ${avisoDeCambio(pago, total)}` : 'Sin pagar.'
        );
      })
      .join('');
  return tarjetas
    ? grupoDeTarjetas('Comisiones que cobrás', tarjetas)
    : '<h2 class="gan-titulo">Comisiones que cobrás</h2><p class="muted">No hay comisiones en este mes.</p>';
}
/* los ayudantes de un líder: una tarjeta por ayudante con su total y el botón Pagado */
const tarjetasDeAyudantes = (datos, sePuede) =>
  datos.ayudantes
    .map(ayudante => {
      const clave = datos.idInstructor + '|' + ayudante.idAyudante;
      return tarjetaHtml({
        titulo: `<button class="linkb" data-a="ganVer" data-k="${escaparHtml(clave)}">${escaparHtml(
          nombreDeInstructor(ayudante.idAyudante)
        )}</button>`,
        sub: pluralizar(ayudante.clases.length, 'clase', 'clases') + ' como ayudante',
        monto: ayudante.total,
        nota: avisoDeCambio(ayudante.pago, ayudante.total),
        boton: botonDePago('ganPagoAyu', clave, ayudante.pago, 'Pagado', sePuede)
      });
    })
    .join('');
/* lo que ganó como ayudante de otros (solo lectura) */
const tarjetasComoAyudante = datos =>
  datos.comoAyudante
    .map(ayuda =>
      tarjetaHtml({
        titulo: `De ${escaparHtml(nombreDeInstructor(ayuda.idLider))}`,
        sub: pluralizar(ayuda.clases.length, 'clase', 'clases') + ' como ayudante',
        monto: ayuda.total,
        nota: ayuda.pago.pagado ? `${PAGO_LISTO} Pagado. ${avisoDeCambio(ayuda.pago, ayuda.total)}` : 'Sin pagar.'
      })
    )
    .join('');
/* el cuerpo de un instructor */
function cuerpoDeUno(datos) {
  const sePuede = puedeEditar(datos.idInstructor),
    avisos = [
      datos.sinPrecio ? 'Hay clases sin precio cargado.' : '',
      datos.sinCosto ? 'Hay clases sin costo de cancha cargado.' : '',
      datos.sinPorcentajes ? TEXTO_SIN_PORCENTAJES : ''
    ].filter(Boolean);
  let html = avisos.map(texto => `<p class="note">${escaparHtml(texto)}</p>`).join('');
  if (!datos.porSede.length) html += '<p class="muted">No hay clases en este mes.</p>';
  if (datos.comision) {
    const { total, pago } = datos.comision,
      puede = sePuede && (total > 0 || pago.pagado),
      deLaComision = tarjetaHtml({
        titulo: 'Comisión del mes',
        sub: 'La suma de todas las sedes',
        monto: total,
        nota: avisoDeCambio(pago, total),
        boton: botonDePago('ganPagoCom', datos.idInstructor, pago, 'Comisión pagada', puede)
      });
    html += grupoDeTarjetas('', tarjetasDeComision(datos.idInstructor, datos.comision, datos.mes) + deLaComision);
  } else html += grupoDeTarjetas('', tarjetasDeSedes(datos)) + comisionesQueCobra(datos.mes);
  if (datos.ayudantes.length) html += grupoDeTarjetas('Ayudantes', tarjetasDeAyudantes(datos, sePuede));
  if (datos.comoAyudante.length) html += grupoDeTarjetas('Como ayudante', tarjetasComoAyudante(datos));
  return html;
}
/* la tarjeta de un instructor en "Academia": lo que le queda y cómo sale; tocar el nombre abre lo suyo */
function tarjetaDeInstructor(datos) {
  const nombre = escaparHtml(nombreDeInstructor(datos.idInstructor)),
    linea = (texto, monto, signo) => (monto ? lineaDeCuenta(texto, signo + precio(monto)) : '');
  return tarjetaHtml({
    titulo: `<button class="linkb" data-a="ganInst" data-k="${escaparHtml(datos.idInstructor)}">${nombre}</button>`,
    sub: 'Lo que le queda',
    monto: datos.queda,
    cuenta:
      lineaDeCuenta('Facturado', precio(datos.facturado)) +
      linea('Menos la cancha', datos.cancha, '− ') +
      linea('Comisión que paga', datos.comision?.total, '− ') +
      linea('Comisiones que recibe', datos.comisionesRecibidas, '+ ') +
      linea('Ayudantes', datos.totalAyudantes, '− ') +
      linea('Como ayudante', datos.totalComoAyudante, '+ ')
  });
}
/* el cuerpo de "Academia" (Editor): las comisiones (quién le paga a quién) y lo que le queda a cada instructor */
function cuerpoDeTodos(lista, academia, mes) {
  const comisiones = academia.instructores
    .map(({ idInstructor, comision }) => {
      const { pago, total } = comision;
      return tarjetasDeComision(
        idInstructor,
        comision,
        mes,
        true,
        pago.pagado ? `${PAGO_LISTO} Pagada. ${avisoDeCambio(pago, total)}` : 'Sin pagar.'
      );
    })
    .join('');
  return (
    (comisiones ? grupoDeTarjetas('Comisiones', comisiones) : '') +
    grupoDeTarjetas('Lo que le queda a cada uno', lista.map(tarjetaDeInstructor).join(''))
  );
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
    ponerTexto('ganComEt', datos.comision ? 'Lo que pagás' : 'Lo que recibís');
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
    ponerTexto('ganComEt', 'Comisiones de la academia');
    ponerTexto('ganCom', precio(academia.total));
    mostrar(
      'ganAyuCard',
      lista.some(datos => datos.ayudantes.length > 0)
    );
    ponerTexto('ganAyuEt', 'Ayudantes');
    ponerTexto('ganAyu', precio(suma('totalAyudantes')));
    ponerTexto('ganQue', precio(suma('queda')));
    const avisos = [
      lista.some(datos => datos.sinPrecio) ? 'Hay clases sin precio cargado.' : '',
      lista.some(datos => datos.sinCosto) ? 'Hay clases sin costo de cancha cargado.' : '',
      lista.some(datos => datos.sinPorcentajes) ? TEXTO_SIN_PORCENTAJES : ''
    ].filter(Boolean);
    cuerpo.innerHTML =
      avisos.map(texto => `<p class="note">${escaparHtml(texto)}</p>`).join('') + cuerpoDeTodos(lista, academia, mes);
    estado.gananciaAbierta = '';
  }
  ponerTexto('ganQueEt', estimado ? 'Tu ganancia, estimada' : 'Tu ganancia');
}
/* dibuja la pantalla de ganancias. 'selector' es la tarjeta de arriba (título, mes ‹ ›, "Ver" y pestañas: la arma
   js/vistas/cobros.js, así se ve igual en las tres vistas). */
export function dibujarGanancias(selector) {
  const stat = (id, etiqueta, idEtiqueta, clases = '') =>
    `<section class="card stat din${clases}"${
      id === 'ganAyu' ? ' id="ganAyuCard" hidden' : ''
    }><span class="k" id="${id}">$
    0</span><span class="sub" id="${idEtiqueta}">${etiqueta}</span></section>`;
  estado.cambiosSinGuardar = false;
  $('#main').innerHTML =
    avisosHtml() +
    selector +
    subtituloDeCobrosHtml(
      'Lo que facturás, la cancha, las comisiones y lo que te queda. ' +
        'Cada comisión la marca quien la paga, o el Editor.'
    ) +
    `<div class="cob-arriba"><div class="cob-izq cob-izq-pleno"><section class="gan-lista"
    id="ganLista"><div id="ganCont"></div>
    <details class="ayuda"><summary>¿Cómo se calcula?</summary><p>Facturado es lo mismo que ves en Alumnos (cuota y
    clases sueltas del mes, sin la deuda anterior), se haya cobrado o no. Cancha es lo mismo que ves en la pestaña
    Cancha. Si una clase tiene ayudante, a lo que factura la clase se le resta su cancha y el ayudante cobra su
    porcentaje de lo que queda (si la cancha cubre todo, cobra $0). Los autónomos pagan a la academia un porcentaje
    (por sede) de lo facturado menos la cancha; el instructor vinculado a la academia no paga, y cobra esas
    comisiones. Mientras el mes no termina, los números son estimados porque cuentan todas las clases agendadas. Al
    tocar "Pagado" queda anotado el monto de ese momento: si después cambia, la fila avisa cuánto era
    antes.</p></details></section></div><section class="card hueso cob-deben"><span class="k" id="ganQueEt">Tu
    ganancia</span><span class="cob-gran" id="ganQue">$0</span></section>${masNumerosHtml(
      stat('ganFac', 'Facturado', 'ganFacEt') +
        stat('ganCan', 'Cancha', 'ganCanEt') +
        stat('ganCom', 'Comisión', 'ganComEt') +
        stat('ganAyu', 'Ayudantes', 'ganAyuEt')
    )}</div>`;
  rellenarGanancias();
}
