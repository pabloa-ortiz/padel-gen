// js/util.js — herramientas chicas de fechas y textos, sin nada de Padel Gen adentro.
// Qué hace: DN/DL (nombres de días), pad/ymd/pd/add/wd/monday/fmtD/fmtLong (fechas),
//   esc/norm/opt/pl/okColor (textos y HTML), gid/clone (ids y copias), $ (querySelector).
// Qué usa: nada (no importa otros archivos).
// Quién lo usa: index.html (por ahora; más adelante casi todos los módulos).
// Son funciones "puras": con los mismos datos dan siempre el mismo resultado y no tocan el estado S.
// Cómo se importa: import { ymd, pd, esc } from './js/util.js?v=1.3.0';

/* selector corto: $('#main') = document.querySelector('#main') */
export const $=s=>document.querySelector(s);
export const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export const DN=['Lun','Mar','Mié','Jue','Vie','Sáb','Dom'];
export const DL=['Lunes','Martes','Miércoles','Jueves','Viernes','Sábado','Domingo'];
export const pad=n=>String(n).padStart(2,'0');
export const ymd=d=>d.getFullYear()+'-'+pad(d.getMonth()+1)+'-'+pad(d.getDate());
export const pd=s=>{const[a,b,c]=String(s).split('-').map(Number);return new Date(a,(b||1)-1,c||1)};
export const add=(d,n)=>{const x=new Date(d);x.setDate(x.getDate()+n);return x};
export const wd=d=>(d.getDay()+6)%7;
export const monday=d=>{const x=new Date(d.getFullYear(),d.getMonth(),d.getDate());return add(x,-wd(x))};
export const gid=p=>p+Date.now().toString(36)+Math.random().toString(36).slice(2,6);
export const clone=o=>JSON.parse(JSON.stringify(o||{}));
export const fmtD=d=>d.toLocaleDateString('es-AR',{day:'numeric',month:'short'});
export const fmtLong=s=>{const d=pd(s);return DL[wd(d)].toLowerCase()+' '+d.getDate()+'/'+(d.getMonth()+1)};
export const okColor=c=>/^#[0-9a-f]{6}$/i.test(c||'')?c:'#8a97a8';
export const opt=(v,l,sel)=>`<option value="${esc(v)}"${String(v)===String(sel)?' selected':''}>${esc(l)}</option>`;
export const pl=(n,a,b)=>n+' '+(n===1?a:b);
export const norm=s=>String(s||'').normalize('NFD').replace(/[̀-ͯ]/g,'').toLowerCase().replace(/\s+/g,' ').trim();
