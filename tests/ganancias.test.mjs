// tests/ganancias.test.mjs — pruebas rápidas de js/ganancias.js (1.5.0 · C4), SIN navegador (solo Node).
// Uso:  node --no-warnings tests/ganancias.test.mjs      (o:  npm run test:ganancias)
// Cada chequeo imprime OK o FAIL; al final "N/M OK" y sale con código 1 si algo falla.
// Fechas: diciembre 2026 → jueves 3, 10, 17, 24 y 31; martes 1, 8, 15, 22 y 29; viernes 4, 11, 18 y 25. La cancha va por
// semana al mes de su lunes: el 1-dic es martes, así que la semana del lunes 30-nov (jueves 3 y viernes 4) cuenta en
// noviembre, y la del lunes 28-dic (jueves 31 y viernes 1-ene-2027) cuenta en diciembre. Enero 2027 → jueves 7, 14, 21 y 28.
// Precios: sede s1 40.000 / 20.000 / 15.000 / 10.000 por persona (1 a 4) y sede s2 10.000 / 8.000 / 6.000 / 5.000, con
// 10 / 15 / 20 % de descuento. Cancha: s1 10.000 y s2 5.000 en diciembre (ayudante 30 %, comisión s1 10 % y s2 20 %);
// s1 20.000 y s2 5.000 en enero (ayudante 40 %, comisión s1 50 % y s2 20 %).
import { estado, CONFIG_POR_DEFECTO } from '../js/estado.js?v=1.5.0';
import * as G from '../js/ganancias.js?v=1.5.0';
import * as C from '../js/cobros.js?v=1.5.0';
import * as K from '../js/canchas.js?v=1.5.0';

let n = 0, bien = 0;
const ok = (nombre, cond, dato) => { n++; if (cond) { bien++; console.log('OK   ' + nombre); } else console.log('FAIL ' + nombre + (dato !== undefined ? '  → ' + JSON.stringify(dato) : '')); };
const igual = (nombre, real, esperado) => ok(nombre, JSON.stringify(real) === JSON.stringify(esperado), { real, esperado });

const DIC = '2026-12', ENE = '2027-01', HOY = '2026-12-02', HOY_ENE = '2027-02-02';
const tramo = p => [{ desde: '07:00', hasta: '23:00', p }];
const precios = (p1Ene = 40000) => [
  { desde: DIC, desc: [10, 15, 20], sedes: { s1: tramo([40000, 20000, 15000, 10000]), s2: tramo([10000, 8000, 6000, 5000]) } },
  { desde: ENE, desc: [10, 15, 20], sedes: { s1: tramo([p1Ene, 20000, 15000, 10000]), s2: tramo([10000, 8000, 6000, 5000]) } }
];
const costos = (c) => [{ desde: '07:00', hasta: '23:00', c }];
const PRIVADO = { canchas: [
  { desde: DIC, ayudante: 30, comisiones: { s1: 10, s2: 20 }, sedes: { s1: costos(10000), s2: costos(5000) } },
  { desde: ENE, ayudante: 40, comisiones: { s1: 50, s2: 20 }, sedes: { s1: costos(20000), s2: costos(5000) } }
] };
const MIEMBRO = { membresias: [{ desde: '2026-11-01', hasta: '' }] };
const SIN = { membresias: [] };
const clase = (dia, hora, sede, alumnos) => ({ dia, desde: '2026-11-30', hora, sede, cupo: 4, alumnos });
const armar = ({ agendas, vinculado = '', privado = PRIVADO, p1Ene = 40000 }) => {
  Object.assign(estado, {
    config: { ...CONFIG_POR_DEFECTO, precios: precios(p1Ene), sedes: [{ id: 's1', nombre: 'Sede 1', n: 6 }, { id: 's2', nombre: 'Sede 2', n: 2 }],
      ...(vinculado ? { academiaInst: vinculado } : {}) },
    privado, alumnos: { 'a-1': MIEMBRO, 'a-2': MIEMBRO, 'a-3': SIN, 'a-4': SIN, 'a-5': SIN, 'a-6': SIN },
    alumnosPublicos: {}, vistaPublica: false, rol: 'admin', correoEsEditor: true,
    agendas: Object.fromEntries(Object.entries(agendas).map(([id, a]) => [id, { exc: {}, cobros: {}, _pub: false, ...a }]))
  });
};
const suma = (filas, campo) => filas.reduce((s, f) => s + f[campo], 0);
/* Σ de lo facturado por sede = Σ de los totales de Cobros (sin la deuda anterior) */
const cuadraConCobros = (nombre, id, mes, hoy) => {
  const porSede = G.valoresDelMes(id, mes, hoy).porSede, cobros = C.cobrosDelMes(mes, id, hoy);
  ok(nombre, Math.round(Object.values(porSede).reduce((s, x) => s + x, 0)) === suma(cobros, 'total'), { porSede, total: suma(cobros, 'total') });
};

