import * as THREE from 'three'

// Wiggle bones automáticos.
// El torso y cada manga son un "tubo" de huesos (anillos x columnas). Cada hueso es una partícula
// con resorte hacia su pose de reposo, acoplada a sus vecinos; la orientación sale de la red.
const V = THREE.Vector3
const clamp = THREE.MathUtils.clamp, lerp = THREE.MathUtils.lerp, smooth = THREE.MathUtils.smoothstep
const DT = 1 / 120
const a = new V(), b = new V(), c = new V(), e = new V(), m4 = new THREE.Matrix4()

class Tube {
  constructor({ origin, dir, length, u, v, ru, rv, levels, cols, freq, side = 0 }) {
    Object.assign(this, { origin, dir, length, u, v, ru, rv, levels, cols, freq, side, start: 0 })
  }
  // 4 huesos y pesos bilineales para un punto en reposo
  influences(p) {
    a.subVectors(p, this.origin)
    const t = clamp(a.dot(this.dir) / this.length, 0, 1) * (this.levels - 1)
    let th = Math.atan2(a.dot(this.v) / this.rv, a.dot(this.u) / this.ru) / (Math.PI * 2) * this.cols
    if (th < 0) th += this.cols
    const l = Math.min(Math.floor(t), this.levels - 2), k = Math.floor(th) % this.cols, k2 = (k + 1) % this.cols
    const ft = smooth(t - l, 0, 1), fk = th - Math.floor(th)
    const id = (x, y) => this.start + x * this.cols + y
    return [[id(l, k), (1 - ft) * (1 - fk)], [id(l, k2), (1 - ft) * fk], [id(l + 1, k), ft * (1 - fk)], [id(l + 1, k2), ft * fk]]
  }
}

// Mide la camiseta y decide dónde van los tubos.
function layout(points, size) {
  const top = size.y / 2
  const slices = Array.from({ length: 10 }, () => 0)
  for (const p of points) {
    const s = Math.floor(((p.y + top) / size.y - 0.06) / 0.034)
    if (s >= 0 && s < 10) slices[s] = Math.max(slices[s], Math.abs(p.x))
  }
  const W = slices.filter(Boolean).sort((x, y) => x - y)[Math.floor(slices.filter(Boolean).length / 2)] || size.x / 2
  let D = 0
  for (const p of points) if (Math.abs(p.x) < W) D = Math.max(D, Math.abs(p.z))
  const tubes = [new Tube({
    origin: new V(0, top, 0), dir: new V(0, -1, 0), length: size.y, u: new V(1, 0, 0), v: new V(0, 0, 1),
    ru: W, rv: D || 0.1, levels: 7, cols: 12, freq: l => lerp(30, 7.5, Math.pow(l, 0.55)),
  })]
  const reach = size.x / 2
  if (reach > W * 1.18) for (const side of [1, -1]) {
    const mean = (lo, hi) => {
      const out = new V(); let n = 0
      for (const p of points) if (p.x * side > lo && p.x * side < hi) { out.add(p); n++ }
      return n ? out.divideScalar(n) : null
    }
    const span = reach - W, root = mean(W + span * 0.05, W + span * 0.3), tip = mean(W + span * 0.75, reach * 1.01)
    if (!root || !tip) continue
    const dir = tip.clone().sub(root).normalize()
    let far = 0, r = 0
    for (const p of points) if (p.x * side > W + span * 0.3) far = Math.max(far, a.subVectors(p, root).dot(dir))
    const origin = root.clone().addScaledVector(dir, -span * 0.15), length = far + span * 0.15
    const v = new V(0, 0, 1).addScaledVector(dir, -dir.z).normalize(), u = new V().crossVectors(v, dir).normalize()
    for (const p of points) if (p.x * side > W + span * 0.3) r = Math.max(r, Math.abs(a.subVectors(p, origin).dot(u)))
    tubes.push(new Tube({ origin, dir, length, u, v, ru: r || 0.1, rv: Math.min(D, r) || 0.1, levels: 4, cols: 8, side, freq: l => lerp(24, 10, l) }))
  }
  return { tubes, W, reach }
}

