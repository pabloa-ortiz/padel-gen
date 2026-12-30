/* Vista Lugares (2.0, C8): la pantalla del alumno con los lugares libres de los próximos 7 días y los datos de la
academia.
   El alumno no tiene cuenta: pide el lugar por WhatsApp al instructor y no se guarda nada en Firebase.
   Arriba "¿Cuándo podés?" (día y momento; se recuerda en el navegador), después "Para vos" (hasta 3 lugares), "Horarios
   vacíos" (horas libres de las franjas, para pedir solo o armar un grupo de hasta 4) y "Ver todas las clases con
   lugar".
   Al final, "La academia" (sedes, precios, membresía, qué pasa si no podés ir, recuperaciones y WhatsApp).
   Qué exporta: dibujarLugares (arma la pantalla en #main), elegirDiaLugares, elegirMomentoLugares, elegirCuantosVan,
   alternarTodasLasClases, quitarPedido y cancelarRecuperacion (los botones de la pantalla).
   Usa: js/alumno.js (las cuentas), js/vistas/disponibles.js (textoPreciosDeTramo), js/estado.js, js/util.js,
   js/reglas.js,
   js/comunes.js, js/estados.js y js/iconos.js.
   Lo llama: dibujar() en index.html cuando la pestaña es "disponibles" y quien mira no es del equipo (el equipo ve
   js/vistas/disponibles.js, que sigue igual).
   ¿Dónde cambio…?
     "¿Cuándo podés?" ............................ cuandoHtml
     "Para vos" y la lista completa .............. paraVosHtml, filaDeLugarHtml y todasHtml
     "Horarios vacíos" ........................... vaciosHtml
     "La academia" ............................... academiaHtml
     los colores y medidas ....................... sección "Alumno (2.0, C8)" de css/estilos.css */
import {
  $,
  escaparHtml,
  DIAS_CORTOS,
  DIAS_LARGOS,
  parsearFecha,
  diaDeSemana,
  fechaConDia,
  colorValido,
  pluralizar,
  formatearPrecio
} from '../util.js?v=2.0.1';
import { estado } from '../estado.js?v=2.0.1';
import {
  OBJETIVOS,
  nivelComoCategoria,
  horaAMinutos,
  listaSedes,
  sedePorId,
  mesDe,
  listaDePrecios,
  DIA_LIMITE_MEMBRESIA,
  DIAS_RECUPERACION,
  reglaCancelacion,
  textoReglaCancelacion,
  textoPolitica
} from '../reglas.js?v=2.0.1';
import {
  HOY,
  nombreDeInstructor,
  idAlumnoActual,
  avisosHtml,
  encabezadoPaginaHtml,
  colorDeSede,
  urlWhatsAppInstructor
} from '../comunes.js?v=2.0.1';
import {
  MOMENTOS,
  CLAVE_PEDIDOS,
  leerCuando,
  guardarCuando,
  pasaCuando,
  lugaresDeLaSemana,
  paraVos,
  precioPorPersona,
  marcaLeer,
  marcaPoner,
  marcaQuitar,
  mensajeDePedido
} from '../alumno.js?v=2.0.1';
import { textoPreciosDeTramo } from './disponibles.js?v=2.0.1';
import { cargandoHtml, vacioHtml } from '../estados.js?v=2.0.1';
import { icono } from '../iconos.js?v=2.0.1';

/* lo que se muestra "tal cual" hasta que el alumno cambie algo */
let cuantosVan = 1,
  verTodas = false;
/* cuántas horas libres se muestran por día antes de pedirle que elija un momento */
const MAXIMO_DE_VACIOS_POR_DIA = 8;
/* clave de un lugar, para recordar "ya pedí" */
const claveDeLugar = (lugar) => `${lugar.fecha}|${lugar.idInstructor}|${lugar.h}`;
/* "Jue 26" */
const diaCorto = (fechaTexto) => {
  const fecha = parsearFecha(fechaTexto);
  return `${DIAS_CORTOS[diaDeSemana(fecha)]} ${fecha.getDate()}`;
};