/* ---------- 1. el ejemplo de la definición: factura 40.000, cancha 10.000, ayudante 30 % → 9.000 y 21.000 ---------- */
armar({ vinculado: 'i1', agendas: {
  i1: { clases: { c1: clase(3, '18:00', 's1', ['a-3']) }, exc: { 'c1|2026-12-10': { ayudante: 'i2' } } },
  i2: { clases: {} }
} });
let ay = G.ayudantesDelLider('i1', DIC, HOY).i2;
igual('ejemplo: la clase del ayudante vale 40.000, cancha 10.000, neto 30.000 al 30 %', [ay.clases.length, ay.clases[0].valor, ay.clases[0].cancha, ay.clases[0].neto, ay.clases[0].porcentaje], [1, 40000, 10000, 30000, 30]);
igual('ejemplo: el ayudante cobra 9.000 y el líder se queda con 21.000 de esa clase', [ay.total, ay.clases[0].neto - ay.clases[0].monto], [9000, 21000]);
let g1 = G.gananciasDelMes('i1', DIC, HOY);
igual('ejemplo: i1 (vinculado) factura 5 jueves = 200.000, cancha 40.000 (4 semanas, la del 30-nov es de noviembre), ayudante 9.000', [g1.facturado, g1.cancha, g1.totalAyudantes], [200000, 40000, 9000]);
igual('ejemplo: el vinculado no paga comisión y le queda 151.000', [g1.comision, g1.queda], [null, 151000]);
let g2 = G.gananciasDelMes('i2', DIC, HOY);
igual('ejemplo: i2 ganó 9.000 como ayudante, sin comisión ni cancha', [g2.totalComoAyudante, g2.comoAyudante.length, g2.comision.total, g2.cancha, g2.queda], [9000, 1, 0, 0, 9000]);
ok('ejemplo: el mes en curso es "estimado" y uno cerrado no', G.gananciasDelMes('i1', DIC, HOY).estimado && !G.gananciasDelMes('i1', DIC, HOY_ENE).estimado && G.gananciasDelMes('i1', ENE, HOY).estimado);
cuadraConCobros('ejemplo: el facturado por sede suma lo mismo que Cobros', 'i1', DIC, HOY);

/* ---------- 2. cuota repartida por sede y por clase (con descuento) ---------- */
armar({ agendas: { i1: { clases: { c1: clase(3, '18:00', 's1', ['a-1']), c2: clase(1, '10:00', 's2', ['a-1']) } } } });
let v = G.valoresDelMes('i1', DIC, HOY);
igual('cuota: 2 turnos fijos = 15 % → s1 40.000×0,85×5 = 170.000 y s2 10.000×0,85×5 = 42.500', [v.porSede.s1, v.porSede.s2], [170000, 42500]);
igual('cuota: cada clase "En la cuota" vale precio × (1 − descuento) (34.000 y 8.500)', [v.porClase['c1|2026-12-10'], v.porClase['c2|2026-12-08']], [34000, 8500]);
cuadraConCobros('cuota: la suma por sede da el total de Cobros', 'i1', DIC, HOY);
igual('cuota: sin precio cargado no suma y avisa', (() => { armar({ agendas: { i1: { clases: { c1: clase(3, '18:00', 's1', ['a-1']) } } } }); estado.config.precios = []; const x = G.valoresDelMes('i1', DIC, HOY); return [x.porSede, x.sinPrecio > 0]; })(), [{}, true]);

