/* Regresión rápida de Padel Gen. Uso:
   node regresion.js <carpeta-con-index.html> [carpeta-capturas] [--huella-guardar a.json] [--huella-comparar a.json]
   La "huella" es la lista de escrituras a Firebase (ruta + datos) que hizo la app durante la prueba. */
const {chromium}=require('playwright');const fs=require('fs');const path=require('path');
const args=process.argv.slice(2),flag=n=>{const i=args.indexOf(n);if(i<0)return null;const v=args[i+1];args.splice(i,2);return v};
const HG=flag('--huella-guardar'),HC=flag('--huella-comparar');
const W=args[0],SHOTS=args[1]||null;
const MIME={'.html':'text/html','.js':'text/javascript','.mjs':'text/javascript','.css':'text/css','.json':'application/json','.png':'image/png','.svg':'image/svg+xml','.md':'text/plain'};
const huella=[];let ctxN=0;
if(!W){console.log('Uso: node regresion.js <carpeta-con-index.html> [carpeta-capturas] [--huella-guardar a.json] [--huella-comparar a.json]');process.exit(2)}
const M=fs.readFileSync(path.join(__dirname,'mock-reg.js'),'utf8');
// La versión está en index.html (hasta 1.2.0) o, ya separada, en js/version.js
const leer=f=>{try{return fs.readFileSync(path.join(W,f),'utf8')}catch{return ''}};
const APPV=(leer('index.html').match(/APP_VERSION\s*=\s*'([^']+)'/)||leer('js/version.js').match(/APP_VERSION\s*=\s*'([^']+)'/)||[])[1];
let fails=0,total=0;
const ok=(n,c,x)=>{total++;if(!c)fails++;console.log((c?'OK   ':'FAIL ')+n+(!c&&x!==undefined?'  → '+JSON.stringify(x):''))};
async function mk(b,vp,cel,email,link,rm){
 const ctx=await b.newContext({viewport:vp,isMobile:!!cel,hasTouch:!!cel,reducedMotion:rm?'reduce':'no-preference',timezoneId:'America/Argentina/Buenos_Aires'});
 const n=++ctxN;ctx.setDefaultTimeout(4000);
 await ctx.exposeFunction('__anotar',w=>{huella.push({pase:n,...w})});
 // Math.random fijo: los ids nuevos (crearId) salen iguales en cada corrida y la huella es comparable
 await ctx.addInitScript(()=>{let x=12345;Math.random=()=>{x=(x*1103515245+12345)%2147483648;return x/2147483648}});
 await ctx.addInitScript(([e,l])=>{if(e&&!sessionStorage.getItem('init')){localStorage.setItem('mockEmail',e);if(l)localStorage.setItem('mockLink','1');sessionStorage.setItem('init','1')}},[email,link]);
 await ctx.route('**/*',async q=>{const u=q.request().url();
  if(u.includes('gstatic.com/firebasejs'))return q.fulfill({body:M,contentType:'text/javascript'});
  if(u.startsWith('http://app.test/')){const f=u.slice(16).split('?')[0].split('#')[0]||'index.html';
   if(f==='config.js')return q.fulfill({contentType:'text/javascript',body:`export const FIREBASE_CONFIG={apiKey:'x'};export const ADMIN_EMAILS=['pablo@x.com'];`});
   try{return q.fulfill({body:fs.readFileSync(path.join(W,f)),contentType:MIME[path.extname(f).toLowerCase()]||'text/plain'})}catch{return q.fulfill({status:404})}}
  return q.abort()});
 const p=await ctx.newPage();const errs=[];p.on('pageerror',e=>errs.push(e.message));p.on('console',m=>{if(m.type()==='error'&&!/ERR_FAILED|Failed to load resource/.test(m.text()))errs.push(m.text())});
 await p.clock.setFixedTime(new Date('2026-12-02T10:00:00-03:00')); // miércoles; el jueves 3 tiene los casos de prueba
 await p.goto('http://app.test/index.html');await p.waitForTimeout(700);
 return {ctx,p,errs};
}
const go=async(p,h)=>{await p.evaluate(x=>location.hash=x,h);await p.waitForTimeout(350)};
// 2.0 C3: Ajustes tiene ocho temas y muestra uno por vez; esta ayuda abre el tema pedido (en una versión anterior no hace nada)
const tema=async(p,id)=>{if(await p.$('[data-a=tema]')){await p.evaluate(i=>document.querySelector('[data-a=tema][data-t='+i+']').click(),id);await p.waitForTimeout(250)}};
const noScroll=p=>p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1);
const shot=async(p,n)=>{if(SHOTS){fs.mkdirSync(SHOTS,{recursive:true});await p.screenshot({path:path.join(SHOTS,n+'.png')})}};
const close=async p=>{await p.keyboard.press('Escape');await p.waitForTimeout(200)};
// 2.0 C1: los menús del perfil, ⋯ y + (js/navegacion.js). Hay un botón en la barra de la compu y otro en el encabezado del celular: se toca el que se ve.
const verMenu=async(p,tipo)=>{await p.evaluate(t=>{[...document.querySelectorAll('[data-menu="'+t+'"]')].find(b=>b.offsetParent&&!b.hidden)?.click()},tipo);await p.waitForTimeout(300)};
const textoMenu=p=>p.locator('#menu').innerText();
async function staff(p,errs,tag,cel,rol){
 const tabs=await p.evaluate(()=>[...document.querySelectorAll('[data-tab]')].filter(a=>!a.hidden).map(a=>a.dataset.tab));
 // 2.0 C1: la barra del equipo trae Inicio, Calendario, Alumnos y Cobros; Ajustes y Mi perfil se abren desde los menús ⋯ y del perfil
 const want=['inicio','semana','alumnos','cobros'];
 ok(`${tag} secciones de la barra (Inicio, Calendario, Alumnos, Cobros; sin Ajustes ni Mi perfil ni Lugares)`,want.every(t=>tabs.includes(t))&&!tabs.includes('ajustes')&&!tabs.includes('perfil')&&!tabs.includes('disponibles'),tabs);
 await verMenu(p,'mas');const mas=await textoMenu(p);await close(p);
 ok(`${tag} 2.0 C1 el menú ⋯ ${rol==='Editor'?'tiene Ajustes y Torneos (Pronto)':'tiene solo Torneos (Pronto), sin Ajustes'}`,/Torneos americanos/.test(mas)&&/Pronto/.test(mas)&&(rol==='Editor')===/Ajustes/.test(mas),mas);
 // C4 Cobros: la pestaña abre sin errores, con tabla, tarjetas y sin scroll horizontal
 await go(p,'#cobros');const cob=await p.evaluate(()=>({tabla:!!document.querySelector('#cobBody'),tarjetas:document.querySelectorAll('.bento .stat').length,mes:document.querySelector('.mes-actual')?.textContent||''}));
 ok(`${tag} C4 Cobros abre (tabla, tarjetas y mes)`,cob.tabla&&cob.tarjetas>=3&&/\d{4}/.test(cob.mes),cob);
 ok(`${tag} C4 Cobros sin scroll horizontal`,await noScroll(p));
 // 1.5.0 C2: el Editor tiene la tarjeta de canchas y %, y la app nunca escribe en privado/ por su cuenta
 if(rol==='Editor'){await go(p,'#ajustes');await tema(p,'comisiones');ok(`${tag} C2 Ajustes tiene la tarjeta Canchas y porcentajes y la huella no escribe en privado/`,!!(await p.$('#caCard'))&&!huella.some(x=>x.ruta.startsWith('privado/')));await go(p,'#semana')}
 await go(p,'#semana');
 // E1 estilos: hay reglas CSS aplicadas (inline o en css/estilos.css) y las variables de color de la marca llegaron
 const est=await p.evaluate(()=>{const cs=getComputedStyle(document.body),rs=[...document.styleSheets].reduce((n,h)=>{try{return n+h.cssRules.length}catch{return n}},0),l=document.querySelector('link[href*="css/estilos.css"]');return{bg:cs.backgroundColor,acento:getComputedStyle(document.documentElement).getPropertyValue('--acento').trim(),reglas:rs,enlace:l?!!l.sheet:null}});
 ok(`${tag} E1 estilos aplicados (fondo, --acento, reglas)`,est.bg==='rgb(14, 15, 12)'&&est.acento.toLowerCase()==='#c1f802'&&est.reglas>300,est);
 // 2.0.0 C0: el botón principal usa el degradé de la academia, los campos son píldoras de 48 px y el texto va en Barlow
 const c0=await p.evaluate(()=>{const pri=document.querySelector('button.pri'),cs=pri?getComputedStyle(pri):null,campo=[...document.querySelectorAll('select, input:not([type=checkbox]):not([type=radio]):not([type=hidden])')].find(x=>!x.closest('.fchip')),cc=campo?getComputedStyle(campo):null;return{degrade:cs?cs.backgroundImage.includes('linear-gradient'):null,alto:campo?Math.round(campo.getBoundingClientRect().height):null,radio:cc?cc.borderTopLeftRadius:null,letra:getComputedStyle(document.body).fontFamily}});
 ok(`${tag} C0 diseño 2.0: letra Barlow en el cuerpo y campos en píldora de 48 px (si hay)`,/Barlow/.test(c0.letra)&&(c0.alto===null||(c0.alto===48&&parseFloat(c0.radio)>=24))&&(c0.degrade!==false),c0);
 ok(`${tag} E1 si index.html enlaza css/estilos.css, la hoja cargó`,est.enlace!==false,est);
 // E2 util.js y version.js: si index.html los importa, cargan bien y hacen lo mismo que antes
 const e2=await p.evaluate(async()=>{const imp=[...document.querySelectorAll('script[type=module]')].some(x=>/js\/util\.js/.test(x.textContent)&&/js\/version\.js/.test(x.textContent));if(!imp)return{usa:false};
  try{const u=await import('/js/util.js?v=e2test'),v=await import('/js/version.js?v=e2test');const f=new Date(2026,11,2);
   return{usa:true,ymd:u.formatearFecha(f),pd:u.parsearFecha('2026-12-02').getDate(),esc:u.escaparHtml('<a "b">'),norm:u.normalizarTexto('  Ñandú  Pérez '),largo:u.fechaLarga('2026-12-02'),lun:u.formatearFecha(u.lunesDe(f)),dia:u.diaDeSemana(f),pl:u.pluralizar(2,'clase','clases'),pie:document.querySelector('#appv')?.textContent||'',ver:v.APP_VERSION,nov:Array.isArray(v.NOVEDADES)&&v.NOVEDADES.find(x=>x.f!=='sin publicar').v}}catch(e){return{usa:true,error:String(e)}}});
 ok(`${tag} E2 util.js: fechas y textos`,!e2.usa||(e2.ymd==='2026-12-02'&&e2.pd===2&&e2.esc==='&lt;a &quot;b&quot;&gt;'&&e2.norm==='nandu perez'&&e2.largo==='miércoles 2/12'&&e2.lun==='2026-11-30'&&e2.dia===2&&e2.pl==='2 clases'),e2);
 ok(`${tag} E2 version.js: el pie muestra APP_VERSION`,!e2.usa||(e2.pie.includes('v'+e2.ver)&&e2.nov===e2.ver),e2);

 // E3 reglas.js y estado.js: si index.html los importa, cargan bien y calculan lo mismo que antes
 const e3=await p.evaluate(async()=>{const imp=[...document.querySelectorAll('script[type=module]')].some(x=>/js\/reglas\.js/.test(x.textContent)&&/js\/estado\.js/.test(x.textContent));if(!imp)return{usa:false};
  try{const r=await import('/js/reglas.js?v=e3test'),z={dia:0,desde:8,hasta:10,sede:''},os=r.clasesDelDia('2026-12-03');
   return{usa:true,hm:r.horaAMinutos('18:30'),mh:r.minutosAHora(1110),sol:[r.seSuperponen('18:00','18:30'),r.seSuperponen('18:00','19:00')],frT:[r.textoHoraFranja(8),r.textoHoraFranja(8.5)],fr:[r.franjaCubre(z,0,540,'s1'),r.franjaCubre(z,0,570,'s1')],cupo:[r.cupoDeClase({}),r.cupoDeClase({cupo:2})],canc:r.textoReglaCancelacion('d17'),
    niv:r.etiquetaDeNivel({cv:7,dam:false}),jue:os.length,cancel:os.filter(o=>o.cancelada).length,sedeCap:(r.listaSedes()||[]).map(s=>r.canchasDeSede(s.id)),slots:r.horariosPosibles().length}}catch(e){return{usa:true,err:String(e)}}});
 ok(`${tag} E3 reglas.js: horarios, franjas, cupo y textos`,!e3.usa||(e3.hm===1110&&e3.mh==='18:30'&&e3.sol[0]===true&&e3.sol[1]===false&&e3.frT[0]==='08'&&e3.frT[1]==='08:30'&&e3.fr[0]===true&&e3.fr[1]===false&&e3.cupo[0]===4&&e3.cupo[1]===2&&e3.canc==='Hasta las 17:00 del día anterior'&&e3.niv==='7ma cab'),e3);
 ok(`${tag} E3 reglas.js lee el estado compartido (clases del jueves 3, canceladas, canchas)`,!e3.usa||(e3.jue>=3&&e3.cancel>=1&&e3.sedeCap.length>=1&&e3.slots>=16),e3);
 
 // C1 (1.4.0) tipo de falta: reglas.js sabe el tipo por defecto (según la hora) y lee el aviso guardado
 const c1t=await p.evaluate(async()=>{try{const r=await import('/js/reglas.js?v=1.5.0');if(typeof r.tipoDeFaltaPorDefecto!=='function')return{usa:false};
  const t=(d,h,m)=>new Date(2026,11,d,h,m).getTime();const o=r.clasesDelDia('2026-12-03').find(x=>x.idClase==='c4');
  return{usa:true,def:[r.tipoDeFaltaPorDefecto('2026-12-03','18:00',t(2,16,59)),r.tipoDeFaltaPorDefecto('2026-12-03','18:00',t(2,17,0)),r.tipoDeFaltaPorDefecto('2026-12-03','18:00',t(3,18,0))],vieja:r.tipoDeFalta(o,'a-2'),noAus:r.tipoDeFalta(o,'a-1')}}catch(e){return{usa:true,err:String(e)}}});
 ok(`${tag} C1 tipoDeFaltaPorDefecto (ok/tarde/sin) y tipoDeFalta (falta vieja = ok, no ausente = null)`,!c1t.usa||(c1t.def.join()==='ok,tarde,sin'&&c1t.vieja==='ok'&&c1t.noAus===null),c1t);

 // C2 (1.4.0) precios y membresía: reglas.js calcula el precio por persona y el total, el descuento y la membresía vigente
 const c2r=await p.evaluate(async()=>{try{const r=await import('/js/reglas.js?v=1.5.0'),E=await import('/js/estado.js?v=1.5.0');if(typeof r.precioDeClase!=='function')return{usa:false};
  const antes=E.estado.config.precios;E.estado.config.precios=[{desde:'2026-12',desc:[10,15,20],sedes:{s1:[{desde:'07:00',hasta:'15:00',p:[25,15,13,null]}]}}];
  try{return{usa:true,p:[1,2,3,4].map(n=>{const x=r.precioDeClase('s1','09:00',n,'2026-12-10');return x?x.total:null}),desc:[0,1,2,3,5].map(n=>r.descuentoMembresia(n,'2026-12-10')),mes:r.mesDe('2026-12-10'),
   mem:[!!r.membresiaVigente({membresias:[{desde:'2026-12-01',hasta:''}]},'2026-12-10'),!!r.membresiaVigente({membresias:[{desde:'2026-11-01',hasta:'2026-11-30'}]},'2026-12-10')],val:r.validarTramos([{desde:'07:00',hasta:'09:00',p:[1]},{desde:'08:00',hasta:'10:00',p:[1]}])!==''}}
  finally{E.estado.config.precios=antes}}catch(e){return{usa:true,err:String(e)}}});
 ok(`${tag} C2 precios: total = precio por persona × cantidad, descuento 0/10/15/20/20, membresía vigente y tramos superpuestos`,!c2r.usa||(!c2r.err&&c2r.p.join()==='25,30,39,'&&c2r.desc.join()==='0,10,15,20,20'&&c2r.mes==='2026-12'&&c2r.mem.join()==='true,false'&&c2r.val),c2r);

 // C3 (1.4.0) recuperaciones: reglas.js las calcula (disponible, usada, vencida) y copiaPublica anota rc/ru solo con ids y sin vacíos
 const c3r=await p.evaluate(async()=>{try{const r=await import('/js/reglas.js?v=1.5.0'),E=await import('/js/estado.js?v=1.5.0'),f=await import('/js/firebase.js?v=1.5.0');if(typeof r.recuperacionesDe!=='function')return{usa:false};
  const antes=E.estado.agendas;
  try{E.estado.agendas={i1:{clases:{},exc:{'c1|2026-12-19':{recup:['a-1']},'c2|2026-12-10':{recup:['a-1']},'c9|2026-12-23':{usaRecup:{'a-1':'i1|c1|2026-12-19'}}}}};
   const info=r.recuperacionesDe('a-1','2026-12-27'),pub=f.copiaPublica({clases:{c1:{dia:3,alumnos:['a-1']}},exc:{'c1|2026-12-03':{ausentes:['a-1'],recup:['a-1'],usaRecup:{'a-1':'i1|c3|2026-12-01',Texto:'x'}},'c1|2026-12-10':{ausentes:[]}}}).exc;
   return{usa:true,disp:info.disponibles.length,usadas:info.usadas.length,venc:info.vencidas.map(x=>x.vence),pub:{rc:pub['c1|2026-12-03'].rc,ru:pub['c1|2026-12-03'].ru,vacio:Object.keys(pub['c1|2026-12-10']).filter(k=>k==='rc'||k==='ru')}}}
  finally{E.estado.agendas=antes}}catch(e){return{usa:true,err:String(e)}}});
 ok(`${tag} C3 recuperaciones: usada + vencida (vence a los 15 días) y copiaPublica anota rc/ru con ids, sin vacíos`,!c3r.usa||(!c3r.err&&c3r.disp===0&&c3r.usadas===1&&c3r.venc.join()==='2026-12-25'&&c3r.pub.rc.join()==='a-1'&&JSON.stringify(c3r.pub.ru)==='{"a-1":"i1|c3|2026-12-01"}'&&c3r.pub.vacio.length===0),c3r);

 // E4 firebase.js: si index.html lo importa, el SDK de Firebase vive SOLO ahí y las piezas de escritura funcionan
 const e4=await p.evaluate(async()=>{const imp=[...document.querySelectorAll('script[type=module]')].some(x=>/js\/firebase\.js/.test(x.textContent));if(!imp)return{usa:false};
  try{const html=await (await fetch('/index.html')).text(),m=await import('/js/firebase.js?v=e4test'),msgs=[];
   const pub=m.copiaPublica({clases:{c1:{dia:0,desde:8,alumnos:['a-1','Texto libre'],notas:'privado'}},exc:{}}).clases.c1;
   m.usarAvisos(t=>msgs.push(t));let rechazo=null;try{await m.guardarLote(()=>{})}catch(e){rechazo=e}
   return{usa:true,sdkEnIndex:/gstatic\.com\/firebasejs/.test(html),exp:['guardarLote','referencia','suscribir','copiaPublica','escribirAgenda','escribirAlumno','guardarAgenda','guardarConfig','conectar','ingresar','salir'].filter(k=>typeof m[k]!=='function'),
    pub:{n:pub.n,ids:pub.ids,alum:'alumnos' in pub,notas:'notas' in pub},sinConexion:{rechazo,msgs}}}catch(e){return{usa:true,err:String(e)}}});
 ok(`${tag} E4 el SDK de Firebase se importa solo en js/firebase.js`,!e4.usa||(e4.sdkEnIndex===false&&e4.exp.length===0),e4);
 ok(`${tag} E4 copiaPublica no deja pasar nombres ni notas; guardarLote sin conexión avisa y falla`,!e4.usa||(e4.pub.n===2&&e4.pub.ids.length===1&&!e4.pub.alum&&!e4.pub.notas&&e4.sinConexion.rechazo===0&&e4.sinConexion.msgs[0]==='La app no está conectada a la base de datos'),e4);

 // E5a vistas iniciales: bienvenida, Mis horarios y Mi perfil viven en js/vistas/ y las piezas comunes en js/comunes.js
 const e5=await p.evaluate(async()=>{const imp=[...document.querySelectorAll('script[type=module]')].some(x=>/js\/vistas\/bienvenida\.js/.test(x.textContent));if(!imp)return{usa:false};
  try{const html=await (await fetch('/index.html')).text(),V='?v=1.5.0',b=await import('/js/vistas/bienvenida.js'+V),mi=await import('/js/vistas/mis-horarios.js'+V),pf=await import('/js/vistas/perfil.js'+V),c=await import('/js/comunes.js'+V);
   return{usa:true,defsEnIndex:[...new Set([[b,mi,pf].flatMap(m=>Object.keys(m)),['renderMis','renderPerfil','drawWel','fillWr','openWel']].flat())].filter(k=>new RegExp('(function|const|let|var|class) '+k+'\\b').test(html)),
    exp:[typeof b.dibujarBienvenida,typeof b.abrirBienvenida,typeof b.iniciarBienvenida,typeof mi.dibujarMisHorarios,typeof pf.dibujarPerfil,typeof c.mostrarAviso,typeof c.encabezadoPaginaHtml].filter(x=>x!=='function').length,
    pageH:c.encabezadoPaginaHtml('Hola','sub'),placeOf:c.nombreDeSedeDeClase({sede:'sede-inexistente'}),hoy:/^\d{4}-\d\d-\d\d$/.test(c.HOY)}}catch(e){return{usa:true,err:String(e)}}});
 ok(`${tag} E5a las vistas viven en js/vistas/ y exportan su función de dibujo (index.html ya no las define)`,!e5.usa||(e5.defsEnIndex.length===0&&e5.exp===0&&!e5.err),e5);
 ok(`${tag} E5a js/comunes.js arma el título de página y HOY es una fecha`,!e5.usa||(/<h1>Hola<\/h1>/.test(e5.pageH)&&/class="sub">sub</.test(e5.pageH)&&e5.placeOf===''&&e5.hoy),e5);

 // E5b Disponibles y Alumnos viven en js/vistas/ (disponibles.js y alumnos.js); index.html ya no define sus funciones
 const e5b=await p.evaluate(async()=>{const imp=[...document.querySelectorAll('script[type=module]')].some(x=>x.textContent.includes('js/vistas/disponibles.js')&&x.textContent.includes('js/vistas/alumnos.js'));if(!imp)return{usa:false};
  try{const V='?v=1.5.0',html=await (await fetch('/index.html')).text(),mime={};for(const f of ['disponibles','alumnos'])mime[f]=(await fetch('/js/vistas/'+f+'.js'+V)).headers.get('content-type');
   const d=await import('/js/vistas/disponibles.js'+V),a=await import('/js/vistas/alumnos.js'+V),c=await import('/js/comunes.js'+V);
   const its=d.lugaresDisponibles('2026-12-03'),txt=d.textoDelDia('2026-12-03'),cnt=a.clasesPorAlumno();
   return{usa:true,mime,defsEnIndex:[...new Set([[d,a].flatMap(m=>Object.keys(m)),['renderDisp','renderAlumnos','lugaresDisponibles','textoDeLugar','textoDelDia','abrirCopiarDia','copiarDisponibles','rellenarTablaAlumnos','dibujarFichaAlumno','tarjetaCompletarHtml','colaDeCompletar','clasesPorAlumno','crearFichasFaltantes']].flat())].filter(k=>new RegExp('(function|const|let|var|class) '+k+'\\b').test(html)),
    exp:[typeof d.dibujarDisponibles,typeof d.textoDelDia,typeof d.abrirCopiarDia,typeof d.copiarDisponibles,typeof a.dibujarAlumnos,typeof a.rellenarTablaAlumnos,typeof a.dibujarFichaAlumno,typeof a.colaDeCompletar,typeof a.crearFichasFaltantes,typeof c.filtrosHtml,typeof c.listaInstructores,typeof c.resolverAlumnos,typeof c.enlaceWhatsAppAlumno].filter(x=>x!=='function').length,
    items:its.length,ordenado:its.every((x,i)=>!i||its[i-1].h<=x.h),kinds:[...new Set(its.map(x=>x.kind))].sort().join(),txt:txt.split(String.fromCharCode(10))[0],pasado:d.textoDelDia('2020-01-01'),
    inc:[a.tieneDatosFaltantes({}),a.tieneDatosFaltantes({cat:'3',genero:'dama',obj:'comp'})],cnt:typeof cnt,cnt1:Object.values(cnt).some(n=>n>0),
    res:(()=>{const R=c.resolverAlumnos('3');const id=R.get('Zoe Nueva');return{creates:R.creates.length,nom:R.creates[0]?.[1]?.nombre,ape:R.creates[0]?.[1]?.apellido,igual:R.get('zoe nueva')===id}})(),split:c.separarNombre('Ana María Pérez')}}catch(e){return{usa:true,err:String(e)}}});
 ok(`${tag} E5b Disponibles y Alumnos viven en js/vistas/ (MIME de JavaScript, exportan su función de dibujo, index.html ya no las define)`,!e5b.usa||(!e5b.err&&e5b.exp===0&&e5b.defsEnIndex.length===0&&Object.values(e5b.mime).every(m=>/javascript/.test(m))),e5b);
 ok(`${tag} E5b lugaresDisponibles ordena por hora y textoDelDia arma el texto de WhatsApp; tieneDatosFaltantes, clasesPorAlumno y resolverAlumnos andan`,!e5b.usa||(e5b.items>0&&e5b.ordenado&&e5b.txt==='🎾 *Lugares libres · Jueves 3/12*'&&e5b.pasado===''&&e5b.inc[0]===true&&e5b.inc[1]===false&&e5b.cnt==='object'&&e5b.cnt1&&e5b.res.creates===1&&e5b.res.nom==='Zoe'&&e5b.res.ape==='Nueva'&&e5b.res.igual&&e5b.split.apellido==='Pérez'),e5b);

 // E5c Ajustes vive en js/vistas/ajustes.js; index.html ya no define sus funciones
 const e5c=await p.evaluate(async()=>{const imp=[...document.querySelectorAll('script[type=module]')].some(x=>x.textContent.includes('js/vistas/ajustes.js'));if(!imp)return{usa:false};
  try{const V='?v=1.5.0',html=await (await fetch('/index.html')).text(),mime=(await fetch('/js/vistas/ajustes.js'+V)).headers.get('content-type');
   const a=await import('/js/vistas/ajustes.js'+V),E=await import('/js/estado.js'+V),old=E.estado.staff;E.estado.staff={'ana@x.com':'i9'};const em=[a.correoDeInstructor('i9'),a.correoDeInstructor('nadie')];E.estado.staff=old;
   const sr=document.createElement('div');sr.innerHTML=a.filaSede({id:'s9',nombre:'Sede <9>'});
   return{usa:true,mime,defsEnIndex:[...new Set([[a].flatMap(m=>Object.keys(m)),['renderAjustes','redibujarFichaInstructor','fichaInstructorHtml','cuerpoFichaInstructor','guardarBorradorInstructor','abrirFichaInstructor','exportar','importar','filaSede','filaCategoria','opcionesHora','opcionesMediaHora']].flat())].filter(k=>new RegExp('(function|const|let|var|class) '+k+'\\b').test(html)),
    exp:[typeof a.dibujarAjustes,typeof a.filaSede,typeof a.correoDeInstructor,typeof a.guardarBorradorInstructor,typeof a.abrirFichaInstructor,typeof a.redibujarFichaInstructor,typeof a.exportar,typeof a.importar].filter(x=>x!=='function').length,
    em,fila:sr.querySelector('.row.sede')?.dataset.id,nom:sr.querySelector('.sn')?.value}}catch(e){return{usa:true,err:String(e)}}});
 ok(`${tag} E5c Ajustes vive en js/vistas/ajustes.js (MIME de JavaScript, exporta su función de dibujo, index.html ya no la define)`,!e5c.usa||(!e5c.err&&e5c.exp===0&&e5c.defsEnIndex.length===0&&/javascript/.test(e5c.mime)),e5c);
 ok(`${tag} E5c correoDeInstructor busca el correo de un instructor y filaSede arma la fila de una sede`,!e5c.usa||(e5c.em[0]==='ana@x.com'&&e5c.em[1]===''&&e5c.fila==='s9'&&e5c.nom==='Sede <9>'),e5c);

// E5d Semana vive en js/vistas/semana.js y las animaciones en js/efectos.js; index.html ya no las define
 await go(p,'#semana');
 const e5d=await p.evaluate(async()=>{const imp=[...document.querySelectorAll('script[type=module]')].some(x=>x.textContent.includes('js/vistas/semana.js')&&x.textContent.includes('js/efectos.js'));if(!imp)return{usa:false};
  try{const V='?v=1.5.0',html=await (await fetch('/index.html')).text(),mime=[];for(const f of ['js/vistas/semana.js','js/efectos.js'])mime.push((await fetch('/'+f+V)).headers.get('content-type'));
   const s=await import('/js/vistas/semana.js'+V),e=await import('/js/efectos.js'+V),E=await import('/js/estado.js'+V),$=q=>document.querySelector(q);
   const txt=()=>$('#main').innerText,cnt=()=>[$('#main').querySelectorAll('.chip').length,$('#main').querySelectorAll('.ev').length,$('#main').querySelectorAll('.dcol').length].join();
   const t0=txt(),c0=cnt();s.dibujarSemana();const redib={igual:txt()===t0,cuenta:cnt()===c0,ev:$('#main').querySelectorAll('.ev').length};
   const car=document.createElement('div');car.className='ev car';car.dataset.car='prueba|1';
   car.innerHTML='<div class="cs" data-id="a|1"></div><div class="cs" data-id="b|2" hidden></div><div class="cs" data-id="c|3" hidden></div><div class="cnav"><button type="button" class="cv pv" data-cv="-1"></button><span class="cc">1/3</span><button type="button" class="cv nx" data-cv="1"></button></div>';
   document.body.append(car);const cx=$('#cxp');cx.hidden=false;E.estado.cancelacionRapida={x:1};
   e.moverCarrusel(car,1);const hid=()=>[...car.querySelectorAll(':scope>.cs')].map(x=>x.hidden?1:0).join('');
   const m1={hid:hid(),cc:car.querySelector('.cc').textContent,aria:car.querySelector('.nx').getAttribute('aria-label'),mem:E.estado.carruseles['prueba|1']?.i,cxCerrado:cx.hidden&&E.estado.cancelacionRapida===null};
   e.moverCarrusel(car,-1);e.moverCarrusel(car,-1);const m2={hid:hid(),cc:car.querySelector('.cc').textContent};
   car.remove();delete E.estado.carruseles['prueba|1'];
   const ch=document.createElement('div');ch.innerHTML='<span class="cw" title="Jue 18:00 · Sede&#10;Pablo"></span>';s.abrirDetalleClase(ch);const det={n:$('#cdetL').querySelectorAll('li').length,abre:$('#cdet').open};
   $('#cdet').querySelector('[data-cdet="x"]').click();det.cierra=!$('#cdet').open;
   const ev=$('.ev .cw')?.closest('.ev'),rm=matchMedia('(prefers-reduced-motion: reduce)').matches,hov=matchMedia('(hover:hover) and (pointer:fine)').matches;let runs=-1;if(ev){e.iniciarMarquesina(ev);runs=ev.querySelectorAll('.run').length;e.detenerMarquesina(ev)}
   return{usa:true,mime,defsEnIndex:[...new Set([[s,e].flatMap(m=>Object.keys(m)),['renderSemana','tarjetaDeClaseHtml','abrirCancelacionRapida','confirmarCancelacionRapida','cerrarCancelacionRapida','puntosDeCupoHtml','carMove','mqStart','mqStop','abrirDetalleClase']].flat())].filter(k=>new RegExp('(function|const|let|var|class) '+k+'\\b').test(html)),
    exp:[typeof s.dibujarSemana,typeof s.abrirCancelacionRapida,typeof s.cerrarCancelacionRapida,typeof s.confirmarCancelacionRapida,typeof s.abrirDetalleClase,typeof s.iniciarSemana,typeof e.moverCarrusel,typeof e.iniciarMarquesina,typeof e.detenerMarquesina,typeof e.deslizamientoConsumido,typeof e.iniciarEfectos].filter(x=>x!=='function').length,
    redib,m1,m2,det,rm,hov,runs,swipe:e.deslizamientoConsumido()}}catch(er){return{usa:true,err:String(er)}}});
 ok(`${tag} E5d Semana y efectos viven en js/ (MIME de JavaScript, exportan sus funciones, index.html ya no las define)`,!e5d.usa||(!e5d.err&&e5d.exp===0&&e5d.defsEnIndex.length===0&&e5d.mime.every(m=>/javascript/.test(m))),e5d);
 ok(`${tag} E5d dibujarSemana redibuja la misma grilla; el carrusel (moverCarrusel) cambia de tarjeta, da la vuelta y cierra el cartelito; el detalle abre y cierra; la marquesina respeta "reducir movimiento"`,!e5d.usa||(!e5d.err&&e5d.redib.igual&&e5d.redib.cuenta&&e5d.redib.ev>0&&e5d.m1.hid==='101'&&e5d.m1.cc==='2/3'&&/2 de 3/.test(e5d.m1.aria)&&e5d.m1.mem===1&&e5d.m1.cxCerrado&&e5d.m2.hid==='110'&&e5d.m2.cc==='3/3'&&e5d.det.n===2&&e5d.det.abre&&e5d.det.cierra&&((e5d.rm||!e5d.hov)?e5d.runs===0:e5d.runs>=0)&&e5d.swipe===false),e5d);

 // E5e el diálogo de Clase vive en js/dialogo-clase.js; index.html ya no lo define
 const e5e=await p.evaluate(async()=>{const imp=[...document.querySelectorAll('script[type=module]')].some(x=>x.textContent.includes('js/dialogo-clase.js'));if(!imp)return{usa:false};
  try{const V='?v=1.5.0',html=await (await fetch('/index.html')).text(),mime=(await fetch('/js/dialogo-clase.js'+V)).headers.get('content-type');
   const d=await import('/js/dialogo-clase.js'+V),$=q=>document.querySelector(q),w=ms=>new Promise(r=>setTimeout(r,ms));
   const piezas={id:[d.idAlumnoPorNombre('ana gómez'),d.idAlumnoPorNombre('Nadie Nuevo')],nuevo:[d.esFichaNueva('Nadie Nuevo'),d.esFichaNueva('Ana Gómez'),d.esFichaNueva('')],parec:d.nombresParecidos('Ana Gomes'),rep:/<option value="[^"]+" label="[^"]*mismo nivel y objetivo/.test(d.opcionesReemplazo([],'comp',7))};
   d.abrirClase({idInstructor:'i1',idClase:'c1',fechaTexto:'2026-12-03'});await w(80);
   const F=$('#df'),ab={abre:$('#dlg').open,titulo:F.querySelector('h2')?.textContent,al:[F.querySelector('[name=al0]')?.value,F.querySelector('[name=al1]')?.value],slots:F.querySelectorAll('.slot').length,faltas:F.querySelectorAll('button[data-x=falta]').length,
    dentro:d.dialogoContiene(F.querySelector('button[data-x=falta]')),fuera:d.dialogoContiene(document.body),lvl:F.querySelector('#lvlBox')?.textContent.replace(/\s+/g,' ').trim()};
   F.querySelector('button[data-x=falta]').click();await w(60);
   const fa={aus:F.querySelectorAll('.slot.aus').length,rep:F.querySelectorAll('[name=rep0]').length,al0off:F.querySelector('[name=al0]')?.disabled};
   F.querySelector('button[data-x=falta]').click();await w(60);fa.vuelve=F.querySelectorAll('.slot.aus').length===0&&F.querySelectorAll('[name=rep0]').length===0;
   F.querySelector('button[data-x=slot][data-i="3"]').click();await w(60);const cupo=F.querySelector('legend')?.textContent;
   d.cerrarDialogo();await w(60);const cierra=!$('#dlg').open;
   d.abrirClase({fechaTexto:'2026-12-03',hora:'09:00'});await w(80);const nueva={titulo:F.querySelector('h2')?.textContent,sinBaja:!F.querySelector('button[data-x=del]'),cupo:F.querySelector('legend')?.textContent};d.cerrarDialogo();await w(60);
   return{usa:true,mime,defsEnIndex:[...new Set([[d].flatMap(m=>Object.keys(m)),['abrirClase','cerrarDialogo','dibujarDialogo','leerDialogo','guardarDialogo','darDeBajaClase','idsDelDialogo','textoNivelDialogo','actualizarNivel','actualizarAvisosFichaNueva','opcionesReemplazo','nombresParecidos','avisoFichaNuevaHtml','horasPermitidas','sedesPermitidas','idAlumnoPorNombre','esFichaNueva']].flat())].filter(k=>new RegExp('(function|const|let|var|class) '+k+'\\b').test(html)),
    exp:[typeof d.abrirClase,typeof d.cerrarDialogo,typeof d.iniciarDialogoClase,typeof d.dialogoContiene,typeof d.idAlumnoPorNombre,typeof d.esFichaNueva,typeof d.nombresParecidos,typeof d.opcionesReemplazo].filter(x=>x!=='function').length,piezas,ab,fa,cupo,cierra,nueva}}catch(er){return{usa:true,err:String(er)}}});
 ok(`${tag} E5e el diálogo de Clase vive en js/dialogo-clase.js (MIME de JavaScript, exporta sus funciones, index.html ya no las define)`,!e5e.usa||(!e5e.err&&e5e.exp===0&&e5e.defsEnIndex.length===0&&/javascript/.test(e5e.mime)),e5e);
 ok(`${tag} E5e abrirClase arma el formulario (alumnos, 4 lugares, Falta con reemplazo, cupo), cerrarDialogo lo cierra; idAlumnoPorNombre, esFichaNueva, nombresParecidos y opcionesReemplazo andan`,!e5e.usa||(!e5e.err&&e5e.piezas.id[0]==='a-1'&&!e5e.piezas.id[1]&&e5e.piezas.nuevo.join()==='true,false,false'&&e5e.piezas.parec.includes('Ana Gómez')&&e5e.piezas.rep&&e5e.ab.abre&&e5e.ab.titulo==='Editar clase'&&e5e.ab.al.join()==='Ana Gómez,Juan Pérez'&&e5e.ab.slots===4&&e5e.ab.faltas===2&&e5e.ab.dentro&&!e5e.ab.fuera&&/Nivel del turno/.test(e5e.ab.lvl)&&e5e.fa.aus===1&&e5e.fa.rep===1&&e5e.fa.al0off&&e5e.fa.vuelve&&/cupo de esta clase: 3/.test(e5e.cupo)&&e5e.cierra&&e5e.nueva.titulo==='Nueva clase'&&e5e.nueva.sinBaja&&/cupo de esta clase: 4/.test(e5e.nueva.cupo)),e5e);

 // E6b nombres claros en los módulos base: se exportan los nombres nuevos; cancha() y sortK ya no; el estado se llama estado (ya no S)
 const e6b=await p.evaluate(async()=>{
  try{const V='?v=1.5.0',U=await import('/js/util.js'+V),E=await import('/js/estado.js'+V),R=await import('/js/reglas.js'+V),C=await import('/js/comunes.js'+V),F=await import('/js/firebase.js'+V),X=await import('/js/efectos.js'+V);
   const falta=[[U,['escaparHtml','DIAS_CORTOS','DIAS_LARGOS','conDosDigitos','formatearFecha','parsearFecha','sumarDias','diaDeSemana','lunesDe','crearId','copiaProfunda','fechaCorta','fechaLarga','colorValido','opcionHtml','pluralizar','normalizarTexto']],
    [E,['estado','almacenLocal','CLAVE_ALUMNO_LOCAL','CONFIG_POR_DEFECTO']],
    [R,['clasesDelDia','pasaFiltros','nivelDelGrupo','listaSedes','sedePorId','categoriaPorId','canchasOcupadas','horaAMinutos','DURACION_MIN','esStaff','puedeEditar','textoReglaCancelacion','OBJETIVOS','GENEROS']],
    [C,['HOY','mostrarAviso','nombreDeAlumno','encabezadoPaginaHtml','filtrosHtml','resolverAlumnos','enlaceWhatsAppAlumno','compararAlumnos']],
    [F,['guardarLote','referencia','copiaPublica','escribirAgenda','escribirAlumno','guardarAgenda','guardarConfig','suscribir']],
    [X,['moverCarrusel','deslizamientoConsumido','iniciarMarquesina','detenerMarquesina','CONSULTA_SIN_HOVER','iniciarEfectos']]].flatMap(([m,ns])=>ns.filter(n=>!(n in m)));
   const sobra=[['cancha',R],['sortK',C],['claveDeOrden',C],['S',E],['LS',E]].filter(([n,m])=>n in m).map(([n])=>n);
   return{usa:true,falta,sobra,estado:typeof E.estado,filas:R.clasesDelDia('2026-12-03').length}}catch(er){return{usa:true,err:String(er)}}});
 ok(`${tag} E6b los módulos base exportan los nombres nuevos; cancha() y sortK ya no existen; el estado es "estado" (no "S")`,!e6b.err&&e6b.falta.length===0&&e6b.sobra.length===0&&e6b.estado==='object'&&e6b.filas>=3,e6b);
 // E6e: estado, lo que devuelve clasesDelDia y los filtros tienen los campos con nombre claro
 const e6e=await p.evaluate(async()=>{try{const V='?v=1.5.0',E=await import('/js/estado.js'+V),R=await import('/js/reglas.js'+V);
  const nuevos=['config','instructores','agendasCrudas','staff','agendas','alumnos','alumnosPublicos','privado','privadoError','vistaPublica','rol','correo','miIdInstructor','correoEsEditor','conSesion','alumnoActual','pestana','lunesSemana','diaSeleccionado','filtros','filtrosVisibles','busquedaAlumnos','filtrosAlumnos','ordenAlumnos','alumnoEnEdicion','alumnoPorBorrar','alumnoSucio','ambitoAlumnos','alumnoAbierto','carruseles','datosListos','cambiosSinGuardar','temaAjustes','ajustesAbierto','instructorEnEdicion','borradorInstructor','franjaEnEdicion','franjaCopiando','instructorPorBorrar','confirmarImportacion','mesDePrecios','confirmarPrecios','mesDeCanchas','confirmarCanchas','mesDeCobros','instructorDeCobros','busquedaCobros','ordenCobros','cobroAbierto','vistaDeCobros','canchaAbierta','gananciaAbierta','recalcularCuota','volverAMembresia','pagarMes','soloDeudoresCobros','aviso','faltaConfigurar'];
  const claves=Object.keys(E.estado),filt=Object.keys(E.estado.filtros),o=R.clasesDelDia('2026-12-03')[0]||{},co=Object.keys(o);
  const occ=['idInstructor','idClase','clase','fechaTexto','hora','cancelada','alumnosQueVan','fijos','ausentes','esporadicos','reemplazos','cantidad','cantidadFijos','cantidadEsporadicos','excepcion','objetivo','nivel','generos','totalFijos','aviso','faltaExtra','ausentesExtra','ayudante'];
  return{usa:true,faltan:nuevos.filter(x=>!claves.includes(x)),sobran:claves.filter(x=>!nuevos.includes(x)&&x!=='cancelacionRapida'&&x!=='completar'),filt:filt.join(),occFaltan:occ.filter(x=>!co.includes(x)),occSobran:co.filter(x=>!occ.includes(x))}}catch(er){return{usa:true,err:String(er)}}});
 ok(`${tag} E6e estado, filtros y clasesDelDia tienen los campos nuevos (y ninguno viejo)`,!e6e.err&&e6e.faltan.length===0&&e6e.sobran.length===0&&e6e.filt==='sede,instructor,categoria,juegaEn,objetivo'&&e6e.occFaltan.length===0&&e6e.occSobran.length===0,e6e);

 // E6c nombres claros en las vistas y el diálogo: se exportan los nombres nuevos; los viejos ya no; aluIdOf y aluByName son una sola función
 const e6c=await p.evaluate(async()=>{
  try{const V='?v=1.5.0',A=await import('/js/vistas/ajustes.js'+V),L=await import('/js/vistas/alumnos.js'+V),B=await import('/js/vistas/bienvenida.js'+V),Q=await import('/js/vistas/disponibles.js'+V),S=await import('/js/vistas/semana.js'+V),G=await import('/js/dialogo-clase.js'+V);
   const falta=[[A,['dibujarAjustes','correoDeInstructor','filaSede','guardarBorradorInstructor','abrirFichaInstructor','redibujarFichaInstructor','exportar','importar']],
    [L,['dibujarAlumnos','rellenarTablaAlumnos','dibujarFichaAlumno','colaDeCompletar','validarTarjetaCompletar','tieneDatosFaltantes','clasesPorAlumno','categoriasPorMigrar','alumnosSinApellido','objetivosSugeridos','crearFichasFaltantes']],
    [B,['dibujarBienvenida','abrirBienvenida','cerrarBienvenida','iniciarBienvenida','bienvenidaAbierta','refrescarBusqueda']],
    [Q,['dibujarDisponibles','lugaresDisponibles','textoDelDia','abrirCopiarDia','copiarDisponibles']],
    [S,['dibujarSemana','abrirCancelacionRapida','cerrarCancelacionRapida','confirmarCancelacionRapida','abrirDetalleClase','iniciarSemana']],
    [G,['abrirClase','cerrarDialogo','iniciarDialogoClase','dialogoContiene','idAlumnoPorNombre','esFichaNueva','nombresParecidos','opcionesReemplazo','distanciaEdicion']]].flatMap(([m,ns])=>ns.filter(n=>!(n in m)));
   const sobra=[[A,['emailOf','sedeRow','keepPf','openPf','renderInstCard']],[L,['aluCount','catsViejas','objSugeridos','sinApellido','incompleto','compQueue','compCheck','aluVerCard','fillAlu','migrar','aluSort']],
    [Q,['dispItems','dayText','openCpd','copyDisp']],[S,['openCx','closeCx','cancelRapida','openDet']],[G,['openClase','closeDlg','aluIdOf','aluByName','esNuevo','parecidos','repOptions','lev']]].flatMap(([m,ns])=>ns.filter(n=>n in m));
   return{usa:true,falta,sobra,unica:[G.idAlumnoPorNombre('ana gómez'),G.idAlumnoPorNombre('Nadie Nuevo'),G.idAlumnoPorNombre('')]}}catch(er){return{usa:true,err:String(er)}}});
 ok(`${tag} E6c las vistas y el diálogo exportan los nombres nuevos y ya no los viejos; idAlumnoPorNombre es la única búsqueda de alumno por nombre`,!e6c.err&&e6c.falta.length===0&&e6c.sobra.length===0&&e6c.unica[0]==='a-1'&&!e6c.unica[1]&&!e6c.unica[2],e6c);

 // 2.0 C1: el pie con la versión pasó al menú del perfil
 await verMenu(p,'perfil');const mp=await textoMenu(p);await close(p);
 ok(`${tag} 1.1 la versión está en el menú del perfil`,APPV&&mp.includes('v'+APPV),mp);
 // 1.2 C1 barra de navegación
 const gb=await p.locator('.gbar').innerText();ok(`${tag} C1 barra ‹ › Hoy + Nueva clase`,/‹/.test(gb)&&/›/.test(gb)&&/hoy/i.test(gb)&&/nueva clase/i.test(gb),gb);
 const wl=()=>p.locator('.gbar .wl').innerText();const w0=await wl();await p.click('.gbar [data-a=next]');await p.waitForTimeout(200);const w1=await wl();await p.click('.gbar [data-a=hoy]');await p.waitForTimeout(200);
 ok(`${tag} C1 semana siguiente y Hoy`,w0!==w1&&(await wl())===w0,[w0,w1]);
 await p.click('.gbar [data-a=nueva]');await p.waitForTimeout(300);ok(`${tag} C1 + Nueva clase abre diálogo`,await p.locator('#df').isVisible());await close(p);
 if(cel){await p.click('[data-day="3"]');await p.waitForTimeout(300)} // el celular muestra un día: jueves
 // 1.1 hay tarjetas y abrir una clase
 ok(`${tag} 1.1 tarjetas en la grilla`,(await p.locator('.ev').count())>0,await p.locator('.ev').count());
 // C2 texto recortado
 ok(`${tag} C2 texto con recorte (.mq)`,(await p.locator('.ev .mq').count())>0);
 // C3 carrusel
 const car=p.locator('.ev.car').first();
 if(rol==='Editor'){ok(`${tag} C3 hay carrusel`,(await car.count())>0);}
 if(rol==='Editor'&&await car.count()){await car.scrollIntoViewIfNeeded();const c0=await car.locator('.cnav .cc').innerText();await car.locator('.cv.nx').click();await p.waitForTimeout(500);const c1=await car.locator('.cnav .cc').innerText();ok(`${tag} C3 flecha cambia de clase`,c0!==c1,[c0,c1])}
 // C4 dispersión
 if(rol==='Editor')ok(`${tag} C4 ⚠ de dispersión visible al staff`,(await p.locator('.dw').count())>0);
 // C5 📋
 const dcp=p.locator('.dcp').first();ok(`${tag} C5 botón 📋 por día`,(await dcp.count())>0);
 if(await dcp.count()){await dcp.click();await p.waitForTimeout(300);const t=await p.evaluate(()=>(document.querySelector('#cpd')?.innerText||''));ok(`${tag} C5 diálogo con texto WhatsApp y Copiar`,/🟢|🟡|🆕/.test(t)&&/copiar/i.test(t),t.slice(0,120));await close(p)}
 // abrir clase (click en tarjeta) y ver ⚠ / nivel
 const ev1=p.locator('.ev:not(.car)').first();await ev1.scrollIntoViewIfNeeded();await ev1.click({position:{x:20,y:10}});await p.waitForTimeout(350);
 ok(`${tag} 1.1 diálogo de clase abre`,await p.locator('#df h2').count()>0&&await p.locator('#df').isVisible(),await p.locator('#df h2').count());
 await shot(p,tag.replace(/\s+/g,'-')+'-clase');await close(p);
 // Novedades
 await verMenu(p,'perfil');await p.click('#menu [data-nov=open]');await p.waitForTimeout(250);const nvs=await p.locator('#novL h3').allInnerTexts(),nv=nvs.find(t=>!/sin publicar/.test(t))||'';ok(`${tag} 1.1 Novedades abre, 1er bloque publicado = ${APPV}`,nv.includes(APPV),nvs);await close(p);
 // Disponibles
 await go(p,'#disponibles');ok(`${tag} 1.0 Disponibles carga`,(await p.locator('#main h1').first().innerText()).length>0&&(await p.locator('#main').innerText()).length>50);
 await shot(p,tag.replace(/\s+/g,'-')+'-disp');
 // C7 Alumnos ordenar
 // 2.0 C4: la lista de Alumnos son filas (.alu-fila); el instructor arranca en "Mis alumnos", así que se pasa a "Academia"
 await go(p,'#alumnos');if(await p.$('[data-a=aluAmbito][data-v=academia]')){await p.click('[data-a=aluAmbito][data-v=academia]');await p.waitForTimeout(150)}
 const rows=await p.locator('#aluBody .alu-fila').count();ok(`${tag} 1.1 Alumnos lista`,rows>=8,rows);
 const first=()=>p.$$eval('#aluBody .alu-fila',r=>r.map(x=>x.querySelector('.alu-cat')?.innerText.trim()||'Sin categoría'));
 await p.selectOption('select[data-as]','cat');await p.waitForTimeout(200);
 let c=await first();ok(`${tag} C7 ordenar categoría (1ra primero, sin cargar al final)`,c[0]==='1ra'&&/Sin categor/i.test(c[c.length-1]),c);
 await p.click('.inv');await p.waitForTimeout(200);
 c=await first();ok(`${tag} C7 invertir orden`,/Inicial/.test(c[0]),c);
 // 1.1 panel de clases del alumno
 // Editor: Ajustes y cancelaciones; C6 cambiar modo
 if(rol==='Editor'){
  await go(p,'#ajustes');const aj=await p.locator('#main').innerText();ok(`${tag} Ajustes: sedes, instructores y cancelaciones`,/Sede/i.test(aj)&&/Instructor/i.test(aj)&&/Cancelaci/i.test(aj),aj.slice(0,80));
  await tema(p,'precios');ok(`${tag} C2 Ajustes: tarjeta Precios (mes, tramos por sede y descuentos)`,await p.locator('#prCard #prM').count()===1&&await p.locator('#prCard .prs').count()>=1&&await p.locator('#prCard .pd').count()===3,aj.slice(0,40));
 }
 ok(`${tag} sin scroll horizontal`,await noScroll(p));
 ok(`${tag} sin errores de JS`,errs.length===0,errs);
}
async function modoInst(p,errs,tag,cel){
 // 2.0 C1: el ⇄ es la opción "Ver como Instructor / Editor" del menú del perfil (antes, el botón del rol)
 const quien=async()=>{await verMenu(p,'perfil');const t=await textoMenu(p);return t};
 const verComo=async()=>{await verMenu(p,'perfil');await p.click('#menu [data-m=vista]');await p.waitForTimeout(500)};
 const t0=await quien();await close(p);
 ok(`${tag} C6 el ⇄ es la opción "Ver como Instructor" del menú del perfil`,/Ver como Instructor/.test(t0)&&/Editor/.test(t0),t0);
 await verComo();
 const t=await quien(),tabs=await p.evaluate(()=>[...document.querySelectorAll('[data-tab]')].filter(a=>!a.hidden).map(a=>a.dataset.tab));await close(p);
 await verMenu(p,'mas');const mas=await textoMenu(p);await close(p);
 ok(`${tag} C6 pasa a Instructor (sin Ajustes, con Mis datos)`,/Instructor/.test(t)&&/Ver como Editor/.test(t)&&/Mis datos/.test(t)&&!tabs.includes('ajustes')&&!/Ajustes/.test(mas),[t,tabs,mas]);
 await go(p,'#semana');ok(`${tag} C6 filtro Instructor propio`,/Pablo/.test(await p.locator('#main').innerText()));
 await verComo();const t2=await quien();await close(p);await verMenu(p,'mas');const mas2=await textoMenu(p);await close(p);
 ok(`${tag} C6 vuelve a Editor`,/Ver como Instructor/.test(t2)&&/Ajustes/.test(mas2),[t2,mas2]);
 await verComo();await p.reload();await p.waitForTimeout(800);
 const t3=await quien();await close(p);
 ok(`${tag} C6 recuerda el modo tras recargar`,/Ver como Editor/.test(t3),t3);
 await verComo();
}
async function alumno(p,errs,tag,cel){
 await p.waitForSelector('[data-w=alumno]',{state:'visible'});await p.waitForTimeout(900);
 const ent=await p.locator('#wb').innerText();
 ok(`${tag} C2 bienvenida: "Soy alumno", "Soy del equipo" y "con Padel Gen", sin "secretaría"`,/Soy alumno/i.test(ent)&&/Soy del equipo/i.test(ent)&&/con\s+Padel Gen/i.test(ent)&&!/secretar/i.test(ent),ent);
 await p.click('[data-w=alumno]');await p.fill('#wb input','Ana');await p.waitForTimeout(300);
 ok(`${tag} C2 bienvenida: el resultado muestra los días de los turnos fijos de Ana`,/Miércoles y jueves/.test(await p.locator('[data-w=pick]').first().innerText()));
 await p.click('[data-w=pick]');await p.waitForTimeout(500);
 const tabs=await p.evaluate(()=>[...document.querySelectorAll('[data-tab]')].filter(a=>!a.hidden).map(a=>a.dataset.tab));
 ok(`${tag} 1.0 alumno ve Mis horarios y no ve Alumnos/Ajustes`,tabs.includes('mis')&&!tabs.includes('alumnos')&&!tabs.includes('ajustes'),tabs);
 const mis=await p.locator('#main').innerText();ok(`${tag} 1.1 Mis horarios con clases y "Avisar que falto"`,/Avisar que falto|Falto/i.test(mis),mis.slice(0,100));
 await shot(p,tag.replace(/\s+/g,'-')+'-mis');
 await verMenu(p,'perfil');const mpa=await textoMenu(p);const hayNov=await p.locator('#menu [data-nov=open]').count();await close(p);
 ok(`${tag} 1.1 versión en el menú del perfil, sin Novedades`,mpa.includes('v'+APPV)&&!hayNov&&/Cambiar de alumno/.test(mpa),mpa);
 await go(p,'#semana');ok(`${tag} alumno ve la grilla sin 📋 ni ⚠ ni lista de nombres`,(await p.locator('.dcp').count())===0&&(await p.locator('.dw').count())===0);
 // C3 tocar tarjeta en celular
 if(cel&&await p.locator('.ev').count()){const c=p.locator('.ev.car').first();if(await c.count()){await c.scrollIntoViewIfNeeded();await c.click({position:{x:30,y:20}});await p.waitForTimeout(300);ok(`${tag} C3 alumno toca tarjeta → detalle`,await p.locator('#cdet').isVisible())}}
 await go(p,'#disponibles');ok(`${tag} 1.0 Disponibles carga`,(await p.locator('#main').innerText()).length>50);
 ok(`${tag} C2 Disponibles sin lista de precios no muestra la tarjeta Precios`,await p.locator('details.prc').count()===0);
 ok(`${tag} sin scroll horizontal`,await noScroll(p));
 ok(`${tag} sin errores de JS`,errs.length===0,errs);
}
// Pase de escrituras (solo Editor, compu): hace las acciones que guardan en Firebase, para que la huella tenga contenido real.
// Usa los data-a / ids de index.html (si cambian los nombres en una etapa, este pase avisa FAIL).
async function escrituras(p,errs,tag){
 const n=()=>huella.length;let n0=n();const w=ms=>p.waitForTimeout(ms);
 // 1) Alumno nuevo (escribirAlumno: alumnos + alumnosPub)
 await go(p,'#alumnos');await p.click('[data-a=aluNew]');await w(400);await p.fill('#uN','Prueba');await w(150);await p.fill('#uA','Huella');await w(150);await p.click('[data-a=aluSave]');await w(400);
 ok(`${tag} escribe: alumno nuevo`,n()>n0,n()-n0);n0=n();
 // 2) Ajustes: cancelaciones, academia, colores y alta de instructor
 await go(p,'#ajustes');await tema(p,'cancelaciones');await p.fill('#cP','Política de prueba');await p.click('[data-a=saveCanc]');await w(400);
 ok(`${tag} escribe: política de cancelación`,n()>n0,n()-n0);n0=n();
 await tema(p,'academia');await p.fill('#aN','CM');await p.click('[data-a=saveAcad]');await w(400);ok(`${tag} escribe: datos de la academia`,n()>n0,n()-n0);n0=n();
 await tema(p,'categorias');await p.evaluate(()=>document.querySelector('#kR input:checked').dispatchEvent(new Event('change',{bubbles:true})));await p.click('[data-a=saveCats]');await w(400);ok(`${tag} escribe: colores de categorías`,n()>n0,n()-n0);n0=n();
 await tema(p,'equipo');await p.click('[data-a=newInst]');await w(400);ok(`${tag} escribe: instructor nuevo`,n()>n0,n()-n0);n0=n();
 // 3) Semana: guardar una clase existente (diálogo) y cancelar una clase suelta del jueves
 await go(p,'#semana');const ev=p.locator('.ev:not(.car)').first();await ev.scrollIntoViewIfNeeded();await ev.click({position:{x:20,y:10}});await w(350);
 for(let i=0;i<3&&n()===n0;i++){await p.evaluate(()=>document.querySelector('#df').requestSubmit());await w(400)}
 ok(`${tag} escribe: guardar clase desde el diálogo`,n()>n0,n()-n0);n0=n();
 await p.evaluate(()=>{const b=[...document.querySelectorAll("[data-cx]")][0];b&&b.click()});await w(300);
 await p.evaluate(()=>document.querySelector('[data-cxok]')?.click());await w(400);ok(`${tag} escribe: cancelar clase rápida`,n()>n0,n()-n0);
 ok(`${tag} sin errores de JS`,errs.length===0,errs);
}
// Un pase (rol + dispositivo). Si algo se rompe o no aparece, se informa FAIL y se sigue (no se cuelga ni aborta)
async function pase(tag,b,vp,cel,email,link,rm,fn){let c;
 try{c=await mk(b,vp,cel,email,link,rm);await fn(c.p,c.errs)}
 catch(e){ok(`${tag} pase completo`,false,String(e.message).split('\n')[0])}
 finally{if(c)await c.ctx.close().catch(()=>{})}}
// Huella: ignora textos con fecha y hora actual (ISO con hora) para no marcar diferencias falsas
// Desde 1.4.0 (C2) la ficha de alumno guarda también "membresias"; vacía (por clase) se ignora para que la huella siga siendo comparable con la de 1.2.0.
const norm=o=>JSON.parse(JSON.stringify(o,(k,v)=>k==='membresias'&&Array.isArray(v)&&v.length===0?undefined:typeof v==='string'&&/^\d{4}-\d\d-\d\dT\d\d:\d\d/.test(v)?'<fecha-hora>':v));
function huellaFinal(){
 const actual=norm(huella);console.log(`\nHuella: ${actual.length} escrituras a Firebase registradas`);
 if(HG){fs.writeFileSync(HG,JSON.stringify(actual,null,1));console.log('Huella guardada en '+HG)}
 if(HC){let base;try{base=JSON.parse(fs.readFileSync(HC,'utf8'))}catch(e){ok('huella: leer '+HC,false,e.message);return}
  ok(`huella: misma cantidad de escrituras (${base.length})`,base.length===actual.length,[base.length,actual.length]);
  for(let i=0;i<Math.max(base.length,actual.length);i++){const a=JSON.stringify(base[i]),c=JSON.stringify(actual[i]);if(a!==c)ok(`huella: escritura #${i+1} (${(actual[i]||base[i]).ruta})`,false,{esperada:base[i],actual:actual[i]})}
  ok('huella: todas las escrituras iguales a la base',!hDiff(base,actual));
 }}
const hDiff=(a,b)=>JSON.stringify(a)!==JSON.stringify(b);
(async()=>{const b=await chromium.launch();
 for(const [dev,vp,cel,rm] of [['pc',{width:1280,height:900},false,false],['cel375',{width:375,height:812},true,false],['pc-reducir-mov',{width:1280,height:900},false,true]]){
  console.log('\n=== '+dev);
  for(const [rol,email] of [['Editor','pablo@x.com'],['Instructor','inst@x.com']]){await pase(`${dev} ${rol}`,b,vp,cel,email,false,rm,(p,errs)=>staff(p,errs,`${dev} ${rol}`,cel,rol))}
  await pase(`${dev} Editor⇄Instructor`,b,vp,cel,'pablo@x.com',true,rm,async(p,errs)=>{await modoInst(p,errs,`${dev} Editor⇄Instructor`,cel);await staff(p,errs,`${dev} Editor (tras volver del modo Instructor)`,cel,'Editor')});
  await pase(`${dev} Alumno`,b,vp,cel,null,false,rm,(p,errs)=>alumno(p,errs,`${dev} Alumno`,cel));
 }
 console.log('\n=== escrituras (huella)');await pase('pc Editor escrituras',b,{width:1280,height:900},false,'pablo@x.com',false,false,(p,errs)=>escrituras(p,errs,'pc Editor escrituras'));
 // E6b: ningún nombre viejo de los módulos base queda en index.html ni en js/ (palabra entera; sin contar propiedades ".x", textos entre comillas ni ids "#x")
 {const VIEJOS=['esc','DN','DL','pad','ymd','pd','add','wd','monday','gid','clone','fmtD','fmtLong','okColor','opt','pl','norm','LS','LSK','DEF','DISP_MIN','EST','GEN','objAlu','objOf','cupoOf','isAid','CATN','CDEF','cats','capOf','ocupadas','evAlu','evOf','nivelOf','dispOf','dispTxt','dispOcc','nivV','nivLbl','nivCat','hours','DUR','hm','mh','solapa','slots','frT','isStaff','isDual','canEdit','canCreate','frCubre','permitido','cancRule','cancLbl','POL_DEF','polTxt','cancLim','minsTo','cancOk','occ','pass','TODAY','instName','SPAL','sedeCol','frLbl','frChips','fullN','sortK','cmpAlu','nameOf','meId','toast','navBtns','weekLbl','pageH','notes','placeOf','offBtn','waLink','insts','filters','splitN','resolver','waNum','WA_IC','waAlu','db','auth','ADMINS','ref','toPublic','agendaOps','aluOps','commit','saveAgenda','errMsg','cerrarCx','carMove','carT','carSwiped','swipeConsumido','MQ_NOHOVER','MQ_HOVER','MQ_RM','mqStart','mqStop'],LS_=['sede','sedes','cat'];
  const re=new RegExp('(?<![\\p{L}\\p{N}_$.\'"/#-])('+VIEJOS.map(n=>n.replace(/\$/g,'\\$')).join('|')+')(?![\\p{L}\\p{N}_$-])','u'),reS=/(?<![\p{L}\p{N}_$.'"\/#-])S\.[a-zA-Z]/u;
  const arch=['index.html'];const rec=d=>{for(const x of fs.readdirSync(path.join(W,d),{withFileTypes:true})){const r=d+'/'+x.name;x.isDirectory()?rec(r):/\.js$/.test(x.name)&&arch.push(r)}};try{rec('js')}catch{}
  const hallazgos=[];for(const a of arch)leer(a).split('\n').forEach((l,i)=>{const m=l.match(re)||l.match(reS);if(m)hallazgos.push(a+':'+(i+1)+' '+m[0])});
  ok('E6b ningún nombre viejo de util, estado, reglas, comunes, firebase y efectos queda en index.html ni en js/',arch.length>1&&hallazgos.length===0,hallazgos.slice(0,10))}

 // E6c: ningún nombre viejo de las vistas, el diálogo e index.html queda en el código (palabra entera; sin comentarios, propiedades ".x", textos entre comillas ni ids "#x")
 {const VIEJOS=['MODOK','NOVK','rebuild','saveCfg','weekNav','openPol','allowedTabs','renderPie','openNov','renderRole','closeAllDlg','switchMode','checkDual','closeFm','subscribe','afterReady','fmtN','aluIdOf','aluByName','horasOk','sedesOk','openClase','closeDlg','dlgIds','lvlText','updLvl','nfHtml','updNuevos','repOptions','drawDlg','readDlg','saveDlg','removeClase','emailOf','hourOpts','halfOpts','sedeRow','catRow','keepPf','openPf','renderInstCard','instCard','instBody','ALU_COLS','aluHead','aluCount','catDeNombre','catsViejas','objSugeridos','sinApellido','legacyNames','missOf','compQueue','compCard','compCheck','aluVerCard','fillAlu','dispItems','itemText','dayText','cpdOpener','openCpd','closeCpd','copyDisp','dotsHtml','closeCx','openCx','cancelRapida','openDet','esNuevo'];
  const GENERICOS=['render','refresh','start','act','chip','miss','login','wel','dlg','lev','PAL','incompleto','migrar'],LLAMADAS=['render','refresh','start','chip','miss','login','lev','incompleto','migrar'];
  const re=new RegExp('(?<![\\p{L}\\p{N}_$.\'"/#-])('+VIEJOS.join('|')+')(?![\\p{L}\\p{N}_$-])','u');
  const reDef=new RegExp('\\b(function|const|let|var|class)\\s+('+GENERICOS.join('|')+')\\b'),reLlama=new RegExp('(?<![\\p{L}\\p{N}_$.\'"/#-])('+LLAMADAS.join('|')+')\\('  ,'u'),reImp=new RegExp('import\\s*\\{[^}]*\\b('+GENERICOS.join('|')+')\\b[^}]*\\}');
  const sinComentarios=t=>t.replace(/\/\*[\s\S]*?\*\//g,m=>m.replace(/[^\n]/g,' ')).replace(/(^|[ \t])\/\/.*$/gm,'$1');
  const arch=['index.html'];const rec=d=>{for(const x of fs.readdirSync(path.join(W,d),{withFileTypes:true})){const r=d+'/'+x.name;x.isDirectory()?rec(r):/\.js$/.test(x.name)&&arch.push(r)}};try{rec('js')}catch{}
  const hallazgos=[];for(const a of arch){const t=sinComentarios(leer(a));t.split('\n').forEach((l,i)=>{const m=l.match(re)||l.match(reDef)||l.match(reLlama)||l.match(reImp);if(m)hallazgos.push(a+':'+(i+1)+' '+m[0].slice(0,40))})}
  ok('E6c ningún nombre viejo de las vistas, el diálogo e index.html queda en el código',arch.length>1&&hallazgos.length===0,hallazgos.slice(0,10))}
 // E6e: ningún campo viejo de estado, de clasesDelDia ni de dialogoActual queda como propiedad (sin comentarios ni textos entre comillas); y estado tiene exactamente los campos nuevos
 {const sinComentarios=t=>t.replace(/\/\*[\s\S]*?\*\//g,m=>m.replace(/[^\n]/g,' ')).replace(/(^|[ \t])\/\/.*$/gm,'$1');
  const ESTADO='cfg|inst|agd|ag|alu|aluPub|pub|role|email|myId|isAdm|authed|me|tab|week|day|f|fOn|aq|af|as|aluEdit|aluDel|aluVer|car|ready|dirty|editInst|pf|frE|frC|delInst|confirmImp|note|setup|cx|comp';
  const OCC='iid|cid|c|ds|canc|al|fij|aus|extra|reps|cnt|nFij|nEsp|ex|obj|niv|gd|fijTot',DLG='iid|orig|o0|cid|ds|c|cancD|warn|del|msg|slots';
  const reglas=[[new RegExp('\\bestado\\.('+ESTADO+')\\b'),'estado.campoViejo'],[/\bestado\.filtros\.(inst|cat|rama|estilo)\b/,'filtros.campoViejo'],
   [new RegExp('\\b(ocurrencia|ocurrenciaA|ocurrenciaB)\\.('+OCC+')\\b'),'ocurrencia.campoViejo'],[new RegExp('\\bdialogoActual\\.('+DLG+')\\b'),'dialogoActual.campoViejo'],[/\bdatos\.(iid|cid|ds)\b/,'datos.campoViejo'],[/\bisAdm\b/,'isAdm']];
  const arch=['index.html','tests/reglas.test.mjs'];const rec=d=>{for(const x of fs.readdirSync(path.join(W,d),{withFileTypes:true})){const r=d+'/'+x.name;x.isDirectory()?rec(r):/\.js$/.test(x.name)&&arch.push(r)}};try{rec('js')}catch{}
  const hallazgos=[];for(const a of arch){let t;try{t=sinComentarios(leer(a))}catch{continue}t.split('\n').forEach((l,i)=>{const sinTextos=l.replace(/'[^'\n]*'/g,"''");for(const [re,n] of reglas){const m=sinTextos.match(re);if(m)hallazgos.push(a+':'+(i+1)+' '+m[0])}})}
  ok('E6e ningún campo viejo de estado, de clasesDelDia ni de dialogoActual queda en el código ni en reglas.test.mjs',arch.length>2&&hallazgos.length===0,hallazgos.slice(0,10))}

 // E6d: ninguna línea de más de 120 caracteres (salvo el ícono embebido de index.html), cada archivo js/ abre con un comentario y cada función de nivel superior tiene una línea de comentario arriba
 {const arch=['index.html'];const rec=d=>{for(const x of fs.readdirSync(path.join(W,d),{withFileTypes:true})){const r=d+'/'+x.name;x.isDirectory()?rec(r):/\.js$/.test(x.name)&&arch.push(r)}};try{rec('js')}catch{}
  const largas=[],sinCom=[],sinCab=[];
  for(const a of arch){const ls=leer(a).split('\n');
   ls.forEach((l,i)=>{if([...l].length>120&&!l.includes('data:image/svg+xml')&&a!=='js/iconos.js')largas.push(a+':'+(i+1)+' ('+[...l].length+')')});
   if(a!=='index.html'&&!/^(\/\/|\/\*)/.test(ls[0]))sinCab.push(a);
   ls.forEach((l,i)=>{if(/^(export\s+)?(async\s+)?function\s+\w+|^(export\s+)?const\s+\w+\s*=\s*(async\s*)?(\([^)]*\)|\w+)\s*=>/.test(l)){const prev=(ls[i-1]||'').trim();if(!(/\*\/$/.test(prev)||/^\/\//.test(prev)))sinCom.push(a+':'+(i+1)+' '+l.slice(0,40))}})}
  ok('E6d ninguna línea de js/ ni de index.html pasa de 120 caracteres (salvo el ícono embebido y js/iconos.js)',arch.length>1&&largas.length===0,largas.slice(0,10));
  ok('E6d cada archivo de js/ abre con un comentario',arch.length>1&&sinCab.length===0,sinCab);
  ok('E6d cada función de nivel superior tiene una línea de comentario arriba',arch.length>1&&sinCom.length===0,sinCom.slice(0,10))}
 // E6d (paso 2): ninguna variable local (const o let) se llama con una letra suelta ni ds, iid, cid o sid (i, j, e, x, y y _ quedan para bucles y lambdas cortas)
 {const arch=['index.html'];const rec=d=>{for(const x of fs.readdirSync(path.join(W,d),{withFileTypes:true})){const r=d+'/'+x.name;x.isDirectory()?rec(r):/\.js$/.test(x.name)&&arch.push(r)}};try{rec('js')}catch{}
  const sinComentarios=t=>t.replace(/\/\*[\s\S]*?\*\//g,m=>m.replace(/[^\n]/g,' ')).replace(/(^|[ \t])\/\/.*$/gm,'$1');
  const re=/\b(?:const|let)\s+(?:[abcdfghklmnopqrstvwz]|ds|iid|cid|sid)\s*(?:=|;|,)|\b(?:function\s+\w+|\w+\s*=)\s*\((?:[^)]*,\s*)?(?:ds|iid|cid|sid)\b/;
  const hallazgos=[];for(const a of arch)sinComentarios(leer(a)).split('\n').forEach((l,i)=>{const m=l.match(re);if(m)hallazgos.push(a+':'+(i+1)+' '+m[0].slice(0,40))});
  ok('E6d ninguna variable local de js/ ni de index.html se llama con una letra suelta ni ds, iid, cid o sid',arch.length>1&&hallazgos.length===0,hallazgos.slice(0,10))}
 // C7: todos los ?v= de index.html y js/ coinciden con APP_VERSION (si no, el navegador mezcla módulos viejos y nuevos)
 {const arch=['index.html'];const rec=d=>{for(const x of fs.readdirSync(path.join(W,d),{withFileTypes:true})){const r=d+'/'+x.name;x.isDirectory()?rec(r):/\.js$/.test(x.name)&&arch.push(r)}};try{rec('js')}catch{}
  const malos=[];let n=0;for(const a of arch)for(const mm of leer(a).matchAll(/\?v=([0-9][0-9.]*)/g)){n++;if(mm[1]!==APPV)malos.push(a+' ?v='+mm[1])}
  ok('C7 todos los ?v= de index.html y js/ coinciden con APP_VERSION ('+APPV+')',!!APPV&&n>0&&malos.length===0,{n,malos:malos.slice(0,10)})}
 // C1 (1.5.0): el ayudante vive solo en la agenda privada: copiaPublica no lo copia y lo escrito sin ayudante no cambia
 {const fb=leer('js/firebase.js'),a=fb.indexOf('export function copiaPublica'),z=fb.indexOf('export function escribirAgenda'),cuerpo=fb.slice(a,z);
  ok('1.5.0 C1 copiaPublica no copia el ayudante a publico/',a>0&&z>a&&!/ayudante/.test(cuerpo.replace(/\/\*[\s\S]*?\*\//g,'')),{a,z});
  ok('1.5.0 C1 sin vínculo ni ayudante no se escribe ningún campo nuevo (academiaInst solo si se elige)',!/academiaInst/.test(leer('js/estado.js'))&&/delete config\.academiaInst/.test(leer('index.html')))}
 await b.close();huellaFinal();console.log(`\n${total-fails}/${total} OK, ${fails} FAIL`);process.exit(fails?1:0)})();
