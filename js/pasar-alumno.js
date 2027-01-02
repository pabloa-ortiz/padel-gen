/* js/pasar-alumno.js — Pasar un alumno de una clase a otra (2.3.0).
   Qué hace: en el detalle de una clase, manteniendo apretado un nombre (o con "Pasar a otra clase" en su fila) se
   cierra el detalle y se elige la clase de destino. En el celular y con teclado, en una lista de las clases del día
   (con un borde a cada lado para cambiar de día); en la compu, arrastrando sobre la grilla. Al soltar pregunta "¿Pasa
   para siempre?" (solo a un fijo; a un esporádico lo pasa directo por esa vez). Se puede deshacer durante 6 segundos.
   Qué exporta: iniciarPasar(redibujar) y pasarDesdeElMenu (lo llama la ventana de clase).
   Usa: js/arrastre.js, js/turnos.js (las cuentas), js/deshacer.js, js/dialogo-clase.js, js/mover-clase.js (las piezas
   que se arrastran), js/reglas.js, js/estado.js, js/util.js y js/comunes.js. Estilos: .mv-… en css/estilos.css.
   ¿Dónde cambio…?
     qué clases aparecen apagadas .......... lugarEn
     los textos de la pregunta ............. preguntar
     lo que se guarda ...................... js/turnos.js (pasarUnaVez y pasarParaSiempre) */
import {
  escaparHtml,
  DIAS_CORTOS,
  DIAS_LARGOS,
  copiaProfunda,
  crearId,
  diaDeSemana,
  formatearFecha,
  lunesDe,
  parsearFecha,
  sumarDias
} from './util.js?v=2.3.0';
import { estado } from './estado.js?v=2.3.0';
import {
  GENEROS,
  NOMBRES_CATEGORIA,
  clasesDelDia,
  cupoDeClase,
  ganaRecuperacion,
  nivelComoCategoria,
  puedeEditar,
  sedePorId
} from './reglas.js?v=2.3.0';
import { HOY, mostrarAviso, nombreCorto, nombreDeAlumno } from './comunes.js?v=2.3.0';
import { pasarUnaVez, pasarParaSiempre, reapuntarRecuperaciones } from './turnos.js?v=2.3.0';
import { guardarConDeshacer } from './deshacer.js?v=2.3.0';
import { iniciarArrastre } from './arrastre.js?v=2.3.0';
import { alumnoDelDetalle, pedirPase } from './dialogo-clase.js?v=2.3.0';
import {
  crear,
  ubicar,
  piezas,
  pintarBorde,
  marcar,
  volverAHoy,
  ubicarBordes,
  sacarFranjas
} from './mover-clase.js?v=2.3.0';

/* cuánto mide cada franja del borde */
const ANCHO_BORDE = 34;

let redibujar = () => {};
/* mismo corte que el resto del Calendario */
const esCelular = () => matchMedia('(max-width:899px)').matches;

/* ---------- fechas y textos ---------- */
/* 'miércoles 23' */
const diaYNumero = fecha =>
  `${DIAS_LARGOS[diaDeSemana(parsearFecha(fecha))].toLowerCase()} ${parsearFecha(fecha).getDate()}`;
/* la fecha de al lado, salteando el domingo */
const vecina = (fecha, sentido) => {
  const otra = sumarDias(parsearFecha(fecha), sentido);
  return formatearFecha(diaDeSemana(otra) === 6 ? sumarDias(otra, sentido) : otra);
};

