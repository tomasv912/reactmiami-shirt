// Catálogo: lo que el cliente puede elegir. Posiciones y tamaños en píxeles de la plantilla de 4096.
// Se elige sobre la camiseta: al pasar el cursor por un impreso aparecen sus botones.
const D = './disenos/miami/', T = './disenos/tela/'

// De la caja de Figma a la plantilla de 4096: centro y tamaño. `borde`: lo que la imagen sobresale (el aro del escudo).
const caja = (x, y, w, h, borde = 0) => ({ x: (x + w / 2) * 2, y: (y + h / 2) * 2, ancho: (w + borde * 2) * 2, alto: (h + borde * 2) * 2 })
const MIAMI_ABAJO = caja(1131, 1012, 481.2, 151.6), MIAMI_ARRIBA = caja(1226, 238, 291, 92)
const SOLO = { // un solo sponsor adelante
  databricks: caja(216.5, 654, 527.8, 83.3), 'databricks-texto': caja(216.5, 645, 527.9, 102.7), 'databricks-simbolo': caja(396, 617, 172.1, 185.5),
  neon: caja(299.9, 656.9, 361.1, 101.6), 'neon-simbolo': caja(391, 617, 181, 185),
}
const PATRON = [caja(326, 1328, 128.5, 647), caja(988, 1328, 128.5, 647)], LOGO = [caja(260, 1331.1, 260.7, 454.1), caja(921.3, 1299.4, 260.7, 454.2)]
// React Miami como principal: siempre al medio, adelante
const REACT = { 'react-1': caja(216.4, 561.4, 528.3, 257.2), 'react-2': caja(196.9, 603.2, 563.7, 173.1), 'react-3': caja(222, 564.4, 517, 228.1) }
const ATRAS_ARRIBA = { databricks: caja(1197.9, 289, 360, 57), 'databricks-texto': caja(1197.9, 283, 360, 70), neon: caja(1254.9, 291, 246, 69) }
const ATRAS_ABAJO = { databricks: caja(1197.9, 991, 360, 57), 'databricks-texto': caja(1197.9, 985, 360, 70), neon: caja(1254.9, 993, 246, 69) }

