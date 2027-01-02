// tests/cobros.test.mjs — pruebas rápidas de js/cobros.js y de la falta de esporádicos, SIN navegador (solo Node).
// Uso:  node --no-warnings tests/cobros.test.mjs      (o:  npm run test:cobros)
// Cada chequeo imprime OK o FAIL; al final "N/M OK" y sale con código 1 si algo falla.
// Fechas de la prueba: diciembre 2026. Jueves = 3, 10, 17, 24 y 31 (5); martes = 1, 8, 15, 22 y 29 (5).
import { estado, CONFIG_POR_DEFECTO } from '../js/estado.js?v=2.3.0';
import * as R from '../js/reglas.js?v=2.3.0';
import * as C from '../js/cobros.js?v=2.3.0';
import * as T from '../js/turnos.js?v=2.3.0';

let n = 0, bien = 0;
const ok = (nombre, cond, dato) => { n++; if (cond) { bien++; console.log('OK   ' + nombre); } else console.log('FAIL ' + nombre + (dato !== undefined ? '  → ' + JSON.stringify(dato) : '')); };
const igual = (nombre, real, esperado) => ok(nombre, JSON.stringify(real) === JSON.stringify(esperado), { real, esperado });

/* precios: sede s1 con dos tramos (07–15 y 15–23); descuentos 10 / 15 / 20 % */
const PRECIOS = [{ desde: '2026-12', desc: [10, 15, 20], sedes: { s1: [
  { desde: '07:00', hasta: '15:00', p: [20000, 15000, 12000, 10000] },
  { desde: '15:00', hasta: '23:00', p: [22000, 16000, 13000, 11000] }] } }];
const MIEMBRO = { membresias: [{ desde: '2026-11-01', hasta: '' }] };
/* c1: jueves 18:00 con a-1 y a-3 (2 fijos → $16.000 por persona) · c2: martes 10:00 con a-1 (1 fijo → $20.000) */
const clasesBase = () => ({
  c1: { dia: 3, desde: '2026-11-30', hora: '18:00', sede: 's1', cupo: 4, alumnos: ['a-1', 'a-3'] },
  c2: { dia: 1, desde: '2026-11-30', hora: '10:00', sede: 's1', cupo: 4, alumnos: ['a-1'] }
});
const armar = ({ clases = clasesBase(), exc = {}, cobros, extra = {}, alumnos } = {}) => {
  Object.assign(estado, {
    config: { ...CONFIG_POR_DEFECTO, precios: PRECIOS, sedes: [{ id: 's1', nombre: 'Sede 1', n: 6 }] },
    alumnos: alumnos || { 'a-1': MIEMBRO, 'a-2': MIEMBRO, 'a-3': { membresias: [] }, 'a-4': { membresias: [] }, 'a-5': { membresias: [] } },
    alumnosPublicos: {}, vistaPublica: false, rol: 'admin', correoEsEditor: true,
    agendas: { i1: { clases, exc, cobros: cobros || {}, _pub: false }, ...extra }
  });
};
const ocurrencia = fecha => R.clasesDelDia(fecha).find(o => o.idClase === 'c1');

/* ---------- clasesDelDia con faltaExtra ---------- */
armar({ exc: { 'c1|2026-12-03': { extra: ['a-4', 'a-5'], faltaExtra: { 'a-5': 'tarde' } } } });
let o = ocurrencia('2026-12-03');
igual('clasesDelDia: el esporádico que falta sale de los que van (esporadicos, alumnosQueVan, cantidad)', [o.esporadicos, o.alumnosQueVan, o.cantidad, o.cantidadEsporadicos], [['a-4'], ['a-1', 'a-3', 'a-4'], 3, 1]);
igual('clasesDelDia: faltaExtra y ausentesExtra', [o.faltaExtra, o.ausentesExtra], [{ 'a-5': 'tarde' }, ['a-5']]);
ok('faltaDeAlumno: vale para fijos ausentes y para esporádicos con falta', R.faltaDeAlumno(o, 'a-5') && !R.faltaDeAlumno(o, 'a-4') && !R.faltaDeAlumno(o, 'a-1'));
armar({ exc: { 'c1|2026-12-03': { ausentes: ['a-3'], extra: ['a-4'], reemp: { 'a-4': 'a-3' }, faltaExtra: { 'a-4': 'ok' } } } });
o = ocurrencia('2026-12-03');
igual('clasesDelDia: un reemplazo que falta sale de reemplazos y de esporádicos (el lugar queda libre)', [o.reemplazos, o.esporadicos, o.cantidad, o.ausentes], [[], [], 1, ['a-3']]);
armar({});
o = ocurrencia('2026-12-03');
igual('clasesDelDia: sin faltas de esporádicos los campos nuevos están vacíos', [o.faltaExtra, o.ausentesExtra], [{}, []]);
estado.vistaPublica = true;
estado.agendas = { i1: { _pub: true, clases: { c1: { dia: 3, desde: '2026-11-30', hora: '18:00', sede: 's1', n: 2, ids: ['a-1', 'a-3'] } }, exc: { 'c1|2026-12-03': { n: 2, aus: [], extra: ['a-4'], rep: [], ae: ['a-5'] } } } };
o = ocurrencia('2026-12-03');
igual('clasesDelDia (vista alumno): ae = quiénes avisaron; faltaExtra vacío (el tipo es privado)', [o.ausentesExtra, o.faltaExtra, o.esporadicos], [['a-5'], {}, ['a-4']]);
ok('faltaDeAlumno (vista alumno): usa ae', R.faltaDeAlumno(o, 'a-5') && !R.faltaDeAlumno(o, 'a-4'));

