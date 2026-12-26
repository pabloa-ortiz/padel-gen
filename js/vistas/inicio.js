/* Vista Inicio (2.0, C7): la primera pantalla del equipo (Editor e instructores).
   Arriba: la fecha, "Hola, [nombre]" y, solo para el Editor vinculado a un instructor, "Mis clases / Academia".
   Lo de hoy: Avisos (tarjeta hueso), Próxima clase (teñida con el color secundario) y Clases de hoy.
   Estadísticas: Hoy, Alumnos, Ocupación, Ocupación por día, Alumnos por categoría, Asistencia y Cobrado.
   Celular (menos de 900 px): dos pestañas, "Inicio" y "Estadísticas". Compu: todo en una pantalla, las estadísticas
   debajo de lo de hoy.
   Qué exporta: dibujarInicio (arma la pantalla en #main), irDesdeAviso (un aviso lleva a su lugar),
   cambiarPaginaInicio y cambiarVerInicio (las pestañas y el selector Mis clases / Academia) y abrirClaseDeInicio
   (tocar una clase).
   Usa: js/estadisticas.js (todas las cuentas), js/comunes.js, js/estados.js, js/iconos.js, js/util.js y
   js/vistas/semana.js (puntitos del cupo).
   Lo llama: dibujar() en index.html cuando la pestaña es "inicio" (solo el equipo).
   ¿Dónde cambio…?
     un aviso nuevo .......................... avisosDeInicio en js/estadisticas.js y avisosDeHoyHtml acá
     la tarjeta Próxima clase ................ proximaHtml (y .ini-prox en css/estilos.css)
     la lista de Clases de hoy ............... filaDeClaseHtml y clasesDeHoyHtml
     una tarjeta de estadísticas ............. las funciones tarjeta…Html de más abajo
     los colores y medidas ................... sección "Inicio (2.0, C7)" de css/estilos.css */
import {
  $,
  escaparHtml,
  parsearFecha,
  lunesDe,
  diaDeSemana,
  DIAS_LARGOS,
  fechaConDia,
  pluralizar,
  formatearPrecio,
  colorValido
} from '../util.js?v=1.5.0';
import { estado } from '../estado.js?v=1.5.0';
import { puedeCrear, cupoDeClase, nivelComoCategoria } from '../reglas.js?v=1.5.0';
import {
  HOY,
  avisosHtml,
  encabezadoSeccionHtml,
  perfilActual,
  nombreDeInstructor,
  nombreDeSedeDeClase,
  nombreDeAlumno,
  colorDeSede
} from '../comunes.js?v=1.5.0';
import { cargandoHtml, vacioHtml } from '../estados.js?v=1.5.0';
import { icono } from '../iconos.js?v=1.5.0';
import { abrirClase } from '../dialogo-clase.js?v=1.5.0';
import { abrirFichaAyudante, puntosDeCupoHtml } from './semana.js?v=1.5.0';
import { nombreLargoDeMes } from './cobros.js?v=1.5.0';
import {
  alcanceDeInicio,
  esAyudanteEnInicio,
  ocurrenciasDeHoy,
  proximaClaseDeInicio,
  avisosDeInicio,
  resumenDeLaSemana,
  ocupacionPorDia,
  alumnosPorCategoria,
  asistenciaDelMes,
  cobradoDeInicio
} from '../estadisticas.js?v=1.5.0';

/* ¿no hay internet? */
const sinConexion = () => navigator.onLine === false;
/* primera letra en mayúscula */
const mayuscula = texto => texto.charAt(0).toUpperCase() + texto.slice(1);
/* nombre de pila del instructor (para decir con quién es una clase) */
const instructorDePila = id => nombreDeInstructor(id).split(' ')[0];
/* nombre de pila de un alumno */
const nombreDePila = idAlumno =>
  String(estado.alumnos[idAlumno]?.nombre || nombreDeAlumno(idAlumno))
    .trim()
    .split(' ')[0];
/* los atributos que abren una clase al tocarla (ver abrirClaseDeInicio) */
const datosDeClase = (o, esAyudante) =>
  `data-a="inicioClase" data-i="${escaparHtml(o.idInstructor)}" data-c="${escaparHtml(o.idClase)}" data-d="${
    o.fechaTexto
  }"${esAyudante ? ' data-ay="1"' : ''}`;