/* ---------- 3. recuperación usada = $0 y miembro que pasó a por clase ---------- */
armar({ agendas: { i1: { clases: { c1: clase(3, '18:00', 's1', ['a-1', 'a-3']), c2: clase(2, '10:00', 's1', ['a-1']) },
  exc: { 'c1|2026-12-03': { recup: ['a-4'] }, 'c1|2026-12-10': { extra: ['a-4'], usaRecup: { 'a-4': 'i1|c1|2026-12-03' } } } } } });
const linea4 = C.cobrosDelMes(DIC, 'i1', HOY).find(f => f.idAlumno === 'a-4').lineas[0];
igual('recuperación: "Usa recuperación" no suma nada', [linea4.concepto, linea4.importe], ['Usa recuperación', 0]);
igual('recuperación: la clase vale cuota de a-1 (17.000) + a-3 por clase con 3 personas (15.000) + 0 = 32.000', G.valoresDelMes('i1', DIC, HOY).porClase['c1|2026-12-10'], 32000);
cuadraConCobros('recuperación: la suma por sede da el total de Cobros', 'i1', DIC, HOY);
armar({ agendas: { i1: { clases: { c1: clase(3, '18:00', 's1', ['a-1']) }, cobros: { [DIC]: { adeuda: { 'a-1': true } } } } } });
const hoyPaso = '2026-12-20';
ok('por clase: el miembro que adeuda pasado el día 10 deja de usar su cuota', C.cobrosDelMes(DIC, 'i1', hoyPaso)[0].pasoAPorClase !== '');
cuadraConCobros('por clase: lo facturado sigue dando lo mismo que Cobros (clases a su importe)', 'i1', DIC, hoyPaso);

/* ---------- 4. neto negativo y base negativa ---------- */
armar({ p1Ene: 15000, vinculado: 'i1', agendas: { i1: { clases: { c1: clase(3, '18:00', 's1', ['a-3']) }, exc: { 'c1|2027-01-07': { ayudante: 'i2' } } }, i2: { clases: {} } } });
const enero = G.ayudantesDelLider('i1', ENE, HOY_ENE).i2.clases[0];
igual('neto negativo: clase 15.000 − cancha 20.000 → el ayudante cobra $0 (nunca negativo)', [enero.valor, enero.cancha, enero.neto, enero.monto, enero.motivo], [15000, 20000, -5000, 0, 'La cancha cubre todo']);
igual('neto negativo: el % de enero (40 %) es el del mes de esa fecha', enero.porcentaje, 40);
armar({ agendas: { i1: { clases: {} }, i3: { clases: { c1: clase(3, '18:00', 's1', []) } } } });
const baseNeg = G.comisionDelMes('i3', DIC, HOY);
igual('base negativa: un turno vacío (cancha sin facturar) → comisión $0 y le queda −40.000', [baseNeg.porSede[0].base, baseNeg.porSede[0].comision, baseNeg.total, G.gananciasDelMes('i3', DIC, HOY).queda], [-40000, 0, 0, -40000]);

