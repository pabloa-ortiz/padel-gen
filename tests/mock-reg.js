const ALU={
'a-1':{nombre:'Ana',apellido:'Gómez',cat:'6',genero:'dama',obj:'comp'},
'a-2':{nombre:'Juan',apellido:'Pérez',cat:'7',genero:'caballero',obj:'comp'},
'a-3':{nombre:'Luis',apellido:'Díaz',cat:'7',genero:'caballero',obj:'recr'},
'a-4':{nombre:'Zoe',apellido:'Acosta',cat:'9',genero:'dama',obj:'recr'},
'a-5':{nombre:'Bruno',apellido:'Vega',cat:'',genero:'',obj:''},
'a-6':{nombre:'Carla',apellido:'Ruiz',cat:'1',genero:'dama',obj:''},
'a-7':{nombre:'Dario',apellido:'Molina',cat:'8',genero:'',obj:'comp'},
'a-8':{nombre:'Elena',apellido:'Bravo',cat:'6',genero:'dama',obj:'recr'},
'a-9':{nombre:'Fede',apellido:'Alvarez',cat:'zz',genero:'caballero',obj:'recr'}};
const AG={
 i1:{clases:{
  c1:{dia:3,desde:'2026-11-30',hora:'18:00',sede:'s1',cupo:4,alumnos:['a-1','a-2'],notas:''},
  c2:{dia:3,desde:'2026-11-30',hora:'19:30',sede:'s1',cupo:2,alumnos:['a-1','a-2'],notas:''},
  c3:{dia:3,desde:'2026-11-30',hora:'10:00',sede:'s1',cupo:4,alumnos:['a-1','a-2','a-3'],notas:''},
  c4:{dia:3,desde:'2026-11-30',hora:'12:00',sede:'s1',cupo:2,alumnos:['a-1','a-2'],notas:''},
  c5:{dia:3,desde:'2026-11-30',hora:'09:00',sede:'s2',cupo:4,alumnos:[],notas:''},
  c6:{dia:3,desde:'2026-11-30',hora:'14:00',sede:'s1',cupo:4,alumnos:['a-1'],notas:''},
  c7:{dia:3,desde:'2026-11-30',hora:'16:00',sede:'s1',cupo:1,alumnos:['a-1'],notas:''},
  c8:{dia:3,desde:'2026-11-30',hora:'20:00',sede:'s2',cupo:3,alumnos:['a-1'],notas:''},
  c9:{dia:2,desde:'2026-11-30',hora:'18:00',sede:'s1',cupo:4,alumnos:['a-1'],notas:''}},
  exc:{'c3|2026-12-03':{ausentes:['a-3']},'c4|2026-12-03':{ausentes:['a-2']},'c6|2026-12-03':{cancelada:true}}},
 i2:{clases:{d1:{dia:3,desde:'2026-11-30',hora:'15:00',sede:'s1',cupo:4,alumnos:['a-2'],notas:''}},exc:{}}
};
AG.i1.clases.e1={dia:3,desde:'2026-11-30',hora:'13:00',sede:'s1',cupo:4,alumnos:['a-6','a-4'],notas:''};
AG.i2.clases.d2={dia:3,desde:'2026-11-30',hora:'21:00',sede:'s2',cupo:4,alumnos:['a-2'],notas:''};AG.i2.clases.d3={dia:3,desde:'2026-11-30',hora:'21:00',sede:'s2',cupo:4,alumnos:['a-2'],notas:''};
const gd=ids=>{const g=(ids||[]).map(x=>ALU[x]?.genero);return {d:g.includes('dama'),c:g.includes('caballero')}};
function toPublic(a){const pc={},pe={};for(const [cid,c] of Object.entries(a.clases)){const {alumnos,notas,...r}=c;pc[cid]={...r,n:alumnos.length,ids:alumnos,gd:gd(alumnos)}}
 for(const [k,e] of Object.entries(a.exc)){const c=a.clases[k.split('|')[0]];const al=c.alumnos,aus=(e.ausentes||[]).filter(x=>al.includes(x));pe[k]={cancelada:!!e.cancelada,n:al.length-aus.length+(e.extra||[]).length,aus,extra:e.extra||[],rep:Object.keys(e.reemp||{}),gd:gd(al.filter(x=>!aus.includes(x)).concat(e.extra||[]))}}return {clases:pc,exc:pe}}
