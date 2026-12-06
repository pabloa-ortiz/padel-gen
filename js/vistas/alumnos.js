/* Vista Alumnos (etapa 5b): tabla de alumnos (orden, filtros, búsqueda), alta/edición, "Completar datos" paso a paso y la ficha con las clases de un alumno.
   Qué exporta: dibujarAlumnos (arma la pantalla en #main), fillAlu (rellena solo la tabla y los números, sin redibujar todo), aluVerCard (ficha de clases),
   compQueue y compCheck (cola y botón de "Completar datos"), incompleto, aluCount, catsViejas / objSugeridos / sinApellido (avisos de migración) y migrar (crear fichas).
   Usa: js/estado.js (S), js/util.js, js/reglas.js (cat, GEN, EST, occ…), js/firebase.js (commit, aluOps, agendaOps) y js/comunes.js (notes, pageH, nameOf, waAlu…).
   Lo llama: render() en index.html cuando la pestaña es "alumnos"; los clics (compStart, aluVer, aluSort…) siguen en index.html y usan estas funciones. */
import { $, esc, DN, DL, ymd, pd, add, wd, fmtLong, okColor, opt, pl, norm, clone } from '../util.js?v=1.3.0';
import { S } from '../estado.js?v=1.3.0';
import { cat, cats, GEN, EST, isAid, occ, canEdit } from '../reglas.js?v=1.3.0';
import { commit, aluOps, agendaOps } from '../firebase.js?v=1.3.0';
import { TODAY, cmpAlu, splitN, fullN, notes, pageH, placeOf, instName, nameOf, waAlu, resolver } from '../comunes.js?v=1.3.0';

/* ---------- Alumnos (instructores y Editor) ---------- */
/* orden de la tabla de Alumnos: x,y = [id,ficha]; los "sin cargar" van siempre al final */
const ALU_COLS=[['nom','Nombre completo'],['cat','Categoría'],['gen','Género'],['obj','Objetivo'],['cla','Clases']];
function aluSort(x,y,cnt){
  const {col,dir}=S.as,a=x[1],b=y[1];
  const key=(f)=>col==='cat'?(cat(f.cat)?+f.cat:null):col==='gen'?(GEN[f.genero]?(f.genero==='dama'?0:1):null):col==='obj'?(EST[f.obj]?(f.obj==='comp'?0:1):null):null;
  if(col==='cla'){const d=((cnt[y[0]]||0)-(cnt[x[0]]||0))*dir;return d||cmpAlu(a,b)}
  if(col!=='nom'){const ka=key(a),kb=key(b);
    if(ka===null&&kb!==null)return 1;if(kb===null&&ka!==null)return -1;
    if(ka!==null&&ka!==kb)return (ka-kb)*dir}
  return col==='nom'?cmpAlu(a,b)*dir:cmpAlu(a,b)}
const aluHead=()=>ALU_COLS.map(([c,t])=>{const on=S.as.col===c,asc=(c==='cla')?S.as.dir===-1:S.as.dir===1;
  return `<th${c==='cla'?' class="num"':''} aria-sort="${on?(asc?'ascending':'descending'):'none'}"><button class="thb${on?' on':''}" data-a="aluSort" data-c="${c}" title="${on?'Invertir el orden':'Ordenar por '+t.toLowerCase()}">${t}${on?` <span class="ar" aria-hidden="true">${S.as.dir===1?'▲':'▼'}</span>`:''}</button></th>`}).join('')+'<th><span class="sr">Acciones</span></th>';
export function aluCount(){const m={},inc=x=>{m[x]=(m[x]||0)+1};for(const a of Object.values(S.ag)){
  for(const c of Object.values(a.clases||{})){if(c.tipo==='esp'?(c.fecha<TODAY):(c.hasta&&c.hasta<TODAY))continue;(c.alumnos||[]).forEach(inc)}
  for(const [k,e] of Object.entries(a.exc||{}))if(k.split('|')[1]>=TODAY)(e.extra||[]).forEach(inc)}return m}