/* ---------- Avisos ---------- */
/* la tarjeta hueso de Avisos; sin avisos, una tarjeta común con "Sin avisos por hoy" */
function avisosDeHoyHtml(alcance) {
  const avisos = avisosDeInicio(alcance);
  if (!avisos.length)
    return `<section class="card ini-sin-avisos" id="iniAvisos"><span class="ini-ic">${icono(
      'listo',
      20
    )}</span><span>Sin avisos por hoy</span></section>`;
  const items = avisos
    .map(
      a => `<li><button type="button" class="ini-aviso" data-a="inicioIr" data-ir="${a.destino}"
      data-k="${escaparHtml(a.clave)}"><span class="ini-ic">${icono(a.icono, 18)}</span><span
      class="ini-aviso-t"><b>${escaparHtml(a.texto)}</b>${
        a.detalle ? `<small>${escaparHtml(a.detalle)}</small>` : ''
      }</span></button></li>`
    )
    .join('');
  return `<section class="card hueso ini-avisos" id="iniAvisos"><span
  class="k">Avisos</span><ul>${items}</ul></section>`;
}

/* ---------- Próxima clase ---------- */
/* la tarjeta Próxima clase: hora, quiénes van, sede; sin más clases, un texto simple */
function proximaHtml(alcance) {
  const proxima = proximaClaseDeInicio(alcance);
  if (!proxima)
    return `<section class="card ini-prox vacia" id="iniProx"><span class="k">Próxima clase</span><p>${
      alcance.ver === 'academia' ? 'No hay más clases hoy' : 'No tenés más clases hoy'
    }</p></section>`;
  const { ocurrencia: o, hoy } = proxima,
    esAyudante = esAyudanteEnInicio(o, alcance),
    quienes = o.alumnosQueVan.map(nombreDePila).join(', '),
    sede = nombreDeSedeDeClase(o.clase),
    con = alcance.ver === 'academia' ? ` con ${instructorDePila(o.idInstructor)}` : '';
  return `<button type="button" class="card ini-prox" id="iniProx" ${datosDeClase(o, esAyudante)}><span
  class="k">Próxima clase${hoy ? '' : ', ' + escaparHtml(fechaConDia(o.fechaTexto))}</span><span
  class="ini-prox-h">${escaparHtml(o.hora)}</span><span class="ini-prox-q">${escaparHtml(quienes)}</span><span
  class="ini-prox-s">${escaparHtml(sede)}${escaparHtml(con)}${esAyudante ? ', como ayudante' : ''}</span></button>`;
}

/* ---------- Clases de hoy ---------- */
/* una fila de la lista: hora, grupo, sede y los puntitos fijo / esporádico / libre */
function filaDeClaseHtml(o, alcance) {
  const categoria = nivelComoCategoria(o.nivel),
    esAyudante = esAyudanteEnInicio(o, alcance),
    con = alcance.ver === 'academia' ? `, con ${instructorDePila(o.idInstructor)}` : '',
    sede = nombreDeSedeDeClase(o.clase) || 'Sin sede',
    grupo = o.cancelada ? 'Cancelada' : categoria ? categoria.nombre : o.cantidad ? 'Sin categoría' : 'Sin alumnos';
  const marca = esAyudante ? ' (ayudante)' : '',
    clase = `ini-fila${o.cancelada ? ' canc' : ''}${o.cantidad === 0 && !o.cancelada ? ' vacia' : ''}`,
    lugares = `${o.cantidadFijos} fijos y ${o.cantidadEsporadicos} esporádicos de ${cupoDeClase(o.clase)} lugares`,
    puntos = o.cancelada ? '' : `<span class="dots" role="img" aria-label="${lugares}">${puntosDeCupoHtml(o)}</span>`;
  return `<li><button type="button" class="${clase}" style="--c:${colorValido(
    colorDeSede(o.clase.sede)
  )}" ${datosDeClase(o, esAyudante)}><span
  class="ini-fila-h">${escaparHtml(o.hora)}</span><span
  class="ini-fila-t"><b>${escaparHtml(grupo)}${marca}</b><small>${escaparHtml(
    sede + con
  )}</small></span>${puntos}</button></li>`;
}
/* la lista de Clases de hoy, o un vacío si no hay */
function clasesDeHoyHtml(alcance) {
  const clases = ocurrenciasDeHoy(alcance);
  return `<section class="ini-hoy-lista" id="iniHoyLista"><div class="ch"><h2>Clases de hoy</h2><span
  class="sub">${clases.length ? pluralizar(clases.length, 'clase', 'clases') : ''}</span><button type="button"
  class="ini-est-btn" data-a="inicioPagina" data-p="estad" aria-label="Ver las estadísticas">${icono(
    'ocupacion',
    20
  )}</button></div>${
    clases.length
      ? `<ul class="ini-filas">${clases.map(o => filaDeClaseHtml(o, alcance)).join('')}</ul>`
      : vacioHtml({
          icono: 'semana',
          titulo: 'Hoy no hay clases',
          texto: 'Cuando haya turnos para hoy, los ves acá.'
        })
  }</section>`;
}

