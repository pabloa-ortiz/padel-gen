/* Vista Alumnos (etapa 5b): tabla de alumnos (orden, filtros, búsqueda), alta/edición, "Completar datos" paso a paso y la ficha con las clases de un alumno.
   Qué exporta: dibujarAlumnos (arma la pantalla en #main), rellenarTablaAlumnos (rellena solo la tabla y los números, sin redibujar todo), dibujarFichaAlumno (ficha de clases),
   colaDeCompletar y validarTarjetaCompletar (cola y botón de "Completar datos"), tieneDatosFaltantes, clasesPorAlumno, categoriasPorMigrar / objetivosSugeridos / alumnosSinApellido (avisos de migración) y crearFichasFaltantes (crear fichas de los nombres sueltos).
   Usa: js/estado.js (estado), js/util.js, js/reglas.js (categoriaPorId, GENEROS, OBJETIVOS, clasesDelDia…), js/firebase.js (guardarLote, escribirAlumno, escribirAgenda) y js/comunes.js (avisosHtml, encabezadoPaginaHtml, nombreDeAlumno, enlaceWhatsAppAlumno…).
   Lo llama: dibujar() en index.html cuando la pestaña es "alumnos"; los clics (compStart, aluVer, aluSort… son claves de la tabla "acciones", no nombres de funciones) siguen en index.html y usan estas funciones. */
import { $, escaparHtml, DIAS_CORTOS, DIAS_LARGOS, formatearFecha, parsearFecha, sumarDias, diaDeSemana, fechaLarga, colorValido, opcionHtml, pluralizar, normalizarTexto, copiaProfunda } from '../util.js?v=1.3.0';
import { estado } from '../estado.js?v=1.3.0';
import { categoriaPorId, listaCategorias, GENEROS, OBJETIVOS, esIdDeAlumno, clasesDelDia, puedeEditar } from '../reglas.js?v=1.3.0';
import { guardarLote, escribirAlumno, escribirAgenda } from '../firebase.js?v=1.3.0';
import { HOY, compararAlumnos, separarNombre, nombreCompleto, avisosHtml, encabezadoPaginaHtml, nombreDeSedeDeClase, nombreDeInstructor, nombreDeAlumno, enlaceWhatsAppAlumno, resolverAlumnos } from '../comunes.js?v=1.3.0';

/* ---------- Alumnos (instructores y Editor) ---------- */
/* orden de la tabla de Alumnos: x,y = [id,ficha]; los "sin cargar" van siempre al final */
const COLUMNAS_ALUMNOS=[['nom','Nombre completo'],['cat','Categoría'],['gen','Género'],['obj','Objetivo'],['cla','Clases']];
function ordenarAlumnos(x,y,cnt){
  const {col,dir}=estado.as,a=x[1],b=y[1];
  const key=(f)=>col==='cat'?(categoriaPorId(f.cat)?+f.cat:null):col==='gen'?(GENEROS[f.genero]?(f.genero==='dama'?0:1):null):col==='obj'?(OBJETIVOS[f.obj]?(f.obj==='comp'?0:1):null):null;
  if(col==='cla'){const d=((cnt[y[0]]||0)-(cnt[x[0]]||0))*dir;return d||compararAlumnos(a,b)}
  if(col!=='nom'){const ka=key(a),kb=key(b);
    if(ka===null&&kb!==null)return 1;if(kb===null&&ka!==null)return -1;
    if(ka!==null&&ka!==kb)return (ka-kb)*dir}
  return col==='nom'?compararAlumnos(a,b)*dir:compararAlumnos(a,b)}
const encabezadoTablaAlumnos=()=>COLUMNAS_ALUMNOS.map(([c,t])=>{const on=estado.as.col===c,asc=(c==='cla')?estado.as.dir===-1:estado.as.dir===1;
  return `<th${c==='cla'?' class="num"':''} aria-sort="${on?(asc?'ascending':'descending'):'none'}"><button class="thb${on?' on':''}" data-a="aluSort" data-c="${c}" title="${on?'Invertir el orden':'Ordenar por '+t.toLowerCase()}">${t}${on?` <span class="ar" aria-hidden="true">${estado.as.dir===1?'▲':'▼'}</span>`:''}</button></th>`}).join('')+'<th><span class="sr">Acciones</span></th>';
