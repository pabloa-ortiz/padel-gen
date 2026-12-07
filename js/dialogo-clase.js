/* Diálogo de Clase (etapa 5e): la ventana para crear, editar, dar de baja o cancelar un turno, con sus alumnos, faltas y reemplazos.
   Qué exporta: abrirClase (abre el diálogo: turno nuevo o existente), cerrarDialogo, iniciarDialogoClase (conecta los clics y cambios del formulario),
   dialogoContiene (¿este elemento está dentro del diálogo?) y piezas sueltas: idAlumnoPorNombre, esFichaNueva, nombresParecidos, opcionesReemplazo, distanciaEdicion.
   Piezas internas: dibujarDialogo (dibuja el formulario), leerDialogo (lee lo escrito), guardarDialogo (valida y guarda: control de canchas de 8 semanas, avisos, fichas nuevas) y darDeBajaClase (eliminar / dar de baja).
   dialogoActual es el estado del diálogo abierto (null si está cerrado): instructor, fecha, turno y los 4 lugares con su falta y reemplazo.
   Usa: js/estado.js (estado), js/util.js, js/reglas.js (nivel, cupo, canchas, permisos), js/firebase.js (guardarLote, escribirAlumno, escribirAgenda, guardarAgenda) y js/comunes.js (HOY, nombreDeAlumno, resolverAlumnos, enlaceWhatsAppAlumno…).
   No importa ninguna pantalla (no hay imports en círculo). Lo llama: index.html (clics en tarjetas y casilleros, botón "Nueva clase", "Abrir clase" de Alumnos y cerrarTodosLosDialogos). */
import { $, escaparHtml, DIAS_LARGOS, formatearFecha, parsearFecha, sumarDias, diaDeSemana, crearId, copiaProfunda, fechaLarga, opcionHtml, pluralizar, normalizarTexto } from './util.js?v=1.3.0';
import { estado } from './estado.js?v=1.3.0';
import { OBJETIVOS, GENEROS, objetivoDeGrupo, cupoDeClase, listaSedes, NOMBRES_CATEGORIA, sedePorId, canchasDeSede, canchasOcupadas, categoriaPorId, valorDeAlumno, nivelDelGrupo, dispersionDelGrupo, etiquetaDeNivel, horasEnPunto, seSuperponen, horariosPosibles, esStaff, puedeEditar, permitidoEnFranja, clasesDelDia } from './reglas.js?v=1.3.0';
import { guardarLote, escribirAlumno, escribirAgenda, guardarAgenda } from './firebase.js?v=1.3.0';
import { HOY, nombreDeInstructor, nombreCompleto, compararAlumnos, nombreDeAlumno, mostrarAviso, listaInstructores, resolverAlumnos, enlaceWhatsAppAlumno } from './comunes.js?v=1.3.0';

let dialogoActual=null;
const dialogo=$('#dlg'),formulario=$('#df');

const formatearNumero=v=>v.toLocaleString('es-AR',{maximumFractionDigits:2});
const idAlumnoPorNombre=n=>{const k=normalizarTexto(n);return k?Object.entries(estado.alu).find(([,a])=>normalizarTexto(nombreCompleto(a))===k)?.[0]:undefined};

