// Catálogo: todo lo que el cliente puede elegir. Posiciones y tamaños en píxeles de la plantilla de 4096.
const D = './disenos/prueba/'
const BLANCO = '#ffffff', NEGRO = '#111113'

export const CATALOGO = {
  // Una imagen a todo color por diseño. `tinta`: color de los sponsors en blanco y del dorsal sobre esa base.
  bases: [
    { id: 'franjas', nombre: 'Franjas', imagen: D + 'base-franjas.jpg', tinta: NEGRO },
    { id: 'lisa', nombre: 'Lisa', imagen: D + 'base-lisa.jpg', tinta: BLANCO },
    { id: 'banda', nombre: 'Banda', imagen: D + 'base-banda.jpg', tinta: BLANCO },
    { id: 'degrade', nombre: 'Degradé', imagen: D + 'base-degrade.jpg', tinta: BLANCO },
  ],

  // `colorFijo`: el logo se muestra con sus propios colores
  sponsors: [
    { id: 'norte', nombre: 'Norte', imagen: D + 'sponsor-norte.png', acabado: 'mate' },
    { id: 'aurora', nombre: 'Aurora', imagen: D + 'sponsor-aurora.png', acabado: 'brillante', colorFijo: true },
    { id: '', nombre: 'Sin sponsor' },
  ],
  sponsorPosicion: { x: 975, y: 1420, ancho: 1000 },

  // Nombre y número escritos con la tipografía, o una imagen ya armada: { id, nombre, imagen, posicion: { x, y, ancho } }
  dorsales: [
    { id: 'miami10', nombre: 'Miami 10', texto: 'MIAMI', numero: '10' },
    { id: 'miami7', nombre: 'Miami 7', texto: 'MIAMI', numero: '7' },
    { id: 'miami23', nombre: 'Miami 23', texto: 'MIAMI', numero: '23' },
    { id: '', nombre: 'Sin dorsal' },
  ],

  // Impresos fijos: van en todas las propuestas
  fijos: [{ imagen: D + 'escudo.png', x: 1225, y: 1030, ancho: 230, acabado: 'brillante' }],

  // La tipografía son dos imágenes en grilla. El ancho de cada letra se mide solo.
  letras: { imagen: D + 'letras.png', columnas: 9, filas: 4, orden: "ABCDEFGHIJKLMNÑOPQRSTUVWXYZÁÉÍÓÚÜ-'.", espacio: 0.03 },
  numeros: { imagen: D + 'numeros.png', columnas: 5, filas: 2, orden: '0123456789', espacio: 0.02 },
  nombre: { x: 2752, y: 620, alto: 270, anchoMax: 1050 },   // alto = alto de la celda de la grilla
  numero: { x: 2752, y: 1180, alto: 1050, anchoMax: 1050 },
  acabadoTexto: 'mate',

  // roughness y metalness de cada acabado. `sublimado` solo tiñe: conserva el material de la tela.
  acabados: {
    sublimado: { tinte: true },
    mate: { roughness: 0.55, metalness: 0 },
    brillante: { roughness: 0.16, metalness: 0 },
    metalizado: { roughness: 0.28, metalness: 1 },
  },
  tramaEnImpreso: 0.12, // cuánta trama se nota debajo de un vinilo
  relieve: 1,

  // Material de prueba, hasta que venga el de Blender. `repeticion` = veces que entra en el ancho de la plantilla,
  // `celdas` = puntos de la trama por lado en la imagen, `base` = roughness general (sacar cuando venga el de Blender).
  tela: { normal: D + 'tejido-normal.png', roughness: D + 'tejido-roughness.jpg', celdas: 8, repeticion: 56, intensidad: 0.8, base: 0.95 },

  // Arrugas finas: `reposo` siempre visibles, `pliegue` se suman donde la tela se comprime al moverse
  arrugas: { normal: D + 'arrugas-normal.png', repeticion: 3, reposo: 0.03, pliegue: 0.28 },

  inicial: { base: 'franjas', sponsor: 'norte', dorsal: 'miami10' },
}
