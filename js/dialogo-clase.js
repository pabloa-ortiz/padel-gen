/* Diálogo de Clase (etapa 5e): la ventana para crear, editar, dar de baja o cancelar un turno, con sus alumnos, faltas y reemplazos.
   Qué exporta: openClase (abre el diálogo: turno nuevo o existente), closeDlg, iniciarDialogoClase (conecta los clics y cambios del formulario),
   dialogoContiene (¿este elemento está dentro del diálogo?) y piezas sueltas: aluIdOf, aluByName, esNuevo, parecidos, repOptions, lev.
   Piezas internas: drawDlg (dibuja el formulario), readDlg (lee lo escrito), saveDlg (valida y guarda: control de canchas de 8 semanas, avisos, fichas nuevas) y removeClase (eliminar / dar de baja).
   D es el estado del diálogo abierto (null si está cerrado): instructor, fecha, turno y los 4 lugares con su falta y reemplazo.
   Usa: js/estado.js (estado), js/util.js, js/reglas.js (nivel, cupo, canchas, permisos), js/firebase.js (guardarLote, escribirAlumno, escribirAgenda, guardarAgenda) y js/comunes.js (HOY, nombreDeAlumno, resolverAlumnos, enlaceWhatsAppAlumno…).
   No importa ninguna pantalla (no hay imports en círculo). Lo llama: index.html (clics en tarjetas y casilleros, botón "Nueva clase", "Abrir clase" de Alumnos y closeAllDlg). */
import { $, escaparHtml, DIAS_LARGOS, formatearFecha, parsearFecha, sumarDias, diaDeSemana, crearId, copiaProfunda, fechaLarga, opcionHtml, pluralizar, normalizarTexto } from './util.js?v=1.3.0';
import { estado } from './estado.js?v=1.3.0';
import { OBJETIVOS, GENEROS, objetivoDeGrupo, cupoDeClase, listaSedes, NOMBRES_CATEGORIA, sedePorId, canchasDeSede, canchasOcupadas, categoriaPorId, valorDeAlumno, nivelDelGrupo, dispersionDelGrupo, etiquetaDeNivel, horasEnPunto, seSuperponen, horariosPosibles, esStaff, puedeEditar, permitidoEnFranja, clasesDelDia } from './reglas.js?v=1.3.0';
import { guardarLote, escribirAlumno, escribirAgenda, guardarAgenda } from './firebase.js?v=1.3.0';
import { HOY, nombreDeInstructor, nombreCompleto, compararAlumnos, nombreDeAlumno, mostrarAviso, listaInstructores, resolverAlumnos, enlaceWhatsAppAlumno } from './comunes.js?v=1.3.0';

let D=null;
const dlg=$('#dlg'),F=$('#df');

const fmtN=v=>v.toLocaleString('es-AR',{maximumFractionDigits:2});
const aluIdOf=n=>{const k=normalizarTexto(n);return k?Object.entries(estado.alu).find(([,a])=>normalizarTexto(nombreCompleto(a))===k)?.[0]:undefined};
const aluByName=n=>{const k=normalizarTexto(n);if(!k)return null;return Object.keys(estado.alu).find(id=>normalizarTexto(nombreCompleto(estado.alu[id]))===k)||null};

