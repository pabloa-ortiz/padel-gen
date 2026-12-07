/* Vista Mis horarios (etapa 5a): la pantalla del alumno con su próxima clase, sus turnos fijos y la semana, con "Avisar que falto".
   Qué exporta: dibujarMisHorarios (arma el HTML y lo pone en #main).
   Usa: js/estado.js (estado), js/util.js, js/reglas.js (clasesDelDia, nivel, plazos) y js/comunes.js (HOY, nombreDeAlumno, botonFaltaBloqueadoHtml, enlaceWhatsAppInstructor…).
   Lo llama: dibujar() en index.html cuando la pestaña es "mis". */
import { $, escaparHtml, DIAS_CORTOS, DIAS_LARGOS, formatearFecha, parsearFecha, sumarDias, diaDeSemana, fechaLarga, pluralizar } from '../util.js?v=1.3.0';
import { estado } from '../estado.js?v=1.3.0';
import { OBJETIVOS, objetivoDeGrupo, nivelDelGrupo, nivelComoCategoria, DURACION_MIN, horaAMinutos, minutosHastaClase, aunSePuedeAvisar, clasesDelDia } from '../reglas.js?v=1.3.0';
import { HOY, nombreDeInstructor, nombreDeAlumno, idAlumnoActual, nombreDeSedeDeClase, avisosHtml, encabezadoPaginaHtml, botonesDeSemanaHtml, textoSemana, botonFaltaBloqueadoHtml, enlaceWhatsAppInstructor } from '../comunes.js?v=1.3.0';

