/* ============================================================================
   js/vistas/ficha-alumno.js — la ficha de un alumno (Padel Gen 2.0, C4, ficha 5.4 del lienzo).

   Qué hace: arma el HTML de la ficha que se abre al tocar un alumno en Alumnos. En el celular ocupa la pantalla entera
   (con "Volver"); en la compu queda a la derecha de la lista. Muestra: datos (categoría, objetivo, género, teléfono con
   WhatsApp y forma de pago), la próxima clase (la única tarjeta hueso de la pantalla), sus turnos, la asistencia del
   mes, las recuperaciones, los pagos (solo de los alumnos que el usuario ve en Cobros) y la categoría con "Cambiar".
   Qué exporta: dibujarFichaAlumno (la ficha), asistenciaDelMes (cuenta de solo lectura: vino / avisó a tiempo / tarde /
   sin aviso del mes en curso), proximaClaseDe (la próxima clase a la que va), pagosDeAlumno (lo que debe, según
   js/cobros.js), pagoFichaHtml, membresiaEnCurso y turnosDeAlumno (los turnos fijos con su instructor).
   Usa: js/estado.js, js/util.js, js/reglas.js (clases, faltas, recuperaciones, membresía), js/cobros.js (cobrosDelMes,
   solo para leer), js/iconos.js y js/comunes.js (nombres, WhatsApp).
   Lo llama: js/vistas/alumnos.js (la reexporta como dibujarFichaAlumno). No escribe nada en Firebase.

   ¿Dónde cambio…? (ver también notas/ARQUITECTURA.md, "Alumnos (2.0)")
     una sección de la ficha ..................... dibujarFichaAlumno() (cada una es una función que empieza con "sec")
     la cuenta de la asistencia .................. asistenciaDelMes()
     qué se considera "próxima clase" ............ proximaClaseDe()
     quién ve los pagos .......................... pagosDeAlumno()
     el diseño (medidas, colores) ................ la sección "Alumnos" de css/estilos.css (clases alu-)
   ============================================================================ */
import {
  escaparHtml,
  DIAS_CORTOS,
  DIAS_LARGOS,
  formatearFecha,
  parsearFecha,
  sumarDias,
  diaDeSemana,
  fechaLarga,
  fechaDiaMes,
  nombreDeMes,
  pluralizar,
  formatearPrecio,
  colorValido
} from '../util.js?v=2.3.0';
import { estado } from '../estado.js?v=2.3.0';
import {
  categoriaPorId,
  GENEROS,
  OBJETIVOS,
  clasesDelDia,
  puedeEditar,
  mesDe,
  membresiaVigente,
  turnosFijosPorSemana,
  descuentoMembresia,
  recuperacionesDe,
  faltaDeAlumno,
  paseDe,
  tipoDeFalta,
  horaAMinutos,
  DURACION_MIN,
  DIAS_RECUPERACION,
  esSemanal
} from '../reglas.js?v=2.3.0';
import { cobrosDelMes } from '../cobros.js?v=2.3.0';
import { icono } from '../iconos.js?v=2.3.0';
import {
  HOY,
  nombreCompleto,
  nombreDeSedeDeClase,
  nombreDeInstructor,
  nombreDeAlumno,
  enlaceWhatsAppAlumno,
  inicialesDe,
  listaInstructores
} from '../comunes.js?v=2.3.0';

/* la membresía en curso de un alumno: su último período si todavía no terminó (abierto, o cerrado con fecha de hoy en
   adelante); null si no hay */
export const membresiaEnCurso = alumno => {
  const periodos = Array.isArray(alumno?.membresias) ? alumno.membresias : [],
    ultimo = periodos[periodos.length - 1];
  return ultimo && (!ultimo.hasta || ultimo.hasta >= HOY) ? ultimo : null;
};
/* línea de pago de la ficha: "Membresía desde dic 2026 · 2 turnos fijos por semana → 15%" o "Paga por clase", más el
   historial de períodos ya cerrados */
