/* Piezas compartidas por varias pantallas (etapas 5a y 5b).
   Qué hay: HOY (la fecha de hoy), el cartel (mostrarAviso), nombres de instructores y alumnos (nombreDeInstructor,
   nombreCompleto, nombreDeAlumno, idAlumnoActual, separarNombre, resolverAlumnos),
   las iniciales y los datos del perfil (inicialesDe, perfilActual), la tarjeta de encabezado de cada sección
   (encabezadoSeccionHtml, 2.0 C1) y trozos de HTML que se repiten (encabezadoPaginaHtml, avisosHtml,
   botonesDeSemanaHtml, textoSemana,
   botonFaltaBloqueadoHtml, enlaceWhatsAppInstructor, enlaceWhatsAppAlumno, fichasDeFranjas, filtrosHtml).
   Usa: js/estado.js (estado), js/util.js, js/reglas.js, js/version.js e js/iconos.js. No importa ninguna pantalla (así
   no hay imports en círculo).
   Lo usan: index.html y js/vistas/*.js. */
import {
  $,
  escaparHtml,
  formatearFecha,
  sumarDias,
  diaDeSemana,
  DIAS_LARGOS,
  fechaCorta,
  normalizarTexto,
  opcionHtml,
  crearId
} from './util.js?v=1.5.0';
import { estado, almacenLocal } from './estado.js?v=1.5.0';
import {
  listaSedes,
  sedePorId,
  textoHoraFranja,
  esIdDeAlumno,
  listaCategorias,
  esStaff,
  esEditorInstructor,
  cupoDeClase
} from './reglas.js?v=1.5.0';
import { APP_VERSION } from './version.js?v=1.5.0';
import { icono } from './iconos.js?v=1.5.0';

export const HOY = formatearFecha(new Date());
/* nombre del instructor con ese id ('Instructor' si no se encuentra) */
export const nombreDeInstructor = id => estado.agendas[id]?.nombre || 'Instructor';
export const PALETA_SEDES = ['#97C459', '#85B7EB', '#F0997B', '#AFA9EC', '#5DCAA5', '#ED93B1', '#FAC775'];
/* color de una sede según su lugar en la lista de sedes */
export const colorDeSede = idSede => {
  const posicion = listaSedes().findIndex(x => x.id === idSede);
  return posicion < 0 ? '#B4B2A9' : PALETA_SEDES[posicion % PALETA_SEDES.length];
};
/* texto de una franja: '18:00–21:00 · Sede' */
export const textoFranja = franja =>
  `${textoHoraFranja(franja.desde)}–${textoHoraFranja(franja.hasta)}, ${
    sedePorId(franja.sede)?.nombre || 'Cualquier sede'
  }`;
/* las franjas de un día como fichas de color (botones si se pueden editar, texto si no) */
export function fichasDeFranjas(frs, dia, editable) {
  return (frs || [])
    .map((z, i) => ({ z, i }))
    .filter(x => +x.z.dia === dia)
    .sort((a, b) => a.z.desde - b.z.desde)
    .map(({ z, i }) =>
      editable
        ? `<button type="button" class="frc" style="--c:${colorDeSede(z.sede)}" data-a="frEdit" data-i="${i}"
        aria-label="Editar franja ${escaparHtml(textoFranja(z))}">${escaparHtml(textoFranja(z))}</button>`
        : `<span class="frc" style="--c:${colorDeSede(z.sede)}">${escaparHtml(textoFranja(z))}</span>`
    )
    .join('');
}
/* alumnos: nombre y apellido por separado; las fichas viejas pueden tener todo en "nombre" */
export const nombreCompleto = alumno =>
  [alumno?.nombre, alumno?.apellido]
    .map(x => String(x || '').trim())
    .filter(Boolean)
    .join(' ');
/* texto para ordenar alumnos: apellido primero, sin tildes ni mayúsculas */
const claveDeOrden = alumno =>
  normalizarTexto(alumno?.apellido ? alumno.apellido + ' ' + alumno.nombre : alumno?.nombre);
/* compara dos alumnos por apellido y nombre (para usar con sort) */
export const compararAlumnos = (alumnoA, alumnoB) => claveDeOrden(alumnoA).localeCompare(claveDeOrden(alumnoB), 'es');
/* nombre completo del alumno con ese id ('Alumno' si la ficha no está) */
export const nombreDeAlumno = idAlumno =>
  nombreCompleto(estado.alumnos[idAlumno]) ||
  nombreCompleto(estado.alumnosPublicos[idAlumno]) ||
  (esIdDeAlumno(idAlumno) ? 'Alumno' : String(idAlumno));
