// Los textos de "Copiar resumen" / "Enviar por WhatsApp" (2.2.0). Correr con: node tests/resumenes.test.mjs
import assert from 'node:assert/strict';
import {
  resumenDeAlumno,
  resumenDeAyudante,
  resumenDeCancha,
  resumenDeComision,
  resumenDeGanancias
} from '../js/resumenes.js';

let total = 0;
const igual = (nombre, a, b) => {
  assert.equal(a, b, nombre);
  total++;
};

igual(
  'alumno',
  resumenDeAlumno({
    nombre: 'Juan',
    mes: 'diciembre',
    renglones: [
      { texto: 'Jue 10 dic, 10:00', monto: 9000 },
      { texto: 'Jue 17 dic, 10:00', monto: 9000 }
    ],
    total: 18000
  }),
  'Hola Juan! Te paso tu cuenta de diciembre:\n\nJue 10 dic, 10:00: $9.000\nJue 17 dic, 10:00: $9.000\n\nTotal: $18.000'
);
igual(
  'alumno sin deuda',
  resumenDeAlumno({ nombre: 'Juan', mes: 'diciembre', renglones: [], total: 0 }),
  'Hola Juan, no tenés nada pendiente de diciembre.'
);
const horas = [
  { fecha: '2026-12-07', dia: 'Lunes 7', hora: '09:00' },
  { fecha: '2026-12-07', dia: 'Lunes 7', hora: '18:00' },
  { fecha: '2026-12-10', dia: 'Jueves 10', hora: '18:00' },
  { fecha: '2026-12-10', dia: 'Jueves 10', hora: '18:00' },
  { fecha: '2026-12-11', dia: 'Viernes 11', hora: '19:00' },
  { fecha: '2026-12-11', dia: 'Viernes 11', hora: '20:00', cancelada: true }
];
const cancha = { sede: 'CEBERPA', semana: 'del 7 al 13 de diciembre', clases: horas, total: 30000 };
igual(
  'cancha cerrada: solo horas y total',
  resumenDeCancha({ ...cancha, abierto: false }),
  'Hola, te paso las canchas de CEBERPA del 7 al 13 de diciembre:\n\n6 horas\nTotal: $30.000'
);
igual(
  'cancha abierta: los horarios por día',
  resumenDeCancha({ ...cancha, abierto: true }),
  'Hola, te paso las canchas de CEBERPA del 7 al 13 de diciembre:\n\nLunes 7: 9:00, 18:00\nJueves 10: 18:00 (2 canchas)\nViernes 11: 19:00, 20:00 (cancelada)\n\n6 horas\nTotal: $30.000'
);
const clases = [{ texto: 'Lun 7', monto: 7800 }];
igual(
  'ayudante, lo manda quien paga',
  resumenDeAyudante({ saludo: 'Sofi', mes: 'diciembre', clases, total: 7800, estimado: true }),
  'Hola Sofi! Te paso tus clases como ayudante de diciembre:\n\nLun 7: $7.800\n\n🟢 Recibís: $7.800 (estimado)'
);
igual(
  'ayudante, lo manda el ayudante',
  resumenDeAyudante({ saludo: 'Pablo', propias: true, mes: 'diciembre', clases, total: 7800 }),
  'Hola Pablo! Te paso mis clases como ayudante de diciembre:\n\nLun 7: $7.800\n\n🔴 Pagás: $7.800'
);
const comision = {
  mes: 'diciembre',
  total: 35400,
  estimado: true,
  sedes: [
    { sede: 'Paraná Soccer Norte', porcentaje: 10, base: 150000, comision: 15000 },
    { sede: 'Club', porcentaje: 20, base: 102000, comision: 20400 }
  ]
};
const renglones = 'Paraná Soccer Norte: 10% de $150.000 = $15.000\nClub: 20% de $102.000 = $20.400';
igual(
  'comisión, la manda quien paga',
  resumenDeComision({ ...comision, saludo: 'Pablo', recibe: true }),
  `Hola Pablo! Te paso tu comisión de diciembre:\n\n${renglones}\n\n🟢 Recibís: $35.400 (estimado)`
);
igual(
  'comisión, la manda quien cobra',
  resumenDeComision({ ...comision, saludo: 'Martín', recibe: false, estimado: false }),
  `Hola Martín! Te paso la comisión de diciembre:\n\n${renglones}\n\n🔴 Pagás: $35.400`
);
igual(
  'ganancias',
  resumenDeGanancias({
    titulo: 'Mis ganancias',
    mes: 'diciembre',
    total: 480200,
    estimado: true,
    renglones: [
      { texto: 'Paraná Soccer Norte', monto: 264000 },
      { texto: 'Comisiones', monto: 35400, signo: true },
      { texto: 'Ayudantes', monto: -25200, signo: true }
    ]
  }),
  'Mis ganancias de diciembre: $480.200 (estimado)\n\nParaná Soccer Norte: $264.000\nComisiones: + $35.400\nAyudantes: − $25.200'
);
console.log(`${total}/${total} OK`);
