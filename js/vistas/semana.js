/* Vista Semana (etapa 5d): la tarjeta "Próximas clases de hoy", las estadísticas y la grilla semanal (tarjetas de clase, carrusel de clases superpuestas, 📋 por día).
   Qué exporta: dibujarSemana (arma la pantalla en #main), abrirCancelacionRapida / cerrarCancelacionRapida / confirmarCancelacionRapida (la cancelación rápida de un turno vacío: cartelito y escritura),
   abrirDetalleClase (detalle de una tarjeta para el alumno en celular) e iniciarSemana (deja andando el cuadro de detalle).
   Usa: js/estado.js (estado), js/util.js, js/reglas.js (clasesDelDia, pasaFiltros, nivel, canchas, permisos), js/firebase.js (guardarAgenda), js/comunes.js (HOY, filtrosHtml, avisosHtml, encabezadoPaginaHtml…) y textoDelDia de js/vistas/disponibles.js.
   El diálogo de Clase (abrirClase) sigue en index.html hasta la etapa 5e: esta vista NO lo llama; los clics en tarjetas y casilleros salen de index.html. Las animaciones (marquesina y carrusel) viven en js/efectos.js.
   Lo llama: dibujar() en index.html cuando la pestaña es "semana". */
import { $, escaparHtml, DIAS_CORTOS, DIAS_LARGOS, formatearFecha, parsearFecha, sumarDias, diaDeSemana, copiaProfunda, fechaCorta, fechaLarga, colorValido } from '../util.js?v=1.3.0';
import { estado } from '../estado.js?v=1.3.0';
import { OBJETIVOS, cupoDeClase, textoDispersion, dispersionDeClase, nivelComoCategoria, horasEnPunto, DURACION_MIN, horaAMinutos, minutosAHora, sedePorId, esStaff, puedeEditar, puedeCrear, permitidoEnFranja, horaCubierta, clasesDelDia, pasaFiltros } from '../reglas.js?v=1.3.0';
import { guardarAgenda } from '../firebase.js?v=1.3.0';
import { HOY, nombreDeInstructor, nombreDeAlumno, mostrarAviso, botonesDeSemanaHtml, textoSemana, encabezadoPaginaHtml, avisosHtml, nombreDeSedeDeClase, filtrosHtml } from '../comunes.js?v=1.3.0';
import { textoDelDia } from './disponibles.js?v=1.3.0';

