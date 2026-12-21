/* Vista Cobros (1.4.0 · C4): cuánto debe cada alumno en el mes: la cuota de la membresía y las clases sueltas.
   Qué exporta: dibujarCobros (arma la pantalla en #main), rellenarTablaCobros (rellena solo las tarjetas, la tabla y el
   detalle, sin redibujar todo), irAlMesDeCobros (‹ ›), verCobro / cerrarCobro (abrir y cerrar el detalle de un alumno),
   ordenarCobros / invertirOrdenCobros y recalcularCuota (vuelve a congelar la cuota de un alumno, con doble toque).
   Qué hace al abrirse: congela las cuotas que falten (cuotasPendientesDeCongelar de js/cobros.js) en las agendas que el
   usuario puede escribir; las demás se muestran "estimadas". No toca nada más.
   Usa: js/estado.js (estado), js/util.js, js/reglas.js (permisos, sedes), js/cobros.js (el cálculo),
   js/firebase.js (guardarLote, escribirAgenda) y js/comunes.js (HOY, encabezadoPaginaHtml, nombres…).
   Lo llama: dibujar() y refrescar() en index.html cuando la pestaña es "cobros"; los clics (cobVer, cobSort… son claves
   de la tabla "acciones", no nombres de funciones) siguen en index.html y usan estas funciones. */
import {
  $,
  escaparHtml,
  DIAS_CORTOS,
  copiaProfunda,
  fechaConDia,
  fechaDiaMes,
  formatearPrecio,
  nombreDeMes,
  normalizarTexto,
  opcionHtml,
  pluralizar,
  sumarMeses
} from '../util.js?v=1.3.0';
import { estado } from '../estado.js?v=1.3.0';
import { DIA_LIMITE_MEMBRESIA, mesDe, puedeEditar, sedePorId } from '../reglas.js?v=1.3.0';
import { cobrosDelMes, congelarCuota, cuotasPendientesDeCongelar } from '../cobros.js?v=1.3.0';
import { guardarLote, escribirAgenda } from '../firebase.js?v=1.3.0';
import {
  HOY,
  avisosHtml,
  compararAlumnos,
  encabezadoPaginaHtml,
  listaInstructores,
  mostrarAviso,
  nombreCompleto,
  nombreDeInstructor
} from '../comunes.js?v=1.3.0';

/* columnas de la tabla: [clave, título, ¿es número?]. En el celular solo se ven Alumno y Total. */
const COLUMNAS_COBROS = [
  ['nom', 'Alumno', false],
  ['cuo', 'Cuota', true],
  ['cla', 'Clases sueltas', true],
  ['fal', 'Faltas', true],
  ['tot', 'Total', true],
  ['alf', 'A la fecha', true]
];
/* qué cuotas ya se intentaron guardar en esta sesión (así una escritura que falla no se repite sin parar) */
const cuotasIntentadas = new Set();
/* mes que se está viendo ('AAAA-MM'): el que eligió el usuario o el mes en curso */
const mesVisible = () => estado.mesDeCobros || mesDe(HOY);
/* ids de los instructores cuyos cobros se ven: el propio (instructor), o todos / el elegido (Editor) */
const instructoresVisibles = () =>
  estado.rol === 'inst'
    ? [estado.miIdInstructor].filter(id => estado.agendas[id])
    : estado.instructorDeCobros && estado.agendas[estado.instructorDeCobros]
      ? [estado.instructorDeCobros]
      : listaInstructores().map(([id]) => id);
/* clave de una fila ('idInstructor|idAlumno') */
const claveDeFila = fila => fila.idInstructor + '|' + fila.idAlumno;
/* nombre para mostrar de una fila: la ficha, o el nombre suelto de un turno viejo (sin ficha) */
const nombreDeFila = fila =>
  fila.sinFicha ? fila.idAlumno : nombreCompleto(estado.alumnos[fila.idAlumno]) || 'Alumno';