export function clasesPorAlumno(){const m={},inc=x=>{m[x]=(m[x]||0)+1};for(const a of Object.values(estado.ag)){
  for(const c of Object.values(a.clases||{})){if(c.tipo==='esp'?(c.fecha<HOY):(c.hasta&&c.hasta<HOY))continue;(c.alumnos||[]).forEach(inc)}
  for(const [k,e] of Object.entries(a.exc||{}))if(k.split('|')[1]>=HOY)(e.extra||[]).forEach(inc)}return m}
/* objetivo sugerido por los turnos fijos (tipo de clase de la versión anterior) */
/* alumnos con categoría del sistema anterior: se convierten por el nombre de la categoría */
const categoriaDesdeNombre=n=>{const t=normalizarTexto(n);if(/inici/.test(t))return '9';const m=t.match(/^([1-8])/);return m?m[1]:''};
export function categoriasPorMigrar(){const mp=Object.fromEntries((estado.cfg.categorias||[]).map(k=>[k.id,categoriaDesdeNombre(k.nombre)]));const out={};
  for(const [id,a] of Object.entries(estado.alu))if(a.cat&&!categoriaPorId(a.cat))out[id]=mp[a.cat]||'';return out}
export function objetivosSugeridos(){const m={};for(const a of Object.values(estado.ag))for(const c of Object.values(a.clases||{})){if(!c.estilo)continue;for(const x of c.alumnos||[]){if(!estado.alu[x]||estado.alu[x].obj)continue;(m[x]=m[x]||new Set()).add(c.estilo)}}
  const out={};for(const [x,v] of Object.entries(m))if(v.size===1)out[x]=[...v][0];return out}
/* fichas con todo el nombre en "nombre": se separa la última palabra como apellido */
export function alumnosSinApellido(){const out={};for(const [id,a] of Object.entries(estado.alu))if(!String(a.apellido||'').trim()){const x=separarNombre(a.nombre);if(x.apellido)out[id]=x}return out}
function nombresSueltosViejos(){const s=new Set();for(const a of Object.values(estado.ag)){for(const c of Object.values(a.clases||{}))for(const x of c.alumnos||[])if(!esIdDeAlumno(x))s.add(x);for(const e of Object.values(a.exc||{}))for(const x of [...(e.ausentes||[]),...(e.extra||[])])if(!esIdDeAlumno(x))s.add(x)}return [...s]}
/* carga secuencial de datos faltantes */
const datosFaltantes=a=>({cat:!categoriaPorId(a?.cat),gen:!GENEROS[a?.genero],obj:!OBJETIVOS[a?.obj]});
export const tieneDatosFaltantes=a=>{const m=datosFaltantes(a);return m.cat||m.gen||m.obj};
export function colaDeCompletar(first){const ids=Object.entries(estado.alu).filter(([,a])=>tieneDatosFaltantes(a)).sort(([,x],[,y])=>((categoriaPorId(x.cat)?1:0)-(categoriaPorId(y.cat)?1:0))||compararAlumnos(x,y)).map(([id])=>id);
  if(first&&ids.includes(first)){ids.splice(ids.indexOf(first),1);ids.unshift(first)}return ids}