/* objetivo sugerido por los turnos fijos (tipo de clase de la versión anterior) */
/* alumnos con categoría del sistema anterior: se convierten por el nombre de la categoría */
const catDeNombre=n=>{const t=norm(n);if(/inici/.test(t))return '9';const m=t.match(/^([1-8])/);return m?m[1]:''};
export function catsViejas(){const mp=Object.fromEntries((S.cfg.categorias||[]).map(k=>[k.id,catDeNombre(k.nombre)]));const out={};
  for(const [id,a] of Object.entries(S.alu))if(a.cat&&!cat(a.cat))out[id]=mp[a.cat]||'';return out}
export function objSugeridos(){const m={};for(const a of Object.values(S.ag))for(const c of Object.values(a.clases||{})){if(!c.estilo)continue;for(const x of c.alumnos||[]){if(!S.alu[x]||S.alu[x].obj)continue;(m[x]=m[x]||new Set()).add(c.estilo)}}
  const out={};for(const [x,v] of Object.entries(m))if(v.size===1)out[x]=[...v][0];return out}
/* fichas con todo el nombre en "nombre": se separa la última palabra como apellido */
export function sinApellido(){const out={};for(const [id,a] of Object.entries(S.alu))if(!String(a.apellido||'').trim()){const x=splitN(a.nombre);if(x.apellido)out[id]=x}return out}
function legacyNames(){const s=new Set();for(const a of Object.values(S.ag)){for(const c of Object.values(a.clases||{}))for(const x of c.alumnos||[])if(!isAid(x))s.add(x);for(const e of Object.values(a.exc||{}))for(const x of [...(e.ausentes||[]),...(e.extra||[])])if(!isAid(x))s.add(x)}return [...s]}
/* carga secuencial de datos faltantes */
const missOf=a=>({cat:!cat(a?.cat),gen:!GEN[a?.genero],obj:!EST[a?.obj]});
export const incompleto=a=>{const m=missOf(a);return m.cat||m.gen||m.obj};
export function compQueue(first){const ids=Object.entries(S.alu).filter(([,a])=>incompleto(a)).sort(([,x],[,y])=>((cat(x.cat)?1:0)-(cat(y.cat)?1:0))||cmpAlu(x,y)).map(([id])=>id);
  if(first&&ids.includes(first)){ids.splice(ids.indexOf(first),1);ids.unshift(first)}return ids}