/* ---------- cantidadDelDia ---------- */
const cant = (exc, fecha = '2026-12-03') => { armar({ exc: { ['c1|' + fecha]: exc } }); return C.cantidadDelDia(ocurrencia(fecha)); };
igual('cantidadDelDia: sin excepción, los 2 fijos presentes', cant({}), 2);
igual('cantidadDelDia: un fijo ausente a TIEMPO sin reemplazo no cuenta', cant({ ausentes: ['a-3'] }), 1);
igual('cantidadDelDia: ausente a tiempo CON reemplazo (que vino) → cuenta el lugar', cant({ ausentes: ['a-3'], extra: ['a-4'], reemp: { 'a-4': 'a-3' } }), 2);
igual('cantidadDelDia: ausente TARDE con reemplazo → cuenta 1, no 2', cant({ ausentes: ['a-3'], aviso: { 'a-3': 'tarde' }, extra: ['a-4'], reemp: { 'a-4': 'a-3' } }), 2);
igual('cantidadDelDia: ausente SIN AVISO sin reemplazo → sigue contando', cant({ ausentes: ['a-3'], aviso: { 'a-3': 'sin' } }), 2);
igual('cantidadDelDia: reemplazo que faltó a tiempo → el lugar no cuenta', cant({ ausentes: ['a-3'], extra: ['a-4'], reemp: { 'a-4': 'a-3' }, faltaExtra: { 'a-4': 'ok' } }), 1);
igual('cantidadDelDia: reemplazo que faltó tarde → el lugar cuenta', cant({ ausentes: ['a-3'], extra: ['a-4'], reemp: { 'a-4': 'a-3' }, faltaExtra: { 'a-4': 'tarde' } }), 2);
igual('cantidadDelDia: esporádico presente suma', cant({ extra: ['a-4'] }), 3);
igual('cantidadDelDia: esporádico con falta a tiempo no suma', cant({ extra: ['a-4'], faltaExtra: { 'a-4': 'ok' } }), 2);
igual('cantidadDelDia: esporádico con falta tarde sí suma', cant({ extra: ['a-4'], faltaExtra: { 'a-4': 'tarde' } }), 3);
igual('cantidadDelDia: esporádico con falta sin aviso sí suma', cant({ extra: ['a-4'], faltaExtra: { 'a-4': 'sin' } }), 3);
igual('cantidadDelDia: nunca pasa de 4', cant({ extra: ['a-4', 'a-5', 'a-6'] }), 4);
igual('cantidadDelDia: una clase sin nadie (todos ausentes a tiempo) = 0', cant({ ausentes: ['a-1', 'a-3'] }), 0);
igual('cantidadDelDia: ausente que ya no es fijo del turno (dato viejo) no cuenta', cant({ ausentes: ['a-9'] }), 2);

/* ---------- congelarCuota e importeDeCuota ---------- */
armar();
let cuota = C.congelarCuota('i1', 'a-1', '2026-12', '2026-12-02');
igual('congelarCuota: desde el 1, 2 turnos fijos → 15 % de descuento', [cuota.desde, cuota.desc, cuota.creada, Object.keys(cuota.clases)], ['2026-12-01', 15, '2026-12-02', ['c1', 'c2']]);
igual('congelarCuota: c1 = 5 jueves a $16.000 (2 fijos, tramo de las 18:00)', cuota.clases.c1, { pp: 16000, n: 2, fechas: ['2026-12-03', '2026-12-10', '2026-12-17', '2026-12-24', '2026-12-31'] });
igual('congelarCuota: c2 = 5 martes a $20.000 (1 fijo, tramo de las 10:00)', [cuota.clases.c2.pp, cuota.clases.c2.n, cuota.clases.c2.fechas.length], [20000, 1, 5]);
let importe = C.importeDeCuota(cuota);
igual('importeDeCuota: (5×16.000 + 5×20.000) × 0,85 = $153.000', [importe.total, importe.bruto, importe.clases, importe.sinPrecio], [153000, 180000, 10, 0]);
armar({ alumnos: { 'a-1': { membresias: [{ desde: '2026-12-10', hasta: '' }] } } });
cuota = C.congelarCuota('i1', 'a-1', '2026-12', '2026-12-10');
igual('congelarCuota: alta el 10 (último día con descuento) → "desde" es el 10 y solo cubre desde esa fecha', [cuota.desde, cuota.clases.c1.fechas, cuota.clases.c2.fechas], ['2026-12-10', ['2026-12-10', '2026-12-17', '2026-12-24', '2026-12-31'], ['2026-12-15', '2026-12-22', '2026-12-29']]);
armar({ alumnos: { 'a-1': { membresias: [{ desde: '2026-12-11', hasta: '' }] } } });
igual('congelarCuota: alta el 11 → ese mes no tiene cuota (paga por clase); la membresía arranca el mes siguiente', [C.congelarCuota('i1', 'a-1', '2026-12', '2026-12-15'), C.congelarCuota('i1', 'a-1', '2027-01', '2027-01-02')?.desde], [null, '2027-01-01']);
igual('cuotasPendientesDeCongelar: el alta del 11 no congela cuota ese mes', C.cuotasPendientesDeCongelar('2026-12', '2026-12-15', ['i1']), []);
{
  const filasAlta = C.cobrosDelMes('2026-12', 'i1', '2026-12-15'), a1 = filasAlta.find(f => f.idAlumno === 'a-1');
  igual('cobrosDelMes: el alta del 11 paga por clase ese mes (sin cuota, 10 clases) y ve "Resto del mes sin descuento"', [a1.esMiembro, a1.cuota, a1.lineas.length, [...new Set(a1.lineas.map(l => l.concepto))], a1.alternativas.restoSinDescuento.clases], [false, null, 10, ['Por clase'], 6]);
}
armar({ alumnos: { 'a-1': { membresias: [{ desde: '2026-12-10', hasta: '' }] } } });
igual('congelarCuota: se puede conservar el "desde" (recalcular)', C.congelarCuota('i1', 'a-1', '2026-12', '2026-12-20', '2026-12-22').clases.c2.fechas, ['2026-12-22', '2026-12-29']);
armar({ exc: { 'c1|2026-12-10': { cancelada: true, ausentes: [], extra: [] } } });
cuota = C.congelarCuota('i1', 'a-1', '2026-12', '2026-12-02');
igual('congelarCuota: una fecha ya cancelada por la academia no entra', cuota.clases.c1.fechas, ['2026-12-03', '2026-12-17', '2026-12-24', '2026-12-31']);
armar({ clases: { ...clasesBase(), c1: { ...clasesBase().c1, hasta: '2026-12-20' } } });
cuota = C.congelarCuota('i1', 'a-1', '2026-12', '2026-12-02');
igual('congelarCuota: un turno que termina el 20 solo cubre hasta esa fecha', cuota.clases.c1.fechas, ['2026-12-03', '2026-12-10', '2026-12-17']);
armar({ extra: { i2: { clases: { d1: { dia: 2, desde: '2026-11-30', hora: '09:00', sede: 's1', alumnos: ['a-1'] } }, exc: {}, cobros: {} } } });
cuota = C.congelarCuota('i1', 'a-1', '2026-12', '2026-12-02');
igual('congelarCuota: el descuento cuenta los turnos de TODOS los instructores (3 → 20 %)', cuota.desc, 20);
igual('congelarCuota: pero la cuota con i1 solo trae los turnos de i1', Object.keys(cuota.clases), ['c1', 'c2']);
armar({ clases: { ...clasesBase(), c3: { dia: 2, desde: '2026-11-30', hora: '06:00', sede: 's1', alumnos: ['a-1'] } } });
cuota = C.congelarCuota('i1', 'a-1', '2026-12', '2026-12-02');
importe = C.importeDeCuota(cuota);
igual('congelarCuota: turno sin precio → pp null y no suma (⚠ sinPrecio 1)', [cuota.clases.c3.pp, importe.sinPrecio, importe.total], [null, 1, 144000]);
armar();
igual('congelarCuota: alumno sin membresía = null', C.congelarCuota('i1', 'a-3', '2026-12', '2026-12-02'), null);
igual('congelarCuota: miembro sin turnos fijos con ese instructor = null', C.congelarCuota('i1', 'a-2', '2026-12', '2026-12-02'), null);
igual('congelarCuota: instructor que no existe = null', C.congelarCuota('iX', 'a-1', '2026-12', '2026-12-02'), null);
igual('importeDeCuota: redondea al peso en el total (10.001 × 0,85 = 8.500,85 → 8.501)', C.importeDeCuota({ desc: 15, clases: { c1: { pp: 10001, n: 1, fechas: ['2026-12-03'] } } }).total, 8501);
igual('importeDeCuota: sin cuota = todo en cero', C.importeDeCuota(null), { total: 0, exacto: 0, bruto: 0, clases: 0, sinPrecio: 0 });
igual('mesYaEmpezo: el mes en curso y los pasados sí, el futuro no', [C.mesYaEmpezo('2026-12', '2026-12-01'), C.mesYaEmpezo('2026-11', '2026-12-01'), C.mesYaEmpezo('2027-01', '2026-12-31')], [true, true, false]);

