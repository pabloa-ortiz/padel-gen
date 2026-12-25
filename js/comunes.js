/* Piezas compartidas por varias pantallas (etapas 5a y 5b).
   Qué hay: HOY (la fecha de hoy), el cartel (mostrarAviso), nombres de instructores y alumnos (nombreDeInstructor,
   nombreCompleto, nombreDeAlumno, idAlumnoActual, separarNombre, resolverAlumnos),
   y trozos de HTML que se repiten (encabezadoPaginaHtml, avisosHtml, botonesDeSemanaHtml, textoSemana,
   botonFaltaBloqueadoHtml, enlaceWhatsAppInstructor, enlaceWhatsAppAlumno, fichasDeFranjas, filtrosHtml).
   Usa: js/estado.js (estado), js/util.js y js/reglas.js. No importa ninguna pantalla (así no hay imports en círculo).
   Lo usan: index.html y js/vistas/*.js. */
import {
  $,
  escaparHtml,
  formatearFecha,
  sumarDias,
  fechaCorta,
  normalizarTexto,
  opcionHtml,
  crearId
} from './util.js?v=1.5.0';
import { estado } from './estado.js?v=1.5.0';
import { listaSedes, sedePorId, textoHoraFranja, esIdDeAlumno, listaCategorias } from './reglas.js?v=1.5.0';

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
  `${textoHoraFranja(franja.desde)}–${textoHoraFranja(franja.hasta)} · ${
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
/* encabezado de cada pantalla: título, subtítulo opcional y botones opcionales */
export const encabezadoPaginaHtml = (titulo, sub, acts) =>
  `<div class="page-h"><div><h1>${titulo}</h1>${sub ? `<p class="sub">${sub}</p>` : ''}</div>${
    acts
      ? `<div
  class="acts">${acts}</div>`
      : ''
  }</div>`;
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
/* enlace de WhatsApp al instructor con un mensaje ya escrito ('' si no tiene teléfono) */
export const enlaceWhatsAppInstructor = (idInstructor, msg, label) => {
  const tel = String(estado.agendas[idInstructor]?.telefono || '').replace(/\D/g, '');
  return tel.length >= 8
    ? `<a class="wa" href="https://wa.me/${tel}?text=${escaparHtml(encodeURIComponent(msg))}" target="_blank"
    rel="noopener">${label}</a>`
    : '';
};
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
export function filtrosHtml() {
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
    .filter(vis)
    .map(
      ([k, l, o]) =>
        `<span class="fchip${estado.filtros[CAMPO_DE_FILTRO[k]] ? ' on' : ''}"><label>${l}:<select
        data-f="${k}">${o}</select></label><button
        type="button" class="fx" data-fx="${k}" aria-label="Quitar filtro ${l}">✕</button></span>`
    )
    .join('');
  const rest = defs.filter(d => !vis(d));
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
