// js/cobros.js — cuánto debe cada alumno en el mes: la cuota de la membresía y las clases sueltas.
// Qué hace:
//   1. CUOTA CONGELADA: congelarCuota arma la cuota de un miembro para un mes (qué turnos fijos y qué fechas cubre, a
//      qué precio y con qué descuento) y importeDeCuota la convierte en plata. La cuota se guarda en
//      agendas/{instructor}.cobros['AAAA-MM'] y no se recalcula sola (una vez cobrada no hay devoluciones).
//   2. CANTIDAD DEL DÍA: cantidadDelDia dice cuántos pagan una clase (de eso depende el precio por persona).
//   3. EL MES DE CADA ALUMNO: cobrosDelMes arma, para un instructor y un mes, una fila por alumno con su cuota, sus
//      clases sueltas, sus faltas, el total, lo que lleva "hasta hoy" y, si tiene la marca "Adeuda", lo que debe (más
//      la deuda de meses anteriores: deudasAnteriores).
//      De esa deuda vieja también se sabe qué meses y desde qué día (detalleDeDeudasAnteriores). Un miembro que
//   adeuda pasado el día 10 pasa a pagar por clase.
//      Además cada línea (clase) se puede marcar "Adeuda" sola (1.4.0 · C6): ver filasDeUnMes.
//   4. CUOTAS Y TURNOS: cuotasPendientesDeCongelar (qué falta congelar), alumnosConCuotaEn, fechasConCuotaDespuesDe y
//      tieneCuotasPorDar (los usa js/dialogo-clase.js al cancelar o dar de baja un turno).
// Qué usa: js/util.js (fechas), js/estado.js (estado) y js/reglas.js (precios, membresía, recuperaciones).
// Quién lo usa: js/vistas/cobros.js y js/dialogo-clase.js.
// Todas LEEN estado y devuelven datos: no escriben nada en Firebase (eso lo hace la pantalla de Cobros).
// Cómo se importa: import { cobrosDelMes, congelarCuota } from './js/cobros.js?v=2.3.0';

import { diaDeSemana, formatearFecha, parsearFecha, sumarDias, ultimoDiaDelMes } from './util.js?v=2.3.0';
import { estado } from './estado.js?v=2.3.0';
import {
  DIA_LIMITE_MEMBRESIA,
  clasesDelDia,
  descuentoMembresia,
  esIdDeAlumno,
  limiteDeMembresia,
  marcaDeCobro,
  marcasDeClase,
  mesDe,
  precioDeClase,
  recuperacionRetenida,
  respaldoDeRecuperacion,
  tipoDeFalta,
  turnosFijosPorSemana,
  paseDe
} from './reglas.js?v=2.3.0';

/* cuánto de la clase se cobra según el tipo de falta: a tiempo 0 %, tarde 50 %, sin aviso 100 % */
const FACTOR_DE_FALTA = { ok: 0, tarde: 0.5, sin: 1 };
const TEXTO_DE_FALTA = { ok: 'Falta a tiempo', tarde: 'Falta tarde (50%)', sin: 'Falta sin aviso (100%)' };

/* ===== Cuántos pagan una clase ===== */
/* ids de los fijos que de verdad pueden estar ausentes en esa ocurrencia (los que siguen anotados en el turno) */
const ausentesValidos = ocurrencia =>
  ocurrencia.clase.tipo === 'esp'
    ? []
    : ocurrencia.ausentes.filter(id => (ocurrencia.clase.alumnos || []).includes(id));
/* { idAusente: idReemplazo } de los reemplazos cuyo ausente sigue siendo válido */
const reemplazoDeCadaAusente = ocurrencia => {
  const validos = new Set(ausentesValidos(ocurrencia)),
    mapa = {};
  for (const [idReemplazo, idAusente] of Object.entries(ocurrencia.excepcion.reemp || {}))
    if (validos.has(idAusente)) mapa[idAusente] = idReemplazo;
  return mapa;
};
/* ids de esporádicos (y reemplazos sin ausente válido) de la ocurrencia, estén presentes o hayan avisado que faltan.
   Las clases viejas de un solo día (tipo 'esp') cuentan a todos sus alumnos como esporádicos. */