/* ---------- 5. comisión por sede (10 % y 20 %), vinculado y Academia ---------- */
const clasesAuto = () => ({ c1: clase(3, '18:00', 's1', ['a-5']), c2: clase(1, '10:00', 's2', ['a-4']) });
armar({ vinculado: 'i1', agendas: { i1: { clases: {} }, i3: { clases: clasesAuto() } } });
const com = G.comisionDelMes('i3', DIC, HOY);
igual('comisión: s1 (200.000 − 40.000) × 10 % = 16.000 y s2 (50.000 − 20.000) × 20 % = 6.000', com.porSede.map(f => [f.idSede, f.facturado, f.cancha, f.base, f.porcentaje, f.comision]), [['s1', 200000, 40000, 160000, 10, 16000], ['s2', 50000, 20000, 30000, 20, 6000]]);
igual('comisión: total 22.000 y al autónomo le quedan 250.000 − 60.000 − 22.000 = 168.000', [com.total, G.gananciasDelMes('i3', DIC, HOY).queda], [22000, 168000]);
const gv = G.gananciasDelMes('i1', DIC, HOY);
igual('vinculado: no paga y cobra las comisiones de los autónomos (22.000); le queda eso', [gv.comision, gv.comisionesRecibidas, gv.queda], [null, 22000, 22000]);
igual('vinculado: la tarjeta Academia sale solo con los autónomos', [G.academiaDelMes(DIC, HOY).vinculado, G.academiaDelMes(DIC, HOY).instructores.map(f => f.idInstructor), G.academiaDelMes(DIC, HOY).total], ['i1', ['i3'], 22000]);
armar({ agendas: { i1: { clases: { c1: clase(3, '18:00', 's1', ['a-3']) } }, i3: { clases: clasesAuto() } } });
igual('sin vincular: todos pagan comisión (i1: 16.000 en s1) y la Academia suma a todos', [G.gananciasDelMes('i1', DIC, HOY).comision.total, G.academiaDelMes(DIC, HOY).vinculado, G.academiaDelMes(DIC, HOY).instructores.map(f => f.idInstructor), G.academiaDelMes(DIC, HOY).total], [16000, '', ['i1', 'i3'], 38000]);
armar({ vinculado: 'iX', agendas: { i1: { clases: { c1: clase(3, '18:00', 's1', ['a-3']) } } } });
igual('vinculado que ya no existe: se trata como sin vincular', [G.instructorVinculado(), G.pagaComision('i1')], ['', true]);

/* ---------- 6. cambio de % entre meses y sin porcentajes ---------- */
armar({ vinculado: 'i1', agendas: { i1: { clases: {} }, i3: { clases: { c1: clase(3, '18:00', 's1', ['a-5']) } } } });
igual('enero: s1 factura 4 × 40.000 = 160.000, cancha 4 × 20.000 = 80.000 → 50 % = 40.000 (en diciembre era 10 %)', [G.comisionDelMes('i3', ENE, HOY_ENE).porSede[0].comision, G.comisionDelMes('i3', ENE, HOY_ENE).porSede[0].porcentaje, G.comisionDelMes('i3', DIC, HOY_ENE).porSede[0].porcentaje], [40000, 50, 10]);
armar({ privado: {}, agendas: { i1: { clases: { c1: clase(3, '18:00', 's1', ['a-3']) }, exc: { 'c1|2026-12-10': { ayudante: 'i2' } } }, i2: { clases: {} } } });
const sinPor = G.gananciasDelMes('i1', DIC, HOY);
igual('sin porcentajes: comisión $0, ayudante $0 y aviso', [sinPor.comision.total, sinPor.totalAyudantes, sinPor.sinPorcentajes, sinPor.sinCosto], [0, 0, true, true]);
igual('sin porcentajes: el motivo del ayudante lo dice', G.ayudantesDelLider('i1', DIC, HOY).i2.clases[0].motivo, 'Sin porcentaje cargado');