/* id del alumno que usa la app (null si no eligió o es 'nuevo') */
export const idAlumnoActual = () =>
  estado.alumnoActual && estado.alumnoActual !== 'nuevo' ? estado.alumnoActual : null;
/* muestra el cartelito de abajo con un texto y, opcional, un botón (texto + función) */
export function mostrarAviso(texto, btn, accion) {
  const cartel = $('#toast');
  cartel.textContent = texto;
  cartel.classList.toggle('act', !!btn);
  if (btn) {
    const boton = document.createElement('button');
    boton.type = 'button';
    boton.className = 'tb';
    boton.textContent = btn;
    boton.onclick = () => {
      clearTimeout(mostrarAviso.t);
      cartel.classList.remove('on', 'act');
      accion();
    };
    cartel.append(boton);
  }
  cartel.classList.add('on');
  clearTimeout(mostrarAviso.t);
  mostrarAviso.t = setTimeout(() => cartel.classList.remove('on', 'act'), btn ? 6000 : 3500);
}
/* botones ‹ › Hoy para pasar de semana */
export function botonesDeSemanaHtml() {
  return `<button class="ic" data-a="prev" aria-label="Semana anterior">‹</button><button class="ic" data-a="next"
  aria-label="Semana siguiente">›</button><button class="ghost" data-a="hoy">Hoy</button>`;
}
/* rango de la semana que se ve: '1 dic – 7 dic' */
export const textoSemana = () => `${fechaCorta(estado.lunesSemana)} – ${fechaCorta(sumarDias(estado.lunesSemana, 6))}`;
/* ---------- Encabezado de cada sección y datos del perfil (Navegación 2.0, C1) ---------- */
/* clave de localStorage donde se guarda la última versión de Novedades que el equipo abrió */
export const CLAVE_NOVEDADES_VISTAS = 'padelGen.novedadesVistas';
/* los tres puntitos (⋯) del botón "Más opciones" */
export const PUNTOS_SVG =
  '<svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">' +
  '<circle cx="5" cy="12" r="1.9"/><circle cx="12" cy="12" r="1.9"/><circle cx="19" cy="12" r="1.9"/></svg>';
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
/* 'Viernes 25 de diciembre' (la fecha de hoy, para el gris de arriba del título) */
export const fechaDeHoyLarga = () => {
  const hoy = new Date();
  return `${DIAS_LARGOS[diaDeSemana(hoy)]} ${hoy.getDate()} de ${MESES_LARGOS[hoy.getMonth()]}`;
};
/* iniciales para el avatar y el logo: 'Pablo Ortiz' → 'PO', 'CM Centro de Entrenamiento' → 'CM', 'Pádel' → 'PÁ'.
   Si la primera palabra es una sigla (2 o 3 mayúsculas) alcanza con ella; si no, la inicial de las dos primeras
   palabras que empiezan con mayúscula; si hay una sola, sus dos primeras letras. Sin texto devuelve ''. */
export function inicialesDe(texto) {
  const palabras = String(texto || '')
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (!palabras.length) return '';
  if (/^[A-ZÁÉÍÓÚÑ]{2,3}$/.test(palabras[0])) return palabras[0].slice(0, 2);
  const conMayuscula = palabras.filter(x => /^[A-ZÁÉÍÓÚÑ]/.test(x));
  const elegidas = conMayuscula.length ? conMayuscula : palabras;
  const letras = elegidas.length >= 2 ? elegidas[0][0] + elegidas[1][0] : elegidas[0].slice(0, 2);
  return letras.toUpperCase();
}
/* ¿hay Novedades que el equipo todavía no abrió? (puntito lima sobre el avatar) */
export const hayNovedadesSinVer = () => esStaff() && almacenLocal.get(CLAVE_NOVEDADES_VISTAS) !== APP_VERSION;
/* quién es la persona que usa la app, para el avatar y el menú del perfil.
   Devuelve { tipo: 'equipo' | 'alumno' | 'visita', nombre, nombrePila, rol, telefono, iniciales, correo } */