/* ---------- cuotasPendientesDeCongelar ---------- */
armar();
let pendientes = C.cuotasPendientesDeCongelar('2026-12', '2026-12-02', ['i1']);
igual('cuotasPendientesDeCongelar: el miembro con turnos fijos sin cuota', pendientes.map(p => [p.idInstructor, p.idAlumno]), [['i1', 'a-1']]);
igual('cuotasPendientesDeCongelar: un mes que todavía no empezó no congela nada', C.cuotasPendientesDeCongelar('2027-01', '2026-12-02', ['i1']), []);
armar({ cobros: { '2026-12': { creada: '2026-12-02', cuotas: { 'a-1': cuota } } } });
igual('cuotasPendientesDeCongelar: el que ya tiene cuota se saltea', C.cuotasPendientesDeCongelar('2026-12', '2026-12-05', ['i1']), []);
armar({ clases: { ...clasesBase(), c3: { dia: 2, desde: '2026-11-30', hora: '06:00', sede: 's1', alumnos: ['a-1'] } } });
igual('cuotasPendientesDeCongelar: si algún turno no tiene precio, no se congela (queda estimada)', C.cuotasPendientesDeCongelar('2026-12', '2026-12-02', ['i1']), []);

/* ---------- cobrosDelMes ---------- */
const fila = (filas, id) => filas.find(f => f.idAlumno === id);
armar();
let filas = C.cobrosDelMes('2026-12', 'i1', '2026-12-10');
let ana = fila(filas, 'a-1'), luis = fila(filas, 'a-3');
ok('cobrosDelMes: el miembro con cuota estimada (todavía sin congelar)', ana.esMiembro && ana.cuota.estimada && ana.cuota.total === 153000, ana.cuota);
igual('cobrosDelMes: el miembro paga solo la cuota ($153.000) y sus clases dicen "En la cuota" con $0', [ana.total, ana.clasesSueltas, ana.faltas, [...new Set(ana.lineas.map(l => l.concepto))]], [153000, 0, 0, ['En la cuota']]);
igual('cobrosDelMes: el que paga por clase tiene 5 jueves a $16.000 (van 2 cada día)', [luis.esMiembro, luis.lineas.length, luis.total, luis.clasesSueltas, luis.faltas], [false, 5, 80000, 80000, 0]);
igual('cobrosDelMes: a la fecha cuenta solo hasta hoy (3 y 10 = 2 clases) y las futuras son "a venir"', [luis.aLaFecha, luis.lineas.filter(l => l.aVenir).length], [32000, 3]);
igual('cobrosDelMes: a la fecha del miembro = su cuota entera', ana.aLaFecha, 153000);
ok('cobrosDelMes: cada línea trae fecha, hora, cantidad, precio por persona, factor e importe', luis.lineas[0].fecha === '2026-12-03' && luis.lineas[0].cantidad === 2 && luis.lineas[0].porPersona === 16000 && luis.lineas[0].factor === 1 && luis.lineas[0].importe === 16000, luis.lineas[0]);
/* faltas de un fijo que paga por clase */
armar({ exc: {
  'c1|2026-12-03': { ausentes: ['a-3'] },
  'c1|2026-12-10': { ausentes: ['a-3'], aviso: { 'a-3': 'tarde' } },
  'c1|2026-12-17': { ausentes: ['a-3'], aviso: { 'a-3': 'sin' } } } });