export const CATALOGO = {
  // `imagen`: el diseño completo. `impreso` (opcional): qué partes van en vinilo, sin trama de tela.
  // Las dos se generan con scripts/preparar.py. `tinta`: color para sponsors en blanco y dorsales.
  bases: [
    { id: 'base-1', nombre: 'Base 1', imagen: D + 'base-1.webp', impreso: D + 'base-1-impreso.png', acabado: 'mate', tinta: '#fff3de' },
  ],

  // Medidas de la sección "Location" de Figma: caja(x, y, ancho, alto) tal como figura en el frame de 2048.
  // `lugares` = dónde va cada opción según la versión. Si una opción no está, en ese lugar no se ofrece.
  sponsors: [
    { id: 'databricks', marca: 'databricks', imagen: D + 'databricks.png' },
    { id: 'databricks-texto', marca: 'databricks', imagen: D + 'databricks-texto.png' },
    { id: 'databricks-simbolo', marca: 'databricks', imagen: D + 'databricks-simbolo.png' },
    { id: 'neon', marca: 'neon', imagen: D + 'neon.png' },
    { id: 'neon-simbolo', marca: 'neon', imagen: D + 'neon-simbolo.png' },
  ],
  // React Miami como sponsor principal. Al elegirlo, Databricks y Neon pasan los dos a la espalda: siempre están.
  principales: ['react-1', 'react-2', 'react-3'].map(id => ({ id, marca: 'react', imagen: D + id + '.png' })),
  versiones: { // `miami`: lugares posibles; el primero es el de arranque
    frente: {
      sponsor: { databricks: caja(216.5, 621.1, 527.8, 83.3), neon: caja(335.9, 621.3, 289, 81.3) },
      sponsor2: { databricks: caja(216.5, 718.4, 527.8, 83.3), neon: caja(335.9, 720.2, 289, 81.3) },
      miami: [MIAMI_ABAJO, MIAMI_ARRIBA],
    },
    arriba: {
      sponsor: SOLO,
      sponsor2: ATRAS_ARRIBA,
      miami: [MIAMI_ABAJO],
    },
    abajo: {
      sponsor: SOLO,
      sponsor2: ATRAS_ABAJO,
      miami: [MIAMI_ARRIBA],
    },
    react: { sponsor: REACT, sponsor2: ATRAS_ARRIBA, sponsor3: ATRAS_ABAJO, miami: [] }, // atrás ya están los dos lugares ocupados
  },
  miami: [
    { id: 'rosa', imagen: D + 'react-miami-rosa.png' },
    { id: 'negra', imagen: D + 'react-miami-negra.png' },
    { id: 'lisa', imagen: D + 'react-miami.png' },
  ],

  marca: D + 'marca.png',
  pechos: [
    { id: 'horizontal', marca: caja(267.3, 440.4, 96, 50.4), escudo: caja(617.7, 423.5, 84.2, 84.2, 3.3) },
    { id: 'vertical', marca: caja(434.8, 402, 101, 53), escudo: caja(446.8, 498, 77, 77, 3) },
  ],
  escudos: ['rosa', 'verde', 'negro-rosa', 'rosa-verde', 'negro', 'blanco'].map(id => ({ id, imagen: D + `escudo-${id}.png`, bordado: D + `escudo-${id}` })), // `bordado`: scripts/bordado.py
  bordado: { margen: 1024 / 928 }, // el bordado trae aire alrededor para su sombra,

  mangas: [ // una caja por manga; `ancho` y `alto` = lo que ocupa el dibujo, para el cursor
    { id: 'patron', imagen: D + 'manga-patron.png', ancho: 134, alto: 926, cajas: PATRON },
    { id: 'patron-negro', imagen: D + 'manga-patron.png', tinte: '#000000', ancho: 134, alto: 926, cajas: PATRON },
    { id: 'logo', imagen: D + 'manga-logo.png', ancho: 432, alto: 267, cajas: LOGO },
    { id: 'logo-negro', imagen: D + 'manga-logo.png', tinte: '#000000', ancho: 432, alto: 267, cajas: LOGO },
    { id: 'color', imagen: D + 'manga-color.png', ancho: 432, alto: 267, cajas: LOGO },
    { id: 'palmeras', imagen: D + 'manga-palmeras.png', ancho: 348, alto: 267, cajas: [caja(271.2, 1331.1, 219, 454.1), caja(932.6, 1299.4, 219, 454.2)] },
  ],

  // roughness y metalness de cada acabado. `sublimado` solo tiñe: conserva el material de la tela.
  acabados: {
    sublimado: { tinte: true },
    mate: { roughness: 0.55, metalness: 0 },
    brillante: { roughness: 0.16, metalness: 0 },
    metalizado: { roughness: 0.28, metalness: 1 },
  },
  tramaEnImpreso: 0.12, // cuánta trama se nota debajo de un vinilo

  // Tela. `repeticion` = veces que entra en el ancho de la plantilla, `celdas` = puntos de la trama por lado
  // en la imagen.
  tela: { normal: T + 'tejido-normal.png', roughness: T + 'tejido-roughness.jpg', celdas: 8, repeticion: 56 },

  // Arrugas finas: `reposo` siempre visibles; las del movimiento se regulan en el panel
  arrugas: { normal: T + 'arrugas-normal.png', repeticion: 3, reposo: 0.03 },

  inicial: { base: 'base-1', version: 'frente', sponsor: 'databricks', sponsor2: 'neon', sponsor3: 'neon', volver: 'frente', pecho: 'horizontal', escudo: 'rosa', mangas: 'patron', miami: 'rosa', miamiLugar: 0, miamiVisible: true },
}
