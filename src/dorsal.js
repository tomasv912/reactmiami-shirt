import * as THREE from 'three'
import { CATALOGO as C } from './disenos.js'
import { DORSALES } from './dorsales.js'

// Dibuja el nombre y el número con los trazos de Figma, como una capa más de la plantilla.
const D = C.dorsal, MITAD = 300, Y0 = 330, ALTO = 490 // recorte de la plantilla que ocupa, en px del frame de 2048
const lienzos = new Map(), lienzo = (clave, w = MITAD * 4, h = ALTO * 2) => { // uno por dirección: se preparan sin pisarse
  if (!lienzos.has(clave)) lienzos.set(clave, Object.assign(new THREE.CanvasTexture(Object.assign(document.createElement('canvas'), { width: w, height: h })), { flipY: false, premultiplyAlpha: true, anisotropy: 4 }))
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
function renglon(glifos, { pie, ancho, escala = 1, separacion = 0, centro = 0, medio = MITAD, y0 = Y0 }, bordes, { simbolo, tinta = D.tinta }) {
  const largo = glifos.reduce((s, g) => s + g.a * (g.k ?? 1) + separacion, -separacion), k = Math.min(escala, ancho / largo) // lo largo se achica
  const apoyo = pie - centro * (escala - k) // el número achicado queda centrado en su lugar
  const pasar = hacer => { let u = -largo / 2; for (const g of glifos) { x.save(); x.translate(medio, apoyo - y0); x.scale(k, k); x.translate(u, 0); x.scale(g.k ?? 1, g.k ?? 1); if (g.d) hacer(g); x.restore(); u += g.a * (g.k ?? 1) + separacion } }
  // borde por fuera, como en Figma: primero todos los bordes, del más ancho al más fino, y encima las letras
  for (const [color, borde] of bordes) pasar(g => { if (g.liso) return; x.strokeStyle = color; x.lineWidth = borde * 2 / (g.k ?? 1); x.lineJoin = 'miter'; x.miterLimit = 4; x.stroke(trazo(g.d)) })
  pasar(g => { x.fillStyle = tinta; x.fill(trazo(g.d)); if (g.s) { x.fillStyle = simbolo; x.fill(trazo(g.s)) } })
}
const deVersion = e => C.dorsales.find(o => o.id === e.dorsal)
const colores = (base, version) => ({ ...base.dorsal, simbolo: base.dorsal.simbolos?.[version.id] ?? base.dorsal.simbolo })
const cifras = (e, estilo, { liso }, bordes) => [...e.numero].map(c => { const g = estilo.numeros[c]; return { ...g, liso: liso || !bordes && !g.s } }) // los de la versión 3 van sin borde y calados
export function letrero(e, base, version = deVersion(e), clave = 'a') {
  const { estilo: i, separacion = 0, numero } = version, estilo = DORSALES[i], mapa = lienzo(clave), { bordes } = base.dorsal, tinte = colores(base, version); x = mapa.image.getContext('2d')
  const N = { ...D.numero, ...numero }
  x.setTransform(2, 0, 0, 2, 0, 0); x.clearRect(0, 0, MITAD * 2, ALTO)
  renglon([...e.nombre.toLowerCase().normalize('NFC')].map(c => letra(estilo, c)).filter(Boolean), { ...D.nombre, separacion }, bordes?.nombre ?? (version.liso ? [] : [[base.dorsal.borde, D.nombre.borde]]), tinte)
  renglon(cifras(e, estilo, version, bordes), { ...N, escala: N.alto / estilo.numero, centro: estilo.numero / 2 }, bordes?.numero ?? [[base.dorsal.borde, N.borde]], tinte)
  mapa.needsUpdate = true
  return { map: mapa, x: D.x * 2, y: (Y0 + ALTO / 2) * 2, w: MITAD * 4, h: ALTO * 2, acabado: 'mate' }
}

// El mismo número, chico, en el pecho
const PECHO = { ancho: 160, aire: 6 }
const bordeDerecho = d => Math.max(...[...d.matchAll(/([MLHVCQ])([^MLHVCQZ]*)/g)].flatMap(([, c, n]) => c === 'V' ? [] : n.trim().split(/[ ,]+|(?=-)/).filter((_, i) => c === 'H' || i % 2 === 0).map(Number)))
function medidas(e, { derecha, pie, alto }) {
  const estilo = DORSALES[deVersion(e).estilo], g = [...e.numero].map(c => estilo.numeros[c]), k = alto / estilo.numero, largo = g.reduce((s, q) => s + q.a, 0) * k
  return { k, largo, centro: derecha - largo / 2 + (g.at(-1).a - bordeDerecho(g.at(-1).d)) * k, y0: pie - alto - PECHO.aire } // el aire propio de la última cifra no cuenta
}
export function cajaPecho(e, lugar) {
  const m = medidas(e, lugar); return { x: m.centro * 2, y: (lugar.pie - lugar.alto / 2) * 2, ancho: m.largo * 2, alto: lugar.alto * 2 }
}
export function numeroPecho(e, base, lugar) {
  const { ancho, aire } = PECHO, alto = lugar.alto + aire * 2, version = deVersion(e), estilo = DORSALES[version.estilo], m = medidas(e, lugar), x0 = lugar.derecha + aire - ancho, mapa = lienzo('pecho', ancho * 2, alto * 2)
  x = mapa.image.getContext('2d'); x.setTransform(2, 0, 0, 2, 0, 0); x.clearRect(0, 0, ancho, alto)
  renglon(cifras(e, estilo, version), { pie: lugar.pie, ancho: Infinity, escala: m.k, medio: m.centro - x0, y0: m.y0 }, [[base.dorsal.borde, D.numero.borde]], colores(base, version))
  mapa.needsUpdate = true
  return { map: mapa, x: (x0 + ancho / 2) * 2, y: (m.y0 + alto / 2) * 2, w: ancho * 2, h: alto * 2, acabado: 'mate' }
}
