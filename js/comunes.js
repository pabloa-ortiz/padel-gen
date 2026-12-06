/* Piezas compartidas por varias pantallas (etapa 5a).
   Qué hay: HOY (TODAY), el cartel (toast), nombres de instructores y alumnos (instName, fullN, nameOf, meId),
   y trozos de HTML que se repiten (pageH, notes, navBtns, weekLbl, offBtn, waLink, frChips).
   Usa: js/estado.js (S), js/util.js y js/reglas.js. No importa ninguna pantalla (así no hay imports en círculo).
   Lo usan: index.html y js/vistas/*.js. */
import { $, esc, ymd, add, fmtD, norm } from './util.js?v=1.3.0';
import { S } from './estado.js?v=1.3.0';
import { sedes, sede, frT, isAid } from './reglas.js?v=1.3.0';

export const TODAY=ymd(new Date());
export const instName=id=>S.ag[id]?.nombre||'Instructor';
export const SPAL=['#97C459','#85B7EB','#F0997B','#AFA9EC','#5DCAA5','#ED93B1','#FAC775'];
export const sedeCol=sid=>{const i=sedes().findIndex(x=>x.id===sid);return i<0?'#B4B2A9':SPAL[i%SPAL.length]};
export const frLbl=z=>`${frT(z.desde)}–${frT(z.hasta)} · ${sede(z.sede)?.nombre||'Cualquier sede'}`;
export function frChips(frs,dia,editable){return (frs||[]).map((z,i)=>({z,i})).filter(x=>+x.z.dia===dia).sort((a,b)=>a.z.desde-b.z.desde)
  .map(({z,i})=>editable?`<button type="button" class="frc" style="--c:${sedeCol(z.sede)}" data-a="frEdit" data-i="${i}" aria-label="Editar franja ${esc(frLbl(z))}">${esc(frLbl(z))}</button>`:`<span class="frc" style="--c:${sedeCol(z.sede)}">${esc(frLbl(z))}</span>`).join('')}
/* alumnos: nombre y apellido por separado; las fichas viejas pueden tener todo en "nombre" */
export const fullN=a=>[a?.nombre,a?.apellido].map(x=>String(x||'').trim()).filter(Boolean).join(' ');
export const sortK=a=>norm(a?.apellido?a.apellido+' '+a.nombre:a?.nombre);
export const cmpAlu=(x,y)=>sortK(x).localeCompare(sortK(y),'es');
export const nameOf=x=>fullN(S.alu[x])||fullN(S.aluPub[x])||(isAid(x)?'Alumno':String(x));
export const meId=()=>S.me&&S.me!=='nuevo'?S.me:null;
export function toast(t,btn,fn){const e=$('#toast');e.textContent=t;e.classList.toggle('act',!!btn);
  if(btn){const b=document.createElement('button');b.type='button';b.className='tb';b.textContent=btn;b.onclick=()=>{clearTimeout(toast.t);e.classList.remove('on','act');fn()};e.append(b)}
  e.classList.add('on');clearTimeout(toast.t);toast.t=setTimeout(()=>e.classList.remove('on','act'),btn?6000:3500)}
export function navBtns(){return `<button class="ic" data-a="prev" aria-label="Semana anterior">‹</button><button class="ic" data-a="next" aria-label="Semana siguiente">›</button><button class="ghost" data-a="hoy">Hoy</button>`}
export const weekLbl=()=>`${fmtD(S.week)} – ${fmtD(add(S.week,6))}`;
export const pageH=(t,sub,acts)=>`<div class="page-h"><div><h1>${t}</h1>${sub?`<p class="sub">${sub}</p>`:''}</div>${acts?`<div class="acts">${acts}</div>`:''}</div>`;
export function notes(){
  let h='';
  if(S.setup)h+=`<p class="note">Falta configurar Firebase: completá <b>config.js</b> siguiendo la guía LEEME.md.</p>`;
  if(S.note)h+=`<p class="note">${esc(S.note)}</p>`;
  return h;
}
export const placeOf=c=>sede(c.sede)?.nombre||'';
export const offBtn=(cls,ds,hora,iid)=>`<button type="button" class="${cls} off" data-a="porque" data-i="${esc(iid)}" data-d="${ds}" data-h="${esc(hora)}" title="¿Por qué ya no puedo cancelar?">Avisar que falto</button>`;
export const waLink=(iid,msg,label)=>{const tel=String(S.ag[iid]?.telefono||'').replace(/\D/g,'');return tel.length>=8?`<a class="wa" href="https://wa.me/${tel}?text=${esc(encodeURIComponent(msg))}" target="_blank" rel="noopener">${label}</a>`:''};
