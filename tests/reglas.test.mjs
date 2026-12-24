// tests/reglas.test.mjs — pruebas rápidas de js/reglas.js, SIN navegador (solo Node).
// Uso:  node --no-warnings tests/reglas.test.mjs      (o:  npm run test:reglas)
// Cada chequeo imprime OK o FAIL; al final "N/M OK" y sale con código 1 si algo falla.
// Los valores esperados salen de lo que hace la app hoy (mismo código que tenía index.html en la 1.2.0).
import { estado, CONFIG_POR_DEFECTO } from '../js/estado.js?v=1.4.1';
import * as R from '../js/reglas.js?v=1.4.1';
import * as C from '../js/canchas.js?v=1.4.1';

let n = 0, bien = 0;
const ok = (nombre, cond, dato) => { n++; if (cond) { bien++; console.log('OK   ' + nombre); } else console.log('FAIL ' + nombre + (dato !== undefined ? '  → ' + JSON.stringify(dato) : '')); };
const igual = (nombre, real, esperado) => ok(nombre, JSON.stringify(real) === JSON.stringify(esperado), { real, esperado });
/* deja estado en un estado limpio y conocido antes de cada grupo de chequeos */
const reset = (extra = {}) => { Object.assign(estado, { config: { ...CONFIG_POR_DEFECTO }, agendas: {}, alumnos: {}, alumnosPublicos: {}, vistaPublica: false, rol: 'admin', miIdInstructor: null, correoEsEditor: true, filtros: { sede: '', instructor: '', categoria: '', juegaEn: '', objetivo: '' } }, extra); };