filas = C.cobrosDelMes('2026-12', 'i1', '2026-12-10');
luis = fila(filas, 'a-3');
const porFecha = (f, fecha) => f.lineas.find(l => l.fecha === fecha);
igual('cobrosDelMes: falta a tiempo de quien paga por clase = $0 (cantidad del día: 1)', [porFecha(luis, '2026-12-03').importe, porFecha(luis, '2026-12-03').cantidad, porFecha(luis, '2026-12-03').concepto], [0, 1, 'Falta a tiempo']);
igual('cobrosDelMes: falta tarde = 50 % ($22.000 × ... van 2 → $16.000 × 50 % = $8.000)', [porFecha(luis, '2026-12-10').importe, porFecha(luis, '2026-12-10').factor], [8000, 0.5]);
igual('cobrosDelMes: falta sin aviso = 100 %', [porFecha(luis, '2026-12-17').importe, porFecha(luis, '2026-12-17').factor], [16000, 1]);
igual('cobrosDelMes: las faltas tarde / sin aviso van a la columna Faltas; las clases presentes a Clases sueltas', [luis.faltas, luis.clasesSueltas, luis.total], [24000, 32000, 56000]);
/* miembro que falta: sigue pagando la cuota */
armar({ exc: { 'c1|2026-12-03': { ausentes: ['a-1'], aviso: { 'a-1': 'sin' } } } });
ana = fila(C.cobrosDelMes('2026-12', 'i1', '2026-12-10'), 'a-1');
igual('cobrosDelMes: un miembro que falta (aun sin aviso) no paga de más: la clase sigue "En la cuota"', [ana.total, porFecha(ana, '2026-12-03').concepto, porFecha(ana, '2026-12-03').importe], [153000, 'En la cuota', 0]);
/* esporádicos y reemplazos */
armar({ exc: { 'c1|2026-12-10': { extra: ['a-4'] } } });
filas = C.cobrosDelMes('2026-12', 'i1', '2026-12-10');
let zoe = fila(filas, 'a-4');
igual('cobrosDelMes: el esporádico paga el precio de la clase con la cantidad del día (van 3 → $13.000)', [zoe.lineas.length, zoe.lineas[0].concepto, zoe.lineas[0].cantidad, zoe.lineas[0].importe, zoe.total], [1, 'Esporádico', 3, 13000, 13000]);
igual('cobrosDelMes: ese día los otros también pagan con van 3 ($13.000)', porFecha(fila(filas, 'a-3'), '2026-12-10').importe, 13000);
armar({ alumnos: { 'a-1': MIEMBRO, 'a-3': { membresias: [] }, 'a-4': MIEMBRO }, exc: { 'c1|2026-12-10': { extra: ['a-4'] } } });
zoe = fila(C.cobrosDelMes('2026-12', 'i1', '2026-12-10'), 'a-4');
igual('cobrosDelMes: un MIEMBRO que va de esporádico paga clase suelta, sin descuento', [zoe.esMiembro, zoe.lineas[0].importe, zoe.total], [false, 13000, 13000]);
armar({ exc: { 'c1|2026-12-10': { ausentes: ['a-3'], aviso: { 'a-3': 'tarde' }, extra: ['a-4'], reemp: { 'a-4': 'a-3' } } } });
filas = C.cobrosDelMes('2026-12', 'i1', '2026-12-10');
zoe = fila(filas, 'a-4'); luis = fila(filas, 'a-3');
igual('cobrosDelMes: reemplazo de un ausente TARDE paga su clase normal; la cantidad cuenta al ausente (van 2 → $16.000)', [zoe.lineas[0].concepto, zoe.lineas[0].cantidad, zoe.lineas[0].importe], ['Reemplazo', 2, 16000]);
igual('cobrosDelMes: y el ausente tarde paga el 50 % con esa misma cantidad', [porFecha(luis, '2026-12-10').importe, porFecha(luis, '2026-12-10').cantidad], [8000, 2]);
armar({ exc: { 'c1|2026-12-10': { extra: ['a-4'], faltaExtra: { 'a-4': 'ok' } } } });
zoe = fila(C.cobrosDelMes('2026-12', 'i1', '2026-12-10'), 'a-4');
igual('cobrosDelMes: esporádico que faltó a tiempo = $0', [zoe.lineas[0].concepto, zoe.lineas[0].importe, zoe.total], ['Falta a tiempo', 0, 0]);
armar({ exc: { 'c1|2026-12-10': { extra: ['a-4'], faltaExtra: { 'a-4': 'tarde' } } } });
zoe = fila(C.cobrosDelMes('2026-12', 'i1', '2026-12-10'), 'a-4');
igual('cobrosDelMes: esporádico que faltó tarde = 50 % (van 3 → $13.000 × 50 % = $6.500)', [zoe.lineas[0].importe, zoe.faltas], [6500, 6500]);
armar({ exc: { 'c1|2026-12-10': { extra: ['a-4'], faltaExtra: { 'a-4': 'sin' } } } });
zoe = fila(C.cobrosDelMes('2026-12', 'i1', '2026-12-10'), 'a-4');
igual('cobrosDelMes: esporádico que faltó sin aviso = 100 %', zoe.lineas[0].importe, 13000);
/* recuperaciones usadas */
armar({ exc: { 'c1|2026-12-03': { recup: ['a-4'] }, 'c1|2026-12-10': { extra: ['a-4'], usaRecup: { 'a-4': 'i1|c1|2026-12-03' } } } });
zoe = fila(C.cobrosDelMes('2026-12', 'i1', '2026-12-10'), 'a-4');
ok('cobrosDelMes: usaRecup respaldada = "Usa recuperación" $0', zoe.lineas.length === 1 && zoe.lineas[0].concepto === 'Usa recuperación' && zoe.total === 0, zoe.lineas);
armar({ exc: { 'c1|2026-12-03': { recup: ['a-4'] }, 'c1|2026-12-10': { extra: ['a-4'], usaRecup: { 'a-4': 'i1|c1|2026-12-03' }, faltaExtra: { 'a-4': 'tarde' } } } });
zoe = fila(C.cobrosDelMes('2026-12', 'i1', '2026-12-10'), 'a-4');
ok('cobrosDelMes: con recuperación y falta tarde = "Perdió la recuperación" $0', zoe.lineas.length === 1 && zoe.lineas[0].concepto === 'Perdió la recuperación' && zoe.total === 0, zoe.lineas);
armar({ exc: { 'c1|2026-12-03': { ausentes: ['a-3'] }, 'c1|2026-12-10': { extra: ['a-4'], usaRecup: { 'a-4': 'i1|c1|2026-12-03' } } } });
zoe = fila(C.cobrosDelMes('2026-12', 'i1', '2026-12-10'), 'a-4');
igual('cobrosDelMes: usaRecup SIN respaldo (la falta ya no da recuperación) se cobra como esporádico', zoe.lineas[0].concepto, 'Esporádico');
/* cuota congelada: no se recalcula sola */
armar({ clases: { ...clasesBase() } });
const congelada = C.congelarCuota('i1', 'a-1', '2026-12', '2026-12-02');
armar({ clases: { ...clasesBase(), c1: { ...clasesBase().c1, alumnos: ['a-1', 'a-3', 'a-4'] } }, cobros: { '2026-12': { creada: '2026-12-02', cuotas: { 'a-1': congelada } } } });
ana = fila(C.cobrosDelMes('2026-12', 'i1', '2026-12-10'), 'a-1');
ok('cobrosDelMes: la cuota congelada NO cambia aunque cambie el grupo (sigue en $153.000, no estimada)', ana.cuota.total === 153000 && !ana.cuota.estimada && ana.cuota.creada === '2026-12-02', ana.cuota);
igual('congelarCuota: en vivo, el mismo grupo daría otra cuota ($140.250: c1 con 3 fijos), así que la congelada protege', C.importeDeCuota(C.congelarCuota('i1', 'a-1', '2026-12', '2026-12-10')).total, 140250);
/* turno nuevo de un miembro después de congelar = por clase, sin descuento */
armar({ clases: { ...clasesBase(), c3: { dia: 2, desde: '2026-12-09', hora: '10:00', sede: 's1', alumnos: ['a-1'] } },
  cobros: { '2026-12': { creada: '2026-12-02', cuotas: { 'a-1': congelada } } } });
