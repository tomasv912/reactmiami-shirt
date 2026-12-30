import * as THREE from 'three'
import { CATALOGO as C } from './disenos.js'
import { DORSALES } from './dorsales.js'

// Dibuja el nombre y el número con los trazos de Figma, como una capa más de la plantilla.
const D = C.dorsal, MITAD = 300, Y0 = 330, ALTO = 490 // recorte de la plantilla que ocupa, en px del frame de 2048
const lienzos = new Map(), lienzo = clave => { // uno por dirección: se preparan sin pisarse
  if (!lienzos.has(clave)) lienzos.set(clave, Object.assign(new THREE.CanvasTexture(Object.assign(document.createElement('canvas'), { width: MITAD * 4, height: ALTO * 2 })), { flipY: false, premultiplyAlpha: true, anisotropy: 4 }))
  return lienzos.get(clave)
}
let x = null

export const limpiar = {
  nombre: t => String(t ?? '').replace(/[^\p{L}\d '.\-]/gu, '').slice(0, D.nombre.largo),
  numero: t => String(t ?? '').replace(/\D/g, '').slice(0, D.numero.largo),
}
const trazos = new Map(), trazo = d => { if (!trazos.has(d)) trazos.set(d, new Path2D(d)); return trazos.get(d) }
// Signos que la tipografía de Figma no trae
const signo = (c, h) => ({ ' ': { a: h * 0.4 }, '-': { a: h * 0.5, d: `M${h * 0.1} ${-h * 0.55}H${h * 0.4}V${-h * 0.4}H${h * 0.1}Z` }, '.': { a: h * 0.3, d: `M${h * 0.07} ${-h * 0.16}H${h * 0.23}V0H${h * 0.07}Z` }, "'": { a: h * 0.3, d: `M${h * 0.07} ${-h}H${h * 0.23}V${-h * 0.7}H${h * 0.07}Z` } })[c]
function letra(estilo, c) {
  const l = estilo.letras[c] ?? estilo.letras[c.normalize('NFD')[0]] // sin su versión acentuada, va sin tilde
  if (l) return l
  if (estilo.numeros[c]) return { ...estilo.numeros[c], k: estilo.letra / estilo.numero, s: null }
  return signo(c, estilo.letra)
}
function renglon(glifos, { pie, ancho, escala = 1, separacion = 0, centro = 0 }, bordes, { simbolo, tinta = D.tinta }) {
  const largo = glifos.reduce((s, g) => s + g.a * (g.k ?? 1) + separacion, -separacion), k = Math.min(escala, ancho / largo) // lo largo se achica
  const apoyo = pie - centro * (escala - k) // el número achicado queda centrado en su lugar
  const pasar = hacer => { let u = -largo / 2; for (const g of glifos) { x.save(); x.translate(MITAD, apoyo - Y0); x.scale(k, k); x.translate(u, 0); x.scale(g.k ?? 1, g.k ?? 1); if (g.d) hacer(g); x.restore(); u += g.a * (g.k ?? 1) + separacion } }
  // borde por fuera, como en Figma: primero todos los bordes, del más ancho al más fino, y encima las letras
  for (const [color, borde] of bordes) pasar(g => { if (g.liso) return; x.strokeStyle = color; x.lineWidth = borde * 2 / (g.k ?? 1); x.lineJoin = 'miter'; x.miterLimit = 4; x.stroke(trazo(g.d)) })
  pasar(g => { x.fillStyle = tinta; x.fill(trazo(g.d)); if (g.s) { x.fillStyle = simbolo; x.fill(trazo(g.s)) } })
}
export function letrero(e, base, version = C.dorsales.find(o => o.id === e.dorsal), clave = 'a') {
  const { estilo: i, separacion = 0, sube = 0, numero } = version, estilo = DORSALES[i], mapa = lienzo(clave), { bordes } = base.dorsal; x = mapa.image.getContext('2d')
  const N = { ...D.numero, ...numero }
  x.setTransform(2, 0, 0, 2, 0, 0); x.clearRect(0, 0, MITAD * 2, ALTO)
  renglon([...e.nombre.toLowerCase().normalize('NFC')].map(c => letra(estilo, c)).filter(Boolean), { ...D.nombre, separacion, pie: D.nombre.pie - sube }, bordes?.nombre ?? [[base.dorsal.borde, D.nombre.borde]], base.dorsal)
  renglon([...e.numero].map(c => { const g = estilo.numeros[c]; return { ...g, liso: !bordes && !g.s } }), { ...N, escala: N.alto / estilo.numero, centro: estilo.numero / 2 }, bordes?.numero ?? [[base.dorsal.borde, N.borde]], base.dorsal) // los de la versión 3 van sin borde y calados
  mapa.needsUpdate = true
  return { map: mapa, x: D.x * 2, y: (Y0 + ALTO / 2) * 2, w: MITAD * 4, h: ALTO * 2, acabado: 'mate' }
}
