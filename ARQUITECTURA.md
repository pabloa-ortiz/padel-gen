# Padel Gen · Mapa del código

Este archivo es para que puedas leer el código, entenderlo y cambiarlo vos. Está escrito para alguien que programa poco. Los números de línea son **aproximados** y valen para la versión **1.2.0** (`index.html`, md5 `672383a3…`). Si el archivo cambia, las líneas se corren unas pocas; buscá el nombre de la función con Ctrl+F.

## 1. Qué hay hoy

Toda la app vive en **un solo archivo**: `index.html` (~1580 líneas). Adentro hay tres partes pegadas una tras otra:

| Parte | Líneas | Qué es |
|---|---|---|
| `<style>` | 11–390 | Todo el aspecto: colores, tamaños, grilla, tarjetas, diálogos (CSS). |
| `<body>` | 392–415 | El esqueleto vacío: encabezado, un `<main id="main">` donde se dibuja todo, y los cuadros de diálogo (`<dialog>`) vacíos. |
| `<script type="module">` | 417–1579 | Toda la lógica (JavaScript). Es la parte grande. |

Dentro del `<script>` el código está ordenado en secciones (cada una empieza con un comentario `/* ---------- Nombre ---------- */`):

| Líneas | Sección | Qué hace, en castellano simple |
|---|---|---|
| 418–422 | imports | Trae Firebase (Auth, Firestore) por internet y `config.js` (tu configuración y el correo del Editor). |
| 423–452 | versión y novedades | `APP_VERSION` (el número que se ve al pie) y `NOVEDADES` (el resumen de cambios por versión). |
| 453–489 | herramientas chicas y estado | Funciones de fechas y textos (`pad`, `ymd`, `pd`, `esc`, `norm`…) y el **estado compartido `S`** (la "memoria" de la app: quién entró, qué pestaña, qué filtros, qué datos bajaron de Firebase). |
| 490–587 | helpers | Reglas del negocio y cuentas: categorías, nivel del turno, dispersión, canchas, horarios cada 30 min, franjas, alumnos, avisos (`toast`). |
| 588–613 | writes | **Todo lo que escribe en Firebase**: `toPublic`, `agendaOps`, `aluOps`, `commit`, `saveAgenda`, `saveCfg`, `resolver`. |
| 614–635 | occurrences | `occ(fecha)`: arma la lista de clases que ocurren un día dado. Es el corazón: casi todas las pantallas la usan. |
| 636–691 | shared bits | Piezas compartidas: filtros, navegación de semana, WhatsApp, reglas de cancelación (`cancRule`, `cancLim`, `POL_DEF`), diálogo "¿Por qué ya no puedo cancelar?". |
| 692–728 | Bienvenida | Pantalla de entrada ("Soy alumno / Soy instructor"). |
| 729–765 | Mis horarios | Pantalla del alumno con sus clases y "Avisar que falto". |
| 766–858 | Semana | Grilla semanal, tarjetas (`chip`), cancelación rápida (`openCx`, `cancelRapida`), `renderSemana`. |
| 859–1013 | Clase (diálogo) | Crear/editar una clase: `openClase`, `drawDlg`, `readDlg`, `saveDlg`, `removeClase`. Es la parte más larga. |
| 1014–1097 | Disponibles | Lugares libres y "Copiar lista para WhatsApp". |
| 1098–1221 | Alumnos | Tabla, orden, carga de datos faltantes ("Completar →"), ficha del alumno. |
| 1222–1233 | Mi perfil | Pantalla de solo lectura del instructor. |
| 1234–1373 | Ajustes | Solo Editor: academia, sedes, categorías (colores), instructores y franjas, cancelaciones, respaldo (exportar/importar). |
| 1374–1545 | render & events | `render()` (dibuja la pestaña actual), `refresh()`, cambio de modo Editor⇄Instructor, **todos los clics** (un solo "oyente" de eventos), carrusel y marquesina. |
| 1546–1579 | data | `subscribe()` (se suscribe a Firestore y se entera de cambios) y `start()` (arranque: login con Google, rol, primera pantalla). |