const extrasDeLaOcurrencia = ocurrencia => {
  const conAusente = new Set(Object.values(reemplazoDeCadaAusente(ocurrencia))),
    legacy = ocurrencia.clase.tipo === 'esp' ? ocurrencia.clase.alumnos || [] : [];
  return legacy.concat((ocurrencia.excepcion.extra || []).filter(id => !conAusente.has(id)));
};
/* ¿cuántos pagan esa clase? (1 a 4, o 0 si nadie). Cuenta cada LUGAR ocupado:
   - fijo presente: 1
   - fijo ausente tarde o sin aviso: 1 (aunque haya reemplazo: el reemplazo no suma)
   - fijo ausente a tiempo: 1 solo si su reemplazo vino o faltó tarde/sin aviso
   - esporádico presente: 1; con falta tarde/sin aviso: 1; con falta a tiempo: 0 */
export function cantidadDelDia(ocurrencia) {
  const faltaExtra = ocurrencia.faltaExtra || {},
    reemplazo = reemplazoDeCadaAusente(ocurrencia);
  let cantidad = ocurrencia.fijos.length;
  for (const idAusente of ausentesValidos(ocurrencia)) {
    if (tipoDeFalta(ocurrencia, idAusente) !== 'ok') cantidad++;
    else if (reemplazo[idAusente] && faltaExtra[reemplazo[idAusente]] !== 'ok') cantidad++;
  }
  for (const id of extrasDeLaOcurrencia(ocurrencia)) if (faltaExtra[id] !== 'ok') cantidad++;
  return Math.min(4, cantidad);
}

/* ===== Fechas ===== */
/* todas las fechas 'AAAA-MM-DD' de un mes 'AAAA-MM' */
export const fechasDelMes = mes => {
  const fechas = [],
    ultimo = ultimoDiaDelMes(mes + '-01');
  for (let fecha = mes + '-01'; fecha <= ultimo; fecha = formatearFecha(sumarDias(parsearFecha(fecha), 1)))
    fechas.push(fecha);
  return fechas;
};
/* fechas de un turno fijo entre dos días (incluidos): el día de la semana del turno, dentro de su vigencia (desde y
   hasta) y sin las fechas que la academia ya canceló */
const fechasDeTurno = (agenda, idClase, desde, hasta) => {
  const clase = agenda.clases[idClase],
    fechas = [];
  for (let fecha = desde; fecha <= hasta; fecha = formatearFecha(sumarDias(parsearFecha(fecha), 1)))
    if (
      diaDeSemana(parsearFecha(fecha)) === +clase.dia &&
      (!clase.desde || fecha >= clase.desde) &&
      (!clase.hasta || fecha <= clase.hasta) &&
      !(agenda.exc || {})[idClase + '|' + fecha]?.cancelada
    )
      fechas.push(fecha);
  return fechas;
};

/* ===== La cuota congelada ===== */
/* período de membresía del alumno que toca ese mes (el primero que se superpone con el mes) o null */
const periodoDelMes = (alumno, mes) =>
  (Array.isArray(alumno?.membresias) ? alumno.membresias : []).find(
    periodo => periodo.desde <= ultimoDiaDelMes(mes + '-01') && (!periodo.hasta || periodo.hasta >= mes + '-01')
  ) || null;
/* La cuota de un miembro con un instructor en un mes (sin escribir nada). Devuelve null si no tiene membresía ese mes o
   no tiene turnos fijos con ese instructor. Forma (ver notas/ARQUITECTURA.md):
   { desde, desc, creada, clases: { idClase: { pp, n, fechas: [...] } } }
   - desde: primer día que cubre (el 1, o el día del alta si entró a mitad de mes); si se pasa 'desdeFijo' se conserva
   - desc: % de descuento según los turnos fijos por semana con TODOS los instructores
   - pp: precio por persona con n fijos anotados (null = sin precio)
   - fechas: las del mes, sin las que la academia ya canceló
   El día 10 es el límite del descuento: si el período de membresía empezó DESPUÉS del día 10 de ese mes, ese mes no
   tiene cuota (devuelve null): paga por clase y la membresía con descuento arranca el mes siguiente. */