function tarjetaCompletarHtml(){
  const C=estado.comp;
  if(!C.q.length)return `<section class="card span4 comp done" id="compCard"><span class="ok-ic" aria-hidden="true">✓</span><h2>Completaste ${pluralizar(C.saved,'alumno','alumnos')}</h2><p class="sub">Todos los alumnos tienen categoría, género y objetivo.</p><div class="acts"><button class="pri" data-a="compEnd">Volver a la lista</button></div></section>`;
  const id=C.q[0],a=estado.alu[id]||{},m=datosFaltantes(a),k=categoriaPorId(a.cat);
  const known=[!m.cat&&k?k.nombre:'',!m.gen?GENEROS[a.genero]:'',!m.obj?OBJETIVOS[a.obj]:''].filter(Boolean);
  const pct=Math.round(C.saved/Math.max(1,C.total)*100);
  return `<section class="card span4 comp" id="compCard" aria-label="Completar datos">
  <div class="ch"><span class="sub">Completar datos · alumno ${Math.min(C.saved+1,C.total)} de ${C.total}</span><span class="sub">${pluralizar(C.q.length,'pendiente','pendientes')}</span></div>
  <div class="prog" role="progressbar" aria-valuenow="${pct}" aria-valuemin="0" aria-valuemax="100"><span style="width:${pct}%"></span></div>
  <div class="cnw"><h2 class="cname">${escaparHtml(nombreCompleto(a)||'Alumno')}</h2><button type="button" class="ic pen" data-a="compName" aria-expanded="false" aria-controls="compNm" aria-label="Corregir nombre y apellido" title="Corregir nombre y apellido">✎</button></div>
  <div class="fg cnm" id="compNm" hidden><label>Nombre<input id="cN" value="${escaparHtml(a.nombre||'')}" autocomplete="off"></label><label>Apellido<input id="cA" value="${escaparHtml(a.apellido||'')}" autocomplete="off"></label></div>${known.length?`<p class="sub">Ya cargado: ${escaparHtml(known.join(' · '))}</p>`:''}
  ${m.cat?`<fieldset class="seg cats-f"><legend>Categoría</legend>${listaCategorias().map(c=>`<label><input type="radio" name="cc" value="${c.id}"><span class="cq" style="--c:${c.color}"></span>${c.nombre}</label>`).join('')}</fieldset>`:''}
  ${m.gen?`<fieldset class="seg"><legend>Género</legend><label><input type="radio" name="cg" value="dama"> Dama</label><label><input type="radio" name="cg" value="caballero"> Caballero</label></fieldset>`:''}
  ${m.obj?`<fieldset class="seg"><legend>Objetivo</legend><label><input type="radio" name="co" value="comp"> Competitivo</label><label><input type="radio" name="co" value="recr"> Recreativo</label></fieldset>`:''}
  <div class="acts"><button class="ghost" data-a="compEnd">Salir</button><button class="linkb" data-a="compSkip">Saltear</button><span class="sp"></span><button class="pri" data-a="compSave" id="compBtn" disabled>Guardar y seguir</button></div></section>`;
}
export function validarTarjetaCompletar(){const c=$('#compCard');if(!c)return;const need=['cc','cg','co'].filter(n=>c.querySelector(`input[name=${n}]`));const ok=need.every(n=>c.querySelector(`input[name=${n}]:checked`));const b=$('#compBtn');if(b)b.disabled=!ok}
export function dibujarAlumnos(){
  const e=estado.aluEdit,a=e&&e!=='new'?estado.alu[e]:null,leg=estado.role==='admin'?nombresSueltosViejos():[];
  estado.dirty=false;
  const stat=(id,l,lime)=>`<section class="card stat"><span class="k${lime?' lime':''}" id="${id}">0</span><span class="sub">${l}</span></section>`;
  $('#main').innerHTML=avisosHtml()+encabezadoPaginaHtml('Alumnos','Fichas con categoría y género. Se crean solas al cargar un nombre nuevo en una clase.','<button class="pri" data-a="aluNew">+ Nuevo alumno</button>')+
  (estado.role==='admin'&&Object.keys(categoriasPorMigrar()).length?`<p class="note">Hay ${pluralizar(Object.keys(categoriasPorMigrar()).length,'alumno','alumnos')} con categorías del sistema anterior. Se convierten por el nombre (por ejemplo, "Iniciación" pasa a Inicial); los que no se reconozcan quedan sin categoría. <button class="linkb" data-a="catMig">Convertir categorías</button></p>`:'')+
  (estado.role==='admin'&&Object.keys(objetivosSugeridos()).length?`<p class="note">Podemos completar el objetivo de ${pluralizar(Object.keys(objetivosSugeridos()).length,'alumno','alumnos')} según el tipo de clase que tenían sus turnos. Quienes estaban en turnos de los dos tipos quedan para cargar a mano. <button class="linkb" data-a="objMig">Completar objetivos</button></p>`:'')+
  (estado.role==='admin'&&Object.keys(alumnosSinApellido()).length?(()=>{const sa=alumnosSinApellido(),ej=Object.entries(sa).sort(([,x],[,y])=>x.apellido.localeCompare(y.apellido,'es'))[0][1];return `<p class="note">Hay ${pluralizar(Object.keys(sa).length,'alumno','alumnos')} con nombre y apellido juntos. Se pueden separar solos: la última palabra pasa a ser el apellido (por ejemplo, "${escaparHtml(ej.nombre)}" y "${escaparHtml(ej.apellido)}"). Los casos con dos apellidos o nombres compuestos se corrigen después con Editar. <button class="linkb" data-a="apeMig">Separar apellidos</button></p>`})():'')+
  (leg.length?`<p class="note">Hay ${pluralizar(leg.length,'nombre cargado','nombres cargados')} en clases que todavía no ${leg.length===1?'tiene':'tienen'} ficha (${escaparHtml(leg.slice(0,4).join(', '))}${leg.length>4?'…':''}). <button class="linkb" data-a="migrar">Crear sus fichas</button></p>`:'')+
  `<div class="bento">${stat('stT','alumnos')}${stat('stD','damas')}${stat('stC','caballeros')}<section class="card stat" id="stSBox"></section>
  ${estado.comp?tarjetaCompletarHtml():e?`<section class="card span4" id="aluForm"><h2>${a?'Editar alumno':'Nuevo alumno'}</h2>
    <div class="fg"><label>Nombre<input id="uN" value="${escaparHtml(a?.nombre||'')}" autocomplete="off"></label><label>Apellido<input id="uA" value="${escaparHtml(a?.apellido||'')}" autocomplete="off"></label>
    <label>WhatsApp (opcional)<input id="uT" type="tel" inputmode="tel" value="${escaparHtml(a?.telefono||'')}" placeholder="11 2345-6789" autocomplete="off"><span class="hint">Con código de área, sin 0 ni 15. Lo ven solo los instructores.</span></label>
    <label>Categoría<select id="uC">${opcionHtml('','Sin categoría',a?.cat||'')}${listaCategorias().map(k=>opcionHtml(k.id,k.nombre,a?.cat||'')).join('')}</select></label>
    <fieldset class="seg"><legend>Género</legend><label><input type="radio" name="ug" value="dama"${a?.genero==='dama'?' checked':''}> Dama</label><label><input type="radio" name="ug" value="caballero"${a?.genero==='caballero'?' checked':''}> Caballero</label></fieldset>
    <fieldset class="seg"><legend>Objetivo</legend><label><input type="radio" name="uo" value="comp"${a?.obj==='comp'?' checked':''}> Competitivo</label><label><input type="radio" name="uo" value="recr"${a?.obj==='recr'?' checked':''}> Recreativo</label></fieldset></div>
    <div class="acts">${a?`<button class="dang" data-a="aluDel">${estado.aluDel===e?'¿Seguro? Tocá de nuevo':'Eliminar'}</button>`:''}<span class="sp"></span><button class="ghost" data-a="aluCancel">Cancelar</button><button class="pri" data-a="aluSave">Guardar</button></div></section>`:estado.aluVer&&estado.alu[estado.aluVer]?dibujarFichaAlumno(estado.aluVer):''}
  <section class="card span4"><div class="fl" style="margin:0"><label style="flex:2 1 260px">Buscar<input id="aq" value="${escaparHtml(estado.aq)}" placeholder="Nombre o apellido" autocomplete="off"></label>
  <label>Categoría<select data-af="cat">${opcionHtml('','Todas',estado.af.cat)}${listaCategorias().map(k=>opcionHtml(k.id,k.nombre,estado.af.cat)).join('')}${opcionHtml('-','Sin categoría',estado.af.cat)}</select></label>
  <label>Género<select data-af="gen">${opcionHtml('','Todos',estado.af.gen)}${opcionHtml('dama','Damas',estado.af.gen)}${opcionHtml('caballero','Caballeros',estado.af.gen)}${opcionHtml('-','Sin cargar',estado.af.gen)}</select></label>
  <label>Objetivo<select data-af="obj">${opcionHtml('','Todos',estado.af.obj)}${opcionHtml('comp','Competitivo',estado.af.obj)}${opcionHtml('recr','Recreativo',estado.af.obj)}${opcionHtml('-','Sin cargar',estado.af.obj)}</select></label>
  <label class="osel">Ordenar por<select data-as>${[['nom','Apellido (A → Z)'],['cat','Categoría (1ra primero)'],['gen','Género (damas primero)'],['obj','Objetivo (competitivo primero)'],['cla','Clases (más clases primero)']].map(([v,t])=>opcionHtml(v,t,estado.as.col)).join('')}</select></label><button class="ghost inv" data-a="aluInv" aria-label="Invertir el orden" title="Invertir el orden" aria-pressed="${estado.as.dir===-1}">⇅</button></div>
  <p class="sub" id="aluSum"></p>
  <div class="scroll"><table class="tbl stack"><thead><tr id="aluHead">${encabezadoTablaAlumnos()}</tr></thead><tbody id="aluBody"></tbody></table></div></section></div>`;
  rellenarTablaAlumnos();
  if(e)setTimeout(()=>$('#uN')?.focus(),20);
}
/* panel con las clases de un alumno (staff) */
export function dibujarFichaAlumno(id){
  const a=estado.alu[id],k=categoriaPorId(a.cat),hoyFecha=parsearFecha(HOY);
  const fixed=[];
  for(const [idInstructor,g] of Object.entries(estado.ag))for(const c of Object.values(g.clases||{}))
    if(c.tipo!=='esp'&&(c.alumnos||[]).includes(id)&&(!c.hasta||c.hasta>=HOY))fixed.push({iid:idInstructor,c});
  fixed.sort((x,y)=>x.c.dia-y.c.dia||String(x.c.hora).localeCompare(String(y.c.hora)));
  /* próximas 4 semanas, más las esporádicas cargadas para más adelante */
  const fut=new Set();for(let i=0;i<28;i++)fut.add(formatearFecha(sumarDias(hoyFecha,i)));
  for(const g of Object.values(estado.ag)){
    for(const [kx,e] of Object.entries(g.exc||{})){const fechaTexto=kx.split('|')[1];if(fechaTexto>=HOY&&(e.extra||[]).includes(id))fut.add(fechaTexto)}
    for(const c of Object.values(g.clases||{}))if(c.tipo==='esp'&&c.fecha>=HOY&&(c.alumnos||[]).includes(id))fut.add(c.fecha)}
  const byT=(x,y)=>x.ds.localeCompare(y.ds)||String(x.hora).localeCompare(String(y.hora));
  const prox=[];for(const fechaTexto of fut)for(const o of clasesDelDia(fechaTexto))if(o.al.includes(id)||o.aus.includes(id))prox.push(o);prox.sort(byT);
  const falt=[];for(let i=1;i<=28;i++){const fechaTexto=formatearFecha(sumarDias(hoyFecha,-i));for(const o of clasesDelDia(fechaTexto))if(o.aus.includes(id)&&!o.canc)falt.push(o)}falt.sort((x,y)=>byT(y,x));
  const when=o=>{const d=parsearFecha(o.ds);return `<span class="hh">${escaparHtml(o.hora)}<br><span class="sub">${DIAS_CORTOS[diaDeSemana(d)]} ${d.getDate()}/${d.getMonth()+1}</span></span>`};
  const repDe=o=>{const r=o.ex?.reemp||{};const ab=r[id];const rr=Object.keys(r).find(x=>r[x]===id);return {ab,rr}};
  const row=(o,st)=>`<li class="it">${when(o)}<div class="ii"><b>${escaparHtml(nombreDeSedeDeClase(o.c)||'Clase')}${st}</b><span class="sub">con ${escaparHtml(nombreDeInstructor(o.iid))}</span></div>${puedeEditar(o.iid)?`<button class="ghost" data-a="aluAbrir" data-i="${escaparHtml(o.iid)}" data-c="${escaparHtml(o.cid)}" data-d="${escaparHtml(o.ds)}" title="Abrir la clase del ${escaparHtml(fechaLarga(o.ds))}">Abrir</button>`:''}</li>`;
  const stOf=o=>{const {ab,rr}=repDe(o);
    if(o.canc)return '<span class="st no">Cancelada</span>';
    if(o.aus.includes(id))return `<span class="st au">Falta</span>${rr?`<span class="sub"> · reemplazo: ${escaparHtml(nombreDeAlumno(rr))}</span>`:''}`;
    if(ab)return `<span class="st rc">Reemplazo</span><span class="sub"> · de ${escaparHtml(nombreDeAlumno(ab))}</span>`;
    if(o.extra.includes(id))return '<span class="st rc">Esporádico</span>';
    return '<span class="st ok">Fijo</span>'};
  const info=[k?k.nombre:'Sin categoría',GENEROS[a.genero]||'',OBJETIVOS[a.obj]||'',a.telefono?'WhatsApp '+a.telefono:'Sin teléfono'].filter(Boolean).join(' · ');
  return `<section class="card span4" id="aluVer" aria-label="Clases de ${escaparHtml(nombreCompleto(a))}">
  <div class="av-h"><div><h2>${escaparHtml(nombreCompleto(a)||'Alumno')}</h2><p class="sub">${escaparHtml(info)}</p></div>
  <div class="acts">${enlaceWhatsAppAlumno(id,'wa','WhatsApp')}<button class="ghost" data-a="aluEdit" data-id="${escaparHtml(id)}">Editar</button><button class="ghost" data-a="aluVerX">Cerrar</button></div></div>
  <div class="av-g">
  <div><h3>Turnos fijos</h3><p class="sub">${pluralizar(fixed.length,'turno','turnos')}${(()=>{const n=(clasesPorAlumno()[id]||0)-fixed.length;return n>0?` · además, ${pluralizar(n,'clase suelta','clases sueltas')} (esporádico o reemplazo)`:''})()}</p>${fixed.length?`<ul class="fixed">${fixed.map(({iid:idInstructor,c})=>`<li><b>${DIAS_LARGOS[+c.dia]} ${escaparHtml(c.hora)}</b><span>${escaparHtml(nombreDeSedeDeClase(c))}</span><span class="sub">con ${escaparHtml(nombreDeInstructor(idInstructor))}${c.desde>HOY?' · desde el '+escaparHtml(fechaLarga(c.desde)):''}${c.hasta?' · hasta el '+escaparHtml(fechaLarga(c.hasta)):''}</span></li>`).join('')}</ul>`:'<p class="empty">No tiene turnos fijos.</p>'}</div>
  <div><h3>Próximas clases</h3><p class="sub">Las próximas 4 semanas</p>${prox.length?`<ul class="dl">${prox.map(o=>row(o,stOf(o))).join('')}</ul>`:'<p class="empty">No tiene clases en las próximas 4 semanas.</p>'}</div>
  <div><h3>Faltas recientes</h3><p class="sub">Las últimas 4 semanas</p>${falt.length?`<ul class="dl">${falt.map(o=>row(o,stOf(o))).join('')}</ul>`:'<p class="empty">No faltó en las últimas 4 semanas.</p>'}</div>
  </div></section>`;
}
const botonSinCargarHtml=id=>`<button class="miss" data-a="compStart" data-id="${escaparHtml(id)}" title="Completar los datos de este alumno">Sin cargar ›</button>`;
export function rellenarTablaAlumnos(){
  const body=$('#aluBody');if(!body)return;
  const all=Object.values(estado.alu),setK=(id,v)=>{const el=$('#'+id);if(el)el.textContent=v};
  setK('stT',all.length);setK('stD',all.filter(a=>a.genero==='dama').length);setK('stC',all.filter(a=>a.genero==='caballero').length);const nInc=all.filter(tieneDatosFaltantes).length,sb=$('#stSBox');
  if(sb)sb.innerHTML=nInc?`<span class="k lime">${nInc}</span><span class="sub">datos sin cargar</span>${estado.comp?'':'<button class="linkb cta" data-a="compStart">Completar →</button>'}`:`<span class="k lime ok-k">✓ Todo completo</span><span class="sub">todos los alumnos tienen sus datos</span>`;
  const q=normalizarTexto(estado.aq).split(' ').filter(Boolean),cnt=clasesPorAlumno();
  const list=Object.entries(estado.alu).filter(([,a])=>{const n=normalizarTexto(nombreCompleto(a));
    return q.every(w=>n.includes(w))&&(!estado.af.cat||(estado.af.cat==='-'?!categoriaPorId(a.cat):a.cat===estado.af.cat))&&(!estado.af.gen||(estado.af.gen==='-'?!GENEROS[a.genero]:a.genero===estado.af.gen))&&(!estado.af.obj||(estado.af.obj==='-'?!OBJETIVOS[a.obj]:a.obj===estado.af.obj))})
    .sort((x,y)=>ordenarAlumnos(x,y,cnt));
  const th=$('#aluHead');if(th)th.innerHTML=encabezadoTablaAlumnos();const ib=$('.inv[data-a=aluInv]');if(ib){ib.setAttribute('aria-pressed',estado.as.dir===-1);const sl=$('select[data-as]');if(sl)sl.value=estado.as.col}
  const d=list.filter(([,a])=>a.genero==='dama').length,c=list.filter(([,a])=>a.genero==='caballero').length;
  $('#aluSum').textContent=`${pluralizar(list.length,'alumno','alumnos')} en la lista · ${pluralizar(d,'dama','damas')} · ${pluralizar(c,'caballero','caballeros')}`;
  body.innerHTML=list.length?list.map(([id,a])=>{const k=categoriaPorId(a.cat);return `<tr><td data-l="Nombre"><b>${escaparHtml(nombreCompleto(a))}</b></td><td data-l="Categoría">${k?`<span class="badge" style="--c:${colorValido(k.color)}">${escaparHtml(k.nombre)}</span>`:botonSinCargarHtml(id)}</td><td data-l="Género">${GENEROS[a.genero]||botonSinCargarHtml(id)}</td><td data-l="Objetivo">${OBJETIVOS[a.obj]?`<span class="ob ${a.obj}">${OBJETIVOS[a.obj]}</span>`:botonSinCargarHtml(id)}</td><td data-l="Clases" class="num"><button class="cnt" data-a="aluVer" data-id="${escaparHtml(id)}" aria-label="Ver las clases de ${escaparHtml(nombreCompleto(a))}" title="Ver sus clases">${cnt[id]||0}</button></td><td data-l=""><button class="ghost" data-a="aluEdit" data-id="${escaparHtml(id)}">Editar</button></td></tr>`}).join('')
    :`<tr><td colspan="6" class="muted">${Object.keys(estado.alu).length?'Ningún alumno coincide con la búsqueda.':'Todavía no hay alumnos. Se crean solos al cargarlos en una clase, o con "+ Nuevo alumno".'}</td></tr>`;
}
export function crearFichasFaltantes(){
  const R=resolverAlumnos(''),jobs=[];
  for(const [id,a] of Object.entries(estado.ag)){
    const x=copiaProfunda({clases:a.clases,exc:a.exc});let ch=false;
    for(const c of Object.values(x.clases||{})){const R2=null;const m=(c.alumnos||[]).map(n=>{if(esIdDeAlumno(n))return n;ch=true;return R.get(n)});c.alumnos=[...new Set(m.filter(Boolean))];void R2}
    for(const e of Object.values(x.exc||{})){for(const k of ['ausentes','extra'])if(e[k])e[k]=e[k].map(n=>{if(esIdDeAlumno(n))return n;ch=true;return R.get(n)}).filter(Boolean)}
    if(ch)jobs.push([id,x]);
  }
  guardarLote(b=>{for(const [id,p] of R.creates)escribirAlumno(b,id,p);for(const [id,x] of jobs)escribirAgenda(b,id,x)},`${pluralizar(R.creates.length,'ficha creada','fichas creadas')}. Completá el género de cada uno.`).catch(()=>{});
}
