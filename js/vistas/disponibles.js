/* Vista Disponibles (etapa 5b): los lugares libres de la semana, con "Consultar" por WhatsApp y la lista para copiar.
   Qué exporta: dibujarDisponibles (arma la pantalla en #main), lugaresDisponibles (los lugares libres de un día),
   textoDelDia (texto de WhatsApp de un día, lo usa la grilla de Semana),
   la tarjeta plegada "Precios" (1.4.0, al final de la pantalla), textoPreciosDeTramo (el texto de un tramo de
   precios; lo usa Lugares),
   abrirCopiarDia (abre el cuadro "copiar lugares libres del día") y copiarDisponibles (botón "Copiar lista para
   WhatsApp").
   Usa: js/estado.js (estado), js/util.js, js/reglas.js (clasesDelDia, pasaFiltros, cupo, canchas) y js/comunes.js (HOY,
   filtrosHtml, avisosHtml, encabezadoPaginaHtml, enlaceWhatsAppInstructor…).
   Lo llama: dibujar() en index.html cuando la pestaña es "disponibles"; los clics (copiar, data-cpd) también salen de
   index.html. */
import {
  $,
  escaparHtml,
  DIAS_LARGOS,
  formatearFecha,
  parsearFecha,
  sumarDias,
  diaDeSemana,
  fechaCorta,
  fechaLarga,
  colorValido,
  pluralizar,
  formatearPrecio
} from '../util.js?v=2.3.0';
import { estado } from '../estado.js?v=2.3.0';
import {
  OBJETIVOS,
  NOMBRES_CATEGORIA,
  DURACION_MIN,
  horaAMinutos,
  minutosAHora,
  seSuperponen,
  cupoDeClase,
  canchasDeSede,
  canchasOcupadas,
  nivelComoCategoria,
  clasesDelDia,
  pasaFiltros,
  sedePorId,
  listaSedes,
  mesDe,
  listaDePrecios,
} from '../reglas.js?v=2.3.0';
import {
  HOY,
  nombreDeInstructor,
  mostrarAviso,
  avisosHtml,
  encabezadoSeccionHtml,
  tituloDeCalendarioHtml,
  enlaceWhatsAppInstructor
} from '../comunes.js?v=2.3.0';
import { filaDeFiltrosHtml, activarFiltros, textoDeSemana } from '../calendario-filtros.js?v=2.3.0';
import { icono } from '../iconos.js?v=2.3.0';

/* ---------- Disponibles ---------- */
export function lugaresDisponibles(fechaTexto) {
  const dia = diaDeSemana(parsearFecha(fechaTexto)),
    ocurrencias = clasesDelDia(fechaTexto),
    items = [];
  const nowM = fechaTexto === HOY ? new Date().getHours() * 60 + new Date().getMinutes() : -1,
    mine = {};
  for (const ocurrencia of ocurrencias) {
    if (ocurrencia.cancelada || !pasaFiltros(ocurrencia)) continue;
    const cupo = cupoDeClase(ocurrencia.clase),
      espN = Math.max(0, ocurrencia.esporadicos.length - ocurrencia.reemplazos.length);
    const libres = Math.max(0, cupo - ocurrencia.totalFijos - espN),
      porUnicaVez = Math.max(
        0,
        Math.min(cupo - ocurrencia.cantidad - libres, ocurrencia.ausentes.length - ocurrencia.reemplazos.length)
      );
    if (libres > 0 || porUnicaVez > 0)
      items.push({
        h: ocurrencia.hora,
        kind: 'cupo',
        fr: libres,
        ot: porUnicaVez,
        idInstructor: ocurrencia.idInstructor,
        sede: ocurrencia.clase.sede,
        nivel: ocurrencia.nivel,
        est: ocurrencia.objetivo
      });
  }
  if (!estado.filtros.categoria && !estado.filtros.objetivo && !estado.filtros.juegaEn)
    for (const [idInstructor, agenda] of Object.entries(estado.agendas)) {
      if (estado.filtros.instructor && idInstructor !== estado.filtros.instructor) continue;
      for (const franja of agenda.franjas || []) {
        if (+franja.dia !== dia) continue;
        if (estado.filtros.sede && franja.sede && franja.sede !== estado.filtros.sede) continue;
        /* cada 30 min desde el inicio de la franja; se ofrece una hora libre si no pisa un turno ni otra hora ya
           ofrecida del instructor */
        const ofrecidas = (mine[idInstructor] = mine[idInstructor] || []);
        for (
          let minutos = Math.round(+franja.desde * 60);
          minutos + DURACION_MIN <= Math.round(+franja.hasta * 60);
          minutos += 30
        ) {
          const horaLibre = minutosAHora(minutos);
          if (
            ofrecidas.some(x => seSuperponen(x, horaLibre)) ||
            ocurrencias.some(o => o.idInstructor === idInstructor && !o.cancelada && seSuperponen(o.hora, horaLibre))
          )
            continue;
          if (
            franja.sede &&
            canchasDeSede(franja.sede) &&
            canchasOcupadas(fechaTexto, horaLibre, franja.sede) >= canchasDeSede(franja.sede)
          )
            continue;
          ofrecidas.push(horaLibre);
          items.push({ h: horaLibre, kind: 'libre', idInstructor: idInstructor, sede: franja.sede });
        }
      }
    }
  return items
    .filter(x => horaAMinutos(x.h) > nowM)
    .sort((a, b) => a.h.localeCompare(b.h) || (a.kind === 'cupo' ? -1 : 1));
}
/* arma los textos de una tarjeta de Disponibles: título ('1 lugar libre', '1 lugar por única vez, reemplazo'),
   nivel, sede e instructor */