export function congelarCuota(idInstructor, idAlumno, mes, hoy = formatearFecha(new Date()), desdeFijo = '') {
  const agenda = estado.agendas[idInstructor],
    periodo = periodoDelMes(estado.alumnos[idAlumno], mes);
  if (!agenda || !periodo || periodo.desde > limiteDeMembresia(mes)) return null;
  const primerDia = mes + '-01',
    ultimoDia = ultimoDiaDelMes(primerDia),
    desde = desdeFijo || (periodo.desde > primerDia ? periodo.desde : primerDia),
    clases = {};
  for (const [idClase, clase] of Object.entries(agenda.clases || {})) {
    if (clase.tipo === 'esp' || !(clase.alumnos || []).includes(idAlumno)) continue;
    const fechas = fechasDeTurno(agenda, idClase, desde, ultimoDia);
    if (!fechas.length) continue;
    const anotados = (clase.alumnos || []).length,
      precio = precioDeClase(clase.sede, clase.hora, anotados, primerDia);
    clases[idClase] = { pp: precio ? precio.porPersona : null, n: anotados, fechas };
  }
  if (!Object.keys(clases).length) return null;
  return { desde, desc: descuentoMembresia(turnosFijosPorSemana(idAlumno, desde), desde), creada: hoy, clases };
}
/* plata de una cuota: { total (redondeado al peso), exacto (sin redondear), bruto (sin descuento), clases (cantidad de
   fechas), sinPrecio (turnos sin precio cargado, que no suman) } */
export function importeDeCuota(cuota) {
  let bruto = 0,
    clases = 0,
    sinPrecio = 0;
  for (const turno of Object.values(cuota?.clases || {})) {
    clases += turno.fechas.length;
    if (turno.pp === null || turno.pp === undefined) sinPrecio++;
    else bruto += turno.pp * turno.fechas.length;
  }
  const exacto = bruto * (1 - (+cuota?.desc || 0) / 100);
  return { total: Math.round(exacto), exacto, bruto, clases, sinPrecio };
}
/* ¿el mes ya empezó? (solo los meses que ya empezaron congelan sus cuotas) */
export const mesYaEmpezo = (mes, hoy = formatearFecha(new Date())) => hoy >= mes + '-01';
/* cuotas que faltan congelar en un mes que ya empezó: [{ idInstructor, idAlumno, cuota }]. Se saltea el miembro que ya
   tiene su cuota y el que tendría turnos sin precio (se congela cuando estén los precios; mientras tanto se muestra
   estimada). 'idsInstructores' limita a qué agendas mirar. */
export function cuotasPendientesDeCongelar(mes, hoy, idsInstructores) {
  const pendientes = [];
  if (!mesYaEmpezo(mes, hoy)) return pendientes;
  for (const idInstructor of idsInstructores) {
    const agenda = estado.agendas[idInstructor];
    if (!agenda) continue;
    const ids = new Set();
    for (const clase of Object.values(agenda.clases || {}))
      if (clase.tipo !== 'esp') (clase.alumnos || []).filter(esIdDeAlumno).forEach(id => ids.add(id));
    for (const idAlumno of ids) {
      if (agenda.cobros?.[mes]?.cuotas?.[idAlumno]) continue;
      const cuota = congelarCuota(idInstructor, idAlumno, mes, hoy);
      if (cuota && !importeDeCuota(cuota).sinPrecio) pendientes.push({ idInstructor, idAlumno, cuota });
    }
  }
  return pendientes;
}
/* ids de los alumnos cuya cuota congelada del mes incluye ese turno en esa fecha (para darles la recuperación si la
   academia cancela esa fecha) */
export const alumnosConCuotaEn = (idInstructor, idClase, fecha, agenda = estado.agendas[idInstructor]) =>
  Object.entries(agenda?.cobros?.[mesDe(fecha)]?.cuotas || {})
    .filter(([, cuota]) => (cuota.clases?.[idClase]?.fechas || []).includes(fecha))
    .map(([idAlumno]) => idAlumno);
