/* Vista Cobros (1.4.0 · C4, rehecha en 2.0 · C6 y en 2.2.0): cuánto debe cada alumno en el mes: la cuota de la
   membresía y las clases sueltas. Tiene tres pestañas (Alumnos, Cancha y Comisiones). La de Alumnos tiene la tarjeta
   clara "Lo que deben" (con "Más números del mes"), la de "Avisos", los filtros Deben / Membresía / Por clase y una
   tarjeta por alumno (una sola aunque le deba a varios instructores). Tocarla abre su cuenta en un modal
   (js/vistas/cobros-alumno.js). La ventana "Anotar deuda" está en js/vistas/anotar-deuda.js.
   ¿Dónde cambio…? las etiquetas de una tarjeta → etiquetasDeDeudaHtml; los filtros → FILTROS; el orden de "Deben" →
   fechaDeDeuda; las pestañas → selectorDeCobrosHtml; la ayuda del "?" → AYUDA_DE_ALUMNOS.
   Qué exporta: dibujarCobros (arma la pantalla en #main), rellenarCobros (rellena las tarjetas y el modal, sin
   redibujar todo), irAlMesDeCobros (‹ ›), irAVistaDeCobros, filtrarCobros, verCobro (abre la cuenta),
   verCuentaDeAlumno (lo mismo, desde la ficha), abrirAyudaDeCobros ("?"), abrirAvisosDeCobros (la etiqueta de
   avisos en el celular), alternarAdeuda y alternarAdeudaClase (las marcas de "Anotar deuda").
   Canchas y Comisiones: arriba va el selector de pestañas (irAVistaDeCobros, estado.vistaDeCobros); "Cancha" la dibuja
   js/vistas/cobros-canchas.js y "Comisiones" js/vistas/cobros-ganancias.js, con el mismo mes y el mismo instructor.
   Qué hace al abrirse: congela las cuotas que falten (cuotasPendientesDeCongelar de js/cobros.js) en las agendas que el
   usuario puede escribir y anota en porClase a los miembros que adeudan pasado el día 10; las demás se muestran
   "estimadas" o calculadas. No toca nada más.
   Usa: js/estado.js (estado), js/util.js, js/reglas.js (permisos), js/cobros.js (el cálculo), js/marcas-cobros.js,
   js/piezas-cobros.js, js/modal-cobros.js, js/firebase.js y js/comunes.js (HOY, encabezadoSeccionHtml, nombres…).
   Lo llama: dibujar() y refrescar() en index.html cuando la pestaña es "cobros"; los clics (cobVer, cobMes… son claves
   de la tabla "acciones", no nombres de funciones) siguen en index.html y usan estas funciones. */
import {
  $,
  escaparHtml,
  copiaProfunda,
  formatearPrecio,
  nombreDeMes,
  parsearFecha,
  opcionHtml,
  pluralizar,
  sumarMeses
} from '../util.js?v=2.2.0';
import { estado } from '../estado.js?v=2.2.0';
import { DIA_LIMITE_MEMBRESIA, diaDePasoAPorClase, mesDe, puedeEditar } from '../reglas.js?v=2.2.0';
import { cobrosDelMes, congelarCuota, cuotasPendientesDeCongelar, fechaDeLaDeuda } from '../cobros.js?v=2.2.0';
import { entradaDelMes, guardarCambios } from '../marcas-cobros.js?v=2.2.0';
import { guardarLote, escribirAgenda } from '../firebase.js?v=2.2.0';
import { rodar } from '../movimiento.js?v=2.2.0';
import { icono } from '../iconos.js?v=2.2.0';
import {
  cajaHtml,
  avisosDeCobrosHtml,
  ponerAvisos,
  avisosVigentes,
  avisosListaHtml,
  ponerRodando,
  etiquetaHtml,
  etiquetaMesesHtml,
  tarjetaHtml,
  inicialesHtml,
  activarTarjetas,
  DIAS_PARA_ROJO
} from '../piezas-cobros.js?v=2.2.0';
import { abrirModal, refrescarModal, sinConexion } from '../modal-cobros.js?v=2.2.0';
import { abrirCuenta } from './cobros-alumno.js?v=2.2.0';
import { dibujarCanchas, rellenarCanchas, AYUDA_DE_CANCHA } from './cobros-canchas.js?v=2.2.0';
import { dibujarGanancias, rellenarGanancias, AYUDA_DE_COMISIONES } from './cobros-ganancias.js?v=2.2.0';
import { HOY, avisosHtml, encabezadoSeccionHtml, listaInstructores, nombreCompleto } from '../comunes.js?v=2.2.0';

