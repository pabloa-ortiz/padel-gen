# Padel Gen

Agenda de clases de pádel: turnos, sedes, canchas y lugares disponibles.

**Versión actual: 1.3.0**

## Notas de versión

### Sin publicar (1.4.0)

**Agregado**
- Tipo de falta: al marcar "Falta" a un alumno fijo en el diálogo de la clase, ahora se elige si avisó **a tiempo**, **tarde (50%)** o **sin aviso (100%)**. Viene sugerido según la hora en que se marca (antes del plazo de cancelación = a tiempo; después del plazo y antes de que empiece la clase = tarde; con la clase empezada o ya pasada = sin aviso) y se puede cambiar. Al marcar se explica por qué se sugiere ese tipo. Junto al nombre tachado queda la etiqueta "Tarde 50%" o "Sin aviso 100%". Las faltas ya cargadas se ven como "A tiempo". Solo se ve en el diálogo de la clase (grilla, Mis horarios y Alumnos no cambian). Por ahora no hay cobros: es solo el registro. Los alumnos esporádicos y los reemplazos que faltan quedan para más adelante.
- Precios (solo el Editor, en **Ajustes → Precios**, debajo de Sedes): se carga el precio **por persona** según cuántos alumnos van a la clase (1, 2, 3 o 4) y la app lo multiplica (por ejemplo 1 persona $25 · 2 personas $15 × 2 = $30 · 3 personas $13 × 3 = $39). Los precios dependen de la **sede** y del **tramo horario** (una clase pertenece al tramo donde empieza; los tramos de una sede no se pueden superponer), son iguales para todos los instructores y **cambian solo por mes**: se elige "Lista para: [mes]" (el actual y los 12 siguientes); si un mes no tiene lista propia se ve la que rige y, al guardar, se crea una nueva desde ese mes. Bajo cada fila se ve "Total clase: $25 · $30 · $39 · $48". Cambiar los precios del mes en curso pide un segundo toque ("¿Seguro? …"). Abajo se cargan los descuentos de la membresía (por defecto 10 / 15 / 20 %) y el historial de listas ("desde dic 2026 · desde mar 2027 (programada)").
- Membresía mensual (Editor e instructores, en **Alumnos**): el formulario del alumno tiene un bloque "Pago" (Por clase / Membresía, con "Desde": un **selector de mes**, no de fecha). Se puede empezar en el mes en curso **hasta el día 10**; pasado el 10 se ofrece recién el mes siguiente (y hasta 12 meses más). Se guarda el día 1 del mes elegido. Una vez activa, la membresía sigue mes a mes hasta que alguien la desactive a mano. Al pasar a "Por clase" **sigue hasta fin de mes** (la app avisa "Sigue con membresía hasta dic 2026; desde ene 2027 paga por clase.") y se puede reactivar ese mismo mes. Cada alta y baja queda como un período en el historial del alumno. En la ficha se ve "Membresía desde dic 2026 · 2 turnos fijos por semana → 15 %" (el descuento sale de los turnos fijos con todos los instructores; los esporádicos no cuentan) o "Paga por clase", más "Historial: nov 2026 – nov 2026". En la tabla, una "M" lima junto al nombre marca a quien tiene membresía vigente, y hay un filtro "Pago: Todos / Membresía / Por clase". "Completar datos" no pide la forma de pago.
- Los alumnos ven una tarjeta plegada **"Precios"** al final de Horarios disponibles, con el precio por persona de cada sede y tramo del mes actual (respeta el filtro de Sede) y la nota de la membresía mensual. No se muestran totales ni precios por lugar libre. Si todavía no hay una lista vigente, la tarjeta no aparece.
- Dato nuevo en Firebase: `agendas/{instructor}.exc['idClase|fecha'].aviso = { idAlumno: 'tarde' | 'sin' }` ("a tiempo" no se guarda). No se copia a `publico/`. No cambian `firestore.rules` ni `config.js`.
- Datos nuevos en Firebase (C2): `config/main.precios` = lista de listas `[{ desde:'2026-12', desc:[10,15,20], sedes:{ idSede:[{ desde:'07:00', hasta:'15:00', p:[p1,p2,p3,p4] }] } }]` (rige para un mes la última lista con `desde` igual o anterior; `p[n-1]` = precio por persona con n alumnos, `null` = sin precio) y `alumnos/{id}.membresias` = `[{ desde:'2026-11-03', hasta:'2026-11-30' }]` (`hasta:''` = vigente; sin campo o vacío = por clase). La membresía **no** va a `alumnosPub/`. Las dos cosas las cubren las reglas que ya hay (`config` lo escribe el Editor; `alumnos`, el staff): no cambian `firestore.rules` ni `config.js`. Los respaldos (Ajustes → Respaldo) las incluyen.

