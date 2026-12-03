# Padel Gen

Agenda de clases de pádel: turnos, sedes, canchas y lugares disponibles.

**Versión actual: 1.1.0**

## Notas de versión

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
