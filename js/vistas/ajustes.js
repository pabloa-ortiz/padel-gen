/* Vista Ajustes (etapa 5c, solo Editor): academia, cancelaciones, sedes (con canchas), colores de categorías, instructores con sus franjas y respaldo (descargar / importar).
   Qué exporta: dibujarAjustes (arma la pantalla en #main), sedeRow (una fila de sede, la usa "+ Agregar sede"), emailOf (correo de Google de un instructor),
   keepPf / openPf / renderInstCard (la ficha de instructor abierta: guardar lo escrito, abrirla, redibujarla), exportar (descargar respaldo) e importar (restaurar respaldo, escribe en Firebase).
   Usa: js/estado.js (S), js/util.js, js/reglas.js, js/firebase.js (commit, ref, aluOps, agendaOps) y js/comunes.js (TODAY, toast, notes, pageH, frChips, insts).
   Lo llama: render() en index.html cuando la pestaña es "ajustes"; los clics (saveCfg, saveSedes, frAdd, savePerfil, importar…) siguen en index.html y usan estas funciones. */
import { $, esc, DN, DL, pad, clone, opt, pl } from '../util.js?v=1.3.0';
import { S } from '../estado.js?v=1.3.0';
import { isAid, sedes, cats, capOf, cancRule, cancLbl, polTxt, mh } from '../reglas.js?v=1.3.0';
import { ref, aluOps, agendaOps, commit } from '../firebase.js?v=1.3.0';
import { TODAY, toast, notes, pageH, frChips, insts } from '../comunes.js?v=1.3.0';