/* opciones válidas para un instructor en una fecha */
const horasOk=(iid,ds)=>horariosPosibles().filter(h=>permitidoEnFranja(iid,ds,h,''));
const sedesOk=(iid,ds,h)=>listaSedes().map(x=>x.id).filter(id=>permitidoEnFranja(iid,ds,h,id));
function openClase(p){
  if(!esStaff())return;
  const isNew=!p.cid;
  const iid=p.iid||(estado.role==='admin'?(estado.f.inst||estado.myId||listaInstructores()[0]?.[0]):estado.myId);
  if(!iid||!estado.ag[iid]){mostrarAviso(estado.role==='admin'?'Primero creá un instructor en Ajustes':'Tu cuenta no tiene un perfil de instructor');return}
  if(!puedeEditar(iid))return;
  const a=estado.ag[iid],ds=p.ds||HOY;
  if(isNew&&estado.role!=='admin'&&!(a.franjas||[]).length){mostrarAviso('Pedile al administrador que cargue tus horarios');return}
  let c=isNew?{dia:diaDeSemana(parsearFecha(ds)),desde:ds,hora:p.hora||horasEnPunto()[0],sede:estado.f.sede||listaSedes()[0]?.id||'',cupo:4,alumnos:[],notas:''}:copiaProfunda(a.clases?.[p.cid]);
  if(isNew&&estado.role!=='admin'){const hs=horasOk(iid,ds);if(!hs.includes(c.hora))c.hora=hs.find(h=>h>=c.hora)||hs[0]||c.hora;const ss=sedesOk(iid,ds,c.hora);if(!ss.includes(c.sede))c.sede=ss[0]||''}
  const legacy=c.tipo==='esp',ex=isNew?{}:copiaProfunda((a.exc||{})[p.cid+'|'+ds]);
  const reemp=ex.reemp||{},aus=ex.ausentes||[];
  const fij=legacy?[]:(c.alumnos||[]),esp=(legacy?(c.alumnos||[]):[]).concat((ex.extra||[]).filter(x=>!reemp[x]));
  const repOf={};for(const [r,ab] of Object.entries(reemp))repOf[ab]=r;
  const list=fij.map(x=>({name:nombreDeAlumno(x),fijo:true,aus:aus.includes(x),rep:repOf[x]?nombreDeAlumno(repOf[x]):''})).concat(esp.map(x=>({name:nombreDeAlumno(x),fijo:false,aus:false,rep:''})));
  const cu=Math.min(4,Math.max(cupoDeClase(c),list.length));
  D={iid,orig:iid,o0:isNew?null:{f:legacy?c.fecha:ds,h:c.hora,s:c.sede},cid:p.cid||null,ds,fecha:legacy?c.fecha:ds,c,legacy,cancD:!!(ex.cancelada||(legacy&&c.cancelada)),warn:false,del:false,msg:''};
  D.slots=[0,1,2,3].map(i=>({on:i<cu,name:list[i]?.name||'',fijo:!!list[i]?.fijo,aus:!!list[i]?.aus,rep:list[i]?.rep||''}));
  drawDlg();
  try{dlg.showModal()}catch(e){dlg.setAttribute('open','')}
}
function closeDlg(){D=null;try{dlg.close()}catch(e){dlg.removeAttribute('open')}}
/* lista para reemplazos: primero los de la categoría de la clase */
/* ids de los que van según lo cargado en el diálogo (nombres conocidos) */
function dlgIds(){const id=aluIdOf;
  return D.slots.filter(x=>x.on&&x.name).flatMap(x=>x.aus?(x.rep?[x.rep]:[]):[x.name]).map(id).filter(Boolean)}
function lvlText(){const ids=dlgIds(),n=nivelDelGrupo(ids),d=dispersionDelGrupo(ids);
  /* detalle de niveles dispares: de mayor a menor nivel; las damas con su categoría y el valor ajustado */
  const dd=d?`<span class="dsp">⚠ Niveles dispares (diferencia ${d.dif}): ${[...new Set(d.xs)].sort((a,b)=>valorDeAlumno(estado.alu[a])-valorDeAlumno(estado.alu[b])).map(x=>{const a=estado.alu[x],v=valorDeAlumno(a);
    return escaparHtml(nombreDeAlumno(x))+' '+(a.genero==='dama'?`${NOMBRES_CATEGORIA[+a.cat-1]} dam (cuenta como ${NOMBRES_CATEGORIA[v-1]} cab)`:`${NOMBRES_CATEGORIA[v-1]} cab`)}).join(' · ')}</span>`:'';
  return (n?`Nivel del turno: <b>${etiquetaDeNivel(n)}</b> <span class="muted">(${fmtN(n.dam?n.davg:n.avg)})</span>`:'Nivel del turno: <span class="muted">sin datos (cargá alumnos con categoría)</span>')+dd}
