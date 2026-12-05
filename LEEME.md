# Agenda de pádel: cómo ponerla online

> **¿Ya la tenés funcionando? Para actualizar a esta versión** (ingreso de alumnos, Mis horarios y lista de alumnos):
> 1. Subí el nuevo `index.html` a GitHub y reemplazá el anterior. `config.js` no cambia.
> 2. En Firebase → Firestore → **Reglas**, pegá el nuevo `firestore.rules`. Volvé a poner tu correo y tocá **Publicar**. Sin este paso, la lista de alumnos no carga.
> 3. Entrá como Editor, andá a la pestaña **Alumnos** y tocá **Crear sus fichas**. Eso convierte los nombres que ya estaban cargados en las clases en fichas de alumno. Después completá la categoría y el género de cada uno.

Son 4 archivos y la app no necesita servidor propio:

| Archivo | Para qué sirve | ¿Lo editás? |
|---|---|---|
| `index.html` | La app | No |
| `config.js` | Conexión con Firebase y tu correo de Editor | **Sí** |
| `firestore.rules` | Quién puede ver y cambiar qué (seguridad) | **Sí, solo tu correo** |
| `datos-iniciales.json` | Tus sedes, categorías y a Pablo Ortiz, para importar | No |

Los datos se guardan en **Firebase**, el servicio de Google. Para una academia el plan gratuito (Spark) alcanza de sobra y no pide tarjeta. La página la publica **GitHub Pages**, también gratis.

Tiempo estimado: 30 a 40 minutos la primera vez.

---

## 1. Crear el proyecto en Firebase

1. Entrá a https://console.firebase.google.com con tu cuenta de Google y tocá **Crear un proyecto**. Ponele un nombre, por ejemplo `agenda-padel`. Google Analytics no hace falta.
2. En la pantalla del proyecto tocá el ícono **</>** (agregar app web). Ponele un nombre y **no** marques Firebase Hosting.
3. Firebase te muestra un bloque `const firebaseConfig = { apiKey: ..., ... }`. **Copiá esos valores** en `config.js`, dentro de `FIREBASE_CONFIG`.
4. En el mismo `config.js`, en `ADMIN_EMAILS`, poné **tu correo de Google**: ese correo va a ser el Editor.

> Las claves de `config.js` no son secretas: identifican tu proyecto y están pensadas para ir en la página. La seguridad real la ponen las reglas del paso 3.

## 2. Activar el ingreso con Google

1. En el menú de Firebase: **Compilación → Authentication → Comenzar**.
2. En **Método de acceso**, elegí **Google**, activalo y guardá.
3. En **Configuración → Dominios autorizados**, tocá **Agregar dominio** y escribí `TU-USUARIO.github.io` (con tu usuario de GitHub). Más adelante, cuando compres el dominio, lo agregás acá también.

## 3. Crear la base de datos y pegar las reglas

1. **Compilación → Firestore Database → Crear base de datos**.
2. Ubicación: `southamerica-east1 (São Paulo)`, la más cercana a Argentina. Modo: **producción**.
3. Abrí la pestaña **Reglas**, borrá lo que haya y pegá todo el contenido de `firestore.rules`.
4. En la línea que dice `'tu-correo@gmail.com'`, poné **el mismo correo que pusiste en `config.js`**, en minúsculas.
5. Tocá **Publicar**.

## 4. Subir la página a GitHub Pages

1. Creá una cuenta en https://github.com si no tenés.
2. **New repository** → nombre `agenda-padel` → **Public** → Create.
3. **Add file → Upload files** y arrastrá `index.html` y `config.js` (ya editado). Tocá **Commit changes**.
   - `firestore.rules`, `datos-iniciales.json` y este archivo no hace falta subirlos. Si los subís no pasa nada, pero `datos-iniciales.json` quedaría público.
4. En el repositorio: **Settings → Pages**. En *Branch* elegí `main` y la carpeta `/ (root)` → **Save**.
5. Al minuto tu app queda en `https://TU-USUARIO.github.io/agenda-padel/`.

## 5. Primer ingreso y carga de datos

1. Abrí la dirección, tocá **Ingresar** y entrá con tu correo de Editor. Arriba tiene que decir **Editor**.
2. Andá a **Ajustes → Respaldo → Elegir archivo para importar**, elegí `datos-iniciales.json` y tocá **Importar y reemplazar**. Se cargan las sedes, las categorías y Pablo Ortiz.
3. En **Instructores → Editar** de cada uno, completá el **correo de Google con el que ingresa**. Sin ese correo, el instructor no puede entrar a cargar sus clases.

## Cómo funciona cada rol

- **Editor (vos):** entra con su correo y maneja todo: configuración, sedes, canchas, categorías, instructores (nombre, WhatsApp, correo, franjas horarias) y la agenda de todos. También descarga e importa respaldos.
- **Instructor:** entra con el correo que le asignaste. Crea, edita y quita **solo sus clases**. En **Mi perfil** ve sus datos sin poder cambiarlos.
- **Alumno:** **no necesita cuenta**. Al entrar elige "Soy alumno", busca su nombre y ve **Mis horarios**, con un botón para avisar por WhatsApp si falta. Si nunca se anotó, elige "Nunca agendé una clase" y ve los horarios disponibles. El navegador lo recuerda la próxima vez.

**Qué es público y qué no:** para que los alumnos puedan buscarse sin cuenta, el **nombre de cada alumno y los horarios en los que está anotado** se pueden ver sin ingresar. La categoría, el género y las notas de las clases solo los ven el Editor y los instructores. Avisales a tus alumnos que la agenda funciona así.

## Dominio propio, cuando funcione el piloto

1. Comprá el dominio. Un `.com.ar` sale en https://nic.ar; un `.com`, en cualquier registrador.
2. En GitHub: **Settings → Pages → Custom domain**, escribí tu dominio y guardá. GitHub te muestra qué registros DNS cargar en el registrador.
3. Agregá el dominio en Firebase → Authentication → **Dominios autorizados**.
4. Activá **Enforce HTTPS** en GitHub Pages cuando esté disponible (puede tardar unas horas).

## Cambios y respaldos

- **Para actualizar la app** cuando haya una versión nueva, subí el nuevo `index.html` al repositorio. Los datos no se tocan.
- **Descargá un respaldo cada tanto** desde Ajustes → Respaldo. Es un archivo con todo, nombres de alumnos incluidos: guardalo en un lugar privado.

## Si algo falla

| Mensaje | Causa probable |
|---|---|
| "Falta configurar Firebase" | `config.js` todavía tiene `PEGAR_AQUI` |
| "Este dominio no está autorizado" | Falta el paso 2.3 |
| "No hay permiso para leer estos datos" | Las reglas no se publicaron (paso 3) |
| Entrás pero dice "Vista alumno" | Tu correo en `config.js` y en las reglas no coincide con el que usaste para ingresar |
| Un instructor ve "no está asociada a ningún instructor" | Falta cargar su correo en Ajustes → Instructores → Editar |
| La página queda en blanco | Revisá que `config.js` esté subido junto a `index.html` y que no le falte ninguna coma o comilla |