function textoDeLugar(lugar) {
  const categoria = nivelComoCategoria(lugar.nivel),
    sede = sedePorId(lugar.sede)?.nombre;
  const libres = lugar.fr ? `${lugar.fr} ${lugar.fr === 1 ? 'lugar libre' : 'lugares libres'}` : '',
    porUnicaVez = lugar.ot ? `${lugar.ot} ${lugar.ot === 1 ? 'lugar' : 'lugares'} por única vez` : '';
  return {
    est: OBJETIVOS[lugar.est] || '',
    title:
      lugar.kind === 'cupo'
        ? libres && porUnicaVez
          ? `${libres} y ${lugar.ot} por única vez`
          : libres || `${porUnicaVez}, reemplazo`
        : 'Hora libre para clase nueva',
    once: !lugar.fr && !!lugar.ot,
    cat: categoria,
    place: sede || (lugar.kind === 'libre' ? 'Cualquier sede' : ''),
    who: nombreDeInstructor(lugar.idInstructor)
  };
}
/* "Individual $30.000 · De a 2 $16.000 c/u": el precio por persona según cuántos van; omite lo que no tiene precio */
export const textoPreciosDeTramo = precios =>
  precios
    .map((precio, i) =>
      precio === null || precio === undefined || precio === '' || !(+precio >= 0)
        ? ''
        : i === 0
          ? `Individual ${formatearPrecio(precio)}`
          : `De a ${i + 1} ${formatearPrecio(precio)} c/u`
    )
    .filter(Boolean)
    .join(', ');
/* tarjeta plegada "Precios" para todos: por sede y tramo horario, según la lista del mes actual (y el filtro de Sede).
   Es '' si no hay una lista vigente con precios cargados */