export class WiggleRig {
  constructor(geometries, size, params) {
    this.params = params
    const points = []
    for (const g of geometries) {
      const p = g.attributes.position, step = Math.max(1, Math.floor(p.count / 40000))
      for (let i = 0; i < p.count; i += step) points.push(new V().fromBufferAttribute(p, i))
    }
    const { tubes, W, reach } = layout(points, size)
    Object.assign(this, { tubes, W, reach, size })
    let count = 0
    for (const t of tubes) { t.start = count; count += t.levels * t.cols }
    this.count = count

    // Posición de reposo de cada hueso: promedio de la tela que controla
    const sum = Array.from({ length: count }, () => new V()), mass = new Float32Array(count)
    for (const p of points) for (const [i, w] of this.influences(p)) { sum[i].addScaledVector(p, w); mass[i] += w }
    this.nodes = []
    for (const t of tubes) for (let l = 0; l < t.levels; l++) for (let k = 0; k < t.cols; k++) {
      const i = t.start + l * t.cols + k, th = k / t.cols * Math.PI * 2, f = l / (t.levels - 1)
      const rest = mass[i] > 1e-3 ? sum[i].divideScalar(mass[i]) : t.origin.clone()
        .addScaledVector(t.dir, f * t.length).addScaledVector(t.u, Math.cos(th) * t.ru).addScaledVector(t.v, Math.sin(th) * t.rv)
      const at = (x, y) => t.start + clamp(x, 0, t.levels - 1) * t.cols + (y + t.cols) % t.cols
      this.nodes.push({
        tube: t, rest, w0: t.freq(f), pos: rest.clone(), vel: new V(), target: rest.clone(), tv: new V(), disp: new V(), acc: new V(),
        up: l ? at(l - 1, k) : -1, down: at(l + 1, k), left: at(l, k - 1), right: at(l, k + 1), prev: at(l - 1, k),
        near: [at(l, k - 1), at(l, k + 1), ...(l ? [at(l - 1, k)] : []), ...(l < t.levels - 1 ? [at(l + 1, k)] : [])],
        len: 0, qInv: new THREE.Quaternion(), phase: i * 2.399, hold: 0,
      })
    }
    for (const n of this.nodes) {
      if (n.up >= 0) n.len = n.rest.distanceTo(this.nodes[n.up].rest)
      this.frame(n, 'rest', n.qInv); n.qInv.invert()
    }
    for (const t of tubes) if (t.side) t.anchor = tubes[0].influences(t.origin)

    // Huesos reales de three.js, en espacio mundo
    this.group = new THREE.Group()
    this.bones = this.nodes.map(n => { const o = new THREE.Bone(); o.position.copy(n.rest); this.group.add(o); return o })
    this.group.updateMatrixWorld(true)
    this.skeleton = new THREE.Skeleton(this.bones)

    // Cuerpo rígido que sostiene todo
    this.root = { yaw: 0, yawVel: 0, pitch: 0, pitchVel: 0, off: new V(), offVel: new V(), roll: 0, rollVel: 0 }
    this.matrix = new THREE.Matrix4()
    this.grab = null
    this.time = 0
    this.acc = 0
    this.buildHelper()
  }

  influences(p) {
    const torso = this.tubes[0].influences(p)
    const sleeve = this.tubes.find(t => t.side && t.side === Math.sign(p.x))
    if (!sleeve) return torso
    const span = this.reach - this.W, x = smooth(Math.abs(p.x), this.W - span * 0.08, this.W + span * 0.3)
    // Un ruedo acampanado puede ser tan ancho como el hombro: solo cuenta lo que está cerca del eje de la manga
    a.subVectors(p, sleeve.origin)
    const s = x * (1 - smooth(Math.abs(a.dot(sleeve.u)), sleeve.ru * 1.25, sleeve.ru * 1.9))
    if (s <= 0) return torso
    const out = sleeve.influences(p).map(([i, w]) => [i, w * s])
    return s >= 1 ? out : out.concat(torso.map(([i, w]) => [i, w * (1 - s)]))
  }

