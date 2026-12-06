/* Vista Mis horarios (etapa 5a): la pantalla del alumno con su próxima clase, sus turnos fijos y la semana, con "Avisar que falto".
   Qué exporta: dibujarMisHorarios (arma el HTML y lo pone en #main).
   Usa: js/estado.js (S), js/util.js, js/reglas.js (occ, nivel, plazos) y js/comunes.js (TODAY, nameOf, offBtn, waLink…).
   Lo llama: render() en index.html cuando la pestaña es "mis". */
import { $, esc, DN, DL, ymd, pd, add, wd, fmtLong, pl } from '../util.js?v=1.3.0';
import { S } from '../estado.js?v=1.3.0';
import { EST, objOf, nivelOf, nivCat, DUR, hm, minsTo, cancOk, occ } from '../reglas.js?v=1.3.0';
import { TODAY, instName, nameOf, meId, placeOf, notes, pageH, navBtns, weekLbl, offBtn, waLink } from '../comunes.js?v=1.3.0';

/* ---------- Mis horarios (alumno) ---------- */
export function dibujarMisHorarios(){
  const id=meId();
  if(!id||!S.aluPub[id]){$('#main').innerHTML=notes()+pageH('Mis horarios')+`<p class="note">No encontramos tu nombre en la agenda. <button class="linkb" data-a="cambiar">Buscarlo de nuevo</button></p>`;return}
  const fixed=[];
  for(const [iid,a] of Object.entries(S.ag))for(const [cid,c] of Object.entries(a.clases||{})){
    if(c.tipo!=='esp'&&(c.ids||[]).includes(id)&&(!c.hasta||c.hasta>=TODAY))fixed.push({iid,c});
  }
  fixed.sort((x,y)=>x.c.dia-y.c.dia||String(x.c.hora).localeCompare(String(y.c.hora)));
  const now=new Date(),nowM=now.getHours()*60+now.getMinutes();let nx=null;
  for(let i=0;i<28&&!nx;i++){const ds=ymd(add(now,i));for(const o of occ(ds).filter(o=>o.al.includes(id)&&!o.canc).sort((a,b)=>a.hora.localeCompare(b.hora))){const m=hm(o.hora);if(i===0&&m+DUR<=nowM)continue;nx={o,ds,i,m};break}}
  let hero;
  if(nx){const {o,ds,i,m}=nx,k=nivCat(o.niv),diff=m-nowM;
    const cd=i===0?(diff<=0?'En curso':diff<60?`en ${diff} min`:`en ${Math.floor(diff/60)} h ${diff%60} min`):i===1?'mañana':`en ${i} días`;
    const dl=i===0?'Hoy':i===1?'Mañana':`${DL[wd(pd(ds))]} ${pd(ds).getDate()}`;
    const tel=String(S.ag[o.iid]?.telefono||'').replace(/\D/g,'');
    const msg=`Hola ${instName(o.iid)}, soy ${nameOf(id)}. Aviso que no voy a poder ir a la clase del ${fmtLong(ds)} a las ${o.hora}.`;
    hero=`<section class="card hero span2"><div class="top-r"><span>Tu próxima clase</span><span class="cd">${cd}</span></div>
    <div class="big"><span>${o.hora}</span><span>${dl}</span></div>
    <p>${esc(placeOf(o.c)||'Clase')} · con ${esc(instName(o.iid))}<br>${[k?esc(k.nombre):'',EST[o.obj]||'',o.fij.includes(id)?'turno fijo':o.reps.includes(id)?'reemplazo':'esporádico'].filter(Boolean).join(' · ')}</p>
    ${!cancOk(ds,o.hora)?offBtn('wa-d',ds,o.hora,o.iid):tel.length>=8?`<a class="wa-d" href="https://wa.me/${tel}?text=${esc(encodeURIComponent(msg))}" target="_blank" rel="noopener">Avisar que falto</a>`:''}</section>`;
  }else hero=`<section class="card span2"><h2>Sin clases próximas</h2><p class="sub">No tenés clases en las próximas semanas. Mirá los <a href="#disponibles">horarios disponibles</a>.</p></section>`;
  const fixedCard=`<section class="card span2"><div class="ch"><h2>Tus turnos fijos</h2><span class="sub">${pl(fixed.length,'turno','turnos')}</span></div>${fixed.length?`<ul class="fixed">${fixed.map(({iid,c})=>{const k=nivCat(nivelOf(c.ids||c.alumnos));return `<li><b>${DL[+c.dia]} ${esc(c.hora)}</b><span>${esc(placeOf(c))}</span><span class="sub">con ${esc(instName(iid))}${k?' · '+esc(k.nombre):''}${EST[objOf(c.ids||c.alumnos)]?' · '+EST[objOf(c.ids||c.alumnos)]:''}</span></li>`}).join('')}</ul>`:'<p class="empty">No tenés turnos fijos por ahora.</p>'}</section>`;
  let body='',n=0;
  for(let i=0;i<7;i++){const d=add(S.week,i),ds=ymd(d);if(ds<TODAY)continue;
    const its=occ(ds).filter(o=>o.al.includes(id)||o.aus.includes(id)).sort((a,b)=>a.hora.localeCompare(b.hora));
    for(const o of its){n++;
      const k=nivCat(o.niv),aus=o.aus.includes(id),rec=o.extra.includes(id),rp=o.reps.includes(id);
      const st=o.canc?'<span class="st no">Cancelada</span>':aus?'<span class="st au">Avisaste que faltás</span>':rp?'<span class="st rc">Reemplazo</span>':rec?'<span class="st rc">Esporádico</span>':'<span class="st ok">Confirmada</span>';
      const msg=`Hola ${instName(o.iid)}, soy ${nameOf(id)}. Aviso que no voy a poder ir a la clase del ${fmtLong(ds)} a las ${o.hora}.`;
      body+=`<li class="it"><span class="hh">${o.hora}<br><span class="sub">${DN[i]} ${d.getDate()}</span></span><div class="ii"><b>${esc(placeOf(o.c)||'Clase')}${st}</b><span class="sub">con ${esc(instName(o.iid))}${k?' · '+esc(k.nombre):''}${EST[o.obj]?' · '+EST[o.obj]:''}</span></div>${o.canc||aus||minsTo(ds,o.hora)<=0?'':cancOk(ds,o.hora)?waLink(o.iid,msg,'Avisar que falto'):offBtn('wa',ds,o.hora,o.iid)}</li>`;
    }
  }
  const week=`<section class="card span4"><div class="ch"><h2>Semana ${weekLbl()}</h2><div class="acts">${navBtns()}</div></div><p class="sub">${pl(n,'clase','clases')} en esta semana</p>${body?`<ul class="dl">${body}</ul>`:`<p class="empty">No tenés clases esta semana. Mirá los <a href="#disponibles">horarios disponibles</a>.</p>`}</section>`;
  $('#main').innerHTML=notes()+pageH(`Hola, ${esc(String(nameOf(id)).split(' ')[0])}`,`¿No sos ${esc(nameOf(id))}? <button class="linkb" data-a="cambiar">Cambiar</button>`)+`<div class="bento">${hero}${fixedCard}${week}</div>`;
}
