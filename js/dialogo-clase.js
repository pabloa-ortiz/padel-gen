/* Diálogo de Clase (etapa 5e): la ventana para crear, editar, dar de baja o cancelar un turno, con sus alumnos, faltas
   y reemplazos.
   Qué exporta: abrirClase (abre el diálogo: turno nuevo o existente), cerrarDialogo, iniciarDialogoClase (conecta los
   clics y cambios del formulario),
   dialogoContiene (¿este elemento está dentro del diálogo?) y piezas sueltas: idAlumnoPorNombre, esFichaNueva,
   nombresParecidos, opcionesReemplazo, distanciaEdicion.
   Piezas internas: dibujarDialogo (dibuja el formulario), leerDialogo (lee lo escrito), guardarDialogo (valida y
   guarda: control de canchas de 8 semanas, avisos, fichas nuevas) y darDeBajaClase (eliminar / dar de baja).
   Recuperaciones (1.4.0): la ficha "Usa recuperación" de esporádicos y reemplazos (recuperacionOfrecible,
   opcionRecuperacion, sincronizarRecuperaciones, recuperacionHtml) y lo que se guarda en la excepción de la fecha
   (recup: quiénes ganaron una; usaRecup: quiénes usan una y de qué falta viene).
   Falta de esporádicos y reemplazos (1.4.0, C4): el botón "Falta" de esos lugares guarda faltaExtra
   { idAlumno: 'ok'|'tarde'|'sin' } en la excepción de la fecha (en el diálogo: faltaAl y faltaRep de cada lugar).
   Pasar un alumno (2.3.0): el detalle ofrece "Pasar a otra clase" (y mantener apretado el nombre, en
   js/pasar-alumno.js): alumnoDelDetalle dice quién se puede pasar y pedirPase cierra la ventana antes de abrir la
   lista. exc.pasaA { idAlumno: 'instructor|clase|fecha' } marca a quién pasó.
   Cambiar un turno (2.1.1): si cambia día, hora, sede, instructor o los fijos, guardarDialogo lo divide con
   js/turnos.js para que las semanas pasadas queden como estaban (planDelTurno dice si corresponde).
   Cobros (1.4.0, C4): al cancelar una fecha o dar de baja un turno, los alumnos cuya cuota congelada incluye esa fecha
   reciben una recuperación (js/cobros.js); un turno con cuotas por dar no se puede eliminar ni pasar a otro instructor.
   Ayudante (1.5.0, C1): la fila "Ayudante (solo el [fecha])" guarda exc['cid|fecha'].ayudante en la agenda del líder;
   guardarDialogo bloquea los choques del ayudante (ayudanteOcupadoMensaje y los controles de 8 semanas).
   Cancha (1.5.0, C3): al cancelar una fecha aparece "Cancha: se paga / no se paga" (canchaHtml) y se guarda en
   exc['cid|fecha'].cancha ('si' | 'no'); lo sugiere canchaPorDefecto (js/reglas.js) y lo elegido se respeta.
   dialogoActual es el estado del diálogo abierto (null si está cerrado): instructor, fecha, turno y los 4 lugares con
   su falta y reemplazo.
   Usa: js/estado.js (estado), js/util.js, js/reglas.js (nivel, cupo, canchas, permisos), js/firebase.js (guardarLote,
   escribirAlumno, escribirAgenda, guardarAgenda) y js/comunes.js (HOY, nombreDeAlumno, resolverAlumnos,
   enlaceWhatsAppAlumno…), js/movimiento.js (animaciones) y js/fila-deslizable.js (sedes e instructores en una fila).
   No importa ninguna pantalla (no hay imports en círculo). Lo llama: index.html (clics en tarjetas y casilleros, botón
   "Nueva clase", "Abrir clase" de Alumnos y cerrarTodosLosDialogos). */
import {
  $,
  escaparHtml,
  DIAS_LARGOS,
  DIAS_CORTOS,
  formatearFecha,
  parsearFecha,
  sumarDias,
  diaDeSemana,
  crearId,
  copiaProfunda,
  fechaLarga,
  opcionHtml,
  pluralizar,
  normalizarTexto,
  conDosDigitos,
  fechaConDia,
  fechaDiaMes,
  colorValido,
  diaHabil
} from './util.js?v=2.3.0';
import { estado } from './estado.js?v=2.3.0';
import {
  OBJETIVOS,
  GENEROS,
  objetivoDeGrupo,
  cupoDeClase,
  listaSedes,
  NOMBRES_CATEGORIA,
  sedePorId,
  canchasDeSede,
  canchasOcupadas,
  categoriaPorId,
  valorDeAlumno,
  nivelDelGrupo,
  dispersionDelGrupo,
  etiquetaDeNivel,
  horasEnPunto,
  seSuperponen,
  horariosPosibles,
  esStaff,
  puedeEditar,
  permitidoEnFranja,
  clasesDelDia,
  choqueDeInstructor,
  limiteCancelacion,
  DURACION_MIN,
  horaAMinutos,
  minutosAHora,
  tipoDeFaltaPorDefecto,
  canchaPorDefecto,
  DIAS_RECUPERACION,
  ganaRecuperacion,
  recuperacionesDe,
  recuperacionRetenida,
  respaldoDeRecuperacion,
  recuperacionParaUsar,
  paseDe
} from './reglas.js?v=2.3.0';
import {
  corteDe,
  enElDia,
  mismaSemana,
  tieneFechasAntes,
  cambiaElTurno,
  dividirTurno,
  reapuntarRecuperaciones,
  moverSoloEstaFecha,
  sacarDeDestino
} from './turnos.js?v=2.3.0';
import { guardarLote, escribirAlumno, escribirAgenda, guardarAgenda } from './firebase.js?v=2.3.0';
import { alumnosConCuotaEn, fechasConCuotaDespuesDe, tieneCuotasPorDar } from './cobros.js?v=2.3.0';
import {
  HOY,
  nombreDeInstructor,
  nombreCompleto,
  compararAlumnos,
  nombreDeAlumno,
  mostrarAviso,
  listaInstructores,
  resolverAlumnos,
  enlaceWhatsAppAlumno,
  estadoDelTurno,
  colorDeSede
} from './comunes.js?v=2.3.0';
import { icono } from './iconos.js?v=2.3.0';
import { abrirSelectorDesde } from './selector.js?v=2.3.0';
import { sinMovimiento, rodar, acomodar, hundir, DURACION, FRENADA } from './movimiento.js?v=2.3.0';
import { filaDeslizableHtml, activarFilas } from './fila-deslizable.js?v=2.3.0';

let dialogoActual = null,
  crearAlumno = null /* abre la ficha de un alumno nuevo; la entrega index.html (esta ventana no importa pantallas) */,
  pasarAlumno = null /* abre la lista para pasar un alumno; la entrega index.html */,
  punteroApretado = false; /* ¿hay un clic o un dedo a medio soltar? (ver cerrarNotaVacia) */
const dialogo = $('#dlg'),
  formulario = $('#df');

/* tipos de falta que se pueden elegir: texto de la ficha y etiqueta corta junto al nombre ('ok' no lleva etiqueta) */
const TIPOS_DE_FALTA = [
  ['ok', 'A tiempo', ''],
  ['tarde', 'Tarde (50%)', 'Tarde 50%'],
  ['sin', 'Sin aviso (100%)', 'Sin aviso 100%']
];
/* frase que explica por qué se sugiere ese tipo de falta (se muestra solo al marcar la falta) */
function motivoDeFalta(tipo, fechaTexto, hora, ahora = Date.now()) {
  const limite = new Date(limiteCancelacion(fechaTexto, hora)),
    horaLimite = `${conDosDigitos(limite.getHours())}:${conDosDigitos(limite.getMinutes())}`,
    horaActual = new Date(ahora),
    diasAntes = Math.round((parsearFecha(fechaTexto).getTime() - new Date(limite).setHours(0, 0, 0, 0)) / 86400000),
    cuando =
      diasAntes === 1
        ? ' del día anterior'
        : diasAntes === 0
          ? ' de ese día'
          : ` del ${limite.getDate()}/${limite.getMonth() + 1}`;
  if (tipo === 'ok') return 'Sugerido: A tiempo. Todavía está dentro del plazo.';
  if (tipo === 'sin') return 'Sugerido: Sin aviso. La clase ya empezó.';
  const horaAhora = `${conDosDigitos(horaActual.getHours())}:${conDosDigitos(horaActual.getMinutes())}`;
  return `Sugerido: Tarde. Son las ${horaAhora} y el plazo vencía a las ${horaLimite}${cuando}.`;
}
/* número con coma y hasta 2 decimales, al estilo argentino */
const formatearNumero = numero => numero.toLocaleString('es-AR', { maximumFractionDigits: 2 });
/* id del alumno cuyo nombre completo coincide con el texto (sin tildes ni mayúsculas); undefined si no hay */
const idAlumnoPorNombre = nombre => {
  const clave = normalizarTexto(nombre);
  return clave
    ? Object.entries(estado.alumnos).find(([, a]) => normalizarTexto(nombreCompleto(a)) === clave)?.[0]
    : undefined;
};

/* ---------- recuperaciones (1.4.0) ---------- */
/* ¿puede ir la ficha "Usa recuperación" en este lugar? Solo en esporádicos (campo 'al') y reemplazos (campo 'rep') de
   una clase no cancelada, y nunca para alguien que es fijo de esta misma clase */
function recuperacionOfrecible(lugar, campo, id) {
  if (!id || !lugar.on || dialogoActual.legacy || dialogoActual.canceladaEsaFecha) return false;
  const idsFijos = dialogoActual.lugares.filter(x => x.on && x.fijo && x.name).map(x => idAlumnoPorNombre(x.name));
  if (idsFijos.includes(id)) return false;
  /* con falta a tiempo ya no usa la recuperación (vuelve a quedar libre); con falta tarde o sin aviso la pierde */
  if (campo === 'al') return !lugar.fijo && !lugar.aus && !!lugar.name && lugar.faltaAl !== 'ok';
  return !!dialogoActual.idClase && lugar.aus && !!lugar.rep && lugar.faltaRep !== 'ok';
}
/* qué recuperación se puede usar para ese alumno en la fecha del formulario (null si ninguna):
   { origen, vence, propia (la clase ya la usaba y su falta sigue), roto (la clase usaba una cuya falta ya no existe o
   no cuenta), retenida ('espera' si el alumno adeuda la cuota de ese mes, 'porClase' si ese mes pasó a por clase) }.
   Con roto y sin otra disponible, origen queda vacío: solo se muestra el aviso. */
function opcionRecuperacion(id) {
  const fecha = dialogoActual.fecha || dialogoActual.fechaTexto,
    original = dialogoActual.usaRecupOriginal[id] || '',
    propia = original ? respaldoDeRecuperacion(id, original) : null,
    alternativa = recuperacionParaUsar(id, fecha);
  if (propia && propia.vence >= fecha) return { origen: original, vence: propia.vence, propia: true, roto: false };
  const roto = !!original && !propia,
    retenida = roto ? recuperacionRetenida(id, original) : '';
  if (alternativa) return { origen: alternativa.origen, vence: alternativa.vence, propia: false, roto, retenida };
  return roto ? { origen: '', vence: '', propia: false, roto: true, retenida } : null;
}
/* estado inicial de un lugar al abrir el diálogo: si ya usaba una recuperación queda marcada; si su falta ya no existe
   queda anotada en "roto" para no perder el dato */
function iniciarRc(id) {
  const original = id ? dialogoActual.usaRecupOriginal[id] || '' : '';
  if (!original) return { id: id || '', on: false, roto: '' };
  return opcionRecuperacion(id)?.propia ? { id, on: true, roto: '' } : { id, on: false, roto: original };
}
/* cuando cambia el alumno escrito en un lugar (o en su reemplazo) se reinicia su estado; si tiene una recuperación
   para usar, queda MARCADA por defecto (se puede destildar: entonces paga aparte) */
function sincronizarRecuperaciones() {
  for (const lugar of dialogoActual.lugares)
    for (const campo of ['al', 'rep']) {
      const estadoRc = lugar.rc[campo],
        nombre = campo === 'al' ? lugar.name : lugar.rep,
        id = nombre ? idAlumnoPorNombre(nombre) || '' : '';
      if (id === estadoRc.id) continue;
      Object.assign(estadoRc, { id, on: false, roto: '' });
      if (!id || !recuperacionOfrecible(lugar, campo, id)) continue;
      const opcion = opcionRecuperacion(id);
      if (opcion?.origen) estadoRc.on = true;
      if (opcion?.roto) estadoRc.roto = dialogoActual.usaRecupOriginal[id];
    }
}
/* HTML de la ficha "Usa recuperación · vence 3/1" (y el aviso de falta sin respaldo) de un lugar; '' si no
   corresponde */
function recuperacionHtml(lugar, i, campo) {
  const id = lugar.rc[campo].id;
  if (!id || !recuperacionOfrecible(lugar, campo, id)) return '';
  const opcion = opcionRecuperacion(id);
  if (!opcion) return '';
  return (
    (opcion.roto
      ? `<span class="rc-aviso">${icono('alerta', 14)} ${
          opcion.retenida === 'espera'
            ? 'Recuperación en espera: adeuda la cuota'
            : opcion.retenida === 'porClase'
              ? 'Recuperación perdida: el mes pasó a por clase'
              : 'Sin falta que la respalde'
        }, se cobra aparte</span>`
      : '') +
    (opcion.origen
      ? `<button type="button" class="tf rc${lugar.rc[campo].on ? ' on' : ''}" data-x="recup" data-f="${campo}"
    data-i="${i}" aria-pressed="${lugar.rc[campo].on}">Usa recuperación, vence ${fechaDiaMes(opcion.vence)}</button>`
      : '')
  );
}
/* vuelve a dibujar solo las fichas de recuperación (cuando cambia un nombre escrito, sin redibujar todo el
   formulario) */
function actualizarRecuperaciones() {
  if (!dialogoActual) return;
  sincronizarRecuperaciones();
  formulario.querySelectorAll('[data-rc]').forEach(el => {
    const [campo, lugar] = el.dataset.rc.split('|');
    el.innerHTML = recuperacionHtml(dialogoActual.lugares[+lugar], +lugar, campo);
  });
}
/* ids que ganan una recuperación con las faltas cargadas: fijos ausentes que avisaron a tiempo, con membresía vigente
   ese día. Si la recuperación ya estaba vencida hoy y no estaba anotada antes (una falta vieja), no se anota. */
function recuperacionesGanadas(lugaresAusentes, fecha) {
  if (dialogoActual.canceladaEsaFecha) return [];
  return lugaresAusentes
    .map(lugar => ({ id: idAlumnoPorNombre(lugar.name), aviso: lugar.aviso }))
    .filter(({ id, aviso }) => id && ganaRecuperacion(id, fecha, aviso, false))
    .map(({ id }) => id)
    .filter(
      id =>
        dialogoActual.recupOriginal.includes(id) ||
        formatearFecha(sumarDias(parsearFecha(fecha), DIAS_RECUPERACION)) >= HOY
    );
}
/* ---------- cambiar un turno sin tocar el pasado (2.1.1, js/turnos.js) ---------- */
/* qué pasa con el turno guardado al guardar lo del formulario ('fijos' = ids de los fijos; los nombres sin ficha van
   como texto, así cuentan como cambio). null si es un turno nuevo o de un solo día. */
function planDelTurno(fecha, fijos) {
  const { idClase, idInstructor, instructorOriginal, legacy, clase } = dialogoActual,
    guardada = estado.agendas[instructorOriginal]?.clases?.[idClase];
  if (!idClase || legacy || !guardada || guardada.movidaDe || !fecha) return null;
  const nuevo = { dia: diaDeSemana(parsearFecha(fecha)), hora: clase.hora, sede: clase.sede, fijos },
    cambiaInstructor = idInstructor !== instructorOriginal,
    /* los nombres viejos sin ficha que ahora tienen una cuentan como la misma persona */
    antes = { ...guardada, alumnos: (guardada.alumnos || []).map(x => idAlumnoPorNombre(nombreDeAlumno(x)) || x) },
    corte = corteDe(fecha),
    dividir = cambiaElTurno(antes, nuevo, cambiaInstructor) && tieneFechasAntes(guardada, corte);
  return {
    dividir,
    /* sin dividir, igual hay que correr lo que viene si cambia el día o el instructor */
    mudar: dividir || cambiaInstructor || +guardada.dia !== nuevo.dia,
    cambiaHorario: +guardada.dia !== nuevo.dia || guardada.hora !== nuevo.hora,
    corte,
    dia: nuevo.dia,
    guardada
  };
}
/* los ids de los fijos según lo escrito ahora en el formulario */
const fijosDelFormulario = () =>
  dialogoActual.lugares.filter(x => x.on && x.fijo && x.name).map(x => idAlumnoPorNombre(x.name) || x.name);
/* "El cambio vale desde el jueves 17…" arriba de Guardar, solo si al guardar se va a dividir el turno */
function actualizarValeDesde() {
  const parrafo = formulario.querySelector('[data-vale]');
  if (!parrafo) return;
  const fecha = dialogoActual.fecha,
    plan = planDelTurno(fecha, fijosDelFormulario());
  parrafo.hidden = !plan?.dividir;
  parrafo.textContent = plan?.dividir
    ? `El cambio vale desde el ${diaYNumero(fecha)}. Las semanas anteriores quedan como estaban.`
    : '';
}
/* 'jueves 17' */
const diaYNumero = fecha =>
  `${DIAS_LARGOS[diaDeSemana(parsearFecha(fecha))].toLowerCase()} ${parsearFecha(fecha).getDate()}`;
/* lo cargado que vale solo para la fecha abierta (faltas, reemplazos, esporádicos, cancelación, ayudante) */
const huellaDeLaFecha = () =>
  JSON.stringify([
    dialogoActual.lugares.map(x => [
      x.on && !x.fijo ? x.name : '',
      x.aus,
      x.aus ? x.aviso : '',
      x.aus ? x.rep : '',
      x.faltaAl,
      x.faltaRep,
      x.rc.al.on,
      x.rc.rep.on
    ]),
    dialogoActual.canceladaEsaFecha,
    dialogoActual.cancha,
    dialogoActual.ayudante
  ]);

