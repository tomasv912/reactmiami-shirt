// Catálogo: lo que el cliente puede elegir. Posiciones y tamaños en píxeles de la plantilla de 4096.
// Cada lista con más de una opción aparece en pantalla con sus flechas.
const D = './disenos/miami/', T = './disenos/tela/'

export const CATALOGO = {
  // `imagen`: el diseño completo. `impreso` (opcional): qué partes van en vinilo, sin trama de tela.
  // Las dos se generan con scripts/preparar.py. `tinta`: color para sponsors en blanco y dorsales.
  bases: [
    { id: 'base-2', nombre: 'Base 2', imagen: D + 'base-2.webp', impreso: D + 'base-2-impreso.png', acabado: 'mate', tinta: '#fff3de' },
  ],

  // Impresos en PNG aparte, para cuando no vengan dibujados en la base:
  //   { id, nombre, imagen, posicion: { x, y, ancho }, acabado, colorFijo }
  sponsors: [],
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
  relieve: 0.35, // cuánto sobresale el borde del vinilo

  // Tela. `repeticion` = veces que entra en el ancho de la plantilla, `celdas` = puntos de la trama por lado
  // en la imagen, `base` = roughness general.
  tela: { normal: T + 'tejido-normal.png', roughness: T + 'tejido-roughness.jpg', celdas: 8, repeticion: 56, intensidad: 0.8, base: 0.95 },

  // Arrugas finas: `reposo` siempre visibles, `pliegue` se suman donde la tela se comprime al moverse
  arrugas: { normal: T + 'arrugas-normal.png', repeticion: 3, reposo: 0.03, pliegue: 0.28 },

  inicial: { base: 'base-2' },
}
