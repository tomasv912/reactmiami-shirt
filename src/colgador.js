import * as THREE from 'three'
import { PERCHA, columna } from './percha.js'

// De dónde cuelga la camiseta. El caño y el gancho están quietos; la percha gira con la prenda, como las de gancho giratorio.
const ARO = 0.062, CANO = 0.03, HILO = 0.008, CUELLO = PERCHA.alto + 0.24 // radios y altura del centro del aro
export const ALTO = CUELLO + ARO

export function crearColgador() {
  const metal = new THREE.MeshStandardMaterial({ color: 0x9a9a9a, metalness: 1, roughness: 0.42, transparent: true, opacity: 0 })
  const p = (y, z) => new THREE.Vector3(0, y, z), pasos = [p(PERCHA.alto, 0), p(PERCHA.alto + 0.06, 0), p(CUELLO - ARO - 0.03, 0)]
  for (let a = -60; a <= 200; a += 20) { const r = THREE.MathUtils.degToRad(a); pasos.push(p(CUELLO + ARO * Math.sin(r), ARO * Math.cos(r))) }
  const gancho = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pasos), 90, HILO, 12), metal), punta = new THREE.Mesh(new THREE.SphereGeometry(HILO * 1.5, 16, 12), metal)
  punta.position.copy(pasos.at(-1))
  const cano = new THREE.Mesh(new THREE.CylinderGeometry(CANO, CANO, 40, 48), metal); cano.rotation.z = Math.PI / 2; cano.position.y = CUELLO + ARO - HILO - CANO
  const grupo = new THREE.Group(); grupo.add(gancho, punta, cano); grupo.visible = false
  // Aparece y se va de a poco
  grupo.userData.avanzar = (si, dt) => {
    const a = metal.opacity, b = Math.abs(si - a) < 0.01 ? +si : a + (si - a) * (1 - Math.exp(-dt * 9)); if (a === b) return false
    metal.opacity = b; metal.transparent = b < 1; grupo.visible = b > 0; if (!b !== !a || (b === 1)) metal.needsUpdate = true; return true
  }
  return grupo
}

export function crearPercha() {
  const l = columna(96), K = 28, v = [], t = []
  // Punta redondeada: los últimos anillos se cierran
  const anillos = l.map((c, i) => { const d = Math.min(i, l.length - 1 - i) / 4; return [...c, d < 1 ? Math.sqrt(1 - (1 - d) ** 2) : 1] })
  anillos.forEach(([x, y, z, a, b, e], i) => {
    for (let j = 0; j < K; j++) { const q = j / K * 2 * Math.PI, s = Math.sin(q), c = Math.cos(q); v.push(x, y + a * e * Math.sign(s) * Math.abs(s) ** 0.8, z - PERCHA.z + b * e * Math.sign(c) * Math.abs(c) ** 0.8); if (i) { const k = (j + 1) % K, o = (i - 1) * K; t.push(o + j, o + K + j, o + K + k, o + j, o + K + k, o + k) } }
  })
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); g.setIndex(t); g.computeVertexNormals()
  return new THREE.Mesh(g, new THREE.MeshStandardMaterial({ color: 0x141414, roughness: 0.45, side: THREE.DoubleSide }))
}
