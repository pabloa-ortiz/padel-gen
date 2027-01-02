/* js/mover-clase.js — Mover una clase arrastrándola en el Calendario (2.3.0).
   Qué hace: la clase se despega (js/arrastre.js), se elige día y hora de media en media hora y, al soltarla, pregunta
   "¿La movés para siempre?". "Solo esta fecha" mueve esa clase nada más; "De acá en adelante" cambia el horario
   semanal como "Editar clase". Se puede deshacer durante 6 segundos.
   En el celular se abre la pantalla "Mover" (las horas del día y un borde a cada lado para cambiar de día); en la compu
   se arrastra sobre la grilla (el calendario se angosta y a cada costado, de arriba a abajo, aparece una franja que
   cambia de semana).
   Qué exporta: iniciarMover(redibujar) y las piezas que también usa js/pasar-alumno.js (crear, ubicar, piezas,
   pintarBorde, marcar).
   Usa: js/arrastre.js, js/turnos.js, js/deshacer.js, js/reglas.js, js/estado.js, js/util.js, js/comunes.js y
   js/iconos.js. Estilos: .mv-… en css/estilos.css.
   ¿Dónde cambio…?
     cuándo NO deja soltar ................. motivoDeRechazo
     cuándo avisa y deja seguir ............ avisoDeChoque
     los textos de la pregunta ............. preguntar
     qué pasa al cancelar .................. volverAHoy
     cuánto hay que apretar y los bordes ... js/arrastre.js */
import {
  escaparHtml,
  DIAS_CORTOS,
  DIAS_LARGOS,
  copiaProfunda,
  crearId,
  diaDeSemana,
  diaHabil,
  formatearFecha,
  lunesDe,
  parsearFecha,
  sumarDias
} from './util.js?v=2.3.0';
import { estado } from './estado.js?v=2.3.0';
import {
  DURACION_MIN,
  clasesDelDia,
  horasEnPunto,
  horaAMinutos,
  minutosAHora,
  sedePorId,
  canchasDeSede,
  canchasOcupadas,
  puedeEditar,
  permitidoEnFranja,
  choqueDeInstructor,
  nivelComoCategoria
} from './reglas.js?v=2.3.0';
import { HOY, mostrarAviso, nombreDeInstructor } from './comunes.js?v=2.3.0';
import { moverSoloEstaFecha, cambiarHorarioDesde, reapuntarRecuperaciones, mismaSemana } from './turnos.js?v=2.3.0';
import { guardarConDeshacer } from './deshacer.js?v=2.3.0';
import { iniciarArrastre } from './arrastre.js?v=2.3.0';
import { icono } from './iconos.js?v=2.3.0';
import { altoFijo } from './encabezado-fijo.js?v=2.3.0';

/* semanas que controla "De acá en adelante" además de la elegida (igual que guardar desde el formulario) */
const SEMANAS = 8;
/* cuánto mide cada franja del borde */
const ANCHO_BORDE = 34;
/* compu: ancho de cada franja de "semana anterior / siguiente" (igual que el lugar que les deja .mv-semanas) */
const ANCHO_FRANJA = 36;
/* celular: cuánto se puede pasar el dedo de las horas sin que cuente como "afuera" */
const MARGEN = 8;

let redibujar = () => {};
/* mismo corte que el resto del Calendario */
const esCelular = () => matchMedia('(max-width:899px)').matches;