/* faltas cuya recuperación YA se usó y que con estos cambios dejarían de dar recuperación: [{ id, usadaEn }] */
function recuperacionesQueSePierden(ganadas, fecha) {
  const { idClase, idInstructor, instructorOriginal, fechaTexto, recupOriginal } = dialogoActual;
  if (!idClase) return [];
  const origenViejo = `${instructorOriginal}|${idClase}|${fechaTexto}`,
    plan = planDelTurno(fecha, fijosDelFormulario());
  /* el turno viejo conserva sus fechas hasta el corte tal cual */
  if (plan?.dividir && fechaTexto <= plan.corte) return [];
  /* mudada a la misma semana, el uso se reapunta a la clave nueva */
  const mismaClave =
    (idInstructor === instructorOriginal && fecha === fechaTexto) || (plan?.mudar && mismaSemana(fecha, fechaTexto));
  return recupOriginal
    .filter(id => !(mismaClave && ganadas.includes(id)))
    .map(id => ({ id, usada: recuperacionesDe(id).usadas.find(recuperacion => recuperacion.origen === origenViejo) }))
    .filter(x => x.usada)
    .map(x => ({ id: x.id, usadaEn: x.usada.usadaEn }));
}
/* { idAlumno: origen } de los esporádicos y reemplazos que usan una recuperación (solo los que siguen en la clase) */
function usosDeRecuperacion(idsExtra) {
  const usos = {};
  for (const lugar of dialogoActual.lugares)
    for (const campo of ['al', 'rep']) {
      const estadoRc = lugar.rc[campo],
        nombre = campo === 'al' ? lugar.name : lugar.rep,
        id = nombre ? idAlumnoPorNombre(nombre) : '';
      if (!id || id !== estadoRc.id || !idsExtra.includes(id)) continue;
      if ((campo === 'al' ? lugar.faltaAl : lugar.faltaRep) === 'ok') continue;
      if (estadoRc.on) {
        const opcion = opcionRecuperacion(id);
        if (opcion?.origen) usos[id] = opcion.origen;
      } else if (estadoRc.roto) usos[id] = estadoRc.roto;
    }
  return usos;
}

/* opciones válidas para un instructor en una fecha */
const horasPermitidas = (idInstructor, fechaTexto) =>
  horariosPosibles().filter(h => permitidoEnFranja(idInstructor, fechaTexto, h, ''));
/* ids de las sedes donde este instructor puede dar clase ese día y a esa hora, según sus franjas */
const sedesPermitidas = (idInstructor, fechaTexto, hora) =>
  listaSedes()
    .map(x => x.id)
    .filter(id => permitidoEnFranja(idInstructor, fechaTexto, hora, id));
/* abre el diálogo para crear un turno nuevo o editar uno existente (datos trae idInstructor, fechaTexto, hora e
   idClase si es existente) */
function abrirClase(datos) {
  if (!esStaff()) return;
  const isNew = !datos.idClase;
  const idInstructor =
    datos.idInstructor ||
    (estado.rol === 'admin'
      ? estado.filtros.instructor || estado.miIdInstructor || listaInstructores()[0]?.[0]
      : estado.miIdInstructor);
  if (!idInstructor || !estado.agendas[idInstructor]) {
    mostrarAviso(
      estado.rol === 'admin' ? 'Primero creá un instructor en Ajustes' : 'Tu cuenta no tiene un perfil de instructor'
    );
    return;
  }
  if (!puedeEditar(idInstructor)) return;
  const agenda = estado.agendas[idInstructor],
    fechaTexto = datos.fechaTexto || formatearFecha(diaHabil());
  if (isNew && estado.rol !== 'admin' && !(agenda.franjas || []).length) {
    mostrarAviso('Pedile al administrador que cargue tus horarios');
    return;
  }
  let clase = isNew
    ? {
        dia: diaDeSemana(parsearFecha(fechaTexto)),
        desde: fechaTexto,
        hora: datos.hora || horasEnPunto()[0],
        sede: estado.filtros.sede || listaSedes()[0]?.id || '',
        cupo: 4,
        alumnos: [],
        notas: ''
      }
    : copiaProfunda(agenda.clases?.[datos.idClase]);
  if (isNew && estado.rol !== 'admin') {
    const horas = horasPermitidas(idInstructor, fechaTexto);
    if (!horas.includes(clase.hora)) clase.hora = horas.find(h => h >= clase.hora) || horas[0] || clase.hora;
    const sedes = sedesPermitidas(idInstructor, fechaTexto, clase.hora);
    if (!sedes.includes(clase.sede)) clase.sede = sedes[0] || '';
  }
  const legacy = clase.tipo === 'esp',
    excepcion = isNew ? {} : copiaProfunda((agenda.exc || {})[datos.idClase + '|' + fechaTexto]);
  const reemp = excepcion.reemp || {},
    aus = excepcion.ausentes || [];
  const fij = legacy ? [] : clase.alumnos || [],
    esp = (legacy ? clase.alumnos || [] : []).concat((excepcion.extra || []).filter(x => !reemp[x]));
  const repOf = {},
    faltaExtra = excepcion.faltaExtra || {};
  for (const [idReemplazo, idAusente] of Object.entries(reemp)) repOf[idAusente] = idReemplazo;
  const list = fij
    .map(x => ({
      name: nombreDeAlumno(x),
      fijo: true,
      aus: aus.includes(x),
      aviso: aus.includes(x) ? (excepcion.aviso || {})[x] || 'ok' : 'ok',
      rep: repOf[x] ? nombreDeAlumno(repOf[x]) : '',
      idRep: repOf[x] || '',
      faltaRep: repOf[x] ? faltaExtra[repOf[x]] || '' : ''
    }))
    .concat(
      esp.map(x => ({
        name: nombreDeAlumno(x),
        fijo: false,
        aus: false,
        rep: '',
        idRep: '',
        idAl: x,
        faltaAl: faltaExtra[x] || ''
      }))
    );
  const cupo = Math.min(4, Math.max(cupoDeClase(clase), list.length));
  dialogoActual = {
    idInstructor: idInstructor,
    instructorOriginal: idInstructor,
    original: isNew ? null : { f: legacy ? clase.fecha : fechaTexto, h: clase.hora, s: clase.sede },
    idClase: datos.idClase || null,
    fechaTexto: fechaTexto,
    fecha: legacy ? clase.fecha : fechaTexto,
    clase: clase,
    legacy,
    canceladaEsaFecha: !!(excepcion.cancelada || (legacy && clase.cancelada)),
    /* ¿se paga la cancha de esa fecha cancelada? 'si' | 'no' ('' = fecha no cancelada, todavía sin elegir). Una
       cancelación vieja sin dato cuenta como 'no' (1.5.0, C3) */
    cancha:
      excepcion.cancha === 'si' || excepcion.cancha === 'no'
        ? excepcion.cancha
        : excepcion.cancelada || (legacy && clase.cancelada)
          ? 'no'
          : '',
    /* ayudante de esta fecha ('' = ninguno); ayudanteOriginal es el que estaba guardado */
    ayudante: isNew || legacy ? '' : excepcion.ayudante || '',
    ayudanteOriginal: isNew || legacy ? '' : excepcion.ayudante || '',
    /* recuperaciones de esta fecha como estaban guardadas: quiénes ganaron una (recup) y quiénes usan una
       (usaRecup) */
    recupOriginal: excepcion.recup || [],
    usaRecupOriginal: excepcion.usaRecup || {},
    /* alumnos de esta fecha que pasaron a otra clase (2.3.0) y qué hacer al cerrar si se eligió pasar uno */
    pasaA: excepcion.pasaA || {},
    despuesDeSalir: null,
    avisado: false,
    dandoDeBaja: false,
    mensaje: '',
    /* ventana en dos partes (2.0, C5): 'detalle' (una clase existente) o 'editar' (formulario); lo demás es lo que
       está abierto adentro del detalle */
    vista: isNew || datos.vista === 'editar' ? 'editar' : 'detalle',
    menu: '',
    elegirReemplazo: -1,
    /* por qué se canceló esta fecha ('' = sin motivo: no cancelada, o cancelada antes de la 2.3.0) */
    motivo: excepcion.motivo || '',
    cancelando: false,
    avisarGrupo: false,
    confirmandoSalida: false,
    huella: ''
  };
  dialogoActual.lugares = [0, 1, 2, 3].map(i => ({
    on: i < cupo,
    name: list[i]?.name || '',
    fijo: !!list[i]?.fijo,
    aus: !!list[i]?.aus,
    aviso: list[i]?.aviso || 'ok',
    motivo: '',
    /* falta de un esporádico (faltaAl) o del reemplazo (faltaRep): '' = no falta, o 'ok' | 'tarde' | 'sin' */
    faltaAl: list[i]?.faltaAl || '',
    motivoAl: '',
    faltaRep: list[i]?.faltaRep || '',
    motivoRep: '',
    rep: list[i]?.rep || '',
    /* estado de "usa recuperación" del alumno de este lugar (al) y de su reemplazo (rep) */
    rc: { al: iniciarRc(list[i]?.idAl), rep: iniciarRc(list[i]?.idRep) }
  }));
  /* "Sumar a una clase" de la ficha del alumno: la clase nueva se abre con el alumno ya puesto como fijo; no se guarda
     nada hasta tocar Guardar */
  if (isNew && datos.idAlumno && estado.alumnos[datos.idAlumno]) {
    Object.assign(dialogoActual.lugares[0], { name: nombreCompleto(estado.alumnos[datos.idAlumno]), fijo: true });
    dialogoActual.lugares[0].rc.al = iniciarRc(datos.idAlumno);
  }
  dialogoActual.teniaAlumnos = dialogoActual.lugares.some(x => x.name);
  dialogoActual.huellaFecha = huellaDeLaFecha();
  dibujarDialogo();
  /* sin cambios: Guardar apagado (con alumno precargado cuenta como cambio) */
  dialogoActual.huella = isNew && datos.idAlumno ? null : huellaActual();
  actualizarGuardar();
  try {
    dialogo.showModal();
  } catch (e) {
    dialogo.setAttribute('open', '');
  }
}
/* "huella" de lo cargado en la ventana: sirve para saber si hay cambios sin guardar */
const huellaActual = () =>
  new URLSearchParams(
    [...new FormData(formulario)].filter(([k]) => k !== 'notas').map(([k, v]) => [k, String(v)])
  ).toString() +
  '|' +
  String(new FormData(formulario).get('notas') ?? dialogoActual.clase.notas ?? '') +
  JSON.stringify(
    dialogoActual.lugares.map(x => [x.on, x.fijo, x.aus, x.aviso, x.faltaAl, x.faltaRep, x.rc.al.on, x.rc.rep.on])
  ) +
  [dialogoActual.canceladaEsaFecha, dialogoActual.cancha].join();
/* ¿hay cambios sin guardar? */
const hayCambios = () => !!dialogoActual && (dialogoActual.huella === null || huellaActual() !== dialogoActual.huella);
/* apaga "Guardar" si no hay cambios (o no hay conexión) y prende los avisos */
function actualizarGuardar() {
  if (!dialogoActual) return;
  actualizarValeDesde();
  const sinRed = navigator.onLine === false,
    /* una clase nueva se puede crear siempre (sin alumnos pregunta antes); editar queda apagado sin cambios */
    apagado = sinRed || (!!dialogoActual.idClase && !hayCambios() && !dialogoActual.avisado);
  /* clase nueva: el botón siempre dice "Crear clase" */
  const textoNuevo =
    !dialogoActual.idClase && !dialogoActual.avisado && dialogoActual.vista !== 'detalle' ? 'Crear clase' : '';
  formulario.querySelectorAll('[data-guardar]').forEach(b => {
    if (textoNuevo) b.textContent = textoNuevo;
    b.disabled = apagado;
    b.title = sinRed ? 'Sin conexión: conectate para guardar' : apagado ? 'No hay cambios para guardar' : '';
  });
}
/* cerrar la ventana: con cambios sin guardar pregunta primero "¿Guardar los cambios?" */
function pedirCierre() {
  if (!dialogoActual) return;
  /* Escape con una ventanita abierta la cierra primero: la ayuda, la pregunta de "sin alumnos" (vuelve a agregar) o la
     búsqueda de alumnos */
  if (dialogoActual.ayuda || dialogoActual.preguntaVacia || dialogoActual.buscando) {
    const accion = dialogoActual.ayuda ? 'ayudaCerrar' : dialogoActual.preguntaVacia ? 'vacioAgregar' : 'cerrarBusq';
    accionDeCampos(accion, formulario.querySelector(`[data-x=${accion}]`) || formulario) ||
      accionDeVacio(accion);
    return;
  }
  if (dialogoActual.confirmandoSalida) {
    /* Escape con el modal abierto = Seguir editando */
    dialogoActual.confirmandoSalida = false;
    dialogoActual.despuesDeSalir = null;
    dibujarDialogo();
    formulario.querySelector('header [data-x=close]')?.focus();
    return;
  }
  if (!hayCambios()) {
    cerrarDialogo();
    return;
  }
  leerDialogo();
  dialogoActual.confirmandoSalida = true;
  dibujarDialogo();
  formulario.querySelector('.salida [data-x=salirGuardar]')?.focus();
}
/* cierra el diálogo de Clase y olvida lo que tenía cargado */
function cerrarDialogo() {
  dialogoActual = null;
  try {
    dialogo.close();
  } catch (e) {
    dialogo.removeAttribute('open');
  }
}
/* lista para reemplazos: primero los de la categoría de la clase */
/* ids de los que van según lo cargado en el diálogo (nombres conocidos) */
function idsDelDialogo() {
  const id = idAlumnoPorNombre;
  return dialogoActual.lugares
    .filter(x => x.on && x.name)
    .flatMap(x => (x.aus ? (x.rep ? [x.rep] : []) : [x.name]))
    .map(id)
    .filter(Boolean);
}
/* texto del nivel del turno con el detalle de niveles dispares, según los alumnos cargados ahora */
function textoNivelDialogo() {
  const ids = idsDelDialogo(),
    nivel = nivelDelGrupo(ids),
    dispersion = dispersionDelGrupo(ids);
  /* detalle de niveles dispares: de mayor a menor nivel; las damas con su categoría y el valor ajustado */
  const detalleDispersion = dispersion
    ? `<span class="dsp">${icono('alerta', 14)} Niveles dispares (diferencia ${dispersion.dif}): ${[
        ...new Set(dispersion.xs)
      ]
        .sort((a, b) => valorDeAlumno(estado.alumnos[a]) - valorDeAlumno(estado.alumnos[b]))
        .map(x => {
          const alumno = estado.alumnos[x],
            valor = valorDeAlumno(alumno);
          return (
            escaparHtml(nombreDeAlumno(x)) +
            ' ' +
            (alumno.genero === 'dama'
              ? `${NOMBRES_CATEGORIA[+alumno.cat - 1]} dam (cuenta como ${NOMBRES_CATEGORIA[valor - 1]} cab)`
              : `${NOMBRES_CATEGORIA[valor - 1]} cab`)
          );
        })
        .join(', ')}</span>`
    : '';
  return (
    (nivel
      ? `Nivel del turno: <b>${etiquetaDeNivel(nivel)}</b> <span class="muted">(${formatearNumero(
          nivel.dam ? nivel.davg : nivel.avg
        )})</span>`
      : 'Nivel del turno: <span class="muted">sin datos (cargá alumnos con categoría)</span>') + detalleDispersion
  );
}
/* recalcula y muestra el nivel del turno cuando cambian los alumnos escritos en el formulario */
function actualizarNivel() {
  if (!dialogoActual) return;
  const lugares = dialogoActual.lugares;
  formulario.querySelectorAll('.slot').forEach((el, i) => {
    const campoAlumno = el.querySelector('[name^=al]'),
      campoReemplazo = el.querySelector('[name^=rep]');
    if (campoAlumno && !campoAlumno.disabled) lugares[i].name = campoAlumno.value.trim();
    if (campoReemplazo) lugares[i].rep = campoReemplazo.value.trim();
    /* el lugar se ve como ocupado en cuanto tiene un nombre (también si se escribió sin pasar por el buscador) */
    const buscaAca = dialogoActual.buscando && dialogoActual.lugarBusq === i;
    el.classList.toggle('lleno', !!(lugares[i].on && lugares[i].name && !buscaAca));
  });
  const cuadro = $('#lvlBox');
  if (cuadro) cuadro.innerHTML = textoNivelDialogo();
  actualizarAvisosFichaNueva();
  actualizarRecuperaciones();
}
/* aviso de ficha nueva: el nombre escrito no coincide con ningún alumno */
function distanciaEdicion(textoA, textoB) {
  if (Math.abs(textoA.length - textoB.length) > 2) return 9;
  let filaPrevia = [...Array(textoB.length + 1).keys()];
  for (let i = 1; i <= textoA.length; i++) {
    const filaNueva = [i];
    for (let j = 1; j <= textoB.length; j++)
      filaNueva[j] = Math.min(
        filaPrevia[j] + 1,
        filaNueva[j - 1] + 1,
        filaPrevia[j - 1] + (textoA[i - 1] === textoB[j - 1] ? 0 : 1)
      );
    filaPrevia = filaNueva;
  }
  return filaPrevia[textoB.length];
}
/* hasta unos pocos nombres de alumnos que se parecen al texto escrito (para sugerir en 'Ficha nueva') */
function nombresParecidos(texto) {
  const clave = normalizarTexto(texto),
    palabras = clave.split(' ').filter(x => x.length > 1);
  if (!palabras.length) return [];
  const all = Object.values(estado.alumnos).map(nombreCompleto).filter(Boolean),
    palabrasDe = texto => normalizarTexto(texto).split(' ');
  let parecidos = all.filter(x => palabras.every(p => palabrasDe(x).some(y => y.startsWith(p))));
  if (!parecidos.length) parecidos = all.filter(x => distanciaEdicion(normalizarTexto(x), clave) <= 2);
  return parecidos.sort((a, b) => a.localeCompare(b, 'es')).slice(0, 2);
}
/* ¿el nombre escrito no coincide con ningún alumno cargado? (se crearía una ficha nueva) */
const esFichaNueva = nombre => !!normalizarTexto(nombre) && !idAlumnoPorNombre(nombre);
/* aviso 'Ficha nueva' con botones para elegir un nombre parecido; '' si el alumno ya existe */
function avisoFichaNuevaHtml(nombre, campo, lugar) {
  if (!esFichaNueva(nombre)) return '';
  const parecidos = nombresParecidos(nombre);
  return `<span class="nfx">Ficha nueva: no está en la lista.</span>${
    parecidos.length
      ? ` ¿Quisiste decir ${parecidos
          .map(
            x => `<button type="button" class="linkb" data-x="sug" data-f="${campo}" data-i="${lugar}"
  data-v="${escaparHtml(x)}">${escaparHtml(x)}</button>`
          )
          .join(' o ')}?`
      : ''
  }`;
}
/* redibuja los avisos de 'Ficha nueva' debajo de cada lugar del formulario */
function actualizarAvisosFichaNueva() {
  if (!dialogoActual) return;
  formulario.querySelectorAll('[data-nf]').forEach(el => {
    const [campo, lugar] = el.dataset.nf.split('|'),
      inp = formulario.querySelector(`[name="${campo}${lugar}"]`);
    el.innerHTML = inp && !inp.disabled ? avisoFichaNuevaHtml(inp.value, campo, lugar) : '';
  });
}
/* lista para reemplazos: primero mismo nivel y objetivo, después mismo nivel. Devuelve [{ nombre, etiqueta }] */
function listaDeReemplazos(omitir, objetivo, nivel) {
  const omitidos = new Set((omitir || []).map(normalizarTexto));
  const rank = alumno =>
    (nivel && valorDeAlumno(alumno) === nivel ? 0 : 2) +
    (objetivo && objetivo !== 'mix' && alumno.obj === objetivo ? 0 : 1);
  return Object.values(estado.alumnos)
    .filter(a => !omitidos.has(normalizarTexto(nombreCompleto(a))))
    .sort((x, y) => rank(x) - rank(y) || compararAlumnos(x, y))
    .map(a => {
      const sameC = nivel && valorDeAlumno(a) === nivel,
        sameO = objetivo && objetivo !== 'mix' && a.obj === objetivo;
      return {
        nombre: nombreCompleto(a),
        etiqueta:
          [categoriaPorId(a.cat)?.nombre || 'Sin categoría', GENEROS[a.genero] || '', OBJETIVOS[a.obj] || '']
            .filter(Boolean)
            .join(', ') + (sameC && sameO ? ', mismo nivel y objetivo' : sameC ? ', mismo nivel' : '')
      };
    });
}
/* lo mismo en <option> para el buscador del formulario */
const opcionesReemplazo = (omitir, objetivo, nivel) =>
  listaDeReemplazos(omitir, objetivo, nivel)
    .map(x => `<option value="${escaparHtml(x.nombre)}" label="${escaparHtml(x.etiqueta)}">`)
    .join('');
