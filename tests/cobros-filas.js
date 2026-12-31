/* Ayudante de las pruebas de Cobros. La tabla "Todos los alumnos" se sacó de la pantalla (30-12-2026), pero los números de
   cada alumno siguen saliendo del mismo cálculo (js/cobros.js). Acá se arma, con ese cálculo, la misma fila que mostraba
   la tabla, y se marca o se abre un alumno con las funciones de la app. Lo usan cobros.js, deudores.js y
   deudas-clase.js.
   Columnas: 0 Alumno, 1 Adeuda, 2 Cuota, 3 Clases sueltas, 4 Faltas, 5 Total del mes, 6 Debe hasta hoy, 7 Deuda anterior */
const filasConClave = p =>
  p.evaluate(async () => {
    const v = '?v=2.1.1',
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
/* los nombres de las tarjetas de deudores que se ven en la pantalla */
const deudores = p => p.locator('#cobDeudores .cob-deudor-n b').allTextContents();
/* marca o desmarca el mes entero */
const tocar = async (p, texto) => {
  const { clave } = await filaDe(p, texto);
  await p.evaluate(async c => (await import('/js/vistas/cobros.js?v=2.1.1')).alternarAdeuda(c), clave);
  await p.waitForTimeout(350);
};
/* abre el detalle: tocando su tarjeta si debe, o como lo abre su ficha si no debe */
const abrirDetalle = async (p, texto) => {
  const { clave } = await filaDe(p, texto),
    tarjeta = p.locator(`#cobDeudores [data-a=cobVer][data-k="${clave}"]`);
  if (await tarjeta.count()) await tarjeta.click();
  else await p.evaluate(async c => (await import('/js/vistas/cobros.js?v=2.1.1')).verCobro(c), clave);
  await p.waitForTimeout(250);
};
/* total del mes, hasta hoy, cantidad de alumnos (del cálculo) y "Lo que deben" (de la pantalla) */
const tarjetas = async p => {
  const lista = await filasConClave(p),
    plata = n => '$' + String(Math.round(n)).replace(/\B(?=(\d{3})+$)/g, '.'),
    suma = campo => plata(lista.reduce((s, f) => s + f[campo], 0)),
    texto = async id => (await p.locator(id).innerText()).replace(/\s+/g, ' ').trim(),
    cuantos = +((await texto('#cobDebN')).match(/^(\d+) alumno/) || [0, 0])[1];
  return [
    suma('total') + ' Total del mes',
    suma('aLaFecha') + ' Hasta hoy',
    lista.length + ' alumnos',
    `${await texto('#cobDeb')} ${cuantos} ${cuantos === 1 ? 'alumno adeuda' : 'alumnos adeudan'}`
  ];
};
module.exports = { filas, filaDe, deudores, tocar, abrirDetalle, tarjetas };