/* ---------- reglas del destino ---------- */
/* día de la semana (lunes = 0) de 'AAAA-MM-DD' */
const diaDe = fecha => diaDeSemana(parsearFecha(fecha));
/* 'miércoles 23' */
const diaYNumero = fecha => `${DIAS_LARGOS[diaDe(fecha)].toLowerCase()} ${parsearFecha(fecha).getDate()}`;
/* la fecha de al lado, salteando el domingo */
const vecina = (fecha, sentido) => {
  const otra = sumarDias(parsearFecha(fecha), sentido);
  return formatearFecha(diaDeSemana(otra) === 6 ? sumarDias(otra, sentido) : otra);
};
/* primer y último minuto en que puede empezar una clase */
const limites = () => {
  const horas = horasEnPunto();
  return [horaAMinutos(horas[0]), horaAMinutos(horas.at(-1)) + 60 - DURACION_MIN];
};
/* por qué no se puede soltar ahí ('' = se puede). semanas = cuántas más se controlan después de la de destino */
function motivoDeRechazo(clase, destino, semanas = 0) {
  if (destino.fecha < HOY) return 'Ese día ya pasó';
  const [primero, ultimo] = limites(),
    minutos = horaAMinutos(destino.hora);
  if (minutos < primero || minutos > ultimo) return 'Fuera del horario del centro';
  if (
    estado.rol !== 'admin' &&
    !permitidoEnFranja(clase.idInstructor, destino.fecha, destino.hora, clase.sede)
  )
    return 'Fuera de tus franjas';
  const canchas = canchasDeSede(clase.sede);
  if (!canchas) return '';
  for (let semana = 0; semana <= semanas; semana++) {
    const fecha = formatearFecha(sumarDias(parsearFecha(destino.fecha), 7 * semana));
    if (canchasOcupadas(fecha, destino.hora, clase.sede, clase.idClase) >= canchas)
      return `No hay cancha libre en ${sedePorId(clase.sede)?.nombre || 'la sede'}${semana ? ' más adelante' : ''}`;
  }
  return '';
}
/* el instructor o el ayudante ya tienen otra clase a esa hora (avisa, no traba) */
function avisoDeChoque(clase, destino) {
  for (const id of [clase.idInstructor, clase.ayudante].filter(Boolean)) {
    if (choqueDeInstructor(id, destino.fecha, destino.hora, clase.idClase))
      return `${nombreDeInstructor(id)} ya tiene otra clase a esa hora.`;
  }
  return '';
}

/* ---------- la clase que se arrastra ---------- */
/* ¿ese toque cayó en una clase que se puede mover? Devuelve sus datos o null */
function puede(e) {
  const tarjeta = e.target.closest?.('#main .cal button.chip.cal-card');
  if (!tarjeta || e.target.closest('.cal-ayu') || navigator.onLine === false) return null;
  const { i: idInstructor, c: idClase, d: fecha, h: hora } = tarjeta.dataset,
    guardada = estado.agendas[idInstructor]?.clases?.[idClase];
  if (!guardada || guardada.tipo === 'esp' || !puedeEditar(idInstructor) || fecha < HOY) return null;
  const ocurrencia = clasesDelDia(fecha).find(o => o.idClase === idClase && o.idInstructor === idInstructor);
  if (!ocurrencia || ocurrencia.cancelada) return null;
  const nivel = nivelComoCategoria(ocurrencia.nivel)?.nombre || 'Clase',
    sede = sedePorId(guardada.sede)?.nombre;
  return {
    tarjeta,
    idInstructor,
    idClase,
    fecha,
    hora,
    sede: guardada.sede,
    ayudante: ocurrencia.ayudante,
    movida: !!guardada.movidaDe,
    nombre: nivel,
    detalle: sede ? `${nivel} en ${sede}` : nivel
  };
}

/* ---------- cancelar ---------- */
/* al cancelar de cualquier forma, el Calendario vuelve a hoy (también en js/pasar-alumno.js) */
export function volverAHoy() {
  estado.lunesSemana = lunesDe(diaHabil());
  estado.diaSeleccionado = diaDeSemana(diaHabil());
  redibujar();
}

/* ---------- lo que se ve mientras se arrastra ---------- */
/* crea un elemento con clase y contenido */
export const crear = (clase, html = '', etiqueta = 'div') => {
  const elemento = document.createElement(etiqueta);
  elemento.className = clase;
  elemento.innerHTML = html;
  return elemento;
};
/* pone la posición y el tamaño (en px) a un elemento fijo */
export const ubicar = (elemento, caja) => {
  for (const [lado, valor] of Object.entries(caja)) elemento.style[lado] = valor + 'px';
};
/* lo común de las dos vistas: la tarjeta que sigue al dedo, el destino punteado, los dos bordes y Cancelar / Listo */
export function piezas(capa, clase, { terminar }, alListo) {
  const fantasma = crear('mv-fantasma'),
    destino = crear('mv-destino'),
    bordes = { izq: crear('mv-borde izq'), der: crear('mv-borde der') },
    botones = crear(
      'mv-botones',
      `<button type="button" class="ghost" data-arrastre data-mv="cancelar">Cancelar</button><button type="button"
      class="pri" data-arrastre data-mv="listo">Listo</button>`
    );
  botones.hidden = true;
  botones.addEventListener('click', e => {
    const accion = e.target.closest('[data-mv]')?.dataset.mv;
    if (accion === 'listo') alListo();
    if (accion === 'cancelar') volverAHoy();
    if (accion) terminar();
  });
  capa.append(destino, bordes.izq, bordes.der, fantasma, botones);
  return { fantasma, destino, bordes, botones };
}
/* dibuja la tarjeta que sigue al dedo y el destino */
function pintar(partes, clase, destino, motivo) {
  const fin = minutosAHora(horaAMinutos(destino.hora) + DURACION_MIN),
    cuando = `${DIAS_CORTOS[diaDe(destino.fecha)]} ${parsearFecha(destino.fecha).getDate()}, ${destino.hora}`;
  partes.fantasma.innerHTML = `<b>${destino.hora} – ${fin}</b><span>${escaparHtml(clase.detalle)}</span>`;
  partes.destino.innerHTML = `<b>${cuando}</b>${motivo ? `<span>${escaparHtml(motivo)}</span>` : ''}`;
  partes.destino.classList.toggle('no', !!motivo);
  partes.destino.setAttribute('role', 'status');
}
/* fuera del calendario: sin destino marcado y con la tarjeta apagada */
function marcarAfuera(partes, afuera) {
  partes.destino.hidden = afuera;
  partes.fantasma.classList.toggle('afuera', afuera);
}
/* compu: pone las dos franjas pegadas por fuera del calendario, del mismo alto que él (la clase .mv-semanas, en
   css/estilos.css, le hace lugar a los costados). La flecha y el texto quedan en el medio de la parte que se ve */
