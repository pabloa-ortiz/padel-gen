/* js/deshacer.js — Guardar un cambio hecho arrastrando y ofrecer "Deshacer" durante 6 segundos (2.3.0).
   Qué hace: guarda juntas todas las agendas que cambiaron (un solo lote) y muestra el cartel con el botón. "Deshacer"
   vuelve a escribir las agendas de antes SOLO si siguen iguales a lo que se acaba de guardar; si alguien cambió algo
   en el medio, no toca nada y avisa.
   Qué exporta: guardarConDeshacer(antes, despues, ids, texto, extra). `extra(lote)` anota lo que haya que escribir
   además (por ejemplo fichas nuevas).
   Usa: js/estado.js, js/firebase.js y js/comunes.js. Lo usan: js/mover-clase.js y js/pasar-alumno.js. */
import { estado } from './estado.js?v=2.3.0';
import { guardarLote, escribirAgenda } from './firebase.js?v=2.3.0';
import { mostrarAviso } from './comunes.js?v=2.3.0';

/* los campos de una agenda que escribe escribirAgenda */
const CAMPOS = ['clases', 'exc', 'cobros', 'pagoCanchas', 'pagoAyudante', 'pagoComision'];
/* texto comparable de cualquier valor: con las claves ordenadas y sin los objetos vacíos */
const comparable = valor =>
  Array.isArray(valor)
    ? '[' + valor.map(comparable).join() + ']'
    : valor && typeof valor === 'object'
      ? '{' +
        Object.keys(valor)
          .filter(clave => valor[clave] !== undefined)
          .sort()
          .map(clave => JSON.stringify(clave) + ':' + comparable(valor[clave]))
          .join() +
        '}'
      : JSON.stringify(valor);
/* lo que importa de una agenda para saber si cambió */
const huella = agenda => comparable(CAMPOS.map(campo => agenda?.[campo] || {}));

/* guarda las agendas `ids` como quedaron en `despues` y ofrece volver a las de `antes` */
export async function guardarConDeshacer(antes, despues, ids, texto, extra) {
  const lista = [...ids],
    guardadas = Object.fromEntries(lista.map(id => [id, huella(despues[id])]));
  await guardarLote(lote => {
    extra?.(lote);
    for (const id of lista) escribirAgenda(lote, id, despues[id]);
  });
  mostrarAviso(texto, 'Deshacer', () => {
    if (lista.some(id => huella(estado.agendas[id]) !== guardadas[id])) {
      mostrarAviso('Ya hubo otro cambio, no se puede deshacer');
      return;
    }
    guardarLote(lote => {
      for (const id of lista) escribirAgenda(lote, id, antes[id]);
    }, 'Listo, quedó como estaba').catch(() => {});
  });
}
