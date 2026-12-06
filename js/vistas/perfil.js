/* Vista Mi perfil (etapa 5a): pantalla de solo lectura del instructor (WhatsApp, cuenta, clases cargadas y franjas).
   Qué exporta: dibujarPerfil (arma el HTML y lo pone en #main).
   Usa: js/estado.js (S), js/util.js y js/comunes.js (notes, pageH, frChips).
   Lo llama: render() en index.html cuando la pestaña es "perfil". */
import { $, esc, DN, DL } from '../util.js?v=1.3.0';
import { S } from '../estado.js?v=1.3.0';
import { notes, pageH, frChips } from '../comunes.js?v=1.3.0';

/* ---------- Mi perfil (instructor, solo lectura) ---------- */
export function dibujarPerfil(){
  const a=S.ag[S.myId];
  if(!a){$('#main').innerHTML=notes()+pageH('Mi perfil')+'<p class="note">Tu cuenta no tiene un perfil de instructor.</p>';return}
  const fr=(a.franjas||[]).slice().sort((x,y)=>x.dia-y.dia||x.desde-y.desde);
  $('#main').innerHTML=notes()+pageH('Mi perfil','Estos datos los maneja el administrador.')+`<div class="set"><section class="card"><h2>${esc(a.nombre||'Instructor')}</h2>
  <dl class="kv"><dt>WhatsApp</dt><dd>${esc(a.telefono||'Sin cargar')}</dd><dt>Cuenta</dt><dd>${esc(S.email)}</dd><dt>Clases cargadas</dt><dd>${Object.keys(a.clases||{}).length}</dd></dl>
  <h3>Horas disponibles para clases nuevas</h3>
  ${fr.length?`<div class="frw">${DL.map((n,d)=>`<div class="frd"><b>${DN[d]}</b><div class="frl">${frChips(fr,d,false)||'<span class="sub">Sin horario</span>'}</div></div>`).join('')}</div><p class="sub">Solo podés cargar turnos dentro de estos horarios y sedes.</p>`:'<p class="muted">Sin franjas cargadas. Pedile al administrador que cargue tus horarios.</p>'}
  <p class="muted">Estos datos los maneja el administrador. Si hay que cambiar algo, avisale. Tus clases las cargás y editás vos desde la pestaña Semana.</p></section></div>`;
}