/* ---------- 7. semana que cruza meses: la cancha es la de la pantalla Canchas, cada clase con el costo de su mes ---------- */
armar({ agendas: { i1: { clases: { c1: clase(4, '18:00', 's1', ['a-3']) } } } });
const filasDic = K.canchasDelMes('i1', DIC);
igual('semana cruzada: la semana del 28-dic va entera a diciembre (3 viernes a 10.000 + el 1-ene a 20.000 = 50.000; el 4-dic es de noviembre)', [suma(filasDic, 'total'), filasDic.length], [50000, 4]);
igual('semana cruzada: la cancha de Ganancias es la misma que la de Canchas', [G.gananciasDelMes('i1', DIC, HOY).cancha, G.gananciasDelMes('i1', ENE, HOY_ENE).cancha], [50000, suma(K.canchasDelMes('i1', ENE), 'total')]);
igual('semana cruzada: lo facturado va por mes calendario (4 viernes en diciembre = 160.000; 5 en enero)', [G.gananciasDelMes('i1', DIC, HOY).facturado, G.gananciasDelMes('i1', ENE, HOY_ENE).facturado], [160000, 200000]);
armar({ vinculado: 'i1', agendas: { i1: { clases: { c1: clase(4, '18:00', 's1', ['a-3']) }, exc: { 'c1|2027-01-01': { ayudante: 'i2' } } }, i2: { clases: {} } } });
const cruzada = G.ayudantesDelLider('i1', DIC, HOY_ENE).i2;
igual('semana cruzada: el ayudante del 1-ene se cuenta en diciembre, con el costo y el % de enero (40.000 − 20.000) × 40 % = 8.000', cruzada && [cruzada.clases[0].fecha, cruzada.clases[0].cancha, cruzada.clases[0].porcentaje, cruzada.total], ['2027-01-01', 20000, 40, 8000]);
igual('semana cruzada: y no se cuenta otra vez en enero', G.ayudantesDelLider('i1', ENE, HOY_ENE).i2, undefined);

/* ---------- 8. clases canceladas, marcas de pago ---------- */
armar({ vinculado: 'i1', agendas: { i1: { clases: { c1: clase(3, '18:00', 's1', ['a-3']) },
  exc: { 'c1|2026-12-10': { ayudante: 'i2' }, 'c1|2026-12-17': { ayudante: 'i2', cancelada: true } },
  pagoAyudante: { [DIC + '|i2']: { m: 9000 } } }, i2: { clases: {} } } });
igual('canceladas: la clase cancelada con ayudante no cuenta', G.ayudantesDelLider('i1', DIC, HOY).i2.clases.map(c => c.fecha), ['2026-12-10']);
igual('marca de pago al ayudante: pagado y sin cambio', G.ayudantesDelLider('i1', DIC, HOY).i2.pago, { pagado: true, montoPagado: 9000, cambio: false });
estado.agendas.i1.pagoAyudante[DIC + '|i2'].m = 8000;
igual('marca de pago al ayudante: "Antes 8.000, ahora 9.000" (cambio, sin tocar la marca)', G.ayudantesDelLider('i1', DIC, HOY + ' ').i2.pago, { pagado: true, montoPagado: 8000, cambio: true });
armar({ agendas: { i1: { clases: { c1: clase(3, '18:00', 's1', ['a-3']) }, pagoComision: { [DIC]: { m: 16000 } } } } });
igual('marca de comisión pagada: una sola por mes (16.000) y sin cambio', G.comisionDelMes('i1', DIC, HOY).pago, { pagado: true, montoPagado: 16000, cambio: false });
estado.agendas.i1.pagoComision[DIC].m = 15000;
igual('marca de comisión pagada: "Antes 15.000, ahora 16.000" (cambio)', G.comisionDelMes('i1', DIC, HOY).pago, { pagado: true, montoPagado: 15000, cambio: true });
igual('marca de comisión: otro mes no está pagado', G.comisionDelMes('i1', ENE, HOY).pago.pagado, false);
igual('estadoDePago: sin marca', G.estadoDePago(undefined, 100), { pagado: false, montoPagado: null, cambio: false });

console.log(`\n${bien}/${n} OK`);
process.exit(bien === n ? 0 : 1);