/* { fecha: [ids] } de las fechas de cuotas congeladas (de cualquier mes) de un turno que son POSTERIORES a 'hasta'
   (para dar las recuperaciones al dar de baja el turno) */
export function fechasConCuotaDespuesDe(idInstructor, idClase, hasta) {
  const porFecha = {};
  for (const mes of Object.values(estado.agendas[idInstructor]?.cobros || {}))
    for (const [idAlumno, cuota] of Object.entries(mes.cuotas || {}))
      for (const fecha of cuota.clases?.[idClase]?.fechas || [])
        if (fecha > hasta) (porFecha[fecha] = porFecha[fecha] || []).push(idAlumno);
  return porFecha;
}
/* ¿el turno figura en alguna cuota con fechas de hoy en adelante? (entonces no se puede eliminar ni pasar a otro
   instructor: hay clases ya cobradas por dar) */
export const tieneCuotasPorDar = (idInstructor, idClase, hoy = formatearFecha(new Date())) =>
  Object.values(estado.agendas[idInstructor]?.cobros || {}).some(mes =>
    Object.values(mes.cuotas || {}).some(cuota => (cuota.clases?.[idClase]?.fechas || []).some(fecha => fecha >= hoy))
  );

/* ===== El mes de cada alumno ===== */
/* una línea del detalle de un alumno en una fecha. factor: 0 (no paga), 0.5 o 1. tipo: 'cuota' | 'clase' | 'falta' |
   'recup' (para sumar por columna). Si falta el precio y debería pagar, importe 0 y sinPrecio true. */
function lineaDeCobro(ocurrencia, cantidad, hoy, concepto, factor, tipo) {
  const precio = factor ? precioDeClase(ocurrencia.clase.sede, ocurrencia.hora, cantidad, ocurrencia.fechaTexto) : null,
    porPersona = precio ? precio.porPersona : null;
  return {
    fecha: ocurrencia.fechaTexto,
    idClase: ocurrencia.idClase,
    hora: ocurrencia.hora,
    sede: ocurrencia.clase.sede,
    concepto,
    cantidad,
    porPersona,
    factor,
    tipo,
    sinPrecio: factor > 0 && porPersona === null,
    importe: porPersona === null ? 0 : porPersona * factor,
    aVenir: ocurrencia.fechaTexto > hoy
  };
}
/* las líneas de UN alumno en una ocurrencia, o null si no participa. 'cuotaDelAlumno' es su cuota (congelada o
   estimada) para saber qué clases ya están pagas con la membresía. */
function lineaDelAlumno(ocurrencia, idAlumno, cantidad, cuotaDelAlumno, hoy) {
  const fecha = ocurrencia.fechaTexto,
    linea = (concepto, factor, tipo) => lineaDeCobro(ocurrencia, cantidad, hoy, concepto, factor, tipo);
  const esFijo = ocurrencia.clase.tipo !== 'esp' && (ocurrencia.clase.alumnos || []).includes(idAlumno);
  if (esFijo) {
    if ((cuotaDelAlumno?.clases?.[ocurrencia.idClase]?.fechas || []).includes(fecha))
      return linea('En la cuota', 0, 'cuota');
    if (!ocurrencia.ausentes.includes(idAlumno)) return linea('Por clase', 1, 'clase');
    const tipo = tipoDeFalta(ocurrencia, idAlumno);
    if (paseDe(ocurrencia, idAlumno)) return linea('Pasó a otra clase', 0, 'recup');
    return linea(TEXTO_DE_FALTA[tipo], FACTOR_DE_FALTA[tipo], tipo === 'ok' ? 'recup' : 'falta');
  }
  const falta = (ocurrencia.faltaExtra || {})[idAlumno],
    usa = (ocurrencia.excepcion.usaRecup || {})[idAlumno],
    respaldo = usa ? respaldoDeRecuperacion(idAlumno, usa, hoy) : null,
    esReemplazo = Object.keys(ocurrencia.excepcion.reemp || {}).includes(idAlumno),
    nombre = esReemplazo ? 'Reemplazo' : 'Esporádico';
  if (respaldo)
    return falta === 'tarde' || falta === 'sin'
      ? linea('Perdió la recuperación', 0, 'falta')
      : linea('Usa recuperación', 0, 'recup');
  if (falta) return linea(TEXTO_DE_FALTA[falta], FACTOR_DE_FALTA[falta], falta === 'ok' ? 'recup' : 'falta');
  /* usa una recuperación que no cuenta porque adeuda la cuota (o el mes pasó a por clase): se cobra como clase
     suelta */
  const retenida = usa ? recuperacionRetenida(idAlumno, usa, hoy) : '';
  return linea(
    retenida === 'porClase' ? 'Recuperación perdida' : retenida ? 'Recuperación en espera (adeuda)' : nombre,
    1,
    'clase'
  );
}
/* ids de los alumnos (o nombres viejos sin ficha) que participan en la ocurrencia */
const participantes = ocurrencia =>
  new Set(
    (ocurrencia.clase.tipo === 'esp' ? [] : ocurrencia.clase.alumnos || [])
      .concat(extrasDeLaOcurrencia(ocurrencia))
      .concat(Object.values(reemplazoDeCadaAusente(ocurrencia)))
  );