function compCard(){
  const C=S.comp;
  if(!C.q.length)return `<section class="card span4 comp done" id="compCard"><span class="ok-ic" aria-hidden="true">✓</span><h2>Completaste ${pl(C.saved,'alumno','alumnos')}</h2><p class="sub">Todos los alumnos tienen categoría, género y objetivo.</p><div class="acts"><button class="pri" data-a="compEnd">Volver a la lista</button></div></section>`;
  const id=C.q[0],a=S.alu[id]||{},m=missOf(a),k=cat(a.cat);
  const known=[!m.cat&&k?k.nombre:'',!m.gen?GEN[a.genero]:'',!m.obj?EST[a.obj]:''].filter(Boolean);
  const pct=Math.round(C.saved/Math.max(1,C.total)*100);
  return `<section class="card span4 comp" id="compCard" aria-label="Completar datos">
  <div class="ch"><span class="sub">Completar datos · alumno ${Math.min(C.saved+1,C.total)} de ${C.total}</span><span class="sub">${pl(C.q.length,'pendiente','pendientes')}</span></div>
  <div class="prog" role="progressbar" aria-valuenow="${pct}" aria-valuemin="0" aria-valuemax="100"><span style="width:${pct}%"></span></div>
  <div class="cnw"><h2 class="cname">${esc(fullN(a)||'Alumno')}</h2><button type="button" class="ic pen" data-a="compName" aria-expanded="false" aria-controls="compNm" aria-label="Corregir nombre y apellido" title="Corregir nombre y apellido">✎</button></div>
  <div class="fg cnm" id="compNm" hidden><label>Nombre<input id="cN" value="${esc(a.nombre||'')}" autocomplete="off"></label><label>Apellido<input id="cA" value="${esc(a.apellido||'')}" autocomplete="off"></label></div>${known.length?`<p class="sub">Ya cargado: ${esc(known.join(' · '))}</p>`:''}
  ${m.cat?`<fieldset class="seg cats-f"><legend>Categoría</legend>${cats().map(c=>`<label><input type="radio" name="cc" value="${c.id}"><span class="cq" style="--c:${c.color}"></span>${c.nombre}</label>`).join('')}</fieldset>`:''}
  ${m.gen?`<fieldset class="seg"><legend>Género</legend><label><input type="radio" name="cg" value="dama"> Dama</label><label><input type="radio" name="cg" value="caballero"> Caballero</label></fieldset>`:''}
  ${m.obj?`<fieldset class="seg"><legend>Objetivo</legend><label><input type="radio" name="co" value="comp"> Competitivo</label><label><input type="radio" name="co" value="recr"> Recreativo</label></fieldset>`:''}
  <div class="acts"><button class="ghost" data-a="compEnd">Salir</button><button class="linkb" data-a="compSkip">Saltear</button><span class="sp"></span><button class="pri" data-a="compSave" id="compBtn" disabled>Guardar y seguir</button></div></section>`;
}
export function compCheck(){const c=$('#compCard');if(!c)return;const need=['cc','cg','co'].filter(n=>c.querySelector(`input[name=${n}]`));const ok=need.every(n=>c.querySelector(`input[name=${n}]:checked`));const b=$('#compBtn');if(b)b.disabled=!ok}
export function dibujarAlumnos(){
  const e=S.aluEdit,a=e&&e!=='new'?S.alu[e]:null,leg=S.role==='admin'?legacyNames():[];
  S.dirty=false;
  const stat=(id,l,lime)=>`<section class="card stat"><span class="k${lime?' lime':''}" id="${id}">0</span><span class="sub">${l}</span></section>`;
  $('#main').innerHTML=notes()+pageH('Alumnos','Fichas con categoría y género. Se crean solas al cargar un nombre nuevo en una clase.','<button class="pri" data-a="aluNew">+ Nuevo alumno</button>')+
  (S.role==='admin'&&Object.keys(catsViejas()).length?`<p class="note">Hay ${pl(Object.keys(catsViejas()).length,'alumno','alumnos')} con categorías del sistema anterior. Se convierten por el nombre (por ejemplo, "Iniciación" pasa a Inicial); los que no se reconozcan quedan sin categoría. <button class="linkb" data-a="catMig">Convertir categorías</button></p>`:'')+
  (S.role==='admin'&&Object.keys(objSugeridos()).length?`<p class="note">Podemos completar el objetivo de ${pl(Object.keys(objSugeridos()).length,'alumno','alumnos')} según el tipo de clase que tenían sus turnos. Quienes estaban en turnos de los dos tipos quedan para cargar a mano. <button class="linkb" data-a="objMig">Completar objetivos</button></p>`:'')+
  (S.role==='admin'&&Object.keys(sinApellido()).length?(()=>{const sa=sinApellido(),ej=Object.entries(sa).sort(([,x],[,y])=>x.apellido.localeCompare(y.apellido,'es'))[0][1];return `<p class="note">Hay ${pl(Object.keys(sa).length,'alumno','alumnos')} con nombre y apellido juntos. Se pueden separar solos: la última palabra pasa a ser el apellido (por ejemplo, "${esc(ej.nombre)}" y "${esc(ej.apellido)}"). Los casos con dos apellidos o nombres compuestos se corrigen después con Editar. <button class="linkb" data-a="apeMig">Separar apellidos</button></p>`})():'')+
  (leg.length?`<p class="note">Hay ${pl(leg.length,'nombre cargado','nombres cargados')} en clases que todavía no ${leg.length===1?'tiene':'tienen'} ficha (${esc(leg.slice(0,4).join(', '))}${leg.length>4?'…':''}). <button class="linkb" data-a="migrar">Crear sus fichas</button></p>`:'')+
  `<div class="bento">${stat('stT','alumnos')}${stat('stD','damas')}${stat('stC','caballeros')}<section class="card stat" id="stSBox"></section>
  ${S.comp?compCard():e?`<section class="card span4" id="aluForm"><h2>${a?'Editar alumno':'Nuevo alumno'}</h2>
    <div class="fg"><label>Nombre<input id="uN" value="${esc(a?.nombre||'')}" autocomplete="off"></label><label>Apellido<input id="uA" value="${esc(a?.apellido||'')}" autocomplete="off"></label>
    <label>WhatsApp (opcional)<input id="uT" type="tel" inputmode="tel" value="${esc(a?.telefono||'')}" placeholder="11 2345-6789" autocomplete="off"><span class="hint">Con código de área, sin 0 ni 15. Lo ven solo los instructores.</span></label>
    <label>Categoría<select id="uC">${opt('','Sin categoría',a?.cat||'')}${cats().map(k=>opt(k.id,k.nombre,a?.cat||'')).join('')}</select></label>
    <fieldset class="seg"><legend>Género</legend><label><input type="radio" name="ug" value="dama"${a?.genero==='dama'?' checked':''}> Dama</label><label><input type="radio" name="ug" value="caballero"${a?.genero==='caballero'?' checked':''}> Caballero</label></fieldset>
    <fieldset class="seg"><legend>Objetivo</legend><label><input type="radio" name="uo" value="comp"${a?.obj==='comp'?' checked':''}> Competitivo</label><label><input type="radio" name="uo" value="recr"${a?.obj==='recr'?' checked':''}> Recreativo</label></fieldset></div>
    <div class="acts">${a?`<button class="dang" data-a="aluDel">${S.aluDel===e?'¿Seguro? Tocá de nuevo':'Eliminar'}</button>`:''}<span class="sp"></span><button class="ghost" data-a="aluCancel">Cancelar</button><button class="pri" data-a="aluSave">Guardar</button></div></section>`:S.aluVer&&S.alu[S.aluVer]?aluVerCard(S.aluVer):''}
  <section class="card span4"><div class="fl" style="margin:0"><label style="flex:2 1 260px">Buscar<input id="aq" value="${esc(S.aq)}" placeholder="Nombre o apellido" autocomplete="off"></label>
  <label>Categoría<select data-af="cat">${opt('','Todas',S.af.cat)}${cats().map(k=>opt(k.id,k.nombre,S.af.cat)).join('')}${opt('-','Sin categoría',S.af.cat)}</select></label>
  <label>Género<select data-af="gen">${opt('','Todos',S.af.gen)}${opt('dama','Damas',S.af.gen)}${opt('caballero','Caballeros',S.af.gen)}${opt('-','Sin cargar',S.af.gen)}</select></label>
  <label>Objetivo<select data-af="obj">${opt('','Todos',S.af.obj)}${opt('comp','Competitivo',S.af.obj)}${opt('recr','Recreativo',S.af.obj)}${opt('-','Sin cargar',S.af.obj)}</select></label>
  <label class="osel">Ordenar por<select data-as>${[['nom','Apellido (A → Z)'],['cat','Categoría (1ra primero)'],['gen','Género (damas primero)'],['obj','Objetivo (competitivo primero)'],['cla','Clases (más clases primero)']].map(([v,t])=>opt(v,t,S.as.col)).join('')}</select></label><button class="ghost inv" data-a="aluInv" aria-label="Invertir el orden" title="Invertir el orden" aria-pressed="${S.as.dir===-1}">⇅</button></div>
  <p class="sub" id="aluSum"></p>
  <div class="scroll"><table class="tbl stack"><thead><tr id="aluHead">${aluHead()}</tr></thead><tbody id="aluBody"></tbody></table></div></section></div>`;
  fillAlu();
  if(e)setTimeout(()=>$('#uN')?.focus(),20);
}
/* panel con las clases de un alumno (staff) */
export function aluVerCard(id){
  const a=S.alu[id],k=cat(a.cat),T=pd(TODAY);
  const fixed=[];
  for(const [iid,g] of Object.entries(S.ag))for(const c of Object.values(g.clases||{}))
    if(c.tipo!=='esp'&&(c.alumnos||[]).includes(id)&&(!c.hasta||c.hasta>=TODAY))fixed.push({iid,c});
  fixed.sort((x,y)=>x.c.dia-y.c.dia||String(x.c.hora).localeCompare(String(y.c.hora)));
  /* próximas 4 semanas, más las esporádicas cargadas para más adelante */
  const fut=new Set();for(let i=0;i<28;i++)fut.add(ymd(add(T,i)));
  for(const g of Object.values(S.ag)){
    for(const [kx,e] of Object.entries(g.exc||{})){const ds=kx.split('|')[1];if(ds>=TODAY&&(e.extra||[]).includes(id))fut.add(ds)}
    for(const c of Object.values(g.clases||{}))if(c.tipo==='esp'&&c.fecha>=TODAY&&(c.alumnos||[]).includes(id))fut.add(c.fecha)}
  const byT=(x,y)=>x.ds.localeCompare(y.ds)||String(x.hora).localeCompare(String(y.hora));
  const prox=[];for(const ds of fut)for(const o of occ(ds))if(o.al.includes(id)||o.aus.includes(id))prox.push(o);prox.sort(byT);
  const falt=[];for(let i=1;i<=28;i++){const ds=ymd(add(T,-i));for(const o of occ(ds))if(o.aus.includes(id)&&!o.canc)falt.push(o)}falt.sort((x,y)=>byT(y,x));
  const when=o=>{const d=pd(o.ds);return `<span class="hh">${esc(o.hora)}<br><span class="sub">${DN[wd(d)]} ${d.getDate()}/${d.getMonth()+1}</span></span>`};
  const repDe=o=>{const r=o.ex?.reemp||{};const ab=r[id];const rr=Object.keys(r).find(x=>r[x]===id);return {ab,rr}};
  const row=(o,st)=>`<li class="it">${when(o)}<div class="ii"><b>${esc(placeOf(o.c)||'Clase')}${st}</b><span class="sub">con ${esc(instName(o.iid))}</span></div>${canEdit(o.iid)?`<button class="ghost" data-a="aluAbrir" data-i="${esc(o.iid)}" data-c="${esc(o.cid)}" data-d="${esc(o.ds)}" title="Abrir la clase del ${esc(fmtLong(o.ds))}">Abrir</button>`:''}</li>`;
  const stOf=o=>{const {ab,rr}=repDe(o);
    if(o.canc)return '<span class="st no">Cancelada</span>';
    if(o.aus.includes(id))return `<span class="st au">Falta</span>${rr?`<span class="sub"> · reemplazo: ${esc(nameOf(rr))}</span>`:''}`;
    if(ab)return `<span class="st rc">Reemplazo</span><span class="sub"> · de ${esc(nameOf(ab))}</span>`;
    if(o.extra.includes(id))return '<span class="st rc">Esporádico</span>';
    return '<span class="st ok">Fijo</span>'};
  const info=[k?k.nombre:'Sin categoría',GEN[a.genero]||'',EST[a.obj]||'',a.telefono?'WhatsApp '+a.telefono:'Sin teléfono'].filter(Boolean).join(' · ');
  return `<section class="card span4" id="aluVer" aria-label="Clases de ${esc(fullN(a))}">
  <div class="av-h"><div><h2>${esc(fullN(a)||'Alumno')}</h2><p class="sub">${esc(info)}</p></div>
  <div class="acts">${waAlu(id,'wa','WhatsApp')}<button class="ghost" data-a="aluEdit" data-id="${esc(id)}">Editar</button><button class="ghost" data-a="aluVerX">Cerrar</button></div></div>
  <div class="av-g">
  <div><h3>Turnos fijos</h3><p class="sub">${pl(fixed.length,'turno','turnos')}${(()=>{const n=(aluCount()[id]||0)-fixed.length;return n>0?` · además, ${pl(n,'clase suelta','clases sueltas')} (esporádico o reemplazo)`:''})()}</p>${fixed.length?`<ul class="fixed">${fixed.map(({iid,c})=>`<li><b>${DL[+c.dia]} ${esc(c.hora)}</b><span>${esc(placeOf(c))}</span><span class="sub">con ${esc(instName(iid))}${c.desde>TODAY?' · desde el '+esc(fmtLong(c.desde)):''}${c.hasta?' · hasta el '+esc(fmtLong(c.hasta)):''}</span></li>`).join('')}</ul>`:'<p class="empty">No tiene turnos fijos.</p>'}</div>
  <div><h3>Próximas clases</h3><p class="sub">Las próximas 4 semanas</p>${prox.length?`<ul class="dl">${prox.map(o=>row(o,stOf(o))).join('')}</ul>`:'<p class="empty">No tiene clases en las próximas 4 semanas.</p>'}</div>
  <div><h3>Faltas recientes</h3><p class="sub">Las últimas 4 semanas</p>${falt.length?`<ul class="dl">${falt.map(o=>row(o,stOf(o))).join('')}</ul>`:'<p class="empty">No faltó en las últimas 4 semanas.</p>'}</div>
  </div></section>`;
}
const miss=id=>`<button class="miss" data-a="compStart" data-id="${esc(id)}" title="Completar los datos de este alumno">Sin cargar ›</button>`;
export function fillAlu(){
  const body=$('#aluBody');if(!body)return;
  const all=Object.values(S.alu),setK=(id,v)=>{const el=$('#'+id);if(el)el.textContent=v};
  setK('stT',all.length);setK('stD',all.filter(a=>a.genero==='dama').length);setK('stC',all.filter(a=>a.genero==='caballero').length);const nInc=all.filter(incompleto).length,sb=$('#stSBox');
  if(sb)sb.innerHTML=nInc?`<span class="k lime">${nInc}</span><span class="sub">datos sin cargar</span>${S.comp?'':'<button class="linkb cta" data-a="compStart">Completar →</button>'}`:`<span class="k lime ok-k">✓ Todo completo</span><span class="sub">todos los alumnos tienen sus datos</span>`;
  const q=norm(S.aq).split(' ').filter(Boolean),cnt=aluCount();
  const list=Object.entries(S.alu).filter(([,a])=>{const n=norm(fullN(a));
    return q.every(w=>n.includes(w))&&(!S.af.cat||(S.af.cat==='-'?!cat(a.cat):a.cat===S.af.cat))&&(!S.af.gen||(S.af.gen==='-'?!GEN[a.genero]:a.genero===S.af.gen))&&(!S.af.obj||(S.af.obj==='-'?!EST[a.obj]:a.obj===S.af.obj))})
    .sort((x,y)=>aluSort(x,y,cnt));
  const th=$('#aluHead');if(th)th.innerHTML=aluHead();const ib=$('.inv[data-a=aluInv]');if(ib){ib.setAttribute('aria-pressed',S.as.dir===-1);const sl=$('select[data-as]');if(sl)sl.value=S.as.col}
  const d=list.filter(([,a])=>a.genero==='dama').length,c=list.filter(([,a])=>a.genero==='caballero').length;
  $('#aluSum').textContent=`${pl(list.length,'alumno','alumnos')} en la lista · ${pl(d,'dama','damas')} · ${pl(c,'caballero','caballeros')}`;
  body.innerHTML=list.length?list.map(([id,a])=>{const k=cat(a.cat);return `<tr><td data-l="Nombre"><b>${esc(fullN(a))}</b></td><td data-l="Categoría">${k?`<span class="badge" style="--c:${okColor(k.color)}">${esc(k.nombre)}</span>`:miss(id)}</td><td data-l="Género">${GEN[a.genero]||miss(id)}</td><td data-l="Objetivo">${EST[a.obj]?`<span class="ob ${a.obj}">${EST[a.obj]}</span>`:miss(id)}</td><td data-l="Clases" class="num"><button class="cnt" data-a="aluVer" data-id="${esc(id)}" aria-label="Ver las clases de ${esc(fullN(a))}" title="Ver sus clases">${cnt[id]||0}</button></td><td data-l=""><button class="ghost" data-a="aluEdit" data-id="${esc(id)}">Editar</button></td></tr>`}).join('')
    :`<tr><td colspan="6" class="muted">${Object.keys(S.alu).length?'Ningún alumno coincide con la búsqueda.':'Todavía no hay alumnos. Se crean solos al cargarlos en una clase, o con "+ Nuevo alumno".'}</td></tr>`;
}
export function migrar(){
  const R=resolver(''),jobs=[];
  for(const [id,a] of Object.entries(S.ag)){
    const x=clone({clases:a.clases,exc:a.exc});let ch=false;
    for(const c of Object.values(x.clases||{})){const R2=null;const m=(c.alumnos||[]).map(n=>{if(isAid(n))return n;ch=true;return R.get(n)});c.alumnos=[...new Set(m.filter(Boolean))];void R2}
    for(const e of Object.values(x.exc||{})){for(const k of ['ausentes','extra'])if(e[k])e[k]=e[k].map(n=>{if(isAid(n))return n;ch=true;return R.get(n)}).filter(Boolean)}
    if(ch)jobs.push([id,x]);
  }
  commit(b=>{for(const [id,p] of R.creates)aluOps(b,id,p);for(const [id,x] of jobs)agendaOps(b,id,x)},`${pl(R.creates.length,'ficha creada','fichas creadas')}. Completá el género de cada uno.`).catch(()=>{});
}