/* opciones válidas para un instructor en una fecha */
const horasPermitidas=(idInstructor,fechaTexto)=>horariosPosibles().filter(h=>permitidoEnFranja(idInstructor,fechaTexto,h,''));
const sedesPermitidas=(idInstructor,fechaTexto,h)=>listaSedes().map(x=>x.id).filter(id=>permitidoEnFranja(idInstructor,fechaTexto,h,id));
function abrirClase(p){
  if(!esStaff())return;
  const isNew=!p.cid;
  const idInstructor=p.iid||(estado.role==='admin'?(estado.f.inst||estado.myId||listaInstructores()[0]?.[0]):estado.myId);
  if(!idInstructor||!estado.ag[idInstructor]){mostrarAviso(estado.role==='admin'?'Primero creá un instructor en Ajustes':'Tu cuenta no tiene un perfil de instructor');return}
  if(!puedeEditar(idInstructor))return;
  const a=estado.ag[idInstructor],fechaTexto=p.ds||HOY;
  if(isNew&&estado.role!=='admin'&&!(a.franjas||[]).length){mostrarAviso('Pedile al administrador que cargue tus horarios');return}
  let c=isNew?{dia:diaDeSemana(parsearFecha(fechaTexto)),desde:fechaTexto,hora:p.hora||horasEnPunto()[0],sede:estado.f.sede||listaSedes()[0]?.id||'',cupo:4,alumnos:[],notas:''}:copiaProfunda(a.clases?.[p.cid]);
  if(isNew&&estado.role!=='admin'){const hs=horasPermitidas(idInstructor,fechaTexto);if(!hs.includes(c.hora))c.hora=hs.find(h=>h>=c.hora)||hs[0]||c.hora;const ss=sedesPermitidas(idInstructor,fechaTexto,c.hora);if(!ss.includes(c.sede))c.sede=ss[0]||''}
  const legacy=c.tipo==='esp',excepcion=isNew?{}:copiaProfunda((a.exc||{})[p.cid+'|'+fechaTexto]);
  const reemp=excepcion.reemp||{},aus=excepcion.ausentes||[];
  const fij=legacy?[]:(c.alumnos||[]),esp=(legacy?(c.alumnos||[]):[]).concat((excepcion.extra||[]).filter(x=>!reemp[x]));
  const repOf={};for(const [r,ab] of Object.entries(reemp))repOf[ab]=r;
  const list=fij.map(x=>({name:nombreDeAlumno(x),fijo:true,aus:aus.includes(x),rep:repOf[x]?nombreDeAlumno(repOf[x]):''})).concat(esp.map(x=>({name:nombreDeAlumno(x),fijo:false,aus:false,rep:''})));
  const cu=Math.min(4,Math.max(cupoDeClase(c),list.length));
  dialogoActual={iid:idInstructor,orig:idInstructor,o0:isNew?null:{f:legacy?c.fecha:fechaTexto,h:c.hora,s:c.sede},cid:p.cid||null,ds:fechaTexto,fecha:legacy?c.fecha:fechaTexto,c,legacy,cancD:!!(excepcion.cancelada||(legacy&&c.cancelada)),warn:false,del:false,msg:''};
  dialogoActual.slots=[0,1,2,3].map(i=>({on:i<cu,name:list[i]?.name||'',fijo:!!list[i]?.fijo,aus:!!list[i]?.aus,rep:list[i]?.rep||''}));
  dibujarDialogo();
  try{dialogo.showModal()}catch(e){dialogo.setAttribute('open','')}
}
function cerrarDialogo(){dialogoActual=null;try{dialogo.close()}catch(e){dialogo.removeAttribute('open')}}
/* lista para reemplazos: primero los de la categoría de la clase */
/* ids de los que van según lo cargado en el diálogo (nombres conocidos) */
function idsDelDialogo(){const id=idAlumnoPorNombre;
  return dialogoActual.slots.filter(x=>x.on&&x.name).flatMap(x=>x.aus?(x.rep?[x.rep]:[]):[x.name]).map(id).filter(Boolean)}
function textoNivelDialogo(){const ids=idsDelDialogo(),n=nivelDelGrupo(ids),d=dispersionDelGrupo(ids);
  /* detalle de niveles dispares: de mayor a menor nivel; las damas con su categoría y el valor ajustado */
  const dd=d?`<span class="dsp">⚠ Niveles dispares (diferencia ${d.dif}): ${[...new Set(d.xs)].sort((a,b)=>valorDeAlumno(estado.alu[a])-valorDeAlumno(estado.alu[b])).map(x=>{const a=estado.alu[x],v=valorDeAlumno(a);
    return escaparHtml(nombreDeAlumno(x))+' '+(a.genero==='dama'?`${NOMBRES_CATEGORIA[+a.cat-1]} dam (cuenta como ${NOMBRES_CATEGORIA[v-1]} cab)`:`${NOMBRES_CATEGORIA[v-1]} cab`)}).join(' · ')}</span>`:'';
  return (n?`Nivel del turno: <b>${etiquetaDeNivel(n)}</b> <span class="muted">(${formatearNumero(n.dam?n.davg:n.avg)})</span>`:'Nivel del turno: <span class="muted">sin datos (cargá alumnos con categoría)</span>')+dd}
