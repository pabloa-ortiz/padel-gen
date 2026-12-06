// tests/reglas.test.mjs — pruebas rápidas de js/reglas.js, SIN navegador (solo Node).
// Uso:  node --no-warnings tests/reglas.test.mjs      (o:  npm run test:reglas)
// Cada chequeo imprime OK o FAIL; al final "N/M OK" y sale con código 1 si algo falla.
// Los valores esperados salen de lo que hace la app hoy (mismo código que tenía index.html en la 1.2.0).
import { S, DEF } from '../js/estado.js?v=1.3.0';
import * as R from '../js/reglas.js?v=1.3.0';

let n = 0, bien = 0;
const ok = (nombre, cond, dato) => { n++; if (cond) { bien++; console.log('OK   ' + nombre); } else console.log('FAIL ' + nombre + (dato !== undefined ? '  → ' + JSON.stringify(dato) : '')); };
const igual = (nombre, real, esperado) => ok(nombre, JSON.stringify(real) === JSON.stringify(esperado), { real, esperado });
/* deja S en un estado limpio y conocido antes de cada grupo de chequeos */
const reset = (extra = {}) => { Object.assign(S, { cfg: { ...DEF }, ag: {}, alu: {}, aluPub: {}, pub: false, role: 'admin', myId: null, isAdm: true, f: { sede: '', inst: '', cat: '', rama: '', estilo: '' } }, extra); };