ana = fila(C.cobrosDelMes('2026-12', 'i1', '2026-12-10'), 'a-1');
igual('cobrosDelMes: un turno fijo NUEVO de un miembro se cobra por clase ($20.000 × 4 miércoles desde el 9, sin descuento)', [ana.clasesSueltas, ana.lineas.filter(l => l.concepto === 'Por clase').length, ana.total], [80000, 4, 153000 + 80000]);
/* sin precio */
armar({ clases: { c1: { ...clasesBase().c1, hora: '06:00', alumnos: ['a-3'] } } });
luis = fila(C.cobrosDelMes('2026-12', 'i1', '2026-12-10'), 'a-3');
ok('cobrosDelMes: una clase sin precio queda "sin precio" y no suma', luis.total === 0 && luis.sinPrecio === 5 && luis.lineas.every(l => l.sinPrecio && l.importe === 0), [luis.total, luis.sinPrecio]);
/* vencida */
armar();
ok('cuota vencida: el 10 todavía no, el 11 sí (mes en curso)', fila(C.cobrosDelMes('2026-12', 'i1', '2026-12-10'), 'a-1').cuota.vencida === false && fila(C.cobrosDelMes('2026-12', 'i1', '2026-12-11'), 'a-1').cuota.vencida === true);
ok('cuota vencida: un mes que ya pasó o que no empezó no se marca', fila(C.cobrosDelMes('2026-12', 'i1', '2027-01-15'), 'a-1').cuota.vencida === false && fila(C.cobrosDelMes('2026-12', 'i1', '2026-11-20'), 'a-1').cuota.vencida === false);
/* mes futuro */
armar();
filas = C.cobrosDelMes('2026-12', 'i1', '2026-11-20');
ok('cobrosDelMes: mes futuro = todo estimado, sin alternativas', fila(filas, 'a-1').cuota.estimada && fila(filas, 'a-1').alternativas === null);
/* alternativas */
armar();
filas = C.cobrosDelMes('2026-12', 'i1', '2026-12-10');
igual('alternativas (miembro): resto del mes sin descuento = fechas de la cuota desde hoy a precio entero (4 jueves × 16.000 + 3 martes × 20.000)', fila(filas, 'a-1').alternativas.restoSinDescuento, { clases: 7, total: 124000, sinPrecio: 0 });
igual('alternativas: el precio por clase de cada turno fijo', fila(filas, 'a-1').alternativas.porClase.map(t => [t.idClase, t.porPersona]), [['c1', 16000], ['c2', 20000]]);
igual('alternativas (no miembro): resto del mes con sus turnos fijos (4 jueves × 16.000)', fila(filas, 'a-3').alternativas.restoSinDescuento, { clases: 4, total: 64000, sinPrecio: 0 });
/* nombres viejos sin ficha */
armar({ clases: { c1: { ...clasesBase().c1, alumnos: ['a-3', 'Pedro viejo'] } } });
filas = C.cobrosDelMes('2026-12', 'i1', '2026-12-10');
ok('cobrosDelMes: un nombre viejo sin ficha sale aparte con sinFicha', fila(filas, 'Pedro viejo').sinFicha === true && fila(filas, 'a-3').sinFicha === false);
/* una clase cancelada no se cobra */
armar({ clases: { c1: { ...clasesBase().c1, alumnos: ['a-3'] } }, exc: { 'c1|2026-12-10': { cancelada: true, ausentes: [], extra: [] } } });
luis = fila(C.cobrosDelMes('2026-12', 'i1', '2026-12-10'), 'a-3');
igual('cobrosDelMes: una fecha cancelada por la academia no se cobra', luis.lineas.map(l => l.fecha), ['2026-12-03', '2026-12-17', '2026-12-24', '2026-12-31']);
igual('cobrosDelMes: instructor inexistente = lista vacía', C.cobrosDelMes('2026-12', 'iX', '2026-12-10'), []);

/* ---------- cuotas y turnos: recuperaciones por cancelación y baja ---------- */
armar({ cobros: { '2026-12': { creada: '2026-12-02', cuotas: { 'a-1': congelada, 'a-2': { desde: '2026-12-01', desc: 10, creada: '2026-12-02', clases: { c1: { pp: 16000, n: 2, fechas: ['2026-12-17', '2026-12-24'] } } } } } } });
igual('alumnosConCuotaEn: quiénes tienen esa fecha en su cuota', [C.alumnosConCuotaEn('i1', 'c1', '2026-12-10'), C.alumnosConCuotaEn('i1', 'c1', '2026-12-17')], [['a-1'], ['a-1', 'a-2']]);
igual('alumnosConCuotaEn: fecha sin cuota, turno que no está o mes sin cobros = vacío', [C.alumnosConCuotaEn('i1', 'c1', '2026-12-09'), C.alumnosConCuotaEn('i1', 'c9', '2026-12-10'), C.alumnosConCuotaEn('i1', 'c1', '2027-01-07'), C.alumnosConCuotaEn('iX', 'c1', '2026-12-10')], [[], [], [], []]);
igual('fechasConCuotaDespuesDe: las fechas de la cuota posteriores al nuevo "hasta" y sus alumnos', C.fechasConCuotaDespuesDe('i1', 'c1', '2026-12-16'), { '2026-12-17': ['a-1', 'a-2'], '2026-12-24': ['a-1', 'a-2'], '2026-12-31': ['a-1'] });
igual('fechasConCuotaDespuesDe: sin fechas posteriores = vacío', C.fechasConCuotaDespuesDe('i1', 'c1', '2026-12-31'), {});
ok('tieneCuotasPorDar: sí mientras queden fechas desde hoy; no si ya pasaron todas', C.tieneCuotasPorDar('i1', 'c1', '2026-12-31') && !C.tieneCuotasPorDar('i1', 'c1', '2027-01-01') && !C.tieneCuotasPorDar('i1', 'c9', '2026-12-01') && !C.tieneCuotasPorDar('iX', 'c1', '2026-12-01'));
/* recuperacionesDe con una fecha cancelada por la academia (recup anotada) */
armar({ exc: { 'c1|2026-12-10': { cancelada: true, ausentes: [], extra: [], recup: ['a-1'] }, 'c2|2026-12-15': { extra: ['a-1'], usaRecup: { 'a-1': 'i1|c1|2026-12-10' } } } });
const info = R.recuperacionesDe('a-1', '2026-12-11');
igual('recuperacionesDe: la fecha cancelada por la academia da la recuperación y se puede usar (queda usada el 15/12)', [info.disponibles.length, info.usadas.map(u => [u.origen, u.usadaEn.fecha]), info.vencidas.length], [0, [['i1|c1|2026-12-10', '2026-12-15']], 0]);
armar({ exc: { 'c1|2026-12-10': { cancelada: true, ausentes: [], extra: [], recup: ['a-1'] } } });
igual('recuperacionesDe: vence a los 15 días de la fecha cancelada (10/12 → 25/12)', R.recuperacionesDe('a-1', '2026-12-11').disponibles.map(d => d.vence), ['2026-12-25']);