function actualizarNivel(){if(!dialogoActual)return;const sl=dialogoActual.slots;formulario.querySelectorAll('.slot').forEach((el,i)=>{const a=el.querySelector('[name^=al]'),r=el.querySelector('[name^=rep]');if(a&&!a.disabled)sl[i].name=a.value.trim();if(r)sl[i].rep=r.value.trim()});const e=$('#lvlBox');if(e)e.innerHTML=textoNivelDialogo();actualizarAvisosFichaNueva()}
/* aviso de ficha nueva: el nombre escrito no coincide con ningún alumno */
function distanciaEdicion(a,b){if(Math.abs(a.length-b.length)>2)return 9;let p=[...Array(b.length+1).keys()];for(let i=1;i<=a.length;i++){const q=[i];for(let j=1;j<=b.length;j++)q[j]=Math.min(p[j]+1,q[j-1]+1,p[j-1]+(a[i-1]===b[j-1]?0:1));p=q}return p[b.length]}
function nombresParecidos(n){const k=normalizarTexto(n),w=k.split(' ').filter(x=>x.length>1);if(!w.length)return [];
  const all=Object.values(estado.alu).map(nombreCompleto).filter(Boolean),nw=x=>normalizarTexto(x).split(' ');
  let r=all.filter(x=>w.every(p=>nw(x).some(y=>y.startsWith(p))));
  if(!r.length)r=all.filter(x=>distanciaEdicion(normalizarTexto(x),k)<=2);
  return r.sort((a,b)=>a.localeCompare(b,'es')).slice(0,2)}
const esFichaNueva=n=>!!normalizarTexto(n)&&!idAlumnoPorNombre(n);
function avisoFichaNuevaHtml(n,f,i){if(!esFichaNueva(n))return '';const ps=nombresParecidos(n);
  return `<span class="nfx">Ficha nueva: no está en la lista.</span>${ps.length?` ¿Quisiste decir ${ps.map(x=>`<button type="button" class="linkb" data-x="sug" data-f="${f}" data-i="${i}" data-v="${escaparHtml(x)}">${escaparHtml(x)}</button>`).join(' o ')}?`:''}`}