/* ---------- nivel del turno ---------- */
reset({
  alumnos: {
    'a-1': { cat: '5', genero: 'caballero', obj: 'comp' },
    'a-2': { cat: '5', genero: 'dama', obj: 'comp' },
    'a-3': { cat: '9', genero: 'dama', obj: 'recr' },
    'a-4': { cat: '3', genero: 'caballero', obj: 'recr' },
    'a-5': { cat: '4', genero: 'caballero' }
  }
});
igual('nivel: valor ajustado (dama +1, tope 9)', ['a-1', 'a-2', 'a-3'].map(x => R.valorPorId(x)), [5, 6, 9]);
let nv = R.nivelDelGrupo(['a-1', 'a-2']);
ok('nivel: 5 cab + 5 dama = promedio 5,5 → redondea a 6 (6ta cab)', nv.cv === 6 && nv.avg === 5.5 && !nv.dam && R.etiquetaDeNivel(nv) === '6ta cab', nv);
nv = R.nivelDelGrupo(['a-2']);
ok('nivel: todas damas → escala damas ("5ta dam", solo staff)', nv.dam && nv.dv === 5 && R.etiquetaDeNivel(nv) === '5ta dam' && R.numeroDeNivel(nv) === 5, nv);
ok('nivel: Inicial con dama no pasa de 9', R.etiquetaDeNivel(R.nivelDelGrupo(['a-3'])) === 'Inicial dam' && R.nivelDelGrupo(['a-3']).cv === 9);
ok('nivel: sin alumnos con categoría → null', R.nivelDelGrupo([]) === null && R.nivelDelGrupo(['a-x']) === null);
ok('nivel: nivelComoCategoria da nombre y color', R.nivelComoCategoria(R.nivelDelGrupo(['a-1'])).nombre === '5ta cab' && /^#/.test(R.nivelComoCategoria(R.nivelDelGrupo(['a-1'])).color));
reset({ vistaPublica: true, rol: 'alumno', alumnosPublicos: { 'a-1': { nv: 5 }, 'a-2': { nv: 6 } } });
nv = R.nivelDelGrupo(['a-2']);
ok('nivel (vista alumno): usa el nv de la ficha pública y siempre escala cab', nv.cv === 6 && !nv.dam && R.etiquetaDeNivel(nv) === '6ta cab', nv);

/* ---------- dispersión ---------- */
reset({ alumnos: { 'a-1': { cat: '5', genero: 'caballero' }, 'a-4': { cat: '3', genero: 'caballero' }, 'a-5': { cat: '4', genero: 'caballero' } } });
let d = R.dispersionDelGrupo(['a-1', 'a-4']);
ok('dispersión: 5 y 3 (2 de diferencia) → aviso', d && d.min === 3 && d.max === 5 && d.dif === 2, d);
ok('dispersión: texto del aviso', R.textoDispersion(d) === 'Niveles dispares: de 5ta a 3ra cab', R.textoDispersion(d));
ok('dispersión: 5 y 4 (1 de diferencia) → sin aviso', R.dispersionDelGrupo(['a-1', 'a-5']) === null);
ok('dispersión: un solo alumno → sin aviso', R.dispersionDelGrupo(['a-1']) === null);
estado.vistaPublica = true;
ok('dispersión: la vista alumno nunca la ve', R.dispersionDelGrupo(['a-1', 'a-4']) === null);

/* ---------- objetivo y cupo ---------- */
reset({ alumnos: { 'a-1': { obj: 'comp' }, 'a-2': { obj: 'comp' }, 'a-3': { obj: 'recr' }, 'a-4': {} } });
ok('objetivo: todos competitivo → comp', R.objetivoDeGrupo(['a-1', 'a-2']) === 'comp');
ok('objetivo: mezcla → mix', R.objetivoDeGrupo(['a-1', 'a-3']) === 'mix');
ok('objetivo: nadie lo tiene cargado → vacío', R.objetivoDeGrupo(['a-4']) === '' && R.objetivoDeGrupo([]) === '');
igual('cupo: sin dato, 0, 2, "3", 9', [undefined, { cupo: 0 }, { cupo: 2 }, { cupo: '3' }, { cupo: 9 }].map(c => R.cupoDeClase(c)), [4, 4, 2, 3, 4]);

/* ---------- horarios cada 30 minutos ---------- */
ok('horaAMinutos / minutosAHora: "18:30" ⇄ 1110', R.horaAMinutos('18:30') === 1110 && R.minutosAHora(1110) === '18:30' && R.horaAMinutos('') === 0);
ok('seSuperponen: 18:00 y 18:30 se pisan; 18:00 y 19:00 no', R.seSuperponen('18:00', '18:30') && !R.seSuperponen('18:00', '19:00') && R.seSuperponen('18:30', '18:00'));
reset({ config: { ...CONFIG_POR_DEFECTO, horaInicio: 7, horaFin: 9 } });
igual('horariosPosibles: de 7 a 9 cada 30 min, el último entra antes del cierre', R.horariosPosibles(), ['07:00', '07:30', '08:00']);
igual('horasEnPunto: horas en punto', R.horasEnPunto(), ['07:00', '08:00']);
igual('textoHoraFranja: 8 → "08", 8,5 → "08:30"', [R.textoHoraFranja(8), R.textoHoraFranja(8.5)], ['08', '08:30']);

/* ---------- franjas y permisos ---------- */
const z = { dia: 0, desde: 8, hasta: 10, sede: '' };
ok('franja: turno 8:00 lunes entra', R.franjaCubre(z, 0, 480, 's1'));
ok('franja: turno 9:00 (termina 10:00) entra', R.franjaCubre(z, 0, 540, 's1'));
ok('franja: turno 9:30 (termina 10:30) NO entra', !R.franjaCubre(z, 0, 570, 's1'));
ok('franja: con tramo=true alcanza con tocarla (rayado)', R.franjaCubre(z, 0, 570, 's1', true));
ok('franja: otro día NO', !R.franjaCubre(z, 1, 480, 's1'));
ok('franja con sede concreta solo habilita esa sede', R.franjaCubre({ ...z, sede: 's2' }, 0, 480, 's2') && !R.franjaCubre({ ...z, sede: 's2' }, 0, 480, 's1'));
reset({ agendas: { i1: { franjas: [z], clases: {} } }, rol: 'inst', miIdInstructor: 'i1', correoEsEditor: false });
ok('permitidoEnFranja: lunes 7-dic 9:00 sí, 9:30 no, martes no', R.permitidoEnFranja('i1', '2026-12-07', '09:00', '') && !R.permitidoEnFranja('i1', '2026-12-07', '09:30', '') && !R.permitidoEnFranja('i1', '2026-12-08', '09:00', ''));
ok('puedeEditar: el instructor solo lo suyo', R.puedeEditar('i1') && !R.puedeEditar('i2') && !R.puedeEditar(''));
ok('puedeCrear: instructor con franjas sí; sin franjas no', R.puedeCrear() && (estado.agendas.i1.franjas = [], !R.puedeCrear()));
estado.rol = 'admin'; estado.agendas = {};
ok('puedeCrear / puedeEditar: el Editor edita todo, pero crea solo si hay instructores', !R.puedeCrear() && R.puedeEditar('cualquiera') && (estado.agendas = { i1: {} }, R.puedeCrear()));
ok('esStaff / esEditorInstructor', R.esStaff() && (estado.rol = 'alumno', !R.esStaff()) && (estado.rol = 'admin', estado.correoEsEditor = true, estado.miIdInstructor = 'i1', R.esEditorInstructor()));
reset({ agendas: { i1: { franjas: [z] }, i2: { franjas: [] } } });
ok('horaCubierta: lunes 9:00 está cubierta; con filtro de otro instructor no', R.horaCubierta('2026-12-07', '09:00') && (estado.filtros.instructor = 'i2', !R.horaCubierta('2026-12-07', '09:00')));

/* ---------- cancelaciones ---------- */
reset();
const T = (a, m, dd, h, mi = 0) => new Date(a, m - 1, dd, h, mi, 0, 0).getTime();
ok('cancelación: por defecto d17', R.reglaCancelacion() === 'd17' && R.textoReglaCancelacion('d17') === 'Hasta las 17:00 del día anterior');
ok('cancelación d17: el límite es 17:00 del día anterior', R.limiteCancelacion('2026-12-10', '18:00') === T(2026, 12, 9, 17), new Date(R.limiteCancelacion('2026-12-10', '18:00')));
ok('cancelación d17: clase a las 10:00 → mismo límite (17:00 del día anterior)', R.limiteCancelacion('2026-12-10', '10:00') === T(2026, 12, 9, 17));
const ahora = Date.now;
Date.now = () => T(2026, 12, 9, 16, 59);
ok('cancelación: 16:59 del día anterior → se puede avisar (sin cargo)', R.aunSePuedeAvisar('2026-12-10', '18:00'));
Date.now = () => T(2026, 12, 9, 17, 0);
ok('cancelación: 17:00 en punto → ya no (se abona 50 %)', !R.aunSePuedeAvisar('2026-12-10', '18:00'));
Date.now = () => T(2026, 12, 10, 18, 30);
ok('cancelación: clase iniciada → ya no (100 %); minutosHastaClase negativo', !R.aunSePuedeAvisar('2026-12-10', '18:00') && R.minutosHastaClase('2026-12-10', '18:00') === -30);
Date.now = () => T(2026, 12, 10, 17, 0);
ok('minutosHastaClase: faltan 60 minutos', R.minutosHastaClase('2026-12-10', '18:00') === 60);
Date.now = ahora;
estado.config.cancel = 'h24';
ok('cancelación h24: 24 h antes del inicio', R.reglaCancelacion() === 'h24' && R.limiteCancelacion('2026-12-10', '18:30') === T(2026, 12, 9, 18, 30) && R.textoReglaCancelacion('h24') === 'Hasta 24 h antes de la clase');
estado.config.cancel = '0';
ok('cancelación "0": hasta que empieza', R.limiteCancelacion('2026-12-10', '18:00') === T(2026, 12, 10, 18) && R.textoReglaCancelacion('0') === 'Hasta que empieza la clase');
estado.config.cancel = 'basura';
ok('cancelación: regla inválida vuelve a d17', R.reglaCancelacion() === 'd17');
estado.config.cancel = undefined;
ok('política: el texto estándar menciona 50 % y 100 %', /50%/.test(R.textoPolitica()) && /100%/.test(R.textoPolitica()) && R.textoPolitica() === R.POLITICA_POR_DEFECTO);
estado.config.politica = '  Mi texto  ';
ok('política: el texto del Editor reemplaza al estándar', R.textoPolitica() === 'Mi texto');

/* ---------- ocurrencias de clases (clasesDelDia) y filtros ---------- */
const LUN = '2026-12-07', LUN2 = '2026-12-14';
reset({
  alumnos: { 'a-1': { cat: '5', genero: 'caballero', obj: 'comp' }, 'a-2': { cat: '5', genero: 'dama', obj: 'comp' }, 'a-3': { cat: '3', genero: 'dama', obj: 'recr' } },
  agendas: {
    i1: {
      clases: {
        c1: { dia: 0, desde: '2026-12-01', hora: '18:00', sede: 's1', cupo: 3, alumnos: ['a-1', 'a-2'] },
        c2: { dia: 0, desde: '2026-12-01', hasta: '2026-12-10', hora: '19:30', sede: 's1', alumnos: [] }
      },
      exc: { ['c1|' + LUN]: { ausentes: ['a-2'], extra: ['a-3'] }, ['c2|' + LUN]: { cancelada: true } }
    }
  }
});
let os = R.clasesDelDia(LUN).sort((a, b) => a.idClase.localeCompare(b.idClase));
ok('clasesDelDia: lunes 7 hay 2 clases (c1 y c2)', os.length === 2 && os[0].idClase === 'c1', os.map(o => o.idClase));
const c1 = os[0];
igual('clasesDelDia: fijos, ausentes y esporádicos de c1', [c1.fijos, c1.ausentes, c1.esporadicos, c1.cantidad, c1.cantidadFijos, c1.cantidadEsporadicos], [['a-1'], ['a-2'], ['a-3'], 2, 1, 1]);
ok('clasesDelDia: nivel y objetivo calculados con los que van (a-1 y a-3)', c1.nivel.cv === 5 && c1.objetivo === 'mix' && c1.generos.d === true && c1.generos.c === true, [c1.nivel, c1.objetivo, c1.generos]);
ok('clasesDelDia: c2 cancelada ese día', os[1].cancelada === true);
os = R.clasesDelDia(LUN2);
ok('clasesDelDia: lunes 14 solo c1 ("hasta" 10-dic corta c2), sin excepciones', os.length === 1 && os[0].idClase === 'c1' && os[0].ausentes.length === 0 && os[0].fijos.length === 2, os.map(o => o.idClase));
ok('clasesDelDia: un martes no hay clases', R.clasesDelDia('2026-12-08').length === 0);
ok('clasesDelDia: antes de "desde" no hay clases', R.clasesDelDia('2026-11-30').length === 0);
/* vista alumno: lee la copia pública (sin nombres) */
reset({
  vistaPublica: true, rol: 'alumno', alumnosPublicos: { 'a-1': { nv: 5 } },
  agendas: { i1: { _pub: true, clases: { c1: { dia: 0, desde: '2026-12-01', hora: '18:00', sede: 's1', n: 2, ids: ['a-1'], gd: { d: true, c: true } } }, exc: { ['c1|' + LUN]: { n: 1, aus: [], extra: [] } } } }
});
os = R.clasesDelDia(LUN);
ok('clasesDelDia (vista alumno): usa n e ids de la copia pública', os.length === 1 && os[0].cantidad === 1 && os[0].totalFijos === 2 && os[0].generos.d === true, os[0]);
/* filtros */
reset({ alumnos: { 'a-1': { cat: '5', genero: 'caballero', obj: 'comp' } }, agendas: { i1: { clases: { c1: { dia: 0, desde: '2026-12-01', hora: '18:00', sede: 's1', alumnos: ['a-1'] } }, exc: {} } } });
const o1 = R.clasesDelDia(LUN)[0];
const f = (x) => { estado.filtros = { sede: '', instructor: '', categoria: '', juegaEn: '', objetivo: '', ...x }; return R.pasaFiltros(o1); };
ok('pasaFiltros: sin filtros pasa', f({}));
ok('pasaFiltros: sede / instructor', f({ sede: 's1', instructor: 'i1' }) && !f({ sede: 's2' }) && !f({ instructor: 'i2' }));
ok('pasaFiltros: categoría 5 (5ta cab) sí, 4 no', f({ categoria: '5' }) && !f({ categoria: '4' }));
ok('pasaFiltros: "Juega en" caballeros sí, damas no', f({ juegaEn: 'c' }) && !f({ juegaEn: 'd' }));
ok('pasaFiltros: objetivo comp sí, recr no', f({ objetivo: 'comp' }) && !f({ objetivo: 'recr' }));

/* ---------- canchas y ocupación ---------- */
reset({ config: { ...CONFIG_POR_DEFECTO, sedes: [{ id: 's1', nombre: 'Norte', n: 2 }, { id: 's2', nombre: 'Sur', canchas: [{ id: 'x' }, { id: 'y' }, { id: 'z' }] }, { id: 's3', nombre: 'Libre' }] } });
ok('canchasDeSede: n manda; si no hay n cuenta las canchas; sin dato = 0 (sin límite)', R.canchasDeSede('s1') === 2 && R.canchasDeSede('s2') === 3 && R.canchasDeSede('s3') === 0 && R.canchasDeSede('nada') === 0);
const cl = (hora, extra = {}) => ({ dia: 0, desde: '2026-12-01', hora, sede: 's1', alumnos: [], ...extra });
estado.agendas = {
  i1: { clases: { a: cl('18:00'), b: cl('19:30'), e: cl('18:00', { hasta: '2026-12-07' }) }, exc: {} },
  i2: { clases: { c: cl('18:30'), d: cl('19:00', { sede: 's2' }) }, exc: {} }
};
ok('canchasOcupadas: lunes 7 a las 18:30 hay 3 turnos que se pisan (a, c y e)', R.canchasOcupadas(LUN, '18:30', 's1') === 3, R.canchasOcupadas(LUN, '18:30', 's1'));
ok('canchasOcupadas: lunes 14 e ya terminó ("hasta" 7-dic) → 2', R.canchasOcupadas(LUN2, '18:30', 's1') === 2, R.canchasOcupadas(LUN2, '18:30', 's1'));
ok('canchasOcupadas: un turno que empieza justo cuando otro termina no se pisa (19:30 vs 18:30)', R.seSuperponen('19:30', '18:30') === false);
ok('canchasOcupadas: skipCid ignora el turno que se está editando', R.canchasOcupadas(LUN2, '18:30', 's1', 'a') === 1);
ok('canchasOcupadas: otra sede no cuenta', R.canchasOcupadas(LUN2, '18:30', 's2') === 1 && R.canchasOcupadas(LUN2, '18:30', 's3') === 0);
estado.agendas.i2.exc = { ['c|' + LUN2]: { cancelada: true } };
ok('canchasOcupadas: un turno cancelado libera la cancha', R.canchasOcupadas(LUN2, '18:30', 's1') === 1);
/* el bloqueo se controla esa fecha y las 8 semanas siguientes (el bucle está en el diálogo de clase; acá se prueba lo que mide cada fecha) */
reset({ config: { ...CONFIG_POR_DEFECTO, sedes: [{ id: 's1', nombre: 'Norte', n: 1 }] }, agendas: { i1: { clases: { a: cl('18:00') }, exc: {} } } });
const fechas = [...Array(9).keys()].map(w => { const x = new Date(2026, 11, 14 + 7 * w); return x.getFullYear() + '-' + String(x.getMonth() + 1).padStart(2, '0') + '-' + String(x.getDate()).padStart(2, '0'); });
ok('canchas (1 cancha): un turno semanal ocupa la cancha las 9 fechas controladas (esa y 8 semanas más)', fechas.every(f2 => R.canchasOcupadas(f2, '18:00', 's1') >= R.canchasDeSede('s1')), fechas);
estado.agendas.i1.clases.a.hasta = '2026-12-28';
ok('canchas: si el turno existente termina antes, esas semanas quedan libres', R.canchasOcupadas('2026-12-28', '18:00', 's1') === 1 && R.canchasOcupadas('2027-01-04', '18:00', 's1') === 0);

/* ---------- tipo de falta (1.4.0 · C1) ---------- */
/* clase jueves 10-dic-2026 a las 18:00; se pasa 'ahora' a mano */
const reglasCancel = { d17: ['d17', T(2026, 12, 9, 16, 59), T(2026, 12, 9, 17, 0), T(2026, 12, 10, 17, 59), T(2026, 12, 10, 18, 0)],
  h24: ['h24', T(2026, 12, 9, 17, 59), T(2026, 12, 9, 18, 0), T(2026, 12, 10, 17, 59), T(2026, 12, 10, 18, 0)],
  cero: ['0', T(2026, 12, 9, 12, 0), T(2026, 12, 10, 17, 59), T(2026, 12, 10, 17, 59), T(2026, 12, 10, 18, 0)] };
for (const [nombre, [regla, antes, enLimite, justoAntes, inicio]] of Object.entries(reglasCancel)) {
  reset({ config: { ...CONFIG_POR_DEFECTO, cancel: regla } });
  const def = ahoraX => R.tipoDeFaltaPorDefecto('2026-12-10', '18:00', ahoraX);
  igual('tipo de falta por defecto (' + nombre + '): antes del plazo = ok', def(antes), 'ok');
  igual('tipo de falta por defecto (' + nombre + '): en el límite y hasta el inicio', [def(enLimite), def(justoAntes)], nombre === 'cero' ? ['ok', 'ok'] : ['tarde', 'tarde']);
  igual('tipo de falta por defecto (' + nombre + '): a la hora de inicio y después = sin', [def(inicio), def(inicio + 3600000)], ['sin', 'sin']);
}
reset({ config: { ...CONFIG_POR_DEFECTO, cancel: 'd17' } });
igual('tipo de falta por defecto: clase a las 18:30 (media hora)', [R.tipoDeFaltaPorDefecto('2026-12-10', '18:30', T(2026, 12, 10, 18, 29)), R.tipoDeFaltaPorDefecto('2026-12-10', '18:30', T(2026, 12, 10, 18, 30))], ['tarde', 'sin']);
igual('tipo de falta por defecto: clase de la semana pasada = sin', R.tipoDeFaltaPorDefecto('2026-12-03', '18:00', T(2026, 12, 10, 9)), 'sin');
{
  const Z = { idInstructor: 'i1', ausentes: ['a-1', 'a-2', 'a-3'], aviso: { 'a-2': 'tarde', 'a-3': 'sin' } };
  igual('tipoDeFalta: sin dato = ok; con dato = tarde / sin', [R.tipoDeFalta(Z, 'a-1'), R.tipoDeFalta(Z, 'a-2'), R.tipoDeFalta(Z, 'a-3')], ['ok', 'tarde', 'sin']);
  igual('tipoDeFalta: un alumno que no está ausente devuelve null', R.tipoDeFalta(Z, 'a-9'), null);
  igual('tipoDeFalta: ocurrencia sin campo aviso (falta vieja) = ok', R.tipoDeFalta({ ausentes: ['a-1'] }, 'a-1'), 'ok');
}
reset({
  alumnos: { 'a-1': { cat: '5', genero: 'caballero', obj: 'comp' }, 'a-2': { cat: '5', genero: 'dama', obj: 'comp' } },
  agendas: { i1: { clases: { c1: { dia: 0, desde: '2026-12-01', hora: '18:00', sede: 's1', alumnos: ['a-1', 'a-2'] } }, exc: { ['c1|' + LUN]: { ausentes: ['a-2'], aviso: { 'a-2': 'tarde' }, extra: [] } } },
    i2: { _pub: true, clases: { c9: { dia: 0, desde: '2026-12-01', hora: '19:00', sede: 's1', n: 1, ids: ['a-1'] } }, exc: { ['c9|' + LUN]: { aus: ['a-1'], extra: [] } } } }
});
{
  const priv = R.clasesDelDia(LUN).find(o => o.idInstructor === 'i1'), pub = R.clasesDelDia(LUN).find(o => o.idInstructor === 'i2');
  igual('clasesDelDia: la ocurrencia trae aviso (agenda privada) y {} en la pública', [priv.aviso, pub.aviso], [{ 'a-2': 'tarde' }, {}]);
  igual('tipoDeFalta con clasesDelDia: a-2 tarde', R.tipoDeFalta(priv, 'a-2'), 'tarde');
}

/* ---------- precios y membresía (1.4.0 · C2) ---------- */
const LISTA_DIC = {
  desde: '2026-12', desc: [10, 15, 20],
  sedes: { s1: [{ desde: '07:00', hasta: '15:00', p: [25, 15, 13, null] }, { desde: '15:00', hasta: '17:30', p: [30, 18, 15, 12] }], s2: [{ desde: '08:00', hasta: '12:00', p: [20, 12, 10, 8] }] }
};
const LISTA_MAR = { desde: '2027-03', desc: [5, 10, 15], sedes: { s1: [{ desde: '07:00', hasta: '23:00', p: [40, 22, 18, 15] }] } };
reset({ config: { ...CONFIG_POR_DEFECTO, precios: [LISTA_MAR, LISTA_DIC] } });
igual('mesDe: "2026-12-05" → "2026-12"', [R.mesDe('2026-12-05'), R.mesDe('2027-01-31'), R.mesDe('')], ['2026-12', '2027-01', '']);
igual('listaDePrecios: ordena aunque estén desordenadas; mes sin lista anterior = null', [R.listasDePrecios().map(l => l.desde), R.listaDePrecios('2026-11')], [['2026-12', '2027-03'], null]);
igual('listaDePrecios: rige la última con desde <= mes (dic, ene, feb → dic; mar y después → mar)', ['2026-12', '2027-01', '2027-02', '2027-03', '2028-01'].map(m => R.listaDePrecios(m).desde), ['2026-12', '2026-12', '2026-12', '2027-03', '2027-03']);
reset({ config: { ...CONFIG_POR_DEFECTO } });
igual('listaDePrecios: sin config.precios → null y sin listas', [R.listaDePrecios('2026-12'), R.listasDePrecios()], [null, []]);
reset({ config: { ...CONFIG_POR_DEFECTO, precios: [LISTA_DIC, LISTA_MAR] } });
igual('tramoDeClase: bordes (07:00 y 14:30 entran al 1.º; 15:00 ya es del 2.º; 17:30 sin tramo)', ['07:00', '14:30', '15:00', '17:00', '17:30', '06:30'].map(h => R.tramoDeClase('s1', h, '2026-12')?.p[0] ?? null), [25, 25, 30, 30, null, null]);
ok('tramoDeClase: clase de 14:30 a 15:30 usa el tramo donde EMPIEZA (14:30)', R.tramoDeClase('s1', '14:30', '2026-12').hasta === '15:00');
igual('tramoDeClase: sede sin tramos, sede inexistente = null', [R.tramoDeClase('s3', '09:00', '2026-12'), R.tramoDeClase('zz', '09:00', '2026-12')], [null, null]);
igual('tramoDeClase: una lista FUTURA no rige antes de su mes (feb todavía usa la de dic)', [R.tramoDeClase('s1', '09:00', '2027-02').p[0], R.tramoDeClase('s1', '09:00', '2027-03').p[0]], [25, 40]);
igual('precioDeClase: 1 persona = 25 (total 25); 2 = 15 c/u (30); 3 = 13 c/u (39)', [1, 2, 3].map(n => R.precioDeClase('s1', '09:00', n, '2026-12-10')), [{ porPersona: 25, total: 25 }, { porPersona: 15, total: 30 }, { porPersona: 13, total: 39 }]);
igual('precioDeClase: cantidad sin precio (null) = null; 0 o 5 personas = null', [R.precioDeClase('s1', '09:00', 4, '2026-12-10'), R.precioDeClase('s1', '09:00', 0, '2026-12-10'), R.precioDeClase('s1', '09:00', 5, '2026-12-10')], [null, null, null]);
igual('precioDeClase: hora y media y otro tramo (16:30, 4 personas = 12 c/u → 48)', R.precioDeClase('s1', '16:30', 4, '2026-12-10'), { porPersona: 12, total: 48 });
igual('precioDeClase: por sede (s2 a las 09:00 = 20) y fuera de tramo = null', [R.precioDeClase('s2', '09:00', 1, '2026-12-10')?.total, R.precioDeClase('s2', '13:00', 1, '2026-12-10')], [20, null]);
igual('precioDeClase: el precio depende del mes de la fecha (feb = lista de dic, mar = lista de mar)', [R.precioDeClase('s1', '09:00', 1, '2027-02-28').total, R.precioDeClase('s1', '09:00', 1, '2027-03-01').total], [25, 40]);
igual('precioDeClase: precio 0 es válido; texto o vacío no', [{ p: [0] }, { p: [''] }, { p: ['x'] }].map(t => { reset({ config: { ...CONFIG_POR_DEFECTO, precios: [{ desde: '2026-12', sedes: { s1: [{ desde: '07:00', hasta: '08:00', ...t }] } }] } }); return R.precioDeClase('s1', '07:00', 1, '2026-12-01'); }), [{ porPersona: 0, total: 0 }, null, null]);
/* turnos fijos por semana */
reset({
  config: { ...CONFIG_POR_DEFECTO, precios: [LISTA_DIC] },
  agendas: {
    i1: { clases: { c1: { dia: 0, desde: '2026-11-30', hora: '18:00', sede: 's1', alumnos: ['a-1', 'a-2'] }, c2: { dia: 2, desde: '2026-11-30', hora: '18:00', sede: 's1', alumnos: ['a-1'] },
      c3: { dia: 4, desde: '2026-11-30', hasta: '2026-12-04', hora: '18:00', sede: 's1', alumnos: ['a-1'] }, c4: { dia: 5, desde: '2026-12-20', hora: '10:00', sede: 's1', alumnos: ['a-1'] },
      c5: { tipo: 'esp', fecha: '2026-12-10', hora: '10:00', sede: 's1', alumnos: ['a-1'] } }, exc: { 'c1|2026-12-07': { extra: ['a-3'] } } },
    i2: { clases: { d1: { dia: 1, desde: '2026-11-30', hora: '19:00', sede: 's1', alumnos: ['a-1', 'a-3'] } }, exc: {} }
  }
});
igual('turnosFijosPorSemana: suma de todos los instructores (c1, c2, d1 = 3); baja (c3), futuro (c4) y suelto (c5) no cuentan', R.turnosFijosPorSemana('a-1', '2026-12-10'), 3);
igual('turnosFijosPorSemana: el turno que ya terminó no cuenta; el que todavía no empezó cuenta cuando llega su fecha', [R.turnosFijosPorSemana('a-1', '2026-12-03'), R.turnosFijosPorSemana('a-1', '2026-12-21')], [4, 4]);
igual('turnosFijosPorSemana: esporádico (exc.extra) no cuenta; sin turnos = 0; otro alumno', [R.turnosFijosPorSemana('a-3', '2026-12-10'), R.turnosFijosPorSemana('a-9', '2026-12-10'), R.turnosFijosPorSemana('a-2', '2026-12-10')], [1, 0, 1]);
/* descuento */
igual('descuentoMembresia: 0, 1, 2, 3 y 5 turnos (0 / 10 / 15 / 20 / 20)', [0, 1, 2, 3, 5].map(n => R.descuentoMembresia(n, '2026-12-10')), [0, 10, 15, 20, 20]);
reset({ config: { ...CONFIG_POR_DEFECTO, precios: [LISTA_DIC, LISTA_MAR] } });
igual('descuentoMembresia: usa los % de la lista del mes (mar: 5 / 10 / 15)', [1, 2, 3].map(n => R.descuentoMembresia(n, '2027-03-02')), [5, 10, 15]);
reset({ config: { ...CONFIG_POR_DEFECTO } });
igual('descuentoMembresia: sin lista = 0', R.descuentoMembresia(3, '2026-12-10'), 0);
/* membresía vigente */
const MEM = { membresias: [{ desde: '2026-11-03', hasta: '2026-11-30' }, { desde: '2027-01-01', hasta: '' }] };
igual('membresiaVigente: borde desde / hasta (3/11 y 30/11 sí; 2/11 y 1/12 no)', ['2026-11-02', '2026-11-03', '2026-11-30', '2026-12-01'].map(f => !!R.membresiaVigente(MEM, f)), [false, true, true, false]);
igual('membresiaVigente: período abierto (hasta vacío) vale desde su fecha en adelante', ['2026-12-31', '2027-01-01', '2030-05-05'].map(f => !!R.membresiaVigente(MEM, f)), [false, true, true]);
igual('membresiaVigente: sin campo, vacío o alumno inexistente = null', [R.membresiaVigente({}, '2026-12-01'), R.membresiaVigente({ membresias: [] }, '2026-12-01'), R.membresiaVigente(undefined, '2026-12-01')], [null, null, null]);
/* tramos inválidos */
const T1 = (desde, hasta, p = [1, 2, 3, 4]) => ({ desde, hasta, p });
igual('validarTramos: bien (con tramos pegados 07-15 y 15-17:30, y sin tramos)', [R.validarTramos([T1('07:00', '15:00'), T1('15:00', '17:30')]), R.validarTramos([]), R.validarTramos(undefined)], ['', '', '']);
igual('validarTramos: desde igual o mayor que hasta', [R.validarTramos([T1('09:00', '09:00')]), R.validarTramos([T1('10:00', '09:00')])], ['Cada tramo tiene que terminar después de empezar', 'Cada tramo tiene que terminar después de empezar']);
igual('validarTramos: superpuestos (aunque estén desordenados) y un solo minuto de pisada', [R.validarTramos([T1('12:00', '15:00'), T1('07:00', '13:00')]), R.validarTramos([T1('07:00', '15:00'), T1('14:30', '16:00')])], ['Los tramos de una sede no pueden superponerse', 'Los tramos de una sede no pueden superponerse']);
igual('validarTramos: precios decimales, negativos o con texto dan error; vacíos, null y 0 no', [R.validarTramos([T1('07:00', '08:00', [1.5, 2, 3, 4])]), R.validarTramos([T1('07:00', '08:00', [-1])]), R.validarTramos([T1('07:00', '08:00', ['abc'])]), R.validarTramos([T1('07:00', '08:00', ['', null, 0, '7'])])], ['Los precios son números enteros, sin decimales ni negativos', 'Los precios son números enteros, sin decimales ni negativos', 'Los precios son números enteros, sin decimales ni negativos', '']);
igual('validarTramos: sin hora elegida', R.validarTramos([T1('', '08:00')]), 'Elegí desde y hasta en cada tramo');
/* activar / desactivar membresía */
igual('aplicarPago: por clase sin membresía = no cambia nada', R.aplicarPago([], 'clase', '', '2026-12-03'), { membresias: [], error: '' });
igual('aplicarPago: activar crea un período abierto desde la fecha', R.aplicarPago(undefined, 'membresia', '2026-12-03', '2026-12-03'), { membresias: [{ desde: '2026-12-03', hasta: '' }], error: '' });
igual('aplicarPago: activar sin mes elegido da error', R.aplicarPago([], 'membresia', '', '2026-12-03').error, 'Elegí desde qué mes tiene membresía');
igual('aplicarPago: desactivar cierra al último día del mes actual (sigue hasta fin de mes)', R.aplicarPago([{ desde: '2026-11-03', hasta: '' }], 'clase', '', '2026-12-10').membresias, [{ desde: '2026-11-03', hasta: '2026-12-31' }]);
igual('aplicarPago: desactivar un período que todavía no empezó lo borra', R.aplicarPago([{ desde: '2027-01-05', hasta: '' }], 'clase', '', '2026-12-10').membresias, []);
igual('aplicarPago: reactivar en el mismo mes borra el hasta del último período', R.aplicarPago([{ desde: '2026-11-03', hasta: '2026-12-31' }], 'membresia', '2026-12-15', '2026-12-10').membresias, [{ desde: '2026-11-03', hasta: '' }]);
igual('aplicarPago: reactivar cuando el período ya terminó crea uno nuevo y conserva el historial', R.aplicarPago([{ desde: '2026-11-03', hasta: '2026-11-30' }], 'membresia', '2026-12-10', '2026-12-10').membresias, [{ desde: '2026-11-03', hasta: '2026-11-30' }, { desde: '2026-12-10', hasta: '' }]);
igual('aplicarPago: un mes que ya pasó no se puede elegir', R.aplicarPago([{ desde: '2026-11-03', hasta: '2026-11-30' }], 'membresia', '2026-11-01', '2026-12-10').error, 'Elegí uno de los meses de la lista');
igual('mesesParaMembresia: hasta el día 10 se ofrece el mes actual y 12 más (13)', [R.mesesParaMembresia('2026-12-01'), R.mesesParaMembresia('2026-12-10')].map(l => [l.length, l[0], l[12]]), [[13, '2026-12', '2027-12'], [13, '2026-12', '2027-12']]);
igual('mesesParaMembresia: desde el día 11 el actual ya no se ofrece (12, arranca el mes siguiente y cruza el año)', [R.mesesParaMembresia('2026-12-11'), R.mesesParaMembresia('2026-12-31')].map(l => [l.length, l[0], l[11]]), [[12, '2027-01', '2027-12'], [12, '2027-01', '2027-12']]);
igual('aplicarPago: el día 10 se puede empezar en el mes actual; el día 11 ya no (pide el mes siguiente)', [R.aplicarPago([], 'membresia', '2026-12-01', '2026-12-10').error, R.aplicarPago([], 'membresia', '2026-12-01', '2026-12-11').error, R.aplicarPago([], 'membresia', '2027-01-01', '2026-12-11').membresias], ['', 'Elegí uno de los meses de la lista', [{ desde: '2027-01-01', hasta: '' }]]);
igual('aplicarPago: un mes más allá del año que se ofrece no se acepta', R.aplicarPago([], 'membresia', '2028-01-01', '2026-12-10').error, 'Elegí uno de los meses de la lista');
igual('aplicarPago: activar con una membresía abierta no la duplica', R.aplicarPago([{ desde: '2026-11-03', hasta: '' }], 'membresia', '2026-12-01', '2026-12-10').membresias, [{ desde: '2026-11-03', hasta: '' }]);
{ const antes = [{ desde: '2026-11-03', hasta: '' }]; R.aplicarPago(antes, 'clase', '', '2026-12-10'); igual('aplicarPago: no modifica la lista original', antes, [{ desde: '2026-11-03', hasta: '' }]); }
/* util nuevo */
const U = await import('../js/util.js?v=1.4.1');
igual('util: ultimoDiaDelMes (dic, feb año común, feb bisiesto)', ['2026-12-05', '2027-02-10', '2028-02-10'].map(U.ultimoDiaDelMes), ['2026-12-31', '2027-02-28', '2028-02-29']);
igual('util: sumarMeses cruza el año hacia los dos lados', [U.sumarMeses('2026-12', 1), U.sumarMeses('2026-12', 12), U.sumarMeses('2026-01', -1)], ['2027-01', '2027-12', '2025-12']);
igual('util: nombreDeMes, fechaDiaMes y formatearPrecio', [U.nombreDeMes('2026-12'), U.fechaDiaMes('2026-12-03'), U.formatearPrecio(30000), U.formatearPrecio(950), U.formatearPrecio(1234567)], ['dic 2026', '3/12', '$30.000', '$950', '$1.234.567']);

/* ---------- recuperaciones (1.4.0 · C3) ---------- */
{
  const miembro = { membresias: [{ desde: '2026-11-01', hasta: '' }] };
  reset({ alumnos: { 'a-1': miembro, 'a-2': { membresias: [] }, 'a-3': { membresias: [{ desde: '2026-10-01', hasta: '2026-11-30' }] } } });
  ok('DIAS_RECUPERACION = 15', R.DIAS_RECUPERACION === 15);
  igual('ganaRecuperacion: miembro que avisó a tiempo, sí', R.ganaRecuperacion('a-1', '2026-12-03', 'ok', false), true);
  igual('ganaRecuperacion: tarde o sin aviso, no', [R.ganaRecuperacion('a-1', '2026-12-03', 'tarde', false), R.ganaRecuperacion('a-1', '2026-12-03', 'sin', false)], [false, false]);
  igual('ganaRecuperacion: sin membresía (por clase), no', R.ganaRecuperacion('a-2', '2026-12-03', 'ok', false), false);
  igual('ganaRecuperacion: alumno inexistente, no', R.ganaRecuperacion('a-x', '2026-12-03', 'ok', false), false);
  igual('ganaRecuperacion: clase cancelada por la academia, no', R.ganaRecuperacion('a-1', '2026-12-03', 'ok', true), false);
  igual('ganaRecuperacion: cuenta la membresía del día de la falta (terminó el 30/11: 30/11 sí, 1/12 no)', [R.ganaRecuperacion('a-3', '2026-11-30', 'ok', false), R.ganaRecuperacion('a-3', '2026-12-01', 'ok', false)], [true, false]);

  /* agendas privadas: Pablo (i1) y Martín (i2) */
  const agendas = exc1 => ({ i1: { clases: {}, exc: exc1 }, i2: { clases: {}, exc: {} } });
  const vacio = { disponibles: [], usadas: [], vencidas: [], enEspera: [], sinRespaldo: [] };
  const con = (exc1, exc2 = {}, hoy = '2026-12-20') => { estado.agendas = { i1: { clases: {}, exc: exc1 }, i2: { clases: {}, exc: exc2 } }; return R.recuperacionesDe('a-1', hoy); };
  igual('recuperacionesDe: sin nada = todo vacío', con({}), vacio);
  let r = con({ 'c1|2026-12-19': { ausentes: ['a-1'], recup: ['a-1'] } });
  igual('recuperacionesDe: una disponible; vence = falta + 15 días (19/12 → 3/1)', r.disponibles, [{ origen: 'i1|c1|2026-12-19', fecha: '2026-12-19', vence: '2027-01-03', idInstructor: 'i1' }]);
  igual('recuperacionesDe: no mezcla a otros alumnos', R.recuperacionesDe('a-2', '2026-12-20'), vacio);
  r = con({ 'c1|2026-12-19': { recup: ['a-1'] } }, { 'd1|2026-12-18': { recup: ['a-1'] } });
  igual('recuperacionesDe: dos instructores, ordenadas por vencimiento (la del 18/12 primero)', r.disponibles.map(x => x.origen), ['i2|d1|2026-12-18', 'i1|c1|2026-12-19']);
  igual('recuperacionesDe: vence el día 15 inclusive (hoy = vence sigue disponible)', [con({ 'c1|2026-12-19': { recup: ['a-1'] } }, {}, '2027-01-03').disponibles.length, con({ 'c1|2026-12-19': { recup: ['a-1'] } }, {}, '2027-01-03').vencidas.length], [1, 0]);
  r = con({ 'c1|2026-12-19': { recup: ['a-1'] } }, {}, '2027-01-04');
  igual('recuperacionesDe: el día 16 ya está vencida', [r.disponibles.length, r.vencidas.map(x => x.vence)], [0, ['2027-01-03']]);
  r = con({ 'c1|2026-12-19': { recup: ['a-1'] }, 'c9|2026-12-23': { extra: ['a-1'], usaRecup: { 'a-1': 'i1|c1|2026-12-19' } } });
  igual('recuperacionesDe: usada (queda en usadas con dónde se usó; ya no está disponible)', [r.disponibles.length, r.usadas.map(x => [x.origen, x.usadaEn])], [0, [['i1|c1|2026-12-19', { idInstructor: 'i1', idClase: 'c9', fecha: '2026-12-23' }]]]);
  r = con({ 'c1|2026-12-19': { recup: ['a-1'] } }, { 'd1|2026-12-23': { extra: ['a-1'], usaRecup: { 'a-1': 'i1|c1|2026-12-19' } } });
  igual('recuperacionesDe: usada con OTRO instructor', r.usadas.map(x => [x.idInstructor, x.usadaEn.idInstructor]), [['i1', 'i2']]);
  r = con({ 'c1|2026-12-30': { recup: ['a-1'] }, 'c9|2026-12-23': { extra: ['a-1'], usaRecup: { 'a-1': 'i1|c1|2026-12-30' } } });
  igual('recuperacionesDe: se puede usar ANTES de la falta (clase del 23/12, falta del 30/12)', [r.usadas.length, r.sinRespaldo.length], [1, 0]);
  r = con({ 'c1|2026-12-19': { ausentes: ['a-1'] }, 'c9|2026-12-23': { extra: ['a-1'], usaRecup: { 'a-1': 'i1|c1|2026-12-19' } } });
  igual('recuperacionesDe: sin respaldo (la falta ya no tiene su id en recup)', [r.disponibles.length, r.usadas.length, r.sinRespaldo], [0, 0, [{ origen: 'i1|c1|2026-12-19', usadaEn: { idInstructor: 'i1', idClase: 'c9', fecha: '2026-12-23' }, motivo: '' }]]);
  r = con({ 'c1|2026-12-19': { recup: ['a-1'] }, 'c9|2026-12-23': { usaRecup: { 'a-1': 'i1|c1|2026-12-19' } }, 'c8|2026-12-24': { usaRecup: { 'a-1': 'i1|c1|2026-12-19' } } });
  igual('recuperacionesDe: una recuperación se usa UNA sola vez (el segundo uso queda sin respaldo)', [r.usadas.map(x => x.usadaEn.fecha), r.sinRespaldo.map(x => x.usadaEn.fecha)], [['2026-12-23'], ['2026-12-24']]);
  r = con({ 'c1|2026-12-19': { cancelada: true, recup: ['a-1'] } });
  igual('recuperacionesDe: una fecha cancelada CON recup anotada (cuota ya cobrada) da recuperación', [r.disponibles.length, r.disponibles[0]?.origen], [1, 'i1|c1|2026-12-19']);
  r = con({ 'c1|2026-12-19': { cancelada: true } });
  igual('recuperacionesDe: una fecha cancelada sin recup anotada no da recuperación', r, vacio);
  r = con({ 'c1|2026-12-19': { recup: ['a-1'] }, 'c9|2026-12-23': { cancelada: true, extra: ['a-1'], usaRecup: { 'a-1': 'i1|c1|2026-12-19' } } });
  igual('recuperacionesDe: si se cancela la clase donde se usaba, la recuperación vuelve a estar disponible', [r.disponibles.length, r.usadas.length, r.sinRespaldo.length], [1, 0, 0]);
  /* membresía terminada: conserva las pendientes (la recuperación se anotó cuando la falta; después la membresía no la toca) */
  estado.alumnos['a-1'] = { membresias: [{ desde: '2026-11-01', hasta: '2026-12-31' }] };
  r = con({ 'c1|2026-12-19': { recup: ['a-1'] } }, {}, '2027-01-02');
  igual('recuperacionesDe: aunque la membresía ya terminó, la pendiente sigue hasta que vence', r.disponibles.length, 1);
  estado.alumnos['a-1'] = miembro;
  /* vista alumno: agendas públicas con rc / ru */
  estado.agendas = { i1: { _pub: true, clases: {}, exc: { 'c1|2026-12-19': { n: 1, aus: ['a-1'], rc: ['a-1'] }, 'c9|2026-12-23': { n: 1, ru: { 'a-1': 'i1|c1|2026-12-19' } }, 'c2|2026-12-20': { n: 1, rc: ['a-2'] } } } };
  r = R.recuperacionesDe('a-1', '2026-12-21');
  igual('recuperacionesDe (vista alumno): lee rc y ru de las agendas públicas', [r.disponibles.length, r.usadas.map(x => x.usadaEn.fecha)], [0, ['2026-12-23']]);
  igual('recuperacionesDe (vista alumno): no ve las de otros', R.recuperacionesDe('a-2', '2026-12-21').disponibles.length, 1);

  /* recuperacionParaUsar */
  estado.agendas = agendas({ 'c1|2026-12-19': { recup: ['a-1'] }, 'c2|2026-12-24': { recup: ['a-1'] } });
  igual('recuperacionParaUsar: la que vence antes', R.recuperacionParaUsar('a-1', '2026-12-26', '2026-12-20')?.origen, 'i1|c1|2026-12-19');
  igual('recuperacionParaUsar: si la primera ya venció para esa clase (4/1), toma la siguiente (vence 8/1)', R.recuperacionParaUsar('a-1', '2027-01-05', '2026-12-20')?.origen, 'i1|c2|2026-12-24');
  igual('recuperacionParaUsar: ninguna alcanza (clase después de que vencen todas) = null', R.recuperacionParaUsar('a-1', '2027-02-01', '2026-12-20'), null);
  igual('recuperacionParaUsar: alumno sin recuperaciones = null', R.recuperacionParaUsar('a-2', '2026-12-26', '2026-12-20'), null);
  igual('recuperacionParaUsar: sirve para una clase ANTERIOR a la falta', R.recuperacionParaUsar('a-1', '2026-12-10', '2026-12-20')?.origen, 'i1|c1|2026-12-19');
  /* respaldoDeRecuperacion */
  igual('respaldoDeRecuperacion: existe, no existe, falta que no existe, otro alumno y otro instructor', [R.respaldoDeRecuperacion('a-1', 'i1|c1|2026-12-19')?.vence, R.respaldoDeRecuperacion('a-1', 'i1|c1|2026-12-18'), R.respaldoDeRecuperacion('a-2', 'i1|c1|2026-12-19'), R.respaldoDeRecuperacion('a-1', 'iX|c1|2026-12-19')], ['2027-01-03', null, null, null]);
  estado.agendas.i1.exc['c1|2026-12-19'].cancelada = true;
  igual('respaldoDeRecuperacion: si la fecha se canceló pero la recup sigue anotada (cuota cobrada), la respalda', R.respaldoDeRecuperacion('a-1', 'i1|c1|2026-12-19')?.vence, '2027-01-03');
  estado.agendas.i1.exc['c1|2026-12-19'].recup = [];
  igual('respaldoDeRecuperacion: cancelada y sin la recup anotada, no respalda', R.respaldoDeRecuperacion('a-1', 'i1|c1|2026-12-19'), null);
  igual('util: fechaConDia', [U.fechaConDia('2026-12-23'), U.fechaConDia('2027-01-03')], ['mié 23/12', 'dom 3/1']);
}

/* ---------- deudores (1.4.0 · C5): marcaDeCobro, alta después del 10 y recuperaciones en espera ---------- */
{
  const miembro = { membresias: [{ desde: '2026-11-01', hasta: '' }] };
  reset({ alumnos: { 'a-1': miembro, 'a-2': miembro } });
  const conCobros = (cobros, exc1 = {}) => { estado.agendas = { i1: { clases: {}, exc: exc1, cobros }, i2: { clases: {}, exc: {} } }; };
  /* constantes del límite */
  igual('limiteDeMembresia y diaDePasoAPorClase: el 10 y el 11 del mes', [R.limiteDeMembresia('2026-12'), R.diaDePasoAPorClase('2026-12')], ['2026-12-10', '2026-12-11']);
  /* marcaDeCobro */
  conCobros({});
  igual('marcaDeCobro: sin cobros = pagado (ni adeuda ni por clase)', R.marcaDeCobro('i1', 'a-1', '2026-12', '2026-12-20'), { adeuda: false, porClase: '' });
  igual('marcaDeCobro: instructor que no existe = pagado', R.marcaDeCobro('iX', 'a-1', '2026-12', '2026-12-20'), { adeuda: false, porClase: '' });
  conCobros({ '2026-12': { adeuda: { 'a-1': true } } });
  igual('marcaDeCobro: adeuda el día 10 todavía no pasó a por clase', R.marcaDeCobro('i1', 'a-1', '2026-12', '2026-12-10'), { adeuda: true, porClase: '' });
  igual('marcaDeCobro: adeuda el día 11 pasa a por clase (calculado: 11/12)', R.marcaDeCobro('i1', 'a-1', '2026-12', '2026-12-11'), { adeuda: true, porClase: '2026-12-11' });
  igual('marcaDeCobro: en un mes ya pasado, adeuda = por clase', R.marcaDeCobro('i1', 'a-1', '2026-12', '2027-01-03'), { adeuda: true, porClase: '2026-12-11' });
  igual('marcaDeCobro: otro alumno u otro mes no se mezclan', [R.marcaDeCobro('i1', 'a-2', '2026-12', '2026-12-20'), R.marcaDeCobro('i1', 'a-1', '2027-01', '2027-01-20')], [{ adeuda: false, porClase: '' }, { adeuda: false, porClase: '' }]);
  conCobros({ '2026-12': { porClase: { 'a-1': '2026-12-11' } } });
  igual('marcaDeCobro: porClase anotado y sin marca = pagado por clase (queda fijo)', R.marcaDeCobro('i1', 'a-1', '2026-12', '2026-12-20'), { adeuda: false, porClase: '2026-12-11' });
  /* ganaRecuperacion con alta después del 10 */
  reset({ alumnos: { 'a-1': { membresias: [{ desde: '2026-12-10', hasta: '' }] }, 'a-2': { membresias: [{ desde: '2026-12-11', hasta: '' }] }, 'a-3': { membresias: [{ desde: '2026-12-01', hasta: '' }] } } });
  igual('ganaRecuperacion: alta el 10 gana recuperación (a partir de la fecha de alta)', R.ganaRecuperacion('a-1', '2026-12-17', 'ok', false), true);
  igual('ganaRecuperacion: alta el 11 NO gana recuperación ese mes, aunque la falta sea después', R.ganaRecuperacion('a-2', '2026-12-17', 'ok', false), false);
  igual('ganaRecuperacion: esa misma alta del 11 sí gana el mes siguiente', R.ganaRecuperacion('a-2', '2027-01-07', 'ok', false), true);
  igual('ganaRecuperacion: alta del 1 sí', R.ganaRecuperacion('a-3', '2026-12-03', 'ok', false), true);
  /* recuperaciones: adeuda → en espera; sin marca → disponible; por clase → se pierde */
  const miembros = { 'a-1': miembro, 'a-2': miembro };
  reset({ alumnos: miembros });
  const exc = { 'c1|2026-12-03': { ausentes: ['a-1'], recup: ['a-1'] }, 'c3|2026-12-08': { extra: ['a-1'], usaRecup: { 'a-1': 'i1|c1|2026-12-03' } } };
  conCobros({ '2026-12': { adeuda: { 'a-1': true } } }, exc);
  let r = R.recuperacionesDe('a-1', '2026-12-05');
  igual('recuperacionesDe: adeuda la cuota (antes del 10) → en espera, no disponible ni usada', [r.disponibles.length, r.usadas.length, r.enEspera.map(x => x.origen)], [0, 0, ['i1|c1|2026-12-03']]);
  igual('recuperacionesDe: el uso de una en espera queda sin respaldo con motivo "espera"', r.sinRespaldo.map(x => [x.origen, x.motivo]), [['i1|c1|2026-12-03', 'espera']]);
  igual('respaldoDeRecuperacion: en espera = null; recuperacionRetenida = "espera"', [R.respaldoDeRecuperacion('a-1', 'i1|c1|2026-12-03', '2026-12-05'), R.recuperacionRetenida('a-1', 'i1|c1|2026-12-03', '2026-12-05')], [null, 'espera']);
  conCobros({}, exc);
  r = R.recuperacionesDe('a-1', '2026-12-05');
  igual('recuperacionesDe: sin marca (paga) → vuelve a valer: la usada y nada en espera', [r.disponibles.length, r.usadas.map(x => x.origen), r.enEspera.length, r.sinRespaldo.length], [0, ['i1|c1|2026-12-03'], 0, 0]);
  igual('recuperacionRetenida: sin marca = ""; falta que no existe = ""', [R.recuperacionRetenida('a-1', 'i1|c1|2026-12-03', '2026-12-05'), R.recuperacionRetenida('a-1', 'i1|c1|2026-12-04', '2026-12-05')], ['', '']);
  conCobros({ '2026-12': { adeuda: { 'a-1': true } } }, exc);
  r = R.recuperacionesDe('a-1', '2026-12-12');
  igual('recuperacionesDe: adeuda pasado el día 10 = el mes pasó a por clase → se pierde (ni en espera ni disponible)', [r.disponibles.length, r.enEspera.length, r.sinRespaldo.map(x => x.motivo)], [0, 0, ['porClase']]);
  conCobros({ '2026-12': { porClase: { 'a-1': '2026-12-11' } } }, exc);
  r = R.recuperacionesDe('a-1', '2026-12-12');
  igual('recuperacionesDe: pagó pero ya había pasado a por clase (porClase fijo) → sigue perdida', [r.disponibles.length, r.enEspera.length, r.usadas.length, r.sinRespaldo.map(x => x.motivo)], [0, 0, 0, ['porClase']]);
  igual('recuperacionRetenida: porClase', R.recuperacionRetenida('a-1', 'i1|c1|2026-12-03', '2026-12-12'), 'porClase');
  conCobros({ '2026-12': { adeuda: { 'a-2': true } } }, { 'c1|2026-12-03': { recup: ['a-1', 'a-2'] } });
  igual('recuperacionesDe: la marca de otro alumno no afecta; de otro mes tampoco', [R.recuperacionesDe('a-1', '2026-12-05').disponibles.length, R.recuperacionesDe('a-2', '2026-12-05').enEspera.length], [1, 1]);
  conCobros({ '2027-01': { adeuda: { 'a-1': true } } }, { 'c1|2026-12-03': { recup: ['a-1'] } });
  igual('recuperacionesDe: la deuda de enero no toca una recuperación ganada en diciembre', R.recuperacionesDe('a-1', '2026-12-05').disponibles.length, 1);
  /* vista alumno: las agendas públicas no tienen cobros */
  estado.agendas = { i1: { _pub: true, clases: {}, exc: { 'c1|2026-12-03': { n: 1, aus: ['a-1'], rc: ['a-1'] } }, cobros: {} } };
  igual('recuperacionesDe (vista alumno): sin cobros no retiene nada', R.recuperacionesDe('a-1', '2026-12-05').disponibles.length, 1);
}

/* ---------- ayudante de una fecha (1.5.0 · C1): instructorOcupado, esAyudanteDelFiltro, pasaFiltrosSemana ---------- */
{
  /* 2026-12-24 es jueves (dia 3). i1 (líder) c1 18:00; i2 tiene d1 15:00 y d2 18:30; i3 no tiene clases */
  const JUE = '2026-12-24', JUE2 = '2026-12-31';
  const clase = (hora, extra = {}) => ({ dia: 3, desde: '2026-11-30', hora, sede: 's1', cupo: 4, alumnos: [], notas: '', ...extra });
  const montar = exc1 => {
    reset({
      alumnos: { 'a-1': { cat: '5', genero: 'caballero' } },
      agendas: {
        i1: { nombre: 'Pablo', clases: { c1: clase(hora1), c2: clase('10:00') }, exc: exc1 },
        i2: { nombre: 'Martín', clases: { d1: clase('15:00'), d2: clase('18:30') }, exc: {} },
        i3: { nombre: 'Sofía', clases: {}, exc: {} }
      }
    });
  };
  let hora1 = '18:00';
  montar({});
  ok('instructorOcupado: clase propia superpuesta (18:30 pisa 18:00)', R.instructorOcupado('i2', JUE, '18:00') === true);
  ok('instructorOcupado: a una hora de distancia no se pisan (15:00 y 16:00)', R.instructorOcupado('i2', JUE, '16:00') === false);
  ok('instructorOcupado: instructor sin clases', R.instructorOcupado('i3', JUE, '18:00') === false);
  ok('instructorOcupado: no cuenta la clase que se está editando', R.instructorOcupado('i1', JUE, '18:00', 'c1') === false && R.instructorOcupado('i1', JUE, '18:00') === true);
  ok('instructorOcupado: choqueDeInstructor devuelve la ocurrencia que choca', R.choqueDeInstructor('i2', JUE, '18:00')?.idClase === 'd2');
  ok('instructorOcupado: un martes no hay nada', R.instructorOcupado('i2', '2026-12-22', '18:00') === false);
  montar({ 'c1|2026-12-24': { ayudante: 'i3' } });
  ok('instructorOcupado: ser ayudante de una clase ocupa al instructor esa fecha', R.instructorOcupado('i3', JUE, '18:30') === true && R.instructorOcupado('i3', JUE, '10:00') === false);
  ok('instructorOcupado: la otra fecha del turno no lo ocupa', R.instructorOcupado('i3', JUE2, '18:00') === false);
  ok('instructorOcupado: si se edita esa clase, su ayudante no cuenta como choque', R.instructorOcupado('i3', JUE, '18:00', 'c1') === false);
  montar({ 'c1|2026-12-24': { ayudante: 'i3', cancelada: true } });
  ok('instructorOcupado: una fecha cancelada no ocupa a su ayudante ni a su líder', R.instructorOcupado('i3', JUE, '18:00') === false && R.instructorOcupado('i1', JUE, '18:00') === false);
  montar({ 'c1|2026-12-24': { ayudante: 'i3' } });
  const o1 = R.clasesDelDia(JUE).find(o => o.idClase === 'c1'), o2 = R.clasesDelDia(JUE2).find(o => o.idClase === 'c1');
  ok('clasesDelDia: cada ocurrencia trae su ayudante (vacío si no hay)', o1.ayudante === 'i3' && o2.ayudante === '');
  estado.agendas = { i1: { _pub: true, clases: { c1: { dia: 3, desde: '2026-11-30', hora: '18:00', sede: 's1', n: 0, ids: [] } }, exc: { 'c1|2026-12-24': { n: 0, aus: [], extra: [], rep: [], cancelada: false } } } };
  ok('clasesDelDia (vista pública): el ayudante siempre vacío', R.clasesDelDia(JUE)[0].ayudante === '');
  montar({ 'c1|2026-12-24': { ayudante: 'i3' } });
  estado.filtros = { ...estado.filtros, sede: '', instructor: 'i3', categoria: '', juegaEn: '', objetivo: '' };
  ok('esAyudanteDelFiltro: sí para el ayudante, no para su líder', R.esAyudanteDelFiltro(o1) === true && R.esAyudanteDelFiltro(o2) === false);
  ok('pasaFiltros no deja pasar al ayudante (Disponibles no cambia)', R.pasaFiltros(o1) === false);
  ok('pasaFiltrosSemana sí deja pasar la clase del líder al ayudante, y solo esa fecha', R.pasaFiltrosSemana(o1) === true && R.pasaFiltrosSemana(o2) === false);
  estado.filtros.sede = 's9';
  ok('pasaFiltrosSemana: respeta los otros filtros (otra sede no pasa)', R.pasaFiltrosSemana(o1) === false);
  estado.filtros.sede = '';
  estado.filtros.instructor = 'i1';
  ok('pasaFiltrosSemana: con el filtro en el líder pasa como siempre', R.pasaFiltrosSemana(o1) === true && R.esAyudanteDelFiltro(o1) === false);
  estado.filtros.instructor = '';
  ok('pasaFiltrosSemana: sin filtro de instructor no cambia nada', R.pasaFiltrosSemana(o1) === R.pasaFiltros(o1));
}

/* ---------- canchas y porcentajes (1.5.0 · C2) ---------- */
{
  reset();
  estado.privado = {};
  ok('canchas: sin privado no hay listas, ni costo, ni porcentajes', R.listasDeCanchas().length === 0 && R.listaDeCanchas('2026-12') === null && R.costoDeCancha('s1', '09:00', '2026-12-10') === null && R.porcentajes('2026-12-10') === null);
  estado.privado = {
    canchas: [
      { desde: '2027-03', ayudante: 25, comisiones: { s1: 35 }, sedes: { s1: [{ desde: '07:00', hasta: '23:00', c: 12000 }] } },
      { desde: '2026-12', ayudante: 30, comisiones: { s1: 40, s2: 20 }, sedes: { s1: [{ desde: '07:00', hasta: '12:00', c: 10000 }, { desde: '12:00', hasta: '23:00', c: 15000 }, { desde: '23:00', hasta: '23:30', c: null }], s2: [{ desde: '07:00', hasta: '23:00', c: 0 }] } }
    ]
  };
  igual('listasDeCanchas: ordenadas de la más vieja a la más nueva', R.listasDeCanchas().map(l => l.desde), ['2026-12', '2027-03']);
  igual('listaDeCanchas: rige la última con desde <= mes (ene y feb = dic; mar = mar; antes de dic = null)', [R.listaDeCanchas('2027-01').desde, R.listaDeCanchas('2027-02').desde, R.listaDeCanchas('2027-03').desde, R.listaDeCanchas('2026-11')], ['2026-12', '2026-12', '2027-03', null]);
  igual('costoDeCancha: toma el tramo donde EMPIEZA la clase (11:30 = 10000, 12:00 = 15000)', [R.costoDeCancha('s1', '11:30', '2026-12-10'), R.costoDeCancha('s1', '12:00', '2026-12-10'), R.costoDeCancha('s1', '09:00', '2026-12-10')], [10000, 15000, 10000]);
  igual('costoDeCancha: por sede, 0 es un costo válido y fuera de tramo es null', [R.costoDeCancha('s2', '09:00', '2026-12-10'), R.costoDeCancha('s1', '06:00', '2026-12-10'), R.costoDeCancha('s9', '09:00', '2026-12-10')], [0, null, null]);
  igual('costoDeCancha: tramo con costo vacío = null (sin costo cargado)', R.costoDeCancha('s1', '23:00', '2026-12-10'), null);
  igual('costoDeCancha: depende del mes de la fecha (feb = 10000, mar = 12000)', [R.costoDeCancha('s1', '09:00', '2027-02-28'), R.costoDeCancha('s1', '09:00', '2027-03-01')], [10000, 12000]);
  igual('porcentajes: el ayudante es general y la comisión es de la sede (dic: s1 = 40, s2 = 20; mar: s1 = 35; antes de dic = null)', [R.porcentajes('2026-12-10', 's1'), R.porcentajes('2026-12-10', 's2'), R.porcentajes('2027-03-02', 's1'), R.porcentajes('2026-11-30', 's1')], [{ ayudante: 30, comision: 40 }, { ayudante: 30, comision: 20 }, { ayudante: 25, comision: 35 }, null]);
igual('porcentajes: una sede sin comisión cargada (o sin sede) da 0', [R.porcentajes('2027-03-02', 's2').comision, R.porcentajes('2026-12-10').comision], [0, 0]);
  igual('validarTramosCancha: tramos buenos (y costo vacío) no dan error', R.validarTramosCancha([{ desde: '07:00', hasta: '12:00', c: 10000 }, { desde: '12:00', hasta: '23:00', c: null }, { desde: '23:00', hasta: '23:30', c: '' }]), '');
  ok('validarTramosCancha: desde >= hasta da error', /terminar después/.test(R.validarTramosCancha([{ desde: '12:00', hasta: '12:00', c: 1 }])));
  ok('validarTramosCancha: superpuestos dan error', /superponerse/.test(R.validarTramosCancha([{ desde: '07:00', hasta: '13:00', c: 1 }, { desde: '12:00', hasta: '23:00', c: 1 }])));
  ok('validarTramosCancha: costo con decimales o negativo da error', /enteros/.test(R.validarTramosCancha([{ desde: '07:00', hasta: '12:00', c: 10.5 }])) && /enteros/.test(R.validarTramosCancha([{ desde: '07:00', hasta: '12:00', c: -1 }])));
  ok('validarTramosCancha: falta una hora da error', /Elegí desde y hasta/.test(R.validarTramosCancha([{ desde: '', hasta: '12:00', c: 1 }])));
  estado.privado = {};
}

/* ---------- pago de canchas (1.5.0 · C3) ---------- */
/* canchaPorDefecto: clase jueves 10-dic-2026 a las 18:00; se pasa 'ahora' a mano */
for (const [nombre, regla, antes, enLimite, inicio] of [
  ['d17', 'd17', T(2026, 12, 9, 16, 59), T(2026, 12, 9, 17, 0), T(2026, 12, 10, 18, 0)],
  ['h24', 'h24', T(2026, 12, 9, 17, 59), T(2026, 12, 9, 18, 0), T(2026, 12, 10, 18, 0)],
  ['0', '0', T(2026, 12, 10, 17, 59), T(2026, 12, 10, 18, 0), T(2026, 12, 10, 18, 0)]
]) {
  reset({ config: { ...CONFIG_POR_DEFECTO, cancel: regla } });
  const sug = ahoraX => R.canchaPorDefecto('2026-12-10', '18:00', ahoraX);
  igual('canchaPorDefecto (' + nombre + '): antes del plazo = no; en el límite y después = si', [sug(antes), sug(enLimite), sug(inicio), sug(inicio + 3600000)], ['no', 'si', 'si', 'si']);
}
reset({ config: { ...CONFIG_POR_DEFECTO, cancel: 'd17' } });
igual('canchaPorDefecto: una clase de la semana pasada = si', R.canchaPorDefecto('2026-12-03', '18:00', T(2026, 12, 10, 9)), 'si');
{
  /* canchaDeClase: un turno por caso, todos el jueves 10-dic-2026 en la sede s1 (10000 en diciembre, 20000 desde enero) */
  const privadoCanchas = { canchas: [
    { desde: '2026-12', ayudante: 30, comisiones: {}, sedes: { s1: [{ desde: '07:00', hasta: '23:00', c: 10000 }] } },
    { desde: '2027-01', ayudante: 30, comisiones: {}, sedes: { s1: [{ desde: '07:00', hasta: '23:00', c: 20000 }] } }
  ] };
  const turno = (hora, alumnos, sede = 's1') => ({ dia: 3, desde: '2026-11-30', hora, sede, cupo: 4, alumnos });
  const F = '2026-12-10';
  reset({ agendas: { i1: { clases: {
    dada: turno('08:00', ['a-1', 'a-2']), todosOk: turno('09:00', ['a-1', 'a-2']), unaTarde: turno('10:00', ['a-1', 'a-2']),
    unaSin: turno('11:00', ['a-1']), espOk: turno('12:00', ['a-1']), espTarde: turno('13:00', ['a-1']), conReemp: turno('14:00', ['a-1']),
    vacia: turno('15:00', []), canSin: turno('16:00', ['a-1']), canNo: turno('17:00', ['a-1']), canSi: turno('18:00', ['a-1']),
    sinCosto: turno('19:00', ['a-1'], 's2'), canSiSinCosto: turno('20:00', [], 's2'), vaciaEnFuga: turno('21:00', [])
  }, exc: {
    [`todosOk|${F}`]: { ausentes: ['a-1', 'a-2'] },
    [`unaTarde|${F}`]: { ausentes: ['a-1', 'a-2'], aviso: { 'a-2': 'tarde' } },
    [`unaSin|${F}`]: { ausentes: ['a-1'], aviso: { 'a-1': 'sin' } },
    [`espOk|${F}`]: { ausentes: ['a-1'], extra: ['a-3'], faltaExtra: { 'a-3': 'ok' } },
    [`espTarde|${F}`]: { ausentes: ['a-1'], extra: ['a-3'], faltaExtra: { 'a-3': 'tarde' } },
    [`conReemp|${F}`]: { ausentes: ['a-1'], extra: ['a-3'], reemp: { 'a-3': 'a-1' } },
    [`canSin|${F}`]: { cancelada: true, ausentes: [], extra: [] },
    [`canNo|${F}`]: { cancelada: true, cancha: 'no', ausentes: [], extra: [] },
    [`canSi|${F}`]: { cancelada: true, cancha: 'si', ausentes: [], extra: [] },
    [`canSiSinCosto|${F}`]: { cancelada: true, cancha: 'si', ausentes: [], extra: [] }
  } } }, privado: privadoCanchas });
  const por = Object.fromEntries(R.clasesDelDia(F).map(o => [o.idClase, C.canchaDeClase(o)]));
  const res = id => [por[id].paga, por[id].motivo, por[id].costo];
  igual('canchaDeClase: clase dada = paga, con el costo del mes', res('dada'), [true, 'Clase dada', 10000]);
  igual('canchaDeClase: todos los fijos avisaron a tiempo = no paga', res('todosOk'), [false, 'Todos avisaron a tiempo', 0]);
  igual('canchaDeClase: una falta tarde y nadie va = paga ("Faltas sin aviso")', res('unaTarde'), [true, 'Faltas sin aviso', 10000]);
  igual('canchaDeClase: una falta sin aviso y nadie va = paga', res('unaSin'), [true, 'Faltas sin aviso', 10000]);
  igual('canchaDeClase: el esporádico que avisó a tiempo también cuenta (todo a tiempo = no paga)', res('espOk'), [false, 'Todos avisaron a tiempo', 0]);
  igual('canchaDeClase: el esporádico que avisó tarde hace que pague', res('espTarde'), [true, 'Faltas sin aviso', 10000]);
  igual('canchaDeClase: si va un reemplazo, la clase se da y paga', res('conReemp'), [true, 'Clase dada', 10000]);
  igual('canchaDeClase: turno vacío (reserva) paga', res('vacia'), [true, 'Turno vacío', 10000]);
  igual('canchaDeClase: cancelada sin dato guardado (vieja) = no paga', res('canSin'), [false, 'Cancelada con tiempo', 0]);
  igual('canchaDeClase: cancelada con cancha "no" = no paga', res('canNo'), [false, 'Cancelada con tiempo', 0]);
  igual('canchaDeClase: cancelada con cancha "si" = paga', res('canSi'), [true, 'Cancelada sobre la hora', 10000]);
  igual('canchaDeClase: sin costo cargado → costo 0 y sinCosto', [por.sinCosto.paga, por.sinCosto.costo, por.sinCosto.sinCosto, por.dada.sinCosto], [true, 0, true, false]);
  igual('canchaDeClase: cancelada "si" en una sede sin costo también avisa sinCosto', [por.canSiSinCosto.paga, por.canSiSinCosto.sinCosto], [true, true]);
  igual('canchaDeClase: lo que no paga nunca figura sin costo', [por.todosOk.sinCosto, por.canNo.sinCosto], [false, false]);
  /* clase vieja de un solo día (tipo esp) */
  reset({ agendas: { i1: { clases: { v: { tipo: 'esp', fecha: F, hora: '08:00', sede: 's1', cupo: 4, alumnos: ['a-1'] }, w: { tipo: 'esp', fecha: F, hora: '09:00', sede: 's1', cupo: 4, alumnos: [], cancelada: true } }, exc: {} } }, privado: privadoCanchas });
  const viejas = Object.fromEntries(R.clasesDelDia(F).map(o => [o.idClase, C.canchaDeClase(o)]));
  igual('canchaDeClase: clase vieja de un solo día (esp): dada paga; cancelada no', [viejas.v.paga, viejas.w.paga, viejas.w.motivo], [true, false, 'Cancelada con tiempo']);
}
{
  /* semanasDelMes y canchasDelMes (la semana del lunes 28-dic cruza a enero: va entera a diciembre) */
  igual('semanasDelMes: lunes cuyo lunes cae en el mes (dic 2026 y ene 2027)', [C.semanasDelMes('2026-12'), C.semanasDelMes('2027-01')], [['2026-12-07', '2026-12-14', '2026-12-21', '2026-12-28'], ['2027-01-04', '2027-01-11', '2027-01-18', '2027-01-25']]);
  igual('semanasDelMes: un mes que empieza en lunes incluye el día 1 (feb 2027)', C.semanasDelMes('2027-02')[0], '2027-02-01');
  const dos = t => ({ dia: t, desde: '2026-11-30', hora: '10:00', sede: 's1', cupo: 4, alumnos: ['a-1'] });
  reset({
    config: { ...CONFIG_POR_DEFECTO, sedes: [{ id: 's1', nombre: 'Norte', n: 2 }, { id: 's2', nombre: 'Sur', n: 1 }] },
    privado: { canchas: [
      { desde: '2026-12', ayudante: 30, comisiones: {}, sedes: { s1: [{ desde: '07:00', hasta: '23:00', c: 10000 }] } },
      { desde: '2027-01', ayudante: 30, comisiones: {}, sedes: { s1: [{ desde: '07:00', hasta: '23:00', c: 20000 }] } }
    ] },
    agendas: {
      i1: { clases: { kA: dos(3), kB: dos(4) }, exc: {}, pagoCanchas: { '2026-12-07|s1': { m: 20000 }, '2026-12-14|s1': { m: 15000 } } },
      i2: { clases: { kC: { dia: 0, desde: '2026-11-30', hora: '18:00', sede: 's2', cupo: 4, alumnos: [] } }, exc: { 'kC|2026-12-14': { ayudante: 'i1', ausentes: [], extra: [] } } }
    }
  });
  const dic = C.canchasDelMes('i1', '2026-12');
  igual('canchasDelMes: una fila por semana (lunes) y sede, con el total de cada una', dic.map(f => [f.lunes, f.idSede, f.sede, f.cantidad, f.total]), [['2026-12-07', 's1', 'Norte', 2, 20000], ['2026-12-14', 's1', 'Norte', 2, 20000], ['2026-12-21', 's1', 'Norte', 2, 20000], ['2026-12-28', 's1', 'Norte', 2, 30000]]);
  igual('canchasDelMes: la semana que cruza a enero usa el costo del mes de cada fecha (31-dic = 10000, 1-ene = 20000)', dic[3].clases.map(c => [c.fecha, c.costo]), [['2026-12-31', 10000], ['2027-01-01', 20000]]);
  igual('canchasDelMes: la semana del 28-dic no se cuenta otra vez en enero (enero arranca el 4)', C.canchasDelMes('i1', '2027-01').map(f => [f.lunes, f.total]), [['2027-01-04', 40000], ['2027-01-11', 40000], ['2027-01-18', 40000], ['2027-01-25', 40000]]);
  igual('canchasDelMes: pagado (monto igual), pagado con cambio y sin marca', dic.map(f => [f.pagado, f.montoPagado, f.cambio]), [[true, 20000, false], [true, 15000, true], [false, null, false], [false, null, false]]);
  igual('resumenDeCanchas: total, pagado y falta pagar', C.resumenDeCanchas(dic), { total: 90000, pagado: 40000, falta: 50000 });
  igual('canchasDelMes: solo las clases PROPIAS (el ayudante no paga; el líder sí)', [C.canchasDelMes('i1', '2026-12').every(f => f.idSede === 's1'), C.canchasDelMes('i2', '2026-12').map(f => [f.lunes, f.idSede, f.sede, f.cantidad]).slice(0, 2)], [true, [['2026-12-07', 's2', 'Sur', 1], ['2026-12-14', 's2', 'Sur', 1]]]);
  igual('canchasDelMes: clavePagoCancha = lunes|sede', C.clavePagoCancha('2026-12-07', 's1'), '2026-12-07|s1');
  estado.agendas.i1.exc['kA|2026-12-10'] = { cancelada: true, ausentes: [], extra: [] };
  igual('canchasDelMes: cancelar una clase (sin pagar cancha) baja el total y avisa el cambio', [C.canchasDelMes('i1', '2026-12')[0].total, C.canchasDelMes('i1', '2026-12')[0].cantidad, C.canchasDelMes('i1', '2026-12')[0].clases.length, C.canchasDelMes('i1', '2026-12')[0].cambio], [10000, 1, 2, true]);
  estado.privado = {};
  igual('canchasDelMes: sin costos cargados todo paga 0 y avisa sinCosto (la clase cancelada con tiempo no cuenta)', [C.canchasDelMes('i1', '2026-12')[0].total, C.canchasDelMes('i1', '2026-12')[0].sinCosto], [0, 1]);
}

console.log(`\n${bien}/${n} OK`);
process.exit(bien === n ? 0 : 1);
