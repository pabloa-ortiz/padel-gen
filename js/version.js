// js/version.js — el número de versión y el resumen de cambios (Novedades).
// Qué hace: guarda APP_VERSION (se ve en el menú del perfil) y NOVEDADES (lo que ven el Editor
//   y los instructores en el cuadro "Novedades", lo más nuevo primero).
// Qué usa: nada (no importa otros archivos).
// Quién lo usa: index.html (por ahora; más adelante js/main.js).
// Al publicar una versión nueva: cambiá APP_VERSION, sumá un bloque en NOVEDADES y anotalo en README.md.
// Si cambiás el número también hay que actualizar el ?v=… de los imports y del CSS en index.html.

/* versión de la app: cambiarla acá en cada publicación (y anotarla en README.md) */
export const APP_VERSION = '2.3.0';

/* resumen de cambios que ven el Editor y los instructores (lo más nuevo primero). En cada versión: sumar un bloque acá
   y en README.md */
export const NOVEDADES = [
  {
    v: '2.3.0',
    f: '31 dic 2026',
    items: [
      'Calendario nuevo, de lunes a sábado: filtros en una sola fila y tarjetas con una línea que muestra los lugares.',
      'Mantené apretada una clase (en la compu, arrastrala) para moverla: solo esa fecha o de ahí en adelante.',
      'En el detalle de una clase, mantené apretado un alumno para pasarlo a otra: por esta vez o para siempre.',
      'Al mover una clase o pasar un alumno, tenés unos segundos para tocar "Deshacer".',
      'Al cancelar una fecha se anota el motivo: lluvia, feriado, instructor, faltan alumnos u otro.',
      'En el celular, deslizando los días pasás de semana. El "?" junto al título explica las referencias.',
      'La app abre con la pelota desde el primer momento y, si tarda, muestra la forma de la pantalla mientras carga.'
    ]
  },
  {
    v: '2.2.0',
    f: '31 dic 2026',
    items: [
      'Cobros nuevo: tocás una tarjeta y se abre su cuenta al frente. Marcás lo que se pagó y recién se guarda con ' +
        '"Guardar cambios".',
      'Alumnos: filtros "Deben", "Membresía" y "Por clase", una sola tarjeta por alumno y "Pagó todo" por instructor.',
      'Cancha: una tarjeta por semana en cada sede, y en la semana se ve quién pagó y qué clases cuentan.',
      'Comisiones: se ve lo que entra y lo que sale, y el detalle de tus ganancias.',
      'En cada cuenta, el menú ⋯ permite copiar el resumen o mandarlo por WhatsApp.',
      'El "?" al lado del título explica cada pestaña.'
    ]
  },
  {
    v: '2.1.1',
    f: '30 dic 2026',
    items: ['Al cambiar un turno, las semanas que ya pasaron quedan como estaban, con sus faltas y sus cobros.']
  },
  {
    v: '2.1.0',
    f: '30 dic 2026',
    items: [
      'Nueva clase y Editar clase renovadas: botones más simples, los cuatro lugares siempre a la vista y el título ' +
        'y "Guardar" fijos.',
      'La hora se toca y se elige de una lista; manteniendo apretado − o + avanza rápido.',
      'Si un alumno no existe, se crea desde el mismo buscador y queda anotado en la clase.',
      'Sedes e instructores en una sola fila: se deslizan con el dedo o con las flechas.',
      'En el celular, el buscador de alumnos sube arriba del teclado.',
      'Se puede guardar un turno sin alumnos: antes pregunta.',
      'La ventana se queda donde estaba al tocar cualquier botón.'
    ]
  },
  {
    v: '2.0.1',
    f: '30 dic 2026',
    items: [
      'En Nueva clase y Editar clase, cambiar el día, la sede o el instructor ya no reinicia la ventana ' +
        'ni borra los alumnos cargados.',
      'Al cerrar con cambios sin guardar, la pregunta aparece como una ventana al frente.',
      'El día elegido se lee bien sobre el verde.'
    ]
  },
  {
    v: '2.0.0',
    f: '30 dic 2026',
    items: [
      'Diseño nuevo, con los colores de tu academia, y navegación abajo en el celular y al costado en la compu.',
      'Bienvenida nueva con la pelota, y un acceso más simple para alumnos y equipo.',
      'Calendario de a un día en el celular; si hay varias clases a la misma hora, se pasan deslizando.',
      'Alumnos con buscador, filtros y una ficha para cada uno.',
      'Cobros en tres pestañas (Alumnos, Cancha y Comisiones): primero quién debe, y "Anotar deuda" para marcarlo.',
      'La cuenta de cada alumno se ve desde su ficha, en Alumnos.',
      'Inicio con avisos de hoy, la próxima clase y estadísticas.',
      'Para los alumnos: "Mis clases" y "Lugares" con los horarios que les convienen.'
    ]
  },
  {
    v: '1.5.0',
    f: '25 dic 2026',
    items: [
      'Nueva pantalla Ganancias dentro de Cobros: lo facturado, la cancha, la comisión de la academia, ' +
        'lo que se le paga al ayudante y lo que te queda en el mes.',
      'Cobros también tiene la vista Canchas: cuánto se paga de cancha por semana y sede, con la marca "Pagado".',
      'Al cancelar una clase se elige si la cancha se paga (viene sugerido según el plazo).',
      'En Ajustes, el Editor carga el costo de cancha de cada sede y los porcentajes de comisión y de ayudante, ' +
        'mes por mes.',
      'Clases en conjunto: el ayudante cobra un porcentaje de lo que queda después de la cancha.',
      'Se pueden marcar como pagados el ayudante y la comisión de cada mes.'
    ]
  },
  {
    v: '1.4.1',
    f: '24 dic 2026',
    items: [
      'Clases en conjunto: el instructor vinculado a la academia puede sumar un ayudante a una clase en una fecha ' +
        'puntual (se activa eligiendo "Academia vinculada a" en Ajustes).',
      'Arreglo: la app carga bien después de actualizarse.'
    ]
  },
  {
    v: '1.4.0',
    f: '23 dic 2026',
    items: [
      'Al marcar una falta se elige si avisó a tiempo, tarde (50%) o sin aviso (100%).',
      'Precios por sede y horario (en Ajustes), visibles para los alumnos en Disponibles.',
      'Cada alumno puede tener membresía mensual, con su historial.',
      'Recuperaciones: quien tiene membresía y avisa a tiempo puede recuperar la clase dentro de 15 días; ' +
        'se ve en la ficha del alumno y en Mis horarios.',
      'Nueva pestaña Cobros: cuánto debe cada alumno en el mes (membresía y clases sueltas).',
      'Los esporádicos y los reemplazos también tienen botón Falta.',
      'Si la academia cancela una clase ya pagada con la membresía, el alumno recibe una recuperación.',
      'En Cobros se marca quién adeuda; la deuda de meses anteriores se acumula.',
      'En el detalle de Cobros se puede marcar que adeuda una clase puntual, no solo el mes.',
      'Si la membresía no se pagó hasta el 10, ese mes pasa a cobrarse por clase.',
      'Las recuperaciones cuentan solo con la cuota paga.'
    ]
  },
  {
    v: '1.3.0',
    f: '12 dic 2026',
    items: [
      'Orden interno del código (sin cambios visibles): ahora está dividido en archivos con nombres claros.'
    ]
  },
  {
    v: '1.2.0',
    f: '5 dic 2026',
    items: [
      'Semana: los botones ‹ › Hoy y "+ Nueva clase" ahora están justo encima de la grilla, junto con las fechas de ' +
        'la ' +
        'semana.',
      'Semana: si el texto de una tarjeta es largo se corta con "…". Pasá el mouse por la tarjeta para verlo ' +
        'deslizarse, o sobre el texto para ver todos los datos.',
      'Semana: si hay varias clases a la misma hora se muestran en un carrusel. Pasalas con las flechas ‹ › o ' +
        'deslizando con el dedo.',
      'Tocá 📋 al lado de cada día en la Semana para copiar los lugares libres de ese día, listos para mandar por ' +
        'WhatsApp.',
      'Las clases con alumnos de niveles muy distintos muestran un ⚠ en la grilla, en las clases de hoy y al abrir ' +
        'la ' +
        'clase, con el detalle de quién es quién.',
      'Si sos Editor y también das clases, tocá tu rol arriba a la derecha para ver la app como instructor y volver. ' +
        'Para activarlo, poné tu correo en tu ficha de instructor en Ajustes.',
      'Alumnos: podés ordenar la tabla tocando el título de cada columna (otro toque invierte el orden). En el ' +
        'celular, ' +
        'con "Ordenar por".'
    ]
  },
  {
    v: '1.1.0',
    f: '3 dic 2026',
    items: [
      'Turnos y franjas cada 30 minutos (por ejemplo 18:30). La grilla sigue por hora, y si dos clases se pisan se ' +
        'ven ' +
        'lado a lado.',
      'Alumnos con nombre y apellido por separado. La lista se ordena por apellido.',
      'Si escribís en una clase un nombre que no está en la lista, aparece el aviso "Ficha nueva" con sugerencias de ' +
        'nombres parecidos.',
      'Tocando el número de clases de un alumno ves sus turnos, sus próximas clases y sus faltas, con un botón Abrir.',
      'WhatsApp del alumno (opcional), para escribirle desde su panel o desde la clase.',
      'Un turno sin alumnos se cancela con un toque (✕) desde la grilla, y se puede deshacer.',
      'Los alumnos pueden avisar que faltan hasta las 17:00 del día anterior. Pasado ese horario, ven la política y ' +
        'pueden avisar por WhatsApp. El horario se cambia en Ajustes → Cancelaciones.',
      'Los filtros se agregan con "+ Filtro" en Semana y en Horarios disponibles.',
      'En el celular, al tocar "Falta" ya no se abre el teclado.',
      'El número de versión y estas novedades se ven al pie de la app.'
    ]
  },
  {
    v: '1.0.0',
    f: '2 dic 2026',
    items: [
      'Primera versión. Incluye la agenda por sede e instructor, los tres roles, Mis horarios y Horarios disponibles ' +
        'para alumnos, la lista de alumnos y el respaldo de datos.'
    ]
  }
];
