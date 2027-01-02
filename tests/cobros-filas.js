/* Ayudante de las pruebas de Cobros. La tabla "Todos los alumnos" se sacó de la pantalla (30-12-2026), pero los números de
   cada alumno siguen saliendo del mismo cálculo (js/cobros.js). Acá se arma, con ese cálculo, la misma fila que mostraba
   la tabla, y se marca o se abre un alumno con las funciones de la app (desde 2.2.0, la cuenta es un modal y nada se guarda hasta
   "Guardar cambios"). Lo usan cobros.js, deudores.js y
   deudas-clase.js.
   Columnas: 0 Alumno, 1 Adeuda, 2 Cuota, 3 Clases sueltas, 4 Faltas, 5 Total del mes, 6 Debe hasta hoy, 7 Deuda anterior */
const filasConClave = p =>
  p.evaluate(async () => {
    const v = '?v=2.3.0',
      cobros = await import('/js/vistas/cobros.js' + v),
      { formatearPrecio } = await import('/js/util.js' + v),
      { nombreDeInstructor } = await import('/js/comunes.js' + v),
      varios = cobros.instructoresVisibles().length > 1;
    return cobros
      .filasSinFiltrar()
      .map(fila => ({
        clave: cobros.claveDeFila(fila),
        marcada: !!fila.adeuda,
        deudor: cobros.tieneDeuda(fila),
        total: fila.total,
        aLaFecha: fila.aLaFecha,
        celdas: [
          cobros.nombreDeFila(fila) +
            (fila.esMiembro ? ' M' : '') +
            (cobros.tieneDeuda(fila) ? ' Adeuda' : '') +
            (varios ? ' ' + nombreDeInstructor(fila.idInstructor) : ''),
          !fila.adeuda && fila.clasesAdeudadas ? fila.clasesAdeudadas + (fila.clasesAdeudadas === 1 ? ' clase' : ' clases') : '',
          fila.pasoAPorClase
            ? 'Por clase desde el ' + +fila.pasoAPorClase.slice(8)
            : fila.cuota
              ? formatearPrecio(fila.cuota.total) + (fila.cuota.estimada ? ' est.' : '')
              : '—',
          formatearPrecio(fila.clasesSueltas),
          formatearPrecio(fila.faltas),
          formatearPrecio(fila.total),
          formatearPrecio(fila.aLaFecha),
          fila.deudaAnterior > 0 ? formatearPrecio(fila.deudaAnterior) : ''
        ]
      }))
      .sort((a, b) => a.celdas[0].localeCompare(b.celdas[0]));
  });
const filas = async p => (await filasConClave(p)).map(fila => fila.celdas);
/* la primera fila cuyo nombre coincide (texto o expresión regular) */
const filaDe = async (p, texto) => {
  const fila = (await filasConClave(p)).find(f => (texto instanceof RegExp ? texto.test(f.celdas[0]) : f.celdas[0].includes(texto)));
  if (!fila) throw new Error('no hay fila para ' + texto);
  return fila;
};
/* los nombres de las tarjetas de la lista de Alumnos (con el filtro "Deben", los que deben) */
const deudores = p => p.locator('#cobLista .ctar .ctar-n').allTextContents();
/* marca o desmarca el mes entero */
const tocar = async (p, texto) => {
  const { clave } = await filaDe(p, texto);
  if (await p.locator('#cobm[open]').count()) await cerrarDetalle(p);
  await p.evaluate(async c => (await import('/js/vistas/cobros.js?v=2.3.0')).alternarAdeuda(c), clave);
  await p.waitForTimeout(350);
};
/* despliega "Ver todas las clases" si está cerrado */
const verTodas = async p => {
  const boton = p.locator('#cobm [data-mc=todas][aria-expanded=false]');
  if (await boton.count()) await boton.click();
  await p.waitForTimeout(350);
};
/* abre la cuenta (2.2.0: un modal por alumno, con un bloque por instructor) y despliega todo */
const abrirDetalle = async (p, texto) => {
  const { clave } = await filaDe(p, texto);
  if (await p.locator('#cobm[open]').count()) await cerrarDetalle(p);
  await p.evaluate(async c => (await import('/js/vistas/cobros.js?v=2.3.0')).verCobro(c.split('|')[1]), clave);
  await p.waitForTimeout(300);
  await verTodas(p);
};
/* cierra la cuenta sin guardar (si pregunta, descarta) */
const cerrarDetalle = async p => {
  await p.locator('#cobm [data-mc=cerrar]').click();
  const descartar = p.locator('#cobm .salida button', { hasText: 'Descartar' });
  if (await descartar.count()) await descartar.click();
  await p.waitForTimeout(250);
};
/* "Guardar cambios" (cierra la ventana) */
const guardarDetalle = async p => {
  await p.locator('#cobm [data-mc=guardar]').click();
  await p.waitForTimeout(350);
};
const detalle = async p => (await p.locator('#cobm').innerText()).replace(/\s+/g, ' ');
/* total del mes, hasta hoy, cantidad de alumnos (del cálculo) y "Lo que deben" (de la pantalla) */
const tarjetas = async p => {
  const lista = await filasConClave(p),
    plata = n => '$' + String(Math.round(n)).replace(/\B(?=(\d{3})+$)/g, '.'),
    suma = campo => plata(lista.reduce((s, f) => s + f[campo], 0)),
    texto = async id => (await p.locator(id).textContent()).replace(/\s+/g, ' ').trim(),
    cuantos = +((await texto('#cobDebN')).match(/^(\d+) alumno/) || [0, 0])[1];
  return [
    suma('total') + ' Total del mes',
    suma('aLaFecha') + ' Hasta hoy',
    lista.length + ' alumnos',
    `${await texto('#cobDeb')} ${cuantos} ${cuantos === 1 ? 'alumno adeuda' : 'alumnos adeudan'}`
  ];
};
module.exports = { filas, filaDe, deudores, tocar, abrirDetalle, tarjetas, verTodas, cerrarDetalle, guardarDetalle, detalle };