### [1.3.0] — 2026-12-12

**Cambiado**
- Orden interno del código, sin cambios visibles para quien usa la app: lo que antes era un solo `index.html` gigante ahora está dividido en archivos con nombres claros, y las variables y funciones tienen nombres enteros en castellano (por ejemplo `estado.agendas` en lugar de `S.ag`). No cambian los datos de Firebase, `config.js` ni `firestore.rules`. La app hace exactamente lo mismo que la 1.2.0 (se comprobó con una regresión completa: mismas pantallas y mismas escrituras en Firebase).

**Cómo está organizado**
- `index.html`: el esqueleto de la página y el arranque de la app.
- `css/estilos.css`: todos los estilos.
- `js/util.js`: funciones chicas de fechas y textos. `js/version.js`: número de versión y Novedades.
- `js/reglas.js`: las reglas de negocio (niveles, canchas, lugares libres, filtros). `js/estado.js`: lo que la app sabe en cada momento.
- `js/firebase.js`: la conexión con Firebase (leer, escribir, suscribirse). `js/comunes.js`: piezas de pantalla compartidas. `js/efectos.js`: animaciones (marquesina y carrusel).
- `js/dialogo-clase.js`: el diálogo para abrir, crear y editar una clase.
- `js/vistas/`: una pantalla por archivo (`bienvenida`, `mis-horarios`, `perfil`, `disponibles`, `alumnos`, `ajustes`, `semana`).
- `tests/`: regresión (`npm run test:reglas` y `tests/regresion.js`). Se corre desde la carpeta con `npm run dev` para probar en la PC con el Firebase de pruebas (`config.pruebas.js`, que no se sube).

### [1.2.0] — 2026-12-05

**Cambiado**
- Semana: los botones ‹ › Hoy y "+ Nueva clase" se movieron del encabezado de la página a una barra dentro de la tarjeta "Grilla semanal", justo encima del calendario (en el celular, arriba de los botones de días). La barra muestra también las fechas de la semana (por ejemplo "30 nov – 6 dic"). "+ Nueva clase" sigue apareciendo solo para el Editor y los instructores. Horarios disponibles no cambia.
- Semana: el texto largo de las tarjetas (sede, instructor) ya no empuja los puntitos de cupo fuera de la tarjeta: se corta con "…" y se recorta el nombre antes que el nivel. Con el mouse sobre la tarjeta, el texto cortado se desliza para leerlo entero; sobre el texto aparece un cartelito con todos los datos de la clase (y los alumnos, para el staff). Sin animación si el equipo tiene "reducir movimiento".
- Semana: cuando varias clases se pisan, en lugar de quedar finitas lado a lado se muestran en un carrusel a todo el ancho, en la fila de su hora (las y media suben a la hora en punto; si no se pisan con nada, quedan como antes). Se pasa con las flechas ‹ › o deslizando en el celular. El alumno, en el celular, puede tocar una tarjeta para ver todos sus datos.