export function perfilActual() {
  if (esStaff()) {
    const agenda = estado.agendas[estado.miIdInstructor],
      deCorreo = String(estado.correo || '').split('@')[0],
      nombre = agenda?.nombre || estado.correo || 'Equipo';
    return {
      tipo: 'equipo',
      nombre,
      nombrePila: String(agenda?.nombre || deCorreo || 'equipo').split(/\s+/)[0],
      rol: estado.rol === 'admin' ? 'Editor' : 'Instructor',
      telefono: agenda?.telefono || '',
      iniciales: inicialesDe(agenda?.nombre) || String(deCorreo).slice(0, 2).toUpperCase(),
      correo: estado.correo || '',
      dual: esEditorInstructor()
    };
  }
  const id = idAlumnoActual();
  if (id && estado.alumnosPublicos[id]) {
    const nombre = nombreDeAlumno(id);
    return {
      tipo: 'alumno',
      nombre,
      nombrePila: nombre.split(' ')[0],
      rol: '',
      telefono: '',
      iniciales: inicialesDe(nombre),
      correo: estado.correo || ''
    };
  }
  return {
    tipo: 'visita',
    nombre: '',
    nombrePila: '',
    rol: '',
    telefono: '',
    iniciales: '',
    correo: estado.correo || ''
  };
}
/* lo que va dentro del avatar: las iniciales o, si no hay (visita o alumno sin nombre), un ícono de persona */
export const contenidoDeAvatar = (perfil, tam = 20) =>
  perfil.iniciales ? escaparHtml(perfil.iniciales) : icono(perfil.tipo === 'visita' ? 'instructor' : 'alumnos', tam);
/* los dos botones redondos de arriba a la derecha del encabezado (solo en el celular; en la compu van en la barra):
   las iniciales abren el menú del perfil y los tres puntos el de "Más opciones" (solo el equipo). Los abre
   js/navegacion.js */
const botonesDeEncabezadoHtml = () => {
  const perfil = perfilActual(),
    contenido = contenidoDeAvatar(perfil),
    punto = hayNovedadesSinVer() ? '<i class="dot" aria-label="Hay novedades"></i>' : '';
  return `<div class="enc-botones"><button type="button" class="avatar enc-perfil" data-menu="perfil"
  aria-haspopup="menu" aria-expanded="false" aria-label="Mi perfil">${contenido}${punto}</button>${
    esStaff()
      ? `<button type="button" class="redondo" data-menu="mas" aria-haspopup="menu" aria-expanded="false"
  aria-label="Más opciones">${PUNTOS_SVG}</button>`
      : ''
  }</div>`;
};
/* las dos pestañas de Calendario para el equipo: Semana y Lugares libres (la barra marca Calendario en las dos) */
const pestanasDeCalendarioHtml = () =>
  esStaff() && (estado.pestana === 'semana' || estado.pestana === 'disponibles')
    ? `<nav class="tabs calendario-tabs" aria-label="Calendario">${[
        ['semana', 'Semana'],
        ['disponibles', 'Lugares libres']
      ]
        .map(
          ([clave, texto]) =>
            `<a href="#${clave}" data-sub="${clave}"${
              estado.pestana === clave ? ' class="on" aria-current="page"' : ''
            }>${texto}</a>`
        )
        .join('')}</nav>`
    : '';
/* tarjeta de encabezado de cada sección (ficha 4.3): la fecha de hoy en gris, el título grande y, en el celular, los
   botones de perfil y ⋯. Debajo, en el equipo, las pestañas Semana / Lugares libres. Inicio le suma cosas en la
   misma fila (enLaFila) y debajo del título (abajo) para fusionar ahí la próxima clase y los números; Calendario cambia
   el gris de arriba por el mes (etiqueta). */
export const encabezadoSeccionHtml = (titulo, { enLaFila = '', abajo = '', clase = '', etiqueta = '' } = {}) =>
  `<div class="enc${clase ? ' ' + clase : ''}"><div class="enc-fila"><div class="enc-textos"><p
  class="enc-fecha">${etiqueta || fechaDeHoyLarga()}</p><h1>${titulo}</h1></div>${
    enLaFila + botonesDeEncabezadoHtml()
  }</div>${abajo}</div>${pestanasDeCalendarioHtml()}`;
/* las otras cifras de Cobros (Cobrado y Membresías; Total y Pagado; Facturado, Cancha…). En la compu se ven siempre, al
   costado; en el celular van en un desplegable debajo del total, para que la lista quede cerca. Si se abrió, sigue
   abierto al cambiar de pestaña o de mes. */
const pantallaAncha = matchMedia('(min-width: 900px)');
let numerosAbiertos = false;
/* el desplegable de esas cifras: recibe el HTML de las tarjetas */
export const masNumerosHtml = contenido =>
  `<details class="cob-info"${pantallaAncha.matches || numerosAbiertos ? ' open' : ''}><summary>Más números del
  mes${icono('siguiente', 18)}</summary><div class="cob-lados">${contenido}</div></details>`;