/* ---------- nivel del turno ---------- */
reset({
  alu: {
    'a-1': { cat: '5', genero: 'caballero', obj: 'comp' },
    'a-2': { cat: '5', genero: 'dama', obj: 'comp' },
    'a-3': { cat: '9', genero: 'dama', obj: 'recr' },
    'a-4': { cat: '3', genero: 'caballero', obj: 'recr' },
    'a-5': { cat: '4', genero: 'caballero' }
  }
});
igual('nivel: valor ajustado (dama +1, tope 9)', ['a-1', 'a-2', 'a-3'].map(x => R.evOf(x)), [5, 6, 9]);
let nv = R.nivelOf(['a-1', 'a-2']);
ok('nivel: 5 cab + 5 dama = promedio 5,5 → redondea a 6 (6ta cab)', nv.cv === 6 && nv.avg === 5.5 && !nv.dam && R.nivLbl(nv) === '6ta cab', nv);
nv = R.nivelOf(['a-2']);
ok('nivel: todas damas → escala damas ("5ta dam", solo staff)', nv.dam && nv.dv === 5 && R.nivLbl(nv) === '5ta dam' && R.nivV(nv) === 5, nv);
ok('nivel: Inicial con dama no pasa de 9', R.nivLbl(R.nivelOf(['a-3'])) === 'Inicial dam' && R.nivelOf(['a-3']).cv === 9);
ok('nivel: sin alumnos con categoría → null', R.nivelOf([]) === null && R.nivelOf(['a-x']) === null);
ok('nivel: nivCat da nombre y color', R.nivCat(R.nivelOf(['a-1'])).nombre === '5ta cab' && /^#/.test(R.nivCat(R.nivelOf(['a-1'])).color));
reset({ pub: true, role: 'alumno', aluPub: { 'a-1': { nv: 5 }, 'a-2': { nv: 6 } } });
nv = R.nivelOf(['a-2']);
ok('nivel (vista alumno): usa el nv de la ficha pública y siempre escala cab', nv.cv === 6 && !nv.dam && R.nivLbl(nv) === '6ta cab', nv);

/* ---------- dispersión ---------- */
reset({ alu: { 'a-1': { cat: '5', genero: 'caballero' }, 'a-4': { cat: '3', genero: 'caballero' }, 'a-5': { cat: '4', genero: 'caballero' } } });
let d = R.dispOf(['a-1', 'a-4']);
ok('dispersión: 5 y 3 (2 de diferencia) → aviso', d && d.min === 3 && d.max === 5 && d.dif === 2, d);
ok('dispersión: texto del aviso', R.dispTxt(d) === 'Niveles dispares: de 5ta a 3ra cab', R.dispTxt(d));
ok('dispersión: 5 y 4 (1 de diferencia) → sin aviso', R.dispOf(['a-1', 'a-5']) === null);
ok('dispersión: un solo alumno → sin aviso', R.dispOf(['a-1']) === null);
S.pub = true;
ok('dispersión: la vista alumno nunca la ve', R.dispOf(['a-1', 'a-4']) === null);

/* ---------- objetivo y cupo ---------- */
reset({ alu: { 'a-1': { obj: 'comp' }, 'a-2': { obj: 'comp' }, 'a-3': { obj: 'recr' }, 'a-4': {} } });
ok('objetivo: todos competitivo → comp', R.objOf(['a-1', 'a-2']) === 'comp');
ok('objetivo: mezcla → mix', R.objOf(['a-1', 'a-3']) === 'mix');
ok('objetivo: nadie lo tiene cargado → vacío', R.objOf(['a-4']) === '' && R.objOf([]) === '');
igual('cupo: sin dato, 0, 2, "3", 9', [undefined, { cupo: 0 }, { cupo: 2 }, { cupo: '3' }, { cupo: 9 }].map(c => R.cupoOf(c)), [4, 4, 2, 3, 4]);

/* ---------- horarios cada 30 minutos ---------- */
ok('hm / mh: "18:30" ⇄ 1110', R.hm('18:30') === 1110 && R.mh(1110) === '18:30' && R.hm('') === 0);
ok('solapa: 18:00 y 18:30 se pisan; 18:00 y 19:00 no', R.solapa('18:00', '18:30') && !R.solapa('18:00', '19:00') && R.solapa('18:30', '18:00'));
reset({ cfg: { ...DEF, horaInicio: 7, horaFin: 9 } });
igual('slots: de 7 a 9 cada 30 min, el último entra antes del cierre', R.slots(), ['07:00', '07:30', '08:00']);
igual('hours: horas en punto', R.hours(), ['07:00', '08:00']);
igual('frT: 8 → "08", 8,5 → "08:30"', [R.frT(8), R.frT(8.5)], ['08', '08:30']);

/* ---------- franjas y permisos ---------- */
const z = { dia: 0, desde: 8, hasta: 10, sede: '' };
ok('franja: turno 8:00 lunes entra', R.frCubre(z, 0, 480, 's1'));
ok('franja: turno 9:00 (termina 10:00) entra', R.frCubre(z, 0, 540, 's1'));
ok('franja: turno 9:30 (termina 10:30) NO entra', !R.frCubre(z, 0, 570, 's1'));
ok('franja: con tramo=true alcanza con tocarla (rayado)', R.frCubre(z, 0, 570, 's1', true));
ok('franja: otro día NO', !R.frCubre(z, 1, 480, 's1'));
ok('franja con sede concreta solo habilita esa sede', R.frCubre({ ...z, sede: 's2' }, 0, 480, 's2') && !R.frCubre({ ...z, sede: 's2' }, 0, 480, 's1'));
reset({ ag: { i1: { franjas: [z], clases: {} } }, role: 'inst', myId: 'i1', isAdm: false });
ok('permitido: lunes 7-dic 9:00 sí, 9:30 no, martes no', R.permitido('i1', '2026-12-07', '09:00', '') && !R.permitido('i1', '2026-12-07', '09:30', '') && !R.permitido('i1', '2026-12-08', '09:00', ''));
ok('canEdit: el instructor solo lo suyo', R.canEdit('i1') && !R.canEdit('i2') && !R.canEdit(''));
ok('canCreate: instructor con franjas sí; sin franjas no', R.canCreate() && (S.ag.i1.franjas = [], !R.canCreate()));
S.role = 'admin'; S.ag = {};
ok('canCreate / canEdit: el Editor edita todo, pero crea solo si hay instructores', !R.canCreate() && R.canEdit('cualquiera') && (S.ag = { i1: {} }, R.canCreate()));
ok('isStaff / isDual', R.isStaff() && (S.role = 'alumno', !R.isStaff()) && (S.role = 'admin', S.isAdm = true, S.myId = 'i1', R.isDual()));
reset({ ag: { i1: { franjas: [z] }, i2: { franjas: [] } } });
ok('cubierta: lunes 9:00 está cubierta; con filtro de otro instructor no', R.cubierta('2026-12-07', '09:00') && (S.f.inst = 'i2', !R.cubierta('2026-12-07', '09:00')));

/* ---------- cancelaciones ---------- */
reset();
const T = (a, m, dd, h, mi = 0) => new Date(a, m - 1, dd, h, mi, 0, 0).getTime();
ok('cancelación: por defecto d17', R.cancRule() === 'd17' && R.cancLbl('d17') === 'Hasta las 17:00 del día anterior');
ok('cancelación d17: el límite es 17:00 del día anterior', R.cancLim('2026-12-10', '18:00') === T(2026, 12, 9, 17), new Date(R.cancLim('2026-12-10', '18:00')));
ok('cancelación d17: clase a las 10:00 → mismo límite (17:00 del día anterior)', R.cancLim('2026-12-10', '10:00') === T(2026, 12, 9, 17));
const ahora = Date.now;
Date.now = () => T(2026, 12, 9, 16, 59);
ok('cancelación: 16:59 del día anterior → se puede avisar (sin cargo)', R.cancOk('2026-12-10', '18:00'));
Date.now = () => T(2026, 12, 9, 17, 0);
ok('cancelación: 17:00 en punto → ya no (se abona 50 %)', !R.cancOk('2026-12-10', '18:00'));
Date.now = () => T(2026, 12, 10, 18, 30);
ok('cancelación: clase iniciada → ya no (100 %); minsTo negativo', !R.cancOk('2026-12-10', '18:00') && R.minsTo('2026-12-10', '18:00') === -30);
Date.now = () => T(2026, 12, 10, 17, 0);
ok('minsTo: faltan 60 minutos', R.minsTo('2026-12-10', '18:00') === 60);
Date.now = ahora;
S.cfg.cancel = 'h24';
ok('cancelación h24: 24 h antes del inicio', R.cancRule() === 'h24' && R.cancLim('2026-12-10', '18:30') === T(2026, 12, 9, 18, 30) && R.cancLbl('h24') === 'Hasta 24 h antes de la clase');
S.cfg.cancel = '0';
ok('cancelación "0": hasta que empieza', R.cancLim('2026-12-10', '18:00') === T(2026, 12, 10, 18) && R.cancLbl('0') === 'Hasta que empieza la clase');
S.cfg.cancel = 'basura';
ok('cancelación: regla inválida vuelve a d17', R.cancRule() === 'd17');
S.cfg.cancel = undefined;
ok('política: el texto estándar menciona 50 % y 100 %', /50%/.test(R.polTxt()) && /100%/.test(R.polTxt()) && R.polTxt() === R.POL_DEF);
S.cfg.politica = '  Mi texto  ';
ok('política: el texto del Editor reemplaza al estándar', R.polTxt() === 'Mi texto');

/* ---------- ocurrencias de clases (occ) y filtros ---------- */
const LUN = '2026-12-07', LUN2 = '2026-12-14';
reset({
  alu: { 'a-1': { cat: '5', genero: 'caballero', obj: 'comp' }, 'a-2': { cat: '5', genero: 'dama', obj: 'comp' }, 'a-3': { cat: '3', genero: 'dama', obj: 'recr' } },
  ag: {
    i1: {
      clases: {
        c1: { dia: 0, desde: '2026-12-01', hora: '18:00', sede: 's1', cupo: 3, alumnos: ['a-1', 'a-2'] },
        c2: { dia: 0, desde: '2026-12-01', hasta: '2026-12-10', hora: '19:30', sede: 's1', alumnos: [] }
      },
      exc: { ['c1|' + LUN]: { ausentes: ['a-2'], extra: ['a-3'] }, ['c2|' + LUN]: { cancelada: true } }
    }
  }
});
let os = R.occ(LUN).sort((a, b) => a.cid.localeCompare(b.cid));
ok('occ: lunes 7 hay 2 clases (c1 y c2)', os.length === 2 && os[0].cid === 'c1', os.map(o => o.cid));
const c1 = os[0];
igual('occ: fijos, ausentes y esporádicos de c1', [c1.fij, c1.aus, c1.extra, c1.cnt, c1.nFij, c1.nEsp], [['a-1'], ['a-2'], ['a-3'], 2, 1, 1]);
ok('occ: nivel y objetivo calculados con los que van (a-1 y a-3)', c1.niv.cv === 5 && c1.obj === 'mix' && c1.gd.d === true && c1.gd.c === true, [c1.niv, c1.obj, c1.gd]);
ok('occ: c2 cancelada ese día', os[1].canc === true);
os = R.occ(LUN2);
ok('occ: lunes 14 solo c1 ("hasta" 10-dic corta c2), sin excepciones', os.length === 1 && os[0].cid === 'c1' && os[0].aus.length === 0 && os[0].fij.length === 2, os.map(o => o.cid));
ok('occ: un martes no hay clases', R.occ('2026-12-08').length === 0);
ok('occ: antes de "desde" no hay clases', R.occ('2026-11-30').length === 0);
/* vista alumno: lee la copia pública (sin nombres) */
reset({
  pub: true, role: 'alumno', aluPub: { 'a-1': { nv: 5 } },
  ag: { i1: { _pub: true, clases: { c1: { dia: 0, desde: '2026-12-01', hora: '18:00', sede: 's1', n: 2, ids: ['a-1'], gd: { d: true, c: true } } }, exc: { ['c1|' + LUN]: { n: 1, aus: [], extra: [] } } } }
});
os = R.occ(LUN);
ok('occ (vista alumno): usa n e ids de la copia pública', os.length === 1 && os[0].cnt === 1 && os[0].fijTot === 2 && os[0].gd.d === true, os[0]);
/* filtros */
reset({ alu: { 'a-1': { cat: '5', genero: 'caballero', obj: 'comp' } }, ag: { i1: { clases: { c1: { dia: 0, desde: '2026-12-01', hora: '18:00', sede: 's1', alumnos: ['a-1'] } }, exc: {} } } });
const o1 = R.occ(LUN)[0];
const f = (x) => { S.f = { sede: '', inst: '', cat: '', rama: '', estilo: '', ...x }; return R.pass(o1); };
ok('pass: sin filtros pasa', f({}));
ok('pass: sede / instructor', f({ sede: 's1', inst: 'i1' }) && !f({ sede: 's2' }) && !f({ inst: 'i2' }));
ok('pass: categoría 5 (5ta cab) sí, 4 no', f({ cat: '5' }) && !f({ cat: '4' }));
ok('pass: "Juega en" caballeros sí, damas no', f({ rama: 'c' }) && !f({ rama: 'd' }));
ok('pass: objetivo comp sí, recr no', f({ estilo: 'comp' }) && !f({ estilo: 'recr' }));

/* ---------- canchas y ocupación ---------- */
reset({ cfg: { ...DEF, sedes: [{ id: 's1', nombre: 'Norte', n: 2 }, { id: 's2', nombre: 'Sur', canchas: [{ id: 'x' }, { id: 'y' }, { id: 'z' }] }, { id: 's3', nombre: 'Libre' }] } });
ok('capOf: n manda; si no hay n cuenta las canchas; sin dato = 0 (sin límite)', R.capOf('s1') === 2 && R.capOf('s2') === 3 && R.capOf('s3') === 0 && R.capOf('nada') === 0);
const cl = (hora, extra = {}) => ({ dia: 0, desde: '2026-12-01', hora, sede: 's1', alumnos: [], ...extra });
S.ag = {
  i1: { clases: { a: cl('18:00'), b: cl('19:30'), e: cl('18:00', { hasta: '2026-12-07' }) }, exc: {} },
  i2: { clases: { c: cl('18:30'), d: cl('19:00', { sede: 's2' }) }, exc: {} }
};
ok('ocupadas: lunes 7 a las 18:30 hay 3 turnos que se pisan (a, c y e)', R.ocupadas(LUN, '18:30', 's1') === 3, R.ocupadas(LUN, '18:30', 's1'));
ok('ocupadas: lunes 14 e ya terminó ("hasta" 7-dic) → 2', R.ocupadas(LUN2, '18:30', 's1') === 2, R.ocupadas(LUN2, '18:30', 's1'));
ok('ocupadas: un turno que empieza justo cuando otro termina no se pisa (19:30 vs 18:30)', R.solapa('19:30', '18:30') === false);
ok('ocupadas: skipCid ignora el turno que se está editando', R.ocupadas(LUN2, '18:30', 's1', 'a') === 1);
ok('ocupadas: otra sede no cuenta', R.ocupadas(LUN2, '18:30', 's2') === 1 && R.ocupadas(LUN2, '18:30', 's3') === 0);
S.ag.i2.exc = { ['c|' + LUN2]: { cancelada: true } };
ok('ocupadas: un turno cancelado libera la cancha', R.ocupadas(LUN2, '18:30', 's1') === 1);
/* el bloqueo se controla esa fecha y las 8 semanas siguientes (el bucle está en el diálogo de clase; acá se prueba lo que mide cada fecha) */
reset({ cfg: { ...DEF, sedes: [{ id: 's1', nombre: 'Norte', n: 1 }] }, ag: { i1: { clases: { a: cl('18:00') }, exc: {} } } });
const fechas = [...Array(9).keys()].map(w => { const x = new Date(2026, 11, 14 + 7 * w); return x.getFullYear() + '-' + String(x.getMonth() + 1).padStart(2, '0') + '-' + String(x.getDate()).padStart(2, '0'); });
ok('canchas (1 cancha): un turno semanal ocupa la cancha las 9 fechas controladas (esa y 8 semanas más)', fechas.every(f2 => R.ocupadas(f2, '18:00', 's1') >= R.capOf('s1')), fechas);
S.ag.i1.clases.a.hasta = '2026-12-28';
ok('canchas: si el turno existente termina antes, esas semanas quedan libres', R.ocupadas('2026-12-28', '18:00', 's1') === 1 && R.ocupadas('2027-01-04', '18:00', 's1') === 0);

console.log(`\n${bien}/${n} OK`);
process.exit(bien === n ? 0 : 1);