function updLvl(){if(!D)return;const sl=D.slots;F.querySelectorAll('.slot').forEach((el,i)=>{const a=el.querySelector('[name^=al]'),r=el.querySelector('[name^=rep]');if(a&&!a.disabled)sl[i].name=a.value.trim();if(r)sl[i].rep=r.value.trim()});const e=$('#lvlBox');if(e)e.innerHTML=lvlText();updNuevos()}
/* aviso de ficha nueva: el nombre escrito no coincide con ningún alumno */
function lev(a,b){if(Math.abs(a.length-b.length)>2)return 9;let p=[...Array(b.length+1).keys()];for(let i=1;i<=a.length;i++){const q=[i];for(let j=1;j<=b.length;j++)q[j]=Math.min(p[j]+1,q[j-1]+1,p[j-1]+(a[i-1]===b[j-1]?0:1));p=q}return p[b.length]}
function parecidos(n){const k=normalizarTexto(n),w=k.split(' ').filter(x=>x.length>1);if(!w.length)return [];
  const all=Object.values(estado.alu).map(nombreCompleto).filter(Boolean),nw=x=>normalizarTexto(x).split(' ');
  let r=all.filter(x=>w.every(p=>nw(x).some(y=>y.startsWith(p))));
  if(!r.length)r=all.filter(x=>lev(normalizarTexto(x),k)<=2);
  return r.sort((a,b)=>a.localeCompare(b,'es')).slice(0,2)}
const esNuevo=n=>!!normalizarTexto(n)&&!aluIdOf(n);
function nfHtml(n,f,i){if(!esNuevo(n))return '';const ps=parecidos(n);
  return `<span class="nfx">Ficha nueva: no está en la lista.</span>${ps.length?` ¿Quisiste decir ${ps.map(x=>`<button type="button" class="linkb" data-x="sug" data-f="${f}" data-i="${i}" data-v="${escaparHtml(x)}">${escaparHtml(x)}</button>`).join(' o ')}?`:''}`}
