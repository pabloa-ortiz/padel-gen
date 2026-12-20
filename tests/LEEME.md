# Regresión rápida de Padel Gen

Un solo script (`regresion.js`) y un solo simulador de Firebase (`mock-reg.js`) que revisan lo esencial de la 1.1.0 y de los cambios 1 a 7 de la 1.2.0.

## Cómo se usa
Hace falta Node y Playwright (`npm i playwright`, `npx playwright install chromium`). Con Playwright instalado en global: `NODE_PATH=$(npm root -g) node regresion.js …`.

    node regresion.js <carpeta-con-index.html> [carpeta-para-capturas] [--huella-guardar a.json] [--huella-comparar a.json]

- La carpeta es donde está el `index.html` a probar (no hace falta `config.js`: el script lo simula). No hay rutas fijas.
- Pasadas: Editor, Instructor, Editor⇄Instructor (con cambio de modo) y Alumno, en compu (1280 px), celular (375 px) y compu con "reducir movimiento".
- Cada chequeo imprime `OK` o `FAIL` con el dato que falló. Al final: `N/M OK`. Sale con código 1 si algo falla. Tarda 1 a 2 minutos.
- El reloj se fija en miércoles 2-12-2026; el jueves 3 tiene los casos de prueba (carrusel, nivel dispar, falta, cancelada, vacía).

## Archivos separados (.js, .css) y versión
- El script sirve cada archivo de la carpeta con su tipo correcto (`.js` → text/javascript, `.css` → text/css, `.json`, `.html`…), así que sirve también cuando `index.html` use módulos en `js/` y `css/`.
- La versión se lee de `index.html` (`APP_VERSION='…'`) o, si no está ahí, de `js/version.js`.
- Si un pase se rompe (algo no aparece, tarda más de 4 s), el script informa `FAIL … pase completo` y sigue con los demás: no se cuelga. Probado contra la 1.1.0: 18 FAIL, sale con código 1.

## Huella de escrituras
La huella es la lista de lo que la app guardó en Firebase (operación + ruta + datos) durante la prueba. Sirve para comprobar que, después de mover código, la app guarda exactamente lo mismo.
- El simulador (`mock-reg.js`) anota cada `set` / `update` / `delete` de `writeBatch`.
- Un pase extra ("escrituras", Editor en compu) hace las acciones que guardan: alumno nuevo, política de cancelación, datos de la academia, colores, instructor nuevo, guardar una clase y cancelar una clase rápida (12 escrituras). Usa los `data-a` e ids de `index.html`: si una etapa los renombra, ese pase avisa FAIL.
- `--huella-guardar a.json` guarda la huella. `--huella-comparar a.json` la compara: OK si es igual, y un FAIL por cada escritura distinta (más uno por la cantidad y uno final).
- La base de la 1.2.0 está en `huella-1.2.0.json`. Salió idéntica en 3 corridas seguidas.
- Para que sea comparable, el script fija `Math.random` (los ids nuevos salen siempre iguales) y el reloj. Además normaliza cualquier texto con fecha y hora actual (ISO con hora) como `<fecha-hora>`; en la 1.2.0 no hay ninguno.
- Si un cambio de código **debe** cambiar lo que se guarda (no debería en la reestructura), se vuelve a generar la huella y se avisa a Pablo.

## Chequeos de estilos (etapa 1)
Cada pase de Editor e Instructor comprueba que los estilos llegaron: fondo `rgb(24, 24, 24)`, variable `--lime` = `#bdf500`, más de 300 reglas CSS cargadas y, si `index.html` enlaza `css/estilos.css`, que esa hoja haya cargado. Si falta el archivo CSS o el enlace está mal, da FAIL (probado: sin `css/estilos.css` da 9 FAIL). Con la etapa 1 la regresión da 241 chequeos OK.