/* ---------- quién se pasa y a dónde puede ir ---------- */
/* completa los datos del alumno con lo que está GUARDADO de su clase; null si ahí ya no está */
function datosDelPase({ idAlumno, nombre, origen }) {
  const [idInstructor, idClase, fecha] = origen.split('|'),
    ocurrencia = clasesDelDia(fecha).find(o => o.idInstructor === idInstructor && o.idClase === idClase);
  if (!ocurrencia || !ocurrencia.alumnosQueVan.includes(idAlumno)) return null;
  const alumno = estado.alumnos[idAlumno] || {},
    fijo = ocurrencia.fijos.includes(idAlumno),
    categoria = NOMBRES_CATEGORIA[alumno.cat] || '',
    genero = GENEROS[alumno.genero] ? alumno.genero : '',
    esporadico = genero === 'dama' ? 'esporádica' : genero === 'caballero' ? 'esporádico' : '';
  return {
    idAlumno,
    nombre: nombreDeAlumno(idAlumno) || nombre,
    origen,
    idInstructor,
    idClase,
    fecha,
    hora: ocurrencia.hora,
    fijo,
    movida: !!ocurrencia.clase.movidaDe,
    esporadico,
    detalle: [categoria, fijo ? 'lugar fijo' : esporadico || 'por esta vez'].filter(Boolean).join(', ')
  };
}
/* cómo está una clase para recibir a ese alumno: { texto, apagada }; null = ni se muestra */
function lugarEn(alumno, o) {
  if (o.cancelada || o.clase.tipo === 'esp' || o.fechaTexto < HOY || !puedeEditar(o.idInstructor)) return null;
  if (`${o.idInstructor}|${o.idClase}|${o.fechaTexto}` === alumno.origen) return { texto: 'Su clase', apagada: true };
  /* volver a la clase de la que había pasado siempre se puede */
  if (o.excepcion.pasaA?.[alumno.idAlumno] === alumno.origen) return { texto: 'Su lugar', apagada: false };
  if (o.alumnosQueVan.includes(alumno.idAlumno) || (o.clase.alumnos || []).includes(alumno.idAlumno))
    return { texto: 'Ya está', apagada: true };
  const libres = cupoDeClase(o.clase) - o.cantidad;
  return libres > 0
    ? { texto: libres === 1 ? '1 lugar' : libres + ' lugares', apagada: false }
    : { texto: 'Llena', apagada: true };
}
/* la clase de una fecha con esa clave */
const ocurrenciaDe = (idInstructor, idClase, fecha) =>
  clasesDelDia(fecha).find(o => o.idInstructor === idInstructor && o.idClase === idClase);
/* lo que se muestra pegado al dedo */
const tarjetaDe = alumno => `<b>${escaparHtml(alumno.nombre)}</b><span>${escaparHtml(alumno.detalle)}</span>`;

