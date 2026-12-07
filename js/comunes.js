/* Piezas compartidas por varias pantallas (etapas 5a y 5b).
   Qué hay: HOY (la fecha de hoy), el cartel (mostrarAviso), nombres de instructores y alumnos (nombreDeInstructor, nombreCompleto, nombreDeAlumno, idAlumnoActual, separarNombre, resolverAlumnos),
   y trozos de HTML que se repiten (encabezadoPaginaHtml, avisosHtml, botonesDeSemanaHtml, textoSemana, botonFaltaBloqueadoHtml, enlaceWhatsAppInstructor, enlaceWhatsAppAlumno, fichasDeFranjas, filtrosHtml).
   Usa: js/estado.js (estado), js/util.js y js/reglas.js. No importa ninguna pantalla (así no hay imports en círculo).
   Lo usan: index.html y js/vistas/*.js. */
import { $, escaparHtml, formatearFecha, sumarDias, fechaCorta, normalizarTexto, opcionHtml, crearId } from './util.js?v=1.3.0';
import { estado } from './estado.js?v=1.3.0';
import { listaSedes, sedePorId, textoHoraFranja, esIdDeAlumno, listaCategorias } from './reglas.js?v=1.3.0';

export const HOY=formatearFecha(new Date());
export const nombreDeInstructor=id=>estado.ag[id]?.nombre||'Instructor';
export const PALETA_SEDES=['#97C459','#85B7EB','#F0997B','#AFA9EC','#5DCAA5','#ED93B1','#FAC775'];
export const colorDeSede=sid=>{const i=listaSedes().findIndex(x=>x.id===sid);return i<0?'#B4B2A9':PALETA_SEDES[i%PALETA_SEDES.length]};
export const textoFranja=z=>`${textoHoraFranja(z.desde)}–${textoHoraFranja(z.hasta)} · ${sedePorId(z.sede)?.nombre||'Cualquier sede'}`;
export function fichasDeFranjas(frs,dia,editable){return (frs||[]).map((z,i)=>({z,i})).filter(x=>+x.z.dia===dia).sort((a,b)=>a.z.desde-b.z.desde)
  .map(({z,i})=>editable?`<button type="button" class="frc" style="--c:${colorDeSede(z.sede)}" data-a="frEdit" data-i="${i}" aria-label="Editar franja ${escaparHtml(textoFranja(z))}">${escaparHtml(textoFranja(z))}</button>`:`<span class="frc" style="--c:${colorDeSede(z.sede)}">${escaparHtml(textoFranja(z))}</span>`).join('')}
/* alumnos: nombre y apellido por separado; las fichas viejas pueden tener todo en "nombre" */
export const nombreCompleto=a=>[a?.nombre,a?.apellido].map(x=>String(x||'').trim()).filter(Boolean).join(' ');
const claveDeOrden=a=>normalizarTexto(a?.apellido?a.apellido+' '+a.nombre:a?.nombre);
export const compararAlumnos=(x,y)=>claveDeOrden(x).localeCompare(claveDeOrden(y),'es');
export const nombreDeAlumno=x=>nombreCompleto(estado.alu[x])||nombreCompleto(estado.aluPub[x])||(esIdDeAlumno(x)?'Alumno':String(x));
export const idAlumnoActual=()=>estado.me&&estado.me!=='nuevo'?estado.me:null;
export function mostrarAviso(t,btn,fn){const e=$('#toast');e.textContent=t;e.classList.toggle('act',!!btn);
  if(btn){const b=document.createElement('button');b.type='button';b.className='tb';b.textContent=btn;b.onclick=()=>{clearTimeout(mostrarAviso.t);e.classList.remove('on','act');fn()};e.append(b)}
  e.classList.add('on');clearTimeout(mostrarAviso.t);mostrarAviso.t=setTimeout(()=>e.classList.remove('on','act'),btn?6000:3500)}
