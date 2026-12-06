/* Vista Semana (etapa 5d): la tarjeta "Próximas clases de hoy", las estadísticas y la grilla semanal (tarjetas de clase, carrusel de clases superpuestas, 📋 por día).
   Qué exporta: dibujarSemana (arma la pantalla en #main), openCx / closeCx / cancelRapida (la cancelación rápida de un turno vacío: cartelito y escritura),
   openDet (detalle de una tarjeta para el alumno en celular) e iniciarSemana (deja andando el cuadro de detalle).
   Usa: js/estado.js (S), js/util.js, js/reglas.js (occ, pass, nivel, canchas, permisos), js/firebase.js (saveAgenda), js/comunes.js (TODAY, filters, notes, pageH…) y dayText de js/vistas/disponibles.js.
   El diálogo de Clase (openClase) sigue en index.html hasta la etapa 5e: esta vista NO lo llama; los clics en tarjetas y casilleros salen de index.html. Las animaciones (marquesina y carrusel) viven en js/efectos.js.
   Lo llama: render() en index.html cuando la pestaña es "semana". */
import { $, esc, DN, DL, ymd, pd, add, wd, clone, fmtD, fmtLong, okColor } from '../util.js?v=1.3.0';
import { S } from '../estado.js?v=1.3.0';
import { EST, cupoOf, dispTxt, dispOcc, nivCat, hours, DUR, hm, mh, sede, isStaff, canEdit, canCreate, permitido, cubierta, occ, pass } from '../reglas.js?v=1.3.0';
import { saveAgenda } from '../firebase.js?v=1.3.0';
import { TODAY, instName, nameOf, toast, navBtns, weekLbl, pageH, notes, placeOf, filters } from '../comunes.js?v=1.3.0';
import { dayText } from './disponibles.js?v=1.3.0';

