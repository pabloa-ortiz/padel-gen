/* Vista Disponibles (etapa 5b): los lugares libres de la semana, con "Consultar" por WhatsApp y la lista para copiar.
   Qué exporta: dibujarDisponibles (arma la pantalla en #main), dispItems (los lugares libres de un día), dayText (texto de WhatsApp de un día, lo usa la grilla de Semana),
   openCpd (abre el cuadro "copiar lugares libres del día") y copyDisp (botón "Copiar lista para WhatsApp").
   Usa: js/estado.js (estado), js/util.js, js/reglas.js (clasesDelDia, pasaFiltros, cupo, canchas) y js/comunes.js (HOY, filtrosHtml, avisosHtml, encabezadoPaginaHtml, enlaceWhatsAppInstructor…).
   Lo llama: render() en index.html cuando la pestaña es "disponibles"; los clics (copiar, data-cpd) también salen de index.html. */
import { $, escaparHtml, DIAS_LARGOS, formatearFecha, parsearFecha, sumarDias, diaDeSemana, fechaCorta, fechaLarga, colorValido, pluralizar } from '../util.js?v=1.3.0';
import { estado } from '../estado.js?v=1.3.0';
import { OBJETIVOS, NOMBRES_CATEGORIA, DURACION_MIN, horaAMinutos, minutosAHora, seSuperponen, cupoDeClase, canchasDeSede, canchasOcupadas, nivelComoCategoria, clasesDelDia, pasaFiltros, sedePorId, listaSedes } from '../reglas.js?v=1.3.0';
import { HOY, nombreDeInstructor, mostrarAviso, avisosHtml, encabezadoPaginaHtml, textoSemana, botonesDeSemanaHtml, enlaceWhatsAppInstructor, filtrosHtml } from '../comunes.js?v=1.3.0';

