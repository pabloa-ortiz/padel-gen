/* ============================================================================
   js/tema.js — Colores de la academia (el "tema") de Padel Gen 2.0.

   Qué hace: a partir de DOS colores que elige la academia (el acento y el
             secundario) calcula todas las variables de color que dependen de
             la academia (--acento, --panel, --degrade, --hueso, etc.) y las
             escribe en <html>. Los colores fijos (carbón, grafito, textos,
             error, aviso, éxito) NO pasan por acá: están en css/estilos.css.
   Qué exporta: calcularTema(acento, secundario), aplicarTema(tema),
             TEMA_CM (los colores de "CM Centro de Entrenamiento") y
             TEMAS_DE_PRUEBA (4 academias para probar en tests/muestrario.html).
   Quién lo usa: index.html (al arrancar aplica el tema de CM) y
             tests/muestrario.html (selector de las 4 academias).
   No lee ni escribe Firebase: elegir y guardar los colores de la academia
   se hace más adelante (etapa C3, Ajustes).

   Las cuentas (ejemplo con CM: acento #C1F802, secundario #076653):
   - panel:         el secundario pasado a HSL con saturación máxima 32 % y luz 21 %
                    (#076653 → #244740). Es el color de los paneles teñidos.
   - degradé:       va del acento a una mezcla 70 % acento + 30 % secundario,
                    canal por canal (#C1F802 → #89CC1A). Es el fondo del botón principal.
   - sobre-acento:  el texto que va encima del acento: carbón (#0E0F0C) o blanco
                    (#FFFFFF), el que tenga más contraste (con CM: carbón).
   - acento-texto:  el acento usado como color de TEXTO sobre fondo oscuro. Si el
                    acento es muy oscuro se le sube la luz de a 1 % hasta que el
                    contraste con el carbón llegue a 4,7 (mínimo exigido 4,5; #2E5BFF → #4D74FF).
   - acento-suave, halo, brillo, tenue: el acento con transparencia .14, .18, .14 y .07.
   - hueso:         degradé claro para "la tarjeta clara de la pantalla": empieza
                    en #FFFDEE y pasa por el tono del acento +4° (83 % / 93 %) y
                    +20° (84 % / 90 %) en HSL. La cuenta es aproximada: da los
                    valores de las fichas con una diferencia de 3 por canal.
   ============================================================================ */

const CARBON = '#0E0F0C';
/* Contraste mínimo del acento usado como texto. La regla es 4,5; se pide 4,7 para dar margen
   y que Pádel Río dé #4D74FF como en la ficha 2.1 (con 4,5 daba #486FFF). */
const CONTRASTE_TEXTO = 4.7;

/* '#C1F802' → [193, 248, 2] */
function hexARgb(hex) {
   const sinNumeral = hex.replace('#', '');
   return [0, 2, 4].map(i => parseInt(sinNumeral.slice(i, i + 2), 16));
}

/* [193, 248, 2] → '#C1F802' */
function rgbAHex(rgb) {
   const pares = rgb.map(valor => Math.max(0, Math.min(255, Math.round(valor))).toString(16).padStart(2, '0'));
   return '#' + pares.join('').toUpperCase();
}

/* rgb (0 a 255) → [tono 0-360, saturación 0-100, luz 0-100] */
function rgbAHsl([rojo, verde, azul]) {
   const [r, g, b] = [rojo / 255, verde / 255, azul / 255];
   const max = Math.max(r, g, b),
      min = Math.min(r, g, b),
      diferencia = max - min;
   const luz = (max + min) / 2;
   let tono = 0,
      saturacion = 0;
   if (diferencia) {
      saturacion = diferencia / (1 - Math.abs(2 * luz - 1));
      if (max === r) tono = ((g - b) / diferencia) % 6;
      else if (max === g) tono = (b - r) / diferencia + 2;
      else tono = (r - g) / diferencia + 4;
      tono *= 60;
      if (tono < 0) tono += 360;
   }
   return [tono, saturacion * 100, luz * 100];
}