/* ---------- Estadísticas ---------- */
/* una tarjeta de estadísticas: etiqueta y texto chico arriba, y el cuerpo */
const tarjetaEstHtml = (id, etiqueta, sub, cuerpo) =>
  `<section class="card ini-est" id="${id}"><div class="ch"><span class="k">${etiqueta}</span><span
  class="sub">${sub}</span></div>${cuerpo}</section>`;
/* el texto de una tarjeta que todavía no tiene nada para mostrar */
const sinDatosHtml = texto => `<p class="ini-vacio">${texto}</p>`;
/* una de las tres tarjetas chicas: Hoy, Alumnos y Ocupación */
const cajaHtml = (id, etiqueta, valor, sub) =>
  `<section class="card ini-num" id="${id}"><span class="k">${etiqueta}</span><b>${valor}</b><span
  class="sub">${sub}</span></section>`;
/* Hoy, Alumnos y Ocupación (las mismas cuentas que tenía la tarjeta de estadísticas de Semana) */
function tarjetasChicasHtml(alcance) {
  const total = resumenDeLaSemana(alcance),
    ocupacion = total.cupos ? Math.round((total.alumnos / total.cupos) * 100) + '%' : '—',
    clases = total.clasesHoy === 1 ? 'clase' : 'clases';
  return `<div class="ini-nums">${cajaHtml('iniNumHoy', 'Hoy', total.clasesHoy, clases)}${cajaHtml(
    'iniNumAlu',
    'Alumnos',
    total.alumnos,
    'anotados esta semana'
  )}${cajaHtml('iniNumOcu', 'Ocupación', ocupacion, 'de los lugares')}</div>`;
}
const DIAS_CORTOS_INICIO = ['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom'];
/* la frase de abajo de Ocupación por día: el día más lleno y el que tiene más lugares para ofrecer */
function fraseDeOcupacion(conClases, mayor, menor) {
  const dia = d => DIAS_LARGOS[d.dia].toLowerCase(),
    libres = menor.cupos - menor.ocupados;
  if (conClases.length === 1) return `Solo el ${dia(mayor)} tiene clases con alumnos.`;
  const lugares = libres === 1 ? 'un lugar' : libres + ' lugares';
  return `El ${dia(mayor)} es el más lleno. El ${dia(menor)} tiene ${lugares} para ofrecer.`;
}
/* Ocupación por día: siete barras, lunes a domingo */
function tarjetaOcupacionHtml(alcance) {
  const dias = ocupacionPorDia(alcance),
    conClases = dias.filter(d => d.cupos > 0),
    titulo = 'Ocupación por día';
  if (!conClases.length)
    return tarjetaEstHtml('iniOcupacion', titulo, 'Esta semana', sinDatosHtml('Todavía no hay clases con alumnos.'));
  const mayor = conClases.reduce((a, d) => (d.porcentaje > a.porcentaje ? d : a)),
    menor = conClases.reduce((a, d) => (d.porcentaje < a.porcentaje ? d : a)),
    barras = dias
      .map(d => {
        const texto = d.cupos ? d.porcentaje + '%' : '—';
        return `<div class="ini-barra${d === mayor ? ' max' : ''}"><span class="ini-barra-n">${texto}</span><span
        class="ini-pista"><i style="height:${d.porcentaje}%"></i></span><span
        class="k">${DIAS_CORTOS_INICIO[d.dia]}</span></div>`;
      })
      .join('');
  return tarjetaEstHtml(
    'iniOcupacion',
    titulo,
    'Esta semana',
    `<div class="ini-barras siete">${barras}</div><p class="ini-texto">${fraseDeOcupacion(conClases, mayor, menor)}</p>`
  );
}
/* Alumnos por categoría: nueve barras con el color de cada categoría */
function tarjetaCategoriasHtml(alcance) {
  const { porCategoria, total, sinCategoria } = alumnosPorCategoria(alcance),
    titulo = 'Alumnos por categoría';
  if (!total && !sinCategoria)
    return tarjetaEstHtml('iniCategorias', titulo, '', sinDatosHtml('Todavía no hay alumnos con turno.'));
  const mayor = Math.max(...porCategoria.map(c => c.cantidad)),
    primera = porCategoria.find(c => c.cantidad === mayor),
    barras = porCategoria
      .map(c => {
        const alto = mayor ? (c.cantidad / mayor) * 100 : 0;
        return `<div class="ini-barra${c === primera ? ' max' : ''}"><span class="ini-barra-n">${c.cantidad}</span><span
        class="ini-pista"><i style="height:${alto}%;background:${c.color}"></i></span><span class="k">${escaparHtml(
          c.id === '9' ? 'Inic.' : c.nombre
        )}</span></div>`;
      })
      .join(''),
    resto = sinCategoria ? ` ${pluralizar(sinCategoria, 'alumno', 'alumnos')} sin categoría.` : '';
  return tarjetaEstHtml(
    'iniCategorias',
    titulo,
    `${pluralizar(total, 'alumno', 'alumnos')} con turno`,
    `<div class="ini-barras nueve">${barras}</div><p class="ini-texto">La categoría con más alumnos es ${escaparHtml(
      primera.nombre
    )}.${resto}</p>`
  );
}
/* los tres tipos de falta de la tarjeta de Asistencia */
const TIPOS_DE_FALTA = [
  ['aTiempo', 'Avisó a tiempo', 'info'],
  ['tarde', 'Avisó tarde', 'aviso'],
  ['sin', 'Muy tarde o sin aviso', 'error']
];
/* Asistencia del mes: el porcentaje que vino y cómo avisaron los que faltaron */
function tarjetaAsistenciaHtml(alcance) {
  const as = asistenciaDelMes(alcance),
    mes = mayuscula(nombreLargoDeMes(HOY.slice(0, 7)));
  if (as.porcentaje === null)
    return tarjetaEstHtml('iniAsistencia', 'Asistencia', mes, sinDatosHtml('Todavía no hubo clases este mes.'));
  const faltas = TIPOS_DE_FALTA.map(
    ([clave, texto, tono]) => `<div class="ini-falta ${tono}"><b>${as[clave]}</b><span>${texto}</span></div>`
  ).join('');
  return tarjetaEstHtml(
    'iniAsistencia',
    'Asistencia',
    mes,
    `<div class="ini-asis"><b class="ini-grande" id="iniAsisP">${as.porcentaje}%</b><span
    class="ini-texto">${as.vino} presentes de ${pluralizar(as.total, 'lugar', 'lugares')}</span></div><div
    class="ini-faltas">${faltas}</div>`
  );
}
/* mes 'AAAA-MM' anterior */
const mesAnterior = mes => {
  const [anio, numero] = mes.split('-').map(Number),
    fecha = new Date(anio, numero - 2, 1);
  return fecha.getFullYear() + '-' + String(fecha.getMonth() + 1).padStart(2, '0');
};
/* las dos barras del Cobrado: este mes y el mes anterior, a la misma escala */
function barrasDeCobradoHtml(actual, anterior) {
  const mes = HOY.slice(0, 7),
    mayor = Math.max(actual, anterior, 1),
    nombre = m => mayuscula(nombreLargoDeMes(m));
  return `<div class="ini-comp"><span>${nombre(mes)}</span><span class="ini-hz"><i
  style="width:${(actual / mayor) * 100}%"></i></span><b>${formatearPrecio(actual)}</b><span>${nombre(
    mesAnterior(mes)
  )}</span><span class="ini-hz previo"><i style="width:${(anterior / mayor) * 100}%"></i></span><b>${formatearPrecio(
    anterior
  )}</b></div>`;
}
/* "Más $X que el mes pasado" (o menos, o igual) */
function comparacionDeCobrado(actual, anterior) {
  const diferencia = actual - anterior,
    texto =
      diferencia === 0
        ? 'Igual que el mes pasado'
        : `${diferencia > 0 ? 'Más' : 'Menos'} ${formatearPrecio(Math.abs(diferencia))} que el mes pasado`;
  return `<span class="ini-dif ${diferencia >= 0 ? 'sube' : 'baja'}">${texto}</span>`;
}
/* Cobrado del 1 hasta hoy, comparado con el mismo tramo del mes anterior (si se puede armar) */
function tarjetaCobradoHtml(alcance) {
  const { actual, anterior } = cobradoDeInicio(alcance);
  if (actual === null)
    return tarjetaEstHtml('iniCobrado', 'Cobrado', '', sinDatosHtml('Todavía no hay cobros para mostrar.'));
  const hayAnterior = anterior !== null;
  return tarjetaEstHtml(
    'iniCobrado',
    'Cobrado',
    `Del 1 al ${+HOY.slice(8)}`,
    `<div class="ini-cob"><b class="ini-grande" id="iniCobradoT">${formatearPrecio(actual)}</b>${
      hayAnterior ? comparacionDeCobrado(actual, anterior) : ''
    }</div>${hayAnterior ? barrasDeCobradoHtml(actual, anterior) : ''}<p
    class="ini-texto">Es lo cobrado hasta hoy, sin lo que figura adeudado.</p>`
  );
}
const TEXTO_SIN_CONEXION_INICIO = 'Sin conexión. Mostramos lo último que se cargó.';
/* las estadísticas de abajo: Ocupación por día (va a la derecha, debajo de Avisos) y la fila de tres tarjetas */
function estadisticasHtml(alcance) {
  const aviso = sinConexion() ? `<p class="ini-sin-conexion">${TEXTO_SIN_CONEXION_INICIO}</p>` : '';
  const tres = [tarjetaCategoriasHtml, tarjetaAsistenciaHtml, tarjetaCobradoHtml].map(f => f(alcance)).join('');
  return `<div class="ini-estadisticas" id="iniEstadisticas">${aviso}${tarjetaOcupacionHtml(
    alcance
  )}<div class="ini-est3">${tres}</div></div>`;
}