**Cómo fluye todo (esto es lo más útil para entenderlo):**
1. `start()` entra, ve quién sos (alumno / instructor / Editor) y llama a `subscribe()`.
2. `subscribe()` escucha Firestore. Cada vez que cambia algo, guarda los datos en `S` y llama a `render()`.
3. `render()` mira `S.tab` (la pestaña) y llama a `renderSemana()`, `renderDisp()`, etc., que arman el HTML y lo ponen en `#main`.
4. Cuando tocás algo, el oyente de clics (en "render & events") llama a la acción correspondiente. Las que guardan pasan por `commit()`, que escribe en Firestore. Firestore avisa del cambio y volvemos al paso 2.

## 2. Estructura buscada (la reestructura, por etapas)

```
index.html            solo el esqueleto HTML + <link> al CSS + <script type="module" src="js/main.js?v=…">
css/estilos.css
js/version.js         APP_VERSION, NOVEDADES
js/util.js            fechas, textos, esc, pad, ymd…
js/estado.js          S, LS, DEF y el acceso a db
js/reglas.js          nivel, dispersión, canchas, franjas, permisos, cancelaciones (funciones puras)
js/firebase.js        conexión, subscribe, commit, saveAgenda, saveCfg, toPublic
js/vistas/*.js        bienvenida, mis-horarios, semana, disponibles, alumnos, perfil, ajustes
js/dialogo-clase.js
js/efectos.js         carrusel y marquesina
js/main.js            arranque, render, pestañas, eventos
ARQUITECTURA.md       este mapa
```

Etapas: 0 pruebas y mapa (esta) · 1 CSS · 2 util + version · 3 reglas (+ pruebas en node) · 4 firebase (escrituras) · 5 vistas y diálogo · 6 líneas largas, nombres claros y comentarios.
Regla de oro: la app se ve y se comporta **igual**; no se tocan Firestore, `firestore.rules` ni `config.js`.

## 3. Mini glosario

- **Módulo**: un archivo `.js` que ofrece cosas a otros y usa cosas de otros. Hoy hay uno solo (el `<script type="module">`). Después serán varios.
- **import / export**: `export` = "dejo esto disponible para otros archivos"; `import` = "traigo esto de otro archivo". Ejemplo de hoy: `import { FIREBASE_CONFIG } from './config.js'`.
- **Estado compartido `S`**: un objeto con todo lo que la app "recuerda" mientras está abierta (rol, pestaña, filtros, datos). Las pantallas lo leen y lo dibujan; no guardan datos propios.
- **Función pura**: una función que, con los mismos datos de entrada, siempre da el mismo resultado y no toca nada de afuera (ni pantalla, ni Firebase). Por ejemplo `hm('18:30')` da 1110. Son las más fáciles de entender y de probar. (Ojo: `nivelOf` hoy lee `S`, así que no es del todo pura; en la etapa 3 se la va a ordenar.)
- **Escritura en Firestore**: guardar algo en la base de datos de Firebase (`set`, `update` o `delete` dentro de un `writeBatch`). Hoy pasan todas por `commit()`. La **huella de escrituras** es la lista de lo que la app guardó durante la prueba (ruta + datos): sirve para comprobar que, tras mover código, la app sigue guardando exactamente lo mismo.
- **Render**: volver a dibujar una pantalla armando HTML nuevo a partir de `S`.
- **Ocurrencia**: una clase en una fecha concreta (el turno es semanal; la ocurrencia es "el jueves 3 a las 18:00"). Ver `occ()`.

## 4. ¿Dónde cambio…? (con lo que hay hoy en `index.html`)

