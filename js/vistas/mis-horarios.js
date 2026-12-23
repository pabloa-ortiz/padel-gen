/* Vista Mis horarios (etapa 5a): la pantalla del alumno con su próxima clase, sus turnos fijos y la semana, con "Avisar
   que falto".
   Qué exporta: dibujarMisHorarios (arma el HTML y lo pone en #main). Incluye la tarjeta "Recuperaciones" (1.4.0).
   Usa: js/estado.js (estado), js/util.js, js/reglas.js (clasesDelDia, nivel, plazos) y js/comunes.js (HOY,
   nombreDeAlumno, botonFaltaBloqueadoHtml, enlaceWhatsAppInstructor…).
   Lo llama: dibujar() en index.html cuando la pestaña es "mis". */
import {
  $,
  escaparHtml,
  DIAS_CORTOS,
  DIAS_LARGOS,
  formatearFecha,
  parsearFecha,
  sumarDias,
  diaDeSemana,
  fechaLarga,
  fechaConDia,
  fechaDiaMes,
  pluralizar
} from '../util.js?v=1.4.0';
import { estado } from '../estado.js?v=1.4.0';
import {
  OBJETIVOS,
  objetivoDeGrupo,
  nivelDelGrupo,
  nivelComoCategoria,
  DURACION_MIN,
  horaAMinutos,
  minutosHastaClase,
  aunSePuedeAvisar,
  clasesDelDia,
  recuperacionesDe,
  faltaDeAlumno,
  DIAS_RECUPERACION
} from '../reglas.js?v=1.4.0';
import {
  HOY,
  nombreDeInstructor,
  nombreDeAlumno,
  idAlumnoActual,
  nombreDeSedeDeClase,
  avisosHtml,
  encabezadoPaginaHtml,
  botonesDeSemanaHtml,
  textoSemana,
  botonFaltaBloqueadoHtml,
  enlaceWhatsAppInstructor
} from '../comunes.js?v=1.4.0';

/* tarjeta "Recuperaciones" del alumno: las que puede usar y las que usó en los últimos días, con el botón que le
   escribe al instructor de la falta; '' si no tiene ninguna */