/* las 3 fichas de tipo de falta de un esporádico (campo 'al') o de un reemplazo (campo 'rep'), con la frase que explica
   el tipo sugerido */
const tiposDeFaltaExtraHtml = (lugar, i, campo) => {
  const actual = campo === 'al' ? lugar.faltaAl : lugar.faltaRep,
    motivo = campo === 'al' ? lugar.motivoAl : lugar.motivoRep,
    nombre = campo === 'al' ? lugar.name : lugar.rep;
  return `<div class="tipos-falta" role="group" aria-label="Cuándo avisó ${escaparHtml(nombre)}">${TIPOS_DE_FALTA.map(
    ([tipo, texto]) => `<button type="button" class="tf ${tipo}${actual === tipo ? ' on' : ''}"
    data-x="avisoE" data-f="${campo}" data-i="${i}" data-t="${tipo}"
    aria-pressed="${actual === tipo}">${texto}</button>`
  ).join('')}</div>${motivo ? `<p class="hint tf-motivo">${escaparHtml(motivo)}</p>` : ''}`;
};
/* etiqueta corta de la falta ("Tarde 50%"); '' si avisó a tiempo */
const etiquetaDeFalta = tipo =>
  tipo && tipo !== 'ok' ? `<span class="tag-falta ${tipo}">${TIPOS_DE_FALTA.find(t => t[0] === tipo)[2]}</span>` : '';
/* fila "Ayudante (solo el [fecha])" del diálogo (1.5.0, C1). Se muestra si el turno ya existe, no es de un solo día
   y la fecha no está cancelada, y además el líder es la academia vinculada o esa fecha ya tiene un ayudante guardado.
   En ese segundo caso (el vínculo cambió después) solo se puede dejar el que está o quitarlo. Los candidatos ocupados
   a esa hora aparecen deshabilitados. */
function ayudanteHtml(textoFecha) {
  const dato = dialogoActual,
    guardado = dato.ayudanteOriginal;
  if (!dato.idClase || dato.legacy || dato.canceladaEsaFecha) return '';
  const vinculado = estado.config.academiaInst === dato.idInstructor;
  if (!vinculado && !guardado) return '';
  const fecha = dato.fecha || dato.fechaTexto,
    candidatos = listaInstructores().filter(([id]) => id !== dato.idInstructor && (vinculado || id === guardado));
  return (
    `<label class="w ayu-fila">Ayudante (solo el ${escaparHtml(textoFecha)})<select name="ayu">` +
    '<option value="">Ninguno</option>' +
    candidatos
      .map(([id, a]) => {
        const ocupado = !!fecha && !!dato.clase.hora && !!choqueDeInstructor(id, fecha, dato.clase.hora, dato.idClase);
        return `<option value="${escaparHtml(id)}"${id === dato.ayudante ? ' selected' : ''}${
          ocupado ? ' disabled' : ''
        }>${escaparHtml(a.nombre || 'Instructor')}${ocupado ? ' (ocupado)' : ''}</option>`;
      })
      .join('') +
    '</select></label>'
  );
}
/* fila "Cancha: se paga / no se paga" (1.5.0, C3): solo aparece cuando la fecha está cancelada. La opción sugerida sale
   del plazo de cancelación (canchaPorDefecto); lo que ya estaba guardado se respeta. */
function canchaHtml() {
  const dato = dialogoActual;
  if (!dato.idClase || !dato.canceladaEsaFecha) return '';
  const opcion = (valor, texto) =>
    `<label class="chk"><input type="radio" name="pagaCancha" value="${valor}"${
      dato.cancha === valor ? ' checked' : ''
    }> ${texto}</label>`;
  return (
    '<div class="cancha-fila" role="radiogroup" aria-label="Cancha"><b>Cancha:</b> ' +
    opcion('si', 'se paga') +
    opcion('no', 'no se paga') +
    '<span class="sub">Sugerido según el plazo de cancelación</span></div>'
  );
}
/* ¿el ayudante ya tiene otra clase (propia o como ayudante) en esa fecha y hora? Devuelve el mensaje o '' */
function mensajeAyudanteOcupado(idAyudante, fecha, hora, idClase) {
  const choque = choqueDeInstructor(idAyudante, fecha, hora, idClase);
  return choque
    ? `${nombreDeInstructor(idAyudante)} ya tiene otra clase el ${fechaLarga(fecha)} a las ${choque.hora}.`
    : '';
}
/* ---------- ventana en dos partes (2.0, C5): detalle y editar ---------- */
/* texto de cada tipo de falta en el detalle */
const TEXTO_DE_FALTA = { ok: 'Avisó a tiempo', tarde: 'Avisó tarde', sin: 'Sin aviso' };
/* "¿Guardar los cambios?" (aparece al cerrar con cambios sin guardar) */
function salidaHtml() {
  if (!dialogoActual.confirmandoSalida) return '';
  /* modal al frente: el velo (tocarlo = seguir editando) y la tarjeta son hermanos, así un clic en la tarjeta
     no cuenta como clic en el velo */
  const pregunta = dialogoActual.despuesDeSalir ? '¿Guardar los cambios antes de pasarlo?' : '¿Guardar los cambios?';
  return `<div class="salida-m"><button type="button" class="salida-velo" data-x="salirSeguir" tabindex="-1"
  aria-label="Seguir editando"></button><div class="salida" role="alertdialog" aria-modal="true"
  aria-label="Cambios sin guardar"><b>${pregunta}</b><div class="acts"><button type="button"
  class="pri" data-x="salirGuardar">Guardar</button><button type="button" class="ghost"
  data-x="salirDescartar">Descartar</button><button type="button" class="ghost"
  data-x="salirSeguir">Seguir editando</button></div></div></div>`;
}
/* quiénes vienen según lo cargado ahora: fijos que no faltan, esporádicos sin falta y reemplazos sin falta */
function cuantosVienen() {
  return dialogoActual.lugares.reduce((total, x) => {
    if (!x.on || !x.name) return total;
    if (x.fijo) return total + (x.aus ? (x.rep && !x.faltaRep ? 1 : 0) : 1);
    return total + (x.faltaAl ? 0 : 1);
  }, 0);
}
/* datos para armar la lista de reemplazos de ahora: a quién omitir, objetivo y nivel de quienes van */
function datosDeReemplazo() {
  const presentes = dialogoActual.lugares
    .filter(x => x.on && x.name && !x.aus)
    .map(x => idAlumnoPorNombre(x.name))
    .filter(Boolean);
  return {
    omitir: dialogoActual.lugares.filter(x => x.on && x.name).map(x => x.name),
    objetivo: objetivoDeGrupo(presentes),
    nivel: nivelDelGrupo(presentes)?.cv
  };
}
/* una fila del detalle: el alumno (o el reemplazo), su rol y su falta; al tocarla abre el menú de faltas */
function filaDeAlumnoHtml(i, campo, nombre, falta, puedeFaltar) {
  const lugar = dialogoActual.lugares[i],
    rol = campo === 'rep' ? 'Reemplazo' : lugar.fijo ? 'Fijo' : 'Esporádico',
    clave = campo + '|' + i,
    abierto = dialogoActual.menu === clave,
    conPases = { excepcion: { pasaA: dialogoActual.pasaA } },
    paso = falta && campo === 'fijo' ? paseDe(conPases, idAlumnoPorNombre(nombre)) : null,
    pildora =
      rol === 'Fijo' ? '<span class="fijo mini">Fijo</span>' : `<span class="det-rol">${escaparHtml(rol)}</span>`,
    marca = paso
      ? `<span class="tag-paso">Pasó al ${escaparHtml(diaYNumero(paso.fecha))}, ${paso.hora}</span>`
      : falta
      ? `<span class="tag-falta ${falta}">${TEXTO_DE_FALTA[falta]}</span>`
      : dialogoActual.canceladaEsaFecha
        ? ''
        : '<span class="tag-viene">Viene</span>';
  const opciones = [
    ['vino', 'Vino'],
    ['ok', 'Avisó a tiempo'],
    ['tarde', 'Avisó tarde'],
    ['sin', 'Sin aviso']
  ];
  const actual = paso ? '' : falta || 'vino';
  /* la opción con teclado (o sin mantener apretado) para pasarlo a otra clase */
  const pasar = abierto && alumnoDelDetalle(campo, i)
    ? `<button type="button" role="menuitem" class="tf pasar" data-x="pasar" data-f="${campo}"
    data-i="${i}">Pasar a otra clase</button>`
    : '';
  const menu = abierto
    ? `<div class="det-menu" role="menu" aria-label="Faltas de ${escaparHtml(nombre)}">${opciones
        .map(
          ([t, texto]) => `<button type="button" role="menuitemradio" class="tf${actual === t ? ' on' : ''}"
    data-x="mSet" data-f="${campo}" data-i="${i}" data-t="${t}" aria-checked="${actual === t}">${texto}</button>`
        )
        .join('')}${pasar}</div>${
        campo !== 'fijo' ? `<div class="rc-box" data-rc="${campo === 'rep' ? 'rep' : 'al'}|${i}">${recuperacionHtml(
          lugar,
          i,
          campo === 'rep' ? 'rep' : 'al'
        )}</div>` : ''
      }`
    : '';
  const cuerpo = `<span class="det-nom">${escaparHtml(nombre)}</span>${pildora}${marca}`;
  return `<li class="det-fila${falta ? ' falto' : ''}${abierto ? ' abierto' : ''}">${
    puedeFaltar
      ? `<button type="button" class="det-btn" data-x="mAl" data-f="${campo}" data-i="${i}" aria-expanded="${abierto}"
    aria-haspopup="menu">${cuerpo}</button>`
      : `<span class="det-btn">${cuerpo}</span>`
  }${menu}</li>`;
}
/* Quién se puede pasar a otra clase desde el detalle: campo 'fijo', 'al' (esporádico) o 'rep' y el lugar i. Devuelve
   { idAlumno, nombre, origen: 'instructor|clase|fecha' } o null (clase cancelada o pasada, sin ficha, con falta). */
export function alumnoDelDetalle(campo, i) {
  const dato = dialogoActual,
    lugar = dato?.lugares[i];
  if (!lugar || !dato.idClase || dato.legacy || dato.canceladaEsaFecha || dato.vista !== 'detalle') return null;
  if (dato.fechaTexto < HOY || !puedeEditar(dato.instructorOriginal)) return null;
  const nombre = campo === 'rep' ? lugar.rep : lugar.name,
    falta = campo === 'fijo' ? lugar.aus : campo === 'rep' ? lugar.faltaRep : lugar.faltaAl,
    idAlumno = idAlumnoPorNombre(nombre);
  if (!idAlumno || falta) return null;
  return { idAlumno, nombre, origen: `${dato.instructorOriginal}|${dato.idClase}|${dato.fechaTexto}` };
}
/* cierra el detalle y sigue con 'continuar(alumno)'; con cambios sin guardar pregunta antes. Devuelve lo que devuelva
   'continuar', o null si quedó preguntando. */