export function pagoFichaHtml(id, alumno) {
  const vigente = membresiaVigente(alumno, HOY),
    enCurso = membresiaEnCurso(alumno),
    turnos = turnosFijosPorSemana(id),
    descuento = descuentoMembresia(turnos, HOY),
    cerrados = (alumno.membresias || []).filter(periodo => periodo.hasta && periodo.hasta < HOY);
  const linea = vigente
    ? `Membresía desde ${nombreDeMes(mesDe(vigente.desde))}${
        vigente.hasta ? ', hasta ' + nombreDeMes(mesDe(vigente.hasta)) : ''
      }, ${pluralizar(turnos, 'turno fijo', 'turnos fijos')} por semana → ${
        descuento ? descuento + '%' : 'sin descuento'
      }`
    : enCurso
      ? `Membresía desde ${nombreDeMes(mesDe(enCurso.desde))} (todavía no empezó)`
      : 'Paga por clase';
  return `<p class="sub pago">${escaparHtml(linea)}</p>${
    cerrados.length
      ? `<p class="sub pago">Historial: ${cerrados
          .map(periodo => nombreDeMes(mesDe(periodo.desde)) + ' – ' + nombreDeMes(mesDe(periodo.hasta)))
          .join(', ')}</p>`
      : ''
  }`;
}
/* los turnos fijos vigentes de un alumno, de todos los instructores: [{ idInstructor, clase }] ordenados por día y hora
   (en las agendas de otros instructores se leen los ids públicos) */
export function turnosDeAlumno(id, hoy = HOY) {
  const turnos = [];
  for (const [idInstructor, agenda] of Object.entries(estado.agendas))
    for (const [idClase, clase] of Object.entries(agenda.clases || {})) {
      if (!esSemanal(clase)) continue;
      if (!((agenda._pub ? clase.ids : clase.alumnos) || []).includes(id)) continue;
      if (clase.hasta && clase.hasta < hoy) continue;
      turnos.push({ idInstructor, idClase, clase });
    }
  return turnos.sort((a, b) => a.clase.dia - b.clase.dia || String(a.clase.hora).localeCompare(String(b.clase.hora)));
}
/* minutos que pasaron hoy desde las 00:00 (para saber si una clase de hoy ya terminó) */
const minutosDeAhora = () => new Date().getHours() * 60 + new Date().getMinutes();
/* la próxima clase a la que va el alumno (no cancelada, sin contar las que faltará): una ocurrencia de clasesDelDia, o
   null si no tiene ninguna en las próximas 4 semanas */
export function proximaClaseDe(id, hoy = HOY) {
  for (let i = 0; i <= 28; i++) {
    const fecha = formatearFecha(sumarDias(parsearFecha(hoy), i)),
      ocurrencias = clasesDelDia(fecha)
        .filter(ocurrencia => !ocurrencia.cancelada && ocurrencia.alumnosQueVan.includes(id))
        .filter(ocurrencia => i > 0 || horaAMinutos(ocurrencia.hora) + DURACION_MIN > minutosDeAhora())
        .sort((a, b) => String(a.hora).localeCompare(String(b.hora)));
    if (ocurrencias[0]) return ocurrencias[0];
  }
  return null;
}
/* la asistencia del mes en curso: { vino, aTiempo, tarde, sin, total, porcentaje }. Cuenta las clases ya terminadas
   del mes (no canceladas) en las que el alumno figuraba: si estuvo, "vino"; si faltó, según el aviso de esa falta
   (a tiempo, tarde o sin aviso). porcentaje = vino sobre el total (null si todavía no tuvo clases). */
export function asistenciaDelMes(id, hoy = HOY) {
  const cuenta = { vino: 0, aTiempo: 0, tarde: 0, sin: 0 },
    mes = mesDe(hoy);
  for (let dia = 1; dia <= +hoy.slice(8); dia++) {
    const fecha = mes + '-' + String(dia).padStart(2, '0');
    for (const ocurrencia of clasesDelDia(fecha)) {
      const sinTerminar = fecha === hoy && horaAMinutos(ocurrencia.hora) + DURACION_MIN > minutosDeAhora();
      if (ocurrencia.cancelada || sinTerminar) continue;
      if (ocurrencia.alumnosQueVan.includes(id)) cuenta.vino++;
      else if (faltaDeAlumno(ocurrencia, id)) {
        const tipo = tipoDeFalta(ocurrencia, id) || ocurrencia.faltaExtra[id] || 'ok';
        cuenta[tipo === 'tarde' ? 'tarde' : tipo === 'sin' ? 'sin' : 'aTiempo']++;
      }
    }
  }
  const total = cuenta.vino + cuenta.aTiempo + cuenta.tarde + cuenta.sin;
  return { ...cuenta, total, porcentaje: total ? Math.round((cuenta.vino / total) * 100) : null };
}
/* los instructores cuyos cobros ve el usuario (el propio, o todos si es Editor): los mismos que en Cobros */
const instructoresQueVe = () =>
  estado.rol === 'inst'
    ? [estado.miIdInstructor].filter(id => estado.agendas[id])
    : listaInstructores().map(([id]) => id);