| Quiero cambiar… | Dónde | Qué tocar |
|---|---|---|
| Un color de la app (fondo, lima, rojo…) | `<style>`, línea 12 (`:root{…}`) | Los valores `--lime`, `--bg`, `--surface`… |
| El color por defecto de una categoría | línea 494 `CDEF` (y `PAL` en 493 son las opciones) | El código `#rrggbb` de cada número (9 = Inicial … 1 = 1ra). El Editor también puede elegirlos en Ajustes. |
| Los nombres de las categorías | línea 492 `CATN` | `'1ra','2da',…,'Inicial'` |
| El texto por defecto de la política de cancelación | línea 673 `POL_DEF` | El texto entre comillas (`\n` = nuevo renglón). Si el Editor la escribió en Ajustes, esa gana. |
| El plazo para avisar una falta | líneas 671–680 `cancRule`, `cancLbl`, `cancLim` | `'d17'` = hasta las 17:00 del día anterior; es lo que está por defecto. Se elige en Ajustes → Cancelaciones. |
| Cómo se calcula el nivel del turno | líneas 505–515 `evAlu`, `evOf`, `nivelOf` | `evAlu`: damas suman +1 (tope 9). `nivelOf`: promedio con redondeo común. |
| Cuándo salta el aviso "Niveles dispares" | línea 426 `DISP_MIN` | El número (2 = dos categorías de diferencia). Lógica en `dispOf` (516). |
| El cupo máximo de una clase (hoy 4) | línea 475 `cupoOf` y diálogo (`openClase` 863, `drawDlg` 914) | El `4` en `Math.min(4,…)`; en el diálogo también dice "máximo 4". |
| Cuántas canchas caben por sede | `capOf` (500) y `ocupadas` (502) | La cuenta; el dato `n` se carga en Ajustes → Sedes. |
| El horario de la grilla (primera y última hora) | Ajustes → Academia (guardado en `config/main`); lectura en `hours` (528) y `slots` (534) | Valores por defecto en `DEF` (482): 7 y 23. |
| La duración del turno (hoy 1 h) | línea 530 `DUR` | `60` (minutos). Ojo: toca la grilla y las canchas. |
| El alto de la grilla (px por hora) | dentro de `renderSemana`, línea 814 `HH=76` | El `76`. |
| Las franjas del instructor | `frCubre`, `permitido` (543–548); pantalla en Ajustes (`instCard`/`instBody`, 1257–1275) | La regla de si un horario entra en una franja. |
| El texto de las **Novedades** | línea 428 `NOVEDADES` (y README.md) | Sumar un bloque `{v:'1.x.0',f:'fecha',items:[…]}` arriba del todo. |
| El número de versión al pie | línea 424 `APP_VERSION` | `'1.2.0'`. Subirlo en cada publicación. |
| Los textos de los botones/tarjetas de una pantalla | Buscar el texto con Ctrl+F; está dentro de la función `render…` de esa pantalla (Semana 801, Disponibles 1041, Alumnos 1134, Ajustes 1239) | El texto entre comillas invertidas `` ` ``. |
| El mensaje de WhatsApp que se arma | `waAlu` (664), `openPol` (683), `dayText` (1054), `waLink` (690) | El texto de `msg`. |
| Qué ve cada rol (pestañas) | línea 1375 `allowedTabs` | La lista de pestañas por rol. |
| Quién es Editor | `config.js` → `ADMIN_EMAILS` (no se sube a GitHub el de pruebas) | El correo. |
| Qué se guarda en Firebase al guardar una clase | `saveDlg` (953), `agendaOps` (597), `toPublic` (589) | Cuidado: tocar esto cambia los datos y las reglas de seguridad pueden rechazarlos. Pedí ayuda antes. |

## 5. Abreviaturas que vas a ver en el código

**Estado y datos**
| Abreviatura | Significa |
|---|---|
| `S` | **S**tate: estado compartido de la app (ver glosario). |
| `S.cfg` | Configuración (documento `config/main`): academia, horarios, sedes, colores. |
| `S.inst` | Instructores (nombre, teléfono, franjas), tal cual de Firestore. |
| `S.agd` | Agendas "crudas" de Firestore (clases y excepciones por instructor). |
| `S.ag` | Agendas ya armadas: instructor + sus clases + excepciones. Es la que más se usa. |
| `S.alu` | Alumnos con todos los datos (solo staff). |
| `S.aluPub` | Alumnos públicos (nombre, objetivo, `nv` = nivel ya ajustado). Para los alumnos sin cuenta. |
| `S.pub` | `true` si estamos leyendo la copia pública (sin nombres). |
| `S.f` | **F**iltros activos: sede, instructor, categoría, rama (`rama` = "Juega en"), estilo (= Objetivo). |
| `S.role` | `'alumno'`, `'inst'` o `'admin'` (Editor). |
| `S.myId` | Id del instructor vinculado a mi cuenta. |
| `S.tab` | Pestaña actual. |
| `S.week` | Lunes de la semana que se está viendo. |
| `db`, `auth` | Conexión a Firestore y a Auth. |
| `D` | **D**iálogo de clase abierto (los datos que se están editando). |
| `W` | **W**elcome: paso actual de la pantalla de bienvenida. |
| `LS` | **L**ocal **S**torage: lo que el navegador recuerda (`LS.get` / `LS.set`). |
| `DEF` | **Def**aults de la configuración. |

**Fechas y horas**
| Abreviatura | Significa |
|---|---|
| `DN`, `DL` | **D**ay **N**ames (Lun, Mar…) y **D**ay **L**ong (Lunes, Martes…). |
| `pd(s)` | **p**arse **d**ate: de `'2026-12-03'` a un objeto fecha. |
| `ymd(d)` | **y**ear-**m**onth-**d**ay: de fecha a `'2026-12-03'`. |
| `wd(d)` | **w**eek**d**ay: día de la semana con Lunes = 0 … Domingo = 6. |
| `add(d,n)` | suma `n` días a una fecha. |
| `monday(d)` | el lunes de esa semana. |
| `hm('18:30')` | **h**ora→**m**inutos (1110). `mh(m)` hace lo contrario. |
| `pad(n)` | rellena con cero: 5 → `'05'`. |
| `TODAY` | hoy en formato `'YYYY-MM-DD'`. |
| `DUR` | duración de un turno en minutos (60). |
| `fmtD`, `fmtLong` | formatos de fecha para mostrar ("3 dic", "jueves 3/12"). |

**Clases, alumnos y reglas**
| Abreviatura | Significa |
|---|---|
| `occ(ds)` | **occ**urrences: clases que ocurren en la fecha `ds`. |
| `o` | una ocurrencia: `o.iid` (instructor), `o.cid` (clase), `o.c` (la clase), `o.hora`, `o.al` (los que van), `o.fij` (fijos), `o.extra` (esporádicos/reemplazos), `o.aus` (ausentes), `o.canc` (cancelada), `o.cnt` (cuántos van), `o.niv` (nivel). |
| `iid`, `cid` | **i**nstructor **id**, **c**lase **id**. |
| `ds` | **d**ate **s**tring: fecha como texto `'YYYY-MM-DD'`. |
| `exc` | **exc**epciones de una fecha (ausentes, extra, reemplazos, cancelada). La clave es `'cid\|fecha'`. |
| `reemp` | reemplazos: `{quien reemplaza: a quién}`. |
| `aus` | ausentes. |
| `fij`, `esp` | fijos y esporádicos (alumnos que van solo esa fecha). |
| `cupoOf`, `capOf` | cupo de la clase (1–4) y **cap**acidad de canchas de la sede. |
| `nivelOf`, `nivV`, `nivLbl`, `nivCat` | nivel del turno: cálculo, valor, rótulo ("7ma cab"), categoría con color. |
| `evAlu`, `evOf` | valor de nivel de un alumno (con +1 a las damas): desde la ficha completa o desde `nv` público. |
| `cv`, `dv` | nivel en escala **c**aballeros y en escala **d**amas. |
| `dispOf`, `DISP_MIN` | niveles **disp**ares y su umbral. |
| `objOf`, `objAlu` | objetivo del grupo y del alumno (`comp` / `recr` / `mix`). |
| `EST`, `GEN` | textos de objetivo y de género. |
| `cat(id)`, `cats()`, `CATN`, `CDEF`, `PAL` | categoría, lista de categorías, nombres, colores por defecto y paleta. |
| `fr`, `frT`, `frCubre`, `frChips`, `frLbl` | **fr**anja (horario de un instructor) y sus ayudas. |
| `solapa(h1,h2)` | `true` si dos horas se pisan (menos de `DUR` de diferencia). |
| `cubierta` | `true` si esa hora está dentro de alguna franja (para el rayado). |
| `permitido` | `true` si el instructor puede crear una clase en ese día/hora/sede. |
| `fullN`, `splitN`, `sortK`, `cmpAlu` | nombre completo, separar apellido, clave de orden, comparar alumnos. |
| `aluIdOf`, `aluByName`, `nameOf`, `meId` | de nombre a id y al revés; id del alumno que entró. |
| `isAid(x)` | `true` si `x` es un id de alumno (empieza con `a-`). |
| `incompleto`, `missOf`, `compQueue` | alumno con datos sin cargar; cola de "Completar →". |

**Pantallas y utilidades**
| Abreviatura | Significa |
|---|---|
| `$(sel)` | atajo de `document.querySelector`. |
| `esc(v)` | **esc**apa texto para meterlo en HTML sin riesgos. |
| `norm(s)` | normaliza texto (sin tildes, minúsculas) para comparar. |
| `clone(o)` | copia profunda de un objeto. |
| `gid(p)` | genera un id nuevo con prefijo `p` (`'a-…'`, `'c…'`). |
| `opt(v,l,sel)` | arma un `<option>`. |
| `pl(n,a,b)` | pluraliza: `pl(2,'clase','clases')`. |
| `chip` | tarjeta de una clase en la grilla (clase CSS `.chip`/`.ev`). |
| `HH` | alto en px de una hora en la grilla (76). |
| `cx`, `S.cx` | cancelación rápida de un turno vacío (cartelito `#cxp`). |
| `pol`, `POL_DEF` | diálogo "¿Por qué ya no puedo cancelar?". |
| `S.pf`, `P` | **p**erfil en edición de un instructor (en Ajustes). |
| `NOVK` | clave con la que el navegador recuerda qué Novedades ya viste. |
| `dlg`, `F` | el `<dialog>` de la clase y su formulario. |
| `wel`, `W` | ventana de bienvenida y su paso actual. |
| `renderDisp`, `renderMis` | funciones que dibujan Disponibles y Mis horarios. |
| `mq` | marquesina (texto que se desliza). |
| `car`, `cnav` | carrusel de clases superpuestas y su navegación. |
| `ic` (clase CSS) | botón con ícono. |
| `data-a`, `data-tab`, `data-f` | marcas en el HTML que dicen qué acción/pestaña/filtro es. El oyente de clics las lee. |