/* las filas del mes: una por alumno y por instructor, filtradas por el buscador y ordenadas */
function filasDelMes() {
  const mes = mesVisible(),
    palabras = normalizarTexto(estado.busquedaCobros).split(' ').filter(Boolean),
    filas = instructoresVisibles().flatMap(idInstructor => cobrosDelMes(mes, idInstructor, HOY));
  const { col, dir } = estado.ordenCobros,
    valor = fila =>
      ({
        cuo: fila.cuota ? fila.cuota.total : 0,
        cla: fila.clasesSueltas,
        fal: fila.faltas,
        tot: fila.total,
        alf: fila.aLaFecha
      })[col];
  return filas
    .filter(fila => palabras.every(palabra => normalizarTexto(nombreDeFila(fila)).includes(palabra)))
    .sort((filaA, filaB) => {
      const porNombre = fila => (fila.sinFicha ? { nombre: fila.idAlumno } : estado.alumnos[fila.idAlumno] || {});
      const nombres = compararAlumnos(porNombre(filaA), porNombre(filaB));
      return col === 'nom' ? nombres * dir : (valor(filaB) - valor(filaA)) * dir || nombres;
    });
}
const MARCA_MEMBRESIA = ' <span class="mb" title="Tiene membresía" aria-label="Tiene membresía">M</span>';
/* ---------- congelar las cuotas que falten ---------- */
/* guarda en cobros[mes] las cuotas pendientes de las agendas que el usuario puede escribir */
function congelarCuotasPendientes(mes) {
  const idsEscribibles = instructoresVisibles().filter(puedeEditar),
    pendientes = cuotasPendientesDeCongelar(mes, HOY, idsEscribibles).filter(
      p => !cuotasIntentadas.has(`${mes}|${p.idInstructor}|${p.idAlumno}`)
    );
  if (!pendientes.length) return;
  const agendas = {};
  for (const { idInstructor, idAlumno, cuota } of pendientes) {
    cuotasIntentadas.add(`${mes}|${idInstructor}|${idAlumno}`);
    agendas[idInstructor] = agendas[idInstructor] || copiaProfunda(estado.agendas[idInstructor]);
    const agenda = agendas[idInstructor];
    agenda.cobros = agenda.cobros || {};
    agenda.cobros[mes] = agenda.cobros[mes] || { creada: HOY, cuotas: {} };
    agenda.cobros[mes].cuotas[idAlumno] = cuota;
  }
  guardarLote(b => {
    for (const [id, agenda] of Object.entries(agendas)) escribirAgenda(b, id, agenda);
  }).catch(() => {});
}
/* "Recalcular cuota": el primer toque pide confirmar; el segundo la vuelve a congelar con los datos de hoy (conserva el
   "desde") */
