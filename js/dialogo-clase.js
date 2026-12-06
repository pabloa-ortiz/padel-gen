/* Diálogo de Clase (etapa 5e): la ventana para crear, editar, dar de baja o cancelar un turno, con sus alumnos, faltas y reemplazos.
   Qué exporta: openClase (abre el diálogo: turno nuevo o existente), closeDlg, iniciarDialogoClase (conecta los clics y cambios del formulario),
   dialogoContiene (¿este elemento está dentro del diálogo?) y piezas sueltas: aluIdOf, aluByName, esNuevo, parecidos, repOptions, lev.
   Piezas internas: drawDlg (dibuja el formulario), readDlg (lee lo escrito), saveDlg (valida y guarda: control de canchas de 8 semanas, avisos, fichas nuevas) y removeClase (eliminar / dar de baja).
   D es el estado del diálogo abierto (null si está cerrado): instructor, fecha, turno y los 4 lugares con su falta y reemplazo.
   Usa: js/estado.js (S), js/util.js, js/reglas.js (nivel, cupo, canchas, permisos), js/firebase.js (commit, aluOps, agendaOps, saveAgenda) y js/comunes.js (TODAY, nameOf, resolver, waAlu…).
   No importa ninguna pantalla (no hay imports en círculo). Lo llama: index.html (clics en tarjetas y casilleros, botón "Nueva clase", "Abrir clase" de Alumnos y closeAllDlg). */
import { $, esc, DL, ymd, pd, add, wd, gid, clone, fmtLong, opt, pl, norm } from './util.js?v=1.3.0';
import { S } from './estado.js?v=1.3.0';
import { EST, GEN, objOf, cupoOf, sedes, CATN, sede, capOf, ocupadas, cat, evAlu, nivelOf, dispOf, nivLbl, hours, solapa, slots, isStaff, canEdit, permitido, occ } from './reglas.js?v=1.3.0';
import { commit, aluOps, agendaOps, saveAgenda } from './firebase.js?v=1.3.0';
import { TODAY, instName, fullN, cmpAlu, nameOf, toast, insts, resolver, waAlu } from './comunes.js?v=1.3.0';

let D=null;
const dlg=$('#dlg'),F=$('#df');

const fmtN=v=>v.toLocaleString('es-AR',{maximumFractionDigits:2});
const aluIdOf=n=>{const k=norm(n);return k?Object.entries(S.alu).find(([,a])=>norm(fullN(a))===k)?.[0]:undefined};
const aluByName=n=>{const k=norm(n);if(!k)return null;return Object.keys(S.alu).find(id=>norm(fullN(S.alu[id]))===k)||null};