## Chequeos de util.js y version.js (etapa 2)
Cada pase de Editor e Instructor hace dos chequeos más: si `index.html` importa `js/util.js` y `js/version.js`, los carga desde el navegador y comprueba que las fechas y los textos dan lo mismo que antes (`ymd`, `pd`, `esc`, `norm`, `fmtLong`, `monday`, `wd`, `pl`) y que el pie de la app muestra `APP_VERSION` y coincide con la primera entrada de `NOVEDADES`. Si el archivo falta o una función cambia, da FAIL (probado: rompiendo `ymd` dan FAIL los chequeos E2 de todos los pases). Con la etapa 2 la regresión da 259 chequeos OK.

## Chequeos de reglas.js y estado.js (etapa 3)
- **Pruebas rápidas sin navegador:** `npm run test:reglas` (o `node --no-warnings tests/reglas.test.mjs`). Cargan `js/reglas.js` y `js/estado.js` directo en Node y comprueban 67 casos: nivel del turno (damas +1, tope 9, redondeo, escala damas), dispersión, objetivo, cupo, horarios cada 30 min, franjas, permisos, plazo de cancelación (17:00 del día anterior, 50 % y 100 % en el texto de la política, `h24`, `0`), ocurrencias (`occ`, vista staff y vista alumno), filtros y ocupación de canchas (incluye las 9 fechas que controla el bloqueo: esa y 8 semanas más). Salen con código 1 si algo falla. No hace falta Playwright.
- **En la regresión:** cada pase de Editor e Instructor hace dos chequeos más: si `index.html` importa `js/reglas.js` y `js/estado.js`, carga `reglas.js` desde el navegador y comprueba horarios, franjas, cupo, textos y que `occ('2026-12-03')` lee el estado compartido (clases del jueves 3, canceladas, canchas). Probado: cambiando `DUR=60` por `30` dan FAIL los chequeos E3 de todos los pases. Con la etapa 3 la regresión da 277 chequeos OK (con `--huella-comparar`, 277; sin él, 275).

## Chequeos de firebase.js (etapa 4)
- **En la regresión:** cada pase de Editor e Instructor hace dos chequeos más: (1) que el SDK de Firebase (`gstatic.com/firebasejs`) NO aparezca en `index.html` y que `js/firebase.js` exporte `commit`, `ref`, `suscribir`, `toPublic`, `agendaOps`, `aluOps`, `saveAgenda`, `guardarConfig`, `conectar`, `ingresar` y `salir`; (2) que `toPublic` no deje pasar nombres libres ni notas (cuenta 2 alumnos, deja solo 1 id) y que `commit` sin conexión avise "La app no está conectada a la base de datos" y falle. Con la etapa 4 la regresión da **295 chequeos OK** (con o sin `--huella-comparar`).
- **Huella:** idéntica a `huella-1.2.0.json` (12 escrituras). Probado: cambiando en `aluOps` el campo `telefono` por `telef0no` la comparación da FAIL; poniendo un `import` del SDK en `index.html` da FAIL el chequeo 1.
- **Capturas:** las 21 son iguales byte a byte a las de la etapa 3 (una captura, `pc-reducir-mov-Alumno-mis`, salió distinta en una corrida suelta por una animación; repetida, igual).

## Chequeos de las vistas Disponibles y Alumnos (etapa 5b)
- **En la regresión:** cada pase de Editor e Instructor hace dos chequeos más (E5b): (1) si `index.html` importa `js/vistas/disponibles.js` y `js/vistas/alumnos.js`, que ambos se sirvan como JavaScript, exporten su función de dibujo (`dibujarDisponibles`, `dibujarAlumnos`, `dayText`, `openCpd`, `copyDisp`, `fillAlu`, `aluVerCard`, `compQueue`, `migrar`; y `filters`, `insts`, `resolver`, `waAlu` en `js/comunes.js`) y que `index.html` ya no defina esas funciones; (2) que `dispItems` ordene por hora, `dayText` arme el texto de WhatsApp del jueves 3, y `incompleto`, `aluCount` y `resolver` anden. Con la etapa 5b la regresión da **331 chequeos OK** (con `--huella-comparar`).
- **Probado que fallan:** cambiando el orden de `dispItems` da FAIL el chequeo 2 en los 9 pases; quitando el `export` de `compQueue`, o volviendo a definir `dayText` en `index.html`, la app deja de cargar y dan FAIL decenas de chequeos.
- **Huella y capturas:** huella idéntica a `huella-1.2.0.json` (12 escrituras) y las 21 capturas iguales byte a byte a las de `main`.