export function recalcularCuota(clave) {
  if (estado.recalcularCuota !== clave) {
    estado.recalcularCuota = clave;
    rellenarTablaCobros();
    return;
  }
  const [idInstructor, idAlumno] = clave.split('|'),
    mes = mesVisible(),
    agenda = estado.agendas[idInstructor],
    vieja = agenda?.cobros?.[mes]?.cuotas?.[idAlumno];
  estado.recalcularCuota = '';
  if (!vieja || !puedeEditar(idInstructor)) return;
  const nueva = congelarCuota(idInstructor, idAlumno, mes, HOY, vieja.desde);
  if (!nueva) {
    mostrarAviso('No hay turnos fijos para calcular la cuota de este mes');
    rellenarTablaCobros();
    return;
  }
  const copia = copiaProfunda(agenda);
  copia.cobros[mes].cuotas[idAlumno] = nueva;
  guardarLote(b => escribirAgenda(b, idInstructor, copia), 'Cuota recalculada').catch(() => {});
}
/* ---------- acciones de la pantalla ---------- */
/* pasa al mes anterior (-1) o siguiente (+1); no se ve más allá del mes que viene */
export function irAlMesDeCobros(paso) {
  const nuevo = sumarMeses(mesVisible(), paso);
  if (nuevo > sumarMeses(mesDe(HOY), 1)) return;
  estado.mesDeCobros = nuevo === mesDe(HOY) ? '' : nuevo;
  estado.cobroAbierto = '';
  estado.recalcularCuota = '';
  dibujarCobros();
}
/* abre (o cierra, si ya estaba abierto) el detalle de una fila */
export function verCobro(clave) {
  estado.cobroAbierto = estado.cobroAbierto === clave ? '' : clave;
  estado.recalcularCuota = '';
  rellenarTablaCobros();
  if (estado.cobroAbierto) $('#cobDet')?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
}
/* "Cancelar" del recálculo: deja el detalle abierto y saca el pedido de confirmación */
export function cancelarRecalculo() {
  estado.recalcularCuota = '';
  rellenarTablaCobros();
}
/* cierra el detalle abierto (tocar la misma fila otra vez lo cierra) */
export const cerrarCobro = () => verCobro(estado.cobroAbierto);
/* ordena por una columna: el mismo toque invierte el sentido */
export function ordenarCobros(columna) {
  const mismo = estado.ordenCobros.col === columna;
  estado.ordenCobros = { col: columna, dir: mismo ? -estado.ordenCobros.dir : 1 };
  rellenarTablaCobros();
}
/* invierte el sentido del orden actual (el botón ⇅ del celular) */
export function invertirOrdenCobros() {
  estado.ordenCobros = { ...estado.ordenCobros, dir: -estado.ordenCobros.dir };
  rellenarTablaCobros();
}
/* ---------- dibujo ---------- */
/* nombre de un turno para el detalle: 'Mar 18:00 · Sede' */
function textoDeTurno(idInstructor, idClase) {
  const clase = estado.agendas[idInstructor]?.clases?.[idClase];
  return clase
    ? `${DIAS_CORTOS[+clase.dia]} ${clase.hora}${sedePorId(clase.sede) ? ' · ' + sedePorId(clase.sede).nombre : ''}`
    : 'Turno dado de baja';
}
/* HTML del detalle de una fila: cuota, líneas por fecha, formas de pago y botón de recalcular */
function detalleHtml(fila) {
  const mes = mesVisible(),
    clave = claveDeFila(fila),
    cuota = fila.cuota;
  let html = `<section class="card span4" id="cobDet"><div class="ch"><h2>${escaparHtml(nombreDeFila(fila))}<span
  class="sub"> · ${escaparHtml(nombreDeMes(mes))} · con ${escaparHtml(
    nombreDeInstructor(fila.idInstructor)
  )}</span></h2><button
  class="ghost" data-a="cobCerrar">Cerrar</button></div>`;
  if (cuota) {
    html += `<h3>Membresía${cuota.estimada ? ' <span class="tag-estim">estimada</span>' : ''}</h3><p>${pluralizar(
      cuota.clases,
      'clase',
      'clases'
    )}${cuota.desc ? ` · −${cuota.desc}%` : ''} · <b>${formatearPrecio(cuota.total)}</b> · ${
      cuota.vencida
        ? '<span class="vencida">vencida (vencía el ' + DIA_LIMITE_MEMBRESIA + ')</span>'
        : 'vence el ' + DIA_LIMITE_MEMBRESIA + '/' + Number(mes.slice(5))
    }${cuota.sinPrecio ? ' · <span class="sin-precio">⚠ sin precio</span>' : ''}</p><ul
    class="cob-turnos">${cuota.turnos
      .map(
        turno =>
          `<li>${escaparHtml(textoDeTurno(fila.idInstructor, turno.idClase))} · ${
            turno.pp === null || turno.pp === undefined
              ? '<span class="sin-precio">⚠ sin precio</span>'
              : `${turno.fechas.length} × ${formatearPrecio(turno.pp)}`
          }</li>`
      )
      .join('')}</ul>`;
  }
  html += `<h3>Fechas</h3>${
    fila.lineas.length
      ? `<ul class="cob-lineas">${fila.lineas
          .map(
            linea =>
              `<li class="${linea.aVenir ? 'a-venir' : ''}"><span>${escaparHtml(
                fechaConDia(linea.fecha)
              )} · ${escaparHtml(
                textoDeTurno(fila.idInstructor, linea.idClase)
              )} · ${escaparHtml(linea.concepto)}${linea.factor && linea.cantidad ? ` · van ${linea.cantidad}` : ''}${
                linea.factor > 0 && linea.factor < 1 ? ' · ' + linea.factor * 100 + '%' : ''
              }${linea.aVenir ? ' · a venir' : ''}</span><b>${
                linea.sinPrecio ? '<span class="sin-precio">⚠ sin precio</span>' : formatearPrecio(linea.importe)
              }</b></li>`
          )
          .join('')}</ul>`
      : '<p class="empty">Sin clases en este mes.</p>'
  }<p class="cob-total">Total del mes <b>${formatearPrecio(fila.total)}</b> · A la fecha <b>${formatearPrecio(
    fila.aLaFecha
  )}</b></p>`;
  if (fila.alternativas) {
    const resto = fila.alternativas.restoSinDescuento;
    html += `<h3>Formas de pago</h3><ul class="cob-pagos">${
      cuota
        ? `<li><span>Membresía (con descuento, vence el ${DIA_LIMITE_MEMBRESIA})</span><b>${formatearPrecio(
            cuota.total
          )}</b></li>`
        : ''
    }<li><span>Resto del mes sin descuento · ${pluralizar(resto.clases, 'clase', 'clases')}</span><b>${
      resto.sinPrecio ? '<span class="sin-precio">⚠ sin precio</span> ' : ''
    }${formatearPrecio(resto.total)}</b></li>${fila.alternativas.porClase
      .map(
        turno =>
          `<li><span>Por clase · ${escaparHtml(textoDeTurno(fila.idInstructor, turno.idClase))}</span><b>${
            turno.porPersona === null
              ? '<span class="sin-precio">⚠ sin precio</span>'
              : formatearPrecio(turno.porPersona)
          } c/u</b></li>`
      )
      .join('')}</ul>`;
  }
  if (cuota && !cuota.estimada && puedeEditar(fila.idInstructor))
    html += `<div class="acts">${
      estado.recalcularCuota === clave
        ? `<p class="warn" role="alert">¿Seguro? Si ya pagó, la cuota cambia y no hay devoluciones.</p><button
        class="ghost" data-a="cobRecalcNo">Cancelar</button><button class="dang"
        data-a="cobRecalcular" data-k="${escaparHtml(clave)}">Sí, recalcular</button>`
        : `<button class="ghost" data-a="cobRecalcular" data-k="${escaparHtml(clave)}">Recalcular cuota</button>`
    }</div>`;
  return html + '</section>';
}
/* encabezado de la tabla: las columnas ordenables son botones con aria-sort */
const encabezadoTablaCobros = () =>
  COLUMNAS_COBROS.map(([columna, titulo, numerica]) => {
    const ordenada = estado.ordenCobros.col === columna,
      asc = columna === 'nom' ? estado.ordenCobros.dir === 1 : estado.ordenCobros.dir === -1;
    return `<th class="${numerica ? 'num' : ''}${columna === 'nom' || columna === 'tot' ? '' : ' ocm'}" aria-sort="${
      ordenada ? (asc ? 'ascending' : 'descending') : 'none'
    }"><button class="thb${ordenada ? ' on' : ''}" data-a="cobSort" data-c="${columna}"
    title="Ordenar por ${titulo.toLowerCase()}">${titulo}${
      ordenada ? ` <span class="ar" aria-hidden="true">${asc ? '▲' : '▼'}</span>` : ''
    }</button></th>`;
  }).join('');