/* ---------- Disponibles ---------- */
export function dispItems(ds){
  const w=diaDeSemana(parsearFecha(ds)),os=clasesDelDia(ds),items=[],seen=new Set();
  const nowM=ds===HOY?new Date().getHours()*60+new Date().getMinutes():-1,mine={};
  for(const o of os){if(o.canc||!pasaFiltros(o))continue;const cu=cupoDeClase(o.c),espN=Math.max(0,o.extra.length-o.reps.length);
    const fr=Math.max(0,cu-o.fijTot-espN),ot=Math.max(0,Math.min(cu-o.cnt-fr,o.aus.length-o.reps.length));
    if(fr>0||ot>0)items.push({h:o.hora,kind:'cupo',fr,ot,iid:o.iid,sede:o.c.sede,niv:o.niv,est:o.obj})}
  if(!estado.f.cat&&!estado.f.estilo&&!estado.f.rama)for(const [iid,a] of Object.entries(estado.ag)){
    if(estado.f.inst&&iid!==estado.f.inst)continue;
    for(const z of a.franjas||[]){
      if(+z.dia!==w)continue;
      if(estado.f.sede&&z.sede&&z.sede!==estado.f.sede)continue;
      /* cada 30 min desde el inicio de la franja; se ofrece una hora libre si no pisa un turno ni otra hora ya ofrecida del instructor */
      const ya=mine[iid]=mine[iid]||[];
      for(let m=Math.round(+z.desde*60);m+DURACION_MIN<=Math.round(+z.hasta*60);m+=30){const hh=minutosAHora(m);
        if(ya.some(x=>seSuperponen(x,hh))||os.some(o=>o.iid===iid&&!o.canc&&seSuperponen(o.hora,hh)))continue;
        if(z.sede&&canchasDeSede(z.sede)&&canchasOcupadas(ds,hh,z.sede)>=canchasDeSede(z.sede))continue;
        ya.push(hh);items.push({h:hh,kind:'libre',iid,sede:z.sede})}
    }
  }
  return items.filter(x=>horaAMinutos(x.h)>nowM).sort((a,b)=>a.h.localeCompare(b.h)||(a.kind==='cupo'?-1:1));
}
function itemText(x){
  const k=nivelComoCategoria(x.niv),sn=sedePorId(x.sede)?.nombre;
  const fr=x.fr?`${x.fr} ${x.fr===1?'lugar libre':'lugares libres'}`:'',ot=x.ot?`${x.ot} ${x.ot===1?'lugar':'lugares'} por única vez`:'';
  return {est:OBJETIVOS[x.est]||'',title:x.kind==='cupo'?(fr&&ot?`${fr} · ${x.ot} por única vez`:fr||`${ot} · reemplazo`):'Hora libre para clase nueva',once:!x.fr&&!!x.ot,cat:k,place:sn||(x.kind==='libre'?'Cualquier sede':''),who:nombreDeInstructor(x.iid)};
}
export function dibujarDisponibles(){
  const days=[0,1,2,3,4,5,6].map(i=>sumarDias(estado.week,i));let cards='',total=0;
  for(const d of days){const ds=formatearFecha(d);if(ds<HOY)continue;
    const its=dispItems(ds);total+=its.length;
    cards+=`<section class="card dg"><div class="ch"><h3>${DIAS_LARGOS[diaDeSemana(d)]}<small>${fechaCorta(d)}</small></h3><span class="sub">${its.length?pluralizar(its.length,'opción','opciones'):''}</span></div>${its.length?`<ul class="dl">${its.map(x=>{const t=itemText(x);
      const msg=`Hola ${t.who}, quiero consultar por ${t.once?'un lugar por única vez en ':''}la clase del ${fechaLarga(ds)} a las ${x.h}${t.cat||t.est?' ('+[t.cat?.nombre,t.est].filter(Boolean).join(', ')+')':''}.`;
      return `<li class="it"><span class="hh">${x.h}</span><div class="ii"><b>${escaparHtml(t.title)}</b>${t.cat||t.est?`<span class="bd">${t.cat?`<span class="badge" style="--c:${colorValido(t.cat.color)}">${escaparHtml(t.cat.nombre)}</span>`:''}${t.est?`<span class="badge e">${t.est}</span>`:''}</span>`:''}<span class="sub">${escaparHtml(t.place)}${t.place?' · ':''}con ${escaparHtml(t.who)}</span></div>${enlaceWhatsAppInstructor(x.iid,msg,'Consultar')}</li>`}).join('')}</ul>`:'<p class="empty" style="padding-bottom:14px">Sin lugares disponibles.</p>'}</section>`;
  }
  if(!cards)cards='<p class="empty">Esta semana ya pasó. Avanzá a la próxima.</p>';
  $('#main').innerHTML=avisosHtml()+encabezadoPaginaHtml('Lugares libres',`<b style="color:var(--lime)">${pluralizar(total,'opción','opciones')}</b> · ${textoSemana()}${estado.f.cat||estado.f.estilo?'':' · clases armadas y horas libres de los instructores'}`,botonesDeSemanaHtml()+'<button class="ghost" data-a="copiar">Copiar lista para WhatsApp</button>')+
  `<div class="fl">${filtrosHtml()}</div><div class="days-g">${cards}</div>`;
}
/* texto de WhatsApp con los lugares libres de un día (según los filtros de la grilla) */
export function dayText(ds){
  if(ds<HOY)return '';
  const its=dispItems(ds);if(!its.length)return '';
  const d=parsearFecha(ds),noI=!!estado.f.inst,L=[`🎾 *Lugares libres · ${DIAS_LARGOS[diaDeSemana(d)]} ${d.getDate()}/${d.getMonth()+1}*`];
  const gs=listaSedes().map(x=>({id:x.id,n:x.nombre,its:[]}));const cual={id:'',n:'Cualquier sede',its:[]};
  for(const x of its){(gs.find(g=>g.id===x.sede&&x.sede)||(x.kind==='libre'?cual:gs.find(g=>g.id===x.sede)||cual)).its.push(x)}
  let grupos=[...gs,cual].filter(g=>g.its.length);const titulos=grupos.length>1&&!estado.f.sede;
  if(!titulos&&grupos.length>1)grupos=[{n:'',its:grupos.flatMap(g=>g.its)}];
  const lg=n=>`${n} ${n===1?'lugar':'lugares'}`;
  for(const g of grupos){
    L.push('');if(titulos)L.push(`📍 *${g.n}*`);
    const quien=x=>noI?'':nombreDeInstructor(x.iid);
    for(const x of g.its.filter(x=>x.kind==='cupo')){
      const lug=x.fr&&x.ot?`${lg(x.fr)} + ${x.ot} solo ese día`:x.fr?lg(x.fr):`${lg(x.ot)} solo ese día`;
      L.push(`${x.fr?'🟢':'🟡'} ${[x.h,x.niv?NOMBRES_CATEGORIA[x.niv.cv-1]:'',OBJETIVOS[x.est]||'',lug,quien(x)].filter(Boolean).join(' · ')}`)}
    const por={};for(const x of g.its.filter(x=>x.kind==='libre'))(por[x.iid]=por[x.iid]||[]).push(x.h);
    for(const [iid,hs] of Object.entries(por))L.push(`🆕 ${[...hs.sort(),'Clase nueva',noI?'':nombreDeInstructor(iid)].filter(Boolean).join(' · ')}`);
  }
  L.push('',`👉 Ver y consultar: ${location.href.split('#')[0]}#disponibles`);
  return L.join('\n');
}
let cpdOpener=null;
export function openCpd(btn){
  const ds=btn.dataset.cpd,d=parsearFecha(ds),t=dayText(ds);if(!t)return;cpdOpener=btn;
  $('#cpdT').textContent=`Lugares libres · ${DIAS_LARGOS[diaDeSemana(d)]} ${d.getDate()}/${d.getMonth()+1}`;
  $('#cpdF').hidden=!(estado.f.sede||estado.f.inst||estado.f.cat||estado.f.estilo||estado.f.rama);
  $('#cpdT2').textContent=t;$('#cpd').dataset.t=t;
  const dl=$('#cpd');try{dl.showModal()}catch(e){dl.setAttribute('open','')}
}
function closeCpd(){const dl=$('#cpd');try{dl.close()}catch(e){dl.removeAttribute('open')}cpdOpener?.focus?.()}
$('#cpd').addEventListener('click',e=>{const dl=$('#cpd'),b=e.target.closest('[data-cpd2]');
  if(e.target===dl||b?.dataset.cpd2==='x'){closeCpd();return}
  if(b?.dataset.cpd2==='ok'){const t=dl.dataset.t;if(!t)return;
    (navigator.clipboard?.writeText?navigator.clipboard.writeText(t):Promise.reject()).then(()=>{closeCpd();mostrarAviso('Texto copiado')},()=>mostrarAviso('No se pudo copiar'))}});
$('#cpd').addEventListener('close',()=>cpdOpener?.focus?.());
export function copyDisp(){
  const lines=[`Horarios disponibles · ${estado.cfg.academia||''}`.trim()];
  for(let i=0;i<7;i++){const d=sumarDias(estado.week,i),ds=formatearFecha(d);if(ds<HOY)continue;const its=dispItems(ds);if(!its.length)continue;
    lines.push('',`*${DIAS_LARGOS[diaDeSemana(d)]} ${fechaCorta(d)}*`);
    for(const x of its){const t=itemText(x);lines.push(`• ${x.h} – ${t.title}${t.cat?' – '+t.cat.nombre:''}${t.est?' – '+t.est:''}${t.place?' – '+t.place:''} (${t.who})`)}}
  lines.push('',location.href.split('#')[0]+'#disponibles');
  navigator.clipboard.writeText(lines.join('\n')).then(()=>mostrarAviso('Lista copiada'),()=>mostrarAviso('No se pudo copiar'));
}