export function botonesDeSemanaHtml(){return `<button class="ic" data-a="prev" aria-label="Semana anterior">‹</button><button class="ic" data-a="next" aria-label="Semana siguiente">›</button><button class="ghost" data-a="hoy">Hoy</button>`}
export const textoSemana=()=>`${fechaCorta(estado.week)} – ${fechaCorta(sumarDias(estado.week,6))}`;
export const encabezadoPaginaHtml=(t,sub,acts)=>`<div class="page-h"><div><h1>${t}</h1>${sub?`<p class="sub">${sub}</p>`:''}</div>${acts?`<div class="acts">${acts}</div>`:''}</div>`;
export function avisosHtml(){
  let h='';
  if(estado.setup)h+=`<p class="note">Falta configurar Firebase: completá <b>config.js</b> siguiendo la guía LEEME.md.</p>`;
  if(estado.note)h+=`<p class="note">${escaparHtml(estado.note)}</p>`;
  return h;
}
export const nombreDeSedeDeClase=c=>sedePorId(c.sede)?.nombre||'';
export const botonFaltaBloqueadoHtml=(cls,ds,hora,iid)=>`<button type="button" class="${cls} off" data-a="porque" data-i="${escaparHtml(iid)}" data-d="${ds}" data-h="${escaparHtml(hora)}" title="¿Por qué ya no puedo cancelar?">Avisar que falto</button>`;
export const enlaceWhatsAppInstructor=(iid,msg,label)=>{const tel=String(estado.ag[iid]?.telefono||'').replace(/\D/g,'');return tel.length>=8?`<a class="wa" href="https://wa.me/${tel}?text=${escaparHtml(encodeURIComponent(msg))}" target="_blank" rel="noopener">${label}</a>`:''};
export const listaInstructores=()=>Object.entries(estado.ag).sort((a,b)=>String(a[1].nombre||'').localeCompare(String(b[1].nombre||'')));
export function filtrosHtml(){
  /* cada filtro se muestra como ficha si se agregó con "+ Filtro" o si tiene un valor elegido */
  const defs=[
    ['sede','Sede',opcionHtml('','Todas',estado.f.sede)+listaSedes().map(s=>opcionHtml(s.id,s.nombre,estado.f.sede)).join('')],
    ['inst','Instructor',opcionHtml('','Todos',estado.f.inst)+listaInstructores().map(([id,a])=>opcionHtml(id,a.nombre||'Instructor',estado.f.inst)).join('')],
    ['cat','Categoría',opcionHtml('','Todas',estado.f.cat)+listaCategorias().map(c=>opcionHtml(c.id,c.nombre,estado.f.cat)).join('')],
    ['rama','Juega en',opcionHtml('','Todas',estado.f.rama)+opcionHtml('c','Caballeros',estado.f.rama)+opcionHtml('d','Damas',estado.f.rama)],
    ['estilo','Objetivo',opcionHtml('','Todas',estado.f.estilo)+opcionHtml('comp','Competitivo',estado.f.estilo)+opcionHtml('recr','Recreativo',estado.f.estilo)]];
  const vis=d=>estado.fOn.has(d[0])||!!estado.f[d[0]];
  const chips=defs.filter(vis).map(([k,l,o])=>`<span class="fchip${estado.f[k]?' on':''}"><label>${l}:<select data-f="${k}">${o}</select></label><button type="button" class="fx" data-fx="${k}" aria-label="Quitar filtro ${l}">✕</button></span>`).join('');
  const rest=defs.filter(d=>!vis(d));
  return chips+(rest.length?`<div class="fadd"><button type="button" class="ghost" data-fm aria-expanded="false" aria-haspopup="true">+ Filtro</button><div class="fmenu" hidden>${rest.map(([k,l])=>`<button type="button" data-fadd="${k}">${l}</button>`).join('')}</div></div>`:'');
}
/* separa un nombre completo: la última palabra es el apellido */
export const separarNombre=n=>{const w=String(n||'').trim().split(/\s+/).filter(Boolean);return w.length<2?{nombre:w.join(' '),apellido:''}:{nombre:w.slice(0,-1).join(' '),apellido:w[w.length-1]}};
/* busca alumnos por nombre y crea las fichas que falten */
export function resolverAlumnos(catId){
  const pool=new Map(Object.entries(estado.alu).map(([id,a])=>[normalizarTexto(nombreCompleto(a)),id])),creates=[];
  const get=n=>{if(esIdDeAlumno(n)&&estado.alu[n])return n;const k=normalizarTexto(n);if(!k)return null;if(pool.has(k))return pool.get(k);const id=crearId('a-');pool.set(k,id);creates.push([id,{...separarNombre(n),cat:catId||'',genero:'',obj:''}]);return id};
  return {get,creates};
}

/* WhatsApp de un alumno (solo staff): número de Argentina sin 0 ni 15 → se agrega 549 */
export const numeroWhatsApp=t=>{let d=String(t||'').replace(/\D/g,'');if(d.length===11&&d[0]==='0')d=d.slice(1);if(d.length===10)d='549'+d;else if(d.length===12&&d.startsWith('54'))d='549'+d.slice(2);return d.length>=8?d:''};
export const ICONO_WHATSAPP='<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path fill="currentColor" d="M12 2a10 10 0 0 0-8.6 15.1L2 22l5-1.3A10 10 0 1 0 12 2Zm0 18.2c-1.5 0-3-.4-4.2-1.2l-.3-.2-3 .8.8-2.9-.2-.3A8.2 8.2 0 1 1 12 20.2Zm4.5-6.1c-.2-.1-1.5-.7-1.7-.8-.2-.1-.4-.1-.6.1l-.8 1c-.1.2-.3.2-.5.1a6.7 6.7 0 0 1-3.3-2.9c-.3-.4.2-.4.7-1.3.1-.2 0-.3 0-.4l-.8-1.8c-.2-.5-.4-.4-.6-.4h-.5a1 1 0 0 0-.7.3 3 3 0 0 0-.9 2.2 5.2 5.2 0 0 0 1.1 2.7 11.8 11.8 0 0 0 4.5 4c1.7.7 2.3.8 3.2.6.5-.1 1.5-.6 1.7-1.2.2-.6.2-1.1.2-1.2-.1-.1-.3-.2-.5-.3Z"/></svg>';
export const enlaceWhatsAppAlumno=(id,cls,label)=>{const a=estado.alu[id],tel=numeroWhatsApp(a?.telefono);if(!tel)return '';const msg=`Hola ${String(a.nombre||'').trim()}, `,t=`WhatsApp a ${nombreCompleto(a)}`;
  return `<a class="${cls}" href="https://wa.me/${tel}?text=${escaparHtml(encodeURIComponent(msg))}" target="_blank" rel="noopener" aria-label="${escaparHtml(t)}" title="${escaparHtml(t)}">${label||ICONO_WHATSAPP}</a>`};