export function ubicarBordes(bordes) {
  document.documentElement.classList.add('mv-semanas');
  const caja = document.querySelector('#main .cal')?.getBoundingClientRect();
  if (!caja) return;
  const arriba = Math.max(0, -caja.top),
    abajo = Math.max(0, caja.bottom - innerHeight);
  for (const [lado, left] of [['izq', caja.left - ANCHO_FRANJA], ['der', caja.right]]) {
    ubicar(bordes[lado], { left, top: caja.top, height: caja.height, width: ANCHO_FRANJA });
    ubicar(bordes[lado], { paddingTop: arriba, paddingBottom: abajo });
  }
}
/* saca las franjas: el calendario vuelve a su ancho */
export const sacarFranjas = () => document.documentElement.classList.remove('mv-semanas');
/* dibuja un borde con su texto; apagado = no lleva a ningún lado */
export function pintarBorde(borde, sentido, texto, apagado) {
  borde.innerHTML = `<i></i>${icono('siguiente', 16)}<b>${escaparHtml(texto)}</b>`;
  borde.classList.toggle('apagado', apagado);
  borde.dataset.sentido = sentido;
}
/* la mancha que se llena mientras el puntero espera en un borde */
export function marcar(bordes, lado, ms) {
  for (const [nombre, borde] of Object.entries(bordes)) {
    const mancha = borde.querySelector('i');
    if (!mancha) continue;
    mancha.getAnimations().forEach(animacion => animacion.cancel());
    if (nombre === lado && !borde.classList.contains('apagado'))
      mancha.animate([{ transform: 'scaleY(0)' }, { transform: 'scaleY(1)' }], { duration: ms, fill: 'forwards' });
  }
}

