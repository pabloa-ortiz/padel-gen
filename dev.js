// Servidor de desarrollo (lo arranca "npm run dev").
// Hace lo mismo que antes (live-server en http://localhost:5500), con UNA diferencia:
// cuando el navegador pide /config.js le entrega config.pruebas.js (tu Firebase de pruebas).
// Así el config.js que está en el repositorio (el real, el que usa el sitio publicado)
// no se toca nunca, y el de pruebas no se puede subir por error (está en .gitignore).
const fs = require('fs');
const path = require('path');
const liveServer = require('live-server');

const pruebas = path.join(__dirname, 'config.pruebas.js');
if (!fs.existsSync(pruebas)) {
  console.error('\nFalta config.pruebas.js (tu configuración de Firebase de pruebas).');
  console.error('Copiá config.pruebas.ejemplo.js como config.pruebas.js y completalo.\n');
  process.exit(1);
}

liveServer.start({
  root: __dirname,
  host: 'localhost',
  port: 5500,
  wait: 200,
  open: false,
  middleware: [function (req, res, next) {
    if (req.url.split('?')[0] === '/config.js') {
      res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
      res.setHeader('Cache-Control', 'no-store');
      return res.end(fs.readFileSync(pruebas));
    }
    next();
  }]
});
console.log('Sirviendo config.pruebas.js en lugar de config.js (Firebase de pruebas).');