/* lo que el alumno debe este mes y de antes según Cobros, solo con los instructores que el usuario ve:
   { filas: [{ idInstructor, debe }], total } ; filas vacía si el usuario no lo ve en Cobros */
export function pagosDeAlumno(id, hoy = HOY) {
  const filas = [];
  for (const idInstructor of instructoresQueVe()) {
    const fila = cobrosDelMes(mesDe(hoy), idInstructor, hoy).find(f => f.idAlumno === id);
    if (fila) filas.push({ idInstructor, debe: Math.round((fila.debe || 0) + (fila.deudaAnterior || 0)) });
  }
  return { filas, total: filas.reduce((suma, fila) => suma + fila.debe, 0) };
}
/* "Hoy", "Mañana" o el día de la semana con la fecha: 'Jueves 3/12' */
const diaConFecha = fechaTexto =>
  fechaTexto === HOY
    ? 'Hoy'
    : fechaTexto === formatearFecha(sumarDias(parsearFecha(HOY), 1))
      ? 'Mañana'
      : DIAS_LARGOS[diaDeSemana(parsearFecha(fechaTexto))] + ' ' + fechaDiaMes(fechaTexto);
/* próxima fecha (desde hoy) en que cae un turno semanal */
const proximaFechaDeTurno = clase => {
  const desde = clase.desde && clase.desde > HOY ? clase.desde : HOY,
    falta = (+clase.dia - diaDeSemana(parsearFecha(desde)) + 7) % 7;
  return formatearFecha(sumarDias(parsearFecha(desde), falta));
};
/* botón "Abrir" de una clase (solo si el usuario puede editar a ese instructor) */
const botonAbrir = (idInstructor, idClase, fecha) =>
  puedeEditar(idInstructor)
    ? `<button type="button" class="ghost sm" data-a="aluAbrir" data-i="${escaparHtml(idInstructor)}"
    data-c="${escaparHtml(idClase)}" data-d="${escaparHtml(fecha)}" title="Abrir la clase del ${escaparHtml(
      fechaLarga(fecha)
    )}">Abrir</button>`
    : '';
/* sección "Próxima clase": la tarjeta hueso, o "No tiene ninguna clase asignada." con "Sumar a una clase" */
function secProxima(id) {
  const ocurrencia = proximaClaseDe(id);
  if (!ocurrencia)
    return `<section class="hueso alu-prox"><p class="et">Próxima clase</p><p class="alu-prox-h">No tiene ninguna clase
    asignada.</p><div class="acts"><button type="button" class="pri sm" data-a="aluSumar" data-id="${escaparHtml(
      id
    )}">Sumar a una clase</button></div></section>`;
  return `<section class="hueso alu-prox"><p class="et">Próxima clase</p><p class="alu-prox-h">${escaparHtml(
    diaConFecha(ocurrencia.fechaTexto)
  )} ${escaparHtml(ocurrencia.hora)}</p><p class="alu-prox-s">${escaparHtml(
    nombreDeSedeDeClase(ocurrencia.clase) || 'Clase'
  )}, con ${escaparHtml(nombreDeInstructor(ocurrencia.idInstructor))}</p>${
    puedeEditar(ocurrencia.idInstructor)
      ? `<div class="acts">${botonAbrir(ocurrencia.idInstructor, ocurrencia.idClase, ocurrencia.fechaTexto)}</div>`
      : ''
  }</section>`;
}
/* sección "Sus turnos": los turnos fijos con su instructor, "Abrir" y "Sumar a otra clase" */
function secTurnos(id) {
  const turnos = turnosDeAlumno(id);
  const lista = turnos
    .map(({ idInstructor, idClase, clase }) => {
      const fecha = proximaFechaDeTurno(clase);
      return `<li><span class="fijo">Fijo</span><span class="alu-tx"><b>${DIAS_LARGOS[+clase.dia]} ${escaparHtml(
        clase.hora
      )}</b><span class="sub">${escaparHtml(nombreDeSedeDeClase(clase))}, con ${escaparHtml(
        nombreDeInstructor(idInstructor)
      )}${clase.desde > HOY ? ', desde el ' + escaparHtml(fechaLarga(clase.desde)) : ''}${
        clase.hasta ? ', hasta el ' + escaparHtml(fechaLarga(clase.hasta)) : ''
      }</span></span>${botonAbrir(idInstructor, idClase, fecha)}</li>`;
    })
    .join('');
  return `<section class="alu-sec"><h3>Sus turnos</h3>${
    turnos.length ? `<ul class="alu-turnos">${lista}</ul>` : '<p class="empty">No tiene turnos fijos.</p>'
  }<div class="acts"><button type="button" class="ghost sm" data-a="aluSumar" data-id="${escaparHtml(
    id
  )}">Sumar a otra clase</button></div></section>`;
}
/* sección "Asistencia del mes": porcentaje, cuántas clases y el detalle de las faltas */
function secAsistencia(id) {
  const asistencia = asistenciaDelMes(id);
  if (!asistencia.total)
    return `<section class="alu-sec"><h3>Asistencia del mes</h3><p class="empty">Todavía no tuvo clases este
    mes.</p></section>`;
  const faltas = [
    [asistencia.aTiempo, 'avisó a tiempo', 'info'],
    [asistencia.tarde, 'avisó tarde', 'aviso'],
    [asistencia.sin, 'sin aviso', 'error']
  ]
    .filter(([cantidad]) => cantidad)
    .map(([cantidad, texto, tono]) => `<span class="estado ${tono}">${cantidad} ${texto}</span>`)
    .join('');
  return `<section class="alu-sec"><h3>Asistencia del mes</h3><div class="alu-asis"><span class="contador alu-pct">${
    asistencia.porcentaje
  } %</span><span class="alu-tx"><b>Vino a ${asistencia.vino} de ${pluralizar(
    asistencia.total,
    'clase',
    'clases'
  )}</b></span></div>${faltas ? `<div class="acts">${faltas}</div>` : ''}</section>`;
}
/* días hacia atrás que se muestran de las recuperaciones usadas o vencidas en la ficha (para no llenarla de
   historia) */
