// js/vistas/cobros-alumno.js — la cuenta de un alumno en Cobros: el modal que se abre al tocar su tarjeta (2.2.0).
// Qué hace: un bloque por instructor con su subtotal y una fila por cada clase que debe (cruz roja = debe, tilde
//   verde = pagó). "Pagó todo <mes>" marca el bloque entero; "Ver todas las clases de <mes>" muestra además las
//   pagadas, la cuota, las formas de pago, "Recalcular cuota" y "Volver a membresía". Lo tocado queda en un borrador y
//   recién se escribe al tocar "Guardar cambios". Tocar el nombre muestra la ficha en la misma ventana.
// Qué exporta: abrirCuenta(idAlumno).
// Qué usa: js/modal-cobros.js (la ventana), js/marcas-cobros.js (el borrador), js/cobros.js (el cálculo),
//   js/vistas/ficha-alumno.js (la ficha) y js/vistas/cobros.js (mes, instructores, redibujar).
// ¿Dónde cambio…? el texto de una fila → filaDeClaseHtml; lo que aparece en "Ver todas" → masDelBloqueHtml.
import {
  $,
  escaparHtml,
  DIAS_CORTOS,
  diaDeSemana,
  fechaConDia,
  fechaDiaMes,
  formatearPrecio,
  nombreDeMes,
  parsearFecha,
  pluralizar
} from '../util.js?v=2.3.0';
import { estado } from '../estado.js?v=2.3.0';
import { DIA_LIMITE_MEMBRESIA, mesDe, puedeEditar, recuperacionesDe, sedePorId } from '../reglas.js?v=2.3.0';
import { cobrosDelMes, congelarCuota } from '../cobros.js?v=2.3.0';
import { crearBorrador, conCambios } from '../marcas-cobros.js?v=2.3.0';
import { icono } from '../iconos.js?v=2.3.0';
import { desplegar } from '../movimiento.js?v=2.3.0';
import { HOY, mostrarAviso, nombreDeInstructor } from '../comunes.js?v=2.3.0';
import {
  abrirModal,
  refrescarModal,
  cerrarModal,
  cerrarModalYa,
  preguntar,
  preguntarPorCambios
} from '../modal-cobros.js?v=2.3.0';
import {
  inicialHtml,
  etiquetaHtml,
  filaMarcarHtml,
  ordenDeInstructores,
  DIAS_PARA_ROJO
} from '../piezas-cobros.js?v=2.3.0';
import { resumenDeAlumno } from '../resumenes.js?v=2.3.0';
import { dibujarFichaAlumno } from './ficha-alumno.js?v=2.3.0';
import { editarAlumnoDesdeOtra, eliminarAlumno } from './alumnos.js?v=2.3.0';
import { abrirClase } from '../dialogo-clase.js?v=2.3.0';
import { abrirAnotarDeuda } from './anotar-deuda.js?v=2.3.0';
import {
  mesVisible,
  instructoresVisibles,
  nombreDeFila,
  tieneDeuda,
  fechaDeDeuda,
  diasDesde,
  nombreLargoDeMes,
  dibujarCobros
} from './cobros.js?v=2.3.0';

/* las filas del alumno ese mes, una por instructor que se ve */
const filasDelAlumno = (idAlumno, mes) =>
  instructoresVisibles().flatMap(id => cobrosDelMes(mes, id, HOY).filter(fila => fila.idAlumno === idAlumno));
/* la primera letra en mayúscula */
const mayuscula = texto => texto.charAt(0).toUpperCase() + texto.slice(1);
/* 'Jue 10/12' */
const diaCorto = fecha => `${DIAS_CORTOS[diaDeSemana(parsearFecha(fecha))]} ${fechaDiaMes(fecha)}`;
/* nombre de un turno: 'Mar 18:00, Sede' */
function textoDeTurno(idInstructor, idClase) {
  const clase = estado.agendas[idInstructor]?.clases?.[idClase];
  return clase
    ? `${DIAS_CORTOS[+clase.dia]} ${clase.hora}${sedePorId(clase.sede) ? ', ' + sedePorId(clase.sede).nombre : ''}`
    : 'Turno dado de baja';
}