/* ---------- deudores (1.4.0 · C5) ---------- */
const hayError = (nombre, f) => { try { f(); ok(nombre, true); } catch (e) { ok(nombre, false, String(e)); } };
{
  const cuotaDic = () => { armar(); return C.congelarCuota('i1', 'a-1', '2026-12', '2026-12-02'); };
  const cobrosDic = extra => ({ '2026-12': { creada: '2026-12-02', cuotas: { 'a-1': cuotaDic() }, ...extra } });
  const de = (hoy, mes = '2026-12') => C.cobrosDelMes(mes, 'i1', hoy);
  /* 1. sin marca: todo pagado */
  armar({ cobros: cobrosDic({}) });
  let a1 = fila(de('2026-12-05'), 'a-1');
  igual('deudores: sin marca = pagado (adeuda false, debe 0, sin paso a por clase, sin deuda anterior)', [a1.adeuda, a1.debe, a1.pasoAPorClase, a1.deudaAnterior, a1.total], [false, 0, '', 0, 153000]);
  /* 2. adeuda antes del día 10: debe la cuota entera */
  armar({ cobros: cobrosDic({ adeuda: { 'a-1': true } }) });
  a1 = fila(de('2026-12-05'), 'a-1');
  igual('deudores: miembro que adeuda el día 5 debe la cuota entera ($153.000), todavía con descuento', [a1.adeuda, a1.debe, a1.pasoAPorClase, a1.total], [true, 153000, '', 153000]);
  a1 = fila(de('2026-12-10'), 'a-1');
  igual('deudores: el día 10 todavía no pasó a por clase', [a1.debe, a1.pasoAPorClase], [153000, '']);
  /* 3. adeuda el día 11: pasa a por clase (calculado) */
  a1 = fila(de('2026-12-11'), 'a-1');
  igual('deudores: el día 11 pasa a por clase: sin descuento, clases una por una (10 × precio) y debe hasta hoy', [a1.pasoAPorClase, a1.total, a1.clasesSueltas, a1.aLaFecha, a1.debe, a1.lineas.length], ['2026-12-11', 180000, 180000, 72000, 72000, 10]);
  igual('deudores: al pasar a por clase las líneas dicen "Por clase" (no "En la cuota")', [...new Set(a1.lineas.map(l => l.concepto))], ['Por clase']);
  igual('deudores: la cuota sigue en la fila solo para mostrarla (153.000), pero no suma', [a1.cuota.total, a1.esMiembro], [153000, true]);
  /* 4. porClase anotado y sin marca = pagado por clase */
  armar({ cobros: cobrosDic({ porClase: { 'a-1': '2026-12-11' } }) });
  a1 = fila(de('2026-12-20'), 'a-1');
  igual('deudores: porClase anotado y sin marca: "pagado por clase" (no debe, sigue por clase, no vuelve a la cuota)', [a1.adeuda, a1.debe, a1.pasoAPorClase, a1.total], [false, 0, '2026-12-11', 180000]);
  /* 5. volver a membresía = borrar porClase */
  armar({ cobros: cobrosDic({}) });
  a1 = fila(de('2026-12-20'), 'a-1');
  igual('deudores: "Volver a membresía" (sin porClase ni marca) vuelve a la cuota de $153.000', [a1.pasoAPorClase, a1.total], ['', 153000]);
  /* 6. faltas de quien pasó a por clase: 0 / 50 / 100 */
  armar({ exc: { 'c1|2026-12-03': { ausentes: ['a-1'] }, 'c1|2026-12-10': { ausentes: ['a-1'], aviso: { 'a-1': 'tarde' } }, 'c1|2026-12-17': { ausentes: ['a-1'], aviso: { 'a-1': 'sin' } } }, cobros: cobrosDic({ adeuda: { 'a-1': true } }) });
  a1 = fila(de('2026-12-20'), 'a-1');
  const lin = fecha => a1.lineas.find(l => l.fecha === fecha && l.idClase === 'c1');
  igual('deudores: por clase, la falta a tiempo vale 0, la tarde 50 % y la sin aviso 100 %', [lin('2026-12-03').importe, lin('2026-12-10').importe, lin('2026-12-17').importe], [0, 8000, 16000]);
  /* 7. mes pasado: debe el mes entero */
  armar({ cobros: cobrosDic({ adeuda: { 'a-1': true } }) });
  a1 = fila(de('2027-01-15'), 'a-1');
  igual('deudores: en un mes ya pasado el miembro que adeuda figura por clase y debe el mes entero', [a1.pasoAPorClase, a1.debe, a1.total], ['2026-12-11', 180000, 180000]);
  /* 8. el que paga por clase: crece clase a clase; al terminar el mes queda entero */
  armar({ cobros: { '2026-12': { adeuda: { 'a-3': true } } } });
  const l3 = hoy => fila(de(hoy), 'a-3');
  igual('deudores: quien paga por clase y adeuda: el día 10 debe 2 clases ($32.000), el 20 debe 3 ($48.000), en enero el mes entero ($80.000)', [l3('2026-12-10').debe, l3('2026-12-20').debe, l3('2027-01-05').debe], [32000, 48000, 80000]);
  igual('deudores: quien paga por clase nunca "pasa a por clase" (ya lo es)', [l3('2026-12-20').pasoAPorClase, l3('2026-12-20').esMiembro], ['', false]);
  armar();
igual('deudores: sin marca debe 0 aunque tenga clases', fila(C.cobrosDelMes('2026-12', 'i1', '2026-12-20'), 'a-3').debe, 0);
  /* 9. deuda anterior */
  armar({ cobros: { '2026-12': { adeuda: { 'a-3': true } }, '2027-01': { adeuda: { 'a-3': true } } } });
  const feb = fila(C.cobrosDelMes('2027-02', 'i1', '2027-02-12'), 'a-3');
  igual('deudores: deuda anterior = suma de los meses anteriores marcados (dic $80.000 + ene 4 jueves $64.000)', [feb.deudaAnterior, feb.debe, feb.adeuda], [144000, 0, false]);
  igual('deudores: deudaAnterior() da lo mismo y 0 para quien no debe', [C.deudaAnterior('i1', 'a-3', '2027-02', '2027-02-12'), C.deudaAnterior('i1', 'a-1', '2027-02', '2027-02-12')], [144000, 0]);
  igual('deudores: la deuda anterior de enero es solo diciembre; la de diciembre es 0', [C.deudaAnterior('i1', 'a-3', '2027-01', '2027-02-12'), C.deudaAnterior('i1', 'a-3', '2026-12', '2027-02-12')], [80000, 0]);
  igual('deudores: deudasAnteriores devuelve { idAlumno: monto } y no incluye a quien no debe', C.deudasAnteriores('i1', '2027-02', '2027-02-12'), { 'a-3': 144000 });
  armar({ cobros: { '2026-12': { adeuda: { 'a-3': true } }, '2027-01': {} } });
  igual('deudores: un mes sin marca no suma', C.deudaAnterior('i1', 'a-3', '2027-02', '2027-02-12'), 80000);
  /* 10. alumno que ya no tiene clases pero debe */
  armar({ clases: { ...clasesBase(), c3: { dia: 3, desde: '2026-11-30', hasta: '2026-12-31', hora: '16:00', sede: 's1', cupo: 4, alumnos: ['a-5'] } }, cobros: { '2026-12': { adeuda: { 'a-5': true } } } });
  const fila5 = fila(C.cobrosDelMes('2027-02', 'i1', '2027-02-12'), 'a-5');
  igual('deudores: quien debe de antes pero ya no tiene clases conserva su fila (total 0) con la deuda anterior', [!!fila5, fila5?.total, fila5?.deudaAnterior, fila5?.lineas.length], [true, 0, 110000, 0]);
  /* 11. recuperaciones y cobros: el uso de una recuperación en espera se cobra como clase suelta */
  const clasesRc = () => ({ ...clasesBase(), c3: { dia: 3, desde: '2026-11-30', hora: '10:00', sede: 's1', cupo: 4, alumnos: ['a-2'] } });
  const excRc = { 'c3|2026-12-03': { ausentes: ['a-2'], recup: ['a-2'] }, 'c1|2026-12-10': { extra: ['a-2'], usaRecup: { 'a-2': 'i1|c3|2026-12-03' } } };
  armar({ clases: clasesRc(), exc: excRc, cobros: { '2026-12': { adeuda: { 'a-2': true } } } });
  let a2 = fila(de('2026-12-05'), 'a-2');
  const uso = f => f.lineas.find(l => l.fecha === '2026-12-10' && l.idClase === 'c1');
  igual('deudores: la clase donde usaría una recuperación en espera se cobra como clase suelta', [uso(a2).concepto, uso(a2).importe], ['Recuperación en espera (adeuda)', 13000]);
  armar({ clases: clasesRc(), exc: excRc, cobros: { '2026-12': {} } });
  a2 = fila(de('2026-12-05'), 'a-2');
  igual('deudores: al pagar (sin marca) vuelve a valer: "Usa recuperación" $0', [uso(a2).concepto, uso(a2).importe], ['Usa recuperación', 0]);
  armar({ clases: clasesRc(), exc: excRc, cobros: { '2026-12': { porClase: { 'a-2': '2026-12-11' } } } });
  a2 = fila(de('2026-12-20'), 'a-2');
  igual('deudores: si el mes pasó a por clase la recuperación se pierde y esa clase se cobra suelta', [uso(a2).concepto, uso(a2).importe], ['Recuperación perdida', 13000]);
  /* 12. cobros de un mes sin cuotas no rompen nada */
  armar({ cobros: { '2026-12': { adeuda: { 'a-3': true } } } });
  hayError('deudores: un mes con "adeuda" y sin "cuotas" se calcula sin errores', () => de('2026-12-20'));
  hayError('deudores: cuotasPendientesDeCongelar con un mes sin "cuotas" no falla', () => C.cuotasPendientesDeCongelar('2026-12', '2026-12-20', ['i1']));
  igual('deudores: ese mes igual congela la cuota del miembro (la lista pendiente la trae)', C.cuotasPendientesDeCongelar('2026-12', '2026-12-20', ['i1']).map(p => p.idAlumno), ['a-1']);
}

