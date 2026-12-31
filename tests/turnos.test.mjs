/* Pruebas unitarias de js/turnos.js (2.1.1). Uso: node --no-warnings tests/turnos.test.mjs */
import { register } from 'node:module';
register(
  'data:text/javascript,' +
    encodeURIComponent(
      'export async function resolve(e,c,n){return n(e.split("?")[0],c)}'
    )
);
const T = await import('../js/turnos.js');
let total = 0,
  fallos = 0;
const ok = (nombre, condicion, dato) => {
  total++;
  if (!condicion) fallos++;
  console.log((condicion ? 'OK   ' : 'FAIL ') + nombre + (condicion ? '' : '  → ' + JSON.stringify(dato)));
};
const igual = (nombre, a, b) => ok(nombre, JSON.stringify(a) === JSON.stringify(b), a);

igual('corte de un jueves', T.corteDe('2026-12-17'), '2026-12-13');
igual('corte de un lunes', T.corteDe('2026-12-14'), '2026-12-13');
igual('corte de un domingo', T.corteDe('2026-12-13'), '2026-12-06');
igual('misma semana, otro día', T.enElDia('2026-12-31', 4), '2027-01-01');
const base = { dia: 3, desde: '2026-12-10', hora: '10:00', sede: 's1', alumnos: ['a', 'b'] };
ok('tiene fechas antes', T.tieneFechasAntes(base, '2026-12-13'));
ok('primera fecha: no tiene', !T.tieneFechasAntes(base, '2026-12-06'));
ok('desde un lunes, todavía sin jueves', !T.tieneFechasAntes({ ...base, desde: '2026-12-07' }, '2026-12-09'));
ok('terminado antes de empezar', !T.tieneFechasAntes({ ...base, hasta: '2026-12-09' }, '2026-12-13'));
const nuevo = { dia: 3, hora: '10:00', sede: 's1', fijos: ['b', 'a'] };
ok('nada cambió', !T.cambiaElTurno(base, nuevo, false));
for (const [nombre, cambio] of [
  ['día', { dia: 4 }],
  ['hora', { hora: '11:00' }],
  ['sede', { sede: 's2' }],
  ['fijos', { fijos: ['a'] }]
])
  ok('cambia ' + nombre, T.cambiaElTurno(base, { ...nuevo, ...cambio }, false));
ok('cambia instructor', T.cambiaElTurno(base, nuevo, true));

const agendas = () => ({
  i1: {
    clases: { c: { ...base, desde: '2026-12-03', alumnos: ['a', 'b'] } },
    exc: {
      'c|2026-12-10': { ausentes: ['a'], extra: [] },
      'c|2026-12-31': {
        ausentes: ['a', 'b'],
        extra: ['r'],
        reemp: { r: 'b' },
        recup: ['a', 'b'],
        aviso: { b: 'tarde' },
        faltaExtra: { r: 'ok' }
      }
    },
    cobros: {
      '2026-12': {
        cuotas: { a: { desc: 10, clases: { c: { pp: 100, n: 2, fechas: ['2026-12-03', '2026-12-31'] } } } },
        adeudaClase: { a: { 'c|2026-12-31': true, 'c|2026-12-10': true } }
      }
    }
  },
  i2: { clases: {}, exc: { 'x|2026-12-22': { ausentes: [], extra: ['a'], usaRecup: { a: 'i1|c|2026-12-31' } } } }
});
/* jueves → miércoles, a las 11, se va b */
let A = agendas(),
  r = T.dividirTurno({
    agendas: A,
    instViejo: 'i1',
    instNuevo: 'i1',
    idViejo: 'c',
    idNuevo: 'n',
    fecha: '2026-12-16',
    dia: 2,
    fijos: ['a'],
    dividir: true
  });
igual('el viejo termina en el corte', A.i1.clases.c.hasta, '2026-12-13');
igual('lo pasado queda', Object.keys(A.i1.exc).sort(), ['c|2026-12-10', 'n|2026-12-30']);
igual('sin las faltas de quien se fue', A.i1.exc['n|2026-12-30'], {
  ausentes: ['a'],
  extra: [],
  recup: ['a']
});
igual('la cuota se muda con el mismo precio', A.i1.cobros['2026-12'].cuotas.a.clases, {
  c: { pp: 100, n: 2, fechas: ['2026-12-03'] },
  n: { pp: 100, n: 2, fechas: ['2026-12-30'] }
});
igual('la marca Adeuda se muda', A.i1.cobros['2026-12'].adeudaClase.a, { 'c|2026-12-10': true, 'n|2026-12-30': true });
igual('el uso de otro instructor se reapunta', [...T.reapuntarRecuperaciones(A, r.origenes)], ['i2']);
igual('origen nuevo', A.i2.exc['x|2026-12-22'].usaRecup.a, 'i1|n|2026-12-30');

/* jueves 31-12 → viernes 1-1: la fecha paga queda y da una recuperación */
A = agendas();
r = T.dividirTurno({
  agendas: A,
  instViejo: 'i1',
  instNuevo: 'i1',
  idViejo: 'c',
  idNuevo: 'n',
  fecha: '2026-12-18',
  dia: 4,
  fijos: ['a', 'b'],
  dividir: true
});
T.reapuntarRecuperaciones(A, r.origenes);
igual('cruce de mes: la fecha paga queda en el viejo', A.i1.cobros['2026-12'].cuotas.a.clases.c.fechas, [
  '2026-12-03',
  '2026-12-31'
]);
igual('con recuperación', A.i1.exc['c|2026-12-31'], { cancelada: true, ausentes: [], extra: [], recup: ['a'] });
igual('no la gana dos veces', A.i1.exc['n|2027-01-01'].recup, ['b']);
igual('el uso sigue apuntando a la paga', A.i2.exc['x|2026-12-22'].usaRecup.a, 'i1|c|2026-12-31');

console.log(`\n${total - fallos}/${total} OK`);
process.exit(fallos ? 1 : 0);