/* suma de importes de las líneas de un tipo */
const sumarTipo = (lineas, tipo) => lineas.filter(l => l.tipo === tipo).reduce((total, l) => total + l.importe, 0);
/* alternativas de pago del mes en curso (solo mes en curso): lo que resta del mes sin descuento y el precio por
   clase de cada turno fijo */
function alternativasDePago(agenda, idAlumno, cuota, mes, hoy) {
  const ultimoDia = ultimoDiaDelMes(mes + '-01'),
    porClase = [];
  let clases = 0,
    total = 0,
    sinPrecio = 0;
  const sumarFechas = (pp, fechas) => {
    const restantes = fechas.filter(fecha => fecha >= hoy);
    clases += restantes.length;
    if (pp === null) sinPrecio += restantes.length ? 1 : 0;
    else total += pp * restantes.length;
  };
  for (const [idClase, clase] of Object.entries(agenda.clases || {})) {
    if (clase.tipo === 'esp' || !(clase.alumnos || []).includes(idAlumno)) continue;
    const pp = precioDeClase(clase.sede, clase.hora, (clase.alumnos || []).length, mes + '-01')?.porPersona ?? null;
    porClase.push({ idClase, dia: clase.dia, hora: clase.hora, sede: clase.sede, porPersona: pp });
    const delaCuota = cuota?.clases?.[idClase];
    if (cuota) {
      if (delaCuota) sumarFechas(delaCuota.pp, delaCuota.fechas);
    } else sumarFechas(pp, fechasDeTurno(agenda, idClase, mes + '-01', ultimoDia));
  }
  return { restoSinDescuento: { clases, total: Math.round(total), sinPrecio }, porClase };
}
/* Las clases marcadas "Adeuda" de un alumno en el mes (1.4.0 · C6). Anota en cada línea:
   - marcable: se puede marcar (cuesta algo o no tiene precio, y ya pasó o es hoy)
   - marcada: tiene la marca (la guarda agendas.cobros[mes].adeudaClase[idAlumno]['idClase|fecha'])
   - claveDeClase: 'idClase|AAAA-MM-DD' (la clave de la marca)
   Una marca en una fecha a venir no suma (no se puede poner desde la pantalla). El importe se toma EN VIVO de la
   línea (si cambia la falta o el precio, cambia la deuda). Devuelve
   { clasesAdeudadas (líneas marcadas que suman o no tienen precio), debeClases (suma de sus importes),
   sinPrecioMarcadas, marcasHuerfanas: [{ idClase, fecha }] (marcas cuya línea ya no existe: no suman) }. */
