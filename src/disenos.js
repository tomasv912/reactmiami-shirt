// Catálogo: todo lo que el cliente puede elegir. Posiciones y tamaños en píxeles de la plantilla de 4096.
const D = './disenos/prueba/'
const BLANCO = '#ffffff', NEGRO = '#111113', AZUL = '#14164a', ROJO = '#d8232f', CELESTE = '#6db9ea', AMARILLO = '#ffd21f', VERDE = '#0d6b45'

export const CATALOGO = {
  // Cada base puede tener una imagen a todo color y/o zonas que se pintan con una máscara.
  // Sin `mascara`, la zona cubre toda la camiseta. Las máscaras aceptan blanco sobre transparente o sobre negro.
  bases: [
    { id: 'lisa', nombre: 'Lisa', zonas: [
      { id: 'cuerpo', nombre: 'Cuerpo', color: ROJO }, { id: 'detalles', nombre: 'Cuello y puños', mascara: D + 'mascara-detalles.png', color: BLANCO }] },
    { id: 'franjas', nombre: 'Franjas', zonas: [
      { id: 'cuerpo', nombre: 'Cuerpo', color: BLANCO }, { id: 'franjas', nombre: 'Franjas', mascara: D + 'mascara-franjas.png', color: CELESTE },
      { id: 'detalles', nombre: 'Cuello y puños', mascara: D + 'mascara-detalles.png', color: NEGRO }] },
    { id: 'banda', nombre: 'Banda', zonas: [
      { id: 'cuerpo', nombre: 'Cuerpo', color: AZUL }, { id: 'banda', nombre: 'Banda', mascara: D + 'mascara-banda.png', color: ROJO },
      { id: 'detalles', nombre: 'Cuello y puños', mascara: D + 'mascara-detalles.png', color: ROJO }] },
    { id: 'degrade', nombre: 'Degradé', imagen: D + 'base-degrade.jpg', zonas: [
      { id: 'detalles', nombre: 'Cuello y puños', mascara: D + 'mascara-detalles.png', color: AZUL }] },
  ],
  colores: [BLANCO, NEGRO, AZUL, ROJO, CELESTE, AMARILLO, VERDE],

  // Impresos fijos: van en todas las propuestas
  fijos: [{ imagen: D + 'escudo.png', x: 1225, y: 1030, ancho: 230, acabado: 'brillante' }],

  // `colorFijo`: el logo se muestra con sus propios colores
  sponsors: [
    { id: 'norte', nombre: 'Norte', imagen: D + 'sponsor-norte.png' },
    { id: 'aurora', nombre: 'Aurora', imagen: D + 'sponsor-aurora.png', colorFijo: true },
  ],
  sponsorPosicion: { x: 975, y: 1420, ancho: 1000 },

  // La tipografía son dos imágenes en grilla. El ancho de cada letra se mide solo.
  letras: { imagen: D + 'letras.png', columnas: 9, filas: 4, orden: "ABCDEFGHIJKLMNÑOPQRSTUVWXYZÁÉÍÓÚÜ-'.", espacio: 0.03 },
  numeros: { imagen: D + 'numeros.png', columnas: 5, filas: 2, orden: '0123456789', espacio: 0.02 },
  nombre: { x: 2752, y: 620, alto: 270, anchoMax: 1050, largo: 12 },   // alto = alto de la celda de la grilla
  numero: { x: 2752, y: 1180, alto: 1050, anchoMax: 1050, largo: 2 },
  acabadoTexto: 'mate',

  // roughness, metalness, relieve del borde y cuánta trama se sigue notando.
  // `sublimado` solo tiñe: conserva el material de la tela.
  acabados: {
    sublimado: { nombre: 'Sublimado', tinte: true },
    mate: { nombre: 'Vinilo mate', roughness: 0.55, metalness: 0 },
    brillante: { nombre: 'Vinilo brillante', roughness: 0.16, metalness: 0 },
    metalizado: { nombre: 'Metalizado', roughness: 0.28, metalness: 1 },
  },
  tramaEnImpreso: 0.12,
  relieve: 1,

  // Material de prueba, hasta que venga el de Blender. `repeticion` = veces que entra en el ancho de la plantilla,
  // `celdas` = puntos de la trama por lado en la imagen, `base` = roughness general (sacar cuando venga el de Blender).
  tela: { normal: D + 'tejido-normal.png', roughness: D + 'tejido-roughness.jpg', celdas: 8, repeticion: 56, intensidad: 0.8, base: 0.95 },

  inicial: { base: 'franjas', sponsor: 'norte', acabado: 'mate', nombre: 'MIAMI', numero: '10', textoColor: NEGRO, sponsorColor: NEGRO },
}
