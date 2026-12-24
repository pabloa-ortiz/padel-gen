// tests/reglas-firebase.test.mjs — prueba de firestore.rules (solo el bloque privado/main, 1.5.0 · C2) con el emulador.
// Hace falta Java y, en una carpeta aparte (fuera del proyecto): npm i firebase-tools@13 @firebase/rules-unit-testing@3 firebase@10.12.2
// Uso: copiá este archivo a esa carpeta (al lado de su node_modules) y corré, ajustando la ruta de firestore.rules:
//   RULES=<ruta>/firestore.rules npx firebase emulators:exec --only firestore --project demo-padel "node reglas-firebase.test.mjs"
// Qué comprueba: anónimo y cuenta sin vincular NO leen privado/main; un instructor lee y NO escribe; el Editor lee y escribe.
import { initializeTestEnvironment, assertSucceeds, assertFails } from '@firebase/rules-unit-testing';
import { readFileSync } from 'node:fs';
import { doc, getDoc, setDoc } from 'firebase/firestore';

const EDITOR = 'tu-correo@gmail.com'; // el mismo que está en isAdmin() de firestore.rules
let n = 0, bien = 0;
const ok = (nombre, cond) => { n++; if (cond) bien++; console.log((cond ? 'OK   ' : 'FAIL ') + nombre); };
const resultado = async promesa => { try { await promesa; return true; } catch { return false; } };

const entorno = await initializeTestEnvironment({
  projectId: 'demo-padel',
  firestore: { rules: readFileSync(process.env.RULES || 'firestore.rules', 'utf8'), host: '127.0.0.1', port: +process.env.FIRESTORE_EMULATOR_HOST?.split(':')[1] || 8080 }
});
await entorno.withSecurityRulesDisabled(async ctx => {
  const bd = ctx.firestore();
  await setDoc(doc(bd, 'staff', 'inst@x.com'), { instId: 'i1' });
  await setDoc(doc(bd, 'privado', 'main'), { canchas: [{ desde: '2026-12', ayudante: 30, comision: 40, sedes: {} }] });
});
const como = (correo, verificado = true) => (correo ? entorno.authenticatedContext('uid-' + correo, { email: correo, email_verified: verificado }) : entorno.unauthenticatedContext()).firestore();
const ref = bd => doc(bd, 'privado', 'main');
const datos = { canchas: [{ desde: '2027-01', ayudante: 10, comision: 20, sedes: {} }] };

ok('anónimo NO lee privado/main', !(await resultado(getDoc(ref(como(null))))));
ok('anónimo NO escribe privado/main', !(await resultado(setDoc(ref(como(null)), datos))));
ok('cuenta de Google sin vincular NO lee privado/main', !(await resultado(getDoc(ref(como('otro@x.com'))))));
ok('cuenta de Google sin vincular NO escribe privado/main', !(await resultado(setDoc(ref(como('otro@x.com')), datos))));
ok('instructor (con staff) lee privado/main', await resultado(getDoc(ref(como('inst@x.com')))));
ok('instructor NO escribe privado/main', !(await resultado(setDoc(ref(como('inst@x.com')), datos))));
ok('instructor con correo sin verificar NO lee', !(await resultado(getDoc(ref(como('inst@x.com', false))))));
ok('Editor lee privado/main', await resultado(getDoc(ref(como(EDITOR)))));
ok('Editor escribe privado/main', await resultado(setDoc(ref(como(EDITOR)), datos)));
ok('Editor con correo sin verificar NO escribe', !(await resultado(setDoc(ref(como(EDITOR, false)), datos))));
// los demás bloques siguen igual: config se lee sin sesión y solo el Editor escribe
ok('config/main: anónimo lee y NO escribe', (await resultado(getDoc(doc(como(null), 'config', 'main')))) && !(await resultado(setDoc(doc(como(null), 'config', 'main'), { a: 1 }))));
ok('config/main: el instructor NO escribe', !(await resultado(setDoc(doc(como('inst@x.com'), 'config', 'main'), { a: 1 }))));

await entorno.cleanup();
console.log(`\n${bien}/${n} OK`);
process.exit(bien === n ? 0 : 1);
