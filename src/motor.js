import * as THREE from '../vendor/three.module.min.js'
import { Cloth } from './cloth.js'

// Recibe mensajes y devuelve el estado de la tela. Corre igual en un hilo aparte o en el principal.
const geometria = a => { const g = new THREE.BufferGeometry(); for (const [k, [v, n]] of Object.entries(a)) k === 'index' ? g.setIndex(new THREE.BufferAttribute(v, 1)) : g.setAttribute(k, new THREE.BufferAttribute(v, n)); return g }
const vec = a => new THREE.Vector3(...a)
const hit = h => h && { i: h.i, point: vec(h.point) }

export class Motor {
  giro = { active: false, dx: 0, dy: 0 }

  recibir(m) {
    if (m.ping) return {}
    if (m.crear) {
      const c = this.tela = new Cloth(geometria(m.crear), m.params); if (m.pose) c.colgar(m.pose, m.alto)
      return { tris: c.tris, lado: c.side, enlaces: m.mallas.map(g => c.bind(geometria(g))), tex: c.texData.slice(), pos: c.pos.slice() }
    }
    const c = this.tela, t0 = performance.now(); let movida = false
    Object.assign(c.params, m.params)
    for (const [orden, a, b, d] of m.ordenes) {
      if (orden === 'agarrar') c.startDrag(hit(a))
      if (orden === 'mover') c.moveDrag(vec(a))
      if (orden === 'soltar') c.endDrag()
      if (orden === 'tocar') a ? c.touch(hit(a), vec(b), vec(d)) : c.touch(null)
      if (orden === 'poner') c.poner(a)
      if (orden === 'sacudir') c.sacudir(a)
      if (orden === 'girar') c.root.goal = a
      if (orden === 'impulso') { c.root.goal = null; c.root.yawVel = THREE.MathUtils.clamp(c.root.yawVel + a, -9, 9) }
    }
    const g = this.giro; g.active = m.giro.active; g.dx += m.giro.dx; g.dy += m.giro.dy // se acumula: no todos los mensajes llegan a dar un paso
    for (let k = 0; k < (m.pasos ?? 1); k++) movida = c.update(m.pasos ? 1 / 60 + 1e-6 : m.dt, g) || movida
    if (!movida) return { quieta: c.idle && !g.active }
    const tex = m.tex ?? new Float32Array(c.texData.length), pos = m.pos ?? new Float32Array(c.pos.length)
    tex.set(c.texData); pos.set(c.pos)
    return { tex, pos, movida, quieta: c.idle, yaw: c.root.yaw, ms: performance.now() - t0 }
  }
}