export { sinConexion };
/* qué cuotas ya se intentaron guardar en esta sesión (así una escritura que falla no se repite sin parar) */
const cuotasIntentadas = new Set();
/* mes que se está viendo ('AAAA-MM'): el que eligió el usuario o el mes en curso */
export const mesVisible = () => estado.mesDeCobros || mesDe(HOY);
/* ids de los instructores cuyos cobros se ven: el propio (instructor), o todos / el elegido (Editor) */
export const instructoresVisibles = () =>
  estado.rol === 'inst'
    ? [estado.miIdInstructor].filter(id => estado.agendas[id])
    : estado.instructorDeCobros && estado.agendas[estado.instructorDeCobros]
      ? [estado.instructorDeCobros]
      : listaInstructores().map(([id]) => id);
/* clave de una fila ('idInstructor|idAlumno') */
export const claveDeFila = fila => fila.idInstructor + '|' + fila.idAlumno;
/* nombre para mostrar de una fila: la ficha, o el nombre suelto de un turno viejo (sin ficha) */
export const nombreDeFila = fila =>
  fila.sinFicha ? fila.idAlumno : nombreCompleto(estado.alumnos[fila.idAlumno]) || 'Alumno';
/* ¿la fila tiene deuda? (la marca "Adeuda" del mes, clases marcadas, marcas de clase que ya no figuran o deuda de meses
   anteriores) */
export const tieneDeuda = fila =>
  fila.adeuda || fila.debe > 0 || fila.deudaAnterior > 0 || fila.marcasHuerfanas.length > 0;
/* todas las filas del mes de los instructores que se ven: una por alumno y por instructor, sin filtrar */
export const filasSinFiltrar = () =>
  instructoresVisibles().flatMap(idInstructor => cobrosDelMes(mesVisible(), idInstructor, HOY));
/* ---------- guardar lo que falte: cuotas y pasos a por clase ---------- */
/* miembros marcados "Adeuda" que ya pasaron a por clase (pasado el día 10) y todavía no lo tienen anotado en porClase,
   en las agendas que el usuario puede escribir: [{ idInstructor, idAlumno }] */