const DIAS_HISTORIAL_RECUPERACIONES = 60;
/* sección "Recuperaciones": disponibles, usadas, vencidas, en espera (adeuda la cuota) y clases sin falta que las
   respalde; '' si no hay nada que mostrar */
function secRecuperaciones(id) {
  const info = recuperacionesDe(id, HOY),
    desde = formatearFecha(sumarDias(parsearFecha(HOY), -DIAS_HISTORIAL_RECUPERACIONES)),
    deLaFalta = recuperacion =>
      ` (falta del ${fechaDiaMes(recuperacion.fecha)} con ${nombreDeInstructor(recuperacion.idInstructor)})`,
    lineas = [
      ...info.disponibles.map(r => `Disponible, vence el ${fechaDiaMes(r.vence)}${deLaFalta(r)}`),
      ...info.usadas
        .filter(r => r.usadaEn.fecha >= desde)
        .map(r => `Usada el ${fechaDiaMes(r.usadaEn.fecha)} (falta del ${fechaDiaMes(r.fecha)})`),
      ...info.vencidas.filter(r => r.vence >= desde).map(r => `Vencida el ${fechaDiaMes(r.vence)}${deLaFalta(r)}`),
      ...info.enEspera.filter(r => r.vence >= desde).map(r => `En espera hasta que pague la cuota${deLaFalta(r)}`)
    ].map(texto => `<li>${escaparHtml(texto)}</li>`);
  const motivoSinRespaldo = {
    espera: ': recuperación en espera (adeuda la cuota), se cobra aparte',
    porClase: ': recuperación perdida (el mes pasó a por clase), se cobra aparte',
    '': ' sin falta que la respalde: se cobra aparte'
  };
  for (const sinFalta of info.sinRespaldo)
    lineas.push(
      `<li class="rc-aviso">${icono('alerta', 16)} Clase del ${escaparHtml(fechaDiaMes(sinFalta.usadaEn.fecha))}` +
        `${motivoSinRespaldo[sinFalta.motivo || '']}</li>`
    );
  return lineas.length
    ? `<section class="alu-sec"><h3>Recuperaciones</h3><p class="sub">Se usan dentro de ${DIAS_RECUPERACION} días de
    la falta</p><ul class="rec-lista">${lineas.join('')}</ul></section>`
    : '';
}
/* sección "Pagos": lo que debe y "Anotar deuda" (lleva a Cobros con el alumno abierto); solo si el usuario lo ve en
   Cobros */