/* abre la cuenta del mes visible de un alumno (o, si es un nombre suelto sin ficha, de ese nombre) */
export function abrirCuenta(idAlumno) {
  const mes = mesVisible(),
    borrador = crearBorrador(HOY),
    cuenta = { verTodas: null, ficha: false, tocadas: new Set(), recien: '' };

  /* ---------- los datos: lo guardado y lo que se ve (lo guardado más lo tocado) ---------- */
  const datos = () => {
    const guardadas = filasDelAlumno(idAlumno, mes),
      vistas = conCambios(borrador.lista(), HOY, () => filasDelAlumno(idAlumno, mes)),
      instructores = ordenDeInstructores(new Set([...guardadas, ...vistas].map(fila => fila.idInstructor)));
    return {
      guardadas,
      vistas,
      bloques: instructores.map(id => ({
        id,
        antes: guardadas.find(f => f.idInstructor === id),
        ahora: vistas.find(f => f.idInstructor === id)
      }))
    };
  };
  const debeDe = filas => filas.reduce((suma, f) => suma + f.debe + f.deudaAnterior, 0);
  const editable = id => puedeEditar(id) && mes <= mesDe(HOY);

  /* ---------- las filas de un bloque ---------- */
  /* la fila "Cuota de <mes>" o "Todo <mes>" (la marca del mes entero) */
  function filaDelMesHtml({ id, antes, ahora }) {
    const fila = ahora || antes,
      debe = !!ahora?.adeuda,
      cuota = fila.cuota && !fila.pasoAPorClase,
      k = `mes|${id}`,
      texto = (cuota ? 'Cuota de ' : 'Todo ') + nombreLargoDeMes(mes),
      monto = debe ? ahora.debe : antes?.adeuda ? antes.debe : (ahora?.aLaFecha ?? 0);
    return filaMarcarHtml({
      k,
      pagado: !debe,
      puede: editable(id),
      texto,
      monto: formatearPrecio(monto),
      nombre: `${texto} con ${nombreDeInstructor(id)}`
    });
  }
  function filaDeClaseHtml(id, linea, mesMarcado) {
    const clave = `clase|${id}|${linea.claveDeClase}`,
      detalle = [
        linea.hora,
        linea.concepto === 'Por clase' ? '' : linea.concepto,
        linea.factor > 0 && linea.factor < 1 ? `${linea.factor * 100}%` : '',
        linea.aVenir ? 'a venir' : '',
        mesMarcado && linea.marcada ? 'incluida en el mes' : ''
      ]
        .filter(Boolean)
        .join(' · ');
    return filaMarcarHtml({
      k: clave,
      pagado: !linea.marcada,
      puede: editable(id) && !mesMarcado && (linea.marcada || linea.marcable),
      texto: diaCorto(linea.fecha),
      detalle,
      monto: linea.sinPrecio ? 'sin precio' : formatearPrecio(linea.importe),
      nombre: `${fechaConDia(linea.fecha)} ${linea.hora} con ${nombreDeInstructor(id)}`
    });
  }
  const filaHuerfanaHtml = (id, marca, puesta, mesMarcado) =>
    filaMarcarHtml({
      k: `clase|${id}|${marca.idClase}|${marca.fecha}`,
      pagado: !puesta,
      puede: editable(id) && !mesMarcado,
      texto: diaCorto(marca.fecha),
      detalle: 'clase que ya no figura',
      monto: formatearPrecio(0),
      nombre: `Clase del ${fechaDiaMes(marca.fecha)} que ya no figura`
    });
  /* los meses anteriores que se deben: una fila cada uno, que lleva a ese mes */
  const filaDeMesViejoHtml = m =>
    `<button type="button" class="mk-mes" data-mc="mesViejo" data-k="${m.mes}">${icono('semana', 20)}<span
    class="mk-t">${escaparHtml(mayuscula(nombreLargoDeMes(m.mes)))} <em>${
      m.cuota ? 'cuota' : m.clases ? pluralizar(m.clases, 'clase', 'clases') : ''
    }</em></span><b class="mk-m">${formatearPrecio(m.monto)}</b>${icono('flecha', 18)}</button>`;

  /* lo que se ve con "Ver todas": cuota, paso a por clase, formas de pago y sus botones */
  function masDelBloqueHtml({ id, ahora: fila }) {
    if (!fila) return '';
    const paso = fila.pasoAPorClase,
      cuota = paso ? null : fila.cuota,
      enEspera = fila.sinFicha
        ? 0
        : recuperacionesDe(fila.idAlumno, HOY).enEspera.filter(r => r.idInstructor === id && mesDe(r.fecha) === mes)
            .length;
    let html = '';
    if (paso) {
      html += `<p class="cobm-nota">${fila.adeuda ? '' : 'Pagado por clase. '}Pasó a por clase el ${escaparHtml(
        fechaDiaMes(paso)
      )} (no pagó la membresía)</p>`;
      if (puedeEditar(id) && !fila.adeuda)
        html += `<button type="button" class="ghost" data-mc="volverAMembresia" data-k="${id}">Volver a
        membresía</button>`;
    }
    if (enEspera)
      html += `<p class="cobm-nota">${pluralizar(
        enEspera,
        'recuperación en espera',
        'recuperaciones en espera'
      )} hasta que pague</p>`;
    if (cuota)
      html += `<h4>Membresía${cuota.estimada ? ' (estimada)' : ''}</h4><p>${pluralizar(
        cuota.clases,
        'clase',
        'clases'
      )}${cuota.desc ? `, −${cuota.desc}%` : ''}, <b>${formatearPrecio(cuota.total)}</b>, ${
        cuota.vencida
          ? `<span class="vencida">vencida (vencía el ${DIA_LIMITE_MEMBRESIA})</span>`
          : `vence el ${DIA_LIMITE_MEMBRESIA}/${Number(mes.slice(5))}`
      }${cuota.sinPrecio ? ', hay turnos sin precio' : ''}</p><ul>${cuota.turnos
        .map(
          turno =>
            `<li><span>${escaparHtml(textoDeTurno(id, turno.idClase))}</span><b>${
              turno.pp === null || turno.pp === undefined
                ? 'sin precio'
                : `${turno.fechas.length} × ${formatearPrecio(turno.pp)}`
            }</b></li>`
        )
        .join('')}</ul>`;
    if (fila.alternativas) {
      const resto = fila.alternativas.restoSinDescuento;
      html += `<h4>Formas de pago</h4><ul>${
        cuota
          ? `<li><span>Membresía (con descuento, vence el ${DIA_LIMITE_MEMBRESIA})</span><b>${formatearPrecio(
              cuota.total
            )}</b></li>`
          : ''
      }<li><span>Resto del mes sin descuento, ${pluralizar(resto.clases, 'clase', 'clases')}${
        resto.sinPrecio ? ', hay turnos sin precio' : ''
      }</span><b>${formatearPrecio(resto.total)}</b></li>${fila.alternativas.porClase
        .map(
          turno =>
            `<li><span>Por clase, ${escaparHtml(textoDeTurno(id, turno.idClase))}</span><b>${
              turno.porPersona === null ? 'sin precio' : formatearPrecio(turno.porPersona) + ' c/u'
            }</b></li>`
        )
        .join('')}</ul>`;
    }
    html += `<ul class="cobm-suma"><li><span>Total del mes</span><b>${formatearPrecio(
      fila.total
    )}</b></li><li><span>Debe hasta hoy</span><b>${formatearPrecio(fila.aLaFecha)}</b></li></ul>`;
    if (cuota && !cuota.estimada && puedeEditar(id))
      html += `<button type="button" class="ghost" data-mc="recalcular" data-k="${id}">Recalcular cuota</button>`;
    return html;
  }

  /* un bloque por instructor. Lo que no se debe va envuelto en .cobm-extra (se ve con "Ver todas") */
  function bloqueHtml(bloque) {
    const { id, antes, ahora } = bloque,
      fila = ahora || antes,
      abierto = cuenta.verTodas,
      extra = (html, siempre) => (siempre ? html : `<div class="cobm-extra"${abierto ? '' : ' hidden'}>${html}</div>`),
      subtotal = ahora ? ahora.debe + ahora.deudaAnterior : 0,
      mesMarcado = !!ahora?.adeuda,
      conMes = !!(antes?.adeuda || ahora?.adeuda),
      filas = [];
    for (const m of antes?.mesesAnteriores || []) filas.push(extra(filaDeMesViejoHtml(m), true));
    if (conMes) filas.push(extra(filaDelMesHtml(bloque), true));
    else if (fila.cuota && !fila.pasoAPorClase)
      filas.push(extra(filaDelMesHtml(bloque), cuenta.tocadas.has(`mes|${id}`)));
    const guardadas = new Set((antes?.lineas || []).filter(l => l.marcada).map(l => l.claveDeClase));
    for (const linea of ahora?.lineas || []) {
      /* con el mes entero marcado se ve una sola fila; las clases quedan dentro de "Ver todas" */
      const aLaVista =
        !mesMarcado &&
        (linea.marcada || guardadas.has(linea.claveDeClase) || cuenta.tocadas.has(`clase|${id}|${linea.claveDeClase}`));
      filas.push(extra(filaDeClaseHtml(id, linea, mesMarcado), aLaVista));
    }
    const huerfanas = new Map(
      [...(antes?.marcasHuerfanas || []), ...(ahora?.marcasHuerfanas || [])].map(m => [m.idClase + '|' + m.fecha, m])
    );
    for (const [clave, marca] of huerfanas) {
      const puesta = (ahora?.marcasHuerfanas || []).some(m => m.idClase + '|' + m.fecha === clave);
      filas.push(extra(filaHuerfanaHtml(id, marca, puesta, mesMarcado), !mesMarcado));
    }
    const marcadasAntes = antes && (antes.adeuda || antes.clasesAdeudadas > 0 || antes.marcasHuerfanas.length > 0),
      quedaAlgo = ahora && (ahora.adeuda || ahora.clasesAdeudadas > 0 || ahora.marcasHuerfanas.length > 0),
      todo =
        marcadasAntes && editable(id)
          ? `<button type="button" class="mk-todo" data-mc="todo" data-k="${id}"${
              quedaAlgo ? '' : ' disabled'
            }>Pagó todo ${escaparHtml(nombreLargoDeMes(mes))}</button>`
          : '';
    return `<section class="cobm-bloque"><header>${inicialHtml(id)}<span>${escaparHtml(
      nombreDeInstructor(id)
    )}</span><b data-rueda="sub-${id}">${formatearPrecio(subtotal)}</b></header>${todo}${filas.join('')}${extra(
      `<div class="cobm-mas-info">${masDelBloqueHtml(bloque)}</div>`,
      false
    )}</section>`;
  }

  /* ---------- la ficha, en la misma ventana ---------- */
  function vistaDeFicha() {
    if (!estado.alumnos[idAlumno]) return null;
    return { ficha: true, volver: true, titulo: 'Ficha', cuerpo: dibujarFichaAlumno(idAlumno) };
  }
  function irAFicha(si) {
    cuenta.ficha = si;
    estado.alumnoPorBorrar = null;
    refrescarModal();
    $('#cobm .cobm-cuerpo').scrollTop = 0;
  }
  function clicEnFicha(boton, e) {
    const accion = boton.dataset.a,
      propias = ['aluVerX', 'aluCuenta', 'aluEdit', 'compStart', 'aluDel', 'aluSumar', 'aluAbrir', 'aluDeuda'];
    if (!propias.includes(accion)) return;
    /* que no llegue al escuchador de toda la app: ahí estos botones redibujan la sección Alumnos */
    e.preventDefault();
    e.stopPropagation();
    if (accion === 'aluVerX' || accion === 'aluCuenta') irAFicha(false);
    else if (accion === 'aluEdit' || accion === 'compStart') editarAlumnoDesdeOtra(idAlumno, refrescarModal);
    else if (accion === 'aluDel') eliminarAlumno(idAlumno, refrescarModal);
    else if (accion === 'aluDeuda') {
      const clave = boton.dataset.k;
      cerrarModal(() => abrirAnotarDeuda(clave));
    } else if (accion === 'aluSumar') {
      const id = boton.dataset.id;
      cerrarModal(() => abrirClase({ fechaTexto: HOY, idAlumno: id }));
    } else {
      const { i, c, d } = boton.dataset;
      if (!estado.agendas[i]?.clases?.[c]) return mostrarAviso('Esa clase ya no existe');
      cerrarModal(() => abrirClase({ idInstructor: i, idClase: c, fechaTexto: d }));
    }
  }

  /* ---------- la ventana ---------- */
  function vista() {
    if (cuenta.ficha) return vistaDeFicha();
    const { guardadas, vistas, bloques } = datos();
    if (!bloques.length) return null;
    const fila = guardadas[0] || vistas[0],
      nombre = nombreDeFila(fila),
      conDeuda = guardadas.filter(tieneDeuda),
      debe = debeDe(vistas),
      debia = conDeuda.length > 0 || debe > 0;
    if (cuenta.verTodas === null) cuenta.verTodas = !debia;
    let etiqueta = etiquetaHtml('listo', 'Al día', 'ok');
    if (conDeuda.length) {
      const desde = conDeuda.map(fechaDeDeuda).sort()[0],
        dias = diasDesde(desde);
      etiqueta = etiquetaHtml('horario', pluralizar(dias, 'día', 'días'), dias > DIAS_PARA_ROJO ? 'rojo' : 'ambar');
    } else if (debe > 0) etiqueta = etiquetaHtml('horario', 'Debe', 'ambar');
    const recien = cuenta.recien;
    cuenta.recien = '';
    let cuerpo = bloques.map(bloqueHtml).join('');
    if (recien) cuerpo = cuerpo.replace(`data-mc="marcar" data-k="${escaparHtml(recien)}"`, `data-recien $&`);
    const hayMas = /class="cobm-extra"/.test(cuerpo);
    if (hayMas)
      cuerpo += `<button type="button" class="cobm-ver" data-mc="todas" aria-expanded="${cuenta.verTodas}"><span>${
        cuenta.verTodas ? 'Ver solo lo que debe' : 'Ver todas las clases de ' + nombreLargoDeMes(mes)
      }</span>${icono('desplegar', 20)}</button>`;
    return {
      sobre: '',
      titulo: estado.alumnos[idAlumno]
        ? `<button type="button" class="cobm-nom" data-mc="ficha" aria-label="Ver la ficha de ${escaparHtml(
            nombre
          )}"><span class="sub-linea">${escaparHtml(nombre)}</span></button>`
        : escaparHtml(nombre),
      monto: formatearPrecio(debia ? debe : vistas.reduce((suma, f) => suma + f.total, 0)),
      etiqueta,
      cuerpo,
      guardar: bloques.some(b => puedeEditar(b.id))
    };
  }

  /* ---------- los toques ---------- */
  function marcar(k) {
    const [tipo, idInstructor, idClase, fecha] = k.split('|'),
      { vistas } = datos(),
      fila = vistas.find(f => f.idInstructor === idInstructor),
      clave = tipo === 'clase' ? `${idClase}|${fecha}` : undefined;
    /* lo que se ve ahora (debe o no) y su inversa */
    const marcada =
      tipo === 'mes'
        ? !!fila?.adeuda
        : !!fila?.lineas.some(l => l.claveDeClase === clave && l.marcada) ||
          !!fila?.marcasHuerfanas.some(m => `${m.idClase}|${m.fecha}` === clave);
    if (!marcada && fecha > HOY) return;
    cuenta.tocadas.add(k);
    cuenta.recien = k;
    borrador.poner({ tipo, idInstructor, idAlumno, mes, clave, valor: !marcada });
    refrescarModal();
  }
  function confirmar(texto, boton, hacer) {
    preguntar({
      titulo: '¿Seguro?',
      texto,
      opciones: [
        [boton, 'dang', hacer],
        ['Cancelar', 'ghost', null]
      ]
    });
  }
  function recalcular(idInstructor) {
    confirmar('Si ya pagó, la cuota cambia y no hay devoluciones.', 'Sí, recalcular', () => {
      const vieja = estado.agendas[idInstructor]?.cobros?.[mes]?.cuotas?.[idAlumno];
      if (!vieja) return;
      const cuota = congelarCuota(idInstructor, idAlumno, mes, HOY, vieja.desde);
      if (!cuota) return mostrarAviso('No hay turnos fijos para calcular la cuota de este mes');
      borrador.poner({ tipo: 'recalcular', idInstructor, idAlumno, mes, cuota });
      refrescarModal();
    });
  }
  function irAMesViejo(viejo) {
    const ir = () => {
      cerrarModalYa();
      estado.mesDeCobros = viejo === mesDe(HOY) ? '' : viejo;
      dibujarCobros();
      abrirCuenta(idAlumno);
    };
    if (borrador.sucio()) preguntarPorCambios(ir);
    else ir();
  }
  function clic(boton, e) {
    if (boton.dataset.a) return cuenta.ficha ? clicEnFicha(boton, e) : undefined;
    const { mc, k } = boton.dataset;
    if (mc === 'marcar') marcar(k);
    else if (mc === 'todo') {
      borrador.poner({ tipo: 'todo', idInstructor: k, idAlumno, mes });
      refrescarModal();
    } else if (mc === 'todas') {
      cuenta.verTodas = !cuenta.verTodas;
      boton.setAttribute('aria-expanded', cuenta.verTodas);
      boton.querySelector('span').textContent = cuenta.verTodas
        ? 'Ver solo lo que debe'
        : 'Ver todas las clases de ' + nombreLargoDeMes(mes);
      document.querySelectorAll('#cobm .cobm-extra').forEach(caja => desplegar(caja, cuenta.verTodas));
    } else if (mc === 'volverAMembresia')
      confirmar('Vuelve a valer la cuota de la membresía de este mes.', 'Sí, volver a membresía', () => {
        borrador.poner({ tipo: 'volver', idInstructor: k, idAlumno, mes });
        refrescarModal();
      });
    else if (mc === 'recalcular') recalcular(k);
    else if (mc === 'mesViejo') irAMesViejo(k);
    else if (mc === 'ficha') irAFicha(true);
    else if (mc === 'volver') irAFicha(false);
  }

  /* lo que dice "Copiar resumen": solo lo que debe, con las marcas sin guardar */
  function resumen() {
    const { vistas, bloques } = datos(),
      conDeuda = bloques.filter(b => b.ahora && b.ahora.debe + b.ahora.deudaAnterior > 0),
      renglones = [];
    let estimado = false;
    for (const { id, ahora } of conDeuda) {
      const con = conDeuda.length > 1 ? ` (con ${nombreDeInstructor(id).split(' ')[0]})` : '';
      for (const m of ahora.mesesAnteriores || [])
        renglones.push({ texto: mayuscula(nombreLargoDeMes(m.mes)) + con, monto: m.monto });
      if (ahora.adeuda) {
        const cuota = ahora.cuota && !ahora.pasoAPorClase;
        if (cuota && ahora.cuota.estimada) estimado = true;
        if (ahora.debe > 0)
          renglones.push({
            texto: (cuota ? 'Cuota de ' : 'Todo ') + nombreLargoDeMes(mes) + con,
            monto: ahora.debe
          });
      } else
        for (const l of ahora.lineas)
          if (l.marcada && l.importe > 0)
            renglones.push({
              texto: `${DIAS_CORTOS[diaDeSemana(parsearFecha(l.fecha))]} ${+l.fecha.slice(8)} ${nombreDeMes(
                l.fecha.slice(0, 7)
              )
                .slice(0, 3)
                .toLowerCase()}, ${l.hora}${con}`,
              monto: l.importe
            });
    }
    const alumno = estado.alumnos[idAlumno],
      nombre = nombreDeFila(vistas[0]);
    return {
      texto: resumenDeAlumno({
        nombre: nombre.split(' ')[0],
        mes: nombreLargoDeMes(mes),
        renglones,
        total: debeDe(vistas),
        estimado
      }),
      telefono: alumno?.telefono || ''
    };
  }

  abrirModal({
    vista,
    resumen,
    clic,
    sucio: () => borrador.sucio(),
    descartar: () => borrador.vaciar(),
    guardar: () => borrador.guardar('Cambios guardados'),
    volverA: `.ctar[data-k="${CSS.escape(idAlumno)}"] .ctar-abre`
  });
}