function recuperacionesAlumnoHtml(id) {
  const info = recuperacionesDe(id, HOY),
    desde = formatearFecha(sumarDias(parsearFecha(HOY), -DIAS_RECUPERACION)),
    usadas = info.usadas.filter(r => r.usadaEn.fecha >= desde);
  if (!info.disponibles.length && !usadas.length) return '';
  const deLaFalta = r => `vence el ${fechaConDia(r.vence)} (por tu falta del ${fechaConDia(r.fecha)})`,
    primera = info.disponibles[0],
    lista = info.disponibles.length
      ? info.disponibles.length === 1
        ? `<p>Tenés 1 clase para recuperar · ${escaparHtml(deLaFalta(primera))}</p>`
        : `<p>Tenés ${info.disponibles.length} clases para recuperar:</p><ul class="rec-lista">${info.disponibles
            .map(r => `<li>${escaparHtml(deLaFalta(r))}</li>`)
            .join('')}</ul>`
      : '';
  const msg = primera
    ? `Hola, soy ${nombreDeAlumno(id)}. Quiero usar mi recuperación (falta del ${fechaDiaMes(primera.fecha)}, ` +
      `vence el ${fechaDiaMes(primera.vence)}). ¿Qué lugar hay?`
    : '';
  return `<section class="card span4" id="recuperaciones"><div class="ch"><h2>Recuperaciones</h2></div>${lista}${usadas
    .map(
      r =>
        `<p class="sub">${r.usadaEn.fecha > HOY ? 'Vas a recuperar' : 'Recuperaste'} el ${escaparHtml(
          fechaConDia(r.usadaEn.fecha)
        )}</p>`
    )
    .join('')}${
    primera ? enlaceWhatsAppInstructor(primera.idInstructor, msg, 'Quiero usar mi recuperación') : ''
  }</section>`;
}
/* ---------- Mis horarios (alumno) ---------- */
export function dibujarMisHorarios() {
  const id = idAlumnoActual();
  if (!id || !estado.alumnosPublicos[id]) {
    $('#main').innerHTML =
      avisosHtml() +
      encabezadoPaginaHtml('Mis horarios') +
      `<p class="note">No encontramos tu nombre en la agenda. <button class="linkb"
      data-a="cambiar">Buscarlo de nuevo</button></p>`;
    return;
  }
  const fixed = [];
  for (const [idInstructor, agenda] of Object.entries(estado.agendas))
    for (const [idClase, clase] of Object.entries(agenda.clases || {})) {
      if (clase.tipo !== 'esp' && (clase.ids || []).includes(id) && (!clase.hasta || clase.hasta >= HOY))
        fixed.push({ iid: idInstructor, c: clase });
    }
  fixed.sort((x, y) => x.c.dia - y.c.dia || String(x.c.hora).localeCompare(String(y.c.hora)));
  const now = new Date(),
    nowM = now.getHours() * 60 + now.getMinutes();
  let proxima = null;
  for (let i = 0; i < 28 && !proxima; i++) {
    const fechaTexto = formatearFecha(sumarDias(now, i));
    for (const ocurrencia of clasesDelDia(fechaTexto)
      .filter(o => o.alumnosQueVan.includes(id) && !o.cancelada)
      .sort((a, b) => a.hora.localeCompare(b.hora))) {
      const minutos = horaAMinutos(ocurrencia.hora);
      if (i === 0 && minutos + DURACION_MIN <= nowM) continue;
      proxima = { o: ocurrencia, ds: fechaTexto, i, m: minutos };
      break;
    }
  }
  let hero;
  if (proxima) {
    const { o: ocurrencia, ds: fechaTexto, i, m: minutos } = proxima,
      categoria = nivelComoCategoria(ocurrencia.nivel),
      diff = minutos - nowM;
    const cuentaRegresiva =
      i === 0
        ? diff <= 0
          ? 'En curso'
          : diff < 60
            ? `en ${diff} min`
            : `en ${Math.floor(diff / 60)} h ${diff % 60} min`
        : i === 1
          ? 'mañana'
          : `en ${i} días`;
    const diaTexto =
      i === 0
        ? 'Hoy'
        : i === 1
          ? 'Mañana'
          : `${DIAS_LARGOS[diaDeSemana(parsearFecha(fechaTexto))]} ${parsearFecha(fechaTexto).getDate()}`;
    const tel = String(estado.agendas[ocurrencia.idInstructor]?.telefono || '').replace(/\D/g, '');
    const msg =
      `Hola ${nombreDeInstructor(ocurrencia.idInstructor)}, ` +
      `soy ${nombreDeAlumno(id)}. Aviso que no voy a poder ir a la ` +
      `clase ` +
      `del ${fechaLarga(fechaTexto)} a las ${ocurrencia.hora}.`;
    hero = `<section class="card hero span2"><div class="top-r"><span>Tu próxima clase</span><span
    class="cd">${cuentaRegresiva}</span></div>
    <div class="big"><span>${ocurrencia.hora}</span><span>${diaTexto}</span></div>
    <p>${escaparHtml(
      nombreDeSedeDeClase(ocurrencia.clase) || 'Clase'
    )} · con ${escaparHtml(nombreDeInstructor(ocurrencia.idInstructor))}<br>${[
      categoria ? escaparHtml(categoria.nombre) : '',
      OBJETIVOS[ocurrencia.objetivo] || '',
      ocurrencia.fijos.includes(id) ? 'turno fijo' : ocurrencia.reemplazos.includes(id) ? 'reemplazo' : 'esporádico'
    ]
      .filter(Boolean)
      .join(' · ')}</p>
    ${
      !aunSePuedeAvisar(fechaTexto, ocurrencia.hora)
        ? botonFaltaBloqueadoHtml('wa-d', fechaTexto, ocurrencia.hora, ocurrencia.idInstructor)
        : tel.length >= 8
          ? `<a class="wa-d" href="https://wa.me/${tel}?text=${escaparHtml(encodeURIComponent(msg))}"
    target="_blank" rel="noopener">Avisar que falto</a>`
          : ''
    }</section>`;
  } else
    hero = `<section class="card span2"><h2>Sin clases próximas</h2><p
    class="sub">No tenés clases en las próximas semanas. Mirá los <a
    href="#disponibles">horarios disponibles</a>.</p></section>`;
  const fixedCard = `<section class="card span2"><div class="ch"><h2>Tus turnos fijos</h2><span
  class="sub">${pluralizar(fixed.length, 'turno', 'turnos')}</span></div>${
    fixed.length
      ? `<ul class="fixed">${fixed
          .map(({ iid: idInstructor, c }) => {
            const categoria = nivelComoCategoria(nivelDelGrupo(c.ids || c.alumnos));
            return (
              `<li><b>${DIAS_LARGOS[+c.dia]} ` +
              `${escaparHtml(c.hora)}</b><span>${escaparHtml(nombreDeSedeDeClase(c))}</span><span
            class="sub">con ${escaparHtml(nombreDeInstructor(idInstructor))}${
              categoria ? ' · ' + escaparHtml(categoria.nombre) : ''
            }${
              OBJETIVOS[objetivoDeGrupo(c.ids || c.alumnos)]
                ? ' · ' + OBJETIVOS[objetivoDeGrupo(c.ids || c.alumnos)]
                : ''
            }</span></li>`
            );
          })
          .join('')}</ul>`
      : '<p class="empty">No tenés turnos fijos por ahora.</p>'
  }</section>`;
  let body = '',
    cantidad = 0;
  for (let i = 0; i < 7; i++) {
    const fecha = sumarDias(estado.lunesSemana, i),
      fechaTexto = formatearFecha(fecha);
    if (fechaTexto < HOY) continue;
    const its = clasesDelDia(fechaTexto)
      .filter(o => o.alumnosQueVan.includes(id) || faltaDeAlumno(o, id))
      .sort((a, b) => a.hora.localeCompare(b.hora));
    for (const ocurrencia of its) {
      cantidad++;
      const categoria = nivelComoCategoria(ocurrencia.nivel),
        aus = faltaDeAlumno(ocurrencia, id),
        rec = ocurrencia.esporadicos.includes(id),
        esReemplazo = ocurrencia.reemplazos.includes(id);
      const situacion = ocurrencia.cancelada
        ? '<span class="st no">Cancelada</span>'
        : aus
          ? '<span class="st au">Avisaste que faltás</span>'
          : esReemplazo
            ? '<span class="st rc">Reemplazo</span>'
            : rec
              ? '<span class="st rc">Esporádico</span>'
              : '<span class="st ok">Confirmada</span>';
      const msg =
        `Hola ${nombreDeInstructor(ocurrencia.idInstructor)}, ` +
      `soy ${nombreDeAlumno(id)}. Aviso que no voy a poder ir a la ` +
        `clase ` +
        `del ${fechaLarga(fechaTexto)} a las ${ocurrencia.hora}.`;
      body += `<li class="it"><span class="hh">${ocurrencia.hora}<br><span
      class="sub">${DIAS_CORTOS[i]} ${fecha.getDate()}</span></span><div
      class="ii"><b>${escaparHtml(nombreDeSedeDeClase(ocurrencia.clase) || 'Clase')}${situacion}</b><span
      class="sub">con ${escaparHtml(nombreDeInstructor(ocurrencia.idInstructor))}${
        categoria ? ' · ' + escaparHtml(categoria.nombre) : ''
      }${OBJETIVOS[ocurrencia.objetivo] ? ' · ' + OBJETIVOS[ocurrencia.objetivo] : ''}</span></div>${
        ocurrencia.cancelada || aus || minutosHastaClase(fechaTexto, ocurrencia.hora) <= 0
          ? ''
          : aunSePuedeAvisar(fechaTexto, ocurrencia.hora)
            ? enlaceWhatsAppInstructor(ocurrencia.idInstructor, msg, 'Avisar que falto')
            : botonFaltaBloqueadoHtml('wa', fechaTexto, ocurrencia.hora, ocurrencia.idInstructor)
      }</li>`;
    }
  }
  const week = `<section class="card span4"><div class="ch"><h2>Semana ${textoSemana()}</h2><div
  class="acts">${botonesDeSemanaHtml()}</div></div><p class="sub">${pluralizar(
    cantidad,
    'clase',
    'clases'
  )} en esta semana</p>${
    body
      ? `<ul class="dl">${body}</ul>`
      : `<p
  class="empty">No tenés clases esta semana. Mirá los <a href="#disponibles">horarios disponibles</a>.</p>`
  }</section>`;
  $('#main').innerHTML =
    avisosHtml() +
    encabezadoPaginaHtml(
      `Hola, ${escaparHtml(String(nombreDeAlumno(id)).split(' ')[0])}`,
      `¿No sos ${escaparHtml(nombreDeAlumno(id))}? <button class="linkb" data-a="cambiar">Cambiar</button>`
    ) +
    `<div class="bento">${hero}${fixedCard}${recuperacionesAlumnoHtml(id)}${week}</div>`;
}
