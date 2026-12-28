// Catálogo: lo que el cliente puede elegir. Posiciones y tamaños en píxeles de la plantilla de 4096.
// Cada lista con más de una opción aparece en pantalla con sus flechas.
const D = './disenos/miami/', T = './disenos/tela/'

export const CATALOGO = {
  // `imagen`: el diseño completo. `impreso` (opcional): qué partes van en vinilo, sin trama de tela.
  // Las dos se generan con scripts/preparar.py. `tinta`: color para sponsors en blanco y dorsales.
  bases: [
    { id: 'base-1', nombre: 'Base 1', imagen: D + 'base-1.webp', impreso: D + 'base-1-impreso.png', acabado: 'mate', tinta: '#fff3de' },
  ],

  // Lugares de los impresos, tomados de las capas ocultas del frame "UV" de Figma (x2: allá mide 2048).
  // `x`, `y` = centro. La imagen entra completa en ancho x alto. Cada opción: { id, nombre, imagen, acabado?, tinte? }
  lugares: [
    { clave: 'marca', titulo: 'Marca', lado: 'frente', x: 611, y: 924, ancho: 152, alto: 80, opciones: [] },
    { clave: 'escudo', titulo: 'Escudo', lado: 'frente', x: 1327, y: 924, ancho: 154, alto: 154, opciones: [] },
    { clave: 'sponsor', titulo: 'Sponsor', lado: 'frente', x: 961, y: 1326, ancho: 1056, alto: 167, opciones: [] },
    { clave: 'sponsor2', titulo: 'Sponsor 2', lado: 'frente', x: 961, y: 1522, ancho: 578, alto: 163, opciones: [] },
    { clave: 'espalda', titulo: 'Espalda', lado: 'espalda', x: 2755, y: 2304, ancho: 962, alto: 303, opciones: [] }, // no está en el frame: sale del diseño anterior
  ],
  dorsales: [],

  // roughness y metalness de cada acabado. `sublimado` solo tiñe: conserva el material de la tela.
  acabados: {
    sublimado: { tinte: true },
    mate: { roughness: 0.55, metalness: 0 },
    brillante: { roughness: 0.16, metalness: 0 },
    metalizado: { roughness: 0.28, metalness: 1 },
  },
  acabadoTexto: 'mate',
  tramaEnImpreso: 0.12, // cuánta trama se nota debajo de un vinilo

  // Tela. `repeticion` = veces que entra en el ancho de la plantilla, `celdas` = puntos de la trama por lado
  // en la imagen.
  tela: { normal: T + 'tejido-normal.png', roughness: T + 'tejido-roughness.jpg', celdas: 8, repeticion: 56 },

  // Arrugas finas: `reposo` siempre visibles; las del movimiento se regulan en el panel
  arrugas: { normal: T + 'arrugas-normal.png', repeticion: 3, reposo: 0.03 },

  inicial: { base: 'base-1' },
}
