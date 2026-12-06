/* Piezas compartidas por varias pantallas (etapas 5a y 5b).
   Qué hay: HOY (TODAY), el cartel (toast), nombres de instructores y alumnos (instName, fullN, nameOf, meId, splitN, resolver),
   y trozos de HTML que se repiten (pageH, notes, navBtns, weekLbl, offBtn, waLink, waAlu, frChips, filters).
   Usa: js/estado.js (S), js/util.js y js/reglas.js. No importa ninguna pantalla (así no hay imports en círculo).
   Lo usan: index.html y js/vistas/*.js. */
import { $, esc, ymd, add, fmtD, norm, opt, gid } from './util.js?v=1.3.0';
import { S } from './estado.js?v=1.3.0';
import { sedes, sede, frT, isAid, cats } from './reglas.js?v=1.3.0';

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
export const insts=()=>Object.entries(S.ag).sort((a,b)=>String(a[1].nombre||'').localeCompare(String(b[1].nombre||'')));
export function filters(){
  /* cada filtro se muestra como ficha si se agregó con "+ Filtro" o si tiene un valor elegido */
  const defs=[
    ['sede','Sede',opt('','Todas',S.f.sede)+sedes().map(s=>opt(s.id,s.nombre,S.f.sede)).join('')],
    ['inst','Instructor',opt('','Todos',S.f.inst)+insts().map(([id,a])=>opt(id,a.nombre||'Instructor',S.f.inst)).join('')],
    ['cat','Categoría',opt('','Todas',S.f.cat)+cats().map(c=>opt(c.id,c.nombre,S.f.cat)).join('')],
    ['rama','Juega en',opt('','Todas',S.f.rama)+opt('c','Caballeros',S.f.rama)+opt('d','Damas',S.f.rama)],
    ['estilo','Objetivo',opt('','Todas',S.f.estilo)+opt('comp','Competitivo',S.f.estilo)+opt('recr','Recreativo',S.f.estilo)]];
  const vis=d=>S.fOn.has(d[0])||!!S.f[d[0]];
  const chips=defs.filter(vis).map(([k,l,o])=>`<span class="fchip${S.f[k]?' on':''}"><label>${l}:<select data-f="${k}">${o}</select></label><button type="button" class="fx" data-fx="${k}" aria-label="Quitar filtro ${l}">✕</button></span>`).join('');
  const rest=defs.filter(d=>!vis(d));
  return chips+(rest.length?`<div class="fadd"><button type="button" class="ghost" data-fm aria-expanded="false" aria-haspopup="true">+ Filtro</button><div class="fmenu" hidden>${rest.map(([k,l])=>`<button type="button" data-fadd="${k}">${l}</button>`).join('')}</div></div>`:'');
}
/* separa un nombre completo: la última palabra es el apellido */
export const splitN=n=>{const w=String(n||'').trim().split(/\s+/).filter(Boolean);return w.length<2?{nombre:w.join(' '),apellido:''}:{nombre:w.slice(0,-1).join(' '),apellido:w[w.length-1]}};
/* busca alumnos por nombre y crea las fichas que falten */
export function resolver(catId){
  const pool=new Map(Object.entries(S.alu).map(([id,a])=>[norm(fullN(a)),id])),creates=[];
  const get=n=>{if(isAid(n)&&S.alu[n])return n;const k=norm(n);if(!k)return null;if(pool.has(k))return pool.get(k);const id=gid('a-');pool.set(k,id);creates.push([id,{...splitN(n),cat:catId||'',genero:'',obj:''}]);return id};
  return {get,creates};
}

/* WhatsApp de un alumno (solo staff): número de Argentina sin 0 ni 15 → se agrega 549 */
export const waNum=t=>{let d=String(t||'').replace(/\D/g,'');if(d.length===11&&d[0]==='0')d=d.slice(1);if(d.length===10)d='549'+d;else if(d.length===12&&d.startsWith('54'))d='549'+d.slice(2);return d.length>=8?d:''};
export const WA_IC='<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path fill="currentColor" d="M12 2a10 10 0 0 0-8.6 15.1L2 22l5-1.3A10 10 0 1 0 12 2Zm0 18.2c-1.5 0-3-.4-4.2-1.2l-.3-.2-3 .8.8-2.9-.2-.3A8.2 8.2 0 1 1 12 20.2Zm4.5-6.1c-.2-.1-1.5-.7-1.7-.8-.2-.1-.4-.1-.6.1l-.8 1c-.1.2-.3.2-.5.1a6.7 6.7 0 0 1-3.3-2.9c-.3-.4.2-.4.7-1.3.1-.2 0-.3 0-.4l-.8-1.8c-.2-.5-.4-.4-.6-.4h-.5a1 1 0 0 0-.7.3 3 3 0 0 0-.9 2.2 5.2 5.2 0 0 0 1.1 2.7 11.8 11.8 0 0 0 4.5 4c1.7.7 2.3.8 3.2.6.5-.1 1.5-.6 1.7-1.2.2-.6.2-1.1.2-1.2-.1-.1-.3-.2-.5-.3Z"/></svg>';
export const waAlu=(id,cls,label)=>{const a=S.alu[id],tel=waNum(a?.telefono);if(!tel)return '';const msg=`Hola ${String(a.nombre||'').trim()}, `,t=`WhatsApp a ${fullN(a)}`;
  return `<a class="${cls}" href="https://wa.me/${tel}?text=${esc(encodeURIComponent(msg))}" target="_blank" rel="noopener" aria-label="${esc(t)}" title="${esc(t)}">${label||WA_IC}</a>`};