  // Escribe skinIndex / skinWeight (4 huesos por vértice)
  bind(geometry) {
    const pos = geometry.attributes.position, idx = new Uint16Array(pos.count * 4), wgt = new Float32Array(pos.count * 4), p = new V()
    for (let i = 0; i < pos.count; i++) {
      const inf = this.influences(p.fromBufferAttribute(pos, i)).sort((x, y) => y[1] - x[1]).slice(0, 4)
      const total = inf.reduce((s, x) => s + x[1], 0) || 1
      inf.forEach(([j, w], k) => { idx[i * 4 + k] = j; wgt[i * 4 + k] = w / total })
    }
    geometry.setAttribute('skinIndex', new THREE.BufferAttribute(idx, 4))
    geometry.setAttribute('skinWeight', new THREE.BufferAttribute(wgt, 4))
  }

  // Marco local de la tela: hacia abajo y alrededor
  frame(n, key, out) {
    const N = this.nodes
    a.subVectors(N[n.down][key], N[n.prev][key]).normalize()
    b.subVectors(N[n.right][key], N[n.left][key])
    b.addScaledVector(a, -b.dot(a)).normalize()
    c.crossVectors(b, a)
    if (c.lengthSq() < 0.5) return out.identity()
    return out.setFromRotationMatrix(m4.makeBasis(b, a.negate(), c.negate()))
  }

  startGrab(point) {
    // La tela cercana sigue al dedo; la lejana, por acoplamiento
    const R = 0.17
    this.grab = { start: point.clone(), to: point.clone(), items: [] }
    this.nodes.forEach(n => {
      const w = Math.exp(-n.pos.distanceToSquared(point) / (R * R))
      if (w > 0.02) this.grab.items.push({ n, w, from: n.pos.clone() })
    })
  }
  moveGrab(point) {
    if (!this.grab) return
    a.subVectors(point, this.grab.start)
    const l = a.length(), max = 0.55
    if (l > 1e-5) a.multiplyScalar(max * Math.tanh(l / max) / l) // resistencia progresiva
    this.grab.to.copy(this.grab.start).add(a)
  }
  endGrab() { this.grab = null }

  poke(point, dir, power, R = 0.16) {
    for (const n of this.nodes) n.vel.addScaledVector(dir, power * Math.exp(-n.pos.distanceToSquared(point) / (R * R)))
  }
  shake() {
    const r = this.root
    r.rollVel += (Math.random() < 0.5 ? -1 : 1) * 5; r.offVel.y += 1.6; r.yawVel += (Math.random() - 0.5) * 9
  }

  update(dt, spin) {
    this.acc = Math.min(this.acc + dt, 0.05)
    while (this.acc >= DT) { this.step(spin); this.acc -= DT }
    const q = new THREE.Quaternion()
    this.nodes.forEach((n, i) => {
      const o = this.bones[i]
      o.position.copy(n.pos)
      o.quaternion.copy(this.frame(n, 'pos', q)).multiply(n.qInv)
    })
    this.group.updateMatrixWorld(true)
    if (this.helper.visible) this.updateHelper()
  }

