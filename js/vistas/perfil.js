/* Vista Mi perfil (etapa 5a): pantalla de solo lectura del instructor (WhatsApp, cuenta, clases cargadas y franjas).
   Qué exporta: dibujarPerfil (arma el HTML y lo pone en #main).
   Usa: js/estado.js (estado), js/util.js y js/comunes.js (avisosHtml, encabezadoPaginaHtml, fichasDeFranjas).
   2.0 (C1): se abre desde "Mis datos" del menú del perfil (js/navegacion.js); ya no hay una pestaña "Mi perfil".
   Lo llama: dibujar() en index.html cuando la pestaña es "perfil". */
import { $, escaparHtml, DIAS_CORTOS, DIAS_LARGOS } from '../util.js?v=2.3.0';
import { estado } from '../estado.js?v=2.3.0';
import { HOY, avisosHtml, encabezadoPaginaHtml, fichasDeFranjas } from '../comunes.js?v=2.3.0';

/* ---------- Mi perfil (instructor, solo lectura) ---------- */
export function dibujarPerfil() {
  const agenda = estado.agendas[estado.miIdInstructor];
  if (!agenda) {
    /* el Editor sin instructor vinculado también llega acá (menú del perfil → Mis datos): ve solo su cuenta */
    $('#main').innerHTML =
      avisosHtml() +
      encabezadoPaginaHtml('Mi perfil') +
      (estado.rol === 'admin'
        ? `<div class="set"><section class="card"><h2>${escaparHtml(estado.correo || 'Tu cuenta')}</h2>
  <p class="muted">Tu cuenta es de Editor y no tiene un perfil de instructor.</p></section></div>`
        : '<p class="note">Tu cuenta no tiene un perfil de instructor.</p>');
    return;
  }
  const franjas = (agenda.franjas || []).slice().sort((x, y) => x.dia - y.dia || x.desde - y.desde);
  $('#main').innerHTML =
    avisosHtml() +
    encabezadoPaginaHtml('Mi perfil', 'Estos datos los maneja el administrador.') +
    `<div class="set"><section class="card"><h2>${escaparHtml(agenda.nombre || 'Instructor')}</h2>
  <dl class="kv"><dt>WhatsApp</dt><dd>${escaparHtml(
    agenda.telefono || 'Sin cargar'
  )}</dd><dt>Cuenta</dt><dd>${escaparHtml(estado.correo)}</dd><dt>Clases ` +
    `cargadas</dt><dd>${
    Object.values(agenda.clases || {}).filter(c => !c.movidaDe && (!c.hasta || c.hasta >= HOY)).length
  }</dd></dl>
  <h3>Horas disponibles para clases nuevas</h3>
  ${
    franjas.length
      ? `<div class="frw">${DIAS_LARGOS.map(
          (n, d) => `<div class="frd"><b>${DIAS_CORTOS[d]}</b><div
  class="frl">${fichasDeFranjas(franjas, d, false) || '<span class="sub">Sin horario</span>'}</div></div>`
        ).join('')}</div><p
  class="sub">Solo podés cargar turnos dentro de estos horarios y sedes.</p>`
      : '<p class="muted">Sin franjas cargadas. Pedile al administrador que cargue tus horarios.</p>'
  }
  <p class="muted">Estos datos los maneja el administrador. Si hay que cambiar algo, avisale. Tus clases las cargás ` +
    `y ` +
    `editás vos desde Calendario.</p></section></div>`;
}
