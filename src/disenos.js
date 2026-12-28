// Catálogo: lo que el cliente puede elegir. Posiciones y tamaños en píxeles de la plantilla de 4096.
// Cada lista con más de una opción aparece en pantalla con sus flechas.
const D = './disenos/miami/', T = './disenos/tela/'

export const CATALOGO = {
  // `imagen`: el diseño completo. `impreso` (opcional): qué partes van en vinilo, sin trama de tela.
  // Las dos se generan con scripts/preparar.py. `tinta`: color para sponsors en blanco y dorsales.
  bases: [
    { id: 'base-1', nombre: 'Base 1', imagen: D + 'base-1.webp', impreso: D + 'base-1-impreso.png', acabado: 'mate', tinta: '#fff3de' },
  ],

  // Las medidas salen del archivo de Figma (x2: allá la plantilla mide 2048). `x`, `y` = centro.
  // `ancho`, `alto` = tamaño de diseño; si el lugar es más chico, entra completo sin deformarse.
  // `ySolo`: altura cuando es el único sponsor del frente. Los de la misma `marca` no se repiten en los dos lugares.
  sponsors: [
    { id: 'databricks', nombre: 'Databricks', marca: 'databricks', imagen: D + 'databricks.png', ancho: 1056, alto: 167, ySolo: 1326 },
    { id: 'databricks-texto', nombre: 'Databricks texto', marca: 'databricks', imagen: D + 'databricks-texto.png', ancho: 1036, alto: 202, ySolo: 1417 },
    { id: 'databricks-simbolo', nombre: 'Databricks símbolo', marca: 'databricks', imagen: D + 'databricks-simbolo.png', ancho: 468, alto: 504, ySolo: 1473 },
    { id: 'neon', nombre: 'Neon', marca: 'neon', imagen: D + 'neon.png', ancho: 578, alto: 164, ySolo: 1326 },
    { id: 'neon-simbolo', nombre: 'Neon símbolo', marca: 'neon', imagen: D + 'neon-simbolo.png', ancho: 468, alto: 478, ySolo: 1473 },
    { id: 'ninguno', nombre: 'Ninguno' },
  ],

  // Dónde va cada sponsor y dónde queda React Miami. Sin `miami`, el sponsor de la espalda ocupa su lugar.
  versiones: [
    { id: 'frente', nombre: 'Los dos al frente', lado: 'frente',
      sponsor: { x: 961, y: 1326, ancho: 1056, alto: 167 }, sponsor2: { x: 961, y: 1522, ancho: 1056, alto: 167 } },
    { id: 'espalda-abajo', nombre: 'Espalda abajo', lado: 'espalda',
      sponsor: { x: 961, ancho: 1056, alto: 504 }, sponsor2: { x: 2743, y: 2077, ancho: 1056, alto: 300 }, miami: null },
    { id: 'espalda-arriba', nombre: 'Espalda arriba', lado: 'espalda',
      sponsor: { x: 961, ancho: 1056, alto: 504 }, sponsor2: { x: 2743, y: 700, ancho: 1000, alto: 300 } }, // altura a ojo: no está en Figma
  ],
  miami: { x: 2743, y: 2200, ancho: 964, alto: 304, opciones: [
    { id: 'rosa', nombre: 'Sombra rosa', imagen: D + 'react-miami-rosa.png' },
    { id: 'negra', nombre: 'Sombra negra', imagen: D + 'react-miami-negra.png' },
    { id: 'lisa', nombre: 'Sin sombra', imagen: D + 'react-miami.png' },
    { id: 'oculto', nombre: 'Oculto' },
  ] },

  marca: { imagen: D + 'marca.png', ancho: 156, alto: 84 },
  pechos: [
    { id: 'horizontal', nombre: 'Separados', marca: { x: 611, y: 924 }, escudo: { x: 1327, y: 924 } },
    { id: 'vertical', nombre: 'Al centro', marca: { x: 969, y: 887 }, escudo: { x: 969, y: 1090 } },
  ],
  escudo: { ancho: 166, alto: 166, opciones: [
    { id: 'rosa', nombre: 'Rosa', imagen: D + 'escudo-rosa.png' },
    { id: 'verde', nombre: 'Verde', imagen: D + 'escudo-verde.png' },
    { id: 'negro-rosa', nombre: 'Negro y rosa', imagen: D + 'escudo-negro-rosa.png' },
    { id: 'rosa-verde', nombre: 'Rosa y verde', imagen: D + 'escudo-rosa-verde.png' },
    { id: 'negro', nombre: 'Negro sobre blanco', imagen: D + 'escudo-negro.png' },
    { id: 'blanco', nombre: 'Blanco sobre negro', imagen: D + 'escudo-blanco.png' },
  ] },

  mangas: { x: [780.5, 2104.5], y: 3303, opciones: [
    { id: 'patron', nombre: 'Patrón crema', imagen: D + 'manga-patron.png', ancho: 261 },
    { id: 'patron-negro', nombre: 'Patrón negro', imagen: D + 'manga-patron.png', ancho: 261, tinte: '#000000' },
    { id: 'logo', nombre: 'Logo crema', imagen: D + 'manga-logo.png', ancho: 747 },
    { id: 'logo-negro', nombre: 'Logo negro', imagen: D + 'manga-logo.png', ancho: 747, tinte: '#000000' },
  ] },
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

  inicial: { base: 'base-1', version: 'frente', sponsor: 'databricks', sponsor2: 'neon', pecho: 'horizontal', escudo: 'rosa', mangas: 'patron', miami: 'rosa' },
}
