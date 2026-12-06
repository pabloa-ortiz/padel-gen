/* Vista Bienvenida (etapa 5a): la ventana de entrada ("Soy alumno / Soy instructor"), la búsqueda de nombre del alumno y el login con Google.
   Qué exporta: dibujarBienvenida (dibuja el paso actual), abrirBienvenida, cerrarBienvenida, iniciarBienvenida (conecta los clics), bienvenidaAbierta y refrescarBusqueda.
   Usa: js/estado.js (S, LS, LSK), js/util.js, js/firebase.js (ingresar) y js/comunes.js (toast, fullN, cmpAlu).
   Lo llama: index.html (main). Para volver a dibujar la app recibe render como parámetro (así no se importan en círculo). */
import { $, esc, norm } from '../util.js?v=1.3.0';
import { S, LS, LSK } from '../estado.js?v=1.3.0';
import { ingresar } from '../firebase.js?v=1.3.0';
import { toast, fullN, cmpAlu } from '../comunes.js?v=1.3.0';

const wel=$('#wel');
let W={step:'rol'};

/* ---------- Bienvenida (sin sesión) ---------- */
export function abrirBienvenida(step){W.step=step||'rol';dibujarBienvenida();try{wel.showModal()}catch(e){wel.setAttribute('open','')}}
export function cerrarBienvenida(){try{wel.close()}catch(e){wel.removeAttribute('open')}}
export function dibujarBienvenida(){
  const b=$('#wb');
  if(W.step==='rol'){
    b.innerHTML=`<h2 id="welT">¡Hola! ¿Cómo querés entrar?</h2><div class="choice">
    <button type="button" data-w="alumno"><b>Soy alumno</b><span>Mirá tus horarios y los lugares disponibles</span></button>
    <button type="button" data-w="inst"><b>Soy instructor</b><span>Ingresá con tu cuenta de Google para manejar tus clases</span></button></div>`;
  }else{
    b.innerHTML=`<h2 id="welT">Buscá tu nombre</h2><p class="muted">Si ya te anotaron en alguna clase, escribí tu nombre y elegilo de la lista.</p>
    <label>Nombre y apellido<input id="wq" autocomplete="off" placeholder="Escribí al menos 3 letras"></label>
    <div class="res" id="wr" aria-live="polite"></div>
    <button type="button" class="ghost" data-w="nuevo">Nunca agendé una clase</button>
    <p><button type="button" class="linkb" data-w="volver">← Volver</button></p>`;
    rellenarBusqueda();setTimeout(()=>$('#wq')?.focus(),30);
  }
}
function rellenarBusqueda(){
  const r=$('#wr');if(!r)return;const q=norm($('#wq')?.value);
  if(!S.ready){r.innerHTML='<p class="muted">Cargando nombres…</p>';return}
  if(q.length<3){r.innerHTML='';return}
  const words=q.split(' ');
  const hits=Object.entries(S.aluPub).filter(([,a])=>{const n=norm(fullN(a));return words.every(w=>n.includes(w))}).sort((a,b)=>cmpAlu(a[1],b[1])).slice(0,8);
  r.innerHTML=hits.length?hits.map(([id,a])=>`<button type="button" data-w="pick" data-id="${esc(id)}">${esc(fullN(a))}</button>`).join(''):'<p class="muted">No encontramos ese nombre. Revisá cómo lo escribiste o elegí "Nunca agendé una clase".</p>';
}
/* iniciarBienvenida: conecta los clics de la ventana. main (index.html) le pasa render para no importarlo en círculo. */
export function iniciarBienvenida({render}){
wel.addEventListener('click',e=>{
  const b=e.target.closest('[data-w]');if(!b)return;const w=b.dataset.w;
  if(w==='alumno')abrirBienvenida('buscar');
  else if(w==='volver')abrirBienvenida('rol');
  else if(w==='inst'){cerrarBienvenida();login()}
  else if(w==='nuevo'){S.me='nuevo';LS.set(LSK,'nuevo');cerrarBienvenida();S.tab='disponibles';location.hash='disponibles';render()}
  else if(w==='pick'){S.me=b.dataset.id;LS.set(LSK,S.me);cerrarBienvenida();S.tab='mis';location.hash='mis';render()}
});
wel.addEventListener('input',e=>{if(e.target.id==='wq')rellenarBusqueda()});
}
/* login: abre la ventana de Google; si falla, avisa con un cartel */
function login(){ingresar().catch(e=>{if(e?.code!=='auth/popup-closed-by-user'&&e?.code!=='auth/cancelled-popup-request')toast(e?.code==='auth/unauthorized-domain'?'Este dominio no está autorizado en Firebase (ver LEEME.md)':'No se pudo ingresar. Si el navegador bloqueó la ventana, permitila y probá de nuevo.')})}
/* Para main: ¿está abierta la ventana? y "si está buscando nombre, actualizá la lista" (cuando llegan datos nuevos) */
export const bienvenidaAbierta=()=>wel.open;
export function refrescarBusqueda(){if(wel.open&&W.step==='buscar')rellenarBusqueda()}