/* ---------- ¿Cuándo podés? ---------- */
/* las píldoras de días (solo los que tienen algo) y de momentos */
function cuandoHtml(todos, cuando) {
  const dias = [...new Set(todos.map((l) => diaDeSemana(parsearFecha(l.fecha))))].sort((a, b) => a - b),
    pildora = (activa, datos, texto, extra = '') =>
      `<button type="button" class="lu-pildora${activa ? ' on' : ''}"
      aria-pressed="${activa}" ${datos}>${texto}${extra}</button>`;
  const botonesDeDias =
    pildora(cuando.dia === '', 'data-a="luDia" data-d=""', 'Cualquiera') +
    dias.map((d) => pildora(cuando.dia === d, `data-a="luDia" data-d="${d}"`, DIAS_CORTOS[d])).join('');
  const botonesDeMomentos = MOMENTOS.map(([clave, nombre, rango]) =>
    pildora(cuando.momento === clave, `data-a="luMomento" data-m="${clave}"`, nombre, `<small>${rango}</small>`)
  ).join('');
  return `<section class="card lu-cuando" id="luCuando"><h2>¿Cuándo podés?</h2><div class="lu-pildoras" role="group"
  aria-label="Día">${botonesDeDias}</div><div class="lu-pildoras" role="group"
  aria-label="Momento">${botonesDeMomentos}</div></section>`;
}

/* ---------- Un lugar ---------- */
/* el botón "Pedir lugar" (o "Lo pediste…" con "No lo mandé"); `mensaje` es el texto de WhatsApp */
function pedirHtml(lugar, mensaje, texto) {
  const clave = claveDeLugar(lugar);
  if (marcaLeer(CLAVE_PEDIDOS, clave))
    return `<span class="lu-hecho">Lo pediste. Te responden por WhatsApp.</span><button type="button" class="ghost"
    data-a="luNo"
    data-k="${escaparHtml(clave)}">No lo mandé</button>`;
  const url = urlWhatsAppInstructor(lugar.idInstructor, mensaje);
  return url
    ? `<a class="wa lu-pedir" data-lu="pedir" data-k="${escaparHtml(clave)}" href="${escaparHtml(
        url
      )}" target="_blank" rel="noopener">${texto}</a>`
    : '<span class="sub">Sin WhatsApp cargado</span>';
}
/* "1 lugar libre" o "1 lugar por única vez, reemplazo" (los dos si hay de los dos) */
function tituloDeLugar(lugar) {
  const libres = lugar.fr ? `${pluralizar(lugar.fr, 'lugar libre', 'lugares libres')}` : '',
    unica = lugar.ot ? `${pluralizar(lugar.ot, 'lugar', 'lugares')} por única vez` : '';
  return libres && unica ? `${libres} y ${unica}` : libres || `${unica}, reemplazo`;
}
/* una fila de una clase armada: hora y día, cuántos lugares, nivel, objetivo, sede, instructor y precio */
function filaDeLugarHtml(lugar, id) {
  const categoria = nivelComoCategoria(lugar.nivel),
    precio = precioPorPersona(lugar),
    sede = sedePorId(lugar.sede)?.nombre || 'Cualquier sede',
    recuperacion = estado.recuperacionElegida;
  const insignias = [
    categoria
      ? `<span class="badge" style="--c:${colorValido(categoria.color)}">${escaparHtml(categoria.nombre)}</span>`
      : '',
    OBJETIVOS[lugar.est] ? `<span class="badge e">${OBJETIVOS[lugar.est]}</span>` : ''
  ].join('');
  return `<li class="lu-fila"><span
  class="lu-hh">${escaparHtml(lugar.h)}<small>${diaCorto(lugar.fecha)}</small></span><span
  class="lu-info"><b>${escaparHtml(tituloDeLugar(lugar))}</b>${
    insignias ? `<span class="lu-bd">${insignias}</span>` : ''
  }<small>${escaparHtml(sede)} con ${escaparHtml(nombreDeInstructor(lugar.idInstructor))}${
    precio === null ? '' : `, ${formatearPrecio(precio)} por persona`
  }</small></span><span class="lu-acc">${pedirHtml(
    lugar,
    mensajeDePedido(lugar, id, recuperacion),
    'Pedir lugar'
  )}</span></li>`;
}