/* recuerda si se abrió en el celular ('toggle' no sube por la página: se escucha en la bajada) */
document.addEventListener(
  'toggle',
  e => {
    if (e.target.matches?.('.cob-info') && !pantallaAncha.matches) numerosAbiertos = e.target.open;
  },
  true
);
/* al pasar de celular a compu (o girar una tablet) se abre o vuelve a como estaba */
pantallaAncha.addEventListener('change', () => {
  const numeros = document.querySelector('.cob-info');
  if (numeros) numeros.open = pantallaAncha.matches || numerosAbiertos;
});
/* la línea que explica una pestaña de Cobros, debajo de la tarjeta de arriba */
export const subtituloDeCobrosHtml = texto => `<div class="page-h"><div><p class="sub">${texto}</p></div></div>`;
/* encabezado de cada pantalla: la tarjeta de título (encabezadoSeccionHtml) y debajo, como siempre, el subtítulo y los
   botones opcionales de esa pantalla */
export const encabezadoPaginaHtml = (titulo, sub, acts) =>
  encabezadoSeccionHtml(titulo) +
  (sub || acts
    ? `<div class="page-h"><div>${sub ? `<p class="sub">${sub}</p>` : ''}</div>${
        acts
          ? `<div
  class="acts">${acts}</div>`
          : ''
      }</div>`
    : '');
/* avisos de arriba de la pantalla: falta configurar Firebase o un error de datos */
export function avisosHtml() {
  let html = '';
  if (estado.faltaConfigurar)
    html += `<p class="note">Falta configurar Firebase: completá <b>config.js</b> siguiendo la guía LEEME.md.</p>`;
  if (estado.aviso) html += `<p class="note">${escaparHtml(estado.aviso)}</p>`;
  return html;
}
/* nombre de la sede de un turno ('' si no tiene) */
export const nombreDeSedeDeClase = clase => sedePorId(clase.sede)?.nombre || '';
/* botón 'Avisar que falto' tachado, para cuando ya pasó el plazo (al tocarlo explica por qué) */
export const botonFaltaBloqueadoHtml = (cls, fechaTexto, hora, idInstructor) =>
  `<button type="button" class="${cls} off" data-a="porque" data-i="${escaparHtml(idInstructor)}" data-d="${fechaTexto}"
  data-h="${escaparHtml(hora)}" title="¿Por qué ya no puedo cancelar?">Avisar que falto</button>`;
/* dirección wa.me al WhatsApp del instructor con un mensaje ya escrito ('' si no tiene teléfono) */
export const urlWhatsAppInstructor = (idInstructor, msg) => {
  const tel = String(estado.agendas[idInstructor]?.telefono || '').replace(/\D/g, '');
  return tel.length >= 8 ? `https://wa.me/${tel}?text=${encodeURIComponent(msg)}` : '';
};
/* enlace de WhatsApp al instructor con un mensaje ya escrito ('' si no tiene teléfono) */
export const enlaceWhatsAppInstructor = (idInstructor, msg, label) => {
  const url = urlWhatsAppInstructor(idInstructor, msg);
  return url
    ? `<a class="wa" href="${escaparHtml(url)}" target="_blank"
    rel="noopener">${label}</a>`
    : '';
};
/* turnos fijos de un alumno vigentes en esa fecha, de todos los instructores: [{ dia, hora }] ordenados por día y
   hora. Sirve para distinguir alumnos en la búsqueda de la bienvenida (la agenda pública trae los ids de los fijos). */
export function turnosFijosDeAlumno(idAlumno, fecha = HOY) {
  const turnos = [];
  for (const agenda of Object.values(estado.agendas))
    for (const clase of Object.values(agenda.clases || {})) {
      if (clase.tipo === 'esp') continue;
      const fijos = (agenda._pub ? clase.ids : clase.alumnos) || [];
      if (!fijos.includes(idAlumno)) continue;
      if ((clase.desde && clase.desde > fecha) || (clase.hasta && clase.hasta < fecha)) continue;
      turnos.push({ dia: +clase.dia, hora: String(clase.hora || '') });
    }
  return turnos.sort((a, b) => a.dia - b.dia || a.hora.localeCompare(b.hora));
}
/* los días de una lista de turnos en palabras: 'Lunes, miércoles y sábado' (sin turnos: 'Sin turno fijo').
   Con conHora, el primer día lleva la hora de su primer turno: 'Martes 18:00, jueves y sábado'. */
