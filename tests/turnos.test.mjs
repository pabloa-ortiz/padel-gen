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

/* 2.3.0: "Solo esta fecha" (moverSoloEstaFecha). Turno de los jueves con cuota congelada de diciembre */
const agendasDeMover = () => ({
  i1: {
    clases: { c: { dia: 3, hora: '10:00', sede: 's1', desde: '2026-12-03', cupo: 4, alumnos: ['a', 'b'] } },
    exc: { 'c|2026-12-17': { ausentes: ['a'], extra: ['z'], recup: ['a'], aviso: { a: 'tarde' } } },
    cobros: {
      '2026-12': {
        cuotas: { a: { clases: { c: { pp: 100, n: 2, fechas: ['2026-12-03', '2026-12-17', '2026-12-31'] } } } },
        adeudaClase: { b: { 'c|2026-12-17': true } }
      }
    }
  },
  i2: { clases: {}, exc: { 'x|2026-12-22': { ausentes: [], extra: ['a'], usaRecup: { a: 'i1|c|2026-12-17' } } } }
});
const mover = (agendas, idClase, fecha, fechaNueva, hora, idNuevo = 'm') => {
  const r = T.moverSoloEstaFecha({ agendas, instructor: 'i1', idClase, fecha, fechaNueva, hora, idNuevo });
  T.reapuntarRecuperaciones(agendas, r.origenes);
  return r;
};
let M = agendasDeMover();
mover(M, 'c', '2026-12-17', '2026-12-18', '15:30');
igual('mover: turno de un día', [M.i1.clases.m.dia, M.i1.clases.m.hora, M.i1.clases.m.desde, M.i1.clases.m.hasta], [
  4,
  '15:30',
  '2026-12-18',
  '2026-12-18'
]);
igual('mover: recuerda de dónde salió', M.i1.clases.m.movidaDe, 'c|2026-12-17');
igual('mover: la fecha vieja queda marcada', M.i1.exc['c|2026-12-17'], {
  cancelada: true,
  ausentes: [],
  extra: [],
  movidaA: 'm|2026-12-18'
});
igual('mover: faltas y esporádicos pasan', [M.i1.exc['m|2026-12-18'].ausentes, M.i1.exc['m|2026-12-18'].extra], [
  ['a'],
  ['z']
]);
igual('mover: la cuota pasa al turno nuevo con el mismo precio', M.i1.cobros['2026-12'].cuotas.a.clases, {
  c: { pp: 100, n: 2, fechas: ['2026-12-03', '2026-12-31'] },
  m: { pp: 100, n: 2, fechas: ['2026-12-18'] }
});
igual('mover: la marca Adeuda pasa', M.i1.cobros['2026-12'].adeudaClase.b, { 'm|2026-12-18': true });
igual('mover: el uso de la recuperación se reapunta', M.i2.exc['x|2026-12-22'].usaRecup.a, 'i1|m|2026-12-18');
igual('mover: el turno semanal no cambia', [M.i1.clases.c.dia, M.i1.clases.c.hora, M.i1.clases.c.hasta], [
  3,
  '10:00',
  undefined
]);
mover(M, 'm', '2026-12-18', '2026-12-19', '11:00', 'otro');
ok('mover de nuevo: no se encadena', !M.i1.clases.otro && M.i1.clases.m.desde === '2026-12-19');
igual('mover de nuevo: la original apunta a la fecha nueva', M.i1.exc['c|2026-12-17'].movidaA, 'm|2026-12-19');
mover(M, 'm', '2026-12-19', '2026-12-17', '10:00', 'otro');
ok('volver a su lugar: se deshace', !M.i1.clases.m && !M.i1.exc['c|2026-12-17'].movidaA);
const antes = agendasDeMover();
igual('volver a su lugar: cuotas como antes', M.i1.cobros, antes.i1.cobros);
igual('volver a su lugar: la fecha como antes', M.i1.exc, antes.i1.exc);
igual('volver a su lugar: el uso también', M.i2.exc, antes.i2.exc);
M = agendasDeMover();
const otroMes = mover(M, 'c', '2026-12-31', '2027-01-02', '10:00');
igual('a otro mes: la fecha sigue paga en el turno', M.i1.cobros['2026-12'].cuotas.a.clases.c.fechas.length, 3);
igual('a otro mes: da recuperación', M.i1.exc['c|2026-12-31'].recup, ['a']);
igual('a otro mes: queda marcada como movida', M.i1.exc['c|2026-12-31'].movidaA, 'm|2027-01-02');
igual('a otro mes: compensados', otroMes.compensados, { '2027-01-02': ['a'] });
/* cambiar el horario semanal después de mover una fecha: la movida apunta a la clave nueva */
M = agendasDeMover();
mover(M, 'c', '2026-12-24', '2026-12-23', '10:00');
T.dividirTurno({
  agendas: M,
  instViejo: 'i1',
  instNuevo: 'i1',
  idViejo: 'c',
  idNuevo: 'n',
  fecha: '2026-12-17',
  dia: 2,
  fijos: ['a', 'b'],
  dividir: true
});
igual('dividir con una movida: se reapunta movidaDe', M.i1.clases.m.movidaDe, 'n|2026-12-23');
igual('dividir con una movida: la semana movida sigue sin verse', M.i1.exc['n|2026-12-23'].movidaA, 'm|2026-12-23');