/* ---------- deudas por clase (1.4.0 · C6) ---------- */
{
  const de = (hoy, mes = '2026-12') => C.cobrosDelMes(mes, 'i1', hoy);
  const marcas = (id, claves) => ({ adeudaClase: { [id]: Object.fromEntries(claves.map(k => [k, true])) } });
  const l = (f, fecha, idClase = 'c1') => f.lineas.find(x => x.fecha === fecha && x.idClase === idClase);
  /* 1. por clase: marcar 2 de 4 clases pasadas; la 5ª (a venir) no se puede marcar */
  armar({ cobros: { '2026-12': marcas('a-3', ['c1|2026-12-03', 'c1|2026-12-17']) } });
  let a3 = fila(de('2026-12-20'), 'a-3');
  igual('deudas por clase: marcar 2 clases pasadas → debe la suma de esas 2 ($32.000), "2 clases"', [a3.adeuda, a3.debe, a3.debeClases, a3.clasesAdeudadas, a3.marcasHuerfanas], [false, 32000, 32000, 2, []]);
  igual('deudas por clase: marcable = importe > 0 y fecha ya pasada (la del 24 es a venir: no)', ['2026-12-03', '2026-12-10', '2026-12-24'].map(f => [l(a3, f).marcable, l(a3, f).marcada]), [[true, true], [true, false], [false, false]]);
  armar({ cobros: { '2026-12': marcas('a-3', ['c1|2026-12-24']) } });
  a3 = fila(de('2026-12-20'), 'a-3');
  igual('deudas por clase: una marca en una fecha a venir no suma', [a3.debe, a3.clasesAdeudadas], [0, 0]);
  /* 2. miembro con cuota: una suelta y una falta tarde (50 %) */
  const clasesM = () => ({ ...clasesBase(), c3: { dia: 4, desde: '2026-11-30', hora: '10:00', sede: 's1', cupo: 4, alumnos: ['a-2'] } });
  const excM = { 'c3|2026-12-04': { extra: ['a-1'] }, 'c3|2026-12-11': { extra: ['a-1'], faltaExtra: { 'a-1': 'tarde' } } };
  armar({ clases: clasesM(), exc: excM });
  const cuotaM = C.congelarCuota('i1', 'a-1', '2026-12', '2026-12-02');
  armar({ clases: clasesM(), exc: excM, cobros: { '2026-12': { creada: '2026-12-02', cuotas: { 'a-1': cuotaM }, ...marcas('a-1', ['c3|2026-12-04', 'c3|2026-12-11']) } } });
  let a1 = fila(de('2026-12-20'), 'a-1');
  igual('deudas por clase: miembro con cuota, marca una suelta ($15.000) y una falta tarde (50 % = $7.500) → debe $22.500', [l(a1, '2026-12-04', 'c3').importe, l(a1, '2026-12-11', 'c3').importe, a1.debe, a1.clasesAdeudadas], [15000, 7500, 22500, 2]);
  igual('deudas por clase: la cuota ("En la cuota", $0) no se puede marcar; no pasa a por clase el día 11', [l(a1, '2026-12-03').concepto, l(a1, '2026-12-03').marcable, a1.pasoAPorClase, a1.adeuda], ['En la cuota', false, '', false]);
  /* 3. mes marcado + clases marcadas */
  armar({ cobros: { '2026-12': { adeuda: { 'a-3': true }, ...marcas('a-3', ['c1|2026-12-03', 'c1|2026-12-10']) } } });
  a3 = fila(de('2026-12-20'), 'a-3');
  igual('deudas por clase: mes marcado + clases marcadas → debe = hasta hoy (no duplica); las marcas siguen guardadas', [a3.debe, a3.aLaFecha, a3.debeClases, a3.clasesAdeudadas], [48000, 48000, 32000, 2]);
  armar({ cobros: { '2026-12': marcas('a-3', ['c1|2026-12-03', 'c1|2026-12-10']) } });
  igual('deudas por clase: al sacar la marca del mes vuelve a la suma de las clases', fila(de('2026-12-20'), 'a-3').debe, 32000);
  /* 4. importe en vivo */
  const excV = tipo => ({ 'c1|2026-12-03': { ausentes: ['a-3'], ...(tipo ? { aviso: { 'a-3': tipo } } : {}) } });
  const debeConFalta = tipo => { armar({ exc: excV(tipo), cobros: { '2026-12': marcas('a-3', ['c1|2026-12-03']) } }); const f = fila(de('2026-12-20'), 'a-3'); return [f.debe, l(f, '2026-12-03')?.marcada, f.marcasHuerfanas.length]; };
  igual('deudas por clase: en vivo: falta sin aviso 100 % → $16.000; tarde 50 % → $8.000; a tiempo → $0 (la línea sigue marcada, no es huérfana)', [debeConFalta('sin'), debeConFalta('tarde'), debeConFalta(null)], [[16000, true, 0], [8000, true, 0], [0, true, 0]]);
  /* 5. huérfanas */
  armar({ exc: { 'c1|2026-12-10': { cancelada: true } }, cobros: { '2026-12': marcas('a-3', ['c1|2026-12-03', 'c1|2026-12-10']) } });
  a3 = fila(de('2026-12-20'), 'a-3');
  igual('deudas por clase: fecha cancelada marcada → no suma, queda en marcasHuerfanas', [a3.debe, a3.clasesAdeudadas, a3.marcasHuerfanas], [16000, 1, [{ idClase: 'c1', fecha: '2026-12-10' }]]);
  armar({ cobros: { '2026-12': marcas('a-5', ['c1|2026-12-03']) } });
  const a5 = fila(de('2026-12-20'), 'a-5');
  igual('deudas por clase: alumno sin clases con solo una marca huérfana igual tiene fila', [!!a5, a5?.lineas.length, a5?.debe, a5?.marcasHuerfanas.length, a5?.total], [true, 0, 0, 1, 0]);
  /* 6. sin precio */
  armar({ cobros: { '2026-12': marcas('a-3', ['c1|2026-12-03']) } });
  estado.config.precios = [];
  a3 = fila(de('2026-12-20'), 'a-3');
  igual('deudas por clase: sin precio se puede marcar, suma 0 y cuenta como sin precio', [l(a3, '2026-12-03').marcable, l(a3, '2026-12-03').sinPrecio, a3.debe, a3.sinPrecioMarcadas, a3.clasesAdeudadas], [true, true, 0, 1, 1]);
  /* 7. deuda anterior */
  armar({ cobros: { '2026-12': marcas('a-3', ['c1|2026-12-03', 'c1|2026-12-10']) } });
  igual('deudas por clase: la deuda anterior suma las clases marcadas de un mes sin marca de mes ($32.000)', [C.deudaAnterior('i1', 'a-3', '2027-01', '2027-01-15'), fila(C.cobrosDelMes('2027-01', 'i1', '2027-01-15'), 'a-3').deudaAnterior], [32000, 32000]);
  /* 8. marcasDeClase y lo que NO cambia */
  armar({ cobros: { '2026-12': marcas('a-3', ['c1|2026-12-03']) } });
  igual('marcasDeClase: devuelve las claves marcadas o {}', [R.marcasDeClase('i1', 'a-3', '2026-12'), R.marcasDeClase('i1', 'a-1', '2026-12'), R.marcasDeClase('i1', 'a-3', '2027-01'), R.marcasDeClase('iX', 'a-3', '2026-12')], [{ 'c1|2026-12-03': true }, {}, {}, {}]);
  igual('deudas por clase: la marca de clase no cambia marcaDeCobro (ni paso a por clase)', R.marcaDeCobro('i1', 'a-3', '2026-12', '2026-12-20'), { adeuda: false, porClase: '' });
  const excR = { 'c3|2026-12-04': { ausentes: ['a-2'], recup: ['a-2'] } };
  armar({ clases: clasesM(), exc: excR, cobros: { '2026-12': marcas('a-2', ['c3|2026-12-11']) } });
  igual('deudas por clase: recuperacionRetenida no cambia con marcas de clase', R.recuperacionRetenida('a-2', 'i1|c3|2026-12-04', '2026-12-20'), '');
  /* 9. el mes entero con solo adeudaClase no rompe nada */
  armar({ cobros: { '2026-12': { creada: '2026-12-02', ...marcas('a-3', ['c1|2026-12-03']) } } });
  hayError('deudas por clase: un mes con solo adeudaClase (sin cuotas ni adeuda) se calcula sin errores', () => { de('2026-12-20'); C.cuotasPendientesDeCongelar('2026-12', '2026-12-20', ['i1']); C.tieneCuotasPorDar('i1', 'c1', '2026-12-20'); });
}