/* ---------- La pantalla ---------- */
/* "Mis clases / Academia": solo para el Editor vinculado a un instructor */
const selectorHtml = alcance =>
  alcance.puedeElegir
    ? `<div class="ini-ver" role="group" aria-label="Qué ver">${[
        ['mias', 'Mis clases'],
        ['academia', 'Academia']
      ]
        .map(
          ([clave, texto]) =>
            `<button type="button" class="ghost" data-a="inicioVer" data-v="${clave}" aria-pressed="${
              alcance.ver === clave
            }">${texto}</button>`
        )
        .join('')}</div>`
    : '';
/* las dos pestañas del celular: Inicio y Estadísticas */
const pestanasHtml = pagina =>
  pagina !== 'estad'
    ? ''
    : `<div class="ini-tabs" role="group" aria-label="Secciones del Inicio">${[
    ['hoy', 'Inicio', 'inicio'],
    ['estad', 'Estadísticas', 'ocupacion']
  ]
    .map(
      ([clave, texto, ic]) =>
        `<button type="button" class="ghost" data-a="inicioPagina" data-p="${clave}" aria-pressed="${
          pagina === clave
        }">${icono(ic, 18)}${texto}</button>`
    )
    .join('')}</div>`;
/* la barra de búsqueda de arriba: por ahora es solo decorativa (queda lugar para la búsqueda del futuro) */
const buscarHtml = () =>
  `<button type="button" class="ini-buscar" title="Próximamente" aria-label="Buscar">${icono('buscar', 20)}</button>`;
/* dibuja "Hola, {nombre de pila}" y todo el Inicio: arriba, en una sola tarjeta, el saludo, Mis clases / Academia, la
   búsqueda, Nueva clase, la próxima clase y los números; abajo, Clases de hoy a la izquierda, Avisos y Ocupación por
   día a la derecha y una fila de tres estadísticas */
export function dibujarInicio() {
  const { nombrePila } = perfilActual(),
    titulo = `Hola, ${escaparHtml(nombrePila || 'equipo')}`,
    boton = puedeCrear()
      ? `<button type="button" class="pri ini-nueva" data-a="nueva"${
          sinConexion() ? ' disabled' : ''
        }>${icono('agregar', 22)}Nueva clase</button>`
      : '';
  if (!estado.datosListos) {
    $('#main').innerHTML = avisosHtml() + encabezadoSeccionHtml(titulo) + cargandoHtml('tarjetas');
    return;
  }
  const alcance = alcanceDeInicio(),
    pagina = estado.paginaInicio === 'estad' ? 'estad' : 'hoy',
    cabecera = encabezadoSeccionHtml(titulo, {
      clase: 'ini-enc',
      enLaFila: selectorHtml(alcance) + buscarHtml() + boton,
      abajo: `<div class="ini-tiles">${proximaHtml(alcance)}${tarjetasChicasHtml(alcance)}</div>`
    });
  $('#main').innerHTML =
    avisosHtml() +
    `<div class="ini" id="iniRaiz" data-pg="${pagina}">${cabecera}${pestanasHtml(pagina)}<div
    class="ini-cuerpo"><div class="ini-avi">${avisosDeHoyHtml(alcance)}</div><div
    class="ini-col-hoy">${clasesDeHoyHtml(alcance)}</div>${estadisticasHtml(alcance)}</div></div>`;
}

/* ---------- Acciones (las llama index.html por data-a) ---------- */
/* un aviso lleva a su lugar: Calendario en hoy, o Cobros */
export function irDesdeAviso(destino) {
  if (destino === 'semana') {
    const hoy = parsearFecha(HOY);
    estado.lunesSemana = lunesDe(hoy);
    estado.diaSeleccionado = diaDeSemana(hoy);
  }
  location.hash = destino === 'cobros' ? 'cobros' : 'semana';
}
/* tocar una clase (Próxima clase o la lista) abre su detalle; si solo se ayuda, la ficha de solo lectura */
export function abrirClaseDeInicio(boton) {
  if (boton.dataset.ay) {
    abrirFichaAyudante(boton);
    return;
  }
  abrirClase({ idInstructor: boton.dataset.i, idClase: boton.dataset.c, fechaTexto: boton.dataset.d });
}
/* celular: cambia entre "Inicio" y "Estadísticas" sin volver a dibujar */
export function cambiarPaginaInicio(pagina) {
  estado.paginaInicio = pagina === 'estad' ? 'estad' : 'hoy';
  const raiz = $('#iniRaiz');
  if (raiz) raiz.dataset.pg = estado.paginaInicio;
  document.querySelectorAll('[data-a=inicioPagina]').forEach(b => {
    b.setAttribute('aria-pressed', String(b.dataset.p === estado.paginaInicio));
  });
}
/* Editor: elige Mis clases o Academia; cambia la lista, los números y los gráficos juntos */
export function cambiarVerInicio(ver) {
  estado.verInicio = ver === 'mias' ? 'mias' : 'academia';
  dibujarInicio();
}
/* si se va o vuelve la conexión, se vuelve a dibujar el Inicio (botón Nueva clase y aviso) */
function alCambiarLaConexion() {
  if (estado.pestana === 'inicio' && $('#iniRaiz')) dibujarInicio();
}
window.addEventListener('online', alCambiarLaConexion);
window.addEventListener('offline', alCambiarLaConexion);