const DB={
 'config/main':{academia:'CM',horaInicio:7,horaFin:23,sedes:[{id:'s1',nombre:'Paraná Soccer Club Norte',n:6},{id:'s2',nombre:'Club',n:2}],catColors:{}},
 'instructores/i1':{nombre:'Pablo Alejandro Ortiz Fernández',telefono:'',franjas:[{dia:3,desde:8,hasta:11,sede:''},{dia:3,desde:21,hasta:22,sede:'s1'},{dia:3,desde:21,hasta:22,sede:'s2'}]},
 'instructores/i2':{nombre:'Martín',telefono:'',franjas:[{dia:3,desde:15,hasta:17,sede:'s1'}]},
 'staff/inst@x.com':{instId:'i1'},
 'staff/inst2@x.com':{instId:'i2'}
};
for(const [k,v] of Object.entries(ALU)){DB['alumnos/'+k]=v;DB['alumnosPub/'+k]={nombre:v.nombre+' '+v.apellido,obj:v.obj,nv:+v.cat+(v.genero==='dama'?1:0)}}
for(const [k,v] of Object.entries(AG)){DB['agendas/'+k]=v;DB['publico/'+k]=toPublic(v)}
let EMAIL=localStorage.getItem('mockEmail')||null;window.__DB=DB;if(localStorage.getItem('mockLink'))DB['staff/pablo@x.com']={instId:'i1'};
// Bienvenida 2.0 (C2): para que las pruebas no esperen la caída completa de la pelota, se marca "hoy ya cayó" (la
// prueba tests/bienvenida.js pone localStorage.mockPelotaCompleta='1' para ver la caída completa).
try{if(!localStorage.getItem('mockPelotaCompleta')){const d=new Date(),n=x=>String(x).padStart(2,'0');localStorage.setItem('padelGen.pelotaVista',d.getFullYear()+'-'+n(d.getMonth()+1)+'-'+n(d.getDate()));const bv=document.getElementById('bv');
// (2.3.0) el arranque de index.html eligió antes de que se cargara este simulador: se le pasa a la entrada corta
if(bv&&bv.dataset.arranque==='completa'){bv.dataset.arranque='corta';bv.className='bv quick'}}}catch(e){}
const subs=[];
const snapDoc=(p)=>({id:p.split('/')[1],exists:()=>p in DB,data:()=>DB[p]?JSON.parse(JSON.stringify(DB[p])):undefined});
const snapCol=(c)=>{const ds=Object.keys(DB).filter(k=>k.split('/')[0]===c).map(snapDoc);return {forEach:f=>ds.forEach(f),docs:ds}};
const fire=()=>subs.forEach(s=>s());window.__fire=fire;
export function initializeApp(){return{}}
export function getAuth(){return{}}
export class GoogleAuthProvider{setCustomParameters(p){window.__ultimoProveedor=p}}
// Sesión simulada (2.0 · C2): signInWithPopup entra con el correo de localStorage.mockProximo (si no hay, no pasa nada, como
// cerrar la ventana de Google) y signOut avisa a quienes miran la sesión.
const authCbs=[];
export async function signInWithPopup(){window.__popups=(window.__popups||0)+1;const m=localStorage.getItem('mockProximo');if(m){EMAIL=m;authCbs.forEach(c=>c({email:m}))}}
export async function signOut(){window.__salidas=(window.__salidas||0)+1;EMAIL=null;authCbs.forEach(c=>c(null))}
export function onAuthStateChanged(a,cb){authCbs.push(cb);setTimeout(()=>cb(EMAIL?{email:EMAIL}:null),0);return()=>{}}
export function initializeFirestore(){return{}}
export function doc(db,c,id){return{t:'d',p:c+'/'+id}}
export function collection(db,c){return{t:'c',c}}
export async function getDoc(r){return snapDoc(r.p)}
// Permisos simulados de privado/* (1.5.0 · C2): lee el Editor (pablo@x.com) o quien tenga staff/<correo>; escribe solo el Editor.
// localStorage.mockSinReglaPrivado = '1' simula que la regla todavía no se publicó (todos reciben permission-denied).
const esEditorMock=()=>EMAIL==='pablo@x.com',esStaffMock=()=>esEditorMock()||('staff/'+EMAIL) in DB;
const puedeLeer=p=>!p.startsWith('privado/')||(!localStorage.getItem('mockSinReglaPrivado')&&esStaffMock());
export function onSnapshot(r,cb,errCb){const s=()=>{if(r.t==='d'&&!puedeLeer(r.p)){errCb&&errCb({code:'permission-denied'});return}cb(r.t==='d'?snapDoc(r.p):snapCol(r.c))};subs.push(s);setTimeout(s,0);return()=>{}}
// Huella de escrituras: cada set/update/delete queda anotado (ruta + datos) en window.__WRITES
// y, si la prueba lo ofrece, se avisa a regresion.js por window.__anotar.
window.__WRITES=[];
const anotar=(op,r,d)=>{const e={op,ruta:r.p,datos:d===undefined?null:JSON.parse(JSON.stringify(d))};window.__WRITES.push(e);if(window.__anotar)window.__anotar(e)};
export function writeBatch(){const ops=[],paths=[];return{set(r,d){anotar('set',r,d);paths.push(r.p);ops.push(()=>{DB[r.p]=JSON.parse(JSON.stringify(d))})},update(r,d){anotar('update',r,d);paths.push(r.p);ops.push(()=>{DB[r.p]={...DB[r.p],...d}})},delete(r){anotar('delete',r);paths.push(r.p);ops.push(()=>{delete DB[r.p]})},async commit(){if(paths.some(x=>x.startsWith('privado/')&&(localStorage.getItem('mockSinReglaPrivado')||!esEditorMock()))){const e=new Error('permission-denied');e.code='permission-denied';throw e}ops.forEach(f=>f());fire()}}}