function pasosAPorClasePendientes(mes, idsEscribibles) {
  const pendientes = [];
  if (mes > mesDe(HOY) || HOY < diaDePasoAPorClase(mes)) return pendientes;
  for (const idInstructor of idsEscribibles) {
    const datos = estado.agendas[idInstructor]?.cobros?.[mes];
    for (const idAlumno of Object.keys(datos?.adeuda || {})) {
      if (datos.porClase?.[idAlumno] || cuotasIntentadas.has(`paso|${mes}|${idInstructor}|${idAlumno}`)) continue;
      if (datos.cuotas?.[idAlumno] || congelarCuota(idInstructor, idAlumno, mes, HOY))
        pendientes.push({ idInstructor, idAlumno });
    }
  }
  return pendientes;
}
/* guarda en cobros[mes] las cuotas pendientes y los pasos a por clase de las agendas que el usuario puede escribir */
function guardarPendientes(mes) {
  const idsEscribibles = instructoresVisibles().filter(puedeEditar),
    pendientes = cuotasPendientesDeCongelar(mes, HOY, idsEscribibles).filter(
      p => !cuotasIntentadas.has(`${mes}|${p.idInstructor}|${p.idAlumno}`)
    ),
    pasos = pasosAPorClasePendientes(mes, idsEscribibles);
  if (!pendientes.length && !pasos.length) return;
  const agendas = {},
    copiaDe = idInstructor =>
      (agendas[idInstructor] = agendas[idInstructor] || copiaProfunda(estado.agendas[idInstructor]));
  for (const { idInstructor, idAlumno, cuota } of pendientes) {
    cuotasIntentadas.add(`${mes}|${idInstructor}|${idAlumno}`);
    const entrada = entradaDelMes(copiaDe(idInstructor), mes, HOY);
    entrada.cuotas = entrada.cuotas || {};
    entrada.cuotas[idAlumno] = cuota;
  }
  for (const { idInstructor, idAlumno } of pasos) {
    cuotasIntentadas.add(`paso|${mes}|${idInstructor}|${idAlumno}`);
    const entrada = entradaDelMes(copiaDe(idInstructor), mes, HOY);
    entrada.porClase = entrada.porClase || {};
    entrada.porClase[idAlumno] = diaDePasoAPorClase(mes);
  }
  guardarLote(b => {
    for (const [id, agenda] of Object.entries(agendas)) escribirAgenda(b, id, agenda);
  }).catch(() => {});
}
/* ---------- las marcas de la ventana "Anotar deuda" ---------- */
/* Pone o saca la marca "Adeuda" del mes de una fila ('idInstructor|idAlumno') y guarda al instante. Solo el mes en
   curso
   y los anteriores, y solo en la agenda que el usuario puede escribir. Los efectos (paso a por clase pasado el día 10)
   están en js/marcas-cobros.js */
export function alternarAdeuda(clave) {
  const [idInstructor, idAlumno] = clave.split('|'),
    mes = mesVisible();
  if (!estado.agendas[idInstructor] || !puedeEditar(idInstructor) || mes > mesDe(HOY)) return;
  const valor = !estado.agendas[idInstructor].cobros?.[mes]?.adeuda?.[idAlumno];
  guardarCambios([{ tipo: 'mes', idInstructor, idAlumno, mes, valor }], HOY).catch(() => {});
}
/* lo mismo con una clase puntual ('idInstructor|idAlumno|idClase|AAAA-MM-DD'): solo fechas de hoy o anteriores (para
   poner la marca) y no mientras el mes entero figure como adeudado */