## Chequeos de la vista Ajustes (etapa 5c)
- **En la regresión:** cada pase de Editor e Instructor hace dos chequeos más (E5c): (1) si `index.html` importa `js/vistas/ajustes.js`, que se sirva como JavaScript, exporte `dibujarAjustes`, `sedeRow`, `emailOf`, `keepPf`, `openPf`, `renderInstCard`, `exportar` e `importar` y que `index.html` ya no defina esas funciones; (2) que `emailOf` devuelva el correo de un instructor (y vacío si no existe) y que `sedeRow` arme la fila de una sede con su id y su nombre. Con la etapa 5c la regresión da **349 chequeos OK** (con `--huella-comparar`).
- **Probado que fallan:** cambiando `emailOf` para que devuelva siempre otro texto dan FAIL el chequeo 2 en los 9 pases; quitando el `export` de `exportar` la app deja de cargar.
- **Huella y capturas:** huella idéntica a `huella-1.2.0.json` (12 escrituras) y las 21 capturas iguales byte a byte a las de `main`.
- **Escrituras que la huella oficial no cubre:** "Importar y reemplazar", "Guardar sedes", "Guardar cambios" de un instructor y "Eliminar instructor" se probaron aparte (Editor en compu, Firebase simulado) comparando `main` y la rama: 14 escrituras, idénticas.

## Chequeos del diálogo de Clase (etapa 5e)
- **En la regresión:** cada pase de Editor e Instructor (en compu, celular y "reducir movimiento") hace dos chequeos más (E5e): (1) si `index.html` importa `js/dialogo-clase.js`, que se sirva como JavaScript, exporte `openClase`, `closeDlg`, `iniciarDialogoClase`, `dialogoContiene`, `aluIdOf`, `aluByName`, `esNuevo`, `parecidos` y `repOptions`, y que `index.html` ya no defina esas funciones ni `drawDlg`, `saveDlg`, `readDlg`, `removeClase`…; (2) que `openClase` abra el turno del jueves 3 a las 18:00 con "Editar clase", sus dos alumnos, 4 lugares y 2 botones Falta; que Falta marque la ausencia y muestre el campo de reemplazo (y que al volver a tocarlo desaparezca); que cerrar un lugar baje el cupo a 3; que `closeDlg` cierre; que "Nueva clase" no tenga botón de baja y tenga cupo 4; y que `aluIdOf`, `esNuevo`, `parecidos` y `repOptions` anden. Con la etapa 5e la regresión da **385 chequeos OK** (con `--huella-comparar`).
- **Probado que fallan:** rompiendo `parecidos` dan FAIL los 9 chequeos E5e de la parte 2; volviendo a definir `drawDlg` en `index.html` dan FAIL los de la parte 1.
- **Huella y capturas:** huella idéntica a `huella-1.2.0.json` (12 escrituras) y las 21 capturas iguales a las de `main`.
- **Escrituras que la huella oficial no cubre:** se probaron aparte (Editor e Instructor, compu, Firebase simulado) comparando `main` y la rama: falta con reemplazo, falta sin reemplazo, cancelar solo una fecha, cerrar un lugar y cambiar notas, esporádico nuevo, ficha nueva de alumno ("Guardar igual"), dar de baja desde una fecha, eliminar turno (dos toques), bloqueo por canchas, turno nuevo y mover un turno a otro instructor: mismas escrituras y mismos avisos, byte a byte.

## Regla de trabajo
1. En cada hilo de código: se escriben pruebas detalladas del cambio nuevo (como `t7.js`) y se corre `regresion.js`. No se vuelven a correr los `t2` a `t7` de los cambios anteriores.
2. Al terminar el cambio, se le suman uno o dos chequeos cortos a `regresion.js`.
3. Al cerrar una versión: se corre `regresion.js` más la tanda completa (todos los `t*.js` detallados).

