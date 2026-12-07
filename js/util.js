// js/util.js — herramientas chicas de fechas y textos, sin nada de Padel Gen adentro.
// Qué hace: DIAS_CORTOS/DIAS_LARGOS (nombres de días), conDosDigitos/formatearFecha/parsearFecha/sumarDias/diaDeSemana/lunesDe/fechaCorta/fechaLarga (fechas),
//   escaparHtml/normalizarTexto/opcionHtml/pluralizar/colorValido (textos y HTML), crearId/copiaProfunda (ids y copias), $ (querySelector).
// Qué usa: nada (no importa otros archivos).
// Quién lo usa: index.html (por ahora; más adelante casi todos los módulos).
// Son funciones "puras": con los mismos datos dan siempre el mismo resultado y no tocan el objeto estado.
// Cómo se importa: import { formatearFecha, parsearFecha, escaparHtml } from './js/util.js?v=1.3.0';

/* selector corto: $('#main') = document.querySelector('#main') */
export const $=s=>document.querySelector(s);
export const escaparHtml=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export const DIAS_CORTOS=['Lun','Mar','Mié','Jue','Vie','Sáb','Dom'];
export const DIAS_LARGOS=['Lunes','Martes','Miércoles','Jueves','Viernes','Sábado','Domingo'];
export const conDosDigitos=n=>String(n).padStart(2,'0');
export const formatearFecha=d=>d.getFullYear()+'-'+conDosDigitos(d.getMonth()+1)+'-'+conDosDigitos(d.getDate());
export const parsearFecha=s=>{const[a,b,c]=String(s).split('-').map(Number);return new Date(a,(b||1)-1,c||1)};
export const sumarDias=(d,n)=>{const x=new Date(d);x.setDate(x.getDate()+n);return x};
export const diaDeSemana=d=>(d.getDay()+6)%7;
export const lunesDe=d=>{const x=new Date(d.getFullYear(),d.getMonth(),d.getDate());return sumarDias(x,-diaDeSemana(x))};
export const crearId=p=>p+Date.now().toString(36)+Math.random().toString(36).slice(2,6);
export const copiaProfunda=o=>JSON.parse(JSON.stringify(o||{}));
export const fechaCorta=d=>d.toLocaleDateString('es-AR',{day:'numeric',month:'short'});
export const fechaLarga=s=>{const d=parsearFecha(s);return DIAS_LARGOS[diaDeSemana(d)].toLowerCase()+' '+d.getDate()+'/'+(d.getMonth()+1)};
export const colorValido=c=>/^#[0-9a-f]{6}$/i.test(c||'')?c:'#8a97a8';
export const opcionHtml=(v,l,sel)=>`<option value="${escaparHtml(v)}"${String(v)===String(sel)?' selected':''}>${escaparHtml(l)}</option>`;
export const pluralizar=(n,a,b)=>n+' '+(n===1?a:b);
export const normalizarTexto=s=>String(s||'').normalize('NFD').replace(/[̀-ͯ]/g,'').toLowerCase().replace(/\s+/g,' ').trim();
