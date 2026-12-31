// Catálogo de la dirección B: una sola base con seis opciones (componente "Bases v2" de Figma). Cada una trae sus sponsors en un lugar fijo, menos la 6, donde se elige cuál va arriba y cuál abajo en la espalda.
import { caja, CATALOGO } from './disenos.js'
const D = './disenos/fichi/'

const REACT = { imagen: D + 'react.webp', caja: caja(320.07, 735, 331.9, 122.8) } // los recortes traen 6 px de aire por lado
const ESCUDO = { imagen: D + 'escudo-miami26.webp', bordado: D + 'escudo-miami26', caja: caja(438.3, 437.75, 95.5, 131.25) }
const franja = (borde, tela, dibujo) => `linear-gradient(90deg,${borde} 25%,${tela} 25% 42%,${dibujo} 42% 58%,${tela} 58% 75%,${borde} 75%)` // el cuadradito es la franja del hombro

// Sponsors de la espalda de la Base 6, en celeste. `y`: el renglón de Figma
const atras = y => ({
  databricks: { imagen: D + 'databricks-celeste.webp', caja: caja(1191.93, y + 6, 360, 57) }, 'databricks-texto': { imagen: D + 'databricks-texto-celeste.webp', caja: caja(1191.93, y, 360, 70) },
  neon: { imagen: D + 'neon-celeste.webp', caja: caja(1248.93, y + 8, 246, 69) },
})

export const FICHI = {
  // Nombre y número: las formas y el lugar de la versión 3 de la dirección A, en dorado con doble contorno. `bordes`: [color, ancho en Figma], de afuera hacia adentro
  version: CATALOGO.dorsales.find(d => d.id === '3'),
  dorsal: { tinta: '#957724', bordes: { nombre: [['#990061', 4], ['#ffffff', 2]], numero: [['#990061', 10], ['#ffffff', 5]] } },
  modelos: [{ id: 'fichi', vivos: ['relieve', 'relieve_mangas'] }],
  // `muestra` y `nombre`: el cuadradito y el texto de la barra. `impresos`: vinilos, de abajo hacia arriba
  bases: [
    { muestra: franja('#957724', '#73ccff', '#ff6e9d'), impresos: [{ imagen: D + 'etiqueta-1.webp', caja: caja(149.98, 1185.12, 230.96, 60.94) }] },
    { muestra: franja('#ffffff', '#73ccff', '#ff6e9d'), impresos: [{ imagen: D + 'neon-2.webp', caja: caja(389.61, 654.94, 180.2, 69.8) }] },
    { muestra: franja('#957724', '#990061', '#9ee7fd'), impresos: [{ imagen: D + 'databricks-3.webp', caja: caja(257.17, 477.13, 152.73, 61.43) }, { imagen: D + 'neon-3.webp', caja: caja(563.21, 477.13, 141.46, 61.43) }] },
    { muestra: franja('#957724', '#990061', '#990061'), impresos: [{ imagen: D + 'databricks-4.webp', caja: caja(355.58, 1623.11, 62.5, 314.5) }, { imagen: D + 'neon-4.webp', caja: caja(1008.2, 1669.21, 82.5, 217.3) }] },
    { muestra: franja('#ffffff', '#990061', '#9ee7fd'), impresos: [{ imagen: D + 'databricks-5.webp', caja: caja(322.04, 890.98, 171.7, 61.43) }, { imagen: D + 'neon-3.webp', caja: caja(509.26, 890, 141.46, 61.43) }] },
    { muestra: franja('#957724', '#990061', '#ff6e9d'), impresos: [], atras: { sponsor2: atras(221), sponsor3: atras(1042) } },
  ].map((b, i) => ({ ...b, id: `fichi-${i + 1}`, modelo: 'fichi', nombre: `Base ${i + 1}`, imagen: `${D}base-${i + 1}.webp`, impresos: [REACT, ESCUDO, ...b.impresos], escudo: ESCUDO })),
  inicial: { base: 'fichi-1', nombre: CATALOGO.inicial.nombre, numero: CATALOGO.inicial.numero, version: 'react', sponsor2: 'databricks', sponsor3: 'neon' }, // como en A con `react` adelante: sponsor2 es el de arriba y sponsor3 el de abajo
}