/* ---------- celular: la pantalla "Mover" ---------- */
function vistaCelular(clase, control) {
  const capa = crear('mv-capa mv-cel');
  capa.setAttribute('data-arrastre-capa', '');
  const cabecera = crear('mv-cab'),
    horas = crear('mv-horas');
  capa.append(cabecera, horas);
  document.body.appendChild(capa);
  let destino = { fecha: clase.fecha, hora: clase.hora },
    motivo = '',
    /* ¿el dedo se fue de las horas? Ahí no se está eligiendo nada: soltar cancela */
    afuera = false;
  const ubicarlo = () => (afuera ? volverAHoy() : soltar(clase, destino));
  const partes = piezas(capa, clase, control, ubicarlo);
  /* el rango de horas que se muestra: el del centro, estirado si alguna clase cae afuera */
  const rango = () => {
    const [primero, ultimo] = limites(),
      otras = clasesDelDia(destino.fecha).map(o => horaAMinutos(o.hora));
    return [
      Math.floor(Math.min(primero, horaAMinutos(clase.hora), ...otras) / 60) * 60,
      Math.ceil((Math.max(ultimo, horaAMinutos(clase.hora), ...otras) + DURACION_MIN) / 60) * 60
    ];
  };
  /* alto en px de una hora */
  const altoDeHora = () => {
    const [desde, hasta] = rango();
    return horas.clientHeight / ((hasta - desde) / 60);
  };
  /* el encabezado con la semana y las horas del día, con las otras clases como píldoras */
  function dibujarDia() {
    const lunes = lunesDe(parsearFecha(destino.fecha)),
      larga = parsearFecha(destino.fecha)
        .toLocaleDateString('es-AR', { weekday: 'long', day: 'numeric', month: 'long' })
        .replace(',', ''),
      dias = [0, 1, 2, 3, 4, 5]
        .map(i => {
          const fecha = formatearFecha(sumarDias(lunes, i));
          const marca = fecha === destino.fecha ? 'on' : '';
          return `<span class="${marca}">${DIAS_CORTOS[i]}<b>${sumarDias(lunes, i).getDate()}</b></span>`;
        })
        .join('');
    cabecera.innerHTML = `<p>${escaparHtml(larga)}</p><h2>Mover</h2><div class="mv-dias">${dias}</div>`;
    const [desde, hasta] = rango(),
      alto = horas.clientHeight / ((hasta - desde) / 60),
      porHora = {};
    for (const o of clasesDelDia(destino.fecha)) {
      if (o.cancelada || o.idClase === clase.idClase) continue;
      (porHora[o.hora] = porHora[o.hora] || []).push(nivelComoCategoria(o.nivel)?.nombre || 'Clase');
    }
    let html = '';
    for (let minutos = desde; minutos < hasta; minutos += 60)
      html += `<span class="mv-h" style="top:${((minutos - desde) / 60) * alto}px">${minutosAHora(minutos)}</span>`;
    for (const [hora, niveles] of Object.entries(porHora))
      html += `<span class="mv-otra" style="top:${((horaAMinutos(hora) - desde) / 60) * alto}px;height:${alto - 3}px">${
        hora
      } ${escaparHtml(niveles.join(', '))}</span>`;
    horas.innerHTML = html;
    pintarBorde(partes.bordes.izq, -1, etiquetaDeDia(-1), vecina(destino.fecha, -1) < HOY);
    pintarBorde(partes.bordes.der, 1, etiquetaDeDia(1), false);
  }
  /* 'MAR 22' */
  const etiquetaDeDia = sentido => {
    const fecha = vecina(destino.fecha, sentido);
    return `${DIAS_CORTOS[diaDe(fecha)]} ${parsearFecha(fecha).getDate()}`;
  };
  /* ubica el destino y la tarjeta; dedo = dónde está el puntero (si no, encima del destino) */
  function mostrar(dedo) {
    motivo = motivoDeRechazo(clase, destino);
    pintar(partes, clase, destino, motivo);
    marcarAfuera(partes, afuera);
    const caja = horas.getBoundingClientRect(),
      [desde] = rango(),
      alto = altoDeHora(),
      top = caja.top + ((horaAMinutos(destino.hora) - desde) / 60) * alto;
    ubicar(partes.destino, { left: caja.left + 56, width: caja.width - 62, top, height: alto });
    const ancho = Math.min(250, innerWidth - 2 * ANCHO_BORDE - 40),
      x = dedo ? dedo.x - ancho / 2 : caja.left + 40;
    ubicar(partes.fantasma, {
      width: ancho,
      left: Math.max(ANCHO_BORDE + 4, Math.min(innerWidth - ancho - ANCHO_BORDE - 4, x)),
      top: Math.max(8, Math.min(innerHeight - 80, (dedo ? dedo.y : top) - 84))
    });
  }
  dibujarDia();
  mostrar();
  let inicio = null;
  return {
    mover(x, y) {
      /* hasta que no se mueve de donde apretó, la clase sigue en su hora */
      inicio = inicio || { x, y };
      if (Math.hypot(x - inicio.x, y - inicio.y) > 10 || inicio.movio) {
        inicio.movio = true;
        const caja = horas.getBoundingClientRect(),
          [desde, hasta] = rango(),
          minutos = desde + Math.round(((y - caja.top) / altoDeHora()) * 2) * 30;
        afuera = y < caja.top - MARGEN || y > caja.bottom + MARGEN;
        destino.hora = minutosAHora(Math.max(desde, Math.min(hasta - DURACION_MIN, minutos)));
      }
      mostrar({ x, y });
    },
    borde: x => (x < ANCHO_BORDE ? 'izq' : x > innerWidth - ANCHO_BORDE ? 'der' : ''),
    marcarBorde: (lado, ms) => marcar(partes.bordes, lado, ms),
    avanzar(lado) {
      const sentido = lado === 'izq' ? -1 : 1,
        fecha = vecina(destino.fecha, sentido);
      if (fecha < HOY) return;
      destino = { ...destino, fecha };
      dibujarDia();
      mostrar();
      navigator.vibrate?.(15);
    },
    soltar: ubicarlo,
    cancelar: volverAHoy,
    quedar: () => (partes.botones.hidden = false),
    cerrar: () => capa.remove()
  };
}