export function alternarAdeudaClase(clave) {
  const [idInstructor, idAlumno, idClase, fecha] = clave.split('|'),
    mes = mesDe(fecha || ''),
    agenda = estado.agendas[idInstructor];
  if (!agenda || !fecha || !puedeEditar(idInstructor) || mes > mesDe(HOY)) return;
  const claveDeClase = idClase + '|' + fecha,
    marcada = !!agenda.cobros?.[mes]?.adeudaClase?.[idAlumno]?.[claveDeClase];
  if ((!marcada && fecha > HOY) || agenda.cobros?.[mes]?.adeuda?.[idAlumno]) return;
  guardarCambios([{ tipo: 'clase', idInstructor, idAlumno, mes, clave: claveDeClase, valor: !marcada }], HOY).catch(
    () => {}
  );
}
/* ---------- acciones de la pantalla ---------- */
/* pasa al mes anterior (-1) o siguiente (+1); no se ve más allá del mes que viene */
export function irAlMesDeCobros(paso) {
  const nuevo = sumarMeses(mesVisible(), paso);
  if (nuevo > sumarMeses(mesDe(HOY), 1)) return;
  estado.mesDeCobros = nuevo === mesDe(HOY) ? '' : nuevo;
  dibujarCobros();
}
/* cambia entre "Alumnos", "Canchas" (1.5.0, C3) y "Ganancias" (1.5.0, C4) */
export function irAVistaDeCobros(vista) {
  estado.vistaDeCobros = vista === 'canchas' || vista === 'ganancias' ? vista : 'alumnos';
  dibujarCobros();
}
/* filtro de la lista de alumnos: 'deben' | 'membresia' | 'clase' */
export function filtrarCobros(filtro) {
  estado.filtroCobros = filtro;
  rellenarCobros();
}
/* abre la cuenta de un alumno (id, o nombre suelto) */
export const verCobro = idAlumno => abrirCuenta(idAlumno);
/* abre la cuenta del mes de un alumno desde su ficha (clave 'idInstructor|idAlumno'): va a Cobros, mes en curso */
export function verCuentaDeAlumno(clave) {
  estado.vistaDeCobros = 'alumnos';
  estado.mesDeCobros = '';
  estado.instructorDeCobros = '';
  const idAlumno = clave.split('|')[1];
  location.hash = 'cobros';
  /* espera a que se dibuje Cobros (el cambio de sección se dibuja con el cambio de dirección) */
  setTimeout(() => verCobro(idAlumno), 0);
}
/* ---------- ayuda y avisos ---------- */
const AYUDA_DE_ALUMNOS = {
  titulo: 'Alumnos',
  que: 'Quién debe, qué membresías faltan y cuánto va cobrado en el mes.',
  como: `La cuota de la membresía se congela la primera vez que se abre el mes: no cambia sola, porque una vez cobrada
  no hay devoluciones (podés recalcularla desde la cuenta del alumno, en "Ver todas las clases"). Si un miembro entra a
  un turno fijo nuevo a mitad de mes, ese mes paga esas clases por clase. Las clases sueltas se pagan según el precio de
  la sede y el horario, con cuántos van ese día. Faltas: a tiempo no se cobra, tarde 50 %, sin aviso 100 %. Sin marca
  figura pagado: quien no pagó se anota con "Anotar deuda" o desde su cuenta (cruz roja = debe, tilde verde = pagó).
  La cuenta de alguien que no debe también se abre desde los filtros "Membresía" y "Por clase" o desde su ficha, con
  "Ver la cuenta". Si un miembro sigue sin pagar la cuota pasado el día ${DIA_LIMITE_MEMBRESIA}, ese mes pasa a
  cobrarse por clase y queda así aunque después pague; si hace falta, "Volver a membresía" lo devuelve a la cuota.
  "Cobrado" es lo facturado hasta hoy menos lo que figura adeudado.`
};
/* el "?" del título: qué hay en la pestaña y cómo se calcula */
export function abrirAyudaDeCobros() {
  const ayuda = { canchas: AYUDA_DE_CANCHA, ganancias: AYUDA_DE_COMISIONES }[estado.vistaDeCobros] || AYUDA_DE_ALUMNOS;
  abrirModal({
    vista: () => ({
      sobre: 'Ayuda',
      titulo: ayuda.titulo,
      cuerpo: `<div class="cobm-texto"><p>${ayuda.que}</p><h4>¿Cómo se calcula?</h4><p>${ayuda.como}</p></div>`
    }),
    volverA: '.cob-ayuda'
  });
}
/* en el celular, los avisos se leen en un cuadro */
export function abrirAvisosDeCobros() {
  abrirModal({
    vista: () =>
      avisosVigentes().length
        ? { titulo: 'Avisos', cuerpo: `<ul class="cobm-avisos">${avisosListaHtml(avisosVigentes())}</ul>` }
        : null,
    volverA: '.cnum-aviso'
  });
}
/* ---------- las tarjetas de la pestaña Alumnos ---------- */
const MESES_LARGOS = [
  'enero',
  'febrero',
  'marzo',
  'abril',
  'mayo',
  'junio',
  'julio',
  'agosto',
  'septiembre',
  'octubre',
  'noviembre',
  'diciembre'
];
/* 'AAAA-MM' → 'diciembre' */
export const nombreLargoDeMes = mes => MESES_LARGOS[+String(mes).slice(5, 7) - 1] || '';
/* 'AAAA-MM' → 'Dic' */
const mesCorto = mes => {
  const nombre = nombreLargoDeMes(mes);
  return nombre.charAt(0).toUpperCase() + nombre.slice(1, 3);
};
/* días enteros desde una fecha 'AAAA-MM-DD' hasta hoy (0 si es de hoy o del futuro) */
export const diasDesde = fecha => Math.max(0, Math.round((parsearFecha(HOY) - parsearFecha(fecha)) / 86400000));
/* desde cuándo debe una fila ('AAAA-MM-DD'): la deuda MÁS VIEJA, sea de un mes anterior o del que se ve */
export function fechaDeDeuda(fila) {
  return fila.anteriorDesde || fechaDeLaDeuda(fila, mesVisible());
}
/* "Cobrado": lo facturado hasta hoy menos lo que figura adeudado (sin marca = pagado) */
export const cobradoHasta = todas => todas.reduce((suma, fila) => suma + Math.max(0, fila.aLaFecha - fila.debe), 0);
/* ¿la fila tiene deuda de ESTE mes? */
const debeEsteMes = fila => fila.adeuda || fila.debe > 0 || fila.marcasHuerfanas.length > 0;
/* un alumno = todas sus filas (una por instructor) */
export function alumnosDeFilas(todas) {
  const porAlumno = new Map();
  for (const fila of todas) {
    if (!porAlumno.has(fila.idAlumno)) porAlumno.set(fila.idAlumno, []);
    porAlumno.get(fila.idAlumno).push(fila);
  }
  return [...porAlumno].map(([id, filas]) => ({ id, filas, nombre: nombreDeFila(filas[0]) }));
}
/* ordena por nombre */
const porNombre = (a, b) => a.nombre.localeCompare(b.nombre, 'es');
/* los que deben: del que debe desde hace más al más nuevo (con la misma fecha, primero el que más debe) */
export function deudoresOrdenados(todas) {
  return alumnosDeFilas(todas)
    .map(alumno => {
      const conDeuda = alumno.filas.filter(tieneDeuda);
      return {
        ...alumno,
        conDeuda,
        desde: conDeuda.map(fechaDeDeuda).sort()[0],
        monto: conDeuda.reduce((suma, f) => suma + f.debe + f.deudaAnterior, 0)
      };
    })
    .filter(alumno => alumno.conDeuda.length)
    .sort((a, b) => a.desde.localeCompare(b.desde) || b.monto - a.monto || porNombre(a, b));
}
/* lo que suma un alumno en el mes */
const delMes = alumno => alumno.filas.reduce((suma, f) => suma + f.total, 0);
/* cuántas clases tiene un alumno en el mes */
const clasesDelMes = alumno => alumno.filas.reduce((suma, f) => suma + f.lineas.length, 0);
/* las etiquetas de quien debe: días, meses y "Cuota" o cuántas clases */
function etiquetasDeDeudaHtml({ conDeuda, desde }) {
  const mes = mesVisible(),
    dias = diasDesde(desde),
    meses = new Set();
  let clases = 0,
    cuota = false;
  for (const fila of conDeuda) {
    for (const m of fila.mesesAnteriores) {
      meses.add(m.mes);
      if (m.cuota) cuota = true;
      else clases += m.clases;
    }
    if (!debeEsteMes(fila)) continue;
    meses.add(mes);
    if (fila.adeuda && fila.cuota && !fila.pasoAPorClase) cuota = true;
    else
      clases += fila.adeuda
        ? fila.lineas.filter(l => l.importe > 0 && l.fecha <= HOY).length
        : fila.clasesAdeudadas + fila.marcasHuerfanas.length;
  }
  return (
    etiquetaHtml('horario', pluralizar(dias, 'día', 'días'), dias > DIAS_PARA_ROJO ? 'rojo' : 'ambar') +
    etiquetaMesesHtml([...meses].sort().map(mesCorto)) +
    (cuota ? etiquetaHtml('membresia', 'Cuota') : '') +
    (clases ? etiquetaHtml('pelota', pluralizar(clases, 'clase', 'clases')) : '')
  );
}
/* los tres filtros: nombre, quiénes entran, qué muestra la tarjeta y el texto si no hay nadie */
const FILTROS = {
  deben: {
    texto: 'Deben',
    lista: deudoresOrdenados,
    tarjeta: a => ({ monto: a.monto, etiquetas: etiquetasDeDeudaHtml(a), filas: a.conDeuda }),
    vacio: mes => [
      'Nadie debe nada',
      mes === mesDe(HOY) ? '' : 'No quedó nada pendiente de ' + nombreLargoDeMes(mes) + '.'
    ]
  },
  membresia: {
    texto: 'Membresía',
    lista: todas =>
      alumnosDeFilas(todas)
        .filter(a => a.filas.some(f => f.esMiembro))
        .sort(porNombre),
    tarjeta: a => ({
      monto: delMes(a),
      etiquetas:
        (a.filas.some(f => f.esMiembro && f.adeuda)
          ? etiquetaHtml('horario', 'Debe', 'ambar')
          : etiquetaHtml('listo', 'Pagó', 'ok')) +
        etiquetaHtml('membresia', pluralizar(clasesDelMes(a), 'clase', 'clases')),
      filas: a.filas
    }),
    vacio: () => ['Sin membresías', 'Nadie tiene membresía este mes.']
  },
  clase: {
    texto: 'Por clase',
    lista: todas =>
      alumnosDeFilas(todas)
        .filter(a => !a.filas.some(f => f.esMiembro || tieneDeuda(f)) && clasesDelMes(a) > 0)
        .sort(porNombre),
    tarjeta: a => ({
      monto: delMes(a),
      etiquetas:
        etiquetaHtml('listo', 'Al día', 'ok') + etiquetaHtml('pelota', pluralizar(clasesDelMes(a), 'clase', 'clases')),
      filas: a.filas
    }),
    vacio: () => ['Nadie al día por clase', 'No hay alumnos sin membresía y al día este mes.']
  }
};
/* el filtro puesto (por defecto, "Deben") */
const filtroElegido = () => (FILTROS[estado.filtroCobros] ? estado.filtroCobros : 'deben');
/* llena las tarjetas (y el modal abierto) sin redibujar toda la pantalla */
export function rellenarCobros() {
  if (estado.vistaDeCobros === 'canchas') rellenarCanchas();
  else if (estado.vistaDeCobros === 'ganancias') rellenarGanancias();
  else rellenarAlumnos();
  refrescarModal();
}
/* rellena la pestaña Alumnos */
function rellenarAlumnos() {
  const lista = $('#cobLista');
  if (!lista) return;
  const todas = filasSinFiltrar(),
    mes = mesVisible(),
    elegido = filtroElegido(),
    deudores = deudoresOrdenados(todas),
    total = deudores.reduce((suma, a) => suma + a.monto, 0),
    sinPrecio = todas.reduce((suma, fila) => suma + fila.sinPrecio, 0),
    varios = instructoresVisibles().length > 1;
  ponerAvisos(
    sinPrecio
      ? [
          {
            corto: `${sinPrecio} sin precio`,
            largo:
              sinPrecio === 1
                ? '1 clase sin precio, no suma al total'
                : `${sinPrecio} clases sin precio, no suman al total`
          }
        ]
      : []
  );
  ponerRodando('cobDeb', formatearPrecio(total));
  $('#cobDebN').innerHTML = deudores.length
    ? pluralizar(deudores.length, 'alumno', 'alumnos') +
      `<span class="cnum-largo">${
        deudores.length === 1 ? ', desde hace ' : '. Lo más viejo es de hace '
      }${pluralizar(diasDesde(deudores[0].desde), 'día', 'días')}</span>`
    : 'Todos al día.';
  ponerRodando('cobCob', formatearPrecio(cobradoHasta(todas)));
  const miembros = todas.filter(fila => fila.esMiembro),
    pagaron = miembros.filter(fila => !fila.adeuda).length;
  ponerRodando('cobMembN', miembros.length ? `${pagaron} de ${miembros.length}` : 'Ninguna');
  const barra = $('#cobMembB');
  barra.hidden = !miembros.length;
  barra.firstElementChild.style.transform = `scaleX(${miembros.length ? pagaron / miembros.length : 0})`;
  let visibles = [];
  for (const [clave, filtro] of Object.entries(FILTROS)) {
    const alumnos = filtro.lista(todas);
    ponerRodando('cobNum-' + clave, String(alumnos.length));
    $(`#cobFiltros [data-v="${clave}"]`).setAttribute('aria-pressed', clave === elegido);
    if (clave === elegido) visibles = alumnos;
  }
  const montos = new Map(
    [...lista.querySelectorAll('.ctar')].map(t => [t.dataset.k, t.querySelector('.ctar-v').textContent])
  );
  lista.innerHTML = visibles
    .map(alumno => {
      const { monto, etiquetas, filas } = FILTROS[elegido].tarjeta(alumno);
      return tarjetaHtml({
        accion: 'cobVer',
        clave: alumno.id,
        nombre: alumno.nombre,
        monto: formatearPrecio(monto),
        etiquetas,
        iniciales: varios ? inicialesHtml([...new Set(filas.map(f => f.idInstructor))]) : ''
      });
    })
    .join('');
  lista.querySelectorAll('.ctar').forEach(tarjeta => {
    const antes = montos.get(tarjeta.dataset.k);
    if (antes !== undefined) rodar(tarjeta.querySelector('.ctar-v'), antes);
  });
  activarTarjetas(lista);
  const vacio = $('#cobNadie'),
    [titulo, texto] = FILTROS[elegido].vacio(mes);
  vacio.hidden = visibles.length > 0;
  vacio.querySelector('b').textContent = titulo;
  $('#cobNadieT').textContent = texto;
  const botonDeuda = $('[data-a=deuAbrir]');
  if (botonDeuda) botonDeuda.disabled = sinConexion();
}
/* las pestañas "Alumnos | Cancha | Comisiones" de arriba de Cobros */
const pestanasDeCobrosHtml = () =>
  `<div class="cob-vista" role="group" aria-label="Qué ver">${[
    ['alumnos', 'Alumnos'],
    ['canchas', 'Cancha'],
    ['ganancias', 'Comisiones']
  ]
    .map(
      ([vista, texto]) =>
        `<button class="ghost" data-a="cobVista" data-v="${vista}" aria-pressed="${
          (estado.vistaDeCobros || 'alumnos') === vista
        }">${texto}</button>`
    )
    .join('')}</div>`;
/* "Ver" (la academia o un instructor) para el Editor */
const verDeCobrosHtml = () =>
  estado.rol === 'admin' && estado.miIdInstructor && estado.agendas[estado.miIdInstructor]
    ? `<div class="cob-ver-tog" role="group" aria-label="Qué ver">${[
        ['mias', 'Mías', estado.instructorDeCobros === estado.miIdInstructor],
        ['academia', 'Academia', !estado.instructorDeCobros]
      ]
        .map(
          ([clave, texto, activo]) =>
            `<button type="button" class="ghost" data-a="cobMias" data-v="${clave}"
            aria-pressed="${activo}">${texto}</button>`
        )
        .join('')}</div>`
    : verSelectHtml();
/* el selector "Ver" con la academia y cada instructor (solo el Editor) */
const verSelectHtml = () =>
  estado.rol === 'admin'
    ? `<label class="cob-ver"><select aria-label="Ver las cuentas de"
      data-ci>${opcionHtml('', 'Academia', estado.instructorDeCobros)}${listaInstructores()
        .map(([id, agenda]) => opcionHtml(id, agenda.nombre || 'Instructor', estado.instructorDeCobros))
        .join('')}</select></label>`
    : '';
/* la tarjeta de arriba de Cobros (las tres pestañas): "Lo tuyo", el título grande, el mes ‹ ›, "Ver" y las pestañas */
export const selectorDeCobrosHtml = accionesMes =>
  encabezadoSeccionHtml(
    `Cobros<button type="button" class="redondo cob-ayuda" data-a="cobAyuda"
  aria-label="Ayuda">${icono('ayuda', 22)}</button>`,
    {
      enLaFila: `<div class="cob-fila-enc"><div class="cob-mes">${accionesMes}</div>${verDeCobrosHtml()}</div>`,
      abajo: pestanasDeCobrosHtml(),
      clase: 'cob-enc',
      etiqueta: 'Lo tuyo'
    }
  );
/* ¿cambió la conexión? El botón "Anotar deuda" se apaga sin internet */
function alCambiarLaConexion() {
  const botonDeuda = $('[data-a=deuAbrir]');
  if (botonDeuda) botonDeuda.disabled = sinConexion();
}
window.addEventListener('online', alCambiarLaConexion);
window.addEventListener('offline', alCambiarLaConexion);
/* dibuja la pantalla de Cobros (Editor e instructores) y congela las cuotas que falten */
export function dibujarCobros() {
  const mes = mesVisible(),
    accionesMes = `<button class="ic" data-a="cobMes" data-p="-1" aria-label="Mes anterior">${icono(
      'siguiente',
      20
    )}</button><span class="mes-actual">${escaparHtml(nombreDeMes(mes))}</span><button class="ic" data-a="cobMes"
      data-p="1" aria-label="Mes siguiente"${mes >= sumarMeses(mesDe(HOY), 1) ? ' disabled' : ''}>${icono(
        'siguiente',
        20
      )}</button>`;
  if (estado.vistaDeCobros === 'canchas') {
    dibujarCanchas(selectorDeCobrosHtml(accionesMes));
    return;
  }
  if (estado.vistaDeCobros === 'ganancias') {
    dibujarGanancias(selectorDeCobrosHtml(accionesMes));
    return;
  }
  estado.cambiosSinGuardar = false;
  const nombreMes = nombreLargoDeMes(mes);
  $('#main').innerHTML =
    avisosHtml() +
    selectorDeCobrosHtml(accionesMes) +
    `<div class="cobh"><div class="cobh-lado">${cajaHtml({
      id: 'cobDebCard',
      k: 'Lo que deben',
      idNumero: 'cobDeb',
      idSub: 'cobDebN',
      extra: `<button type="button" class="pri lg cob-anotar" data-a="deuAbrir">${icono(
        'agregar',
        22
      )}Anotar deuda</button>`,
      numeros: `<div class="cnum-fila"><span class="k">Cobrado en ${nombreMes}</span><b id="cobCob">$0</b></div><div
      class="cnum-fila"><span class="k">Membresías de ${nombreMes}</span><b id="cobMembN">0</b><div class="cnum-barra"
      id="cobMembB"><span></span></div></div>`
    })}${avisosDeCobrosHtml()}</div><div class="cobh-lista"><div class="cob-filtros" id="cobFiltros" role="group"
    aria-label="Qué alumnos ver">${Object.entries(FILTROS)
      .map(
        ([clave, filtro]) =>
          `<button type="button" class="ghost" data-a="cobFiltro" data-v="${clave}" aria-pressed="false">${
            filtro.texto
          } <span class="cob-num"><span id="cobNum-${clave}">0</span></span></button>`
      )
      .join('')}</div><ul class="ctar-lista" id="cobLista"></ul><div class="cob-nadie" id="cobNadie" hidden><span
    class="vacio-ic">${icono('listo', 32)}</span><b></b><span id="cobNadieT"></span></div></div></div>`;
  rellenarCobros();
  guardarPendientes(mes);
}