/* opciones válidas para un instructor en una fecha */
const horasOk=(iid,ds)=>slots().filter(h=>permitido(iid,ds,h,''));
const sedesOk=(iid,ds,h)=>sedes().map(x=>x.id).filter(id=>permitido(iid,ds,h,id));
function openClase(p){
  if(!isStaff())return;
  const isNew=!p.cid;
  const iid=p.iid||(S.role==='admin'?(S.f.inst||S.myId||insts()[0]?.[0]):S.myId);
  if(!iid||!S.ag[iid]){toast(S.role==='admin'?'Primero creá un instructor en Ajustes':'Tu cuenta no tiene un perfil de instructor');return}
  if(!canEdit(iid))return;
  const a=S.ag[iid],ds=p.ds||TODAY;
  if(isNew&&S.role!=='admin'&&!(a.franjas||[]).length){toast('Pedile al administrador que cargue tus horarios');return}
  let c=isNew?{dia:wd(pd(ds)),desde:ds,hora:p.hora||hours()[0],sede:S.f.sede||sedes()[0]?.id||'',cupo:4,alumnos:[],notas:''}:clone(a.clases?.[p.cid]);
  if(isNew&&S.role!=='admin'){const hs=horasOk(iid,ds);if(!hs.includes(c.hora))c.hora=hs.find(h=>h>=c.hora)||hs[0]||c.hora;const ss=sedesOk(iid,ds,c.hora);if(!ss.includes(c.sede))c.sede=ss[0]||''}
  const legacy=c.tipo==='esp',ex=isNew?{}:clone((a.exc||{})[p.cid+'|'+ds]);
  const reemp=ex.reemp||{},aus=ex.ausentes||[];
  const fij=legacy?[]:(c.alumnos||[]),esp=(legacy?(c.alumnos||[]):[]).concat((ex.extra||[]).filter(x=>!reemp[x]));
  const repOf={};for(const [r,ab] of Object.entries(reemp))repOf[ab]=r;
  const list=fij.map(x=>({name:nameOf(x),fijo:true,aus:aus.includes(x),rep:repOf[x]?nameOf(repOf[x]):''})).concat(esp.map(x=>({name:nameOf(x),fijo:false,aus:false,rep:''})));
  const cu=Math.min(4,Math.max(cupoOf(c),list.length));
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
function lvlText(){const ids=dlgIds(),n=nivelOf(ids),d=dispOf(ids);
  /* detalle de niveles dispares: de mayor a menor nivel; las damas con su categoría y el valor ajustado */
  const dd=d?`<span class="dsp">⚠ Niveles dispares (diferencia ${d.dif}): ${[...new Set(d.xs)].sort((a,b)=>evAlu(S.alu[a])-evAlu(S.alu[b])).map(x=>{const a=S.alu[x],v=evAlu(a);
    return esc(nameOf(x))+' '+(a.genero==='dama'?`${CATN[+a.cat-1]} dam (cuenta como ${CATN[v-1]} cab)`:`${CATN[v-1]} cab`)}).join(' · ')}</span>`:'';
  return (n?`Nivel del turno: <b>${nivLbl(n)}</b> <span class="muted">(${fmtN(n.dam?n.davg:n.avg)})</span>`:'Nivel del turno: <span class="muted">sin datos (cargá alumnos con categoría)</span>')+dd}
function updLvl(){if(!D)return;const sl=D.slots;F.querySelectorAll('.slot').forEach((el,i)=>{const a=el.querySelector('[name^=al]'),r=el.querySelector('[name^=rep]');if(a&&!a.disabled)sl[i].name=a.value.trim();if(r)sl[i].rep=r.value.trim()});const e=$('#lvlBox');if(e)e.innerHTML=lvlText();updNuevos()}
/* aviso de ficha nueva: el nombre escrito no coincide con ningún alumno */
function lev(a,b){if(Math.abs(a.length-b.length)>2)return 9;let p=[...Array(b.length+1).keys()];for(let i=1;i<=a.length;i++){const q=[i];for(let j=1;j<=b.length;j++)q[j]=Math.min(p[j]+1,q[j-1]+1,p[j-1]+(a[i-1]===b[j-1]?0:1));p=q}return p[b.length]}
function parecidos(n){const k=norm(n),w=k.split(' ').filter(x=>x.length>1);if(!w.length)return [];
  const all=Object.values(S.alu).map(fullN).filter(Boolean),nw=x=>norm(x).split(' ');
  let r=all.filter(x=>w.every(p=>nw(x).some(y=>y.startsWith(p))));
  if(!r.length)r=all.filter(x=>lev(norm(x),k)<=2);
  return r.sort((a,b)=>a.localeCompare(b,'es')).slice(0,2)}
const esNuevo=n=>!!norm(n)&&!aluIdOf(n);
function nfHtml(n,f,i){if(!esNuevo(n))return '';const ps=parecidos(n);
  return `<span class="nfx">Ficha nueva: no está en la lista.</span>${ps.length?` ¿Quisiste decir ${ps.map(x=>`<button type="button" class="linkb" data-x="sug" data-f="${f}" data-i="${i}" data-v="${esc(x)}">${esc(x)}</button>`).join(' o ')}?`:''}`}
function updNuevos(){if(!D)return;F.querySelectorAll('[data-nf]').forEach(el=>{const [f,i]=el.dataset.nf.split('|'),inp=F.querySelector(`[name="${f}${i}"]`);el.innerHTML=inp&&!inp.disabled?nfHtml(inp.value,f,i):''})}
/* lista para reemplazos: primero mismo nivel y objetivo, después mismo nivel */
function repOptions(skip,objT,lv){
  const no=new Set((skip||[]).map(norm));
  const rank=a=>(lv&&evAlu(a)===lv?0:2)+(objT&&objT!=='mix'&&a.obj===objT?0:1);
  return Object.values(S.alu).filter(a=>!no.has(norm(fullN(a)))).sort((x,y)=>rank(x)-rank(y)||cmpAlu(x,y))
    .map(a=>{const sameC=lv&&evAlu(a)===lv,sameO=objT&&objT!=='mix'&&a.obj===objT;
      return `<option value="${esc(fullN(a))}" label="${esc([cat(a.cat)?.nombre||'Sin categoría',GEN[a.genero]||'',EST[a.obj]||''].filter(Boolean).join(' · '))}${sameC&&sameO?' · mismo nivel y objetivo':sameC?' · mismo nivel':''}">`}).join('');
}
function drawDlg(){
  const {c}=D,sd=sede(c.sede),adm=S.role==='admin',dn=D.fecha?DL[wd(pd(D.fecha))].toLowerCase():'',fl=D.fecha?fmtLong(D.fecha):'el día elegido';
  const nOn=D.slots.filter(s=>s.on).length,canAus=!!D.cid&&!D.legacy&&!D.cancD;
  F.innerHTML=`<header><h2>${D.cid?'Editar clase':'Nueva clase'}</h2><button type="button" class="ic" data-x="close" aria-label="Cerrar">×</button></header>
  <datalist id="aluList">${Object.values(S.alu).sort(cmpAlu).map(a=>`<option value="${esc(fullN(a))}">`).join('')}</datalist>
  <datalist id="repList">${(()=>{const pres=D.slots.filter(x=>x.on&&x.name&&!x.aus).map(x=>aluIdOf(x.name)).filter(Boolean);return repOptions(D.slots.filter(x=>x.on&&x.name).map(x=>x.name),objOf(pres),nivelOf(pres)?.cv)})()}</datalist>
  <div class="fg">
  ${adm?`<label class="w">Instructor<select name="inst">${insts().map(([id,a])=>opt(id,a.nombre||'Instructor',D.iid)).join('')}</select></label>`:`<p class="w muted" style="margin:0">Instructor: <b>${esc(instName(D.iid))}</b></p>`}
  <label>Fecha<input type="date" name="fecha" value="${esc(D.fecha)}"></label>
  <label>Hora<select name="hora">${(()=>{let hs=adm?slots():horasOk(D.iid,D.fecha||D.ds);if(D.o0&&D.fecha===D.o0.f&&!hs.includes(D.o0.h))hs=hs.concat([D.o0.h]);if(c.hora&&!hs.includes(c.hora)&&adm)hs=hs.concat([c.hora]);hs=[...new Set(hs)].sort();return hs.length?hs.map(h=>opt(h,h,c.hora)).join(''):'<option value="">Sin horarios ese día</option>'})()}</select></label>
  <p class="w hint" style="margin-top:-4px">${D.legacy?'Clase de un solo día (cargada con la versión anterior).':`El turno se repite todos los ${esc(dn)} a esta hora.`}</p>
  <label>Sede<select name="sede">${adm?opt('','Sin sede',c.sede)+sedes().map(s=>opt(s.id,s.nombre,c.sede)).join(''):(()=>{let ss=sedesOk(D.iid,D.fecha||D.ds,c.hora);if(D.o0&&D.fecha===D.o0.f&&c.hora===D.o0.h&&!ss.includes(D.o0.s))ss=[D.o0.s].concat(ss);return ss.length?ss.map(id=>opt(id,sede(id)?.nombre||'Sin sede',c.sede)).join(''):'<option value="">Sin sedes en ese horario</option>'})()}</select></label>
  <fieldset class="w"><legend>Alumnos (máximo 4) · cupo de esta clase: ${nOn}</legend><p class="lvl" id="lvlBox" aria-live="polite">${lvlText()}</p><div class="al">${D.slots.map((s,i)=>{
    const au=canAus&&s.aus,showF=canAus&&s.on&&s.fijo&&s.name;
    return `<div class="slot${s.on?'':' off'}${au?' aus':''}">
    <input name="al${i}" list="aluList" aria-label="Alumno ${i+1}" placeholder="${s.on?'Alumno '+(i+1):'Lugar cerrado'}" value="${s.on?esc(s.name):''}" autocomplete="off"${s.on&&!au?'':' disabled'}>
    <p class="nf hint" data-nf="al|${i}" aria-live="polite">${s.on&&!au?nfHtml(s.name,'al',i):''}</p>
    <button type="button" class="ic star${s.fijo?' on':''}" data-x="star" data-i="${i}" aria-pressed="${s.fijo}" aria-label="${s.fijo?'Fijo: tocá para marcarlo esporádico':'Esporádico: tocá para marcarlo fijo'}" title="${s.fijo?'Fijo (todas las semanas)':'Esporádico (solo esta fecha)'}"${s.on&&!au?'':' disabled'}>${s.fijo?'★':'☆'}</button>
    ${s.on&&s.name?(()=>{const ai=aluByName(s.name);return ai?waAlu(ai,'wa-i'):''})():''}
    ${showF?`<button type="button" class="falta${au?' on':''}" data-x="falta" data-i="${i}" aria-pressed="${au}" title="${au?'Tocá si al final viene':'Marcá si avisó que falta el '+esc(fl)}">Falta</button>`:''}
    <button type="button" class="ic x" data-x="slot" data-i="${i}" aria-pressed="${!s.on}" aria-label="${s.on?'Cerrar':'Habilitar'} el lugar ${i+1}" title="${s.on?'Cerrar este lugar':'Habilitar este lugar'}"${au?' disabled':''}>×</button>
    ${au?`<label class="rep">Reemplazo de ${esc(s.name)} (opcional)<input name="rep${i}" list="repList" value="${esc(s.rep)}" placeholder="Buscá un alumno" autocomplete="off"></label><p class="nf hint" data-nf="rep|${i}" aria-live="polite">${nfHtml(s.rep,'rep',i)}</p>`:''}
    </div>`}).join('')}</div>
  <p class="hint" style="margin-top:8px">★ fijo: viene todos los ${esc(dn)}. Sin estrella: esporádico, solo el ${esc(fl)}.${canAus?` <b>Falta</b>: avisó que no viene el ${esc(fl)}; podés cargar un reemplazo.`:''} La cruz cierra o habilita un lugar.</p></fieldset>
  <label class="w">Notas<textarea name="notas" rows="2" placeholder="Objetivos, nivel, pagos…">${esc(c.notas||'')}</textarea></label>
  </div>
  ${D.cid?`<section class="once"><h3>Solo el ${esc(fl)}</h3><label class="chk"><input type="checkbox" name="cancD"${D.cancD?' checked':''}> Cancelar la clase solo esta fecha (lluvia, feriado…)</label></section>`:''}
  ${D.msg?`<p class="warn" role="alert">${esc(D.msg)}</p>`:''}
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
  if(!S.ag[D.iid]){D.msg='Elegí un instructor.';drawDlg();return}
  const on=D.slots.filter(s=>s.on&&s.name),fijS=on.filter(s=>s.fijo),espN=on.filter(s=>!s.fijo).map(s=>s.name);
  const ausS=canAus?fijS.filter(s=>s.aus):[],repS=ausS.filter(s=>s.rep);
  const present=on.filter(s=>!(canAus&&s.aus)).map(s=>norm(s.name));
  const bad=repS.find(s=>present.includes(norm(s.rep))||norm(s.rep)===norm(s.name));
  if(bad){D.msg=`${bad.rep} ya está en esta clase: elegí otro reemplazo para ${bad.name}.`;D.warn=false;drawDlg();return}
  if(new Set(repS.map(s=>norm(s.rep))).size<repS.length){D.msg='El mismo alumno no puede reemplazar a dos personas.';drawDlg();return}
  if(S.role!=='admin'){const same=D.o0&&fecha===D.o0.f&&c.hora===D.o0.h&&c.sede===D.o0.s;
    if(!same&&!permitido(D.iid,fecha,c.hora,c.sede)){D.msg=`Ese día, hora y sede están fuera de tus horarios. Elegí un horario dentro de tus franjas.`;D.warn=false;drawDlg();return}}
  const cap=capOf(c.sede);
  if(cap){const fechas=D.legacy?[fecha]:[0,1,2,3,4,5,6,7,8].map(w=>ymd(add(pd(fecha),7*w)));
    for(const f2 of fechas){if(f2===fecha&&D.cid&&D.cancD)continue;const n=ocupadas(f2,c.hora,c.sede,D.cid);
      if(n>=cap){D.msg=`${sede(c.sede)?.nombre||'La sede'} ya tiene ${pl(n,'turno','turnos')} el ${fmtLong(f2)} a las ${c.hora} y tiene ${pl(cap,'cancha','canchas')}. Elegí otro horario o sede.`;D.warn=false;drawDlg();return}}}
  if(!D.warn){
    const clash=occ(fecha).filter(o=>o.cid!==D.cid&&!o.canc&&solapa(o.hora,c.hora)&&o.iid===D.iid);
    let msg='';
    if(clash.length){const o=clash[0];msg=`${instName(D.iid)} ya tiene otra clase el ${fmtLong(fecha)} a las ${o.hora}.`}
    const busy=repS.find(s=>{const id=aluIdOf(s.rep);return id&&occ(fecha).some(o=>o.cid!==D.cid&&!o.canc&&solapa(o.hora,c.hora)&&o.al.includes(id))});
    if(!msg&&busy)msg=`${busy.rep} ya tiene otra clase el ${fmtLong(fecha)} a las ${c.hora}.`;
    const tot=fijS.length-ausS.length+repS.length+espN.length;
    if(!msg&&tot>c.cupo)msg=`Esa fecha queda con ${tot} alumnos y el cupo de la clase es ${c.cupo}.`;
    const nv=[...new Map(on.filter(s=>!(canAus&&s.aus)).map(s=>s.name).concat(repS.map(s=>s.rep)).filter(esNuevo).map(n=>[norm(n),n.trim().replace(/\s+/g,' ')])).values()];
    if(nv.length){const ls=nv.length>1?nv.slice(0,-1).join(', ')+' y '+nv[nv.length-1]:nv[0];
      msg=(msg?msg+' ':'')+(nv.length>1?`Se van a crear fichas nuevas para ${ls}.`:`Se va a crear una ficha nueva para ${ls}.`)+' Revisá que esté bien escrito o tocá "Guardar igual".'}
    if(msg){D.msg=msg;D.warn=true;drawDlg();return}
  }
  const R=resolver('');
  const fijIds=[...new Set(fijS.map(s=>R.get(s.name)).filter(Boolean))];
  const ausIds=ausS.map(s=>R.get(s.name)).filter(x=>x&&fijIds.includes(x));
  const reemp={};for(const s of repS){const r=R.get(s.rep),ab=R.get(s.name);if(r&&ab&&!fijIds.includes(r))reemp[r]=ab}
  const espIds=[...new Set(espN.map(R.get).filter(Boolean))].filter(x=>!fijIds.includes(x)&&!reemp[x]);
  c.alumnos=fijIds;c.dia=wd(pd(fecha));
  if(D.legacy){c.desde=fecha;c.hasta=fecha}
  else{if(!D.cid||!c.desde||fecha<c.desde)c.desde=fecha;if(c.hasta&&fecha>c.hasta)delete c.hasta}
  delete c.tipo;delete c.fecha;delete c.cancelada;delete c.estilo;delete c.cat;delete c.cancha;
  const cid=D.cid||gid('c'),jobs=[];
  if(D.cid&&D.orig!==D.iid&&S.ag[D.orig]){const o=clone(S.ag[D.orig]);delete o.clases[cid];for(const k in o.exc||{})if(k.startsWith(cid+'|'))delete o.exc[k];jobs.push([D.orig,o])}
  const a=clone(S.ag[D.iid]);a.clases=a.clases||{};a.exc=a.exc||{};a.clases[cid]=c;
  if(D.cid&&D.ds!==fecha)delete a.exc[cid+'|'+D.ds];
  const k=cid+'|'+fecha,e={ausentes:ausIds,extra:espIds.concat(Object.keys(reemp)),cancelada:!!(D.cid&&D.cancD)};
  if(Object.keys(reemp).length)e.reemp=reemp;
  if(e.cancelada&&D.cid){const old=(S.ag[D.iid].exc||{})[k]||{};e.ausentes=old.ausentes||[];if(old.reemp)e.reemp=old.reemp;e.extra=old.extra||e.extra}
  if(e.cancelada||e.ausentes.length||e.extra.length)a.exc[k]=e;else delete a.exc[k];
  jobs.push([D.iid,a]);
  closeDlg();
  commit(b=>{for(const [id,p] of R.creates)aluOps(b,id,p);for(const [id,x] of jobs)agendaOps(b,id,x)},R.creates.length?`Clase guardada · ${pl(R.creates.length,'ficha nueva','fichas nuevas')} de alumno`:'Clase guardada').catch(()=>{});
}
function removeClase(fin){
  const a=clone(S.ag[D.iid]),cid=D.cid,c=a.clases?.[cid],iid=D.iid;
  if(!c){closeDlg();return}
  if(c.tipo==='esp')fin=false;
  if(fin){const h=ymd(add(pd(D.ds),-1));if(h<(c.desde||''))fin=false;else c.hasta=h}
  if(!fin){delete a.clases[cid];for(const k in a.exc||{})if(k.startsWith(cid+'|'))delete a.exc[k]}
  closeDlg();
  saveAgenda(iid,a,fin?'Turno fijo dado de baja desde esa fecha':'Clase eliminada').catch(()=>{});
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
  else if(x==='slot'){readDlg();const s=D.slots[+b.dataset.i];if(s.on&&D.slots.filter(v=>v.on).length===1){toast('La clase necesita al menos un lugar');return}s.on=!s.on;D.warn=false;D.msg='';drawDlg();F.querySelector(`button[data-x=slot][data-i="${b.dataset.i}"]`)?.focus()}
});
F.addEventListener('change',e=>{
  if(!D)return;
  if(['sede','fecha','hora','cat','cancD'].includes(e.target.name)){readDlg();if(S.role!=='admin'&&D){const ss=sedesOk(D.iid,D.fecha||D.ds,D.c.hora);if(e.target.name!=='sede'&&!ss.includes(D.c.sede)&&!(D.o0&&D.fecha===D.o0.f&&D.c.hora===D.o0.h&&D.c.sede===D.o0.s))D.c.sede=ss[0]||''}D.warn=false;D.msg='';drawDlg()}
  else if(D.warn){D.warn=false;D.msg='';const b=F.querySelector('footer .pri');if(b)b.textContent='Guardar';F.querySelector('.warn')?.remove()}
});
F.addEventListener('submit',e=>{e.preventDefault();if(D)saveDlg()});
F.addEventListener('input',e=>{if(/^(al|rep)\d$/.test(e.target.name||''))updLvl()});
dlg.addEventListener('close',()=>{D=null});
}
/* true si el elemento está dentro del formulario del diálogo (index.html lo usa para no tratar sus botones como botones de pantalla) */
const dialogoContiene=el=>F.contains(el);

export { openClase, closeDlg, iniciarDialogoClase, dialogoContiene, aluIdOf, aluByName, esNuevo, parecidos, repOptions, lev };