/* ---------- compu: sobre la grilla ---------- */
/* ¿ese punto cae en algún casillero de día y hora? (los renglones entre casilleros cuentan como adentro) */
function dentroDeLaGrilla(x, y) {
  const cajas = [...document.querySelectorAll('#main .dcol[data-ds]')].map(e => e.getBoundingClientRect());
  return (
    x >= Math.min(...cajas.map(c => c.left)) &&
    x <= Math.max(...cajas.map(c => c.right)) &&
    y >= Math.max(altoFijo(), Math.min(...cajas.map(c => c.top))) &&
    y <= Math.max(...cajas.map(c => c.bottom))
  );
}
/* arma la vista de la compu: la tarjeta que sigue al mouse, el destino y las franjas de semana */
function vistaCompu(clase, control) {
  const capa = crear('mv-capa mv-pc');
  document.body.appendChild(capa);
  let destino = { fecha: clase.fecha, hora: clase.hora },
    casillero = null,
    /* ¿el mouse se fue de la grilla? Ahí no se está eligiendo nada: soltar cancela */
    afuera = false;
  const ubicarlo = () => (afuera ? volverAHoy() : soltar(clase, destino));
  const partes = piezas(capa, clase, control, ubicarlo);
  clase.tarjeta.classList.add('levantada');
  /* ubica el destino sobre su casillero (si la semana que se ve es la suya) */
  function mostrar(puntero) {
    pintar(partes, clase, destino, motivoDeRechazo(clase, destino));
    const fila = minutosAHora(Math.floor(horaAMinutos(destino.hora) / 60) * 60);
    casillero = document.querySelector(`#main .dcol[data-ds="${destino.fecha}"][data-fila="${fila}"]`);
    marcarAfuera(partes, afuera);
    partes.destino.hidden = afuera || !casillero;
    if (casillero) {
      const caja = casillero.getBoundingClientRect(),
        media = horaAMinutos(destino.hora) % 60 ? caja.height / 2 : 0;
      ubicar(partes.destino, {
        left: caja.left + 2,
        width: caja.width - 4,
        top: caja.top + media,
        height: Math.min(68, Math.max(40, caja.height - 4))
      });
    }
    if (puntero) ubicar(partes.fantasma, { left: puntero.x + 14, top: puntero.y + 14, width: 170 });
  }
  /* las franjas "semana anterior / siguiente" en los costados del calendario */
  function ponerBordes() {
    pintarBorde(partes.bordes.izq, -1, 'Semana anterior', sumarDias(estado.lunesSemana, -2) < parsearFecha(HOY));
    pintarBorde(partes.bordes.der, 1, 'Semana siguiente', false);
    ubicarBordes(partes.bordes);
  }
  ponerBordes();
  mostrar();
  return {
    mover(x, y) {
      const debajo = document.elementsFromPoint(x, y).find(e => e.matches('#main .dcol[data-ds]'));
      afuera = !dentroDeLaGrilla(x, y);
      if (debajo && !afuera) {
        const caja = debajo.getBoundingClientRect(),
          media = y - caja.top > caja.height / 2 ? 30 : 0;
        destino = { fecha: debajo.dataset.ds, hora: minutosAHora(horaAMinutos(debajo.dataset.fila) + media) };
      }
      mostrar({ x, y });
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
      const sentido = lado === 'izq' ? -1 : 1;
      if (partes.bordes[lado].classList.contains('apagado')) return;
      estado.lunesSemana = sumarDias(estado.lunesSemana, 7 * sentido);
      let fecha = formatearFecha(sumarDias(parsearFecha(destino.fecha), 7 * sentido));
      if (fecha < HOY) fecha = HOY;
      destino = { ...destino, fecha };
      redibujar();
      ponerBordes();
      mostrar();
    },
    soltar: ubicarlo,
    cancelar: volverAHoy,
    quedar: () => (partes.botones.hidden = false),
    cerrar() {
      capa.remove();
      sacarFranjas();
      document.querySelectorAll('.levantada').forEach(e => e.classList.remove('levantada'));
    }
  };
}