/* ---------- la lista de clases del día (celular y teclado) ---------- */
function listaDeClases(alumno, control) {
  const capa = crear('mv-capa mv-cel mv-alumno');
  capa.setAttribute('data-arrastre-capa', '');
  capa.setAttribute('role', 'dialog');
  capa.setAttribute('aria-modal', 'true');
  capa.setAttribute('aria-label', `Pasar a ${alumno.nombre} a otra clase`);
  const cabecera = crear('mv-cab'),
    lista = crear('mv-lista');
  capa.append(cabecera, lista);
  document.body.appendChild(capa);
  let fecha = alumno.fecha,
    elegida = null,
    inicio = null;
  const partes = piezas(capa, alumno, control, () => {});
  partes.fantasma.innerHTML = tarjetaDe(alumno);
  partes.fantasma.hidden = true;
  partes.destino.remove();
  partes.botones.querySelector('[data-mv=listo]').remove();
  /* el encabezado con la semana y las clases de ese día */
  function dibujar() {
    const lunes = lunesDe(parsearFecha(fecha)),
      larga = parsearFecha(fecha)
        .toLocaleDateString('es-AR', { weekday: 'long', day: 'numeric', month: 'long' })
        .replace(',', ''),
      dias = [0, 1, 2, 3, 4, 5]
        .map(i => {
          const dia = formatearFecha(sumarDias(lunes, i));
          return `<button type="button" class="${dia === fecha ? 'on' : ''}" data-arrastre data-dia="${dia}"${
            dia < HOY ? ' disabled' : ''
          }>${DIAS_CORTOS[i]}<b>${sumarDias(lunes, i).getDate()}</b></button>`;
        })
        .join('');
    cabecera.innerHTML = `<p>${escaparHtml(larga)}</p><h2>Mover</h2><div class="mv-dias">${dias}</div>`;
    const filas = clasesDelDia(fecha)
      .map(o => ({ o, lugar: lugarEn(alumno, o) }))
      .filter(x => x.lugar)
      .sort((a, b) => a.o.hora.localeCompare(b.o.hora))
      .map(({ o, lugar }) => {
        const sede = sedePorId(o.clase.sede)?.nombre || 'Sin sede';
        const nivel = nivelComoCategoria(o.nivel)?.nombre || 'Sin alumnos';
        return `<button type="button" class="mv-fila" data-arrastre data-i="${escaparHtml(o.idInstructor)}"
        data-c="${escaparHtml(o.idClase)}"${lugar.apagada ? ' disabled' : ''}><b>${o.hora}</b><span><strong>${
          escaparHtml(nivel)
        }</strong><small>${escaparHtml(sede)}, ${escaparHtml(nombreCorto(o.idInstructor))}</small></span><em>${
          lugar.texto
        }</em></button>`;
      })
      .join('');
    lista.innerHTML = `<h3>${escaparHtml(diaYNumero(fecha))}</h3>${
      filas || '<p class="mv-nada">No hay clases ese día.</p>'
    }`;
    const etiqueta = sentido => {
      const otra = vecina(fecha, sentido);
      return `${DIAS_CORTOS[diaDeSemana(parsearFecha(otra))]} ${parsearFecha(otra).getDate()}`;
    };
    pintarBorde(partes.bordes.izq, -1, etiqueta(-1), vecina(fecha, -1) < HOY);
    pintarBorde(partes.bordes.der, 1, etiqueta(1), false);
  }
  /* la fila de una clase que está bajo ese punto (si se puede elegir) */
  const filaEn = (x, y) => document.elementsFromPoint(x, y).find(e => e.matches('.mv-fila:not(:disabled)'));
  /* elige esa fila: cierra la lista y sigue con la pregunta */
  const elegir = fila => {
    const destino = ocurrenciaDe(fila.dataset.i, fila.dataset.c, fecha);
    control.terminar();
    cerrar();
    if (destino) preguntar(alumno, destino);
  };
  const cerrar = () => {
    capa.remove();
    removeEventListener('keydown', teclas, true);
  };
  const teclas = e => {
    if (e.key !== 'Escape') return;
    e.stopPropagation();
    e.preventDefault();
    volverAHoy();
    control.terminar();
    cerrar();
  };
  addEventListener('keydown', teclas, true);
  capa.addEventListener('click', e => {
    const fila = e.target.closest('.mv-fila'),
      dia = e.target.closest('[data-dia]');
    if (e.target.closest('[data-mv=cancelar]')) cerrar();
    else if (fila) elegir(fila);
    else if (dia) {
      fecha = dia.dataset.dia;
      dibujar();
    }
  });
  dibujar();
  return {
    mover(x, y) {
      inicio = inicio || { x, y };
      if (Math.hypot(x - inicio.x, y - inicio.y) > 10) inicio.movio = true;
      partes.fantasma.hidden = false;
      ubicar(partes.fantasma, {
        width: 210,
        left: Math.max(ANCHO_BORDE + 4, Math.min(innerWidth - 210 - ANCHO_BORDE - 4, x - 90)),
        top: Math.max(8, y - 76)
      });
      const fila = inicio.movio ? filaEn(x, y) : null;
      if (fila !== elegida) {
        elegida?.classList.remove('mv-sobre');
        fila?.classList.add('mv-sobre');
        elegida = fila;
      }
    },
    borde: x => (x < ANCHO_BORDE ? 'izq' : x > innerWidth - ANCHO_BORDE ? 'der' : ''),
    marcarBorde: (lado, ms) => marcar(partes.bordes, lado, ms),
    desplazable: () => lista,
    avanzar(lado) {
      const otra = vecina(fecha, lado === 'izq' ? -1 : 1);
      if (otra < HOY) return;
      fecha = otra;
      dibujar();
      navigator.vibrate?.(15);
    },
    cancelar: volverAHoy,
    /* soltó sobre una clase: se elige; si no, la lista queda para elegir tocando */
    soltar() {
      if (!elegida) return 'quedar';
      elegir(elegida);
      return '';
    },
    quedar() {
      partes.botones.hidden = false;
      partes.fantasma.hidden = true;
      /* sin nada levantado no hacen falta los bordes: se cambia de día con la tira */
      capa.classList.add('quieta');
      elegida?.classList.remove('mv-sobre');
      lista.querySelector('.mv-fila:not(:disabled)')?.focus({ preventScroll: true });
    },
    cerrar
  };
}