## 6. Herramientas de prueba (carpeta `herramientas-prueba/`)

- `node regresion.js <carpeta-con-index.html>` revisa los tres roles en compu y celular (221 chequeos con la 1.2.0).
- Registra la **huella de escrituras** (12 escrituras reales de ejemplo: alumno nuevo, ajustes, instructor, guardar clase, cancelar clase). `--huella-guardar a.json` la guarda; `--huella-comparar a.json` la compara y marca FAIL por cada diferencia. La base de la 1.2.0 es `huella-1.2.0.json`.
- Más detalles: `herramientas-prueba/LEEME.md`.

## 7. Guía de lectura de la etapa 0

**Qué se hizo y por qué:** esta etapa no toca la app. Se prepararon las pruebas (para que sirvan archivos `.js` y `.css` separados), se confirmó que la prueba **avisa** cuando algo anda mal, se creó la huella de escrituras y se escribió este mapa.

**Qué leer, en orden (30 minutos):**
1. La sección 1 de este archivo y el flujo de 4 pasos.
2. En `index.html`, el bloque de líneas 453–489 (herramientas chicas y el objeto `S`): son las palabras con las que está escrito todo lo demás.
3. `occ()` (línea 615): leelo despacio con la tabla de abreviaturas al lado.
4. `render()` (1422) y `renderSemana()` (801): ahí ves cómo los datos se vuelven pantalla.

**Ejercicios opcionales (en tu copia local, con `npm run dev` → http://localhost:5500; no subas nada a GitHub):**
1. **Cambiar un color:** en la línea 12 cambiá `--lime:#bdf500` por `--lime:#ff9900`, guardá y recargá. Todo lo lima pasa a naranja. Volvé a ponerlo.
2. **Cambiar un número de regla:** en la línea 426 cambiá `DISP_MIN=2` por `3`. El aviso de "Niveles dispares" ahora salta solo con tres categorías de diferencia (probalo en una clase con alumnos de niveles muy distintos). Volvé a ponerlo.