/* ---------- Para vos y la lista completa ---------- */
/* la tarjeta hueso "Para vos": hasta 3 lugares; si no hay, lo dice */
function paraVosHtml(cupos, id) {
  const elegidos = paraVos(cupos, id);
  return `<section class="hueso lu-paravos" id="luParaVos"><div class="ch"><h2>Para vos</h2><span class="sub">${
    elegidos.length ? pluralizar(elegidos.length, 'lugar', 'lugares') : ''
  }</span></div>${
    elegidos.length
      ? `<ul class="lu-lista">${elegidos.map((l) => filaDeLugarHtml(l, id)).join('')}</ul>`
      : '<p class="lu-nada">Por ahora no hay clases armadas con lugar en ese horario.</p>'
  }</section>`;
}
/* "Ver todas las clases con lugar": el botón y, si está abierto, la lista agrupada por día */
function todasHtml(cupos, id) {
  if (!cupos.length) return '';
  const boton = `<button type="button" class="ghost lu-todas-b" data-a="luTodas" aria-expanded="${verTodas}">${
    verTodas ? 'Ocultar las clases con lugar' : 'Ver todas las clases con lugar'
  }</button>`;
  if (!verTodas) return `<div class="lu-todas">${boton}</div>`;
  const dias = [...new Set(cupos.map((l) => l.fecha))].sort();
  const grupos = dias
    .map(
      (
        fecha
      ) => `<section class="card lu-dia"><div class="ch"><h3>${DIAS_LARGOS[diaDeSemana(parsearFecha(fecha))]}</h3><span
      class="sub">${escaparHtml(fechaConDia(fecha))}</span></div><ul class="lu-lista">${cupos
        .filter((l) => l.fecha === fecha)
        .map((l) => filaDeLugarHtml(l, id))
        .join('')}</ul></section>`
    )
    .join('');
  return `<div class="lu-todas">${boton}${grupos}</div>`;
}

/* ---------- Horarios vacíos ---------- */
/* una fila de hora libre: hora, sede, instructor, precio según cuántos van y "Pedir" */
function filaVaciaHtml(lugar, id) {
  const precio = precioPorPersona(lugar, cuantosVan),
    sede = sedePorId(lugar.sede)?.nombre || 'Cualquier sede',
    mensaje = mensajeDePedido(lugar, id, null) + (cuantosVan > 1 ? ` Seríamos ${cuantosVan}.` : '');
  return `<li class="lu-fila"><span class="lu-hh">${escaparHtml(lugar.h)}</span><span class="lu-info"><b>${escaparHtml(
    sede
  )}</b><small>Con ${escaparHtml(nombreDeInstructor(lugar.idInstructor))}${
    precio === null ? '' : `, ${formatearPrecio(precio)} por persona`
  }</small></span><span class="lu-acc">${pedirHtml(lugar, mensaje, 'Pedir')}</span></li>`;
}
/* la tarjeta "Horarios vacíos": las horas libres de franja, por día, con "¿Cuántos van?" */
function vaciosHtml(libres, id) {
  if (!libres.length) return '';
  const cuantos = [1, 2, 3, 4]
      .map(
        (n) =>
          `<button type="button" class="lu-pildora${n === cuantosVan ? ' on' : ''}" aria-pressed="${
            n === cuantosVan
          }" data-a="luCuantos" data-n="${n}">${n}</button>`
      )
      .join(''),
    dias = [...new Set(libres.map((l) => l.fecha))].sort();
  const grupos = dias
    .map((fecha) => {
      const delDia = libres.filter((l) => l.fecha === fecha),
        visibles = delDia.slice(0, MAXIMO_DE_VACIOS_POR_DIA),
        resto = delDia.length - visibles.length;
      return `<div class="lu-vdia"><h3>${DIAS_LARGOS[diaDeSemana(parsearFecha(fecha))]}<small>${escaparHtml(
        fechaConDia(fecha)
      )}</small></h3><ul class="lu-lista">${visibles.map((l) => filaVaciaHtml(l, id)).join('')}</ul>${
        resto > 0
          ? `<p class="sub">Hay ${pluralizar(resto, 'horario más', 'horarios más')}. Elegí un momento arriba para
          verlos.</p>`
          : ''
      }</div>`;
    })
    .join('');
  return `<section class="card lu-vacios" id="luVacios"><div class="ch"><h2>Horarios vacíos</h2></div><p
  class="sub">Solo para vos o para armar tu
  grupo, hasta 4 personas.</p><div class="lu-cuantos"><span class="k">¿Cuántos van?</span><div class="lu-pildoras"
  role="group"
  aria-label="¿Cuántos van?">${cuantos}</div></div>${grupos}</section>`;
}