function marcarClases(lineas, marcas, hoy) {
  const claves = new Set();
  let clasesAdeudadas = 0,
    debeClases = 0,
    sinPrecioMarcadas = 0;
  for (const linea of lineas) {
    linea.claveDeClase = linea.idClase + '|' + linea.fecha;
    linea.marcada = !!marcas[linea.claveDeClase];
    linea.marcable = (linea.importe > 0 || linea.sinPrecio) && linea.fecha <= hoy;
    claves.add(linea.claveDeClase);
    if (!linea.marcada || linea.fecha > hoy) continue;
    debeClases += linea.importe;
    if (linea.sinPrecio) sinPrecioMarcadas++;
    if (linea.importe > 0 || linea.sinPrecio) clasesAdeudadas++;
  }
  const marcasHuerfanas = Object.keys(marcas)
    .filter(clave => marcas[clave] && !claves.has(clave))
    .map(clave => ({ idClase: clave.split('|')[0], fecha: clave.split('|')[1] }))
    .sort((a, b) => a.fecha.localeCompare(b.fecha));
  return { clasesAdeudadas, debeClases: Math.round(debeClases), sinPrecioMarcadas, marcasHuerfanas };
}
/* El mes de cada alumno con UN instructor: una fila por alumno (miembro o no) con alguna clase ese mes, más una por
   cada alumno que arrastra deuda de meses anteriores. Cada fila: { idInstructor, idAlumno, sinFicha, esMiembro,
   cuota: { total, exacto, desc, desde, clases, sinPrecio, estimada, vencida, turnos: [{ idClase, pp, n, fechas }] } |
   null,
   lineas: [...], clasesSueltas, faltas, total, aLaFecha ("Hasta hoy"), sinPrecio, alternativas | null, adeuda (tiene
   la marca), debe (lo que debe de ESTE mes: si el mes tiene la marca, "Hasta hoy"; si no, la suma de las clases
   marcadas "Adeuda"; si no hay ninguna, 0), clasesAdeudadas / debeClases / sinPrecioMarcadas / marcasHuerfanas (las
   clases marcadas, ver marcarClases), pasoAPorClase (fecha desde la que el miembro paga por
   clase porque adeudó la cuota pasado el día 10, o ''), deudaAnterior (suma de lo que debe de meses anteriores) }.
   Cuotas: usa la congelada si existe; si no, la calcula en vivo y la marca "estimada" (mes futuro, agenda que no se
   puede escribir o todavía sin congelar). Un miembro que pasó a por clase NO usa su cuota: sus fijos se cobran clase
   por clase y sin descuento (la cuota queda en la fila solo para mostrarla). */