function updNuevos(){if(!D)return;F.querySelectorAll('[data-nf]').forEach(el=>{const [f,i]=el.dataset.nf.split('|'),inp=F.querySelector(`[name="${f}${i}"]`);el.innerHTML=inp&&!inp.disabled?nfHtml(inp.value,f,i):''})}
/* lista para reemplazos: primero mismo nivel y objetivo, después mismo nivel */
function repOptions(skip,objT,lv){
  const no=new Set((skip||[]).map(normalizarTexto));
  const rank=a=>(lv&&valorDeAlumno(a)===lv?0:2)+(objT&&objT!=='mix'&&a.obj===objT?0:1);
  return Object.values(estado.alu).filter(a=>!no.has(normalizarTexto(nombreCompleto(a)))).sort((x,y)=>rank(x)-rank(y)||compararAlumnos(x,y))
    .map(a=>{const sameC=lv&&valorDeAlumno(a)===lv,sameO=objT&&objT!=='mix'&&a.obj===objT;
      return `<option value="${escaparHtml(nombreCompleto(a))}" label="${escaparHtml([categoriaPorId(a.cat)?.nombre||'Sin categoría',GENEROS[a.genero]||'',OBJETIVOS[a.obj]||''].filter(Boolean).join(' · '))}${sameC&&sameO?' · mismo nivel y objetivo':sameC?' · mismo nivel':''}">`}).join('');
}
function drawDlg(){
  const {c}=D,sd=sedePorId(c.sede),adm=estado.role==='admin',dn=D.fecha?DIAS_LARGOS[diaDeSemana(parsearFecha(D.fecha))].toLowerCase():'',fl=D.fecha?fechaLarga(D.fecha):'el día elegido';
  const nOn=D.slots.filter(s=>s.on).length,canAus=!!D.cid&&!D.legacy&&!D.cancD;
  F.innerHTML=`<header><h2>${D.cid?'Editar clase':'Nueva clase'}</h2><button type="button" class="ic" data-x="close" aria-label="Cerrar">×</button></header>
  <datalist id="aluList">${Object.values(estado.alu).sort(compararAlumnos).map(a=>`<option value="${escaparHtml(nombreCompleto(a))}">`).join('')}</datalist>
  <datalist id="repList">${(()=>{const pres=D.slots.filter(x=>x.on&&x.name&&!x.aus).map(x=>aluIdOf(x.name)).filter(Boolean);return repOptions(D.slots.filter(x=>x.on&&x.name).map(x=>x.name),objetivoDeGrupo(pres),nivelDelGrupo(pres)?.cv)})()}</datalist>
  <div class="fg">
  ${adm?`<label class="w">Instructor<select name="inst">${listaInstructores().map(([id,a])=>opcionHtml(id,a.nombre||'Instructor',D.iid)).join('')}</select></label>`:`<p class="w muted" style="margin:0">Instructor: <b>${escaparHtml(nombreDeInstructor(D.iid))}</b></p>`}
  <label>Fecha<input type="date" name="fecha" value="${escaparHtml(D.fecha)}"></label>
  <label>Hora<select name="hora">${(()=>{let hs=adm?horariosPosibles():horasOk(D.iid,D.fecha||D.ds);if(D.o0&&D.fecha===D.o0.f&&!hs.includes(D.o0.h))hs=hs.concat([D.o0.h]);if(c.hora&&!hs.includes(c.hora)&&adm)hs=hs.concat([c.hora]);hs=[...new Set(hs)].sort();return hs.length?hs.map(h=>opcionHtml(h,h,c.hora)).join(''):'<option value="">Sin horarios ese día</option>'})()}</select></label>
  <p class="w hint" style="margin-top:-4px">${D.legacy?'Clase de un solo día (cargada con la versión anterior).':`El turno se repite todos los ${escaparHtml(dn)} a esta hora.`}</p>
  <label>Sede<select name="sede">${adm?opcionHtml('','Sin sede',c.sede)+listaSedes().map(s=>opcionHtml(s.id,s.nombre,c.sede)).join(''):(()=>{let ss=sedesOk(D.iid,D.fecha||D.ds,c.hora);if(D.o0&&D.fecha===D.o0.f&&c.hora===D.o0.h&&!ss.includes(D.o0.s))ss=[D.o0.s].concat(ss);return ss.length?ss.map(id=>opcionHtml(id,sedePorId(id)?.nombre||'Sin sede',c.sede)).join(''):'<option value="">Sin sedes en ese horario</option>'})()}</select></label>
  <fieldset class="w"><legend>Alumnos (máximo 4) · cupo de esta clase: ${nOn}</legend><p class="lvl" id="lvlBox" aria-live="polite">${lvlText()}</p><div class="al">${D.slots.map((s,i)=>{
    const au=canAus&&s.aus,showF=canAus&&s.on&&s.fijo&&s.name;
    return `<div class="slot${s.on?'':' off'}${au?' aus':''}">
    <input name="al${i}" list="aluList" aria-label="Alumno ${i+1}" placeholder="${s.on?'Alumno '+(i+1):'Lugar cerrado'}" value="${s.on?escaparHtml(s.name):''}" autocomplete="off"${s.on&&!au?'':' disabled'}>
    <p class="nf hint" data-nf="al|${i}" aria-live="polite">${s.on&&!au?nfHtml(s.name,'al',i):''}</p>
    <button type="button" class="ic star${s.fijo?' on':''}" data-x="star" data-i="${i}" aria-pressed="${s.fijo}" aria-label="${s.fijo?'Fijo: tocá para marcarlo esporádico':'Esporádico: tocá para marcarlo fijo'}" title="${s.fijo?'Fijo (todas las semanas)':'Esporádico (solo esta fecha)'}"${s.on&&!au?'':' disabled'}>${s.fijo?'★':'☆'}</button>
    ${s.on&&s.name?(()=>{const ai=aluByName(s.name);return ai?enlaceWhatsAppAlumno(ai,'wa-i'):''})():''}
    ${showF?`<button type="button" class="falta${au?' on':''}" data-x="falta" data-i="${i}" aria-pressed="${au}" title="${au?'Tocá si al final viene':'Marcá si avisó que falta el '+escaparHtml(fl)}">Falta</button>`:''}
    <button type="button" class="ic x" data-x="slot" data-i="${i}" aria-pressed="${!s.on}" aria-label="${s.on?'Cerrar':'Habilitar'} el lugar ${i+1}" title="${s.on?'Cerrar este lugar':'Habilitar este lugar'}"${au?' disabled':''}>×</button>
    ${au?`<label class="rep">Reemplazo de ${escaparHtml(s.name)} (opcional)<input name="rep${i}" list="repList" value="${escaparHtml(s.rep)}" placeholder="Buscá un alumno" autocomplete="off"></label><p class="nf hint" data-nf="rep|${i}" aria-live="polite">${nfHtml(s.rep,'rep',i)}</p>`:''}
    </div>`}).join('')}</div>
  <p class="hint" style="margin-top:8px">★ fijo: viene todos los ${escaparHtml(dn)}. Sin estrella: esporádico, solo el ${escaparHtml(fl)}.${canAus?` <b>Falta</b>: avisó que no viene el ${escaparHtml(fl)}; podés cargar un reemplazo.`:''} La cruz cierra o habilita un lugar.</p></fieldset>
  <label class="w">Notas<textarea name="notas" rows="2" placeholder="Objetivos, nivel, pagos…">${escaparHtml(c.notas||'')}</textarea></label>
  </div>
  ${D.cid?`<section class="once"><h3>Solo el ${escaparHtml(fl)}</h3><label class="chk"><input type="checkbox" name="cancD"${D.cancD?' checked':''}> Cancelar la clase solo esta fecha (lluvia, feriado…)</label></section>`:''}
  ${D.msg?`<p class="warn" role="alert">${escaparHtml(D.msg)}</p>`:''}
  <footer>${D.cid?`<button type="button" class="dang" data-x="del">${D.del?'¿Seguro? Tocá de nuevo':'Eliminar turno'}</button>${D.legacy?'':'<button type="button" class="ghost" data-x="fin">Dar de baja desde esta fecha</button>'}`:''}<div class="acts" style="margin-left:auto"><button type="button" class="ghost" data-x="close">Cerrar</button><button class="pri">${D.warn?'Guardar igual':'Guardar'}</button></div></footer>`;
}
function readDlg(){
  const fd=new FormData(F),g=k=>String(fd.get(k)??'').trim(),c=D.c;
  if(fd.has('inst'))D.iid=g('inst');
  D.fecha=g('fecha');
  c.hora=g('hora');c.sede=g('sede');c.notas=g('notas');
  D.slots.forEach((s,i)=>{if(fd.has('al'+i))s.name=g('al'+i);if(fd.has('rep'+i))s.rep=g('rep'+i)});
  c.cupo=D.slots.filter(s=>s.on).length;
  if(F.querySelector('[name=cancD]'))D.cancD=fd.has('cancD');
}
async function saveDlg(){
  readDlg();
  const c=D.c,fecha=D.fecha,canAus=!!D.cid&&!D.legacy&&!D.cancD;
  if(!fecha){D.msg='Elegí la fecha.';drawDlg();return}
  if(!estado.ag[D.iid]){D.msg='Elegí un instructor.';drawDlg();return}
  const on=D.slots.filter(s=>s.on&&s.name),fijS=on.filter(s=>s.fijo),espN=on.filter(s=>!s.fijo).map(s=>s.name);
  const ausS=canAus?fijS.filter(s=>s.aus):[],repS=ausS.filter(s=>s.rep);
  const present=on.filter(s=>!(canAus&&s.aus)).map(s=>normalizarTexto(s.name));
  const bad=repS.find(s=>present.includes(normalizarTexto(s.rep))||normalizarTexto(s.rep)===normalizarTexto(s.name));
  if(bad){D.msg=`${bad.rep} ya está en esta clase: elegí otro reemplazo para ${bad.name}.`;D.warn=false;drawDlg();return}
  if(new Set(repS.map(s=>normalizarTexto(s.rep))).size<repS.length){D.msg='El mismo alumno no puede reemplazar a dos personas.';drawDlg();return}
  if(estado.role!=='admin'){const same=D.o0&&fecha===D.o0.f&&c.hora===D.o0.h&&c.sede===D.o0.s;
    if(!same&&!permitidoEnFranja(D.iid,fecha,c.hora,c.sede)){D.msg=`Ese día, hora y sede están fuera de tus horarios. Elegí un horario dentro de tus franjas.`;D.warn=false;drawDlg();return}}
  const cap=canchasDeSede(c.sede);
  if(cap){const fechas=D.legacy?[fecha]:[0,1,2,3,4,5,6,7,8].map(w=>formatearFecha(sumarDias(parsearFecha(fecha),7*w)));
    for(const f2 of fechas){if(f2===fecha&&D.cid&&D.cancD)continue;const n=canchasOcupadas(f2,c.hora,c.sede,D.cid);
      if(n>=cap){D.msg=`${sedePorId(c.sede)?.nombre||'La sede'} ya tiene ${pluralizar(n,'turno','turnos')} el ${fechaLarga(f2)} a las ${c.hora} y tiene ${pluralizar(cap,'cancha','canchas')}. Elegí otro horario o sede.`;D.warn=false;drawDlg();return}}}
  if(!D.warn){
    const clash=clasesDelDia(fecha).filter(o=>o.cid!==D.cid&&!o.canc&&seSuperponen(o.hora,c.hora)&&o.iid===D.iid);
    let msg='';
    if(clash.length){const o=clash[0];msg=`${nombreDeInstructor(D.iid)} ya tiene otra clase el ${fechaLarga(fecha)} a las ${o.hora}.`}
    const busy=repS.find(s=>{const id=aluIdOf(s.rep);return id&&clasesDelDia(fecha).some(o=>o.cid!==D.cid&&!o.canc&&seSuperponen(o.hora,c.hora)&&o.al.includes(id))});
    if(!msg&&busy)msg=`${busy.rep} ya tiene otra clase el ${fechaLarga(fecha)} a las ${c.hora}.`;
    const tot=fijS.length-ausS.length+repS.length+espN.length;
    if(!msg&&tot>c.cupo)msg=`Esa fecha queda con ${tot} alumnos y el cupo de la clase es ${c.cupo}.`;
    const nv=[...new Map(on.filter(s=>!(canAus&&s.aus)).map(s=>s.name).concat(repS.map(s=>s.rep)).filter(esNuevo).map(n=>[normalizarTexto(n),n.trim().replace(/\s+/g,' ')])).values()];
    if(nv.length){const ls=nv.length>1?nv.slice(0,-1).join(', ')+' y '+nv[nv.length-1]:nv[0];
      msg=(msg?msg+' ':'')+(nv.length>1?`Se van a crear fichas nuevas para ${ls}.`:`Se va a crear una ficha nueva para ${ls}.`)+' Revisá que esté bien escrito o tocá "Guardar igual".'}
    if(msg){D.msg=msg;D.warn=true;drawDlg();return}
  }
  const R=resolverAlumnos('');
  const fijIds=[...new Set(fijS.map(s=>R.get(s.name)).filter(Boolean))];
  const ausIds=ausS.map(s=>R.get(s.name)).filter(x=>x&&fijIds.includes(x));
  const reemp={};for(const s of repS){const r=R.get(s.rep),ab=R.get(s.name);if(r&&ab&&!fijIds.includes(r))reemp[r]=ab}
  const espIds=[...new Set(espN.map(R.get).filter(Boolean))].filter(x=>!fijIds.includes(x)&&!reemp[x]);
  c.alumnos=fijIds;c.dia=diaDeSemana(parsearFecha(fecha));
  if(D.legacy){c.desde=fecha;c.hasta=fecha}
  else{if(!D.cid||!c.desde||fecha<c.desde)c.desde=fecha;if(c.hasta&&fecha>c.hasta)delete c.hasta}
  delete c.tipo;delete c.fecha;delete c.cancelada;delete c.estilo;delete c.cat;delete c.cancha;
  const cid=D.cid||crearId('c'),jobs=[];
  if(D.cid&&D.orig!==D.iid&&estado.ag[D.orig]){const o=copiaProfunda(estado.ag[D.orig]);delete o.clases[cid];for(const k in o.exc||{})if(k.startsWith(cid+'|'))delete o.exc[k];jobs.push([D.orig,o])}
  const a=copiaProfunda(estado.ag[D.iid]);a.clases=a.clases||{};a.exc=a.exc||{};a.clases[cid]=c;
  if(D.cid&&D.ds!==fecha)delete a.exc[cid+'|'+D.ds];
  const k=cid+'|'+fecha,e={ausentes:ausIds,extra:espIds.concat(Object.keys(reemp)),cancelada:!!(D.cid&&D.cancD)};
  if(Object.keys(reemp).length)e.reemp=reemp;
  if(e.cancelada&&D.cid){const old=(estado.ag[D.iid].exc||{})[k]||{};e.ausentes=old.ausentes||[];if(old.reemp)e.reemp=old.reemp;e.extra=old.extra||e.extra}
  if(e.cancelada||e.ausentes.length||e.extra.length)a.exc[k]=e;else delete a.exc[k];
  jobs.push([D.iid,a]);
  closeDlg();
  guardarLote(b=>{for(const [id,p] of R.creates)escribirAlumno(b,id,p);for(const [id,x] of jobs)escribirAgenda(b,id,x)},R.creates.length?`Clase guardada · ${pluralizar(R.creates.length,'ficha nueva','fichas nuevas')} de alumno`:'Clase guardada').catch(()=>{});
}
function removeClase(fin){
  const a=copiaProfunda(estado.ag[D.iid]),cid=D.cid,c=a.clases?.[cid],iid=D.iid;
  if(!c){closeDlg();return}
  if(c.tipo==='esp')fin=false;
  if(fin){const h=formatearFecha(sumarDias(parsearFecha(D.ds),-1));if(h<(c.desde||''))fin=false;else c.hasta=h}
  if(!fin){delete a.clases[cid];for(const k in a.exc||{})if(k.startsWith(cid+'|'))delete a.exc[k]}
  closeDlg();
  guardarAgenda(iid,a,fin?'Turno fijo dado de baja desde esa fecha':'Clase eliminada').catch(()=>{});
}