/* ---------- pasar un alumno (2.3.0): las cuentas antes y después ---------- */
const paraPasar = () => {
  const clases = { ...clasesBase(), c5: { dia: 4, desde: '2026-11-30', hora: '18:00', sede: 's1', cupo: 4, alumnos: ['a-2'] } };
  armar({ clases });
  const cuotas = {};
  for (const id of ['a-1', 'a-2']) cuotas[id] = C.congelarCuota('i1', id, '2026-12', '2026-12-02');
  armar({ clases, cobros: { '2026-12': { cuotas } } });
  return structuredClone(estado.agendas);
};
const cuentas = () => Object.fromEntries(C.cobrosDelMes('2026-12', 'i1', '2026-12-02').map(f => [f.idAlumno, f.total]).sort());
for (const [desde, hacia] of [['2026-12-10', '2026-12-11'], ['2026-12-31', '2026-12-31']]) {
  for (const siempre of [false, true]) {
    if (siempre && desde === '2026-12-31') continue;
    for (const alumno of ['a-1', 'a-3']) {
      const agendas = paraPasar(),
        antes = cuentas(),
        datos = { agendas, origen: 'i1|c1|' + desde, destino: 'i1|c5|' + (desde === hacia ? '2027-01-01' : hacia), idAlumno: alumno };
      if (siempre) T.pasarParaSiempre({ ...datos, idNuevoOrigen: 'n1', idNuevoDestino: 'n2' });
      else T.pasarUnaVez({ ...datos, ganaRecup: R.ganaRecuperacion(alumno, desde, 'ok', false) });
      estado.agendas = agendas;
      const despues = cuentas();
      /* a-1 tiene membresía (cuota congelada): ni su total ni el de a-2 (la otra cuota) pueden moverse */
      const deCuota = filas => ['a-1', 'a-2'].map(id => filas[id]);
      igual(`pasar a ${alumno} el ${desde} ${siempre ? 'para siempre' : 'solo esa vez'}: las cuotas no cambian`, deCuota(despues), deCuota(antes));
    }
  }
}

console.log(`\n${bien}/${n} OK`);
process.exit(bien === n ? 0 : 1);