function dotsHtml(o){const n=o.cnt,cu=cupoOf(o.c);return Array.from({length:cu},(_,i)=>`<i class="${i<o.nFij?'on':i<n?'es':''}"></i>`).join('')+(n>cu?`<span class="more">+${n-cu}</span>`:'')}
function chip(o,cc){
  const k=nivCat(o.niv),ed=canEdit(o.iid);
  const where=sede(o.c.sede)?.nombre||'Sin sede';
  const rm=o.ex?.reemp||{};
  const attrs=ed?` data-i="${esc(o.iid)}" data-c="${esc(o.cid)}" data-d="${o.ds}" type="button"`:'';
  const tag=ed?'button':'div';
  const vac=!o.canc&&o.cnt===0&&isStaff();
  const dp=dispOcc(o);
  /* toque rápido: cancelar un turno vacío solo esa fecha (hoy o más adelante) */
  const qx=vac&&ed&&o.ds>=TODAY;
  /* cartelito (title) con todos los datos, solo sobre el texto; nombres de alumnos solo para el staff */
  const tl=[`${DN[(new Date(o.ds+'T12:00').getDay()+6)%7]} ${o.hora} · ${where}`,instName(o.iid),[k?.nombre,EST[o.obj]].filter(Boolean).join(' · '),o.canc?'Cancelada':vac?'Sin alumnos':'',dp?'⚠ '+dispTxt(dp):'',
    isStaff()&&o.al.length?'Alumnos: '+o.al.map(x=>rm[x]?`${nameOf(x)} (reemplaza a ${nameOf(rm[x])})`:nameOf(x)).join(', '):''].filter(Boolean).map(esc).join('&#10;');
  return (qx?`<div class="chw">`:'')+`<${tag} class="chip${o.canc?' canc':''}${vac?' vac':''}"${attrs}><span class="cw" title="${tl}">${hm(o.hora)%60?`<span class="ct">${esc(o.hora)}</span>`:''}<span class="mq"><span class="mi">${esc(where)}</span></span></span><span class="cn" title="${tl}">${dp?'<span class="dw" aria-label="Niveles dispares" role="img">⚠</span>':k?`<span class="cq" style="--c:${okColor(k.color)}"></span>`:''}<span class="mq"><span class="mi"><span class="nm">${esc(instName(o.iid))}</span>${k?`<span class="nvl"> · ${esc(k.nombre)}</span>`:''}</span></span></span><span class="dots" aria-label="${o.nFij} fijos y ${o.nEsp} esporádicos de ${cupoOf(o.c)} lugares">${dotsHtml(o)}${o.canc?'<em>Cancelada</em>':vac?'<em class="v">Sin alumnos</em>':EST[o.obj]?`<span class="tg">${EST[o.obj]}</span>`:''}${cc?`<span class="cc">${cc}</span>`:''}</span></${tag}>`+
    (qx?`<button type="button" class="cx" data-cx data-i="${esc(o.iid)}" data-c="${esc(o.cid)}" data-d="${o.ds}" data-h="${esc(o.hora)}" aria-haspopup="dialog" aria-expanded="false" aria-label="Cancelar la clase del ${esc(fmtLong(o.ds))} a las ${esc(o.hora)}" title="Cancelar solo esta fecha">✕</button></div>`:'');
}
/* cartelito para confirmar la cancelación rápida */
export const closeCx=()=>{const p=$('#cxp');if(p.hidden)return;p.hidden=true;S.cx=null;document.querySelectorAll('.cx[aria-expanded=true]').forEach(b=>b.setAttribute('aria-expanded','false'))};
export function openCx(b){
  closeCx();const x={iid:b.dataset.i,cid:b.dataset.c,ds:b.dataset.d,h:b.dataset.h};if(!canEdit(x.iid)||!S.ag[x.iid]?.clases?.[x.cid])return;S.cx=x;
  const p=$('#cxp');p.innerHTML=`<p><b>¿Cancelar la clase del ${esc(fmtLong(x.ds))} a las ${esc(x.h)}?</b></p><p class="sub">Solo esa fecha. El turno fijo sigue igual.</p><div class="acts"><button type="button" class="ghost" data-cxno>No</button><button type="button" class="dang" data-cxok>Cancelar clase</button></div>`;
  p.hidden=false;b.setAttribute('aria-expanded','true');
  const r=b.getBoundingClientRect(),w=p.offsetWidth,hh=p.offsetHeight;
  let left=Math.min(Math.max(16,r.right-w),innerWidth-16-w),top=r.bottom+6;if(top+hh>innerHeight-16)top=Math.max(16,r.top-6-hh);
  p.style.left=left+'px';p.style.top=top+'px';p.querySelector('[data-cxok]').focus({preventScroll:true});
}
export function cancelRapida(){
  const x=S.cx;closeCx();if(!x||!canEdit(x.iid)||!S.ag[x.iid])return;
  const k=x.cid+'|'+x.ds,a=clone(S.ag[x.iid]);a.exc=a.exc||{};const prev=a.exc[k]?clone(a.exc[k]):null;
  a.exc[k]={ausentes:[],extra:[],...(prev||{}),cancelada:true};
  saveAgenda(x.iid,a).then(()=>toast(`Clase del ${fmtLong(x.ds)} cancelada`,'Deshacer',()=>{
    const b=clone(S.ag[x.iid]);b.exc=b.exc||{};if(prev)b.exc[k]=prev;else delete b.exc[k];
    saveAgenda(x.iid,b,'Clase reactivada').catch(()=>{})})).catch(()=>{});
}
export function dibujarSemana(){
  const days=[0,1,2,3,4,5,6].map(i=>add(S.week,i));
  const narrow=matchMedia('(max-width:760px)').matches;
  const show=narrow?[S.day]:[0,1,2,3,4,5,6];
  const by={};let nCl=0,nAl=0,nFree=0,nCap=0;
  for(const d of days){const ds=ymd(d);for(const o of occ(ds)){if(!pass(o))continue;(by[ds+o.hora]=by[ds+o.hora]||[]).push(o);if(o.canc)continue;nFree+=Math.max(0,cupoOf(o.c)-o.cnt);if(o.cnt>0){nCl++;nAl+=o.cnt;nCap+=cupoOf(o.c)}}}
  const cc=canCreate();
  let g=`<div class="corner"></div>`+show.map(i=>{const d=days[i];return `<div class="dh${ymd(d)===TODAY?' today':''}"><b>${DN[i]}</b>${d.getDate()}${isStaff()&&dayText(ymd(d))?`<button type="button" class="dcp" data-cpd="${ymd(d)}" title="Copiar lugares libres" aria-label="Copiar lugares libres del ${DL[i]} ${d.getDate()}">📋</button>`:''}</div>`}).join('');
  /* filas siempre en punto; cada tarjeta ocupa 1 h desde su hora exacta (18:30 va de la mitad de las 18 a la mitad de las 19).
     Si una clase y media se pisa con otra, sube a la fila de su hora en punto; las que quedan en el mismo lugar forman un carrusel. */
  const hs=hours(),all=Object.values(by).flat();
  const h0=Math.min(hm(hs[0]),...all.map(o=>Math.floor(hm(o.hora)/60)*60)),h1=Math.max(hm(hs.at(-1))+60,...all.map(o=>Math.ceil((hm(o.hora)+DUR)/60)*60));
  const rows=[];for(let m=h0;m<h1;m+=60)rows.push(mh(m));
  const HH=76,srt=(a,b)=>hm(a.hora)-hm(b.hora)||String(sede(a.c.sede)?.nombre||'').localeCompare(String(sede(b.c.sede)?.nombre||''))||instName(a.iid).localeCompare(instName(b.iid));
  g+=`<div class="tcol">${rows.map(hr=>`<div class="th">${hr}<span class="th2">${mh(hm(hr)+30)}</span></div>`).join('')}</div>`;
  for(const i of show){const ds=ymd(days[i]);
    const canH=h=>cc&&(S.role==='admin'||permitido(S.myId,ds,h,S.f.sede||''));
    let bg='';
    for(const hr of rows){const hb=mh(hm(hr)+30),allOff=!cubierta(ds,hr,60);
      /* en el celular toda la hora es un solo botón que abre a la hora en punto (evita cargar 18:30 sin querer) */
      const canHr=narrow&&(canH(hr)||canH(hb));
      const half=(h,cls)=>{const can=narrow?canHr:canH(h),off=!allOff&&!cubierta(ds,h,30);return `<div class="half ${cls}${can?' can':''}${off?' off':''}" data-h="${narrow?hr:h}"></div>`};
      bg+=`<div class="hb${allOff?' off':''}">${half(hr,'t')}${half(hb,'b')}</div>`}
    /* posición de cada tarjeta: las y media que se pisan con otra suben a la hora en punto, hasta que no quede ninguna superposición */
    const l=Object.keys(by).filter(k=>k.slice(0,10)===ds).flatMap(k=>by[k]).sort(srt);let ev='';
    for(const o of l)o._p=hm(o.hora);
    for(let ch=true;ch;){ch=false;for(const o of l){if(o._p%60&&l.some(x=>x!==o&&Math.abs(x._p-o._p)<DUR)){o._p=Math.floor(o._p/60)*60;ch=true}}}
    const grs={};for(const o of l)(grs[o._p]=grs[o._p]||[]).push(o);
    for(const p of Object.keys(grs).map(Number).sort((a,b)=>a-b)){
      const gr=grs[p],top=(p-h0)/60*HH,st=`top:${top}px;height:${HH*DUR/60}px;left:0;width:100%`;
      if(gr.length===1){ev+=`<div class="ev" style="${st}">${chip(gr[0])}</div>`;continue}
      /* instructor: primero sus clases; después el orden de siempre */
      if(S.role==='inst')gr.sort((a,b)=>(b.iid===S.myId)-(a.iid===S.myId)||srt(a,b));
      const key=ds+'|'+p,n=gr.length,mem=S.car[key];let k=mem?gr.findIndex(o=>o.iid+'|'+o.cid===mem.id):0;if(k<0)k=Math.min(mem.i,n-1);
      const hl=p%60?mh(p):String(p/60);
      ev+=`<div class="ev car" style="${st}" role="group" aria-roledescription="carrusel" aria-label="${n} clases a las ${hl}" data-car="${key}">`+
        gr.map((o,x)=>`<div class="cs" data-id="${esc(o.iid+'|'+o.cid)}"${x===k?'':' hidden'}>${chip(o,`${x+1}/${n}`)}</div>`).join('')+
        `<div class="cnav"><button type="button" class="cv pv" data-cv="-1" aria-label="Clase anterior (${k+1} de ${n})">‹</button><span class="cc" aria-hidden="true">${k+1}/${n}</span><button type="button" class="cv nx" data-cv="1" aria-label="Clase siguiente (${k+1} de ${n})">›</button></div></div>`;
    }
    g+=`<div class="dcol" data-ds="${ds}">${bg}${ev}</div>`}
  const now=new Date(),nowM=now.getHours()*60+now.getMinutes();
  const hoy=occ(TODAY).filter(o=>pass(o)&&!o.canc&&o.cnt>0&&hm(o.hora)+DUR>nowM).sort((a,b)=>a.hora.localeCompare(b.hora)).slice(0,4);
  let cd='';if(hoy.length){const diff=hm(hoy[0].hora)-nowM;cd=diff<=0?'Hay una clase en curso':diff<60?`La próxima empieza en ${diff} min`:`La próxima empieza en ${Math.floor(diff/60)} h ${diff%60} min`}
  const nextCard=`<section class="card next span2 row2"><div class="ch"><h2>${S.myId&&S.f.inst===S.myId?'Tus próximas clases de hoy':'Próximas clases de hoy'}</h2><span class="sub">${DL[wd(now)]} ${fmtD(now)}</span></div>${hoy.length?`<p class="sub">${cd}</p>`+hoy.map((o,i)=>{const k=nivCat(o.niv),dp=dispOcc(o);return `<div class="nx"><span class="nt${i?'':' first'}">${o.hora}</span><div class="ni"><b>${esc(placeOf(o.c)||'Clase')}</b><span>${esc(instName(o.iid))}${dp?` · <span class="dw" role="img" aria-label="${esc(dispTxt(dp))}" title="${esc('⚠ '+dispTxt(dp))}">⚠</span>`:''}${k?(dp?'&nbsp;':' · ')+esc(k.nombre):''}${EST[o.obj]?' · '+EST[o.obj]:''}</span></div><span class="dots">${dotsHtml(o)}</span></div>`}).join(''):'<p class="empty">No quedan clases para hoy.</p>'}</section>`;
  const stat=(k,l,lime)=>`<section class="card stat st-sem"><span class="k${lime?' lime':''}">${k}</span><span class="sub">${l}</span></section>`;
  let empty='';
  if(S.ready&&S.role==='inst'&&S.myId&&!(S.ag[S.myId]?.franjas||[]).length)empty=`<p class="note">Todavía no tenés horarios asignados, así que no podés cargar turnos. Pedile al administrador que cargue tus franjas.</p>`;
  else if(S.ready&&!Object.keys(S.ag).length)empty=`<p class="note">Todavía no hay instructores cargados.${S.role==='admin'?' Agregalos en <a href="#ajustes">Ajustes</a>.':''}</p>`;
  $('#main').innerHTML=notes()+empty+pageH('Semana',`${weekLbl()} · ${S.f.sede?esc(sede(S.f.sede)?.nombre||''):'todas las sedes'}`)+
  `<div class="fl">${filters()}</div>
  <div class="bento">${nextCard}${stat(nCl,nCl===1?'clase esta semana':'clases esta semana')}${stat(nAl,nAl===1?'alumno anotado':'alumnos anotados')}${stat(nFree,nFree===1?'lugar libre':'lugares libres',true)}${stat(nCap?Math.round(nAl/nCap*100)+'%':'—','ocupación de cupos')}
  <section class="card span4"><div class="ch"><h2>Grilla semanal</h2><div class="legend"><span class="dots"><i class="on"></i></span>fijo<span class="dots"><i class="es"></i></span>esporádico<span class="dots"><i></i></span>libre<span class="lg-x"><span class="sw-off"></span>fuera de horario</span>${isStaff()?'<span class="lg-x">Tachado: cancelada o sin alumnos</span>':''}</div></div>
  <div class="gbar"><div class="acts">${navBtns()}<span class="wl">${weekLbl()}</span></div>${cc?'<button class="pri" data-a="nueva">+ Nueva clase</button>':''}</div>
  ${narrow?`<div class="days">${days.map((d,i)=>`<button class="dchip${i===S.day?' on':''}" data-day="${i}">${DN[i]} ${d.getDate()}</button>`).join('')}</div>`:''}
  <div class="scroll"><div class="grid" style="--n:${show.length};--hh:76px">${g}</div></div>
  ${cc?'<p class="hint">Tocá un casillero vacío para cargar una clase.</p>':''}</section></div>`;
}
export function openDet(ch){
  const t=ch.querySelector('.cw')?.getAttribute('title')||'';
  $('#cdetL').innerHTML=t.split('\n').filter(Boolean).map(x=>`<li>${esc(x)}</li>`).join('');
  const d=$('#cdet');try{d.showModal()}catch(e){d.setAttribute('open','')}
}
/* deja andando el cuadro de detalle: se cierra con la cruz o tocando afuera */
export function iniciarSemana(){
$('#cdet').addEventListener('click',e=>{const d=$('#cdet');if(e.target.closest('[data-cdet="x"]')||e.target===d){try{d.close()}catch(x){d.removeAttribute('open')}}});
}