/* ---------- soltar, preguntar y guardar ---------- */
/* se soltó: si no cambió nada, nada; si no se puede, lo dice; si se puede, pregunta */
function soltar(clase, destino) {
  if (destino.fecha === clase.fecha && destino.hora === clase.hora) return;
  const motivo = motivoDeRechazo(clase, destino);
  if (motivo) {
    mostrarAviso(motivo + '. La clase quedó donde estaba.');
    volverAHoy();
    return;
  }
  preguntar(clase, destino);
}
/* "¿La movés para siempre?" */
function preguntar(clase, destino) {
  const semanal = !clase.movida && mismaSemana(clase.fecha, destino.fecha),
    rechazo = semanal ? motivoDeRechazo(clase, destino, SEMANAS) : '',
    choque = avisoDeChoque(clase, destino),
    largo = parsearFecha(destino.fecha).toLocaleDateString('es-AR', { day: 'numeric', month: 'long' }),
    nombreDia = DIAS_LARGOS[diaDe(destino.fecha)].toLowerCase(),
    plural = nombreDia.endsWith('s') ? nombreDia : nombreDia + 's';
  const opcion = (accion, titulo, texto, apagada) =>
    `<button type="button" class="ghost mv-op" data-mv="${accion}"${apagada ? ' disabled' : ''}><b>${titulo}</b><span>${
      escaparHtml(texto)
    }</span></button>`;
  const dialogo = crear('mv-pregunta vidrio', '', 'dialog');
  dialogo.setAttribute('aria-labelledby', 'mvT');
  dialogo.innerHTML = `<h2 id="mvT">${semanal ? '¿La movés para siempre?' : '¿Movemos la clase?'}</h2><p>${escaparHtml(
    `${clase.nombre} pasa del ${diaYNumero(clase.fecha)} a las ${clase.hora} al ${diaYNumero(destino.fecha)} a las ${
      destino.hora
    }.`
  )}</p>${choque ? `<p class="mv-aviso">${icono('alerta', 16)}${escaparHtml(choque)}</p>` : ''}${opcion(
    'solo',
    'Solo esta fecha',
    `El ${nombreDia} ${largo}.${clase.movida ? '' : ' Después sigue como siempre.'}`
  )}${
    semanal
      ? opcion('siempre', 'De acá en adelante', rechazo || `Todos los ${plural} desde el ${largo}.`, !!rechazo)
      : ''
  }<button type="button" class="txt" data-mv="volver">Volver</button>`;
  dialogo.addEventListener('click', e => {
    const boton = e.target.closest('[data-mv]');
    if (!boton && e.target !== dialogo) return;
    dialogo.close();
    if (boton?.dataset.mv === 'solo') guardar(clase, destino, false);
    if (boton?.dataset.mv === 'siempre') guardar(clase, destino, true);
    if (!boton || boton.dataset.mv === 'volver') volverAHoy();
  });
  dialogo.addEventListener('cancel', volverAHoy);
  dialogo.addEventListener('close', () => dialogo.remove());
  document.body.appendChild(dialogo);
  dialogo.showModal();
}
/* guarda el cambio (con "Deshacer") */
function guardar(clase, destino, siempre) {
  const antes = copiaProfunda(estado.agendas),
    agendas = copiaProfunda(estado.agendas),
    datos = {
      agendas,
      instructor: clase.idInstructor,
      idClase: clase.idClase,
      hora: destino.hora,
      idNuevo: crearId('c')
    },
    resultado = siempre
      ? cambiarHorarioDesde({ ...datos, fecha: destino.fecha })
      : moverSoloEstaFecha({ ...datos, fecha: clase.fecha, fechaNueva: destino.fecha }),
    cambiadas = new Set([clase.idInstructor, ...reapuntarRecuperaciones(agendas, resultado.origenes)]);
  if (estado.rol !== 'admin' && [...cambiadas].some(id => id !== estado.miIdInstructor)) {
    mostrarAviso('Una falta de este turno ya se recuperó con otro instructor. Pedile al Editor que lo mueva.');
    return;
  }
  guardarConDeshacer(
    antes,
    agendas,
    cambiadas,
    resultado.deshecha
      ? 'La clase volvió a su horario'
      : `Clase movida al ${diaYNumero(destino.fecha)} a las ${destino.hora}`
  ).catch(() => {});
}

/* una sola vez, desde index.html: recibe la función que redibuja la pantalla */
export function iniciarMover(dibujar) {
  redibujar = dibujar;
  iniciarArrastre({
    puede,
    levantar: (clase, control) => (esCelular() ? vistaCelular(clase, control) : vistaCompu(clase, control))
  });
}