function filasDeUnMes(mes, idInstructor, hoy) {
  const agenda = estado.agendas[idInstructor];
  if (!agenda) return [];
  const enCurso = mesDe(hoy) === mes,
    congeladas = agenda.cobros?.[mes]?.cuotas || {},
    cuotas = {},
    pasoDe = {},
    lineasPorAlumno = {};
  /* 1. cuotas: las congeladas y las estimadas (miembros con turnos fijos y sin cuota guardada) */
  for (const [idAlumno, cuota] of Object.entries(congeladas)) cuotas[idAlumno] = { ...cuota, estimada: false };
  const fijosDeAgenda = new Set();
  for (const clase of Object.values(agenda.clases || {}))
    if (clase.tipo !== 'esp') (clase.alumnos || []).filter(esIdDeAlumno).forEach(id => fijosDeAgenda.add(id));
  for (const idAlumno of fijosDeAgenda) {
    if (cuotas[idAlumno]) continue;
    const cuota = congelarCuota(idInstructor, idAlumno, mes, hoy);
    if (cuota) cuotas[idAlumno] = { ...cuota, estimada: true };
  }
  /* los miembros que pasaron a por clase (adeudan la cuota pasado el día 10): no usan su cuota */
  for (const idAlumno of Object.keys(cuotas)) {
    const { porClase } = marcaDeCobro(idInstructor, idAlumno, mes, hoy);
    if (porClase) pasoDe[idAlumno] = porClase;
  }
  /* 2. líneas del mes: una por alumno y fecha */
  for (const fecha of fechasDelMes(mes))
    for (const ocurrencia of clasesDelDia(fecha).filter(o => o.idInstructor === idInstructor && !o.cancelada)) {
      const cantidad = cantidadDelDia(ocurrencia);
      for (const idAlumno of participantes(ocurrencia)) {
        const cuotaQueRige = pasoDe[idAlumno] ? null : cuotas[idAlumno],
          linea = lineaDelAlumno(ocurrencia, idAlumno, cantidad, cuotaQueRige, hoy);
        if (linea) (lineasPorAlumno[idAlumno] = lineasPorAlumno[idAlumno] || []).push(linea);
      }
    }
  /* 3. una fila por alumno (también la de quien solo tiene clases marcadas "Adeuda" que ya no figuran) */
  const conMarcasDeClase = Object.entries(agenda.cobros?.[mes]?.adeudaClase || {})
      .filter(([, marcas]) => Object.keys(marcas || {}).length)
      .map(([idAlumno]) => idAlumno),
    filas = [];
  for (const idAlumno of new Set([...Object.keys(cuotas), ...Object.keys(lineasPorAlumno), ...conMarcasDeClase])) {
    const lineas = (lineasPorAlumno[idAlumno] || []).sort(
        (a, b) => a.fecha.localeCompare(b.fecha) || String(a.hora).localeCompare(String(b.hora))
      ),
      deClases = marcarClases(lineas, marcasDeClase(idInstructor, idAlumno, mes), hoy),
      cuotaCruda = cuotas[idAlumno],
      importe = cuotaCruda ? importeDeCuota(cuotaCruda) : null,
      clasesSueltas = sumarTipo(lineas, 'clase'),
      faltas = sumarTipo(lineas, 'falta'),
      cuotaExacta = importe && !pasoDe[idAlumno] ? importe.exacto : 0,
      sueltas = lineas.reduce((suma, l) => suma + l.importe, 0),
      aLaFecha = Math.round(cuotaExacta + lineas.filter(l => l.fecha <= hoy).reduce((suma, l) => suma + l.importe, 0)),
      adeuda = marcaDeCobro(idInstructor, idAlumno, mes, hoy).adeuda;
    filas.push({
      idInstructor,
      idAlumno,
      sinFicha: !esIdDeAlumno(idAlumno),
      esMiembro: !!cuotaCruda,
      cuota: cuotaCruda
        ? {
            total: importe.total,
            exacto: importe.exacto,
            desc: +cuotaCruda.desc || 0,
            desde: cuotaCruda.desde,
            creada: cuotaCruda.creada,
            clases: importe.clases,
            sinPrecio: importe.sinPrecio,
            estimada: cuotaCruda.estimada,
            vencida: enCurso && +hoy.slice(8, 10) > DIA_LIMITE_MEMBRESIA,
            turnos: Object.entries(cuotaCruda.clases).map(([idClase, turno]) => ({ idClase, ...turno }))
          }
        : null,
      lineas,
      clasesSueltas: Math.round(clasesSueltas),
      faltas: Math.round(faltas),
      total: Math.round(cuotaExacta + sueltas),
      aLaFecha,
      sinPrecio: (importe && !pasoDe[idAlumno] ? importe.sinPrecio : 0) + lineas.filter(l => l.sinPrecio).length,
      alternativas:
        enCurso && esIdDeAlumno(idAlumno)
          ? alternativasDePago(agenda, idAlumno, pasoDe[idAlumno] ? null : cuotaCruda, mes, hoy)
          : null,
      adeuda,
      /* lo que lleva el mes hasta hoy (la cuota entera más las clases sueltas hasta hoy; o, si paga por clase, las
         clases hasta hoy; en un mes pasado es el mes entero) */
      debe: adeuda ? aLaFecha : deClases.debeClases,
      clasesAdeudadas: deClases.clasesAdeudadas,
      debeClases: deClases.debeClases,
      sinPrecioMarcadas: deClases.sinPrecioMarcadas,
      marcasHuerfanas: deClases.marcasHuerfanas,
      pasoAPorClase: pasoDe[idAlumno] || '',
      deudaAnterior: 0
    });
  }
  return filas;
}
/* Desde qué fecha se debe una fila de un mes: la clase marcada más vieja; con el mes entero marcado, su primera clase;
   si no hay ninguna fecha a mano, el día 1 de ese mes */