/* ---------- pasar un alumno (2.3.0) ---------- */
const dos = () => ({
  i1: {
    clases: {
      o: { dia: 2, desde: '2026-12-02', hora: '09:00', sede: 's1', cupo: 4, alumnos: ['a', 'b'] },
      d: { dia: 3, desde: '2026-12-03', hora: '10:00', sede: 's1', cupo: 4, alumnos: ['c'] }
    },
    exc: {},
    cobros: {
      '2026-12': {
        cuotas: {
          a: { desde: '2026-12-01', desc: 10, clases: { o: { pp: 100, n: 2, fechas: ['2026-12-09', '2026-12-16', '2026-12-23', '2026-12-30'] } } },
          b: { desde: '2026-12-01', desc: 0, clases: { o: { pp: 100, n: 2, fechas: ['2026-12-23', '2026-12-30'] } } }
        }
      }
    }
  }
});
const total$ = (g, al) =>
  Object.values(g.i1.cobros['2026-12'].cuotas[al].clases).reduce((t, x) => t + x.pp * x.fechas.length, 0);
let P = dos();
const O = 'i1|o|2026-12-23',
  D = 'i1|d|2026-12-24';
T.pasarUnaVez({ agendas: P, origen: O, destino: D, idAlumno: 'a', ganaRecup: true });
igual('solo esta vez: queda ausente y marcado "pasó"', [P.i1.exc['o|2026-12-23'].ausentes, P.i1.exc['o|2026-12-23'].pasaA], [['a'], { a: D }]);
igual('solo esta vez: la recuperación se gana en el origen y se usa en el destino', [P.i1.exc['o|2026-12-23'].recup, P.i1.exc['d|2026-12-24'].usaRecup], [['a'], { a: O }]);
igual('solo esta vez: va como esporádico y la cuota no se toca', [P.i1.exc['d|2026-12-24'].extra, total$(P, 'a')], [['a'], 400]);
T.pasarUnaVez({ agendas: P, origen: D, destino: 'i1|d|2026-12-31', idAlumno: 'a', ganaRecup: false });
igual('pasarlo de nuevo: el origen apunta al destino nuevo y se lleva la recuperación', [P.i1.exc['o|2026-12-23'].pasaA.a, P.i1.exc['d|2026-12-24'], P.i1.exc['d|2026-12-31'].usaRecup], ['i1|d|2026-12-31', undefined, { a: O }]);
T.pasarUnaVez({ agendas: P, origen: 'i1|d|2026-12-31', destino: O, idAlumno: 'a', ganaRecup: false });
igual('volver a su clase deja todo como estaba', P.i1.exc, {});
P = dos();
P.i1.exc['o|2026-12-23'] = { ausentes: [], extra: ['z'], cancelada: false };
P.i1.cobros['2026-12'].adeudaClase = { z: { 'o|2026-12-23': true } };
T.pasarUnaVez({ agendas: P, origen: O, destino: D, idAlumno: 'z', ganaRecup: false });
igual('un esporádico sale del origen y entra al destino con su "Adeuda"', [P.i1.exc['o|2026-12-23'], P.i1.exc['d|2026-12-24'].extra, P.i1.cobros['2026-12'].adeudaClase.z], [undefined, ['z'], { 'd|2026-12-24': true }]);
P = dos();
const rs = T.pasarParaSiempre({ agendas: P, origen: O, destino: D, idAlumno: 'a', idNuevoOrigen: 'o2', idNuevoDestino: 'd2' });
igual('para siempre: deja de ser fijo en el origen y lo es en el destino', [P.i1.clases[rs.idOrigen].alumnos, P.i1.clases[rs.idDestino].alumnos], [['b'], ['c', 'a']]);
igual('para siempre: las semanas pasadas quedan como estaban', [P.i1.clases.o.alumnos, P.i1.clases.o.hasta, P.i1.clases.d.hasta], [['a', 'b'], '2026-12-20', '2026-12-20']);
igual('para siempre: el total de su cuota no cambia', total$(P, 'a'), 400);
igual('para siempre: las fechas pagas pasan corridas al turno nuevo', P.i1.cobros['2026-12'].cuotas.a.clases.d2, { pp: 100, n: 2, fechas: ['2026-12-24', '2026-12-31'] });
igual('para siempre: la cuota del otro sigue en el turno nuevo del origen, igual', [P.i1.cobros['2026-12'].cuotas.b.clases[rs.idOrigen].fechas, total$(P, 'b')], [['2026-12-23', '2026-12-30'], 200]);
P = dos();
const rm = T.pasarParaSiempre({ agendas: P, origen: O, destino: 'i1|d|2026-12-31', idAlumno: 'a', idNuevoOrigen: 'o2', idNuevoDestino: 'd2' });
igual('para siempre: la paga que caería en enero queda como recuperación', [P.i1.cobros['2026-12'].cuotas.a.clases.d2.fechas, P.i1.cobros['2026-12'].cuotas.a.clases[rm.idOrigen].fechas, P.i1.exc[rm.idOrigen + '|2026-12-30'].recup], [['2026-12-31'], ['2026-12-30'], ['a']]);
igual('para siempre: tampoco ahí cambia el total', total$(P, 'a'), 400);

console.log(`\n${total - fallos}/${total} OK`);
process.exit(fallos ? 1 : 0);