**Agregado**
- Botón 📋 en cada día de la grilla Semana (solo Editor e instructores): abre una ventana con los lugares libres de ese día, en formato WhatsApp (🟢 lugares normales, 🟡 lugares por única vez porque alguien falta, 🆕 horas libres de franja para armar clase nueva), agrupados por sede, y un botón Copiar. Respeta los filtros de la grilla; las clases canceladas y las llenas no aparecen y las vacías cuentan como lugares libres. Termina con el link a Horarios disponibles. El 📋 aparece solo en los días que tienen algo para ofrecer: los días pasados, o el día de hoy cuando ya empezaron todas las clases y horas, no lo muestran. Horarios disponibles no cambia.
- Aviso ⚠ en las clases con alumnos de niveles dispares (2 o más categorías de diferencia, contando las damas una categoría más), solo para el staff. Se ve en rojo en la tarjeta de la grilla (con el detalle en el cartelito), en "Próximas clases de hoy" y al abrir la clase, donde dice quién es quién y se actualiza al agregar, sacar o marcar falta. Cuenta solo a los que van esa fecha; las clases canceladas o sin alumnos no lo muestran. El umbral es fijo (`DISP_MIN` en index.html).
- Cambiar entre Editor e Instructor con un clic: si el correo del Editor (`ADMIN_EMAILS`) también está en la ficha de un instructor (`staff/{correo}`), el rótulo de arriba a la derecha pasa a ser un botón ("Editor ⇄" / "Instructor · Nombre ⇄"). Al tocarlo la app se ve como la ve ese instructor (solo sus franjas y turnos editables, pestañas Semana, Disponibles, Alumnos y Mi perfil, filtro Instructor propio) y se vuelve igual. Es solo una vista: Firebase sigue reconociéndolo como Editor, y no cambian `config.js` ni `firestore.rules`. El modo se recuerda en el navegador (`padelGen.modo`). Se cierran los diálogos abiertos al cambiar, y si hay cambios sin guardar en Ajustes no deja cambiar. Si se desvincula el correo (o se borra el instructor) estando en modo Instructor, vuelve solo a Editor. En Ajustes → Instructores, el Editor sin vincular ve un aviso que explica cómo activarlo. Un instructor común no ve ningún cambio.
- Alumnos: la tabla se puede ordenar por cualquier columna (Nombre completo, Categoría, Género, Objetivo y Clases) tocando su título; otro toque sobre la misma columna invierte el orden, y la flecha ▲/▼ marca la columna activa. El primer toque ordena así: apellido A → Z, categoría de 1ra a Inicial (sin el +1 de las damas), damas primero, competitivo primero y más clases primero. Los datos sin cargar quedan siempre al final y los empates se desempatan por apellido. En el celular, donde los títulos no se ven, hay un selector "Ordenar por" y un botón ⇅ para invertir. El orden se mantiene al cambiar de pestaña pero se pierde al recargar (no se guarda en el navegador ni en Firebase). Funciona igual para el Editor y los instructores, y el buscador y los filtros siguen como antes.

### [1.1.0] — 2026-12-03

**Agregado**
- La versión de la app se ve al pie de todas las pantallas ("Padel Gen · v1.1.0"), para todos los roles.
- **Novedades**: el Editor y los instructores tienen al pie el link "Novedades", que abre un resumen de los cambios de cada versión. Después de cada versión nueva muestra un puntito lima hasta que cada uno lo abre (se recuerda en ese navegador). Los alumnos ven solo el número.
- Alumnos: la ficha tiene **Nombre** y **Apellido** por separado. La tabla y las búsquedas se ordenan por apellido, y en todos lados se sigue mostrando el nombre completo. Para las fichas que ya existían, el Editor tiene el botón "Separar apellidos" (la última palabra pasa a ser el apellido; los casos con dos apellidos se corrigen con Editar).
- Completar datos: un lápiz ✎ junto al nombre permite corregir nombre y apellido antes de "Guardar y seguir".
- Diálogo de la clase: si un nombre escrito no está en la lista, avisa "Ficha nueva" y sugiere alumnos parecidos ("¿Quisiste decir…?"). Al guardar pide confirmar con "Guardar igual" antes de crear la ficha.
- Alumnos: el número de la columna **Clases** abre un panel con los turnos fijos del alumno, sus próximas clases (4 semanas, con estado: fijo, esporádico, reemplazo, falta o cancelada) y sus faltas de las últimas 4 semanas. En las clases propias (o todas, para el Editor) hay un botón **Abrir** que abre la ventana de la clase en esa fecha.
- Alumnos: campo **WhatsApp** opcional en Nuevo/Editar alumno. Se guarda solo en la ficha privada (lo ven el Editor y los instructores, nunca los alumnos). Con el número cargado aparece el botón WhatsApp en el panel del alumno y un ícono junto a su nombre en la ventana de la clase. Si el número tiene 10 cifras (o empieza con 0) se le agrega 549 para el link.
- Semana: los turnos vacíos ("Sin alumnos") de hoy en adelante tienen una ✕ para cancelar la clase solo esa fecha. Pide confirmar en un cartelito junto al turno y después muestra "Deshacer" durante 6 segundos. El turno fijo no cambia; para borrarlo sigue siendo desde el diálogo de la clase.
- Mis horarios: el alumno puede tocar "Avisar que falto" solo hasta las **17:00 del día anterior** a la clase. Pasado ese plazo el botón queda tachado y, al tocarlo (o al pasar el mouse, que muestra "¿Por qué ya no puedo cancelar?"), se abre un cartel que explica cuándo venció el plazo y muestra la **política de cancelaciones**. Si la clase todavía no empezó y el instructor tiene WhatsApp cargado, el cartel ofrece **"Avisar a mi instructor"**, que abre WhatsApp con un mensaje listo ("No voy a poder ir a la clase del… Sé que es fuera de plazo y se abona el 50%. ¡Gracias!"). El plazo (día anterior hasta cierta hora, o ciertas horas antes) y el texto de la política se cambian en **Ajustes → Cancelaciones**. Vos y los instructores pueden seguir marcando "Falta" en cualquier momento.