export function pedirPase(alumno, continuar) {
  if (!hayCambios()) {
    cerrarDialogo();
    return continuar(alumno);
  }
  leerDialogo();
  dialogoActual.despuesDeSalir = () => continuar(alumno, true);
  dialogoActual.confirmandoSalida = true;
  dialogoActual.menu = '';
  dibujarDialogo();
  formulario.querySelector('.salida [data-x=salirGuardar]')?.focus();
  return null;
}
/* "Guardar" o "Descartar" en la pregunta de salida: cierra y, si se estaba por pasar un alumno, sigue */
async function salirDe(guardando) {
  const sigue = dialogoActual.despuesDeSalir;
  dialogoActual.confirmandoSalida = false;
  dialogoActual.despuesDeSalir = null;
  if (guardando) await guardarDialogo();
  else cerrarDialogo();
  /* si la validación no dejó guardar, la ventana sigue abierta y no se pasa a nadie */
  if (sigue && !dialogoActual) sigue();
}
/* la parte "reemplazo" de un fijo que faltó: el reemplazo elegido o el botón para elegir uno, con su lista */
function reemplazoDeFijoHtml(i, puedeFaltar) {
  const lugar = dialogoActual.lugares[i];
  if (!lugar.aus) return '';
  if (lugar.rep)
    return (
      filaDeAlumnoHtml(i, 'rep', lugar.rep, lugar.faltaRep, puedeFaltar) +
      `<li class="det-acc"><button type="button" class="txt" data-x="repQuitar"
      data-i="${i}">Quitar reemplazo</button></li>`
    );
  if (dialogoActual.elegirReemplazo !== i)
    return `<li class="det-acc"><button type="button" class="ghost" data-x="repAbrir"
    data-i="${i}">Elegir reemplazo</button></li>`;
  const { omitir, objetivo, nivel } = datosDeReemplazo(),
    lista = listaDeReemplazos(omitir, objetivo, nivel);
  return `<li class="det-acc det-rep-lista"><label class="det-buscar">Reemplazo de ${escaparHtml(lugar.name)}<input
  type="search" data-repbuscar placeholder="Buscá un alumno" autocomplete="off"></label><div class="det-opciones"
  role="listbox">${lista
    .map(
      x => `<button type="button" class="det-op" role="option" data-x="repSet" data-i="${i}"
    data-n="${escaparHtml(x.nombre)}"><b>${escaparHtml(x.nombre)}</b><span>${escaparHtml(x.etiqueta)}</span></button>`
    )
    .join('')}</div><p class="hint" data-repvacio hidden>No hay alumnos con ese nombre</p><button type="button"
  class="txt" data-x="repCerrar">Cancelar</button></li>`;
}
/* "Movida del miércoles 23 a las 10:00" (2.3.0): solo en una clase movida "solo esta fecha" */
function movidaDesdeHtml() {
  const [idClase, fecha] = String(dialogoActual.clase.movidaDe || '').split('|');
  if (!fecha) return '';
  const hora = estado.agendas[dialogoActual.instructorOriginal]?.clases?.[idClase]?.hora;
  return `<p class="det-movida">Movida del ${diaYNumero(fecha)}${hora ? ` a las ${escaparHtml(hora)}` : ''}</p>`;
}
/* motivos para cancelar una fecha (2.3.0): [clave que se guarda, texto del botón, cómo se lee en el detalle] */
const MOTIVOS = [
  ['lluvia', 'Lluvia', ' por lluvia'],
  ['feriado', 'Feriado', ' por feriado'],
  ['instructor', 'Instructor', ' por el instructor'],
  ['faltan', 'Faltan alumnos', ' porque faltan alumnos'],
  ['otro', 'Otro', ' por otro motivo']
];
/* al cancelar esta fecha: primero "¿Por qué?" y, ya elegido, "¿Hay que pagar la cancha igual?" */
function cancelarHtml() {
  if (!dialogoActual.motivo)
    return `<div class="det-panel" role="group" aria-label="Cancelar esta fecha"><b>¿Por qué se cancela esta
  fecha?</b><div class="det-motivos">${MOTIVOS.map(
    ([clave, texto]) => `<button type="button" class="ghost" data-x="cancMotivo" data-v="${clave}">${texto}</button>`
  ).join('')}</div><button type="button" class="txt" data-x="cancVolver">No cancelar</button></div>`;
  const sugerido = canchaPorDefecto(dialogoActual.fecha || dialogoActual.fechaTexto, dialogoActual.clase.hora);
  const boton = (valor, texto) =>
    `<button type="button" class="${sugerido === valor ? 'pri' : 'ghost'}" data-x="cancOk" data-v="${valor}">${texto}${
      sugerido === valor ? ' <small>(sugerido)</small>' : ''
    }</button>`;
  return `<div class="det-panel" role="group" aria-label="Cancelar esta fecha"><b>¿Hay que pagar la cancha
  igual?</b><div
  class="acts">${boton('si', 'Sí, se paga')}${boton('no', 'No se paga')}<button type="button" class="txt"
  data-x="cancVolver">No cancelar</button></div></div>`;
}
/* "Avisar al grupo": un enlace de WhatsApp por alumno que tiene teléfono */
function grupoHtml() {
  const enlaces = idsDelDialogo()
    .map(id => enlaceWhatsAppAlumno(id, 'det-wa', escaparHtml(nombreDeAlumno(id))))
    .filter(Boolean);
  return `<div class="det-panel" role="group" aria-label="Avisar al grupo">${
    enlaces.length
      ? `<b>Elegí a quién avisar</b><div class="det-was">${enlaces.join('')}</div>`
      : '<b>Ninguno de los alumnos tiene teléfono cargado.</b>'
  }</div>`;
}
/* la primera parte de la ventana de una clase existente: datos, alumnos y botones (2.0, C5) */
function detalleHtml() {
  const dato = dialogoActual,
    clase = dato.clase,
    fecha = dato.fecha || dato.fechaTexto,
    puedeFaltar = !dato.legacy && !dato.canceladaEsaFecha,
    cupo = dato.lugares.filter(x => x.on).length,
    vienen = cuantosVienen(),
    est = estadoDelTurno({ cancelada: dato.canceladaEsaFecha, cantidad: vienen, clase: { cupo } }),
    fin = minutosAHora(horaAMinutos(clase.hora) + DURACION_MIN),
    sede = sedePorId(clase.sede),
    nivelHtml = textoNivelDialogo();
  const filas = dato.lugares
    .map((x, i) => {
      if (!x.on || !x.name) return '';
      if (x.fijo)
        return (
          filaDeAlumnoHtml(i, 'fijo', x.name, x.aus ? x.aviso : '', puedeFaltar) + reemplazoDeFijoHtml(i, puedeFaltar)
        );
      return filaDeAlumnoHtml(i, 'al', x.name, x.faltaAl, puedeFaltar);
    })
    .join('');
  const ayudante = dato.ayudante ? ` con ${escaparHtml(nombreDeInstructor(dato.ayudante))}` : '';
  /* como la ficha 5.3: estado, fecha, hora grande, nivel, sede e instructor, cupo con puntitos y los alumnos */
  const presentes = dato.lugares.filter(x => x.on && x.name),
    fijos = presentes.filter(x => x.fijo).length,
    esporadicos = presentes.length - fijos,
    puntos = Array.from(
      { length: cupo },
      (_, k) => `<i class="${k < fijos ? 'on' : k < presentes.length ? 'es' : ''}"></i>`
    ).join('');
  const nivelGrande = nivelDelGrupo(idsDelDialogo());
  return `<div class="det">
  <p class="det-estado ${est.clase} est-${est.clave}"><i></i>${escaparHtml(est.texto)}</p>
  <p class="det-fecha">${escaparHtml(
    parsearFecha(fecha).toLocaleDateString('es-AR', { weekday: 'long', day: 'numeric', month: 'long' }).replace(',', '')
  )}</p>
  <p class="det-hora"><b>${escaparHtml(clase.hora)}</b><span>– ${fin}</span></p>
  ${movidaDesdeHtml()}${nivelGrande ? `<p class="det-nivel">${escaparHtml(etiquetaDeNivel(nivelGrande))}</p>` : ''}
  <ul class="det-datos"><li><span class="cq" style="--c:${colorValido(colorDeSede(clase.sede))}"></span>${escaparHtml(
    sede?.nombre || 'Sin sede'
  )}</li><li>${icono('instructor', 16)}${escaparHtml(nombreDeInstructor(dato.idInstructor))}${ayudante}</li></ul>
  <div class="det-cupo"><b>${vienen}<small>/${cupo}</small></b><span class="dots">${puntos}</span><small>${
    pluralizar(fijos, 'fijo', 'fijos')
  }${esporadicos ? ' y ' + pluralizar(esporadicos, 'esporádico', 'esporádicos') : ''}</small></div>
  <p class="lvl">${nivelHtml}</p>
  <ul class="det-lista">${filas || '<li class="det-vacio">Todavía no hay alumnos en esta clase.</li>'}</ul>
  ${
    puedeFaltar && filas
      ? '<p class="hint">Tocá para marcar una falta. Mantené apretado para pasarlo a otra clase.</p>'
      : ''
  }
  ${dato.cancelando ? cancelarHtml() : ''}${dato.avisarGrupo ? grupoHtml() : ''}
  ${
    dato.canceladaEsaFecha
      ? `<p class="det-cancelada">Cancelada${MOTIVOS.find(([clave]) => clave === dato.motivo)?.[2] || ''}${
          dato.cancha === 'si' ? '. La cancha se paga' : dato.cancha === 'no' ? '. La cancha no se paga' : ''
        }. Es solo esta fecha: los alumnos fijos conservan su lugar la semana que viene.</p>${
          fecha >= HOY && esStaff()
            ? `<button type="button" class="pri det-usar" data-x="usar">${icono(
                'agregar',
                20
              )}Usar este horario</button>`
            : ''
        }`
      : ''
  }
  <div class="det-botones">
  <button type="button" class="ghost" data-x="avisarGrupo">${icono('mensaje', 20)}Avisar al grupo</button>
  ${
    dato.canceladaEsaFecha
      ? '<button type="button" class="txt det-canc" data-x="react">Reactivar esta fecha</button>'
      : `<button type="button" class="txt det-canc" data-x="canc">${icono('cerrar', 18)}Cancelar esta fecha</button>`
  }</div>
  <div class="acts det-pie"><button type="button" class="pri" data-x="detGuardar"
  data-guardar>Guardar</button></div></div>`;
}
/* la categoría de un alumno (por su nombre) con su puntito, para la lista del formulario */
function categoriaDeAlumnoHtml(nombre) {
  const alumno = estado.alumnos[idAlumnoPorNombre(nombre)],
    texto = alumno ? NOMBRES_CATEGORIA[+alumno.cat - 1] || 'Sin categoría' : 'Nuevo';
  return `<span class="al-cat"><i></i>${escaparHtml(texto)}</span>`;
}
/* los alumnos que se pueden sumar y coinciden con lo escrito (sin los que ya están en la clase). En compu van todos: la
   lista tiene alto fijo y se recorre por dentro */
function alumnosParaSumar() {
  const buscadas = normalizarTexto(dialogoActual.busqueda || '').split(' ').filter(Boolean),
    yaEstan = otrosLugares()
      .flatMap(x => [x.name, x.rep])
      .map(normalizarTexto),
    libres = Object.values(estado.alumnos)
      .sort(compararAlumnos)
      .filter(a => !yaEstan.includes(normalizarTexto(nombreCompleto(a)))),
    coinciden = libres.filter(a => buscadas.every(palabra => normalizarTexto(nombreCompleto(a)).includes(palabra)));
  return (coinciden.length ? coinciden : losMasParecidos(libres, buscadas)).slice(0, esCelular() ? 8 : undefined);
}
/* los lugares de la clase, sin contar el que se está buscando (al corregir un nombre, ese alumno se sugiere) */
const otrosLugares = () =>
  dialogoActual.lugares.filter((_, i) => !dialogoActual.buscando || i !== dialogoActual.lugarBusq);
/* nadie coincide letra por letra: los que se parecen (una letra cambiada, de más o de menos), del más al menos
   parecido */