/* ---------- Mis horarios (alumno) ---------- */
export function dibujarMisHorarios(){
  const id=idAlumnoActual();
  if(!id||!estado.aluPub[id]){$('#main').innerHTML=avisosHtml()+encabezadoPaginaHtml('Mis horarios')+`<p class="note">No encontramos tu nombre en la agenda. <button class="linkb" data-a="cambiar">Buscarlo de nuevo</button></p>`;return}
  const fixed=[];
  for(const [idInstructor,a] of Object.entries(estado.ag))for(const [idClase,c] of Object.entries(a.clases||{})){
    if(c.tipo!=='esp'&&(c.ids||[]).includes(id)&&(!c.hasta||c.hasta>=HOY))fixed.push({iid:idInstructor,c});
  }
  fixed.sort((x,y)=>x.c.dia-y.c.dia||String(x.c.hora).localeCompare(String(y.c.hora)));
  const now=new Date(),nowM=now.getHours()*60+now.getMinutes();let nx=null;
  for(let i=0;i<28&&!nx;i++){const fechaTexto=formatearFecha(sumarDias(now,i));for(const o of clasesDelDia(fechaTexto).filter(o=>o.al.includes(id)&&!o.canc).sort((a,b)=>a.hora.localeCompare(b.hora))){const m=horaAMinutos(o.hora);if(i===0&&m+DURACION_MIN<=nowM)continue;nx={o,ds:fechaTexto,i,m};break}}
  let hero;
  if(nx){const {o,ds:fechaTexto,i,m}=nx,k=nivelComoCategoria(o.niv),diff=m-nowM;
    const cd=i===0?(diff<=0?'En curso':diff<60?`en ${diff} min`:`en ${Math.floor(diff/60)} h ${diff%60} min`):i===1?'mañana':`en ${i} días`;
    const dl=i===0?'Hoy':i===1?'Mañana':`${DIAS_LARGOS[diaDeSemana(parsearFecha(fechaTexto))]} ${parsearFecha(fechaTexto).getDate()}`;
    const tel=String(estado.ag[o.iid]?.telefono||'').replace(/\D/g,'');
    const msg=`Hola ${nombreDeInstructor(o.iid)}, soy ${nombreDeAlumno(id)}. Aviso que no voy a poder ir a la clase del ${fechaLarga(fechaTexto)} a las ${o.hora}.`;
    hero=`<section class="card hero span2"><div class="top-r"><span>Tu próxima clase</span><span class="cd">${cd}</span></div>
    <div class="big"><span>${o.hora}</span><span>${dl}</span></div>
    <p>${escaparHtml(nombreDeSedeDeClase(o.c)||'Clase')} · con ${escaparHtml(nombreDeInstructor(o.iid))}<br>${[k?escaparHtml(k.nombre):'',OBJETIVOS[o.obj]||'',o.fij.includes(id)?'turno fijo':o.reps.includes(id)?'reemplazo':'esporádico'].filter(Boolean).join(' · ')}</p>
    ${!aunSePuedeAvisar(fechaTexto,o.hora)?botonFaltaBloqueadoHtml('wa-d',fechaTexto,o.hora,o.iid):tel.length>=8?`<a class="wa-d" href="https://wa.me/${tel}?text=${escaparHtml(encodeURIComponent(msg))}" target="_blank" rel="noopener">Avisar que falto</a>`:''}</section>`;
  }else hero=`<section class="card span2"><h2>Sin clases próximas</h2><p class="sub">No tenés clases en las próximas semanas. Mirá los <a href="#disponibles">horarios disponibles</a>.</p></section>`;
  const fixedCard=`<section class="card span2"><div class="ch"><h2>Tus turnos fijos</h2><span class="sub">${pluralizar(fixed.length,'turno','turnos')}</span></div>${fixed.length?`<ul class="fixed">${fixed.map(({iid:idInstructor,c})=>{const k=nivelComoCategoria(nivelDelGrupo(c.ids||c.alumnos));return `<li><b>${DIAS_LARGOS[+c.dia]} ${escaparHtml(c.hora)}</b><span>${escaparHtml(nombreDeSedeDeClase(c))}</span><span class="sub">con ${escaparHtml(nombreDeInstructor(idInstructor))}${k?' · '+escaparHtml(k.nombre):''}${OBJETIVOS[objetivoDeGrupo(c.ids||c.alumnos)]?' · '+OBJETIVOS[objetivoDeGrupo(c.ids||c.alumnos)]:''}</span></li>`}).join('')}</ul>`:'<p class="empty">No tenés turnos fijos por ahora.</p>'}</section>`;
  let body='',n=0;
  for(let i=0;i<7;i++){const d=sumarDias(estado.week,i),fechaTexto=formatearFecha(d);if(fechaTexto<HOY)continue;
    const its=clasesDelDia(fechaTexto).filter(o=>o.al.includes(id)||o.aus.includes(id)).sort((a,b)=>a.hora.localeCompare(b.hora));
    for(const o of its){n++;
      const k=nivelComoCategoria(o.niv),aus=o.aus.includes(id),rec=o.extra.includes(id),rp=o.reps.includes(id);
      const st=o.canc?'<span class="st no">Cancelada</span>':aus?'<span class="st au">Avisaste que faltás</span>':rp?'<span class="st rc">Reemplazo</span>':rec?'<span class="st rc">Esporádico</span>':'<span class="st ok">Confirmada</span>';
      const msg=`Hola ${nombreDeInstructor(o.iid)}, soy ${nombreDeAlumno(id)}. Aviso que no voy a poder ir a la clase del ${fechaLarga(fechaTexto)} a las ${o.hora}.`;
      body+=`<li class="it"><span class="hh">${o.hora}<br><span class="sub">${DIAS_CORTOS[i]} ${d.getDate()}</span></span><div class="ii"><b>${escaparHtml(nombreDeSedeDeClase(o.c)||'Clase')}${st}</b><span class="sub">con ${escaparHtml(nombreDeInstructor(o.iid))}${k?' · '+escaparHtml(k.nombre):''}${OBJETIVOS[o.obj]?' · '+OBJETIVOS[o.obj]:''}</span></div>${o.canc||aus||minutosHastaClase(fechaTexto,o.hora)<=0?'':aunSePuedeAvisar(fechaTexto,o.hora)?enlaceWhatsAppInstructor(o.iid,msg,'Avisar que falto'):botonFaltaBloqueadoHtml('wa',fechaTexto,o.hora,o.iid)}</li>`;
    }
  }
  const week=`<section class="card span4"><div class="ch"><h2>Semana ${textoSemana()}</h2><div class="acts">${botonesDeSemanaHtml()}</div></div><p class="sub">${pluralizar(n,'clase','clases')} en esta semana</p>${body?`<ul class="dl">${body}</ul>`:`<p class="empty">No tenés clases esta semana. Mirá los <a href="#disponibles">horarios disponibles</a>.</p>`}</section>`;
  $('#main').innerHTML=avisosHtml()+encabezadoPaginaHtml(`Hola, ${escaparHtml(String(nombreDeAlumno(id)).split(' ')[0])}`,`¿No sos ${escaparHtml(nombreDeAlumno(id))}? <button class="linkb" data-a="cambiar">Cambiar</button>`)+`<div class="bento">${hero}${fixedCard}${week}</div>`;
}
