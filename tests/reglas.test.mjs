// tests/reglas.test.mjs — pruebas rápidas de js/reglas.js, SIN navegador (solo Node).
// Uso:  node --no-warnings tests/reglas.test.mjs      (o:  npm run test:reglas)
// Cada chequeo imprime OK o FAIL; al final "N/M OK" y sale con código 1 si algo falla.
// Los valores esperados salen de lo que hace la app hoy (mismo código que tenía index.html en la 1.2.0).
import { estado, CONFIG_POR_DEFECTO } from '../js/estado.js?v=1.3.0';
import * as R from '../js/reglas.js?v=1.3.0';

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

console.log(`\n${bien}/${n} OK`);
process.exit(bien === n ? 0 : 1);