export function fechaDeLaDeuda(fila, mes) {
  const lineas = fila.adeuda ? fila.lineas : fila.lineas.filter(linea => linea.marcada),
    fechas = [...lineas.map(l => l.fecha), ...fila.marcasHuerfanas.map(marca => marca.fecha)].sort();
  return fechas[0] || mes + '-01';
}
/* Lo que cada alumno debe de los meses ANTERIORES a 'mes' con ese instructor, mes por mes:
   { idAlumno: { monto, desde (la fecha más vieja), meses: [{ mes, monto, clases, cuota }] (del más viejo al más
   nuevo) } }. Cuenta cada mes anterior en el que el alumno tiene la marca "Adeuda" del mes o clases marcadas y algo
   que pagar. 'clases' es cuántas clases hay marcadas y 'cuota' si lo que debe es la cuota de la membresía. */
export function detalleDeDeudasAnteriores(idInstructor, mes, hoy = formatearFecha(new Date())) {
  const deudas = {},
    mesesMarcados = Object.entries(estado.agendas[idInstructor]?.cobros || {})
      .filter(
        ([mesAnterior, datos]) =>
          mesAnterior < mes && (Object.keys(datos?.adeuda || {}).length || Object.keys(datos?.adeudaClase || {}).length)
      )
      .map(([mesAnterior]) => mesAnterior)
      .sort();
  for (const mesAnterior of mesesMarcados)
    for (const fila of filasDeUnMes(mesAnterior, idInstructor, hoy))
      if (fila.debe > 0) {
        const cuota = fila.adeuda && !!fila.cuota && !fila.pasoAPorClase,
          deuda = (deudas[fila.idAlumno] = deudas[fila.idAlumno] || {
            monto: 0,
            desde: fechaDeLaDeuda(fila, mesAnterior),
            meses: []
          });
        deuda.monto += fila.debe;
        deuda.meses.push({
          mes: mesAnterior,
          monto: fila.debe,
          clases: fila.adeuda
            ? fila.lineas.filter(l => l.importe > 0 && l.fecha <= hoy).length
            : fila.clasesAdeudadas,
          cuota
        });
      }
  return deudas;
}
/* lo mismo, solo el monto: { idAlumno: monto } */
export const deudasAnteriores = (idInstructor, mes, hoy = formatearFecha(new Date())) =>
  Object.fromEntries(
    Object.entries(detalleDeDeudasAnteriores(idInstructor, mes, hoy)).map(([id, deuda]) => [id, deuda.monto])
  );
/* lo que debe un alumno de meses anteriores a 'mes' con ese instructor (0 si nada) */
export const deudaAnterior = (idInstructor, idAlumno, mes, hoy = formatearFecha(new Date())) =>
  deudasAnteriores(idInstructor, mes, hoy)[idAlumno] || 0;
/* El mes de cada alumno con UN instructor (ver filasDeUnMes) más su deuda de meses anteriores: el alumno que debe de
   antes pero no tiene clases ni cuota este mes también tiene su fila (así la deuda no se pierde de vista). */
export function cobrosDelMes(mes, idInstructor, hoy = formatearFecha(new Date())) {
  const filas = filasDeUnMes(mes, idInstructor, hoy),
    deudas = detalleDeDeudasAnteriores(idInstructor, mes, hoy);
  for (const fila of filas) {
    const deuda = deudas[fila.idAlumno];
    fila.deudaAnterior = deuda?.monto || 0;
    fila.mesesAnteriores = deuda?.meses || [];
    fila.anteriorDesde = deuda?.desde || '';
    delete deudas[fila.idAlumno];
  }
  for (const [idAlumno, { monto, meses, desde }] of Object.entries(deudas))
    filas.push({
      idInstructor,
      idAlumno,
      sinFicha: !esIdDeAlumno(idAlumno),
      esMiembro: false,
      cuota: null,
      lineas: [],
      clasesSueltas: 0,
      faltas: 0,
      total: 0,
      aLaFecha: 0,
      sinPrecio: 0,
      alternativas: null,
      adeuda: marcaDeCobro(idInstructor, idAlumno, mes, hoy).adeuda,
      debe: 0,
      clasesAdeudadas: 0,
      debeClases: 0,
      sinPrecioMarcadas: 0,
      marcasHuerfanas: [],
      pasoAPorClase: '',
      deudaAnterior: monto,
      mesesAnteriores: meses,
      anteriorDesde: desde
    });
  return filas;
}
