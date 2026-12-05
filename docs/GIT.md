# Guía de Git para Padel Gen

Escrita para Pablo. Git es una "máquina del tiempo" para el código: guarda fotos de cada momento y permite volver atrás. GitHub es donde viven esas fotos en internet. GitHub Desktop es el programa con botones para manejar ambos.

## Palabras clave
| Palabra | Qué es | Ejemplo |
|---|---|---|
| **Repositorio** | La carpeta del proyecto más todo su historial. | `padel-gen` |
| **Commit** | Una foto guardada del proyecto, con un mensaje que cuenta qué cambió. | "E1: mueve el CSS a css/estilos.css" |
| **Rama (branch)** | Una línea de trabajo paralela. Probás cambios sin tocar lo publicado. | `reestructura/e1-css` |
| **main** | La rama principal: es **lo que está publicado** en GitHub Pages. | |
| **Push** | Subir tus commits a GitHub. | botón "Push origin" |
| **Pull Request (PR)** | Un pedido en GitHub para unir una rama con `main`. Ahí revisás antes de publicar. | |
| **Merge** | Unir una rama con `main`. Al hacerlo, el sitio se actualiza. | botón verde "Merge pull request" |
| **Tag (etiqueta)** | Un nombre fijo para un commit: un punto de retorno seguro. | `v1.2.0` |

## Regla de oro
**Nunca se trabaja directo sobre `main`.** Cada etapa o cambio va en su propia rama, se revisa y se une con un Pull Request. Si algo sale mal, se revierte ese merge y `main` vuelve a como estaba.

## Dónde trabajar
- La carpeta de trabajo es la del repositorio: `C:\Users\Pablo.DESKTOP-70R6E47\Desktop\padel-gen-git`.
- `config.js` ahí es el **real** (el que usa el sitio publicado). No lo edites.
- Para probar en tu PC: `npm run dev` abre `http://localhost:5500` usando `config.pruebas.js` (tu Firebase de pruebas, ignorado por Git, no se sube nunca).
- La primera vez, en esa carpeta: abrí una terminal y corré `npm install` (baja el servidor de desarrollo).

## Flujo de cada cambio (con GitHub Desktop)
1. **Rama nueva**: arriba, *Current branch* → *New branch* → ponele nombre (ej. `reestructura/e1-css`) → *Create branch*. Siempre creala desde `main` actualizada (botón *Fetch origin* / *Pull origin* antes).
2. **Cambios**: se hacen (o los hace Claude) en la carpeta. En la pestaña **Changes** ves cada archivo cambiado: rojo = línea quitada, verde = línea agregada. Revisalos.
3. **Commit**: tildá los archivos, abajo a la izquierda escribí un mensaje corto en castellano (*Summary*) y apretá *Commit to <rama>*.
4. **Push**: botón *Publish branch* (la primera vez) o *Push origin*.
5. **Pull Request**: botón *Create Pull Request* → se abre GitHub → *Create pull request*.
6. **Revisar**: en la pestaña *Files changed* del PR se ven los cambios. Corré la regresión antes (ver `tests/LEEME.md`).
7. **Merge**: botón verde *Merge pull request* → *Confirm*. En 1 o 2 minutos GitHub Pages publica.
8. **Limpiar**: en GitHub Desktop pasá a `main`, apretá *Pull origin* y borrá la rama vieja (*Branch → Delete*).
9. Al cerrar una versión: **tag** (`v1.3.0`): pestaña *History* → clic derecho sobre el commit → *Create Tag…*, y después *Push origin*.

## Si algo sale mal
- **Cambié algo y quiero descartarlo** (aún sin commit): pestaña Changes → clic derecho en el archivo → *Discard changes*.
- **Hice un commit equivocado** (aún sin push): menú *Edit → Undo commit*.
- **Ya se unió a main y rompió algo**: en GitHub, abrí el PR y apretá *Revert*. Crea un PR nuevo que deshace todo; lo unís y listo.
- **Volver a la 1.2.0 de emergencia**: el tag `v1.2.0` guarda ese estado exacto.

## Ejercicios de práctica (rama `practica`, no se une a main)
**Ejercicio 1: cambiar, ver y commitear.**
1. Creá la rama `practica` desde `main`.
2. Abrí `README.md` con el Bloc de notas y agregá al final una línea: `Ejercicio 1 de Git`. Guardá.
3. Volvé a GitHub Desktop: ¿qué archivo aparece en Changes? ¿Qué color tiene tu línea?
4. Commit con el mensaje `Práctica: agrego línea al README`. Después *Publish branch*.
5. Mirá la pestaña *History*: ¿aparece tu commit arriba de todo?

**Ejercicio 2: deshacer.**
1. Con la rama `practica`, borrá la línea `Ejercicio 1 de Git` de `README.md` y escribí otra: `Ejercicio 2 de Git`. Guardá.
2. En Changes, clic derecho sobre `README.md` → *Discard changes*. ¿Qué pasó con tu línea? (Volvió al último commit.)
3. Ahora hacé a propósito un cambio, commitealo y probá *Edit → Undo commit*. ¿Dónde quedó el cambio? (Vuelve a Changes, sin perderse.)
4. Para terminar: pasá a `main` y borrá la rama `practica` (*Branch → Delete*). Si GitHub Desktop pregunta por borrarla también del remoto, aceptá.

Cuando termines, contale a Claude qué viste en cada paso.
