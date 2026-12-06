/* Vista Disponibles (etapa 5b): los lugares libres de la semana, con "Consultar" por WhatsApp y la lista para copiar.
   Qué exporta: dibujarDisponibles (arma la pantalla en #main), dispItems (los lugares libres de un día), dayText (texto de WhatsApp de un día, lo usa la grilla de Semana),
   openCpd (abre el cuadro "copiar lugares libres del día") y copyDisp (botón "Copiar lista para WhatsApp").
   Usa: js/estado.js (S), js/util.js, js/reglas.js (occ, pass, cupo, canchas) y js/comunes.js (TODAY, filters, notes, pageH, waLink…).
   Lo llama: render() en index.html cuando la pestaña es "disponibles"; los clics (copiar, data-cpd) también salen de index.html. */
import { $, esc, DL, ymd, pd, add, wd, fmtD, fmtLong, okColor, pl } from '../util.js?v=1.3.0';
import { S } from '../estado.js?v=1.3.0';
import { EST, CATN, DUR, hm, mh, solapa, cupoOf, capOf, ocupadas, nivCat, occ, pass, sede, sedes } from '../reglas.js?v=1.3.0';
import { TODAY, instName, toast, notes, pageH, weekLbl, navBtns, waLink, filters } from '../comunes.js?v=1.3.0';

