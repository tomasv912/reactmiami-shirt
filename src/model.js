import * as THREE from 'three'
import { OBJLoader } from '../vendor/OBJLoader.js'
import { mergeVertices } from '../vendor/BufferGeometryUtils.js'

export async function fetchText(url, onBytes) {
  const res = await fetch(url)
  if (!res.ok) throw new Error(`No se pudo cargar ${url} (${res.status})`)
  if (!res.body) return res.text()
  const reader = res.body.getReader(), dec = new TextDecoder()
  let text = '', bytes = 0
  for (;;) {
    const { done, value } = await reader.read()
    if (done) return text + dec.decode()
    text += dec.decode(value, { stream: true })
    onBytes?.(bytes += value.length)
  }
}

// OBJ -> lista de geometrías indexadas, paradas (Y arriba, ancho en X), centradas y con alto 1.
export function parseShirt(text, rotacion = [0, 0, 0]) {
  const parts = []
  new OBJLoader().parse(text).traverse(o => {
    if (!o.isMesh || !o.geometry.attributes.position?.count) return
    let g = o.geometry
    g.clearGroups()
    g.deleteAttribute('color')
    // OBJLoader inventa normales planas si el archivo no las trae: ahí las recalculamos suaves.
    const smooth = /^vn /m.test(text)
    if (!smooth) g.deleteAttribute('normal')
    g = mergeVertices(g, 1e-5)
    if (!smooth) g.computeVertexNormals()
    parts.push({ name: `${o.name} ${[o.material].flat().map(m => m.name).join(' ')}`, geometry: g })
  })
  if (!parts.length) throw new Error('El OBJ no tiene ninguna malla.')

  const box = () => parts.reduce((b, { geometry: g }) => (g.computeBoundingBox(), b.union(g.boundingBox)), new THREE.Box3())
  const apply = m => parts.forEach(p => p.geometry.applyMatrix4(m))
  // El lado más finito de una camiseta es siempre la profundidad.
  const s = box().getSize(new THREE.Vector3())
  if (s.y < s.x && s.y < s.z) apply(new THREE.Matrix4().makeRotationX(-Math.PI / 2))
  else if (s.x < s.y && s.x < s.z) apply(new THREE.Matrix4().makeRotationY(-Math.PI / 2))
  apply(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(...rotacion.map(THREE.MathUtils.degToRad))))
  const b = box(), size = b.getSize(new THREE.Vector3()), c = b.getCenter(new THREE.Vector3())
  if (!(size.y > 0)) throw new Error('El OBJ no tiene volumen.')
  const k = 1 / size.y
  apply(new THREE.Matrix4().makeScale(k, k, k).multiply(new THREE.Matrix4().makeTranslation(-c.x, -c.y, -c.z)))
  return { parts, size: size.multiplyScalar(k) }
}