function losMasParecidos(alumnos, buscadas) {
  const parecido = alumno => {
    const palabras = normalizarTexto(nombreCompleto(alumno)).split(' ');
    let total = 0;
    for (const buscada of buscadas) {
      const menor = Math.min(
        ...palabras.flatMap(x => [distanciaEdicion(x, buscada), distanciaEdicion(x.slice(0, buscada.length), buscada)])
      );
      if (menor > (buscada.length > 5 ? 2 : buscada.length > 2 ? 1 : 0)) return Infinity;
      total += menor;
    }
    return total;
  };
  return alumnos
    .map(alumno => ({ alumno, distancia: parecido(alumno) }))
    .filter(x => x.distancia < Infinity)
    .sort((x, y) => x.distancia - y.distancia)
    .map(x => x.alumno);
}
/* la lista de resultados del buscador de alumnos */
function resultadosDeAlumnosHtml() {
  const lista = alumnosParaSumar(),
    escrito = (dialogoActual.busqueda || '').trim(),
    yaEsta = otrosLugares().some(x => x.name && normalizarTexto(x.name) === normalizarTexto(escrito)),
    /* el nombre no existe: se ofrece crear la ficha acá mismo (desde 3 letras, para no molestar mientras se escribe) */
    crear =
      crearAlumno && escrito.length > 2 && !yaEsta && esFichaNueva(escrito)
        ? `<li class="al-crear"><button type="button" class="tinte" data-x="crearAl">${icono(
            'agregar',
            20
          )}<span>Crear nuevo alumno: <b>${escaparHtml(nombrePropio(escrito))}</b></span></button></li>`
        : '';
  return (lista.length
    ? lista
        .map(
          a => `<li><button type="button" data-x="pick" data-n="${escaparHtml(nombreCompleto(a))}"><span>${escaparHtml(
            nombreCompleto(a)
          )}</span>${categoriaDeAlumnoHtml(nombreCompleto(a))}</button></li>`
        )
        .join('')
    : `<li class="al-nada">${yaEsta ? 'Ya está en esta clase.' : 'No hay alumnos con ese nombre.'}</li>`) + crear;
}
/* "leandro bes" → "Leandro Bes" (si ya tiene alguna mayúscula, se respeta como se escribió) */
const nombrePropio = texto => {
  const limpio = texto.trim().replace(/\s+/g, ' ');
  return limpio === limpio.toLowerCase()
    ? limpio.replace(/(^|[ '-])(\p{L})/gu, (_, antes, letra) => antes + letra.toUpperCase())
    : limpio;
};
/* el buscador con la lista de alumnos, en el lugar que se tocó (en el celular sube al borde de arriba) */
function buscadorDeAlumnosHtml() {
  return `<div class="al-busq"><label class="al-buscar"><input id="aluQ" type="search" placeholder="Buscar alumno"
      value="${escaparHtml(dialogoActual.busqueda || '')}" autocomplete="off" aria-label="Buscar alumno"><button
      type="button" class="al-x" data-x="cerrarBusq" aria-label="Cerrar la búsqueda">${icono(
        'quitar',
        20
      )}</button></label><ul class="al-res" id="aluRes">${resultadosDeAlumnosHtml()}</ul></div>`;
}
/* la fila de un lugar sin alumno: "Agregar alumno" (abre el buscador para ese lugar) con una cruz que cierra el lugar;
   o, si está cerrado, "Lugar cerrado" tachado (tocarlo lo vuelve a abrir) */
function lugarVacioHtml(lugar, i) {
  if (!lugar.on)
    return `<div class="al-vacio cerrado"><button type="button" class="al-agregar" data-x="slot" data-i="${i}"
      aria-label="Habilitar el lugar ${i + 1}" title="Habilitar este lugar"><s>Lugar cerrado</s></button></div>`;
  if (dialogoActual.buscando && dialogoActual.lugarBusq === i) return buscadorDeAlumnosHtml();
  const abiertos = dialogoActual.lugares.filter(x => x.on).length;
  return `<div class="al-vacio"><button type="button" class="al-agregar" data-x="addAl" data-i="${i}">${icono(
    'agregar',
    20
  )}Agregar alumno</button>${
    abiertos > 1
      ? `<button type="button" class="al-x" data-x="slot" data-i="${i}" aria-label="Cerrar el lugar ${i + 1}"
      title="Cerrar este lugar">${icono('quitar', 20)}</button>`
      : ''
  }</div>`;
}
/* "Cómo funcionan los alumnos": ventana corta con una línea por cosa; lo cargado no se pierde al abrirla ni
   al cerrarla */
function ayudaHtml() {
  if (!dialogoActual.ayuda) return '';
  const fila = (dibujo, titulo, texto) =>
    `<li><span class="ayu-i">${dibujo}</span><span><b>${titulo}</b> ${texto}</span></li>`;
  return `<div class="salida-m ayuda-m"><button type="button" class="salida-velo" data-x="ayudaCerrar" tabindex="-1"
  aria-label="Cerrar la ayuda"></button><div class="salida" role="dialog" aria-modal="true"
  aria-label="Cómo funcionan los alumnos"><div class="ayu-enc"><b>Cómo funcionan los alumnos</b><button type="button"
  class="ic cerrar-plano" data-x="ayudaCerrar" aria-label="Cerrar">${icono(
    'quitar',
    22
  )}</button></div><ul class="ayu-lista">${fila(
    `<span class="repite on">${icono('repite', 22)}</span>`,
    'Fijo',
    'viene todas las semanas.'
  )}${fila(`<span class="repite">${icono('repite', 22)}</span>`, 'Esporádico', 'viene solo esa fecha.')}${fila(
    icono('quitar', 22),
    'Cerrar un lugar',
    'la clase queda con menos lugares.'
  )}${
    dialogoActual.idClase
      ? fila(
          '<span class="ayu-falta">Falta</span>',
          'Falta',
          'avisó que no viene ese día; podés cargar un reemplazo.'
        ) +
        fila(
          icono('info', 22),
          'Recuperación',
          `si un alumno con membresía avisa a tiempo, gana una recuperación de ${DIAS_RECUPERACION} días.`
        )
      : ''
  }</ul></div></div>`;
}
/* guardar sin alumnos pregunta, no obliga */
function sinAlumnosHtml() {
  if (!dialogoActual.preguntaVacia) return '';
  return `<div class="salida-m"><button type="button" class="salida-velo" data-x="vacioAgregar" tabindex="-1"
  aria-label="Agregar alumnos"></button><div class="salida" role="alertdialog" aria-modal="true"
  aria-label="Todavía no cargaste alumnos"><b>Todavía no cargaste alumnos</b><p>¿Querés guardar el turno igual?</p><div
  class="acts"><button type="button" class="pri" data-x="vacioGuardar">Guardar igual</button><button type="button"
  class="ghost" data-x="vacioAgregar">Agregar alumnos</button></div></div></div>`;
}
/* arma lo que se ve del formulario (días, hora, sede, instructor y el título) sobre los campos de siempre, que quedan
   ocultos pero siguen siendo los que se leen al guardar */
function armarCamposVisibles() {
  const campo = nombre => formulario.querySelector(`[name="${nombre}"]`),
    fecha = campo('fecha')?.value,
    selectHora = campo('hora'),
    hora = selectHora?.value || '',
    sitio = formulario.querySelector('.fg');
  if (!sitio || dialogoActual.vista === 'detalle') return;
  const dia = fecha ? diaDeSemana(parsearFecha(fecha)) : -1,
    titulo = fecha ? `${DIAS_LARGOS[dia]} ${parsearFecha(fecha).getDate()}${hora ? ', ' + hora : ''}` : '';
  const partesTitulo = fecha
    ? { dia: `${DIAS_LARGOS[dia]} ${parsearFecha(fecha).getDate()}`, hora }
    : { dia: '', hora: '' };
  formulario.querySelector('#tituloClase').innerHTML = fecha
    ? `<span class="t-d">${escaparHtml(partesTitulo.dia)}</span>${
        hora ? `<span class="t-c">, </span><span class="t-h">${escaparHtml(hora)}</span>` : ''
      }`
    : '';
  formulario.querySelector('#tituloClase').setAttribute('aria-label', titulo);
  const lunes = fecha ? sumarDias(parsearFecha(fecha), -dia) : null,
    cantidadDias = 6,
    dias = lunes
      ? DIAS_CORTOS.slice(0, cantidadDias)
          .map((nombre, i) => {
            const fechaDelDia = formatearFecha(sumarDias(lunes, i));
            return `<button type="button" class="chip${fechaDelDia === fecha ? ' on' : ''}" data-x="dia"
            data-v="${fechaDelDia}" aria-pressed="${fechaDelDia === fecha}">${nombre}</button>`;
          })
          .join('')
      : '';
  const horas = [...(selectHora?.options || [])].map(o => o.value).filter(Boolean),
    pos = horas.indexOf(hora),
    fin = hora ? minutosAHora(horaAMinutos(hora) + 60) : '',
    paso = (signo, signoTexto, habilitado) =>
      `<button type="button" class="ic paso" data-x="hora" data-p="${signo}" aria-label="${
        signo < 0 ? 'Una hora antes' : 'Una hora después'
      }"${habilitado ? '' : ' disabled'}>${icono(signoTexto, 20)}</button>`,
    cuadro = (nombre, valor, esSelect) => {
      const opciones = [...(campo(nombre)?.options || [])].filter(o => o.value || esSelect === 'todas');
      return opciones.length > 1 || (esSelect === 'todas' && opciones.length)
        ? filaDeslizableHtml(
            nombre,
            opciones
              .map(
              o => `<button type="button" class="chip${o.value === valor ? ' on' : ''}" data-x="elegir"
              data-c="${nombre}" data-v="${escaparHtml(o.value)}" aria-pressed="${o.value === valor}"
              title="${escaparHtml(o.textContent)}">${escaparHtml(
                nombre === 'inst' ? o.textContent.split(' ')[0] : o.textContent
              )}</button>`
            )
            .join('')
          )
        : '';
    },
    sedes = cuadro('sede', campo('sede')?.value, 'todas'),
    instructores = campo('inst') ? cuadro('inst', campo('inst').value) : '';
  const nuevo = document.createElement('div');
  nuevo.className = 'nc';
  nuevo.innerHTML = `${
    dias
      ? `<div class="nc-b"><span class="et">Día</span><div class="chips dias" style="--n:${cantidadDias};--i:${dia}"><i
        class="dia-burb" aria-hidden="true"></i>${dias}</div></div>`
      : ''
  }
  ${
    hora
      ? `<div class="nc-hora"><div class="nc-b"><span class="et">Empieza</span><div class="nc-paso">${paso(
          -1,
          'menos',
          pos > 0
        )}<button type="button" class="nc-hora-btn tinte" data-x="listaHora" aria-label="Elegir la hora de inicio"
        aria-haspopup="listbox"><b class="n-hora">${hora}</b></button>${paso(
          1,
          'mas',
          pos >= 0 && pos < horas.length - 1
        )}</div></div><div class="nc-b"><span
        class="et">Termina</span><div class="nc-fin"><b class="n-fin">${fin}</b></div></div></div>`
      : ''
  }
  ${sedes ? `<div class="nc-b"><span class="et">Sede</span>${sedes}</div>` : ''}
  ${instructores ? `<div class="nc-b"><span class="et">Instructor</span>${instructores}</div>` : ''}`;
  sitio.prepend(nuevo);
  activarFilas(nuevo, (dialogoActual.filas ||= {}));
  animarCamposVisibles({ fecha, dia, hora, fin, partesTitulo });
}
/* Después de dibujar: anima lo que cambió respecto de la vez anterior (la burbuja del día, los números de la hora y
   el hundido del botón − / + que se tocó). Con "menos animaciones" no se mueve nada */
function animarCamposVisibles(ahora) {
  const antes = dialogoActual.ult;
  dialogoActual.ult = {
    idx: ahora.dia,
    hora: ahora.hora,
    fin: ahora.fin,
    tDia: ahora.partesTitulo.dia,
    tHora: ahora.partesTitulo.hora
  };
  const apretado = dialogoActual.apretado;
  dialogoActual.apretado = null;
  if (!antes || sinMovimiento()) return;
  const burbuja = formulario.querySelector('.dia-burb');
  if (burbuja && antes.idx !== ahora.dia && antes.idx >= 0) {
    const ancho = burbuja.getBoundingClientRect().width;
    burbuja.animate([{ transform: `translateX(${(antes.idx - ahora.dia) * (ancho + 4)}px)` }, { transform: 'none' }], {
      duration: DURACION.acomodo,
      easing: FRENADA
    });
  }
  rodar(formulario.querySelector('.n-hora'), antes.hora);
  rodar(formulario.querySelector('.n-fin'), antes.fin);
  rodar(formulario.querySelector('#tituloClase .t-d'), antes.tDia);
  rodar(formulario.querySelector('#tituloClase .t-h'), antes.tHora);
  /* la coma y la hora del título se corren a su lugar nuevo (salvo que el título haya cambiado de renglón) */
  const ahoraEsta = lugarDeLaHora(),
    antesEstaba = dialogoActual.lugarHora;
  if (ahoraEsta && antesEstaba && Math.abs(ahoraEsta.top - antesEstaba.top) < 2)
    acomodar(
      [formulario.querySelector('#tituloClase .t-c'), formulario.querySelector('#tituloClase .t-h')],
      antesEstaba.left - ahoraEsta.left
    );
  if (apretado) hundir(formulario.querySelector(`[data-x=hora][data-p="${apretado}"]:not(:disabled)`));
}
/* dónde está la coma del título; se mide justo antes de volver a dibujar, para deslizarla si el día nuevo es más largo
   o más corto */
function lugarDeLaHora() {
  const coma = formulario.querySelector('#tituloClase .t-c');
  return coma ? { left: coma.offsetLeft, top: coma.offsetTop } : null;
}
/* ¿es pantalla de celular? (ahí el buscador de alumnos sube al borde de arriba) */
const esCelular = () => matchMedia('(max-width: 899px)').matches;
/* El buscador de alumnos en el celular: sube desde su lugar hasta el borde de arriba (360 ms) y, al cerrarlo, vuelve a
   su lugar con la misma animación. El campo se mide antes de redibujar y se anima después (FLIP). */
const DURACION_BUSCADOR = 360;
/* sube el campo del buscador desde `desde` (donde estaba la fila tocada) hasta el borde de arriba */
function subirBuscador(desde) {
  const campo = formulario.querySelector('.al-busq');
  if (!campo || !desde || sinMovimiento()) return;
  const hasta = campo.querySelector('.al-buscar').getBoundingClientRect();
  campo.querySelector('.al-buscar').animate(
    [{ transform: `translateY(${desde.top - hasta.top}px)` }, { transform: 'none' }],
    { duration: DURACION_BUSCADOR, easing: 'cubic-bezier(.2,.8,.2,1)' }
  );
  campo.animate([{ backgroundColor: 'rgba(14,15,12,0)' }, { backgroundColor: 'rgba(14,15,12,.88)' }], {
    duration: DURACION_BUSCADOR,
    easing: 'ease-out'
  });
}
/* la copia del campo que baja de vuelta a su lugar (sale desde donde estaba el campo y se apaga al llegar) */
function bajarBuscador(copia, desde, haciaFila) {
  if (!copia) return;
  const hasta = haciaFila?.getBoundingClientRect();
  copia.animate(
    [
      { transform: 'none', opacity: 1 },
      { transform: `translateY(${hasta ? hasta.top - desde.top : 0}px)`, opacity: 0 }
    ],
    { duration: DURACION_BUSCADOR, easing: 'cubic-bezier(.2,.8,.2,1)', fill: 'forwards' }
  ).finished.then(() => copia.remove(), () => copia.remove());
}
/* los clics de los campos nuevos (día, hora, sede, instructor) y del buscador de alumnos; devuelve true si atendió */
function accionDeCampos(accion, boton) {
  const cambiar = (nombre, valor) => {
    const control = formulario.querySelector(`[name="${nombre}"]`);
    if (!control) return;
    control.value = valor;
    control.dispatchEvent(new Event('change', { bubbles: true }));
  };
  if (accion === 'crearAl')
    /* la clase queda abierta atrás, sin tocar; al guardar la ficha, el alumno va al lugar que se estaba buscando */
    crearAlumno(nombrePropio(dialogoActual.busqueda), nombre => {
      if (dialogoActual) accionDeCampos('pick', { dataset: { n: nombre } });
    });
  else if (accion === 'dia') cambiar('fecha', boton.dataset.v);
  else if (accion === 'elegir') cambiar(boton.dataset.c, boton.dataset.v);
  else if (accion === 'listaHora')
    abrirSelectorDesde(formulario.querySelector('[name=hora]'), boton.closest('.nc-paso'), 'Empieza');
  else if (accion === 'hora') {
    const select = formulario.querySelector('[name=hora]'),
      horas = [...select.options].map(o => o.value).filter(Boolean),
      destino = horas[horas.indexOf(select.value) + +boton.dataset.p];
    dialogoActual.apretado = boton.dataset.p;
    if (destino) cambiar('hora', destino);
  } else if (['addAl', 'cerrarBusq', 'pick', 'quitar', 'addNota', 'ayuda', 'ayudaCerrar'].includes(accion)) {
    leerDialogo();
    const celular = esCelular(),
      busquedaAbierta = !!dialogoActual.buscando;
    let desde = null,
      copia = null;
    if (accion === 'addAl') {
      desde = boton.getBoundingClientRect();
      dialogoActual.buscando = true;
      dialogoActual.lugarBusq = +boton.dataset.i;
      dialogoActual.busqueda = '';
    } else if (accion === 'cerrarBusq' || accion === 'pick') {
      const campo = formulario.querySelector('.al-busq');
      if (celular && campo && !sinMovimiento()) {
        desde = campo.querySelector('.al-buscar').getBoundingClientRect();
        copia = campo.querySelector('.al-buscar').cloneNode(true);
        Object.assign(copia.style, {
          position: 'fixed',
          left: desde.left + 'px',
          top: desde.top + 'px',
          width: desde.width + 'px',
          zIndex: 80,
          pointerEvents: 'none'
        });
        document.body.appendChild(copia);
      }
      if (accion === 'pick') {
        const elegido = dialogoActual.lugares[dialogoActual.lugarBusq],
          lugar = elegido && elegido.on && !elegido.aus
            ? elegido
            : dialogoActual.lugares.find(x => x.on && !x.name && !x.aus);
        if (lugar) lugar.name = boton.dataset.n;
      }
      dialogoActual.buscando = false;
    } else if (accion === 'quitar') {
      const lugar = dialogoActual.lugares[+boton.dataset.i];
      lugar.name = '';
    } else if (accion === 'addNota') dialogoActual.notasAbiertas = true;
    else dialogoActual.ayuda = accion === 'ayuda';
    dialogoActual.avisado = false;
    dialogoActual.mensaje = '';
    dibujarDialogo();
    if (accion === 'addAl') {
      const campoBusq = formulario.querySelector('#aluQ');
      campoBusq?.focus({ preventScroll: celular });
      if (celular) subirBuscador(desde);
      else formulario.querySelector('.al-busq')?.scrollIntoView({ block: 'nearest' });
    } else if (accion === 'addNota') {
      formulario.querySelector('[name=notas]').focus({ preventScroll: true });
      mostrarNota(sinMovimiento() ? 'instant' : 'smooth');
    }
    else if (accion === 'ayuda') formulario.querySelector('.ayuda-m [data-x=ayudaCerrar]')?.focus();
    else if (accion === 'ayudaCerrar') formulario.querySelector('[data-x=ayuda]')?.focus();
    else if (busquedaAbierta && !dialogoActual.buscando)
      bajarBuscador(
        copia,
        desde,
        formulario.querySelectorAll('.al .slot')[dialogoActual.lugarBusq]?.querySelector('.al-agregar, .al-q, input')
      );
  } else return false;
  return true;
}

/* la pregunta "Todavía no cargaste alumnos": "Guardar igual" guarda el turno vacío; "Agregar alumnos" vuelve al
   formulario y abre el buscador en el primer lugar libre */
function accionDeVacio(accion) {
  if (accion !== 'vacioGuardar' && accion !== 'vacioAgregar') return false;
  dialogoActual.preguntaVacia = false;
  if (accion === 'vacioGuardar') {
    dialogoActual.sinAlumnosOk = true;
    guardarDialogo();
    return true;
  }
  const libre = dialogoActual.lugares.findIndex(x => x.on && !x.name && !x.aus);
  if (libre >= 0) {
    dialogoActual.buscando = true;
    dialogoActual.lugarBusq = libre;
    dialogoActual.busqueda = '';
  }
  dibujarDialogo();
  formulario.querySelector('#aluQ')?.focus({ preventScroll: esCelular() });
  return true;
}

/* el botón que abre el recuadro de notas */
const botonNotaHtml = () =>
  `<button type="button" class="w ghost nota-agregar" data-x="addNota">${icono('agregar', 20)}Agregar nota</button>`;
/* baja la ventana hasta que el recuadro de notas se vea entero, lejos del botón fijo de abajo */
const mostrarNota = behavior =>
  formulario.querySelector('[name=notas]')?.closest('label').scrollIntoView({ block: 'center', behavior });
/* al salir del recuadro de notas vacío (o con espacios solos) vuelve el botón "Agregar nota". Espera a que termine el
   clic que sacó el foco: si el recuadro se achicara antes, se movería lo que la persona está tocando */
function cerrarNotaVacia(campo) {
  if (campo.value.trim()) return;
  const cerrar = () => {
    if (!dialogoActual || !campo.isConnected || campo.value.trim() || document.activeElement === campo) return;
    dialogoActual.clase.notas = '';
    dialogoActual.notasAbiertas = false;
    campo.closest('label').outerHTML = botonNotaHtml();
    actualizarGuardar();
  };
  if (punteroApretado) document.addEventListener('pointerup', () => setTimeout(cerrar, 60), { once: true });
  else setTimeout(cerrar, 60);
}
/* al corregir a mano el nombre de un alumno ya puesto, el lugar pasa a ser el buscador con lo que quedó escrito. El
   alumno de antes sigue en el lugar hasta elegir otro: con la cruz (o al guardar) no se pierde */
function corregirNombre(campo) {
  const i = +campo.name.slice(2),
    lugar = dialogoActual.lugares[i];
  if (!lugar?.name || dialogoActual.buscando || idAlumnoPorNombre(campo.value)) return false;
  const escrito = campo.value,
    cursor = campo.selectionStart,
    desde = campo.getBoundingClientRect();
  campo.value = lugar.name;
  leerDialogo();
  Object.assign(dialogoActual, { buscando: true, lugarBusq: i, busqueda: escrito });
  dibujarDialogo();
  const buscador = formulario.querySelector('#aluQ');
  buscador.focus({ preventScroll: true });
  buscador.setSelectionRange(cursor, cursor);
  if (esCelular()) subirBuscador(desde);
  else formulario.querySelector('.al-busq').scrollIntoView({ block: 'nearest' });
  return true;
}
/* teclado en el buscador de alumnos: flechas para recorrer la lista y Enter para elegir (sin esto, Enter guardaba la
   clase) */
function teclaDelBuscador(e) {
  const campo = formulario.querySelector('#aluQ');
  if (!campo || !e.target.closest('.al-busq')) return;
  const botones = [...formulario.querySelectorAll('#aluRes button')],
    actual = botones.indexOf(e.target);
  if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
    e.preventDefault();
    const destino = actual + (e.key === 'ArrowDown' ? 1 : -1);
    if (destino < 0) campo.focus();
    else botones[Math.min(destino, botones.length - 1)]?.focus();
  } else if (e.key === 'Enter' && e.target === campo) {
    e.preventDefault();
    if (esCelular()) campo.blur();
    else if (campo.value.trim()) botones[0]?.click();
  }
}

/* arma todo el formulario del diálogo (fecha, hora, sede, cupo, lugares, notas y botones) */
function dibujarDialogo() {
  const { clase } = dialogoActual,
    adm = estado.rol === 'admin',
    nombreDia = dialogoActual.fecha ? DIAS_LARGOS[diaDeSemana(parsearFecha(dialogoActual.fecha))].toLowerCase() : '',
    textoFecha = dialogoActual.fecha ? fechaLarga(dialogoActual.fecha) : 'el día elegido';
  dialogoActual.lugarHora = lugarDeLaHora();
  sincronizarRecuperaciones();
  const nOn = dialogoActual.lugares.filter(s => s.on).length,
    canAus = !!dialogoActual.idClase && !dialogoActual.legacy && !dialogoActual.canceladaEsaFecha;
  /* la ventana queda donde estaba: volver a dibujar no la lleva arriba (salvo al pasar del detalle a la edición) */
  const corrido = formulario.dataset.vista === dialogoActual.vista ? dialogo.scrollTop : 0;
  formulario.dataset.vista = dialogoActual.vista;
  if (dialogoActual.buscando) formulario.dataset.busq = '1';
  else delete formulario.dataset.busq;
  formulario.innerHTML =
    (dialogoActual.vista === 'detalle'
      ? `<header class="det-enc"><button type="button" class="ic" data-x="close"
        aria-label="Volver"><span class="v-atras">${icono('siguiente', 22)}</span><span
        class="v-x">${icono('quitar', 22)}</span></button><div><p class="enc-fecha">Calendario</p><h2>${escaparHtml(
          DIAS_LARGOS[diaDeSemana(parsearFecha(dialogoActual.fecha || dialogoActual.fechaTexto))]
        )} ${parsearFecha(dialogoActual.fecha || dialogoActual.fechaTexto).getDate()}</h2></div><button type="button"
        class="ic" data-x="editar" aria-label="Editar">${icono('editar', 20)}</button></header>`
      : `<header class="enc-fijo"><div class="enc-clase"><h2>${
          dialogoActual.idClase ? 'Editar clase' : 'Nueva clase'
        }</h2><p class="enc-clase-t" id="tituloClase"></p></div><button type="button" class="ic cerrar-plano"
        data-x="close" aria-label="Cerrar">${icono('quitar', 22)}</button></header>`) +
    `
  ${dialogoActual.mensaje ? `<p class="warn" role="alert">${escaparHtml(dialogoActual.mensaje)}</p>` : ''}
  ${salidaHtml()}${sinAlumnosHtml()}${ayudaHtml()}${
    dialogoActual.vista === 'detalle' ? detalleHtml() : ''
  }<div class="edt">
  <datalist id="repList">${(() => {
    const pres = dialogoActual.lugares
      .filter(x => x.on && x.name && !x.aus)
      .map(x => idAlumnoPorNombre(x.name))
      .filter(Boolean);
    return opcionesReemplazo(
      dialogoActual.lugares.filter(x => x.on && x.name).map(x => x.name),
      objetivoDeGrupo(pres),
      nivelDelGrupo(pres)?.cv
    );
  })()}</datalist>
  <div class="fg">
  ${
    adm
      ? `<label class="w nat">Instructor<select name="inst">${listaInstructores()
          .map(([id, a]) => opcionHtml(id, a.nombre || 'Instructor', dialogoActual.idInstructor))
          .join('')}</select></label>`
      : `<p class="w muted" style="margin:0">Instructor: <b>${escaparHtml(
          nombreDeInstructor(dialogoActual.idInstructor)
        )}</b></p>`
  }
  <label class="nat">Fecha<input type="date" name="fecha" value="${escaparHtml(dialogoActual.fecha)}"></label>
  <label class="nat">Hora<select name="hora">${(() => {
    let horas = adm
      ? horariosPosibles()
      : horasPermitidas(dialogoActual.idInstructor, dialogoActual.fecha || dialogoActual.fechaTexto);
    if (
      dialogoActual.original &&
      dialogoActual.fecha === dialogoActual.original.f &&
      !horas.includes(dialogoActual.original.h)
    )
      horas = horas.concat([dialogoActual.original.h]);
    if (clase.hora && !horas.includes(clase.hora) && adm) horas = horas.concat([clase.hora]);
    horas = [...new Set(horas)].sort();
    return horas.length
      ? horas.map(h => opcionHtml(h, h, clase.hora)).join('')
      : '<option value="">Sin horarios ese día</option>';
  })()}</select></label>
  ${
    dialogoActual.legacy
      ? '<p class="w hint" style="margin-top:-4px">Clase de un solo día (cargada con la versión anterior).</p>'
      : ''
  }
  <label class="nat">Sede<select name="sede">${
    adm
      ? opcionHtml('', 'Sin sede', clase.sede) +
        listaSedes()
          .map(s => opcionHtml(s.id, s.nombre, clase.sede))
          .join('')
      : (() => {
          let sedes = sedesPermitidas(
            dialogoActual.idInstructor,
            dialogoActual.fecha || dialogoActual.fechaTexto,
            clase.hora
          );
          if (
            dialogoActual.original &&
            dialogoActual.fecha === dialogoActual.original.f &&
            clase.hora === dialogoActual.original.h &&
            !sedes.includes(dialogoActual.original.s)
          )
            sedes = [dialogoActual.original.s].concat(sedes);
          return sedes.length
            ? sedes.map(id => opcionHtml(id, sedePorId(id)?.nombre || 'Sin sede', clase.sede)).join('')
            : '<option value="">Sin sedes en ese horario</option>';
        })()
  }</select></label>
  <fieldset class="w al-grupo"><legend><span class="al-tit"><span class="et">Alumnos</span><button type="button"
  class="ic ayuda" data-x="ayuda" aria-label="Cómo funcionan los alumnos" title="Cómo funcionan los alumnos">${icono(
    'ayuda',
    20
  )}</button></span><span class="vh"> (máximo 4), cupo de esta clase: ${nOn}</span><span
  class="al-n">${dialogoActual.lugares.filter(x => x.on && x.name).length}/${nOn}<span
  class="al-pts">${dialogoActual.lugares
    .filter(x => x.on)
    .map(x => `<i${x.name ? ' class="on"' : ''}></i>`)
    .join('')}</span></span></legend><p class="lvl" id="lvlBox"
  aria-live="polite">${textoNivelDialogo()}</p><div class="al">${dialogoActual.lugares
    .map((s, i) => {
      const ausente = canAus && s.aus,
        faltaA = canAus && s.on && !s.fijo && !!s.name && !!s.faltaAl,
        buscaAca = dialogoActual.buscando && dialogoActual.lugarBusq === i,
        showF = canAus && s.on && s.fijo && s.name,
        showFE = canAus && s.on && !s.fijo && !!s.name;
      return `<div class="slot${s.on ? '' : ' off'}${ausente || faltaA ? ' aus' : ''}${
        s.on && s.name && !buscaAca ? ' lleno' : ''
      }">
    ${(!s.name || buscaAca) && !ausente && !faltaA ? lugarVacioHtml(s, i) : ''}<input name="al${i}"
    aria-label="Alumno ${i + 1}"
    placeholder="${s.on ? 'Alumno ' + (i + 1) : 'Lugar cerrado'}" value="${s.on ? escaparHtml(s.name) : ''}"
    autocomplete="off"${s.on && !ausente && !faltaA ? '' : ' disabled'}>${
      ausente ? etiquetaDeFalta(s.aviso) : faltaA ? etiquetaDeFalta(s.faltaAl) : ''
    }
    ${s.on && s.name ? categoriaDeAlumnoHtml(s.name) : ''}
    <div class="rc-box" data-rc="al|${i}">${recuperacionHtml(s, i, 'al')}</div>
    <button type="button" class="ic star${s.fijo ? ' on' : ''}" data-x="star" data-i="${i}" aria-pressed="${s.fijo}"
    aria-label="${s.fijo ? 'Fijo: tocá para marcarlo esporádico' : 'Esporádico: tocá para marcarlo fijo'}"
    title="${s.fijo ? 'Fijo (todas las semanas)' : 'Esporádico (solo esta fecha)'}"${
      s.on && !ausente && !faltaA ? '' : ' disabled'
    }>${icono('repite', 20)}</button>
    ${
      s.on && s.name
        ? (() => {
            const idAlumno = idAlumnoPorNombre(s.name);
            return idAlumno ? enlaceWhatsAppAlumno(idAlumno, 'wa-i') : '';
          })()
        : ''
    }
    ${
      showF
        ? `<button type="button" class="falta${ausente ? ' on' : ''}" data-x="falta" data-i="${i}"
        aria-pressed="${ausente}"
    title="${
      ausente ? 'Tocá si al final viene' : 'Marcá si avisó que falta el ' + escaparHtml(textoFecha)
    }">Falta</button>`
        : ''
    }${
      showFE
        ? `<button type="button" class="falta${faltaA ? ' on' : ''}" data-x="faltaE" data-f="al" data-i="${i}"
        aria-pressed="${faltaA}"
    title="${
      faltaA ? 'Tocá si al final viene' : 'Marcá si avisó que falta el ' + escaparHtml(textoFecha)
    }">Falta</button>`
        : ''
    }
    ${
      s.on && s.name && !ausente && !faltaA
        ? `<button type="button" class="ic al-q" data-x="quitar" data-i="${i}"
        aria-label="Sacar a ${escaparHtml(s.name)} de la clase" title="Sacar de la clase">${icono(
            'quitar',
            16
          )}</button>`
        : ''
    }
    <button type="button" class="ic x" data-x="slot" data-i="${i}" aria-pressed="${!s.on}"
    aria-label="${s.on ? 'Cerrar' : 'Habilitar'} el lugar ${i + 1}"
    title="${s.on ? 'Cerrar este lugar' : 'Habilitar este lugar'}"${ausente || faltaA ? ' disabled' : ''}>${icono(
      'quitar',
      16
    )}</button>
    ${faltaA ? tiposDeFaltaExtraHtml(s, i, 'al') : ''}
    ${
      ausente
        ? `<div class="tipos-falta" role="group" aria-label="Cuándo avisó ${escaparHtml(s.name)}">${TIPOS_DE_FALTA.map(
            ([tipo, texto]) => `<button type="button" class="tf ${tipo}${s.aviso === tipo ? ' on' : ''}"
    data-x="aviso" data-i="${i}" data-t="${tipo}" aria-pressed="${s.aviso === tipo}">${texto}</button>`
          ).join('')}</div>${
            s.motivo ? `<p class="hint tf-motivo">${escaparHtml(s.motivo)}</p>` : ''
          }<label class="rep">Reemplazo de ${escaparHtml(s.name)} (opcional)<input name="rep${i}" list="repList"
    value="${escaparHtml(s.rep)}" placeholder="Buscá un alumno" autocomplete="off"${
      s.faltaRep ? ' disabled' : ''
    }></label>${s.faltaRep ? etiquetaDeFalta(s.faltaRep) : ''}${
      s.rep
        ? `<button type="button" class="falta${s.faltaRep ? ' on' : ''}" data-x="faltaE" data-f="rep" data-i="${i}"
        aria-pressed="${!!s.faltaRep}" title="${
          s.faltaRep ? 'Tocá si al final viene' : 'Marcá si el reemplazo avisó que falta'
        }">Falta del reemplazo</button>`
        : ''
    }${s.faltaRep ? tiposDeFaltaExtraHtml(s, i, 'rep') : ''}<p class="nf hint"
    data-nf="rep|${i}" aria-live="polite">${s.faltaRep ? '' : avisoFichaNuevaHtml(s.rep, 'rep', i)}</p>
    <div class="rc-box" data-rc="rep|${i}">${recuperacionHtml(s, i, 'rep')}</div>`
        : ''
    }
    </div>`;
    })
    .join('')}</div></fieldset>
    ${
    clase.notas || dialogoActual.notasAbiertas
      ? `<label class="w">Notas<textarea name="notas" rows="2" placeholder="Objetivos, nivel, pagos…">${escaparHtml(
          clase.notas || ''
        )}</textarea></label>`
      : botonNotaHtml()
  }
  </div>
  ${
    dialogoActual.idClase
      ? `<div hidden><label><input type="checkbox" name="cancD"${
          dialogoActual.canceladaEsaFecha ? ' checked' : ''
        }></label>${canchaHtml()}</div>${
          ayudanteHtml(textoFecha)
            ? `<section class="once"><h3>Solo el ${escaparHtml(textoFecha)}</h3>${ayudanteHtml(textoFecha)}</section>`
            : ''
        }`
      : ''
  }
  ${
    dialogoActual.idClase && !dialogoActual.clase.movidaDe
      ? `<div class="acc-fin"><button type="button" class="dang"
  data-x="del">${dialogoActual.dandoDeBaja ? '¿Seguro? Tocá de nuevo' : 'Eliminar turno'}</button>${
    dialogoActual.legacy ? '' : '<button type="button" class="ghost" data-x="fin">Dar de baja desde esta fecha</button>'
  }</div>`
      : ''
  }<footer class="pie-fijo"><p class="hint vale-desde" data-vale hidden></p><button
  class="pri" data-guardar>${
    dialogoActual.avisado ? 'Guardar igual' : dialogoActual.idClase ? 'Guardar' : 'Crear clase'
  }</button></footer></div>`;
  formulario.querySelector('.enc-fijo')?.classList.toggle('chico', corrido > 8);
  armarCamposVisibles();
  dialogo.scrollTop = corrido;
  actualizarGuardar();
}
/* pasa lo escrito en el formulario a dialogoActual (todavía no guarda nada) */
function leerDialogo() {
  const datosForm = new FormData(formulario),
    leer = campo => String(datosForm.get(campo) ?? '').trim(),
    clase = dialogoActual.clase;
  if (datosForm.has('inst')) dialogoActual.idInstructor = leer('inst');
  dialogoActual.fecha = leer('fecha');
  clase.hora = leer('hora');
  clase.sede = leer('sede');
  /* si el campo de notas no está en el formulario (sin notas y todavía sin tocar "Agregar nota"), no se borran */
  if (datosForm.has('notas')) clase.notas = leer('notas');
  dialogoActual.lugares.forEach((s, i) => {
    if (datosForm.has('al' + i)) s.name = leer('al' + i);
    if (datosForm.has('rep' + i)) s.rep = leer('rep' + i);
  });
  clase.cupo = dialogoActual.lugares.filter(s => s.on).length;
  if (formulario.querySelector('[name=cancD]')) {
    const estabaCancelada = dialogoActual.canceladaEsaFecha;
    dialogoActual.canceladaEsaFecha = datosForm.has('cancD');
    /* al marcar la cancelación por primera vez se sugiere según el plazo; si ya había una elección, se respeta */
    if (dialogoActual.canceladaEsaFecha && !estabaCancelada && !dialogoActual.cancha)
      dialogoActual.cancha = canchaPorDefecto(dialogoActual.fecha || dialogoActual.fechaTexto, clase.hora);
  }
  if (datosForm.has('pagaCancha')) dialogoActual.cancha = leer('pagaCancha');
  if (datosForm.has('ayu')) dialogoActual.ayudante = leer('ayu');
}
/* Choques del ayudante (1.5.0, C1): bloquean el guardado (no hay "Guardar igual"). Devuelve false si bloqueó.
   1) el ayudante elegido ya tiene otra clase a esa hora; 2) este instructor crea o mueve un turno y esa hora es la de
   una clase donde es ayudante (la fecha y las 8 semanas siguientes); 3) cambia la hora de un turno que tiene
   ayudantes en fechas siguientes y alguno quedaría ocupado; 4) pasar el turno a otro instructor con ayudantes. */
function revisarAyudantes(fecha) {
  const dato = dialogoActual,
    clase = dato.clase,
    bloquear = mensaje => {
      dato.mensaje = mensaje;
      dato.avisado = false;
      dibujarDialogo();
      return false;
    };
  /* 1) el ayudante elegido (si la fecha no está cancelada) */
  if (dato.ayudante && !(dato.idClase && dato.canceladaEsaFecha)) {
    const mensaje = mensajeAyudanteOcupado(dato.ayudante, fecha, clase.hora, dato.idClase);
    if (mensaje) return bloquear(mensaje);
  }
  if (dato.legacy) return true;
  const diaNuevo = diaDeSemana(parsearFecha(fecha));
  /* 2) este instructor es ayudante de otra clase a la hora del turno que crea o mueve */
  const cambioDeHorario =
    !dato.original ||
    dato.original.h !== clase.hora ||
    diaDeSemana(parsearFecha(dato.original.f)) !== diaNuevo ||
    dato.instructorOriginal !== dato.idInstructor;
  if (cambioDeHorario) {
    for (let semana = 0; semana <= 8; semana++) {
      const fechaRevisada = formatearFecha(sumarDias(parsearFecha(fecha), 7 * semana));
      if (semana === 0 && dato.idClase && dato.canceladaEsaFecha) continue;
      const choque = clasesDelDia(fechaRevisada).find(
        o =>
          o.idClase !== dato.idClase &&
          !o.cancelada &&
          o.ayudante === dato.idInstructor &&
          seSuperponen(o.hora, clase.hora)
      );
      if (choque) {
        const quien =
            dato.idInstructor === estado.miIdInstructor ? 'Ese día sos' : nombreDeInstructor(dato.idInstructor) + ' es',
          lider = nombreDeInstructor(choque.idInstructor);
        return bloquear(`${quien} ayudante de ${lider} a las ${choque.hora} (${fechaLarga(fechaRevisada)}).`);
      }
    }
  }
  if (!dato.idClase) return true;
  /* ayudantes ya guardados en fechas siguientes de este turno (sin contar las canceladas) */
  const agendaVieja = estado.agendas[dato.instructorOriginal],
    siguientes = Object.entries(agendaVieja?.exc || {})
      .filter(
        ([clave, excepcion]) =>
          clave.startsWith(dato.idClase + '|') && excepcion.ayudante && !excepcion.cancelada && clave.slice(-10) > fecha
      )
      .map(([clave, excepcion]) => ({ fecha: clave.slice(-10), ayudante: excepcion.ayudante }))
      .sort((x, y) => x.fecha.localeCompare(y.fecha));
  /* 3) cambia el día o la hora del turno: ningún ayudante de las fechas siguientes puede quedar ocupado */
  const diaViejo = +agendaVieja?.clases?.[dato.idClase]?.dia,
    movido = dato.original && (dato.original.h !== clase.hora || diaViejo !== diaNuevo);
  if (movido && dato.instructorOriginal === dato.idInstructor) {
    for (const siguiente of siguientes) {
      if (diaDeSemana(parsearFecha(siguiente.fecha)) !== diaViejo) continue;
      const fechaNueva = enElDia(siguiente.fecha, diaNuevo);
      if (clase.hasta && siguiente.fecha > clase.hasta) continue;
      const choque = choqueDeInstructor(siguiente.ayudante, fechaNueva, clase.hora, dato.idClase);
      if (choque)
        return bloquear(
          `${nombreDeInstructor(siguiente.ayudante)} es ayudante de esta clase el ${fechaLarga(fechaNueva)} ` +
            `y a las ${clase.hora} ya tiene otra clase. Sacalo de esa fecha o elegí otra hora.`
        );
    }
  }
  /* 4) pasar el turno a otro instructor con ayudantes cargados */
  if (dato.instructorOriginal !== dato.idInstructor && (dato.ayudante || siguientes.length))
    return bloquear('Este turno tiene ayudantes cargados: sacalos antes de pasarlo a otro instructor.');
  return true;
}
/* valida lo cargado (franjas, canchas de las próximas 8 semanas, fichas nuevas) y lo guarda en Firestore */
async function guardarDialogo() {
  leerDialogo();
  sincronizarRecuperaciones();
  const clase = dialogoActual.clase,
    fecha = dialogoActual.fecha,
    canAus = !!dialogoActual.idClase && !dialogoActual.legacy && !dialogoActual.canceladaEsaFecha;
  if (!fecha) {
    dialogoActual.mensaje = 'Elegí la fecha.';
    dibujarDialogo();
    return;
  }
  /* 2.3.0: los domingos no hay clases (una clase vieja que ya estuviera en domingo se puede seguir guardando) */
  if (diaDeSemana(parsearFecha(fecha)) === 6 && !(dialogoActual.original && fecha === dialogoActual.original.f)) {
    dialogoActual.mensaje = 'Los domingos no hay clases. Elegí otro día.';
    dibujarDialogo();
    return;
  }
  if (!estado.agendas[dialogoActual.idInstructor]) {
    dialogoActual.mensaje = 'Elegí un instructor.';
    dibujarDialogo();
    return;
  }
  /* un turno con cuotas ya cobradas por dar no se pasa a otro instructor (las cuotas viven en la agenda de quien lo
     da) */
  if (
    dialogoActual.idClase &&
    dialogoActual.instructorOriginal !== dialogoActual.idInstructor &&
    (tieneCuotasPorDar(dialogoActual.instructorOriginal, dialogoActual.idClase, HOY) ||
      Object.keys(fechasConCuotaDespuesDe(dialogoActual.instructorOriginal, dialogoActual.idClase, corteDe(fecha)))
        .length)
  ) {
    dialogoActual.mensaje =
      'Este turno tiene cuotas del mes ya cobradas: no se puede pasar a otro instructor. Usá "Dar de baja" y creá ' +
      'uno nuevo.';
    dibujarDialogo();
    return;
  }
  /* 2.3.0: una clase movida es de un solo día y su fecha original quedó en la agenda de quien la da */
  if (clase.movidaDe && dialogoActual.instructorOriginal !== dialogoActual.idInstructor) {
    dialogoActual.mensaje = 'Una clase movida no se puede pasar a otro instructor.';
    dibujarDialogo();
    return;
  }
  const conNombre = dialogoActual.lugares.filter(s => s.on && s.name),
    fijS = conNombre.filter(s => s.fijo),
    espN = conNombre.filter(s => !s.fijo).map(s => s.name);
  const ausS = canAus ? fijS.filter(s => s.aus) : [],
    repS = ausS.filter(s => s.rep);
  const present = conNombre.filter(s => !(canAus && s.aus)).map(s => normalizarTexto(s.name));
  const bad = repS.find(
    s => present.includes(normalizarTexto(s.rep)) || normalizarTexto(s.rep) === normalizarTexto(s.name)
  );
  if (bad) {
    dialogoActual.mensaje = `${bad.rep} ya está en esta clase: elegí otro reemplazo para ${bad.name}.`;
    dialogoActual.avisado = false;
    dibujarDialogo();
    return;
  }
  if (new Set(repS.map(s => normalizarTexto(s.rep))).size < repS.length) {
    dialogoActual.mensaje = 'El mismo alumno no puede reemplazar a dos personas.';
    dibujarDialogo();
    return;
  }
  if (estado.rol !== 'admin') {
    const same =
      dialogoActual.original &&
      fecha === dialogoActual.original.f &&
      clase.hora === dialogoActual.original.h &&
      clase.sede === dialogoActual.original.s;
    if (!same && !permitidoEnFranja(dialogoActual.idInstructor, fecha, clase.hora, clase.sede)) {
      dialogoActual.mensaje =
        `Ese día, hora y sede están fuera de tus horarios. Elegí un horario dentro de tus franjas.`;
      dialogoActual.avisado = false;
      dibujarDialogo();
      return;
    }
  }
  if (!revisarAyudantes(fecha)) return;
  const cap = canchasDeSede(clase.sede);
  if (cap) {
    const fechas = dialogoActual.legacy || clase.movidaDe
      ? [fecha]
      : [0, 1, 2, 3, 4, 5, 6, 7, 8].map(w => formatearFecha(sumarDias(parsearFecha(fecha), 7 * w)));
    for (const fechaRevisada of fechas) {
      if (fechaRevisada === fecha && dialogoActual.idClase && dialogoActual.canceladaEsaFecha) continue;
      const turnos = canchasOcupadas(fechaRevisada, clase.hora, clase.sede, dialogoActual.idClase);
      if (turnos >= cap) {
        dialogoActual.mensaje =
          `No quedan canchas libres en ${sedePorId(clase.sede)?.nombre || 'la sede'} a esa hora. ` +
          'Elegí otra hora o sede.';
        dialogoActual.avisado = false;
        dibujarDialogo();
        return;
      }
    }
  }
  /* sin alumnos: pregunta, no obliga. Al crear, o al sacar al último alumno de una clase que tenía */
  if (
    !conNombre.length &&
    !dialogoActual.sinAlumnosOk &&
    !dialogoActual.legacy &&
    (!dialogoActual.idClase || dialogoActual.teniaAlumnos)
  ) {
    dialogoActual.preguntaVacia = true;
    dibujarDialogo();
    formulario.querySelector('.salida [data-x=vacioGuardar]')?.focus();
    return;
  }
  if (!dialogoActual.avisado) {
    const clash = clasesDelDia(fecha).filter(
      o =>
        o.idClase !== dialogoActual.idClase &&
        !o.cancelada &&
        seSuperponen(o.hora, clase.hora) &&
        o.idInstructor === dialogoActual.idInstructor
    );
    let msg = '';
    if (clash.length) {
      const choque = clash[0];
      msg =
        `${nombreDeInstructor(dialogoActual.idInstructor)} ya tiene otra clase el ${fechaLarga(fecha)} a las ` +
        `${choque.hora}.`;
    }
    const busy = repS.find(s => {
      const id = idAlumnoPorNombre(s.rep);
      return (
        id &&
        clasesDelDia(fecha).some(
          o =>
            o.idClase !== dialogoActual.idClase &&
            !o.cancelada &&
            seSuperponen(o.hora, clase.hora) &&
            o.alumnosQueVan.includes(id)
        )
      );
    });
    if (!msg && busy) msg = `${busy.rep} ya tiene otra clase el ${fechaLarga(fecha)} a las ${clase.hora}.`;
    /* los esporádicos y reemplazos que avisaron que faltan dejan su lugar libre */
    const faltanExtra = canAus
      ? conNombre.filter(s => !s.fijo && s.faltaAl).length + repS.filter(s => s.faltaRep).length
      : 0;
    const tot = fijS.length - ausS.length + repS.length + espN.length - faltanExtra;
    if (!msg && tot > clase.cupo) msg = `Esa fecha queda con ${tot} alumnos y el cupo de la clase es ${clase.cupo}.`;
    const nombresNuevos = [
      ...new Map(
        conNombre
          .filter(s => !(canAus && s.aus))
          .map(s => s.name)
          .concat(repS.map(s => s.rep))
          .filter(esFichaNueva)
          .map(n => [normalizarTexto(n), n.trim().replace(/\s+/g, ' ')])
      ).values()
    ];
    if (nombresNuevos.length) {
      const listaNombres =
        nombresNuevos.length > 1
          ? nombresNuevos.slice(0, -1).join(', ') + ' y ' + nombresNuevos[nombresNuevos.length - 1]
          : nombresNuevos[0];
      msg =
        (msg ? msg + ' ' : '') +
        (nombresNuevos.length > 1
          ? `Se van a crear fichas nuevas para ${listaNombres}.`
          : `Se va a crear una ficha nueva para ${listaNombres}.`) +
        ' Revisá que esté bien escrito o tocá "Guardar igual".';
    }
    /* avisa (sin bloquear) si se saca una falta cuya recuperación ya se usó: esa clase pasa a cobrarse aparte */
    const perdidas = recuperacionesQueSePierden(recuperacionesGanadas(ausS, fecha), fecha);
    if (perdidas.length)
      msg =
        (msg ? msg + ' ' : '') +
        perdidas
          .map(
            ({ id, usadaEn }) =>
              `Esta falta de ${nombreDeAlumno(id)} ya se recuperó el ${fechaConDia(usadaEn.fecha)}. ` +
              'Si la sacás, esa clase pasa a cobrarse aparte.'
          )
          .join(' ');
    if (msg) {
      dialogoActual.mensaje = msg;
      dialogoActual.avisado = true;
      dibujarDialogo();
      return;
    }
  }
  const resolucion = resolverAlumnos('');
  const fijIds = [...new Set(fijS.map(s => resolucion.get(s.name)).filter(Boolean))];
  const ausIds = ausS.map(s => resolucion.get(s.name)).filter(x => x && fijIds.includes(x));
  const reemp = {};
  for (const lugar of repS) {
    const idReemplazo = resolucion.get(lugar.rep),
      idAusente = resolucion.get(lugar.name);
    if (idReemplazo && idAusente && !fijIds.includes(idReemplazo)) reemp[idReemplazo] = idAusente;
  }
  const espIds = [...new Set(espN.map(resolucion.get).filter(Boolean))].filter(x => !fijIds.includes(x) && !reemp[x]);
  const plan = planDelTurno(fecha, fijIds),
    cambiaInstructor = !!dialogoActual.idClase && dialogoActual.instructorOriginal !== dialogoActual.idInstructor,
    idViejo = dialogoActual.idClase,
    idClase = idViejo && !plan?.dividir ? idViejo : crearId('c'),
    /* copias de todas las agendas: acá se arma cómo quedan y recién al final se guardan las que cambiaron */
    agendas = copiaProfunda(estado.agendas),
    agenda = agendas[dialogoActual.idInstructor],
    cambiadas = new Set();
  let mudanza = { origenes: {}, compensados: {} };
  clase.alumnos = fijIds;
  clase.dia = diaDeSemana(parsearFecha(fecha));
  /* clase movida (2.3.0): si cambia de fecha, su cuota, marcas y la original van con ella */
  const movida = !!clase.movidaDe;
  if (movida && fecha !== dialogoActual.fechaTexto)
    mudanza = moverSoloEstaFecha({
      agendas,
      instructor: dialogoActual.idInstructor,
      idClase,
      fecha: dialogoActual.fechaTexto,
      fechaNueva: fecha,
      hora: clase.hora,
      noVolver: true
    });
  if (dialogoActual.legacy || movida) {
    clase.desde = fecha;
    clase.hasta = fecha;
  } else {
    if (plan?.dividir || !idViejo || !clase.desde || fecha < clase.desde) clase.desde = fecha;
    if (clase.hasta && fecha > clase.hasta) delete clase.hasta;
  }
  delete clase.tipo;
  delete clase.fecha;
  delete clase.cancelada;
  delete clase.estilo;
  delete clase.cat;
  delete clase.cancha;
  agenda.clases = agenda.clases || {};
  agenda.exc = agenda.exc || {};
  if (cambiaInstructor && agendas[dialogoActual.instructorOriginal])
    cambiadas.add(dialogoActual.instructorOriginal);
  cambiadas.add(dialogoActual.idInstructor);
  if (plan?.mudar)
    mudanza = dividirTurno({
      agendas,
      instViejo: dialogoActual.instructorOriginal,
      instNuevo: dialogoActual.idInstructor,
      idViejo,
      idNuevo: idClase,
      fecha,
      dia: plan.dia,
      fijos: fijIds,
      dividir: plan.dividir
    });
  /* un turno de un solo día, o uno sin fechas pasadas, se va entero del instructor anterior */
  if (cambiaInstructor && !plan?.dividir && agendas[dialogoActual.instructorOriginal]) {
    const agendaOrigen = agendas[dialogoActual.instructorOriginal];
    delete agendaOrigen.clases[idViejo];
    for (const clave in agendaOrigen.exc || {}) if (clave.startsWith(idViejo + '|')) delete agendaOrigen.exc[clave];
  }
  agenda.clases[idClase] = clase;
  /* la fecha abierta: el formulario la escribe en la fecha elegida. Si se eligió otra semana al dividir y no se tocó
     nada de esa fecha, cada semana conserva lo suyo */
  const otraSemana = !!plan?.dividir && !mismaSemana(fecha, dialogoActual.fechaTexto),
    conservaFecha = otraSemana && huellaDeLaFecha() === dialogoActual.huellaFecha;
  if (idViejo && !movida && !plan?.mudar && dialogoActual.fechaTexto !== fecha)
    delete agenda.exc[idClase + '|' + dialogoActual.fechaTexto];
  else if (otraSemana && !conservaFecha && dialogoActual.fechaTexto > plan.corte)
    delete agenda.exc[idClase + '|' + enElDia(dialogoActual.fechaTexto, plan.dia)];
  const claveExcepcion = idClase + '|' + fecha,
    excepcion = {
      ausentes: ausIds,
      extra: espIds.concat(Object.keys(reemp)),
      cancelada: !!(dialogoActual.idClase && dialogoActual.canceladaEsaFecha)
    };
  if (Object.keys(reemp).length) excepcion.reemp = reemp;
  /* ayudante de esta fecha (1.5.0): sin ayudante no se escribe el campo; una fecha cancelada lo conserva */
  if (dialogoActual.idClase && !dialogoActual.legacy && dialogoActual.ayudante)
    excepcion.ayudante = dialogoActual.ayudante;
  const aviso = {};
  for (const lugar of ausS) {
    const idAusente = resolucion.get(lugar.name);
    if (idAusente && ausIds.includes(idAusente) && (lugar.aviso === 'tarde' || lugar.aviso === 'sin'))
      aviso[idAusente] = lugar.aviso;
  }
  if (Object.keys(aviso).length) excepcion.aviso = aviso;
  /* falta de esporádicos y reemplazos: acá 'ok' también se guarda (la clave en sí es la falta) */
  const faltaExtra = {};
  if (canAus) {
    for (const lugar of conNombre.filter(s => !s.fijo && s.faltaAl)) {
      const idEsporadico = resolucion.get(lugar.name);
      if (idEsporadico && espIds.includes(idEsporadico)) faltaExtra[idEsporadico] = lugar.faltaAl;
    }
    for (const lugar of repS.filter(s => s.faltaRep)) {
      const idReemplazo = resolucion.get(lugar.rep);
      if (idReemplazo && reemp[idReemplazo]) faltaExtra[idReemplazo] = lugar.faltaRep;
    }
  }
  if (Object.keys(faltaExtra).length) excepcion.faltaExtra = faltaExtra;
  /* recuperaciones: las que ganan los fijos ausentes (no en una fecha cancelada) y las que usan esporádicos y
     reemplazos */
  const recup = recuperacionesGanadas(ausS, fecha).filter(x => ausIds.includes(x)),
    usaRecup = usosDeRecuperacion(excepcion.extra);
  if (recup.length) excepcion.recup = recup;
  if (Object.keys(usaRecup).length) excepcion.usaRecup = usaRecup;
  conservarPases(agendas, idClase, fecha, excepcion, fijIds, cambiadas);
  if (excepcion.cancelada && dialogoActual.idClase) {
    const old = agenda.exc[claveExcepcion] || {};
    excepcion.ausentes = old.ausentes || [];
    /* una fecha cancelada solo da recuperación a quienes ya pagaron esa fecha con la cuota congelada del mes (si la
       cuota todavía no existe, no da); lo que se usaba en esa clase se conserva por si se reactiva */
    delete excepcion.recup;
    delete excepcion.usaRecup;
    delete excepcion.faltaExtra;
    const conCuota = alumnosConCuotaEn(dialogoActual.idInstructor, idClase, fecha, agenda);
    if (conCuota.length) excepcion.recup = conCuota;
    if (old.usaRecup) excepcion.usaRecup = old.usaRecup;
    if (old.faltaExtra) excepcion.faltaExtra = old.faltaExtra;
    delete excepcion.aviso;
    /* cancha de esa fecha cancelada (1.5.0, C3): lo elegido; si no hay nada, 'no' */
    excepcion.cancha = dialogoActual.cancha === 'si' ? 'si' : 'no';
    /* el motivo (2.3.0) queda solo en la agenda privada: copiaPublica no lo copia */
    if (dialogoActual.motivo) excepcion.motivo = dialogoActual.motivo;
    if (old.aviso) excepcion.aviso = old.aviso;
    if (old.pasaA) excepcion.pasaA = old.pasaA;
    if (old.reemp) excepcion.reemp = old.reemp;
    excepcion.extra = old.extra || excepcion.extra;
  }
  /* quien pagó esta fecha con la cuota y la tiene en otro mes ya recibió su recuperación */
  if (excepcion.recup && mudanza.compensados[fecha]) {
    excepcion.recup = excepcion.recup.filter(id => !mudanza.compensados[fecha].includes(id));
    if (!excepcion.recup.length) delete excepcion.recup;
  }
  if (!conservaFecha) {
    const tieneAlgo = excepcion.cancelada || excepcion.ausentes.length || excepcion.extra.length || excepcion.ayudante;
    if (tieneAlgo || excepcion.recup)
      agenda.exc[claveExcepcion] = excepcion;
    else delete agenda.exc[claveExcepcion];
  }
  for (const id of reapuntarRecuperaciones(agendas, mudanza.origenes)) cambiadas.add(id);
  if (estado.rol !== 'admin' && [...cambiadas].some(id => id !== estado.miIdInstructor)) {
    dialogoActual.mensaje =
      'Una falta de este turno ya se recuperó con otro instructor. Pedile al Editor que haga el cambio.';
    dialogoActual.avisado = false;
    dibujarDialogo();
    return;
  }
  const hecho = plan?.dividir ? `Turno cambiado desde el ${diaYNumero(fecha)}` : 'Clase guardada';
  cerrarDialogo();
  guardarLote(
    b => {
      for (const [id, datos] of resolucion.creates) escribirAlumno(b, id, datos);
      for (const id of cambiadas) escribirAgenda(b, id, agendas[id]);
    },
    resolucion.creates.length
      ? `${hecho}, ${pluralizar(resolucion.creates.length, 'ficha nueva', 'fichas nuevas')} de alumno`
      : hecho
  ).catch(() => {});
}
/* lo que la fecha tenía guardado y el formulario no muestra (2.3.0): los pases de quienes siguen sin venir (si a
   alguien se le saca el "pasó", sale también de la clase a la que había ido) y las recuperaciones de quien ya no es
   fijo porque pasó para siempre. Modifica 'excepcion' y las agendas. */
function conservarPases(agendas, idClase, fecha, excepcion, fijos, cambiadas) {
  if (excepcion.cancelada) return;
  const { instructorOriginal, idInstructor, pasaA } = dialogoActual,
    guardada = estado.agendas[instructorOriginal]?.clases?.[dialogoActual.idClase],
    anterior = agendas[idInstructor].exc?.[idClase + '|' + fecha] || {},
    pases = fecha === dialogoActual.fechaTexto ? anterior.pasaA || pasaA : anterior.pasaA || {};
  for (const [idAlumno, destino] of Object.entries(pases)) {
    if (!fijos.includes(idAlumno)) continue;
    if (excepcion.ausentes.includes(idAlumno) && !excepcion.aviso?.[idAlumno]) {
      excepcion.pasaA = { ...excepcion.pasaA, [idAlumno]: destino };
    } else {
      sacarDeDestino(agendas, idAlumno, destino);
      cambiadas.add(destino.split('|').slice(0, -2).join('|'));
    }
  }
  const sueltas = (anterior.recup || []).filter(id => !fijos.includes(id) && !(guardada?.alumnos || []).includes(id));
  if (sueltas.length) excepcion.recup = [...new Set([...(excepcion.recup || []), ...sueltas])];
}
/* da de baja el turno: con fin=true le pone 'hasta' el día anterior a la fecha; si no (o si no había empezado) lo
   elimina con sus excepciones */
function darDeBajaClase(fin) {
  const agenda = copiaProfunda(estado.agendas[dialogoActual.idInstructor]),
    idClase = dialogoActual.idClase,
    clase = agenda.clases?.[idClase],
    idInstructor = dialogoActual.idInstructor;
  if (!clase) {
    cerrarDialogo();
    return;
  }
  if (clase.tipo === 'esp') fin = false;
  let hasta = '';
  if (fin) {
    hasta = formatearFecha(sumarDias(parsearFecha(dialogoActual.fechaTexto), -1));
    /* en su primera fecha se elimina, salvo que tenga clases ya pagas: ahí queda cerrado el día anterior */
    if (hasta < (clase.desde || '') && !tieneCuotasPorDar(idInstructor, idClase, HOY)) fin = false;
    else if (hasta < (clase.desde || '')) {
      /* queda sin ninguna fecha: se lo cierra además antes de hoy para que no figure como turno de nadie */
      const ayer = formatearFecha(sumarDias(parsearFecha(HOY), -1));
      clase.hasta = hasta < ayer ? hasta : ayer;
    } else clase.hasta = hasta;
  }
  /* las clases movidas "solo esta fecha" (2.3.0) que salieron de este turno y se van con él: al eliminarlo, todas; al
     darlo de baja, las que salieron de una fecha que ya no se da */
  const movidas = Object.entries(agenda.clases).filter(([, otra]) => {
    const [idOriginal, fechaOriginal] = String(otra.movidaDe || '').split('|');
    return idOriginal === idClase && (!fin || fechaOriginal >= dialogoActual.fechaTexto);
  });
  if (!fin && [idClase, ...movidas.map(([id]) => id)].some(id => tieneCuotasPorDar(idInstructor, id, HOY))) {
    dialogoActual.dandoDeBaja = false;
    dialogoActual.mensaje = 'Este turno tiene cuotas del mes: usá "Dar de baja desde esta fecha".';
    dibujarDialogo();
    return;
  }
  if (fin) {
    /* las fechas que ya pagó con la cuota y ahora no se dan: cada alumno recibe una recuperación (sin devolución) */
    agenda.exc = agenda.exc || {};
    for (const [fechaCuota, ids] of Object.entries(fechasConCuotaDespuesDe(idInstructor, idClase, hasta))) {
      const clave = idClase + '|' + fechaCuota,
        anterior = agenda.exc[clave] || {};
      agenda.exc[clave] = {
        cancelada: true,
        ausentes: [],
        extra: [],
        recup: [...new Set((anterior.recup || []).concat(ids))]
      };
    }
  }
  for (const [idMovida, otra] of movidas) {
    const pagas = fechasConCuotaDespuesDe(idInstructor, idMovida, '')[otra.desde];
    /* si esa fecha ya está paga queda como cancelada, con su recuperación */
    if (fin && pagas) {
      agenda.exc[idMovida + '|' + otra.desde] = { cancelada: true, ausentes: [], extra: [], recup: [...pagas] };
      continue;
    }
    delete agenda.clases[idMovida];
    for (const clave in agenda.exc || {}) if (clave.startsWith(idMovida + '|')) delete agenda.exc[clave];
  }
  if (!fin) {
    delete agenda.clases[idClase];
    for (const clave in agenda.exc || {}) if (clave.startsWith(idClase + '|')) delete agenda.exc[clave];
  }
  cerrarDialogo();
  guardarAgenda(idInstructor, agenda, fin ? 'Turno fijo dado de baja desde esa fecha' : 'Clase eliminada').catch(
    () => {}
  );
}

/* muestra solo los reemplazos que contienen el texto buscado (sin tildes ni mayúsculas) */
function filtrarReemplazos(texto) {
  const clave = normalizarTexto(texto);
  let visibles = 0;
  formulario.querySelectorAll('.det-op').forEach(boton => {
    const coincide = normalizarTexto(boton.dataset.n).includes(clave);
    boton.hidden = !coincide;
    if (coincide) visibles++;
  });
  const aviso = formulario.querySelector('[data-repvacio]');
  if (aviso) aviso.hidden = visibles > 0;
}
/* acciones de la parte "detalle" y de la salida con cambios (2.0, C5). Devuelve true si la acción era de acá. */
function accionDeDetalle(accion, boton) {
  const dato = dialogoActual,
    i = +boton.dataset.i;
  const redibujar = foco => {
    dato.avisado = false;
    dato.mensaje = '';
    dibujarDialogo();
    if (foco) formulario.querySelector(foco)?.focus();
  };
  if (accion === 'salirGuardar') salirDe(true);
  else if (accion === 'salirDescartar') salirDe(false);
  else if (accion === 'salirSeguir') {
    dato.confirmandoSalida = false;
    dato.despuesDeSalir = null;
    redibujar('header [data-x=close]');
  } else if (accion === 'detGuardar') guardarDialogo();
  else if (accion === 'pasar') {
    const alumno = alumnoDelDetalle(boton.dataset.f, i);
    if (alumno && pasarAlumno) pedirPase(alumno, pasarAlumno);
  } else if (accion === 'editar') {
    leerDialogo();
    dato.vista = 'editar';
    dato.menu = '';
    dato.cancelando = false;
    redibujar('.edt [name=hora]');
  } else if (accion === 'mAl') {
    const clave = boton.dataset.f + '|' + i;
    dato.menu = dato.menu === clave ? '' : clave;
    dato.elegirReemplazo = -1;
    dibujarDialogo();
    formulario.querySelector(`[data-x=mAl][data-f="${boton.dataset.f}"][data-i="${i}"]`)?.focus();
  } else if (accion === 'mSet') {
    ponerFalta(boton.dataset.f, i, boton.dataset.t);
    dato.menu = '';
    redibujar(`[data-x=mAl][data-f="${boton.dataset.f}"][data-i="${i}"]`);
  } else if (accion === 'repAbrir') {
    dato.elegirReemplazo = i;
    dato.menu = '';
    dibujarDialogo();
    formulario.querySelector('[data-repbuscar]')?.focus();
  } else if (accion === 'repCerrar') {
    dato.elegirReemplazo = -1;
    dibujarDialogo();
  } else if (accion === 'repSet') {
    Object.assign(dato.lugares[i], { rep: boton.dataset.n, faltaRep: '', motivoRep: '' });
    dato.elegirReemplazo = -1;
    redibujar();
  } else if (accion === 'repQuitar') {
    Object.assign(dato.lugares[i], { rep: '', faltaRep: '', motivoRep: '' });
    dato.menu = '';
    redibujar();
  } else if (accion === 'avisarGrupo') {
    dato.avisarGrupo = !dato.avisarGrupo;
    dato.cancelando = false;
    dibujarDialogo();
  } else if (accion === 'usar') {
    /* "Usar este horario": cierra el detalle y abre una clase nueva en esa fecha y hora */
    const { fechaTexto, hora } = { fechaTexto: dato.fecha || dato.fechaTexto, hora: dato.clase.hora };
    cerrarDialogo();
    abrirClase({ fechaTexto, hora });
  } else if (accion === 'canc') {
    dato.cancelando = true;
    dato.motivo = '';
    dato.avisarGrupo = false;
    dibujarDialogo();
  } else if (accion === 'cancMotivo') {
    dato.motivo = boton.dataset.v;
    dibujarDialogo();
  } else if (accion === 'cancVolver') {
    dato.cancelando = false;
    dato.motivo = '';
    dibujarDialogo();
  } else if (accion === 'cancOk' || accion === 'react') {
    /* cancelar con lo elegido para la cancha, o reactivar: se guarda por el mismo camino de siempre */
    dato.canceladaEsaFecha = accion === 'cancOk';
    dato.cancha = accion === 'cancOk' ? boton.dataset.v : '';
    if (accion === 'react') dato.motivo = '';
    dato.cancelando = false;
    dibujarDialogo();
    guardarDialogo();
  } else return false;
  return true;
}
/* marca la falta de un alumno desde el menú del detalle: campo 'fijo' (falta de un fijo), 'al' (esporádico) o 'rep'
   (reemplazo); tipo 'vino' la saca. Deja el mismo estado que los botones "Falta" del formulario. */
function ponerFalta(campo, i, tipo) {
  const lugar = dialogoActual.lugares[i],
    fechaDialogo = dialogoActual.fecha || dialogoActual.fechaTexto,
    hora = dialogoActual.clase.hora;
  if (campo === 'fijo') {
    lugar.aus = tipo !== 'vino';
    lugar.aviso = lugar.aus ? tipo : 'ok';
    lugar.motivo = lugar.aus ? motivoDeFalta(tipo, fechaDialogo, hora) : '';
    if (!lugar.aus) Object.assign(lugar, { rep: '', faltaRep: '', motivoRep: '' });
    return;
  }
  const nombre = campo === 'rep' ? 'Rep' : 'Al';
  lugar['falta' + nombre] = tipo === 'vino' ? '' : tipo;
  lugar['motivo' + nombre] = tipo === 'vino' ? '' : motivoDeFalta(tipo, fechaDialogo, hora);
}

/* ---------- eventos del diálogo ---------- */
function iniciarDialogoClase(opciones = {}) {
  pasarAlumno = opciones.pasarAlumno || null;
  crearAlumno = opciones.crearAlumno || null;
  formulario.addEventListener('click', e => {
    const boton = e.target.closest('button[data-x]');
    if (!boton || !dialogoActual) return;
    const accion = boton.dataset.x;
    if (accion === 'close') pedirCierre();
    else if (accionDeDetalle(accion, boton) || accionDeCampos(accion, boton) || accionDeVacio(accion)) return;
    else if (accion === 'del') {
      if (!dialogoActual.dandoDeBaja) {
        leerDialogo();
        if (tieneCuotasPorDar(dialogoActual.idInstructor, dialogoActual.idClase, HOY)) {
          dialogoActual.mensaje = 'Este turno tiene cuotas del mes: usá "Dar de baja desde esta fecha".';
          dibujarDialogo();
          return;
        }
        dialogoActual.dandoDeBaja = true;
        dibujarDialogo();
        return;
      }
      darDeBajaClase(false);
    } else if (accion === 'fin') darDeBajaClase(true);
    else if (accion === 'falta') {
      leerDialogo();
      const lugar = dialogoActual.lugares[+boton.dataset.i];
      lugar.aus = !lugar.aus;
      if (lugar.aus) {
        const fechaDialogo = dialogoActual.fecha || dialogoActual.fechaTexto;
        lugar.aviso = tipoDeFaltaPorDefecto(fechaDialogo, dialogoActual.clase.hora);
        lugar.motivo = motivoDeFalta(lugar.aviso, fechaDialogo, dialogoActual.clase.hora);
      } else {
        lugar.rep = '';
        lugar.faltaRep = '';
        lugar.motivoRep = '';
        lugar.aviso = 'ok';
        lugar.motivo = '';
      }
      dialogoActual.avisado = false;
      dialogoActual.mensaje = '';
      dibujarDialogo();
      formulario.querySelector(`button[data-x=falta][data-i="${boton.dataset.i}"]`)?.focus({ preventScroll: true });
    } else if (accion === 'faltaE') {
      /* falta de un esporádico (data-f="al") o del reemplazo de un ausente (data-f="rep") */
      leerDialogo();
      const lugar = dialogoActual.lugares[+boton.dataset.i],
        campo = boton.dataset.f === 'rep' ? 'Rep' : 'Al';
      if (lugar['falta' + campo]) {
        lugar['falta' + campo] = '';
        lugar['motivo' + campo] = '';
      } else {
        const fechaDialogo = dialogoActual.fecha || dialogoActual.fechaTexto;
        lugar['falta' + campo] = tipoDeFaltaPorDefecto(fechaDialogo, dialogoActual.clase.hora);
        lugar['motivo' + campo] = motivoDeFalta(lugar['falta' + campo], fechaDialogo, dialogoActual.clase.hora);
      }
      dialogoActual.avisado = false;
      dialogoActual.mensaje = '';
      dibujarDialogo();
      formulario
        .querySelector(`button[data-x=faltaE][data-f="${boton.dataset.f}"][data-i="${boton.dataset.i}"]`)
        ?.focus({ preventScroll: true });
    } else if (accion === 'avisoE') {
      leerDialogo();
      const campo = boton.dataset.f === 'rep' ? 'Rep' : 'Al';
      dialogoActual.lugares[+boton.dataset.i]['falta' + campo] = boton.dataset.t;
      dialogoActual.avisado = false;
      dialogoActual.mensaje = '';
      dibujarDialogo();
      formulario
        .querySelector(
          `button[data-x=avisoE][data-f="${boton.dataset.f}"][data-i="${boton.dataset.i}"][data-t="${boton.dataset.t}"]`
        )
        ?.focus({ preventScroll: true });
    } else if (accion === 'aviso') {
      leerDialogo();
      dialogoActual.lugares[+boton.dataset.i].aviso = boton.dataset.t;
      dialogoActual.avisado = false;
      dialogoActual.mensaje = '';
      dibujarDialogo();
      const tipoTocado = boton.dataset.t;
      formulario
        .querySelector(`button[data-x=aviso][data-i="${boton.dataset.i}"][data-t="${tipoTocado}"]`)
        ?.focus({ preventScroll: true });
    } else if (accion === 'recup') {
      leerDialogo();
      const estadoRc = dialogoActual.lugares[+boton.dataset.i].rc[boton.dataset.f];
      estadoRc.on = !estadoRc.on;
      dialogoActual.avisado = false;
      dialogoActual.mensaje = '';
      dibujarDialogo();
      formulario
        .querySelector(`button[data-x=recup][data-f="${boton.dataset.f}"][data-i="${boton.dataset.i}"]`)
        ?.focus({ preventScroll: true });
    } else if (accion === 'sug') {
      const inp = formulario.querySelector(`[name="${boton.dataset.f}${boton.dataset.i}"]`);
      if (inp) {
        inp.value = boton.dataset.v;
        actualizarNivel();
        if (dialogoActual.avisado) {
          dialogoActual.avisado = false;
          dialogoActual.mensaje = '';
          const botonPrincipal = formulario.querySelector('footer .pri');
          if (botonPrincipal) botonPrincipal.textContent = 'Guardar';
          formulario.querySelector('.warn')?.remove();
        }
        inp.focus();
      }
    } else if (accion === 'star') {
      leerDialogo();
      const lugar = dialogoActual.lugares[+boton.dataset.i];
      lugar.fijo = !lugar.fijo;
      dialogoActual.avisado = false;
      dialogoActual.mensaje = '';
      dibujarDialogo();
      formulario.querySelector(`button[data-x=star][data-i="${boton.dataset.i}"]`)?.focus({ preventScroll: true });
    } else if (accion === 'slot') {
      leerDialogo();
      const lugar = dialogoActual.lugares[+boton.dataset.i];
      if (lugar.on && dialogoActual.lugares.filter(v => v.on).length === 1) {
        mostrarAviso('La clase necesita al menos un lugar');
        return;
      }
      lugar.on = !lugar.on;
      dialogoActual.avisado = false;
      dialogoActual.mensaje = '';
      dibujarDialogo();
      formulario.querySelector(`button[data-x=slot][data-i="${boton.dataset.i}"]`)?.focus({ preventScroll: true });
    }
  });
  formulario.addEventListener('change', e => {
    if (!dialogoActual) return;
    if (['inst', 'sede', 'fecha', 'hora', 'cat', 'cancD', 'pagaCancha'].includes(e.target.name)) {
      leerDialogo();
      if (estado.rol !== 'admin' && dialogoActual) {
        const sedes = sedesPermitidas(
          dialogoActual.idInstructor,
          dialogoActual.fecha || dialogoActual.fechaTexto,
          dialogoActual.clase.hora
        );
        if (
          e.target.name !== 'sede' &&
          !sedes.includes(dialogoActual.clase.sede) &&
          !(
            dialogoActual.original &&
            dialogoActual.fecha === dialogoActual.original.f &&
            dialogoActual.clase.hora === dialogoActual.original.h &&
            dialogoActual.clase.sede === dialogoActual.original.s
          )
        )
          dialogoActual.clase.sede = sedes[0] || '';
      }
      dialogoActual.avisado = false;
      dialogoActual.mensaje = '';
      dibujarDialogo();
    } else if (dialogoActual.avisado) {
      dialogoActual.avisado = false;
      dialogoActual.mensaje = '';
      const botonPrincipal = formulario.querySelector('footer .pri');
      if (botonPrincipal) botonPrincipal.textContent = 'Guardar';
      formulario.querySelector('.warn')?.remove();
    }
  });
  formulario.addEventListener('submit', e => {
    e.preventDefault();
    if (dialogoActual) guardarDialogo();
  });
  formulario.addEventListener('input', e => {
    if (e.target.id === 'aluQ') {
      dialogoActual.busqueda = e.target.value;
      formulario.querySelector('#aluRes').innerHTML = resultadosDeAlumnosHtml();
      return;
    }
    if (/^al\d$/.test(e.target.name || '') && corregirNombre(e.target)) return;
    if (/^(al|rep)\d$/.test(e.target.name || '')) actualizarNivel();
    if (e.target.matches('[data-repbuscar]')) filtrarReemplazos(e.target.value);
    else actualizarGuardar();
  });
  formulario.addEventListener('keydown', teclaDelBuscador);
  formulario.addEventListener('focusout', e => {
    if (e.target.name === 'notas') cerrarNotaVacia(e.target);
  });
  document.addEventListener('pointerdown', () => (punteroApretado = true), true);
  ['pointerup', 'pointercancel'].forEach(aviso =>
    document.addEventListener(aviso, () => (punteroApretado = false), true)
  );
  /* Escape y el botón de atrás: si hay cambios sin guardar, primero pregunta */
  /* mantener apretado − o +: repite y acelera (la ventana se redibuja en cada paso, por eso se escucha en el formulario
     y se suelta en el documento) */
  let espera = 0,
    repetido = false;
  const soltar = () => {
    clearTimeout(espera);
    setTimeout(() => (repetido = false), 0);
  };
  formulario.addEventListener('pointerdown', e => {
    const boton = e.target.closest('button[data-x=hora]:not(:disabled)');
    if (!boton || !dialogoActual) return;
    const paso = boton.dataset.p;
    let demora = 380;
    const repetir = () => {
      const actual = formulario.querySelector(`button[data-x=hora][data-p="${paso}"]:not(:disabled)`);
      if (!actual || !dialogoActual) return;
      repetido = true;
      accionDeCampos('hora', actual);
      demora = Math.max(70, demora * 0.8);
      espera = setTimeout(repetir, demora);
    };
    espera = setTimeout(repetir, demora);
  });
  document.addEventListener('pointerup', soltar);
  document.addEventListener('pointercancel', soltar);
  /* el clic que viene al soltar después de repetir no cuenta como un toque más */
  formulario.addEventListener(
    'click',
    e => {
      if (repetido && e.target.closest('button[data-x=hora]')) e.stopImmediatePropagation();
    },
    true
  );
  /* el encabezado se achica al desplazarse (queda "Jueves 3, 08:00") */
  dialogo.addEventListener('scroll', () =>
    formulario.querySelector('.enc-fijo')?.classList.toggle('chico', dialogo.scrollTop > 8)
  );
  /* el buscador de alumnos del celular termina donde empieza el teclado */
  const ajustarVisor = () => {
    const visor = window.visualViewport;
    if (!visor) return;
    formulario.style.setProperty('--vv-alto', visor.height + 'px');
    formulario.style.setProperty('--vv-top', visor.offsetTop + 'px');
  };
  window.visualViewport?.addEventListener('resize', () => {
    ajustarVisor();
    /* al subir el teclado del teléfono, la nota que se está escribiendo sigue a la vista */
    if (document.activeElement?.name === 'notas') mostrarNota('instant');
  });
  window.visualViewport?.addEventListener('scroll', ajustarVisor);
  ajustarVisor();
  dialogo.addEventListener('cancel', e => {
    if (!dialogoActual) return;
    e.preventDefault();
    pedirCierre();
  });
  /* el aviso "close" llega un instante después de cerrar: si en el medio ya se abrió otra clase, no se borra */
  dialogo.addEventListener('close', () => {
    if (!dialogo.open) dialogoActual = null;
  });
}
/* true si el elemento está dentro del formulario del diálogo (index.html lo usa para no tratar sus botones como botones
   de pantalla) */
const dialogoContiene = elemento => formulario.contains(elemento);

export {
  abrirClase,
  cerrarDialogo,
  iniciarDialogoClase,
  dialogoContiene,
  idAlumnoPorNombre,
  esFichaNueva,
  nombresParecidos,
  opcionesReemplazo,
  distanciaEdicion
};