export function textoDiasDeTurnos(turnos, conHora = false) {
  const dias = [...new Set(turnos.map(t => t.dia))];
  if (!dias.length) return 'Sin turno fijo';
  const nombres = dias.map((d, i) => {
    const nombre = i ? DIAS_LARGOS[d].toLowerCase() : DIAS_LARGOS[d];
    return conHora && i === 0 ? `${nombre} ${turnos[0].hora}` : nombre;
  });
  return nombres.length === 1 ? nombres[0] : nombres.slice(0, -1).join(', ') + ' y ' + nombres[nombres.length - 1];
}
/* instructores como [id, datos], ordenados por nombre */
export const listaInstructores = () =>
  Object.entries(estado.agendas).sort((a, b) => String(a[1].nombre || '').localeCompare(String(b[1].nombre || '')));
/* qué campo de estado.filtros corresponde a cada valor de data-f / data-fx / data-fadd (esos valores del HTML no
   cambian) */
export const CAMPO_DE_FILTRO = {
  sede: 'sede',
  inst: 'instructor',
  cat: 'categoria',
  rama: 'juegaEn',
  estilo: 'objetivo'
};
/* la barra de filtros (sede, instructor, categoría, juega en, objetivo) con el menú '+ Filtro' */
export function filtrosHtml({ sinSede = false } = {}) {
  /* cada filtro se muestra como ficha si se agregó con "+ Filtro" o si tiene un valor elegido */
  const defs = [
    [
      'sede',
      'Sede',
      opcionHtml('', 'Todas', estado.filtros.sede) +
        listaSedes()
          .map(s => opcionHtml(s.id, s.nombre, estado.filtros.sede))
          .join('')
    ],
    [
      'inst',
      'Instructor',
      opcionHtml('', 'Todos', estado.filtros.instructor) +
        listaInstructores()
          .map(([id, a]) => opcionHtml(id, a.nombre || 'Instructor', estado.filtros.instructor))
          .join('')
    ],
    [
      'cat',
      'Categoría',
      opcionHtml('', 'Todas', estado.filtros.categoria) +
        listaCategorias()
          .map(c => opcionHtml(c.id, c.nombre, estado.filtros.categoria))
          .join('')
    ],
    [
      'rama',
      'Juega en',
      opcionHtml('', 'Todas', estado.filtros.juegaEn) +
        opcionHtml('c', 'Caballeros', estado.filtros.juegaEn) +
        opcionHtml('d', 'Damas', estado.filtros.juegaEn)
    ],
    [
      'estilo',
      'Objetivo',
      opcionHtml('', 'Todas', estado.filtros.objetivo) +
        opcionHtml('comp', 'Competitivo', estado.filtros.objetivo) +
        opcionHtml('recr', 'Recreativo', estado.filtros.objetivo)
    ]
  ];
  const vis = definicion =>
    estado.filtrosVisibles.has(definicion[0]) || !!estado.filtros[CAMPO_DE_FILTRO[definicion[0]]];
  const chips = defs
    .filter(definicion => !(sinSede && definicion[0] === 'sede'))
    .filter(vis)
    .map(
      ([k, l, o]) =>
        `<span class="fchip${estado.filtros[CAMPO_DE_FILTRO[k]] ? ' on' : ''}"><label>${l}:<select
        data-f="${k}">${o}</select></label><button
        type="button" class="fx" data-fx="${k}" aria-label="Quitar filtro ${l}">✕</button></span>`
    )
    .join('');
  const rest = defs.filter(d => !vis(d) && !(sinSede && d[0] === 'sede'));
  return (
    chips +
    (rest.length
      ? `<div class="fadd"><button type="button" class="ghost" data-fm aria-expanded="false"
      aria-haspopup="true">+ Filtro</button><div class="fmenu" hidden>${rest
        .map(
          ([k, l]) => `<button type="button"
      data-fadd="${k}">${l}</button>`
        )
        .join('')}</div></div>`
      : '')
  );
}
/* separa un nombre completo: la última palabra es el apellido */
export const separarNombre = texto => {
  const palabras = String(texto || '')
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  return palabras.length < 2
    ? { nombre: palabras.join(' '), apellido: '' }
    : { nombre: palabras.slice(0, -1).join(' '), apellido: palabras[palabras.length - 1] };
};
/* busca alumnos por nombre y crea las fichas que falten */
export function resolverAlumnos(catId) {
  const pool = new Map(Object.entries(estado.alumnos).map(([id, a]) => [normalizarTexto(nombreCompleto(a)), id])),
    creates = [];
  const get = nombre => {
    if (esIdDeAlumno(nombre) && estado.alumnos[nombre]) return nombre;
    const clave = normalizarTexto(nombre);
    if (!clave) return null;
    if (pool.has(clave)) return pool.get(clave);
    const id = crearId('a-');
    pool.set(clave, id);
    creates.push([id, { ...separarNombre(nombre), cat: catId || '', genero: '', obj: '' }]);
    return id;
  };
  return { get, creates };
}