  step(spin) {
    const { rigidez, rebote, viento } = this.params, r = this.root, g = this.grab, N = this.nodes
    this.time += DT
    // Raíz: inercia al girar + resorte que la devuelve al centro
    if (spin.active) { r.yawVel += (spin.dyaw / DT * 0.12 - r.yawVel) * 0.12; r.yaw += spin.dyaw * 0.12; spin.dyaw *= 0.88; r.pitch += spin.dpitch * 0.12; spin.dpitch *= 0.88 }
    else { r.yaw += (r.yawVel + spin.idle) * DT; r.yawVel *= Math.exp(-DT * 1.7); r.pitchVel += (-r.pitch * 40 - r.pitchVel * 7) * DT; r.pitch += r.pitchVel * DT }
    r.pitch = clamp(r.pitch, -0.6, 0.6)
    r.rollVel += (-r.roll * 90 - r.rollVel * 5) * DT; r.roll += r.rollVel * DT
    a.set(0, 0, 0)
    if (g) a.subVectors(g.to, g.start).multiplyScalar(0.16)
    r.offVel.addScaledVector(a.sub(r.off), 90 * DT).multiplyScalar(Math.exp(-DT * 6)); r.off.addScaledVector(r.offVel, DT)
    this.matrix.makeRotationFromEuler(new THREE.Euler(r.pitch, r.yaw, r.roll, 'XYZ')).setPosition(r.off)

    for (const n of N) n.disp.subVectors(n.pos, n.target)
    for (const t of this.tubes) if (t.side) {
      t.shift ??= new V(); t.shift.set(0, 0, 0)
      for (const [i, w] of t.anchor) t.shift.addScaledVector(N[i].disp, w)
    }
    for (const n of N) {
      a.copy(n.rest).applyMatrix4(this.matrix)
      if (n.tube.shift) a.add(n.tube.shift)
      n.tv.subVectors(a, n.target).divideScalar(DT); n.target.copy(a)
      n.disp.subVectors(n.pos, n.target)
      n.hold = 0
    }
    if (g) for (const it of g.items) it.n.hold = it.w
    const zeta = lerp(0.42, 0.05, rebote)
    for (const n of N) {
      const w = n.w0 * Math.sqrt(rigidez)
      n.acc.copy(n.disp).multiplyScalar(-w * w * (1 - n.hold * 0.8)).addScaledVector(a.subVectors(n.tv, n.vel), 2 * zeta * w)
      for (const j of n.near) n.acc.addScaledVector(a.subVectors(N[j].disp, n.disp), 110 * rigidez)
      const soft = clamp(1 - (n.w0 - 7) / 20, 0, 1), t = this.time
      n.acc.x += viento * soft * 5 * Math.sin(t * 1.3 + n.rest.y * 5)
      n.acc.z += viento * soft * 9 * (Math.sin(t * 1.9 + n.rest.x * 6 + n.rest.y * 4) + 0.5 * Math.sin(t * 3.7 + n.rest.x * 11))
    }
    if (g) for (const { n, w, from } of g.items) {
      a.subVectors(g.to, g.start).multiplyScalar(Math.min(1, w * 1.25)).add(from).sub(n.pos)
      n.acc.addScaledVector(a, 900 * w).addScaledVector(n.vel, -34 * w)
    }
    for (const n of N) { n.vel.addScaledVector(n.acc, DT); n.pos.addScaledVector(n.vel, DT) }
    // Límite de estiramiento para que nunca se rompa la malla
    for (const n of N) if (n.up >= 0 && n.len > 1e-4) {
      a.subVectors(n.pos, N[n.up].pos)
      const l = a.length() || 1e-6, L = clamp(l, n.len * 0.55, n.len * 1.7)
      if (L !== l) { b.copy(a).multiplyScalar((L - l) / l * 0.5); n.pos.add(b); n.vel.addScaledVector(b, 0.3 / DT) }
    }
  }

  buildHelper() {
    const links = []
    this.nodes.forEach((n, i) => { if (n.up >= 0) links.push(n.up, i); links.push(i, n.right) })
    this.links = links
    const line = new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(new Float32Array(links.length * 3), 3))
    const dots = new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(new Float32Array(this.count * 3), 3))
    this.helper = new THREE.Group()
    this.helper.add(
      new THREE.LineSegments(line, new THREE.LineBasicMaterial({ color: '#0b2d3a', transparent: true, opacity: 0.55, depthTest: false })),
      new THREE.Points(dots, new THREE.PointsMaterial({ color: '#0b2d3a', size: 7, sizeAttenuation: false, depthTest: false })))
    this.helper.children.forEach(o => { o.frustumCulled = false; o.renderOrder = 5 })
    this.helper.visible = false
  }
  updateHelper() {
    const [line, dots] = this.helper.children.map(o => o.geometry.attributes.position)
    this.links.forEach((n, i) => line.setXYZ(i, ...this.nodes[n].pos))
    this.nodes.forEach((n, i) => dots.setXYZ(i, ...n.pos))
    line.needsUpdate = dots.needsUpdate = true
  }
}