## Cómo sumar un chequeo
Los chequeos están en tres funciones: `staff()` (Editor e Instructor), `modoInst()` (cambio de rol) y `alumno()`. Se agrega una línea con este formato:

    ok(`${tag} C8 qué se comprueba`, condición, dato_si_falla);

`tag` ya dice el dispositivo y el rol. Para algo que ve solo un rol, envolverlo en `if(rol==='Editor')`. Si el cambio necesita datos nuevos, agregarlos en `mock-reg.js` (copia del mock 7 + una clase de nivel dispar el jueves 13:00); ojo que cambian los conteos de otros chequeos.

## Notas
- En celular la grilla muestra un día: el script toca el jueves antes de buscar tarjetas.
- El `ERR_FAILED` de las fuentes de Google se ignora (el simulador no tiene internet).
- Para que el script pruebe la versión que se sube, el chequeo de Novedades exige que el primer bloque sea `APP_VERSION`.

## Chequeos de las vistas iniciales (etapa 5a)
- **En la regresión:** cada pase de Editor e Instructor hace dos chequeos más (E5a): (1) que `js/vistas/bienvenida.js`, `mis-horarios.js` y `perfil.js` exporten `dibujarBienvenida` / `dibujarMisHorarios` / `dibujarPerfil` (más `abrirBienvenida`, `iniciarBienvenida` y las piezas `toast` y `pageH` de `js/comunes.js`) y que `index.html` ya no defina `renderMis`, `renderPerfil`, `drawWel`, `fillWr` ni `openWel`; (2) que `pageH` arme el título y `TODAY` sea una fecha `AAAA-MM-DD`. Con la etapa 5a la regresión da **313 chequeos OK** (con `--huella-comparar`; la huella sigue idéntica a `huella-1.2.0.json` y las 21 capturas salen iguales byte a byte a las de la etapa 4).

## Chequeos de la vista Semana y los efectos (etapa 5d)
- **En la regresión:** cada pase de Editor e Instructor (en compu, celular y "reducir movimiento") hace dos chequeos más (E5d): (1) si `index.html` importa `js/vistas/semana.js` y `js/efectos.js`, que se sirvan como JavaScript, exporten sus funciones (`dibujarSemana`, `openCx`, `closeCx`, `cancelRapida`, `openDet`, `iniciarSemana`, `carMove`, `mqStart`, `mqStop`, `swipeConsumido`, `iniciarEfectos`) y que `index.html` ya no las defina; (2) que `dibujarSemana()` redibuje la misma grilla (mismo texto, mismas tarjetas), que `carMove` mueva un carrusel de prueba (tarjeta visible, contador 2/3, etiqueta "2 de 3", memoria en `S.car`, vuelta 3/3, y cierre el cartelito de cancelar), que `openDet` abra el detalle con sus renglones y que la cruz lo cierre, y que `mqStart` no ponga `.run` con "reducir movimiento" o sin mouse. La cancelación rápida ya estaba en la huella (pase "escrituras"). Con la etapa 5d la regresión da **367 chequeos OK** (con `--huella-comparar`). Probado que fallan: rompiendo `carMove` o el cierre del detalle dan FAIL los chequeos E5d.

## Corrección de los chequeos "index.html ya no define estas funciones" (5b, 5c, 5d)
Esos tres chequeos armaban la expresión con `'\b'` dentro de un texto de JavaScript, que es el carácter "retroceso" y no el límite de palabra, así que nunca detectaban nada. Ahora usan `'\b'`. Con el código actual pasan igual (385 chequeos OK, sin cambios en el conteo). Probado: definiendo en `index.html` `renderDisp`, `instCard` y `chip` dan FAIL los chequeos de 5b, 5c y 5d en los 9 pases (27 FAIL).