/* ---------- compu: sobre la grilla ---------- */
function sobreLaGrilla(alumno) {
  const capa = crear('mv-capa mv-pc');
  document.body.appendChild(capa);
  const partes = piezas(capa, alumno, { terminar: () => {} }, () => {});
  partes.destino.remove();
  partes.botones.remove();
  partes.fantasma.innerHTML = tarjetaDe(alumno);
  let elegida = null;
  const tarjetas = () => document.querySelectorAll('#main .cal button.chip.cal-card');
  /* apaga las clases donde no entra */
  const marcarTarjetas = () =>
    tarjetas().forEach(tarjeta => {
      const { i, c, d } = tarjeta.dataset,
        o = ocurrenciaDe(i, c, d),
        lugar = o && lugarEn(alumno, o);
      tarjeta.classList.toggle('mv-no', !lugar || lugar.apagada);
    });
  /* las franjas "semana anterior / siguiente" en los costados del calendario */
  function ponerBordes() {
    pintarBorde(partes.bordes.izq, -1, 'Semana anterior', sumarDias(estado.lunesSemana, -2) < parsearFecha(HOY));
    pintarBorde(partes.bordes.der, 1, 'Semana siguiente', false);
    ubicarBordes(partes.bordes);
  }
  marcarTarjetas();
  ponerBordes();
  return {
    mover(x, y) {
      ubicar(partes.fantasma, { left: x + 14, top: y + 14, width: 190 });
      const debajo = document
        .elementsFromPoint(x, y)
        .find(e => e.matches('#main .cal button.chip.cal-card:not(.mv-no)'));
      if (debajo !== elegida) {
        elegida?.classList.remove('mv-sobre');
        debajo?.classList.add('mv-sobre');
        elegida = debajo || null;
      }
    },
    borde(x) {
      const dentro = borde => {
        const caja = borde.getBoundingClientRect();
        return x >= caja.left && x <= caja.right;
      };
      return dentro(partes.bordes.izq) ? 'izq' : dentro(partes.bordes.der) ? 'der' : '';
    },
    marcarBorde: (lado, ms) => marcar(partes.bordes, lado, ms),
    desplazable: () => document.scrollingElement,
    alDesplazar: () => ubicarBordes(partes.bordes),
    avanzar(lado) {
      if (partes.bordes[lado].classList.contains('apagado')) return;
      estado.lunesSemana = sumarDias(estado.lunesSemana, lado === 'izq' ? -7 : 7);
      elegida = null;
      redibujar();
      marcarTarjetas();
      ponerBordes();
    },
    cancelar: volverAHoy,
    soltar() {
      /* soltó fuera de una clase: se cancela */
      if (!elegida) return volverAHoy();
      const { i, c, d } = elegida.dataset,
        destino = ocurrenciaDe(i, c, d);
      if (destino) preguntar(alumno, destino);
    },
    quedar: () => {},
    cerrar() {
      capa.remove();
      sacarFranjas();
      tarjetas().forEach(tarjeta => tarjeta.classList.remove('mv-no', 'mv-sobre'));
    }
  };
}