/* ---------- Disponibles ---------- */
export function dispItems(ds){
  const w=wd(pd(ds)),os=occ(ds),items=[],seen=new Set();
  const nowM=ds===TODAY?new Date().getHours()*60+new Date().getMinutes():-1,mine={};
  for(const o of os){if(o.canc||!pass(o))continue;const cu=cupoOf(o.c),espN=Math.max(0,o.extra.length-o.reps.length);
    const fr=Math.max(0,cu-o.fijTot-espN),ot=Math.max(0,Math.min(cu-o.cnt-fr,o.aus.length-o.reps.length));
    if(fr>0||ot>0)items.push({h:o.hora,kind:'cupo',fr,ot,iid:o.iid,sede:o.c.sede,niv:o.niv,est:o.obj})}
  if(!S.f.cat&&!S.f.estilo&&!S.f.rama)for(const [iid,a] of Object.entries(S.ag)){
    if(S.f.inst&&iid!==S.f.inst)continue;
    for(const z of a.franjas||[]){
      if(+z.dia!==w)continue;
      if(S.f.sede&&z.sede&&z.sede!==S.f.sede)continue;
      /* cada 30 min desde el inicio de la franja; se ofrece una hora libre si no pisa un turno ni otra hora ya ofrecida del instructor */
      const ya=mine[iid]=mine[iid]||[];
      for(let m=Math.round(+z.desde*60);m+DUR<=Math.round(+z.hasta*60);m+=30){const hh=mh(m);
        if(ya.some(x=>solapa(x,hh))||os.some(o=>o.iid===iid&&!o.canc&&solapa(o.hora,hh)))continue;
        if(z.sede&&capOf(z.sede)&&ocupadas(ds,hh,z.sede)>=capOf(z.sede))continue;
        ya.push(hh);items.push({h:hh,kind:'libre',iid,sede:z.sede})}
    }
  }
  return items.filter(x=>hm(x.h)>nowM).sort((a,b)=>a.h.localeCompare(b.h)||(a.kind==='cupo'?-1:1));
}
function itemText(x){
  const k=nivCat(x.niv),sn=sede(x.sede)?.nombre;
  const fr=x.fr?`${x.fr} ${x.fr===1?'lugar libre':'lugares libres'}`:'',ot=x.ot?`${x.ot} ${x.ot===1?'lugar':'lugares'} por única vez`:'';
  return {est:EST[x.est]||'',title:x.kind==='cupo'?(fr&&ot?`${fr} · ${x.ot} por única vez`:fr||`${ot} · reemplazo`):'Hora libre para clase nueva',once:!x.fr&&!!x.ot,cat:k,place:sn||(x.kind==='libre'?'Cualquier sede':''),who:instName(x.iid)};
}
export function dibujarDisponibles(){
  const days=[0,1,2,3,4,5,6].map(i=>add(S.week,i));let cards='',total=0;
  for(const d of days){const ds=ymd(d);if(ds<TODAY)continue;
    const its=dispItems(ds);total+=its.length;
    cards+=`<section class="card dg"><div class="ch"><h3>${DL[wd(d)]}<small>${fmtD(d)}</small></h3><span class="sub">${its.length?pl(its.length,'opción','opciones'):''}</span></div>${its.length?`<ul class="dl">${its.map(x=>{const t=itemText(x);
      const msg=`Hola ${t.who}, quiero consultar por ${t.once?'un lugar por única vez en ':''}la clase del ${fmtLong(ds)} a las ${x.h}${t.cat||t.est?' ('+[t.cat?.nombre,t.est].filter(Boolean).join(', ')+')':''}.`;
      return `<li class="it"><span class="hh">${x.h}</span><div class="ii"><b>${esc(t.title)}</b>${t.cat||t.est?`<span class="bd">${t.cat?`<span class="badge" style="--c:${okColor(t.cat.color)}">${esc(t.cat.nombre)}</span>`:''}${t.est?`<span class="badge e">${t.est}</span>`:''}</span>`:''}<span class="sub">${esc(t.place)}${t.place?' · ':''}con ${esc(t.who)}</span></div>${waLink(x.iid,msg,'Consultar')}</li>`}).join('')}</ul>`:'<p class="empty" style="padding-bottom:14px">Sin lugares disponibles.</p>'}</section>`;
  }
  if(!cards)cards='<p class="empty">Esta semana ya pasó. Avanzá a la próxima.</p>';
  $('#main').innerHTML=notes()+pageH('Lugares libres',`<b style="color:var(--lime)">${pl(total,'opción','opciones')}</b> · ${weekLbl()}${S.f.cat||S.f.estilo?'':' · clases armadas y horas libres de los instructores'}`,navBtns()+'<button class="ghost" data-a="copiar">Copiar lista para WhatsApp</button>')+
  `<div class="fl">${filters()}</div><div class="days-g">${cards}</div>`;
}
/* texto de WhatsApp con los lugares libres de un día (según los filtros de la grilla) */
export function dayText(ds){
  if(ds<TODAY)return '';
  const its=dispItems(ds);if(!its.length)return '';
  const d=pd(ds),noI=!!S.f.inst,L=[`🎾 *Lugares libres · ${DL[wd(d)]} ${d.getDate()}/${d.getMonth()+1}*`];
  const gs=sedes().map(x=>({id:x.id,n:x.nombre,its:[]}));const cual={id:'',n:'Cualquier sede',its:[]};
  for(const x of its){(gs.find(g=>g.id===x.sede&&x.sede)||(x.kind==='libre'?cual:gs.find(g=>g.id===x.sede)||cual)).its.push(x)}
  let grupos=[...gs,cual].filter(g=>g.its.length);const titulos=grupos.length>1&&!S.f.sede;
  if(!titulos&&grupos.length>1)grupos=[{n:'',its:grupos.flatMap(g=>g.its)}];
  const lg=n=>`${n} ${n===1?'lugar':'lugares'}`;
  for(const g of grupos){
    L.push('');if(titulos)L.push(`📍 *${g.n}*`);
    const quien=x=>noI?'':instName(x.iid);
    for(const x of g.its.filter(x=>x.kind==='cupo')){
      const lug=x.fr&&x.ot?`${lg(x.fr)} + ${x.ot} solo ese día`:x.fr?lg(x.fr):`${lg(x.ot)} solo ese día`;
      L.push(`${x.fr?'🟢':'🟡'} ${[x.h,x.niv?CATN[x.niv.cv-1]:'',EST[x.est]||'',lug,quien(x)].filter(Boolean).join(' · ')}`)}
    const por={};for(const x of g.its.filter(x=>x.kind==='libre'))(por[x.iid]=por[x.iid]||[]).push(x.h);
    for(const [iid,hs] of Object.entries(por))L.push(`🆕 ${[...hs.sort(),'Clase nueva',noI?'':instName(iid)].filter(Boolean).join(' · ')}`);
  }
  L.push('',`👉 Ver y consultar: ${location.href.split('#')[0]}#disponibles`);
  return L.join('\n');
}
let cpdOpener=null;
export function openCpd(btn){
  const ds=btn.dataset.cpd,d=pd(ds),t=dayText(ds);if(!t)return;cpdOpener=btn;
  $('#cpdT').textContent=`Lugares libres · ${DL[wd(d)]} ${d.getDate()}/${d.getMonth()+1}`;
  $('#cpdF').hidden=!(S.f.sede||S.f.inst||S.f.cat||S.f.estilo||S.f.rama);
  $('#cpdT2').textContent=t;$('#cpd').dataset.t=t;
  const dl=$('#cpd');try{dl.showModal()}catch(e){dl.setAttribute('open','')}
}
function closeCpd(){const dl=$('#cpd');try{dl.close()}catch(e){dl.removeAttribute('open')}cpdOpener?.focus?.()}
$('#cpd').addEventListener('click',e=>{const dl=$('#cpd'),b=e.target.closest('[data-cpd2]');
  if(e.target===dl||b?.dataset.cpd2==='x'){closeCpd();return}
  if(b?.dataset.cpd2==='ok'){const t=dl.dataset.t;if(!t)return;
    (navigator.clipboard?.writeText?navigator.clipboard.writeText(t):Promise.reject()).then(()=>{closeCpd();toast('Texto copiado')},()=>toast('No se pudo copiar'))}});
$('#cpd').addEventListener('close',()=>cpdOpener?.focus?.());
export function copyDisp(){
  const lines=[`Horarios disponibles · ${S.cfg.academia||''}`.trim()];
  for(let i=0;i<7;i++){const d=add(S.week,i),ds=ymd(d);if(ds<TODAY)continue;const its=dispItems(ds);if(!its.length)continue;
    lines.push('',`*${DL[wd(d)]} ${fmtD(d)}*`);
    for(const x of its){const t=itemText(x);lines.push(`• ${x.h} – ${t.title}${t.cat?' – '+t.cat.nombre:''}${t.est?' – '+t.est:''}${t.place?' – '+t.place:''} (${t.who})`)}}
  lines.push('',location.href.split('#')[0]+'#disponibles');
  navigator.clipboard.writeText(lines.join('\n')).then(()=>toast('Lista copiada'),()=>toast('No se pudo copiar'));
}
