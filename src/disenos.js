// Catálogo de la dirección A, y lo que comparten todas (telas y acabados): lo que el cliente puede elegir. Posiciones y tamaños en píxeles de la plantilla de 4096.
// Se elige sobre la camiseta, con los círculos. `nombre` y `tipo` son los textos del panel, iguales a los de Figma.
const D = './disenos/miami/', T = './disenos/tela/'

// De la caja de Figma a la plantilla de 4096: centro y tamaño. `borde`: lo que la imagen sobresale (el aro del escudo).
export const caja = (x, y, w, h, borde = 0) => ({ x: (x + w / 2) * 2, y: (y + h / 2) * 2, ancho: (w + borde * 2) * 2, alto: (h + borde * 2) * 2 })
const MIAMI_ABAJO = caja(1131, 1012, 481.2, 151.6), MIAMI_ARRIBA = caja(1226, 238, 291, 92)
const SOLO = { // un solo sponsor adelante
  databricks: caja(216.5, 654, 527.8, 83.3), 'databricks-texto': caja(216.5, 645, 527.9, 102.7), 'databricks-simbolo': caja(396, 617, 172.1, 185.5),
  neon: caja(299.9, 656.9, 361.1, 101.6), 'neon-simbolo': caja(391, 617, 181, 185),
}
// Mangas: como en los frames de Figma, iguales en todos los modelos. Los logos grandes, centrados a lo largo (la manga va de 1328 a 1975)
const PATRON = [caja(345, 1328, 89, 647), caja(1007, 1328, 89, 647)]
const LOGO = [caja(260, 1424.4, 260.7, 454.1), caja(921.3, 1424.4, 260.7, 454.2)], PALMERAS = [caja(271.2, 1424.4, 219, 454.1), caja(932.6, 1424.4, 219, 454.2)]
// React Miami como principal: siempre al medio, adelante
const REACT = { 'react-1': caja(232.8, 640.3, 488.1, 239.2), 'react-2': caja(195, 631.3, 567.5, 177), 'react-3': caja(241.6, 642.1, 478.7, 213.5) }
const ATRAS_ARRIBA = { databricks: caja(1197.9, 227, 360, 57), 'databricks-texto': caja(1197.9, 221, 360, 70), neon: caja(1254.9, 229, 246, 69) }
const ATRAS_ABAJO = { databricks: caja(1197.9, 991, 360, 57), 'databricks-texto': caja(1197.9, 985, 360, 70), neon: caja(1254.9, 993, 246, 69) }