## Chequeos de nombres claros (etapa 6b)
- **Desde la 6b, los módulos base tienen nombres nuevos** (`js/util.js`, `estado.js`, `reglas.js`, `comunes.js`, `firebase.js`, `efectos.js`): por ejemplo `S` → `estado`, `ymd` → `formatearFecha`, `occ` → `clasesDelDia`, `commit` → `guardarLote`. Las secciones de arriba (etapas 2 a 5e) nombran las funciones como se llamaban entonces; la tabla vieja → nueva está en `notas/ARQUITECTURA.md` (sección "Etapa 6a"). `tests/reglas.test.mjs` y `tests/regresion.js` ya usan los nombres nuevos.
- **En la regresión:** dos chequeos más (E6b): (1) en cada pase de Editor e Instructor (compu, celular y "reducir movimiento"), que los módulos base exporten los nombres nuevos, que `cancha()` (reglas) y `sortK` (comunes) ya no existan, que `S`/`LS` ya no se exporten y que `estado` sea un objeto; (2) una sola vez, en Node, que ninguno de los nombres viejos (palabra entera, sin contar propiedades `.x`, textos entre comillas ni ids `#x`) quede en `index.html` ni en `js/`. Con la etapa 6b la regresión da **395 chequeos OK** (con `--huella-comparar`).
- **Probado que fallan:** dejando `const occ = 1;` en `js/efectos.js` falla el chequeo (2) (y dice en qué archivo y línea); volviendo a exportar `cancha` en `js/reglas.js` fallan los 9 chequeos (1).
- **Huella y capturas:** huella idéntica a `huella-1.2.0.json` (12 escrituras) y las 21 capturas iguales byte a byte a las de `main` (generadas antes del cambio).

## Chequeos de nombres claros en las vistas y el diálogo (etapa 6c)
- **Desde la 6c, `index.html`, las vistas (`js/vistas/*.js`) y el diálogo (`js/dialogo-clase.js`) tienen nombres nuevos**: por ejemplo `openClase` → `abrirClase`, `dispItems` → `lugaresDisponibles`, `dayText` → `textoDelDia`, `emailOf` → `correoDeInstructor`, `aluVerCard` → `dibujarFichaAlumno`, `closeCx` → `cerrarCancelacionRapida`, `render` → `dibujar`. Las secciones de arriba (etapas 5a a 5e) nombran las funciones como se llamaban entonces; la tabla vieja → nueva está en `notas/ARQUITECTURA.md` (sección "Etapa 6a"). `aluIdOf` y `aluByName` quedaron en una sola función, `idAlumnoPorNombre`.
- **En la regresión:** dos chequeos más (E6c): (1) en cada pase de Editor e Instructor (compu, celular y "reducir movimiento"), que las vistas y el diálogo exporten los nombres nuevos, que ya no exporten los viejos y que `idAlumnoPorNombre` devuelva `a-1` para "ana gómez", y nada para un nombre que no existe o vacío; (2) una sola vez, en Node, que ningún nombre viejo quede en `index.html` ni en `js/` (palabra entera; sin contar comentarios, propiedades `.x`, textos entre comillas ni ids `#x`). Con la etapa 6c la regresión da **405 chequeos OK** (con `--huella-comparar`).
- **En la regresión (E6d):** cuatro chequeos más: (1) ninguna línea de `js/` ni de `index.html` pasa de 120 caracteres (salvo el ícono embebido), (2) cada archivo de `js/` abre con un comentario, (3) cada función de nivel superior tiene una línea de comentario arriba, (4) ninguna variable local `const`/`let` se llama con una letra suelta ni `ds`, `iid`, `cid`, `sid`. Contra la 6c fallan (1), (3) y (4).
- **Probado que fallan:** agregando `const dayText = 1;` al final de `js/vistas/semana.js` falla el chequeo (2) y dice en qué archivo y línea; cambiando el nombre de `abrirClase` en `js/dialogo-clase.js` la app deja de cargar y fallan 127 chequeos.
- **Huella y capturas:** huella idéntica a `huella-1.2.0.json` (12 escrituras) y las 21 capturas iguales byte a byte a las de antes del cambio.
- **Escrituras que la huella oficial no cubre:** se probaron aparte, antes y después del cambio (Firebase simulado, compu): 32 acciones (diálogo de Clase como Editor e Instructor: falta con y sin reemplazo, cancelar una fecha, cerrar un lugar y notas, esporádico, ficha nueva con "Guardar igual", baja desde una fecha, eliminar turno, bloqueo por canchas, turno nuevo, mover a otro instructor, cancelación rápida con Deshacer; Ajustes: academia, cancelaciones, sedes, colores, instructor nuevo / editar / copiar franjas / eliminar, importar respaldo; Alumnos: nuevo, editar, eliminar con y sin clases, completar datos, saltear y salir, abrir una clase desde la ficha). Mismas 66 escrituras, mismos avisos y mismos mensajes, byte a byte.