/* llena las tarjetas, la tabla y el detalle sin redibujar toda la pantalla (así el buscador no pierde el foco) */
export function rellenarTablaCobros() {
  const body = $('#cobBody');
  if (!body) return;
  const mes = mesVisible(),
    filas = filasDelMes(),
    ponerTexto = (id, valor) => {
      const elemento = $('#' + id);
      if (elemento) elemento.innerHTML = valor;
    },
    cuotasEstimadas = filas.filter(fila => fila.cuota?.estimada).length,
    congeladas = filas.filter(fila => fila.cuota && !fila.cuota.estimada),
    sinPrecio = filas.reduce((suma, fila) => suma + fila.sinPrecio, 0);
  ponerTexto('cobTot', formatearPrecio(filas.reduce((suma, fila) => suma + fila.total, 0)));
  ponerTexto('cobAlf', formatearPrecio(filas.reduce((suma, fila) => suma + fila.aLaFecha, 0)));
  ponerTexto('cobAlu', String(filas.length));
  ponerTexto(
    'cobSin',
    sinPrecio
      ? `<span class="k lime">⚠ ${sinPrecio}</span><span class="sub">${
          sinPrecio === 1 ? 'clase sin precio' : 'clases sin precio'
        } · no suma al total</span>`
      : ''
  );
  $('#cobSin').hidden = !sinPrecio;
  const primeraCuota = congeladas.map(fila => fila.cuota.creada).sort()[0];
  ponerTexto(
    'cobEstado',
    mes > mesDe(HOY)
      ? 'Estimado: todavía no empezó el mes.'
      : cuotasEstimadas
        ? `${pluralizar(cuotasEstimadas, 'cuota estimada', 'cuotas estimadas')} (todavía sin congelar).${
            primeraCuota ? ' Las demás se congelaron el ' + fechaDiaMes(primeraCuota) + '.' : ''
          }`
        : congeladas.length
          ? `Cuotas congeladas el ${fechaDiaMes(primeraCuota)}.`
          : ''
  );
  const encabezado = $('#cobHead');
  if (encabezado) encabezado.innerHTML = encabezadoTablaCobros();
  const botonInvertir = $('.inv[data-a=cobInv]'),
    selectorOrden = $('select[data-cs]');
  if (botonInvertir) botonInvertir.setAttribute('aria-pressed', estado.ordenCobros.dir === -1);
  if (selectorOrden) selectorOrden.value = estado.ordenCobros.col;
  const varios = instructoresVisibles().length > 1;
  body.innerHTML = filas.length
    ? filas
        .map(
          fila => `<tr${claveDeFila(fila) === estado.cobroAbierto ? ' class="abierta"' : ''}><td data-l="Alumno"><button
          class="linkb" data-a="cobVer" data-k="${escaparHtml(claveDeFila(fila))}"
          aria-label="Ver el detalle de ${escaparHtml(nombreDeFila(fila))}">${escaparHtml(
            nombreDeFila(fila)
          )}</button>${
            fila.esMiembro ? MARCA_MEMBRESIA : ''
          }${fila.sinFicha ? ' <span class="sub">(sin ficha)</span>' : ''}${
            varios ? `<span class="sub"> · ${escaparHtml(nombreDeInstructor(fila.idInstructor))}</span>` : ''
          }</td><td class="num ocm" data-l="Cuota">${
            fila.cuota
              ? formatearPrecio(fila.cuota.total) + (fila.cuota.estimada ? ' <span class="tag-estim">est.</span>' : '')
              : '—'
          }</td><td class="num ocm" data-l="Clases sueltas">${formatearPrecio(fila.clasesSueltas)}</td><td
          class="num ocm" data-l="Faltas">${formatearPrecio(fila.faltas)}</td><td class="num"
          data-l="Total"><b>${formatearPrecio(
            fila.total
          )}</b>${fila.sinPrecio ? ' <span class="sin-precio" title="Hay clases sin precio">⚠</span>' : ''}</td><td
          class="num ocm" data-l="A la fecha">${formatearPrecio(fila.aLaFecha)}</td></tr>`
        )
        .join('')
    : `<tr><td colspan="6" class="muted">${
        estado.busquedaCobros ? 'Ningún alumno coincide con la búsqueda.' : 'No hay clases ni cuotas en este mes.'
      }</td></tr>`;
  const abierta = filas.find(fila => claveDeFila(fila) === estado.cobroAbierto),
    detalle = $('#cobDet');
  if (detalle) detalle.remove();
  if (abierta) $('#cobLista').insertAdjacentHTML('beforebegin', detalleHtml(abierta));
  else estado.cobroAbierto = '';
}
/* dibuja la pantalla de Cobros (Editor e instructores) y congela las cuotas que falten */
export function dibujarCobros() {
  const mes = mesVisible(),
    esEditor = estado.rol === 'admin';
  estado.cambiosSinGuardar = false;
  const stat = (id, etiqueta, lime, plata) =>
    `<section class="card stat${plata ? ' din' : ''}"><span class="k${lime ? ' lime' : ''}" id="${id}">0</span><span
    class="sub">${etiqueta}</span></section>`;
  $('#main').innerHTML =
    avisosHtml() +
    encabezadoPaginaHtml(
      'Cobros',
      'Cuánto debe cada alumno en el mes: la membresía y las clases sueltas.',
      `<button class="ic" data-a="cobMes" data-p="-1" aria-label="Mes anterior">‹</button><span class="mes-actual"
      >${escaparHtml(nombreDeMes(mes))}</span><button class="ic" data-a="cobMes" data-p="1"
      aria-label="Mes siguiente"${mes >= sumarMeses(mesDe(HOY), 1) ? ' disabled' : ''}>›</button>`
    ) +
    `<div class="bento">${stat('cobTot', 'Total del mes', true, true)}${stat(
      'cobAlf',
      'A la fecha',
      false,
      true
    )}${stat('cobAlu', 'alumnos')}<section class="card stat" id="cobSin" hidden></section>
    <section class="card span4" id="cobLista"><div class="fl" style="margin:0"><label
    style="flex:2 1 260px">Buscar<input
    id="cq" value="${escaparHtml(estado.busquedaCobros)}" placeholder="Nombre o apellido" autocomplete="off"></label>${
      esEditor
        ? `<label>Instructor<select data-ci>${opcionHtml('', 'Todos', estado.instructorDeCobros)}${listaInstructores()
            .map(([id, agenda]) => opcionHtml(id, agenda.nombre || 'Instructor', estado.instructorDeCobros))
            .join('')}</select></label>`
        : ''
    }<label class="osel">Ordenar por<select data-cs>${COLUMNAS_COBROS.map(([columna, titulo]) =>
      opcionHtml(columna, titulo, estado.ordenCobros.col)
    ).join('')}</select></label><button class="ghost inv" data-a="cobInv" aria-label="Invertir el orden"
    title="Invertir el orden" aria-pressed="${estado.ordenCobros.dir === -1}">⇅</button></div>
    <p class="sub" id="cobEstado"></p>
    <div class="scroll"><table class="tbl stack cobros"><thead><tr id="cobHead"></tr></thead><tbody
    id="cobBody"></tbody></table></div>
    <details class="ayuda"><summary>¿Cómo se calcula?</summary><p>La cuota de la membresía se congela la primera vez
    que se
    abre el mes: no cambia sola, porque una vez cobrada no hay devoluciones (podés recalcularla desde el detalle). Si un
    miembro entra a un turno fijo nuevo a mitad de mes, ese mes paga esas clases por clase. Las clases sueltas se pagan
    según el precio de la sede y el horario, con cuántos van ese día. Faltas: a tiempo no se cobra, tarde 50 %, sin
    aviso 100 %.</p></details></section></div>`;
  rellenarTablaCobros();
  congelarCuotasPendientes(mes);
}