function secPagos(id) {
  const { filas, total } = pagosDeAlumno(id);
  if (!filas.length) return '';
  const editable = filas.find(fila => puedeEditar(fila.idInstructor)),
    cuentas = filas
      .map(
        fila =>
          `<button type="button" class="ghost sm" data-a="aluCuenta" data-k="${escaparHtml(
            fila.idInstructor + '|' + id
          )}">Ver la cuenta${
            filas.length > 1 ? ' con ' + escaparHtml(nombreDeInstructor(fila.idInstructor)) : ''
          }</button>`
      )
      .join('');
  return `<section class="alu-sec"><h3>Pagos</h3><p class="alu-deuda ${total ? 'debe' : 'aldia'}">${icono(
    total ? 'pago' : 'listo',
    20
  )}<span>${total ? 'Debe ' + formatearPrecio(total) : 'Al día'}</span></p><div class="acts">${
    editable
      ? `<button type="button" class="ghost sm" data-a="aluDeuda" data-k="${escaparHtml(
          editable.idInstructor + '|' + id
        )}">Anotar deuda</button>`
      : ''
  }${cuentas}</div></section>`;
}
/* sección "Categoría": la actual con su color y "Cambiar" (abre la edición) */
function secCategoria(id, alumno) {
  const categoria = categoriaPorId(alumno.cat);
  return `<section class="alu-sec"><h3>Categoría</h3><div class="alu-cat-fila"><span class="alu-cat">${
    categoria ? `<i style="--c:${colorValido(categoria.color)}"></i>${escaparHtml(categoria.nombre)}` : 'Sin categoría'
  }</span><button type="button" class="ghost sm" data-a="aluEdit" data-id="${escaparHtml(
    id
  )}">Cambiar</button></div></section>`;
}
/* cómo figura el alumno en una clase: Falta, Reemplazo, Esporádico o Fijo (con quién reemplaza o lo reemplaza) */
function estadoEnClase(id, ocurrencia) {
  const reemplazos = ocurrencia.excepcion?.reemp || {},
    idAusente = reemplazos[id],
    idReemplazo = Object.keys(reemplazos).find(x => reemplazos[x] === id);
  if (ocurrencia.cancelada) return '<span class="estado error">Cancelada</span>';
  if (faltaDeAlumno(ocurrencia, id))
    return `<span class="estado aviso">Falta</span>${
      idReemplazo ? `<span class="sub"> reemplazo: ${escaparHtml(nombreDeAlumno(idReemplazo))}</span>` : ''
    }`;
  if (paseDe(ocurrencia, id)) return '<span class="estado info">Pasó a otra clase</span>';
  if (idAusente)
    return `<span class="estado info">Reemplazo</span><span class="sub"> de ${escaparHtml(
      nombreDeAlumno(idAusente)
    )}</span>`;
  if (ocurrencia.esporadicos.includes(id)) return '<span class="estado info">Esporádico</span>';
  return '<span class="estado ok">Fijo</span>';
}
/* una fila de "Próximas clases" o "Faltas recientes": hora y día, sede, instructor, estado y "Abrir" */
function filaDeClase(id, ocurrencia) {
  const fecha = parsearFecha(ocurrencia.fechaTexto);
  return `<li class="it"><span class="hh">${escaparHtml(ocurrencia.hora)}<br><span class="sub">${
    DIAS_CORTOS[diaDeSemana(fecha)]
  } ${fecha.getDate()}/${fecha.getMonth() + 1}</span></span><div class="ii"><b>${escaparHtml(
    nombreDeSedeDeClase(ocurrencia.clase) || 'Clase'
  )}</b><span class="sub">con ${escaparHtml(nombreDeInstructor(ocurrencia.idInstructor))}</span><span>${estadoEnClase(
    id,
    ocurrencia
  )}</span></div>${botonAbrir(ocurrencia.idInstructor, ocurrencia.idClase, ocurrencia.fechaTexto)}</li>`;
}
/* las clases de las próximas 4 semanas y las faltas de las últimas 4 (para el detalle plegado de la ficha) */
function proximasYFaltas(id) {
  const hoy = parsearFecha(HOY),
    prox = [],
    falt = [],
    porFecha = (a, b) => a.fechaTexto.localeCompare(b.fechaTexto) || String(a.hora).localeCompare(String(b.hora));
  const futuras = new Set();
  for (let i = 0; i < 28; i++) futuras.add(formatearFecha(sumarDias(hoy, i)));
  for (const agenda of Object.values(estado.agendas)) {
    for (const [clave, excepcion] of Object.entries(agenda.exc || {})) {
      const fechaTexto = clave.split('|')[1];
      if (fechaTexto >= HOY && (excepcion.extra || []).includes(id)) futuras.add(fechaTexto);
    }
    for (const clase of Object.values(agenda.clases || {})) {
      /* turno suelto viejo o clase movida "solo esta fecha": su única fecha */
      const suelta = clase.tipo === 'esp' ? clase.fecha : clase.movidaDe ? clase.desde : '';
      if (suelta >= HOY && (clase.alumnos || clase.ids || []).includes(id)) futuras.add(suelta);
    }
  }
  for (const fechaTexto of futuras)
    for (const ocurrencia of clasesDelDia(fechaTexto))
      if (ocurrencia.alumnosQueVan.includes(id) || faltaDeAlumno(ocurrencia, id)) prox.push(ocurrencia);
  for (let i = 1; i <= 28; i++)
    for (const ocurrencia of clasesDelDia(formatearFecha(sumarDias(hoy, -i))))
      if (faltaDeAlumno(ocurrencia, id) && !ocurrencia.cancelada) falt.push(ocurrencia);
  return { prox: prox.sort(porFecha), falt: falt.sort((a, b) => porFecha(b, a)) };
}
/* detalle plegado con las próximas clases y las faltas recientes */
function secDetalle(id) {
  const { prox, falt } = proximasYFaltas(id),
    lista = (filas, vacio) =>
      filas.length
        ? `<ul class="dl">${filas.map(ocurrencia => filaDeClase(id, ocurrencia)).join('')}</ul>`
        : `<p class="empty">${vacio}</p>`;
  return `<details class="alu-sec alu-det"><summary>Próximas clases y faltas recientes</summary><h3>Próximas
  clases</h3><p class="sub">Las próximas 4 semanas</p>${lista(
    prox,
    'No tiene clases en las próximas 4 semanas.'
  )}<h3>Faltas
  recientes</h3><p class="sub">Las últimas 4 semanas</p>${lista(falt, 'No faltó en las últimas 4 semanas.')}</details>`;
}
/* la ficha de un alumno (HTML de la sección #aluVer) */
export function dibujarFichaAlumno(id) {
  const alumno = estado.alumnos[id];
  if (!alumno) return '';
  const categoria = categoriaPorId(alumno.cat),
    nombre = nombreCompleto(alumno) || 'Alumno',
    sinDatos = !categoria || !GENEROS[alumno.genero] || !OBJETIVOS[alumno.obj],
    pidiendoBorrar = estado.alumnoPorBorrar === id;
  const marcas = [
    categoria
      ? `<span class="alu-cat"><i style="--c:${colorValido(categoria.color)}"></i>${escaparHtml(
          categoria.nombre
        )}</span>`
      : '',
    OBJETIVOS[alumno.obj] ? `<span class="ob ${alumno.obj}">${OBJETIVOS[alumno.obj]}</span>` : '',
    GENEROS[alumno.genero] ? `<span class="pill">${GENEROS[alumno.genero]}</span>` : '',
    sinDatos
      ? `<button type="button" class="miss" data-a="compStart" data-id="${escaparHtml(id)}">Completar datos ›</button>`
      : ''
  ].join('');
  return `<section class="card alu-ficha" id="aluVer" aria-label="Ficha de ${escaparHtml(nombre)}">
  <div class="alu-fcab"><button type="button" class="ghost sm alu-volver" data-a="aluVerX">${icono(
    'siguiente',
    18
  )}Volver</button><button type="button" class="ghost sm alu-cerrar" data-a="aluVerX">Cerrar</button></div>
  <div class="alu-id"><span class="avatar grande">${escaparHtml(
    inicialesDe(nombre)
  )}</span><div class="alu-idtx"><h2>${escaparHtml(nombre)}</h2><div class="alu-marcas">${marcas}</div><p
  class="sub alu-tel">${
    alumno.telefono ? 'WhatsApp ' + escaparHtml(alumno.telefono) : 'Sin teléfono'
  } ${enlaceWhatsAppAlumno(id, 'wa', 'WhatsApp')}</p>${pagoFichaHtml(id, alumno)}</div></div>
  ${secProxima(id)}${secTurnos(id)}${secAsistencia(id)}${secRecuperaciones(id)}${secPagos(id)}${secCategoria(
    id,
    alumno
  )}${secDetalle(id)}
  <div class="acts alu-pie"><button type="button" class="ghost" data-a="aluEdit" data-id="${escaparHtml(
    id
  )}">Editar</button><span class="sp"></span><button type="button" class="dang" data-a="aluDel" data-id="${escaparHtml(
    id
  )}">${pidiendoBorrar ? '¿Seguro? Tocá de nuevo' : 'Eliminar'}</button></div></section>`;
}
