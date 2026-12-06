/* Animaciones de la grilla Semana (etapa 5d): marquesina de texto, carrusel de clases superpuestas y deslizar con el dedo.
   Qué exporta: mqStart / mqStop (marquesina WAAPI: con el mouse sobre una tarjeta se deslizan los renglones cortados con "…"; quieta si hay "reducir movimiento"),
   carMove (pasar de tarjeta en un carrusel, con animación), swipeConsumido (¿el último toque fue un deslizamiento? entonces el clic no abre nada),
   MQ_NOHOVER (celular o pantalla táctil) e iniciarEfectos (recibe cerrarCx para cerrar el cartelito de cancelar al mover el carrusel).
   Usa: js/estado.js (S). No importa ninguna vista (así no hay imports en círculo).
   Los listeners de mouse y dedo (pointerover, pointerout, pointerdown, pointerup, pointercancel) se registran al cargar este archivo.
   Lo usa: index.html (clics en las flechas del carrusel) y js/vistas/semana.js indirectamente (las clases .mq, .mi, .ev.car que dibuja). */
import { S } from './estado.js?v=1.3.0';

let cerrarCx=()=>{};
export const iniciarEfectos=o=>{if(o?.cerrarCx)cerrarCx=o.cerrarCx};
/* devuelve true una sola vez después de un deslizamiento (para ignorar el clic que lo sigue) */
export const swipeConsumido=()=>{if(carSwiped){carSwiped=false;return true}return false};

/* carrusel: pasar de tarjeta con las flechas o deslizando con el dedo */
export const MQ_NOHOVER=matchMedia('(hover: none)');let carSwiped=false;
export function carMove(car,d){
  if(!car)return;cerrarCx();
  const sl=[...car.querySelectorAll(':scope>.cs')],n=sl.length,cur=sl.findIndex(x=>!x.hidden),k=((cur+d)%n+n)%n;
  if(k===cur)return;mqStop(car);
  sl.forEach((x,i)=>x.hidden=i!==k);
  S.car[car.dataset.car]={id:sl[k].dataset.id,i:k};
  car.querySelector('.cnav .cc').textContent=`${k+1}/${n}`;
  car.querySelector('[data-cv="-1"]').setAttribute('aria-label',`Clase anterior (${k+1} de ${n})`);
  car.querySelector('[data-cv="1"]').setAttribute('aria-label',`Clase siguiente (${k+1} de ${n})`);
  const el=sl[k];
  if(MQ_RM.matches)el.animate([{opacity:0},{opacity:1}],{duration:120,easing:'ease-out'});
  else el.animate([{transform:`translateX(${d>0?24:-24}px)`,opacity:.3},{transform:'translateX(0)',opacity:1}],{duration:180,easing:'cubic-bezier(.2,.7,.2,1)'});
  if(car.matches(':hover'))mqStart(car);
}
let carT=null;
document.addEventListener('pointerdown',e=>{if(e.pointerType==='mouse')return;const car=e.target.closest?.('.ev.car');carT=car&&!e.target.closest('[data-cv],.cx')?{car,x:e.clientX,y:e.clientY}:null});
document.addEventListener('pointerup',e=>{if(!carT)return;const t=carT;carT=null;const dx=e.clientX-t.x,dy=e.clientY-t.y;
  if(Math.abs(dx)>40&&Math.abs(dx)>Math.abs(dy)){carMove(t.car,dx<0?1:-1);carSwiped=true;setTimeout(()=>{carSwiped=false},400)}});
document.addEventListener('pointercancel',()=>{carT=null});

/* marquesina: con el mouse sobre una tarjeta, se deslizan solo los renglones cortados con "…" */
const MQ_HOVER=matchMedia('(hover:hover) and (pointer:fine)'),MQ_RM=matchMedia('(prefers-reduced-motion: reduce)');
export function mqStart(ev){
  if(!MQ_HOVER.matches||MQ_RM.matches)return;
  ev.querySelectorAll('.cw,.cn').forEach(r=>{
    const q=r.querySelector('.mq'),m=r.querySelector('.mi');if(!q||!m)return;
    let over=m.scrollWidth-m.clientWidth;const nm=m.querySelector('.nm');if(nm)over+=nm.scrollWidth-nm.clientWidth;
    if(over<2)return;
    r.classList.add('run');
    const mx=m.offsetWidth-q.clientWidth+2;if(mx<3){r.classList.remove('run');return}
    const t=mx/40*1000,p0=600,p1=1000,back=Math.max(400,t/2),tot=p0+t+p1+back,X=`translateX(${-mx}px)`;
    m._mq=m.animate([{transform:'translateX(0)',offset:0},{transform:'translateX(0)',offset:p0/tot},{transform:X,offset:(p0+t)/tot},{transform:X,offset:(p0+t+p1)/tot},{transform:'translateX(0)',offset:1}],{duration:tot,iterations:Infinity,easing:'linear'});
  });
}
export function mqStop(ev){ev.querySelectorAll('.run').forEach(r=>{const m=r.querySelector('.mi');m?._mq?.cancel();if(m)m._mq=null;r.classList.remove('run')})}
document.addEventListener('pointerover',e=>{if(e.pointerType!=='mouse')return;const ev=e.target.closest?.('.ev');if(ev&&!ev.contains(e.relatedTarget))mqStart(ev)});
document.addEventListener('pointerout',e=>{const ev=e.target.closest?.('.ev');if(ev&&!ev.contains(e.relatedTarget))mqStop(ev)});