/* ---------- Ajustes (solo Editor) ---------- */
const PAL=['#d4d4d4','#9bc53d','#fde74c','#fa7921','#e55934','#ff8fa3','#c77dff','#5bc0eb','#2ec4b6','#bdf500'];
export const emailOf=id=>Object.entries(S.staff).find(([,i])=>i===id)?.[0]||'';
const hourOpts=(sel,from,to)=>{let h='';for(let i=from;i<=to;i++)h+=opt(i,pad(i)+':00',sel);return h};
const halfOpts=(sel,from,to)=>{let h='';for(let i=from*2;i<=to*2;i++)h+=opt(i/2,mh(i*30),sel);return h};
export const sedeRow=s=>`<div class="row sede" data-id="${esc(s.id||'')}"><input class="sn" value="${esc(s.nombre||'')}" placeholder="Nombre de la sede" aria-label="Nombre de la sede"><input class="sc" type="number" min="0" max="50" inputmode="numeric" value="${s.id?(capOf(s.id)||''):''}" placeholder="Canchas" aria-label="Cantidad de canchas"><button type="button" class="ic" data-a="rmRow" aria-label="Quitar">×</button></div>`;
const catRow=k=>`<div class="row cat"><span class="cn-n"><span class="cq" style="--c:${k.color}"></span>${k.nombre}</span><div class="pal" role="radiogroup" aria-label="Color de ${k.nombre}">${PAL.map(c=>`<label class="sw-o" title="${c}"><input type="radio" name="cc-${k.id}" value="${c}"${c===k.color?' checked':''}><span style="--c:${c}"></span></label>`).join('')}</div></div>`;
export function dibujarAjustes(){
  S.dirty=false;
  const hi=+S.cfg.horaInicio||7,hf=+S.cfg.horaFin||23;let h='';
  h+=`<section class="card"><h2>Academia</h2><div class="fg"><label class="w">Nombre<input id="aN" value="${esc(S.cfg.academia||'')}"></label><label>Primera clase<select id="aI">${hourOpts(hi,5,14)}</select></label><label>Termina a las<select id="aF">${hourOpts(hf,15,24)}</select></label></div><div class="acts"><button class="pri" data-a="saveAcad">Guardar</button></div></section>`;
  const cr=cancRule(),cOpts=[...[12,13,14,15,16,17,18,19,20,21,22].map(x=>'d'+x),...[2,3,4,6,8,12,24,48].map(x=>'h'+x),'0'];if(!cOpts.includes(cr))cOpts.push(cr);
  h+=`<section class="card"><h2>Cancelaciones</h2><p class="muted">En "Mis horarios", el alumno puede tocar "Avisar que falto" hasta este plazo. Después el botón queda tachado y, al tocarlo, explica por qué y muestra la política. Vos y los instructores pueden marcar la falta siempre.</p><div class="fg"><label class="w">Plazo para avisar<select id="cH">${cOpts.map(v=>opt(v,cancLbl(v),cr)).join('')}</select></label><label class="w">Política de cancelaciones<textarea id="cP" rows="5">${esc(polTxt())}</textarea></label></div><p class="muted">Si borrás todo el texto, vuelve el de ejemplo.</p><div class="acts"><button class="pri" data-a="saveCanc">Guardar</button></div></section>`;
  h+=`<section class="card"><h2>Sedes</h2><p class="muted">La cantidad de canchas limita cuántos turnos pueden coincidir a la misma hora en esa sede, sumando todos los instructores. Vacío: sin límite.</p><div class="rows" id="sR">${sedes().map(sedeRow).join('')}</div><div class="acts"><button type="button" class="ghost" data-a="addSede">+ Agregar sede</button><button class="pri" data-a="saveSedes">Guardar sedes</button></div></section>`;
  h+=`<section class="card"><h2>Categorías</h2><p class="muted">Son fijas, de Inicial a 1ra. Las damas cuentan una categoría más para el nivel del turno (dama 6ta = 7ma cab). Elegí el color de cada una.</p><div class="rows" id="kR">${cats().map(catRow).join('')}</div><div class="acts"><button class="pri" data-a="saveCats">Guardar colores</button></div></section>`;
  h+=`<section class="card inst-card" id="instCard">${instCard()}</section>`;
  h+=`<section class="card"><h2>Respaldo</h2><p class="muted">Descargá una copia de todo (con nombres de alumnos) o restaurá una copia guardada. Importar reemplaza los datos con el mismo nombre.</p>
  <div class="acts"><button class="ghost" data-a="exportar">Descargar respaldo</button><label class="file">${S.confirmImp?'Elegido: '+esc(S.confirmImp.name):'Elegir archivo para importar'}<input type="file" id="impF" accept=".json,application/json"></label>${S.confirmImp?'<button class="dang" data-a="importar">Importar y reemplazar</button>':''}</div></section>`;
  h+=`<section class="card"><h2>Roles</h2><p><b>Editor (vos):</b> sedes, categorías, horarios, instructores con sus franjas y la agenda de todos.</p><p><b>Instructor:</b> ingresa con el correo de Google que le asignes, maneja sus propias clases y la lista de alumnos.</p><p><b>Alumno:</b> no necesita cuenta. Busca su nombre para ver sus horarios, o mira los lugares disponibles.</p></section>`;
  $('#main').innerHTML=notes()+pageH('Ajustes','Configuración general, sedes, categorías e instructores.')+`<div class="set">${h}</div>`;
}
export function keepPf(){const P=S.pf;if(!P)return;const v=id=>$(id)?.value;if(v('#pN')!=null)P.nombre=v('#pN');if(v('#pT')!=null)P.tel=v('#pT');if(v('#pE')!=null)P.em=v('#pE')}
export function openPf(id){const a=S.ag[id]||{};S.editInst=id;S.pf={id,nombre:a.nombre||'',tel:a.telefono||'',em:emailOf(id),fr:clone(a.franjas||[])};S.frE=null;S.frC=null;S.delInst=null}
export function renderInstCard(){keepPf();const c=$('#instCard');if(c)c.innerHTML=instCard()}
function instCard(){
  const rows=insts().map(([id,a])=>{const open=S.editInst===id&&S.pf,em=emailOf(id);
    return `<li class="irow${open?' open':''}"><button type="button" class="ihead" data-a="toggleInst" data-id="${esc(id)}" aria-expanded="${!!open}"><span class="in"><b>${esc(a.nombre||'Instructor')}</b><span class="sub">${pl(Object.keys(a.clases||{}).length,'clase','clases')} · ${pl((a.franjas||[]).length,'franja','franjas')} · ${em?esc(em):'sin cuenta asociada'}</span></span><span class="chev" aria-hidden="true">${open?'−':'+'}</span></button>${open?instBody(id):''}</li>`}).join('');
  return `<h2>Instructores</h2><p class="muted">Tocá un instructor para editar sus datos y sus horarios. Cada franja dice en qué sede puede dar clase; el color identifica la sede.</p>${S.role==='admin'&&S.email&&!S.staff[S.email]?`<p class="note">Si también das clases, poné tu correo (${esc(S.email)}) en tu ficha de instructor. Así vas a poder ver la app como la ve un instructor.</p>`:''}${rows?`<ul class="acc">${rows}</ul>`:'<p class="muted">Todavía no hay instructores.</p>'}<div class="acts"><button class="ghost" data-a="newInst">+ Agregar instructor</button></div>`;
}
function instBody(id){
  const P=S.pf,hi=+S.cfg.horaInicio||7,hf=+S.cfg.horaFin||23,E=S.frE;
  const days=DL.map((n,d)=>{const has=P.fr.some(z=>+z.dia===d);
    let x=`<div class="frd"><b>${DN[d]}</b><div class="frl">${frChips(P.fr,d,true)||'<span class="sub">Sin horario</span>'}</div><div class="fra"><button type="button" class="ic" data-a="frAdd" data-d="${d}" aria-label="Agregar franja el ${n.toLowerCase()}">+</button>${has?`<button type="button" class="linkb" data-a="frCopy" data-d="${d}">Copiar a…</button>`:''}</div></div>`;
    if(E&&E.dia===d){const z=E.z;x+=`<div class="fre"><div class="fg3"><label>Desde<select id="feA">${halfOpts(z.desde,hi,hf-1)}</select></label><label>Hasta<select id="feB">${halfOpts(z.hasta,hi+1,hf)}</select></label><label>Sede<select id="feS">${opt('','Cualquier sede',z.sede)}${sedes().map(x=>opt(x.id,x.nombre,z.sede)).join('')}</select></label></div>${E.err?`<p class="warn">${esc(E.err)}</p>`:''}<div class="acts"><button type="button" class="pri sm" data-a="frOk">Listo</button>${E.i!=null?'<button type="button" class="dang sm" data-a="frDel">Quitar</button>':''}<button type="button" class="linkb" data-a="frCancel">Cancelar</button></div></div>`}
    if(S.frC===d)x+=`<div class="fre"><span class="sub">Copiar los horarios del ${n.toLowerCase()} a (reemplaza los de esos días):</span><div class="aus">${DL.map((m,k)=>k===d?'':`<label><input type="checkbox" name="frcp" value="${k}"> ${m}</label>`).join('')}</div><div class="acts"><button type="button" class="pri sm" data-a="frCopyOk">Copiar</button><button type="button" class="linkb" data-a="frCancel">Cancelar</button></div></div>`;
    return x}).join('');
  return `<div class="ibody">
  <div class="fg"><label>Nombre visible<input id="pN" value="${esc(P.nombre)}"></label><label>WhatsApp (con código de país)<input id="pT" inputmode="tel" value="${esc(P.tel)}" placeholder="54 9 343 123 4567"></label>
  <label class="w">Correo de Google con el que ingresa<input id="pE" type="email" value="${esc(P.em)}" placeholder="nombre@gmail.com" autocomplete="off"></label></div>
  <h3>Horarios</h3><div class="frw">${days}</div>
  ${S.dirty?'<p class="sub">Hay cambios sin guardar.</p>':''}
  <div class="acts"><button type="button" class="dang" data-a="delInst" data-id="${esc(id)}">${S.delInst===id?'¿Seguro? Borra sus clases':'Eliminar instructor'}</button><span class="sp"></span><button type="button" class="ghost" data-a="toggleInst" data-id="${esc(id)}">Cerrar</button><button type="button" class="pri" data-a="savePerfil">Guardar cambios</button></div></div>`;
}
export function exportar(){
  const data={config:{main:S.cfg},instructores:S.inst,agendas:{},staff:{},alumnos:S.alu};
  for(const id in S.inst)data.agendas[id]={clases:S.ag[id]?.clases||{},exc:S.ag[id]?.exc||{}};
  for(const [m,i] of Object.entries(S.staff))data.staff[m]={instId:i};
  const url=URL.createObjectURL(new Blob([JSON.stringify(data,null,2)],{type:'application/json'}));
  const a=document.createElement('a');a.href=url;a.download=`respaldo-agenda-${TODAY}.json`;document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),2000);
}
export async function importar(){
  const d=S.confirmImp?.data;S.confirmImp=null;if(!d){dibujarAjustes();return}
  const ops=[];
  if(d.config?.main)ops.push(b=>b.set(ref('config','main'),clone(d.config.main)));
  for(const [id,p] of Object.entries(d.alumnos||{}))if(isAid(id)&&p?.nombre)ops.push(b=>aluOps(b,id,p));
  for(const [id,p] of Object.entries(d.instructores||{}))ops.push(b=>b.set(ref('instructores',id),clone({nombre:p.nombre||'Instructor',telefono:p.telefono||'',franjas:p.franjas||[]})));
  for(const id of Object.keys(d.instructores||{}))ops.push(b=>agendaOps(b,id,d.agendas?.[id]||{}));
  for(const [m,v] of Object.entries(d.staff||{}))ops.push(b=>b.set(ref('staff',m.toLowerCase()),{instId:String(v.instId||'')}));
  try{for(let i=0;i<ops.length;i+=150)await commit(b=>ops.slice(i,i+150).forEach(f=>f(b)));toast('Datos importados')}catch(e){}
  dibujarAjustes();
}