**Cambiado**
- Horarios cada 30 minutos: los turnos pueden empezar en punto o a y media (por ejemplo 18:30) y siguen durando 1 hora. Las franjas de los instructores también pueden empezar o terminar a y media (una franja que termina 22:30 permite el último turno a las 21:30) y tienen que durar al menos 1 hora. La grilla sigue teniendo siempre una fila por hora (nunca agrega filas de y media), con una línea fina y suave a la media hora. Cada tarjeta ocupa exactamente su hora: la de las 8 va de 8 a 9 y la de las 8:30 va de la mitad de las 8 a la mitad de las 9, con su hora en la tarjeta. Si en un mismo día dos clases se pisan, se muestran lado a lado, más angostas (sede, instructor y lugares). La columna de horarios muestra también la media hora (más chica y tenue). En la compu, tocar la mitad de abajo de una hora propone la hora y media; en el celular, tocar cualquier parte de la hora abre siempre a la hora en punto (salvo que la franja del instructor empiece y media), para no cargar una hora equivocada sin querer. Si ninguna franja cubre esa hora, el casillero entero se raya; si solo cubre una mitad (por ejemplo, una franja que empieza 08:30), se raya solo la otra mitad.
- Canchas: el control ahora tiene en cuenta que los turnos se superponen. Un turno de 18:30 ocupa cancha junto con los de 18:00 y los de 19:00, y se cuenta el máximo de turnos al mismo tiempo. El aviso de "ya tiene otra clase" (instructor o reemplazo) también mira la superposición.
- Horarios disponibles: las horas libres de cada franja se ofrecen de a 1 hora desde que empieza la franja, salteando las que pisan un turno del instructor. Los turnos y franjas que ya estaban cargados funcionan igual que antes, sin migrar nada.
- Filtros de Semana y Horarios disponibles: ahora se agregan con el botón "+ Filtro" y se muestran como fichas ("Sede: Todas ▾ ✕"). Arrancan en Todos, salvo Instructor, que para el instructor viene puesto con su nombre. La ✕ quita el filtro y al recargar se borran.

**Arreglado**
- En el celular, al tocar "Falta" ya no se abre el teclado: el foco queda en el botón y el campo de reemplazo se toca solo si hace falta.

### [1.0.0] — 2026-12-02

Primera versión publicada en GitHub Pages.

- Agenda de clases por sede, cancha e instructor.
- Tres roles: Editor (administra todo), Instructor (maneja sus clases) y Alumno (sin cuenta).
- Ingreso de alumnos: buscan su nombre y ven **Mis horarios**, con aviso por WhatsApp si faltan.
- Horarios disponibles para quien nunca agendó una clase.
- Lista de alumnos con categoría y género.
- Respaldo e importación de datos desde Ajustes.    