/* [tono, saturación, luz] → rgb (0 a 255) */
function hslARgb(tono, saturacion, luz) {
   const grados = ((tono % 360) + 360) % 360;
   const sat = saturacion / 100,
      lum = luz / 100;
   const croma = (1 - Math.abs(2 * lum - 1)) * sat;
   const medio = croma * (1 - Math.abs(((grados / 60) % 2) - 1));
   const resto = lum - croma / 2;
   const sector = Math.floor(grados / 60);
   const base = [
      [croma, medio, 0],
      [medio, croma, 0],
      [0, croma, medio],
      [0, medio, croma],
      [medio, 0, croma],
      [croma, 0, medio]
   ][sector];
   return base.map(valor => (valor + resto) * 255);
}

/* Luminancia relativa (WCAG) de un rgb */
function luminancia(rgb) {
   const [rojo, verde, azul] = rgb.map(valor => {
      const canal = valor / 255;
      return canal <= 0.03928 ? canal / 12.92 : Math.pow((canal + 0.055) / 1.055, 2.4);
   });
   return 0.2126 * rojo + 0.7152 * verde + 0.0722 * azul;
}

/* Contraste entre dos colores hex (de 1 a 21). 4,5 o más = se lee bien. */
export function contraste(hexA, hexB) {
   const claro = luminancia(hexARgb(hexA)),
      oscuro = luminancia(hexARgb(hexB));
   return (Math.max(claro, oscuro) + 0.05) / (Math.min(claro, oscuro) + 0.05);
}

/* Devuelve todas las variables de color de la academia: { '--acento': '#C1F802', … } */
export function calcularTema(acento, secundario) {
   const rgbAcento = hexARgb(acento),
      rgbSecundario = hexARgb(secundario);
   const [tonoSecundario, saturacionSecundario] = rgbAHsl(rgbSecundario);
   const [tonoAcento, saturacionAcento, luzAcento] = rgbAHsl(rgbAcento);

   const panel = rgbAHex(hslARgb(tonoSecundario, Math.min(saturacionSecundario, 32), 21));
   const mezcla = rgbAHex(rgbAcento.map((canal, i) => canal * 0.7 + rgbSecundario[i] * 0.3));
   const sobre = contraste(acento, CARBON) >= contraste(acento, '#FFFFFF') ? CARBON : '#FFFFFF';

   let luz = luzAcento;
   let texto = acento;
   while (contraste(texto, CARBON) < CONTRASTE_TEXTO && luz < 100) {
      luz += 1;
      texto = rgbAHex(hslARgb(tonoAcento, saturacionAcento, luz));
   }

   const [rojo, verde, azul] = rgbAcento;
   const transparente = alfa => `rgba(${rojo}, ${verde}, ${azul}, ${alfa})`;
   const hueso1 = rgbAHex(hslARgb(tonoAcento + 4, 83, 93));
   const hueso2 = rgbAHex(hslARgb(tonoAcento + 20, 84, 90));

   return {
      '--acento': acento.toUpperCase(),
      '--secundario': secundario.toUpperCase(),
      '--panel': panel,
      '--degrade': `linear-gradient(135deg, ${acento.toUpperCase()} 0%, ${mezcla} 100%)`,
      '--sobre-acento': sobre,
      '--acento-texto': texto,
      '--acento-suave': transparente(0.14),
      '--halo': transparente(0.18),
      '--brillo': transparente(0.14),
      '--tenue': transparente(0.07),
      '--hueso': `linear-gradient(120deg, #FFFDEE 0%, ${hueso1} 55%, ${hueso2} 100%)`
   };
}

/* Escribe las variables del tema en <html> (el CSS las lee con var(--acento), etc.) */
export function aplicarTema(tema) {
   for (const [nombre, valor] of Object.entries(tema)) {
      document.documentElement.style.setProperty(nombre, valor);
   }
}

/* "CM Centro de Entrenamiento" */
export const TEMA_CM = { acento: '#C1F802', secundario: '#076653' };

/* 4 academias de prueba (las de las fichas del diseño) */
export const TEMAS_DE_PRUEBA = [
   { nombre: 'CM', acento: '#C1F802', secundario: '#076653' },
   { nombre: 'Zona Norte', acento: '#FF7A1A', secundario: '#1B2A4A' },
   { nombre: 'Lobo', acento: '#4CC9F0', secundario: '#2B2D6E' },
   { nombre: 'Pádel Río', acento: '#2E5BFF', secundario: '#1E2A44' }
];