/* ---------- preguntar y guardar ---------- */
/* "¿Pasa para siempre?"; a quien no es fijo (o si alguna de las dos es una clase movida) se lo pasa por esta vez */
function preguntar(alumno, destino) {
  if (!alumno.fijo || alumno.movida || destino.clase.movidaDe) {
    guardar(alumno, destino, false);
    return;
  }
  const lleno = (destino.clase.alumnos || []).length >= cupoDeClase(destino.clase),
    mismoDia = destino.fechaTexto === alumno.fecha,
    frase = mismoDia
      ? `${alumno.nombre} pasa de las ${alumno.hora} a las ${destino.hora} del ${diaYNumero(alumno.fecha)}.`
      : `${alumno.nombre} pasa del ${diaYNumero(alumno.fecha)} a las ${alumno.hora} al ${diaYNumero(
          destino.fechaTexto
        )} a las ${destino.hora}.`,
    comoVa = alumno.esporadico ? `Va como ${alumno.esporadico}.` : 'Va por esta vez.';
  const opcion = (accion, titulo, texto, apagada) =>
    `<button type="button" class="ghost mv-op" data-mv="${accion}"${apagada ? ' disabled' : ''}><b>${titulo}</b><span>${
      escaparHtml(texto)
    }</span></button>`;
  const dialogo = crear('mv-pregunta vidrio', '', 'dialog');
  dialogo.setAttribute('aria-labelledby', 'mvT');
  dialogo.innerHTML = `<h2 id="mvT">¿Pasa para siempre?</h2><p>${escaparHtml(frase)}</p>${opcion(
    'solo',
    'Solo esta vez',
    `${comoVa} No le cuenta como falta.`
  )}${opcion(
    'siempre',
    'Para siempre',
    lleno ? 'No hay lugar fijo en esa clase.' : `Cambia su lugar fijo desde el ${diaYNumero(destino.fechaTexto)}.`,
    lleno
  )}<button type="button" class="txt" data-mv="volver">Volver</button>`;
  dialogo.addEventListener('click', e => {
    const boton = e.target.closest('[data-mv]');
    if (!boton && e.target !== dialogo) return;
    dialogo.close();
    if (boton?.dataset.mv === 'solo') guardar(alumno, destino, false);
    if (boton?.dataset.mv === 'siempre') guardar(alumno, destino, true);
    if (!boton || boton.dataset.mv === 'volver') volverAHoy();
  });
  dialogo.addEventListener('cancel', volverAHoy);
  dialogo.addEventListener('close', () => dialogo.remove());
  document.body.appendChild(dialogo);
  dialogo.showModal();
}
/* guarda el pase (con "Deshacer") */
function guardar(alumno, ocurrencia, siempre) {
  const antes = copiaProfunda(estado.agendas),
    agendas = copiaProfunda(estado.agendas),
    destino = `${ocurrencia.idInstructor}|${ocurrencia.idClase}|${ocurrencia.fechaTexto}`,
    datos = { agendas, origen: alumno.origen, destino, idAlumno: alumno.idAlumno };
  let cambiadas;
  if (siempre) {
    const resultado = pasarParaSiempre({ ...datos, idNuevoOrigen: crearId('c'), idNuevoDestino: crearId('c') });
    cambiadas = new Set([...resultado.cambiadas, ...reapuntarRecuperaciones(agendas, resultado.origenes)]);
  } else
    cambiadas = pasarUnaVez({ ...datos, ganaRecup: ganaRecuperacion(alumno.idAlumno, alumno.fecha, 'ok', false) });
  if (estado.rol !== 'admin' && [...cambiadas].some(id => id !== estado.miIdInstructor)) {
    mostrarAviso('Este cambio toca una clase de otro instructor. Pedile al Editor que lo haga.');
    return;
  }
  const cuando = `${diaYNumero(ocurrencia.fechaTexto)} a las ${ocurrencia.hora}`;
  guardarConDeshacer(
    antes,
    agendas,
    cambiadas,
    siempre ? `${alumno.nombre} cambió su lugar fijo al ${cuando}` : `${alumno.nombre} pasa al ${cuando}`
  ).catch(() => {});
}

/* ---------- entradas ---------- */
/* la vista que corresponde: con el dedo o con teclado, la lista; con el mouse, sobre la grilla */
const abrirVista = (alumno, control, conMouse) =>
  conMouse && !esCelular() ? sobreLaGrilla(alumno) : listaDeClases(alumno, control);
/* "Pasar a otra clase" desde el menú de la fila: la lista, para elegir tocando */
export function pasarDesdeElMenu(pedido) {
  const alumno = datosDelPase(pedido);
  if (!alumno) {
    mostrarAviso('Guardá la clase antes de pasar a ese alumno');
    return;
  }
  listaDeClases(alumno, { terminar: () => {} }).quedar();
}
/* ¿el puntero bajó sobre un alumno del detalle que se puede pasar? */
function puede(e) {
  const fila = e.target.closest?.('#dlg button.det-btn[data-x=mAl]');
  if (!fila || navigator.onLine === false) return null;
  const pedido = alumnoDelDetalle(fila.dataset.f, +fila.dataset.i);
  return pedido ? { ...pedido, conMouse: e.pointerType === 'mouse' } : null;
}

/* una sola vez, desde index.html: recibe la función que redibuja la pantalla */
export function iniciarPasar(dibujar) {
  redibujar = dibujar;
  iniciarArrastre({
    puede,
    levantar: (pedido, control) =>
      pedirPase(pedido, (elegido, despues) => {
        const alumno = datosDelPase(elegido);
        if (!alumno) {
          mostrarAviso('Guardá la clase antes de pasar a ese alumno');
          return null;
        }
        /* si hubo que preguntar antes, el dedo ya se levantó: queda la lista para elegir tocando */
        if (despues) {
          listaDeClases(alumno, { terminar: () => {} }).quedar();
          return null;
        }
        return abrirVista(alumno, control, pedido.conMouse);
      })
  });
}