function actualizarAvisosFichaNueva(){if(!dialogoActual)return;formulario.querySelectorAll('[data-nf]').forEach(el=>{const [f,i]=el.dataset.nf.split('|'),inp=formulario.querySelector(`[name="${f}${i}"]`);el.innerHTML=inp&&!inp.disabled?avisoFichaNuevaHtml(inp.value,f,i):''})}
/* lista para reemplazos: primero mismo nivel y objetivo, después mismo nivel */
function opcionesReemplazo(skip,objT,lv){
  const no=new Set((skip||[]).map(normalizarTexto));
  const rank=a=>(lv&&valorDeAlumno(a)===lv?0:2)+(objT&&objT!=='mix'&&a.obj===objT?0:1);
  return Object.values(estado.alu).filter(a=>!no.has(normalizarTexto(nombreCompleto(a)))).sort((x,y)=>rank(x)-rank(y)||compararAlumnos(x,y))
    .map(a=>{const sameC=lv&&valorDeAlumno(a)===lv,sameO=objT&&objT!=='mix'&&a.obj===objT;
      return `<option value="${escaparHtml(nombreCompleto(a))}" label="${escaparHtml([categoriaPorId(a.cat)?.nombre||'Sin categoría',GENEROS[a.genero]||'',OBJETIVOS[a.obj]||''].filter(Boolean).join(' · '))}${sameC&&sameO?' · mismo nivel y objetivo':sameC?' · mismo nivel':''}">`}).join('');
}
function dibujarDialogo(){
  const {c}=dialogoActual,sd=sedePorId(c.sede),adm=estado.role==='admin',dn=dialogoActual.fecha?DIAS_LARGOS[diaDeSemana(parsearFecha(dialogoActual.fecha))].toLowerCase():'',fl=dialogoActual.fecha?fechaLarga(dialogoActual.fecha):'el día elegido';
  const nOn=dialogoActual.slots.filter(s=>s.on).length,canAus=!!dialogoActual.cid&&!dialogoActual.legacy&&!dialogoActual.cancD;
  formulario.innerHTML=`<header><h2>${dialogoActual.cid?'Editar clase':'Nueva clase'}</h2><button type="button" class="ic" data-x="close" aria-label="Cerrar">×</button></header>
  <datalist id="aluList">${Object.values(estado.alu).sort(compararAlumnos).map(a=>`<option value="${escaparHtml(nombreCompleto(a))}">`).join('')}</datalist>
  <datalist id="repList">${(()=>{const pres=dialogoActual.slots.filter(x=>x.on&&x.name&&!x.aus).map(x=>idAlumnoPorNombre(x.name)).filter(Boolean);return opcionesReemplazo(dialogoActual.slots.filter(x=>x.on&&x.name).map(x=>x.name),objetivoDeGrupo(pres),nivelDelGrupo(pres)?.cv)})()}</datalist>
  <div class="fg">
  ${adm?`<label class="w">Instructor<select name="inst">${listaInstructores().map(([id,a])=>opcionHtml(id,a.nombre||'Instructor',dialogoActual.iid)).join('')}</select></label>`:`<p class="w muted" style="margin:0">Instructor: <b>${escaparHtml(nombreDeInstructor(dialogoActual.iid))}</b></p>`}
  <label>Fecha<input type="date" name="fecha" value="${escaparHtml(dialogoActual.fecha)}"></label>
  <label>Hora<select name="hora">${(()=>{let hs=adm?horariosPosibles():horasPermitidas(dialogoActual.iid,dialogoActual.fecha||dialogoActual.ds);if(dialogoActual.o0&&dialogoActual.fecha===dialogoActual.o0.f&&!hs.includes(dialogoActual.o0.h))hs=hs.concat([dialogoActual.o0.h]);if(c.hora&&!hs.includes(c.hora)&&adm)hs=hs.concat([c.hora]);hs=[...new Set(hs)].sort();return hs.length?hs.map(h=>opcionHtml(h,h,c.hora)).join(''):'<option value="">Sin horarios ese día</option>'})()}</select></label>
  <p class="w hint" style="margin-top:-4px">${dialogoActual.legacy?'Clase de un solo día (cargada con la versión anterior).':`El turno se repite todos los ${escaparHtml(dn)} a esta hora.`}</p>
  <label>Sede<select name="sede">${adm?opcionHtml('','Sin sede',c.sede)+listaSedes().map(s=>opcionHtml(s.id,s.nombre,c.sede)).join(''):(()=>{let ss=sedesPermitidas(dialogoActual.iid,dialogoActual.fecha||dialogoActual.ds,c.hora);if(dialogoActual.o0&&dialogoActual.fecha===dialogoActual.o0.f&&c.hora===dialogoActual.o0.h&&!ss.includes(dialogoActual.o0.s))ss=[dialogoActual.o0.s].concat(ss);return ss.length?ss.map(id=>opcionHtml(id,sedePorId(id)?.nombre||'Sin sede',c.sede)).join(''):'<option value="">Sin sedes en ese horario</option>'})()}</select></label>
  <fieldset class="w"><legend>Alumnos (máximo 4) · cupo de esta clase: ${nOn}</legend><p class="lvl" id="lvlBox" aria-live="polite">${textoNivelDialogo()}</p><div class="al">${dialogoActual.slots.map((s,i)=>{
    const au=canAus&&s.aus,showF=canAus&&s.on&&s.fijo&&s.name;
    return `<div class="slot${s.on?'':' off'}${au?' aus':''}">
    <input name="al${i}" list="aluList" aria-label="Alumno ${i+1}" placeholder="${s.on?'Alumno '+(i+1):'Lugar cerrado'}" value="${s.on?escaparHtml(s.name):''}" autocomplete="off"${s.on&&!au?'':' disabled'}>
    <p class="nf hint" data-nf="al|${i}" aria-live="polite">${s.on&&!au?avisoFichaNuevaHtml(s.name,'al',i):''}</p>
    <button type="button" class="ic star${s.fijo?' on':''}" data-x="star" data-i="${i}" aria-pressed="${s.fijo}" aria-label="${s.fijo?'Fijo: tocá para marcarlo esporádico':'Esporádico: tocá para marcarlo fijo'}" title="${s.fijo?'Fijo (todas las semanas)':'Esporádico (solo esta fecha)'}"${s.on&&!au?'':' disabled'}>${s.fijo?'★':'☆'}</button>
    ${s.on&&s.name?(()=>{const ai=idAlumnoPorNombre(s.name);return ai?enlaceWhatsAppAlumno(ai,'wa-i'):''})():''}
    ${showF?`<button type="button" class="falta${au?' on':''}" data-x="falta" data-i="${i}" aria-pressed="${au}" title="${au?'Tocá si al final viene':'Marcá si avisó que falta el '+escaparHtml(fl)}">Falta</button>`:''}
    <button type="button" class="ic x" data-x="slot" data-i="${i}" aria-pressed="${!s.on}" aria-label="${s.on?'Cerrar':'Habilitar'} el lugar ${i+1}" title="${s.on?'Cerrar este lugar':'Habilitar este lugar'}"${au?' disabled':''}>×</button>
    ${au?`<label class="rep">Reemplazo de ${escaparHtml(s.name)} (opcional)<input name="rep${i}" list="repList" value="${escaparHtml(s.rep)}" placeholder="Buscá un alumno" autocomplete="off"></label><p class="nf hint" data-nf="rep|${i}" aria-live="polite">${avisoFichaNuevaHtml(s.rep,'rep',i)}</p>`:''}
    </div>`}).join('')}</div>
  <p class="hint" style="margin-top:8px">★ fijo: viene todos los ${escaparHtml(dn)}. Sin estrella: esporádico, solo el ${escaparHtml(fl)}.${canAus?` <b>Falta</b>: avisó que no viene el ${escaparHtml(fl)}; podés cargar un reemplazo.`:''} La cruz cierra o habilita un lugar.</p></fieldset>
  <label class="w">Notas<textarea name="notas" rows="2" placeholder="Objetivos, nivel, pagos…">${escaparHtml(c.notas||'')}</textarea></label>
  </div>
  ${dialogoActual.cid?`<section class="once"><h3>Solo el ${escaparHtml(fl)}</h3><label class="chk"><input type="checkbox" name="cancD"${dialogoActual.cancD?' checked':''}> Cancelar la clase solo esta fecha (lluvia, feriado…)</label></section>`:''}
  ${dialogoActual.msg?`<p class="warn" role="alert">${escaparHtml(dialogoActual.msg)}</p>`:''}
  <footer>${dialogoActual.cid?`<button type="button" class="dang" data-x="del">${dialogoActual.del?'¿Seguro? Tocá de nuevo':'Eliminar turno'}</button>${dialogoActual.legacy?'':'<button type="button" class="ghost" data-x="fin">Dar de baja desde esta fecha</button>'}`:''}<div class="acts" style="margin-left:auto"><button type="button" class="ghost" data-x="close">Cerrar</button><button class="pri">${dialogoActual.warn?'Guardar igual':'Guardar'}</button></div></footer>`;
}
function leerDialogo(){
  const fd=new FormData(formulario),g=k=>String(fd.get(k)??'').trim(),c=dialogoActual.c;
  if(fd.has('inst'))dialogoActual.iid=g('inst');
  dialogoActual.fecha=g('fecha');
  c.hora=g('hora');c.sede=g('sede');c.notas=g('notas');
  dialogoActual.slots.forEach((s,i)=>{if(fd.has('al'+i))s.name=g('al'+i);if(fd.has('rep'+i))s.rep=g('rep'+i)});
  c.cupo=dialogoActual.slots.filter(s=>s.on).length;
  if(formulario.querySelector('[name=cancD]'))dialogoActual.cancD=fd.has('cancD');
}
async function guardarDialogo(){
  leerDialogo();
  const c=dialogoActual.c,fecha=dialogoActual.fecha,canAus=!!dialogoActual.cid&&!dialogoActual.legacy&&!dialogoActual.cancD;
  if(!fecha){dialogoActual.msg='Elegí la fecha.';dibujarDialogo();return}
  if(!estado.ag[dialogoActual.iid]){dialogoActual.msg='Elegí un instructor.';dibujarDialogo();return}
  const on=dialogoActual.slots.filter(s=>s.on&&s.name),fijS=on.filter(s=>s.fijo),espN=on.filter(s=>!s.fijo).map(s=>s.name);
  const ausS=canAus?fijS.filter(s=>s.aus):[],repS=ausS.filter(s=>s.rep);
  const present=on.filter(s=>!(canAus&&s.aus)).map(s=>normalizarTexto(s.name));
  const bad=repS.find(s=>present.includes(normalizarTexto(s.rep))||normalizarTexto(s.rep)===normalizarTexto(s.name));
  if(bad){dialogoActual.msg=`${bad.rep} ya está en esta clase: elegí otro reemplazo para ${bad.name}.`;dialogoActual.warn=false;dibujarDialogo();return}
  if(new Set(repS.map(s=>normalizarTexto(s.rep))).size<repS.length){dialogoActual.msg='El mismo alumno no puede reemplazar a dos personas.';dibujarDialogo();return}
  if(estado.role!=='admin'){const same=dialogoActual.o0&&fecha===dialogoActual.o0.f&&c.hora===dialogoActual.o0.h&&c.sede===dialogoActual.o0.s;
    if(!same&&!permitidoEnFranja(dialogoActual.iid,fecha,c.hora,c.sede)){dialogoActual.msg=`Ese día, hora y sede están fuera de tus horarios. Elegí un horario dentro de tus franjas.`;dialogoActual.warn=false;dibujarDialogo();return}}
  const cap=canchasDeSede(c.sede);
  if(cap){const fechas=dialogoActual.legacy?[fecha]:[0,1,2,3,4,5,6,7,8].map(w=>formatearFecha(sumarDias(parsearFecha(fecha),7*w)));
    for(const f2 of fechas){if(f2===fecha&&dialogoActual.cid&&dialogoActual.cancD)continue;const n=canchasOcupadas(f2,c.hora,c.sede,dialogoActual.cid);
      if(n>=cap){dialogoActual.msg=`${sedePorId(c.sede)?.nombre||'La sede'} ya tiene ${pluralizar(n,'turno','turnos')} el ${fechaLarga(f2)} a las ${c.hora} y tiene ${pluralizar(cap,'cancha','canchas')}. Elegí otro horario o sede.`;dialogoActual.warn=false;dibujarDialogo();return}}}
  if(!dialogoActual.warn){
    const clash=clasesDelDia(fecha).filter(o=>o.cid!==dialogoActual.cid&&!o.canc&&seSuperponen(o.hora,c.hora)&&o.iid===dialogoActual.iid);
    let msg='';
    if(clash.length){const o=clash[0];msg=`${nombreDeInstructor(dialogoActual.iid)} ya tiene otra clase el ${fechaLarga(fecha)} a las ${o.hora}.`}
    const busy=repS.find(s=>{const id=idAlumnoPorNombre(s.rep);return id&&clasesDelDia(fecha).some(o=>o.cid!==dialogoActual.cid&&!o.canc&&seSuperponen(o.hora,c.hora)&&o.al.includes(id))});
    if(!msg&&busy)msg=`${busy.rep} ya tiene otra clase el ${fechaLarga(fecha)} a las ${c.hora}.`;
    const tot=fijS.length-ausS.length+repS.length+espN.length;
    if(!msg&&tot>c.cupo)msg=`Esa fecha queda con ${tot} alumnos y el cupo de la clase es ${c.cupo}.`;
    const nv=[...new Map(on.filter(s=>!(canAus&&s.aus)).map(s=>s.name).concat(repS.map(s=>s.rep)).filter(esFichaNueva).map(n=>[normalizarTexto(n),n.trim().replace(/\s+/g,' ')])).values()];
    if(nv.length){const ls=nv.length>1?nv.slice(0,-1).join(', ')+' y '+nv[nv.length-1]:nv[0];
      msg=(msg?msg+' ':'')+(nv.length>1?`Se van a crear fichas nuevas para ${ls}.`:`Se va a crear una ficha nueva para ${ls}.`)+' Revisá que esté bien escrito o tocá "Guardar igual".'}
    if(msg){dialogoActual.msg=msg;dialogoActual.warn=true;dibujarDialogo();return}
  }
  const R=resolverAlumnos('');
  const fijIds=[...new Set(fijS.map(s=>R.get(s.name)).filter(Boolean))];
  const ausIds=ausS.map(s=>R.get(s.name)).filter(x=>x&&fijIds.includes(x));
  const reemp={};for(const s of repS){const r=R.get(s.rep),ab=R.get(s.name);if(r&&ab&&!fijIds.includes(r))reemp[r]=ab}
  const espIds=[...new Set(espN.map(R.get).filter(Boolean))].filter(x=>!fijIds.includes(x)&&!reemp[x]);
  c.alumnos=fijIds;c.dia=diaDeSemana(parsearFecha(fecha));
  if(dialogoActual.legacy){c.desde=fecha;c.hasta=fecha}
  else{if(!dialogoActual.cid||!c.desde||fecha<c.desde)c.desde=fecha;if(c.hasta&&fecha>c.hasta)delete c.hasta}
  delete c.tipo;delete c.fecha;delete c.cancelada;delete c.estilo;delete c.cat;delete c.cancha;
  const idClase=dialogoActual.cid||crearId('c'),jobs=[];
  if(dialogoActual.cid&&dialogoActual.orig!==dialogoActual.iid&&estado.ag[dialogoActual.orig]){const o=copiaProfunda(estado.ag[dialogoActual.orig]);delete o.clases[idClase];for(const k in o.exc||{})if(k.startsWith(idClase+'|'))delete o.exc[k];jobs.push([dialogoActual.orig,o])}
  const a=copiaProfunda(estado.ag[dialogoActual.iid]);a.clases=a.clases||{};a.exc=a.exc||{};a.clases[idClase]=c;
  if(dialogoActual.cid&&dialogoActual.ds!==fecha)delete a.exc[idClase+'|'+dialogoActual.ds];
  const k=idClase+'|'+fecha,e={ausentes:ausIds,extra:espIds.concat(Object.keys(reemp)),cancelada:!!(dialogoActual.cid&&dialogoActual.cancD)};
  if(Object.keys(reemp).length)e.reemp=reemp;
  if(e.cancelada&&dialogoActual.cid){const old=(estado.ag[dialogoActual.iid].exc||{})[k]||{};e.ausentes=old.ausentes||[];if(old.reemp)e.reemp=old.reemp;e.extra=old.extra||e.extra}
  if(e.cancelada||e.ausentes.length||e.extra.length)a.exc[k]=e;else delete a.exc[k];
  jobs.push([dialogoActual.iid,a]);
  cerrarDialogo();
  guardarLote(b=>{for(const [id,p] of R.creates)escribirAlumno(b,id,p);for(const [id,x] of jobs)escribirAgenda(b,id,x)},R.creates.length?`Clase guardada · ${pluralizar(R.creates.length,'ficha nueva','fichas nuevas')} de alumno`:'Clase guardada').catch(()=>{});
}
function darDeBajaClase(fin){
  const a=copiaProfunda(estado.ag[dialogoActual.iid]),idClase=dialogoActual.cid,c=a.clases?.[idClase],idInstructor=dialogoActual.iid;
  if(!c){cerrarDialogo();return}
  if(c.tipo==='esp')fin=false;
  if(fin){const h=formatearFecha(sumarDias(parsearFecha(dialogoActual.ds),-1));if(h<(c.desde||''))fin=false;else c.hasta=h}
  if(!fin){delete a.clases[idClase];for(const k in a.exc||{})if(k.startsWith(idClase+'|'))delete a.exc[k]}
  cerrarDialogo();
  guardarAgenda(idInstructor,a,fin?'Turno fijo dado de baja desde esa fecha':'Clase eliminada').catch(()=>{});
}