function puntosDeCupoHtml(o){const n=o.cnt,cu=cupoDeClase(o.c);return Array.from({length:cu},(_,i)=>`<i class="${i<o.nFij?'on':i<n?'es':''}"></i>`).join('')+(n>cu?`<span class="more">+${n-cu}</span>`:'')}
function tarjetaDeClaseHtml(o,cc){
  const k=nivelComoCategoria(o.niv),ed=puedeEditar(o.iid);
  const where=sedePorId(o.c.sede)?.nombre||'Sin sede';
  const rm=o.ex?.reemp||{};
  const attrs=ed?` data-i="${escaparHtml(o.iid)}" data-c="${escaparHtml(o.cid)}" data-d="${o.ds}" type="button"`:'';
  const tag=ed?'button':'div';
  const vac=!o.canc&&o.cnt===0&&esStaff();
  const dp=dispersionDeClase(o);
  /* toque rápido: cancelar un turno vacío solo esa fecha (hoy o más adelante) */
  const qx=vac&&ed&&o.ds>=HOY;
  /* cartelito (title) con todos los datos, solo sobre el texto; nombres de alumnos solo para el staff */
  const tl=[`${DIAS_CORTOS[(new Date(o.ds+'T12:00').getDay()+6)%7]} ${o.hora} · ${where}`,nombreDeInstructor(o.iid),[k?.nombre,OBJETIVOS[o.obj]].filter(Boolean).join(' · '),o.canc?'Cancelada':vac?'Sin alumnos':'',dp?'⚠ '+textoDispersion(dp):'',
    esStaff()&&o.al.length?'Alumnos: '+o.al.map(x=>rm[x]?`${nombreDeAlumno(x)} (reemplaza a ${nombreDeAlumno(rm[x])})`:nombreDeAlumno(x)).join(', '):''].filter(Boolean).map(escaparHtml).join('&#10;');
  return (qx?`<div class="chw">`:'')+`<${tag} class="chip${o.canc?' canc':''}${vac?' vac':''}"${attrs}><span class="cw" title="${tl}">${horaAMinutos(o.hora)%60?`<span class="ct">${escaparHtml(o.hora)}</span>`:''}<span class="mq"><span class="mi">${escaparHtml(where)}</span></span></span><span class="cn" title="${tl}">${dp?'<span class="dw" aria-label="Niveles dispares" role="img">⚠</span>':k?`<span class="cq" style="--c:${colorValido(k.color)}"></span>`:''}<span class="mq"><span class="mi"><span class="nm">${escaparHtml(nombreDeInstructor(o.iid))}</span>${k?`<span class="nvl"> · ${escaparHtml(k.nombre)}</span>`:''}</span></span></span><span class="dots" aria-label="${o.nFij} fijos y ${o.nEsp} esporádicos de ${cupoDeClase(o.c)} lugares">${puntosDeCupoHtml(o)}${o.canc?'<em>Cancelada</em>':vac?'<em class="v">Sin alumnos</em>':OBJETIVOS[o.obj]?`<span class="tg">${OBJETIVOS[o.obj]}</span>`:''}${cc?`<span class="cc">${cc}</span>`:''}</span></${tag}>`+
    (qx?`<button type="button" class="cx" data-cx data-i="${escaparHtml(o.iid)}" data-c="${escaparHtml(o.cid)}" data-d="${o.ds}" data-h="${escaparHtml(o.hora)}" aria-haspopup="dialog" aria-expanded="false" aria-label="Cancelar la clase del ${escaparHtml(fechaLarga(o.ds))} a las ${escaparHtml(o.hora)}" title="Cancelar solo esta fecha">✕</button></div>`:'');
}
/* cartelito para confirmar la cancelación rápida */
export const cerrarCancelacionRapida=()=>{const p=$('#cxp');if(p.hidden)return;p.hidden=true;estado.cx=null;document.querySelectorAll('.cx[aria-expanded=true]').forEach(b=>b.setAttribute('aria-expanded','false'))};
export function abrirCancelacionRapida(b){
  cerrarCancelacionRapida();const x={iid:b.dataset.i,cid:b.dataset.c,ds:b.dataset.d,h:b.dataset.h};if(!puedeEditar(x.iid)||!estado.ag[x.iid]?.clases?.[x.cid])return;estado.cx=x;
  const p=$('#cxp');p.innerHTML=`<p><b>¿Cancelar la clase del ${escaparHtml(fechaLarga(x.ds))} a las ${escaparHtml(x.h)}?</b></p><p class="sub">Solo esa fecha. El turno fijo sigue igual.</p><div class="acts"><button type="button" class="ghost" data-cxno>No</button><button type="button" class="dang" data-cxok>Cancelar clase</button></div>`;
  p.hidden=false;b.setAttribute('aria-expanded','true');
  const r=b.getBoundingClientRect(),w=p.offsetWidth,hh=p.offsetHeight;
  let left=Math.min(Math.max(16,r.right-w),innerWidth-16-w),top=r.bottom+6;if(top+hh>innerHeight-16)top=Math.max(16,r.top-6-hh);
  p.style.left=left+'px';p.style.top=top+'px';p.querySelector('[data-cxok]').focus({preventScroll:true});
}
export function confirmarCancelacionRapida(){
  const x=estado.cx;cerrarCancelacionRapida();if(!x||!puedeEditar(x.iid)||!estado.ag[x.iid])return;
  const k=x.cid+'|'+x.ds,a=copiaProfunda(estado.ag[x.iid]);a.exc=a.exc||{};const prev=a.exc[k]?copiaProfunda(a.exc[k]):null;
  a.exc[k]={ausentes:[],extra:[],...(prev||{}),cancelada:true};
  guardarAgenda(x.iid,a).then(()=>mostrarAviso(`Clase del ${fechaLarga(x.ds)} cancelada`,'Deshacer',()=>{
    const b=copiaProfunda(estado.ag[x.iid]);b.exc=b.exc||{};if(prev)b.exc[k]=prev;else delete b.exc[k];
    guardarAgenda(x.iid,b,'Clase reactivada').catch(()=>{})})).catch(()=>{});
}
export function dibujarSemana(){
  const days=[0,1,2,3,4,5,6].map(i=>sumarDias(estado.week,i));
  const narrow=matchMedia('(max-width:760px)').matches;
  const show=narrow?[estado.day]:[0,1,2,3,4,5,6];
  const by={};let nCl=0,nAl=0,nFree=0,nCap=0;
  for(const d of days){const fechaTexto=formatearFecha(d);for(const o of clasesDelDia(fechaTexto)){if(!pasaFiltros(o))continue;(by[fechaTexto+o.hora]=by[fechaTexto+o.hora]||[]).push(o);if(o.canc)continue;nFree+=Math.max(0,cupoDeClase(o.c)-o.cnt);if(o.cnt>0){nCl++;nAl+=o.cnt;nCap+=cupoDeClase(o.c)}}}
  const cc=puedeCrear();
  let g=`<div class="corner"></div>`+show.map(i=>{const d=days[i];return `<div class="dh${formatearFecha(d)===HOY?' today':''}"><b>${DIAS_CORTOS[i]}</b>${d.getDate()}${esStaff()&&textoDelDia(formatearFecha(d))?`<button type="button" class="dcp" data-cpd="${formatearFecha(d)}" title="Copiar lugares libres" aria-label="Copiar lugares libres del ${DIAS_LARGOS[i]} ${d.getDate()}">📋</button>`:''}</div>`}).join('');
  /* filas siempre en punto; cada tarjeta ocupa 1 h desde su hora exacta (18:30 va de la mitad de las 18 a la mitad de las 19).
     Si una clase y media se pisa con otra, sube a la fila de su hora en punto; las que quedan en el mismo lugar forman un carrusel. */
  const hs=horasEnPunto(),all=Object.values(by).flat();
  const h0=Math.min(horaAMinutos(hs[0]),...all.map(o=>Math.floor(horaAMinutos(o.hora)/60)*60)),h1=Math.max(horaAMinutos(hs.at(-1))+60,...all.map(o=>Math.ceil((horaAMinutos(o.hora)+DURACION_MIN)/60)*60));
  const rows=[];for(let m=h0;m<h1;m+=60)rows.push(minutosAHora(m));
  const HH=76,srt=(a,b)=>horaAMinutos(a.hora)-horaAMinutos(b.hora)||String(sedePorId(a.c.sede)?.nombre||'').localeCompare(String(sedePorId(b.c.sede)?.nombre||''))||nombreDeInstructor(a.iid).localeCompare(nombreDeInstructor(b.iid));
  g+=`<div class="tcol">${rows.map(hr=>`<div class="th">${hr}<span class="th2">${minutosAHora(horaAMinutos(hr)+30)}</span></div>`).join('')}</div>`;
  for(const i of show){const fechaTexto=formatearFecha(days[i]);
    const canH=h=>cc&&(estado.role==='admin'||permitidoEnFranja(estado.myId,fechaTexto,h,estado.f.sede||''));
    let bg='';
    for(const hr of rows){const hb=minutosAHora(horaAMinutos(hr)+30),allOff=!horaCubierta(fechaTexto,hr,60);
      /* en el celular toda la hora es un solo botón que abre a la hora en punto (evita cargar 18:30 sin querer) */
      const canHr=narrow&&(canH(hr)||canH(hb));
      const half=(h,cls)=>{const can=narrow?canHr:canH(h),off=!allOff&&!horaCubierta(fechaTexto,h,30);return `<div class="half ${cls}${can?' can':''}${off?' off':''}" data-h="${narrow?hr:h}"></div>`};
      bg+=`<div class="hb${allOff?' off':''}">${half(hr,'t')}${half(hb,'b')}</div>`}
    /* posición de cada tarjeta: las y media que se pisan con otra suben a la hora en punto, hasta que no quede ninguna superposición */
    const l=Object.keys(by).filter(k=>k.slice(0,10)===fechaTexto).flatMap(k=>by[k]).sort(srt);let ev='';
    for(const o of l)o._p=horaAMinutos(o.hora);
    for(let ch=true;ch;){ch=false;for(const o of l){if(o._p%60&&l.some(x=>x!==o&&Math.abs(x._p-o._p)<DURACION_MIN)){o._p=Math.floor(o._p/60)*60;ch=true}}}
    const grs={};for(const o of l)(grs[o._p]=grs[o._p]||[]).push(o);
    for(const p of Object.keys(grs).map(Number).sort((a,b)=>a-b)){
      const gr=grs[p],top=(p-h0)/60*HH,st=`top:${top}px;height:${HH*DURACION_MIN/60}px;left:0;width:100%`;
      if(gr.length===1){ev+=`<div class="ev" style="${st}">${tarjetaDeClaseHtml(gr[0])}</div>`;continue}
      /* instructor: primero sus clases; después el orden de siempre */
      if(estado.role==='inst')gr.sort((a,b)=>(b.iid===estado.myId)-(a.iid===estado.myId)||srt(a,b));
      const key=fechaTexto+'|'+p,n=gr.length,mem=estado.car[key];let k=mem?gr.findIndex(o=>o.iid+'|'+o.cid===mem.id):0;if(k<0)k=Math.min(mem.i,n-1);
      const hl=p%60?minutosAHora(p):String(p/60);
      ev+=`<div class="ev car" style="${st}" role="group" aria-roledescription="carrusel" aria-label="${n} clases a las ${hl}" data-car="${key}">`+
        gr.map((o,x)=>`<div class="cs" data-id="${escaparHtml(o.iid+'|'+o.cid)}"${x===k?'':' hidden'}>${tarjetaDeClaseHtml(o,`${x+1}/${n}`)}</div>`).join('')+
        `<div class="cnav"><button type="button" class="cv pv" data-cv="-1" aria-label="Clase anterior (${k+1} de ${n})">‹</button><span class="cc" aria-hidden="true">${k+1}/${n}</span><button type="button" class="cv nx" data-cv="1" aria-label="Clase siguiente (${k+1} de ${n})">›</button></div></div>`;
    }
    g+=`<div class="dcol" data-ds="${fechaTexto}">${bg}${ev}</div>`}
  const now=new Date(),nowM=now.getHours()*60+now.getMinutes();
  const clasesDeHoy=clasesDelDia(HOY).filter(o=>pasaFiltros(o)&&!o.canc&&o.cnt>0&&horaAMinutos(o.hora)+DURACION_MIN>nowM).sort((a,b)=>a.hora.localeCompare(b.hora)).slice(0,4);
  let cd='';if(clasesDeHoy.length){const diff=horaAMinutos(clasesDeHoy[0].hora)-nowM;cd=diff<=0?'Hay una clase en curso':diff<60?`La próxima empieza en ${diff} min`:`La próxima empieza en ${Math.floor(diff/60)} h ${diff%60} min`}
  const nextCard=`<section class="card next span2 row2"><div class="ch"><h2>${estado.myId&&estado.f.inst===estado.myId?'Tus próximas clases de hoy':'Próximas clases de hoy'}</h2><span class="sub">${DIAS_LARGOS[diaDeSemana(now)]} ${fechaCorta(now)}</span></div>${clasesDeHoy.length?`<p class="sub">${cd}</p>`+clasesDeHoy.map((o,i)=>{const k=nivelComoCategoria(o.niv),dp=dispersionDeClase(o);return `<div class="nx"><span class="nt${i?'':' first'}">${o.hora}</span><div class="ni"><b>${escaparHtml(nombreDeSedeDeClase(o.c)||'Clase')}</b><span>${escaparHtml(nombreDeInstructor(o.iid))}${dp?` · <span class="dw" role="img" aria-label="${escaparHtml(textoDispersion(dp))}" title="${escaparHtml('⚠ '+textoDispersion(dp))}">⚠</span>`:''}${k?(dp?'&nbsp;':' · ')+escaparHtml(k.nombre):''}${OBJETIVOS[o.obj]?' · '+OBJETIVOS[o.obj]:''}</span></div><span class="dots">${puntosDeCupoHtml(o)}</span></div>`}).join(''):'<p class="empty">No quedan clases para hoy.</p>'}</section>`;
  const stat=(k,l,lime)=>`<section class="card stat st-sem"><span class="k${lime?' lime':''}">${k}</span><span class="sub">${l}</span></section>`;
  let empty='';
  if(estado.ready&&estado.role==='inst'&&estado.myId&&!(estado.ag[estado.myId]?.franjas||[]).length)empty=`<p class="note">Todavía no tenés horarios asignados, así que no podés cargar turnos. Pedile al administrador que cargue tus franjas.</p>`;
  else if(estado.ready&&!Object.keys(estado.ag).length)empty=`<p class="note">Todavía no hay instructores cargados.${estado.role==='admin'?' Agregalos en <a href="#ajustes">Ajustes</a>.':''}</p>`;
  $('#main').innerHTML=avisosHtml()+empty+encabezadoPaginaHtml('Semana',`${textoSemana()} · ${estado.f.sede?escaparHtml(sedePorId(estado.f.sede)?.nombre||''):'todas las sedes'}`)+
  `<div class="fl">${filtrosHtml()}</div>
  <div class="bento">${nextCard}${stat(nCl,nCl===1?'clase esta semana':'clases esta semana')}${stat(nAl,nAl===1?'alumno anotado':'alumnos anotados')}${stat(nFree,nFree===1?'lugar libre':'lugares libres',true)}${stat(nCap?Math.round(nAl/nCap*100)+'%':'—','ocupación de cupos')}
  <section class="card span4"><div class="ch"><h2>Grilla semanal</h2><div class="legend"><span class="dots"><i class="on"></i></span>fijo<span class="dots"><i class="es"></i></span>esporádico<span class="dots"><i></i></span>libre<span class="lg-x"><span class="sw-off"></span>fuera de horario</span>${esStaff()?'<span class="lg-x">Tachado: cancelada o sin alumnos</span>':''}</div></div>
  <div class="gbar"><div class="acts">${botonesDeSemanaHtml()}<span class="wl">${textoSemana()}</span></div>${cc?'<button class="pri" data-a="nueva">+ Nueva clase</button>':''}</div>
  ${narrow?`<div class="days">${days.map((d,i)=>`<button class="dchip${i===estado.day?' on':''}" data-day="${i}">${DIAS_CORTOS[i]} ${d.getDate()}</button>`).join('')}</div>`:''}
  <div class="scroll"><div class="grid" style="--n:${show.length};--hh:76px">${g}</div></div>
  ${cc?'<p class="hint">Tocá un casillero vacío para cargar una clase.</p>':''}</section></div>`;
}
export function abrirDetalleClase(ch){
  const t=ch.querySelector('.cw')?.getAttribute('title')||'';
  $('#cdetL').innerHTML=t.split('\n').filter(Boolean).map(x=>`<li>${escaparHtml(x)}</li>`).join('');
  const d=$('#cdet');try{d.showModal()}catch(e){d.setAttribute('open','')}
}
/* deja andando el cuadro de detalle: se cierra con la cruz o tocando afuera */
export function iniciarSemana(){
$('#cdet').addEventListener('click',e=>{const d=$('#cdet');if(e.target.closest('[data-cdet="x"]')||e.target===d){try{d.close()}catch(x){d.removeAttribute('open')}}});
}