export const CATALOGO = {
  // `imagen`: el diseño completo. `impreso` (opcional): qué partes van en vinilo, sin trama de tela.
  // Las dos se generan con scripts/preparar.py. `dorsal`: sus colores en esa base; `simbolos`, si cambia con alguna versión de dorsal.
  // `propio`: la combinación con la que arranca cada base; lo que no dice sale de `inicial`. Lo que se cambia queda en esa base, para todos sus colores. Un color puede traer su propio `propio`: se aplica mientras no se haya elegido otra cosa.
  // `vivos`: qué tubitos lleva el modelo. Los de la camiseta original o los de `vivos` en src/direcciones.js, por nombre de archivo.
  modelos: [
    { id: '1', nombre: 'Base 1', vivos: ['relieve', 'relieve_mangas'], propio: { version: 'react', sponsor: 'react-3', sponsor2: 'databricks', sponsor3: 'neon', pecho: 'vertical', escudo: 'negro-rosa', dorsal: '1' } },
    { id: '2', nombre: 'Base 2', vivos: ['vivos-2'], propio: { version: 'abajo', sponsor: 'databricks', sponsor2: 'neon', miami: 'negra', pecho: 'numero', escudo: 'rosa-verde', mangas: 'logo-negro', dorsal: '2' } },
    { id: '3', nombre: 'Base 3', vivos: ['vivos-3'], propio: { version: 'frente', sponsor: 'neon', sponsor2: 'databricks', miami: 'lisa', miamiLugar: 0, escudo: 'blanco', mangas: 'logo-negro', dorsal: '3' } },
  ],
  // Los colores de cada modelo, en el orden de la barra; el primero es el de arranque. `muestra`: el círculo. `cuello`: el símbolo de la nuca, en vinilo.
  // `cremaEnNegro`: sobre un cuerpo crema, lo impreso en crema va en negro; si es un número, solo hasta esa altura de la plantilla. `tubitos` (opcional): su color; si no, el del diseño en ese lugar.
  bases: [
    { modelo: '1', color: 'rosa', nombre: 'Pink', muestra: '#fe7ab7', cuello: 'crema', dorsal: { borde: '#fa9a01', simbolo: '#f765b8', simbolos: { 2: '#53e5d0' } } },
    { modelo: '1', color: 'degrade', nombre: 'Gradient', muestra: 'linear-gradient(#fe7ab7,#ffd663)', cuello: 'crema', dorsal: { borde: '#53e5d0', simbolo: '#fa9a01' } },
    { modelo: '1', color: 'verde', nombre: 'Green', muestra: '#53e5d0', cuello: 'crema', dorsal: { borde: '#53e5d0', simbolo: '#fa9a01', tinta: '#000000' }, cremaEnNegro: true },
    { modelo: '2', color: 'rosa', nombre: 'Pink', muestra: '#fe7ab7', cuello: 'naranja', dorsal: { borde: '#ffd563', simbolo: '#fa9a01' } },
    { modelo: '2', color: 'verde', nombre: 'Green', muestra: '#53e5d0', cuello: 'naranja', dorsal: { borde: '#fe7ab7', simbolo: '#fa9a01', tinta: '#000000' }, cremaEnNegro: true },
    { modelo: '2', color: 'crema', nombre: 'Cream', muestra: '#fff5dc', cuello: 'rosa', dorsal: { borde: '#fe7ab7', simbolo: '#fa9a01', tinta: '#000000' }, cremaEnNegro: true },
    { modelo: '3', color: 'crema', nombre: 'Cream', muestra: '#fff5dc', cuello: 'naranja', dorsal: { borde: '#53e5d0', simbolo: '#fa9a01', tinta: '#000000' }, cremaEnNegro: true },
    { modelo: '3', color: 'degrade', nombre: 'Gradient', muestra: 'linear-gradient(#53e5d0,#f765b8 60%,#000)', cuello: 'verde', dorsal: { borde: '#fff5dc', simbolo: '#fa9a01', tinta: '#000000' }, cremaEnNegro: 1930, tubitos: '#000000', propio: { mangas: 'patron-palmeras' } },
    { modelo: '3', color: 'rosa', nombre: 'Pink', muestra: '#fe7ab7', cuello: 'crema', dorsal: { borde: '#53e5d0', simbolo: '#fa9a01' } },
  ].map(b => ({ ...b, id: `base-${b.modelo}-${b.color}`, imagen: `${D}base-${b.modelo}-${b.color}.webp`, impreso: `${D}cuello-${b.cuello}.webp`, acabado: 'mate' })),

  // Medidas de la sección "Location" de Figma: caja(x, y, ancho, alto) tal como figura en el frame de 2048.
  // `lugares` = dónde va cada opción según la versión. Si una opción no está, en ese lugar no se ofrece.
  marcas: { databricks: 'databricks', neon: 'neon', react: 'React Miami' },
  sponsors: [
    { id: 'databricks', marca: 'databricks', tipo: 'Full Logomark', imagen: D + 'databricks.webp' },
    { id: 'databricks-texto', marca: 'databricks', tipo: 'Wordmark', imagen: D + 'databricks-texto.webp' },
    { id: 'databricks-simbolo', marca: 'databricks', tipo: 'Symbol', imagen: D + 'databricks-simbolo.webp' },
    { id: 'neon', marca: 'neon', tipo: 'Full Logomark', imagen: D + 'neon.webp' },
    { id: 'neon-simbolo', marca: 'neon', tipo: 'Symbol', imagen: D + 'neon-simbolo.webp' },
  ],
  // React Miami como sponsor principal. Al elegirlo, Databricks y Neon pasan los dos a la espalda: siempre están.
  principales: ['react-1', 'react-2', 'react-3'].map((id, i) => ({ id, marca: 'react', tipo: `Version ${i + 1}`, imagen: D + id + '.webp', fija: true })),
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
    { id: 'rosa', nombre: 'Pink Extrusion', imagen: D + 'react-miami-rosa.webp' },
    { id: 'negra', nombre: 'Black Extrusion', imagen: D + 'react-miami-negra.webp', fija: true } /* `fija`: se lee sobre cualquier base, no cambia de color */,
    { id: 'lisa', nombre: 'No Extrusion', imagen: D + 'react-miami.webp' },
  ],

  marca: D + 'marca.webp',
  pechos: [
    { id: 'horizontal', nombre: 'Horizontal', marca: caja(267.3, 440.4, 96, 50.4), escudo: caja(617.7, 423.5, 84.2, 84.2, 3.3) },
    { id: 'vertical', nombre: 'Vertical', marca: caja(434.8, 402, 101, 53), escudo: caja(446.8, 498, 77, 77, 3) },
    { id: 'numero', nombre: 'With Number', marca: caja(267.3, 440.4, 96, 50.4), escudo: caja(442.3, 423.5, 84.2, 84.2, 3.3), numero: { derecha: 701.9, pie: 507.6, alto: 84 } }, // el mismo número de la espalda, alineado a la derecha
  ],
  escudos: Object.entries({ rosa: 'Pink', verde: 'Green', 'negro-rosa': 'Black + Pink', 'rosa-verde': 'Pink + Green', negro: 'Black on White', blanco: 'White on Black' }).map(([id, nombre]) => ({ id, nombre, imagen: D + `escudo-${id}.webp`, bordado: D + `escudo-${id}` })), // `bordado`: scripts/bordado.py
  bordado: { margen: 1024 / 928 }, // el bordado trae aire alrededor para su sombra,

  mangas: [ // una caja por manga; `ancho` y `alto` = lo que ocupa el dibujo, para el cursor
    ...[['patron', 'Cream', 150, 970, PATRON], ['patron-color', 'Color Illustration', 156, 1166, PATRON], ['patron-palmeras', 'Cream Illustration', 156, 1126, PATRON], ['patron-palmeras', 'Black Illustration', 156, 1126, PATRON], ['patron', 'Black', 150, 970, PATRON]].map(m => ['Pattern', ...m]),
    ...[['logo', 'Cream', 432, 267, LOGO], ['color', 'Color Illustration', 432, 267, LOGO], ['palmeras', 'Cream Illustration', 348, 267, PALMERAS], ['logo', 'Black', 432, 267, LOGO]].map(m => ['VI - React Miami', ...m]),
  ].map(([diseno, imagen, tipo, ancho, alto, cajas]) => ({ id: imagen + (tipo.startsWith('Black') ? '-negro' : ''), diseno, tipo, imagenes: ['izq', 'der'].map(l => D + `manga-${imagen}${diseno === 'Pattern' ? '' : '-' + l}.webp`) /* scripts/mangas.py */, tinte: tipo.startsWith('Black') ? '#000000' : undefined, ancho, alto, cajas })),

  // Nombre y número, en el medio de la espalda. `pie`: línea de apoyo. `alto`: el del 1. Lo que pasa de `ancho` se achica. `liso`: sin borde. Medidas del frame "UV + Frente y Arriba". Los trazos están en src/dorsales.js.
  dorsales: [ // `numero`: lo que esa versión cambia de `dorsal.numero`
    { id: '1', nombre: 'Version 1', estilo: 0 },
    { id: '2', nombre: 'Version 2', estilo: 1, liso: true },
    { id: '3', nombre: 'Version 3', estilo: 2, separacion: 4, numero: { pie: 792.3, alto: 332.1 } },
  ],
  dorsal: { x: 1378, tinta: '#fff5dc', nombre: { pie: 420.3, borde: 2, ancho: 520, largo: 20 }, numero: { pie: 803.4, alto: 354.4, borde: 4, ancho: 540, largo: 2 } },

  // roughness y metalness de cada acabado. `sublimado` solo tiñe: conserva el material de la tela.
  acabados: {
    sublimado: { tinte: true },
    mate: { roughness: 0.55, metalness: 0 },
    brillante: { roughness: 0.16, metalness: 0 },
    metalizado: { roughness: 0.28, metalness: 1 },
  },
  tramaEnImpreso: 0.12, // cuánta trama se nota debajo de un vinilo

  // Telas. Se elige en Ajustes o en `material.tela`, en src/config.js. Las imágenes salen de scripts/tela.py.
  // `repeticion` = veces que entra en el ancho de la plantilla (unos 125 cm), `celdas` = puntos o hilos de la trama por lado en la imagen.
  // `arrugas`: las finas; `reposo` siempre visibles, las del movimiento se regulan en el panel.
  // `rugosidad`: multiplica la del material (menos = más brillo). `metal`: cuánto se tiñe el brillo con el color de la tela.
  // `rayas`: tiras en bajo relieve. Cuántas entran en la plantilla y el corrimiento, para que haya una justo al centro del frente y de la espalda.
  telas: {
    raso: { normal: T + 'raso-normal.webp', roughness: T + 'raso-roughness.webp', celdas: 28, repeticion: 56, rugosidad: 0.68, metal: 0.1,
      arrugas: { normal: T + 'raso-arrugas-normal.avif', repeticion: 3, reposo: 0.09 }, rayas: { cantidad: 25.07, corrimiento: 0.631 } },
    malla: { normal: T + 'tejido-normal.webp', roughness: T + 'tejido-roughness.webp', celdas: 8, repeticion: 56, rugosidad: 1, metal: 0,
      arrugas: { normal: T + 'arrugas-normal.avif', repeticion: 3, reposo: 0.03 } },
  },

  inicial: { base: 'base-1-rosa', version: 'frente', sponsor: 'databricks', sponsor2: 'neon', sponsor3: 'neon', pecho: 'horizontal', escudo: 'rosa', mangas: 'patron', miami: 'rosa', miamiLugar: 0, miamiVisible: true, dorsal: '1', nombre: 'REACT', numero: '6' },
}