/* ---------- eventos del diálogo ---------- */
function iniciarDialogoClase(){
formulario.addEventListener('click',e=>{
  const b=e.target.closest('button[data-x]');if(!b||!dialogoActual)return;
  const x=b.dataset.x;
  if(x==='close')cerrarDialogo();
  else if(x==='del'){if(!dialogoActual.del){leerDialogo();dialogoActual.del=true;dibujarDialogo();return}darDeBajaClase(false)}
  else if(x==='fin')darDeBajaClase(true);
  else if(x==='falta'){leerDialogo();const s=dialogoActual.slots[+b.dataset.i];s.aus=!s.aus;if(!s.aus)s.rep='';dialogoActual.warn=false;dialogoActual.msg='';dibujarDialogo();formulario.querySelector(`button[data-x=falta][data-i="${b.dataset.i}"]`)?.focus()}
  else if(x==='sug'){const inp=formulario.querySelector(`[name="${b.dataset.f}${b.dataset.i}"]`);if(inp){inp.value=b.dataset.v;actualizarNivel();if(dialogoActual.warn){dialogoActual.warn=false;dialogoActual.msg='';const pb=formulario.querySelector('footer .pri');if(pb)pb.textContent='Guardar';formulario.querySelector('.warn')?.remove()}inp.focus()}}
  else if(x==='star'){leerDialogo();const s=dialogoActual.slots[+b.dataset.i];s.fijo=!s.fijo;dialogoActual.warn=false;dialogoActual.msg='';dibujarDialogo();formulario.querySelector(`button[data-x=star][data-i="${b.dataset.i}"]`)?.focus()}
  else if(x==='slot'){leerDialogo();const s=dialogoActual.slots[+b.dataset.i];if(s.on&&dialogoActual.slots.filter(v=>v.on).length===1){mostrarAviso('La clase necesita al menos un lugar');return}s.on=!s.on;dialogoActual.warn=false;dialogoActual.msg='';dibujarDialogo();formulario.querySelector(`button[data-x=slot][data-i="${b.dataset.i}"]`)?.focus()}
});
formulario.addEventListener('change',e=>{
  if(!dialogoActual)return;
  if(['sede','fecha','hora','cat','cancD'].includes(e.target.name)){leerDialogo();if(estado.role!=='admin'&&dialogoActual){const ss=sedesPermitidas(dialogoActual.iid,dialogoActual.fecha||dialogoActual.ds,dialogoActual.c.hora);if(e.target.name!=='sede'&&!ss.includes(dialogoActual.c.sede)&&!(dialogoActual.o0&&dialogoActual.fecha===dialogoActual.o0.f&&dialogoActual.c.hora===dialogoActual.o0.h&&dialogoActual.c.sede===dialogoActual.o0.s))dialogoActual.c.sede=ss[0]||''}dialogoActual.warn=false;dialogoActual.msg='';dibujarDialogo()}
  else if(dialogoActual.warn){dialogoActual.warn=false;dialogoActual.msg='';const b=formulario.querySelector('footer .pri');if(b)b.textContent='Guardar';formulario.querySelector('.warn')?.remove()}
});
formulario.addEventListener('submit',e=>{e.preventDefault();if(dialogoActual)guardarDialogo()});
formulario.addEventListener('input',e=>{if(/^(al|rep)\d$/.test(e.target.name||''))actualizarNivel()});
dialogo.addEventListener('close',()=>{dialogoActual=null});
}
/* true si el elemento está dentro del formulario del diálogo (index.html lo usa para no tratar sus botones como botones de pantalla) */
const dialogoContiene=el=>formulario.contains(el);

export { abrirClase, cerrarDialogo, iniciarDialogoClase, dialogoContiene, idAlumnoPorNombre, esFichaNueva, nombresParecidos, opcionesReemplazo, distanciaEdicion };