function tarjetaPreciosHtml() {
  const lista = listaDePrecios(mesDe(HOY));
  if (!lista) return '';
  const filas = [];
  for (const sede of listaSedes()) {
    if (estado.filtros.sede && sede.id !== estado.filtros.sede) continue;
    const tramos = [...((lista.sedes || {})[sede.id] || [])].sort(
      (tramoA, tramoB) => horaAMinutos(tramoA.desde) - horaAMinutos(tramoB.desde)
    );
    for (const tramo of tramos) {
      const texto = textoPreciosDeTramo(tramo.p || []);
      const desde = tramo.desde.replace(/^0/, ''),
        hasta = tramo.hasta.replace(/^0/, '');
      if (texto)
        filas.push(
          `<li><b>${escaparHtml(sede.nombre)}, ${desde} a ${hasta}</b><span
          class="sub">${escaparHtml(texto)}</span></li>`
        );
    }
  }
  if (!filas.length) return '';
  const [uno, dos, tres] = (lista.desc || []).map(valor => +valor || 0);
  return `<details class="card prc"><summary><h2>Precios</h2></summary><ul class="prl-list">${filas.join('')}</ul>${
    uno || dos || tres
      ? `<p class="sub">Membresía mensual: ${uno || 0}% con 1 turno fijo por semana, ${dos || 0}% con 2, ${
          tres || 0
        }% con 3 o más.</p>`
      : ''
  }</details>`;
}
/* dibuja la pantalla Disponibles: por día, los lugares libres según los filtros */
export function dibujarDisponibles() {
  const days = [0, 1, 2, 3, 4, 5].map(i => sumarDias(estado.lunesSemana, i));
  let cards = '',
    total = 0;
  for (const fecha of days) {
    const fechaTexto = formatearFecha(fecha);
    if (fechaTexto < HOY) continue;
    const its = lugaresDisponibles(fechaTexto);
    total += its.length;
    cards += `<section class="card dg"><div
    class="ch"><h3>${DIAS_LARGOS[diaDeSemana(fecha)]}<small>${fechaCorta(fecha)}</small></h3><span
    class="sub">${its.length ? pluralizar(its.length, 'opción', 'opciones') : ''}</span></div>${
      its.length
        ? `<ul class="dl">${its
            .map(x => {
              const textos = textoDeLugar(x);
              const msg = `Hola ${textos.who}, quiero consultar por ${
                textos.once ? 'un lugar por única vez en ' : ''
              }la clase del ${fechaLarga(fechaTexto)} a las ${x.h}${
                textos.cat || textos.est ? ' (' + [textos.cat?.nombre, textos.est].filter(Boolean).join(', ') + ')' : ''
              }.`;
              return `<li class="it"><span class="hh">${x.h}</span><div
              class="ii"><b>${escaparHtml(textos.title)}</b>${
                textos.cat || textos.est
                  ? `<span class="bd">${
                      textos.cat
                        ? `<span
              class="badge" style="--c:${colorValido(textos.cat.color)}">${escaparHtml(textos.cat.nombre)}</span>`
                        : ''
                    }${textos.est ? `<span class="badge e">${textos.est}</span>` : ''}</span>`
                  : ''
              }<span
              class="sub">${escaparHtml(textos.place)}${
                textos.place ? ', ' : ''
              }con ${escaparHtml(textos.who)}</span></div>${enlaceWhatsAppInstructor(
                x.idInstructor,
                msg,
                'Consultar'
              )}</li>`;
            })
            .join('')}</ul>`
        : '<p class="empty" style="padding-bottom:14px">Sin lugares disponibles.</p>'
    }</section>`;
  }
  if (!cards) cards = '<p class="empty">Esta semana ya pasó. Avanzá a la próxima.</p>';
  const celular = matchMedia('(max-width:899px)').matches;
  $('#main').innerHTML =
    avisosHtml() +
    encabezadoSeccionHtml(tituloDeCalendarioHtml(), { clase: 'cal-enc' }) +
    filaDeFiltrosHtml({ conSemanas: !celular }) +
    /* en el celular las flechas de semana van debajo de los filtros (no hay barra de días) */
    (celular
      ? `<div class="cal-semanas cal-semanas-cel"><button type="button" class="ic" data-a="prev"
      aria-label="Semana anterior">${icono('siguiente', 20)}<span class="solo-lectores">‹</span></button><span
      class="wl">${textoDeSemana()}</span><button type="button" class="ic" data-a="next"
      aria-label="Semana siguiente">${icono('siguiente', 20)}<span class="solo-lectores">›</span></button><button
      type="button" class="ghost cal-hoy" data-a="hoy">Hoy</button></div>`
      : '') +
    `<div class="page-h"><p class="sub"><b style="color:var(--acento-texto)">${pluralizar(
      total,
      'opción',
      'opciones'
    )}</b></p><div class="acts"><button class="ghost" data-a="copiar">Copiar lista para WhatsApp</button></div></div>` +
    `<div class="days-g">${cards}</div>${tarjetaPreciosHtml()}`;
  activarFiltros(pluralizar(total, 'opción', 'opciones'));
}
/* texto de WhatsApp con los lugares libres de un día (según los filtros de la grilla) */
export function textoDelDia(fechaTexto) {
  if (fechaTexto < HOY) return '';
  const its = lugaresDisponibles(fechaTexto);
  if (!its.length) return '';
  const fecha = parsearFecha(fechaTexto),
    noI = !!estado.filtros.instructor,
    lineas = [`🎾 *Lugares libres · ${DIAS_LARGOS[diaDeSemana(fecha)]} ${fecha.getDate()}/${fecha.getMonth() + 1}*`];
  const gruposPorSede = listaSedes().map(x => ({ id: x.id, n: x.nombre, its: [] }));
  const cual = { id: '', n: 'Cualquier sede', its: [] };
  for (const lugar of its) {
    (
      gruposPorSede.find(g => g.id === lugar.sede && lugar.sede) ||
      (lugar.kind === 'libre' ? cual : gruposPorSede.find(g => g.id === lugar.sede) || cual)
    ).its.push(lugar);
  }
  let grupos = [...gruposPorSede, cual].filter(g => g.its.length);
  const titulos = grupos.length > 1 && !estado.filtros.sede;
  if (!titulos && grupos.length > 1) grupos = [{ n: '', its: grupos.flatMap(g => g.its) }];
  const textoLugares = cantidad => `${cantidad} ${cantidad === 1 ? 'lugar' : 'lugares'}`;
  for (const grupo of grupos) {
    lineas.push('');
    if (titulos) lineas.push(`📍 *${grupo.n}*`);
    const quien = lugar => (noI ? '' : nombreDeInstructor(lugar.idInstructor));
    for (const lugar of grupo.its.filter(lugar => lugar.kind === 'cupo')) {
      const lug =
        lugar.fr && lugar.ot
          ? `${textoLugares(lugar.fr)} + ${lugar.ot} solo ese día`
          : lugar.fr
            ? textoLugares(lugar.fr)
            : `${textoLugares(lugar.ot)} solo ese día`;
      lineas.push(
        `${lugar.fr ? '🟢' : '🟡'} ${[
          lugar.h,
          lugar.nivel ? NOMBRES_CATEGORIA[lugar.nivel.cv - 1] : '',
          OBJETIVOS[lugar.est] || '',
          lug,
          quien(lugar)
        ]
          .filter(Boolean)
          .join(', ')}`
      );
    }
    const por = {};
    for (const lugar of grupo.its.filter(lugar => lugar.kind === 'libre'))
      (por[lugar.idInstructor] = por[lugar.idInstructor] || []).push(lugar.h);
    for (const [idInstructor, horas] of Object.entries(por))
      lineas.push(
        `🆕 ${[...horas.sort(), 'Clase nueva', noI ? '' : nombreDeInstructor(idInstructor)].filter(Boolean).join(' · ')}`
      );
  }
  lineas.push('', `👉 Ver y consultar: ${location.href.split('#')[0]}#disponibles`);
  return lineas.join('\n');
}
let botonQueAbrioCopia = null;
/* abre el diálogo con los lugares libres de un día, listos para copiar y mandar por WhatsApp */
export function abrirCopiarDia(btn) {
  const fechaTexto = btn.dataset.cpd,
    fecha = parsearFecha(fechaTexto),
    texto = textoDelDia(fechaTexto);
  if (!texto) return;
  botonQueAbrioCopia = btn;
  $('#cpdT').textContent =
    `Lugares libres · ${DIAS_LARGOS[diaDeSemana(fecha)]} ${fecha.getDate()}/${fecha.getMonth() + 1}`;
  $('#cpdF').hidden = !(
    estado.filtros.sede ||
    estado.filtros.instructor ||
    estado.filtros.categoria ||
    estado.filtros.objetivo ||
    estado.filtros.juegaEn
  );
  $('#cpdT2').textContent = texto;
  $('#cpd').dataset.t = texto;
  const dialogo = $('#cpd');
  try {
    dialogo.showModal();
  } catch (e) {
    dialogo.setAttribute('open', '');
  }
}
/* cierra el diálogo de copiar y devuelve el foco al botón 📋 */
function cerrarCopiarDia() {
  const dialogo = $('#cpd');
  try {
    dialogo.close();
  } catch (e) {
    dialogo.removeAttribute('open');
  }
  botonQueAbrioCopia?.focus?.();
}
$('#cpd').addEventListener('click', e => {
  const dialogo = $('#cpd'),
    boton = e.target.closest('[data-cpd2]');
  if (e.target === dialogo || boton?.dataset.cpd2 === 'x') {
    cerrarCopiarDia();
    return;
  }
  if (boton?.dataset.cpd2 === 'ok') {
    const texto = dialogo.dataset.t;
    if (!texto) return;
    (navigator.clipboard?.writeText ? navigator.clipboard.writeText(texto) : Promise.reject()).then(
      () => {
        cerrarCopiarDia();
        mostrarAviso('Texto copiado');
      },
      () => mostrarAviso('No se pudo copiar')
    );
  }
});
$('#cpd').addEventListener('close', () => botonQueAbrioCopia?.focus?.());
/* copia al portapapeles la lista de lugares libres de la semana (desde hoy) para WhatsApp */
export function copiarDisponibles() {
  const lines = [`Horarios disponibles · ${estado.config.academia || ''}`.trim()];
  for (let i = 0; i < 6; i++) {
    const fecha = sumarDias(estado.lunesSemana, i),
      fechaTexto = formatearFecha(fecha);
    if (fechaTexto < HOY) continue;
    const its = lugaresDisponibles(fechaTexto);
    if (!its.length) continue;
    lines.push('', `*${DIAS_LARGOS[diaDeSemana(fecha)]} ${fechaCorta(fecha)}*`);
    for (const lugar of its) {
      const textos = textoDeLugar(lugar);
      lines.push(
        `• ${lugar.h} – ${textos.title}${textos.cat ? ' – ' + textos.cat.nombre : ''}${
          textos.est ? ' – ' + textos.est : ''
        }${textos.place ? ' – ' + textos.place : ''} (${textos.who})`
      );
    }
  }
  lines.push('', location.href.split('#')[0] + '#disponibles');
  navigator.clipboard.writeText(lines.join('\n')).then(
    () => mostrarAviso('Lista copiada'),
    () => mostrarAviso('No se pudo copiar')
  );
}