/* ---------- eventos del diálogo ---------- */
function iniciarDialogoClase(){
F.addEventListener('click',e=>{
  const b=e.target.closest('button[data-x]');if(!b||!D)return;
  const x=b.dataset.x;
  if(x==='close')closeDlg();
  else if(x==='del'){if(!D.del){readDlg();D.del=true;drawDlg();return}removeClase(false)}
  else if(x==='fin')removeClase(true);
  else if(x==='falta'){readDlg();const s=D.slots[+b.dataset.i];s.aus=!s.aus;if(!s.aus)s.rep='';D.warn=false;D.msg='';drawDlg();F.querySelector(`button[data-x=falta][data-i="${b.dataset.i}"]`)?.focus()}
  else if(x==='sug'){const inp=F.querySelector(`[name="${b.dataset.f}${b.dataset.i}"]`);if(inp){inp.value=b.dataset.v;updLvl();if(D.warn){D.warn=false;D.msg='';const pb=F.querySelector('footer .pri');if(pb)pb.textContent='Guardar';F.querySelector('.warn')?.remove()}inp.focus()}}
  else if(x==='star'){readDlg();const s=D.slots[+b.dataset.i];s.fijo=!s.fijo;D.warn=false;D.msg='';drawDlg();F.querySelector(`button[data-x=star][data-i="${b.dataset.i}"]`)?.focus()}
  else if(x==='slot'){readDlg();const s=D.slots[+b.dataset.i];if(s.on&&D.slots.filter(v=>v.on).length===1){mostrarAviso('La clase necesita al menos un lugar');return}s.on=!s.on;D.warn=false;D.msg='';drawDlg();F.querySelector(`button[data-x=slot][data-i="${b.dataset.i}"]`)?.focus()}
});
F.addEventListener('change',e=>{
  if(!D)return;
  if(['sede','fecha','hora','cat','cancD'].includes(e.target.name)){readDlg();if(estado.role!=='admin'&&D){const ss=sedesOk(D.iid,D.fecha||D.ds,D.c.hora);if(e.target.name!=='sede'&&!ss.includes(D.c.sede)&&!(D.o0&&D.fecha===D.o0.f&&D.c.hora===D.o0.h&&D.c.sede===D.o0.s))D.c.sede=ss[0]||''}D.warn=false;D.msg='';drawDlg()}
  else if(D.warn){D.warn=false;D.msg='';const b=F.querySelector('footer .pri');if(b)b.textContent='Guardar';F.querySelector('.warn')?.remove()}
});
F.addEventListener('submit',e=>{e.preventDefault();if(D)saveDlg()});
F.addEventListener('input',e=>{if(/^(al|rep)\d$/.test(e.target.name||''))updLvl()});
dlg.addEventListener('close',()=>{D=null});
}
/* true si el elemento está dentro del formulario del diálogo (index.html lo usa para no tratar sus botones como botones de pantalla) */
const dialogoContiene=el=>F.contains(el);

export { openClase, closeDlg, iniciarDialogoClase, dialogoContiene, aluIdOf, aluByName, esNuevo, parecidos, repOptions, lev };