## Chequeos de campos con nombre claro (etapa 6e)
- **Desde la 6e, los campos de `estado`, de lo que devuelve `clasesDelDia` y de `dialogoActual` tienen nombres nuevos** (`estado.ag` → `estado.agendas`, `ocurrencia.fij` → `ocurrencia.fijos`, `dialogoActual.cancD` → `dialogoActual.canceladaEsaFecha`…). La tabla completa está en `notas/ARQUITECTURA.md` §18.
- **En la regresión (E6e):** dos chequeos más: (1) recorre `index.html`, `js/` y `tests/reglas.test.mjs` (sin comentarios ni textos entre comillas) y falla si encuentra un campo viejo como propiedad (`estado.cfg`, `ocurrencia.canc`, `dialogoActual.slots`, `datos.iid`, `isAdm`…) y dice archivo y línea; (2) en cada pase del Editor, el Instructor y el Editor tras volver, comprueba en el navegador que `estado`, `estado.filtros` y la ocurrencia tienen exactamente los campos nuevos (`cancelacionRapida` y `completar` se crean al usarse y se aceptan de más).
- **Probado que fallan:** agregando `const x = ocurrencia.canc; const y = estado.cfg;` al final de `js/vistas/perfil.js` falla el chequeo (1) y dice la línea.
- **Huella y capturas:** hay que pasar el archivo: `node tests/regresion.js . <carpeta-capturas> --huella-comparar tests/huella-1.2.0.json` (sin el archivo la comparación no se hace). Huella idéntica (12 escrituras) y las 21 capturas iguales byte a byte a las de antes del cambio.
- **Escrituras que la huella oficial no cubre:** una tanda aparte de 31 pasos (diálogo de Clase con falta, reemplazo, cancelar una fecha, cerrar un lugar, estrella, baja, nuevo turno, ficha nueva, mover de instructor, cancelación rápida con Deshacer; Disponibles y Semana con filtros; Alumnos; Ajustes; Instructor y Alumno): 22 escrituras y textos idénticos antes y después.


## Tipo de falta (1.4.0 · C1)
- **Sin navegador:** `tests/reglas.test.mjs` suma 16 chequeos (83 en total): `tipoDeFaltaPorDefecto` con la hora pasada a mano y las reglas `d17`, `h24` y `0` en los tres tramos (antes del plazo, entre el plazo y el inicio, desde el inicio), clase a las 18:30, clase ya pasada; `tipoDeFalta` (con aviso, sin aviso = a tiempo, no ausente = null) y `aviso` en `clasesDelDia` (agenda privada y pública).
- **En la regresión:** un chequeo más por pase de Editor e Instructor (C1). Además, el chequeo E6e de campos de la ocurrencia ahora espera `aviso`, y los de Novedades aceptan un primer bloque "sin publicar".
- **Script aparte** `tests/tipo-falta.js` (`NODE_PATH=$(npm root -g) node tipo-falta.js ..`, usa `mock-reg.js`): marcar Falta (sugerencia + motivo + etiqueta), cambiar el tipo, guardar y reabrir, falta vieja = A tiempo, "A tiempo" no escribe nada, desmarcar borra la clave, cancelar la fecha y reactivarla conserva el aviso, `publico/` sin aviso, rol Editor e Instructor, y la sugerencia según la hora (antes del plazo / tarde / clase empezada). 34 chequeos.