/* ---------- La academia ---------- */
/* las sedes con su color */
function sedesHtml() {
  const sedes = listaSedes();
  if (!sedes.length) return '';
  return `<div class="ac-sec"><h3>Sedes</h3><ul class="ac-sedes">${sedes
    .map(
      (s) =>
        `<li><i class="cq" style="--c:${colorValido(colorDeSede(s.id))}"
        aria-hidden="true"></i>${escaparHtml(s.nombre)}</li>`
    )
    .join('')}</ul></div>`;
}
/* el precio por persona de cada sede y tramo, plegado; y la línea de la membresía. '' si no hay lista vigente. */
function preciosHtml() {
  const lista = listaDePrecios(mesDe(HOY));
  if (!lista) return '';
  const filas = [];
  for (const sede of listaSedes()) {
    const tramos = [...((lista.sedes || {})[sede.id] || [])].sort(
      (a, b) => horaAMinutos(a.desde) - horaAMinutos(b.desde)
    );
    for (const tramo of tramos) {
      const texto = textoPreciosDeTramo(tramo.p || []);
      if (texto)
        filas.push(
          `<li><b>${escaparHtml(sede.nombre)}, ${tramo.desde.replace(/^0/, '')}
          a ${tramo.hasta.replace(/^0/, '')}</b><span
          class="sub">${escaparHtml(texto)}</span></li>`
        );
    }
  }
  if (!filas.length) return '';
  const [uno, dos, tres] = (lista.desc || []).map((valor) => +valor || 0);
  const membresia =
    uno || dos || tres
      ? `<p class="sub">Membresía mensual: ${uno}% con 1 turno fijo por semana, ${dos}% con 2, ${tres}% con 3 o más.
      Se puede pasar a membresía hasta el día ${DIA_LIMITE_MEMBRESIA} de cada mes.</p>`
      : '';
  return `<details class="ac-sec prc"><summary><h3>Precio por persona</h3></summary><ul class="prl-list">${filas.join(
    ''
  )}</ul>${membresia}</details>`;
}
/* "Si no podés ir": la regla de hoy y la política de la academia */
const noPodesIrHtml = () =>
  `<div class="ac-sec"><h3>Si no podés ir</h3><p class="sub">${escaparHtml(
    textoReglaCancelacion(reglaCancelacion())
  )} para avisar sin cargo.</p><p class="ac-politica">${escaparHtml(textoPolitica())}</p><p class="sub">Si avisás a
  tiempo y tenés
  membresía, tenés ${DIAS_RECUPERACION} días para recuperar la clase.</p></div>`;
/* "Escribir a la academia": WhatsApp al instructor vinculado a la academia (si tiene teléfono) */
function escribirHtml() {
  const url = urlWhatsAppInstructor(estado.config.academiaInst, 'Hola, quiero consultar por las clases.');
  return url
    ? `<a class="wa" href="${escaparHtml(url)}" target="_blank" rel="noopener">Escribir a la academia</a>`
    : '';
}
/* el bloque "La academia" */
function academiaHtml() {
  return `<section class="card ac" id="luAcademia"><h2>La academia</h2><p class="sub">${escaparHtml(
    estado.config.academia || ''
  )}</p>${sedesHtml()}${preciosHtml()}${noPodesIrHtml()}${escribirHtml()}</section>`;
}

/* ---------- La pantalla ---------- */
/* la barra de aviso de una recuperación elegida: "Elegí una clase para tu recuperación. Vence el …" con Cancelar */
const avisoDeRecuperacionHtml = () =>
  estado.recuperacionElegida
    ? `<div class="lu-recuperacion" id="luRec" role="status"><span>${icono('info', 18)}</span><p>Elegí una clase para
    tu recuperación.
    Vence el ${escaparHtml(fechaConDia(estado.recuperacionElegida.vence))}.</p><button type="button" class="ghost"
    data-a="luRecNo">Cancelar</button></div>`
    : '';