/* WhatsApp de un alumno (solo staff): número de Argentina sin 0 ni 15 → se agrega 549 */
export const numeroWhatsApp = texto => {
  let digitos = String(texto || '').replace(/\D/g, '');
  if (digitos.length === 11 && digitos[0] === '0') digitos = digitos.slice(1);
  if (digitos.length === 10) digitos = '549' + digitos;
  else if (digitos.length === 12 && digitos.startsWith('54')) digitos = '549' + digitos.slice(2);
  return digitos.length >= 8 ? digitos : '';
};
export const ICONO_WHATSAPP =
  '<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path fill="currentColor" d="M12 2a10 10 0 0 ' +
  '0-8.6 15.1L2 22l5-1.3A10 10 0 1 0 12 2Zm0 18.2c-1.5 0-3-.4-4.2-1.2l-.3-.2-3 .8.8-2.9-.2-.3A8.2 8.2 0 1 1 12 ' +
  '20.2Zm4.5-6.1c-.2-.1-1.5-.7-1.7-.8-.2-.1-.4-.1-.6.1l-.8 1c-.1.2-.3.2-.5.1a6.7 6.7 0 0 ' +
  '1-3.3-2.9c-.3-.4.2-.4.7-1.3.1-.2 0-.3 0-.4l-.8-1.8c-.2-.5-.4-.4-.6-.4h-.5a1 1 0 0 0-.7.3 3 3 0 0 0-.9 2.2 5.2 5.2 ' +
  '0 ' +
  '0 0 1.1 2.7 11.8 11.8 0 0 0 4.5 4c1.7.7 2.3.8 3.2.6.5-.1 1.5-.6 ' +
  '1.7-1.2.2-.6.2-1.1.2-1.2-.1-.1-.3-.2-.5-.3Z"/></svg>';
/* enlace de WhatsApp al alumno ('' si no tiene teléfono cargado) */
export const enlaceWhatsAppAlumno = (id, cls, label) => {
  const alumno = estado.alumnos[id],
    tel = numeroWhatsApp(alumno?.telefono);
  if (!tel) return '';
  const msg = `Hola ${String(alumno.nombre || '').trim()}, `,
    titulo = `WhatsApp a ${nombreCompleto(alumno)}`;
  return `<a class="${cls}" href="https://wa.me/${tel}?text=${escaparHtml(encodeURIComponent(msg))}" target="_blank"
  rel="noopener" aria-label="${escaparHtml(titulo)}" title="${escaparHtml(titulo)}">${label || ICONO_WHATSAPP}</a>`;
};

/* Estado de un turno en una fecha (2.0, C5). Solo lee: cuenta los que vienen (fijos que no faltan, esporádicos y
   reemplazos) contra el cupo de ese turno.
   Devuelve { clave, texto, clase }: clave 'llena' | 'confirmada' | 'lugar' | 'vacia' | 'cancelada';
   clase es la píldora de C0 (.estado ok | aviso | error | info).
   Llena = no quedan lugares; Confirmada = 3 o más que vienen y queda lugar; Con lugar = el resto. Sin nadie, el equipo
   ve "Sin alumnos" y el alumno ve "Con lugar". */
export function estadoDelTurno(ocurrencia) {
  if (ocurrencia.cancelada) return { clave: 'cancelada', texto: 'Cancelada', clase: 'info' };
  const vienen = ocurrencia.cantidad,
    cupo = cupoDeClase(ocurrencia.clase);
  if (vienen === 0 && esStaff()) return { clave: 'vacia', texto: 'Sin alumnos', clase: 'info' };
  if (vienen > 0 && vienen >= cupo) return { clave: 'llena', texto: 'Llena', clase: 'error' };
  if (vienen >= 3) return { clave: 'confirmada', texto: 'Confirmada', clase: 'ok' };
  return { clave: 'lugar', texto: 'Con lugar', clase: 'aviso' };
}