/* arma la pantalla Lugares en #main */
export function dibujarLugares() {
  const encabezado = encabezadoPaginaHtml('Lugares', 'Clases con lugar y horarios vacíos de los próximos 7 días');
  if (!estado.datosListos) {
    $('#main').innerHTML = avisosHtml() + encabezado + cargandoHtml('lista');
    return;
  }
  const id = idAlumnoActual(),
    { cupos: todosLosCupos, libres: todosLosLibres } = lugaresDeLaSemana(id),
    cuando = leerCuando(),
    filtrar = (lista) => lista.filter((l) => pasaCuando(l.fecha, l.h, cuando)),
    cupos = filtrar(todosLosCupos),
    libres = filtrar(todosLosLibres);
  const columna =
    cupos.length || libres.length
      ? paraVosHtml(cupos, id) + vaciosHtml(libres, id) + todasHtml(cupos, id)
      : vacioHtml({
          icono: 'lugar',
          titulo: 'Sin lugares en ese horario',
          texto: 'No hay nada en ese horario en los próximos siete días. Probá con otro día o momento.'
        });
  $('#main').innerHTML =
    avisosHtml() +
    encabezado +
    avisoDeRecuperacionHtml() +
    `<div class="lu"><div class="lu-col">${cuandoHtml(
      [...todosLosCupos, ...todosLosLibres],
      cuando
    )}${columna}</div><div class="lu-col">${academiaHtml()}</div></div>`;
}

/* arma la pantalla La academia en #main (en celular es su propia sección; en compu va al lado de Lugares) */
export function dibujarAcademia() {
  const encabezado = encabezadoPaginaHtml('La academia', 'Sedes, precios y qué pasa si no podés ir');
  $('#main').innerHTML =
    avisosHtml() +
    encabezado +
    (estado.datosListos ? `<div class="lu lu-sola">${academiaHtml()}</div>` : cargandoHtml('lista'));
}

/* ---------- Botones de la pantalla ---------- */
/* elige un día ('' = cualquiera); tocar el que ya está elegido lo apaga */
export function elegirDiaLugares(boton) {
  const cuando = leerCuando(),
    dia = boton.dataset.d === '' ? '' : +boton.dataset.d;
  guardarCuando({ ...cuando, dia: cuando.dia === dia ? '' : dia });
  dibujarLugares();
}
/* elige un momento; tocar el que ya está elegido lo apaga */
export function elegirMomentoLugares(boton) {
  const cuando = leerCuando();
  guardarCuando({ ...cuando, momento: cuando.momento === boton.dataset.m ? '' : boton.dataset.m });
  dibujarLugares();
}
/* "¿Cuántos van?" (1 a 4) cambia el precio mostrado en los horarios vacíos */
export function elegirCuantosVan(boton) {
  cuantosVan = Math.min(4, Math.max(1, +boton.dataset.n || 1));
  dibujarLugares();
}
/* despliega o pliega la lista de todas las clases con lugar */
export function alternarTodasLasClases() {
  verTodas = !verTodas;
  dibujarLugares();
}
/* "No lo mandé": borra la marca de este navegador */
export function quitarPedido(boton) {
  marcaQuitar(CLAVE_PEDIDOS, boton.dataset.k);
  dibujarLugares();
}
/* "Cancelar" en el aviso de la recuperación */
export function cancelarRecuperacion() {
  estado.recuperacionElegida = null;
  dibujarLugares();
}
/* "Pedir lugar" abre WhatsApp (enlace común, no lo frena nadie) y acá se recuerda que ya se pidió. Se vuelve a dibujar
   un momento después, para no sacar el enlace de la página mientras el navegador lo abre. */
document.addEventListener('click', (e) => {
  const enlace = e.target.closest('a[data-lu="pedir"]');
  if (!enlace) return;
  marcaPoner(CLAVE_PEDIDOS, enlace.dataset.k);
  setTimeout(() => estado.pestana === 'disponibles' && $('#luCuando') && dibujarLugares(), 400);
});
