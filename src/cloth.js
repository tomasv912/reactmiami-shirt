import * as THREE from '../vendor/three.module.min.js' // ruta directa: el hilo de la simulación no ve el importmap

// Simulación de tela (XPBD con subpasos) sobre una malla liviana.
//  - Las aristas casi no se estiran: es lo que hace que se lea como tela y no como goma.
//  - Cada partícula recuerda su pose; cuánto la respeta depende de `loose` (0 = sujeta, 1 = ruedo).
//  - El aire frena mucho a la tela de frente y poco de canto.
//  - Vuelve por su peso, como un péndulo, no como un elástico; la fricción interna apaga la vibración.
//  - Cuello y puños (`rigid`) son piezas que se mueven enteras y conservan su forma.
//  - La tela choca contra sí misma, para que los pliegues no se crucen.
//  - Un torso invisible evita que el frente atraviese la espalda.
export const CM = 39 // centímetros por unidad: la camiseta mide unos 74 cm de alto
const SUB = 8, STEP = 1 / 60, H = STEP / SUB, RATE = 1 / STEP, THICK = 0.05
const mix = THREE.MathUtils.lerp, clamp = THREE.MathUtils.clamp, smooth = THREE.MathUtils.smoothstep
const V = THREE.Vector3
const MA = new Float64Array(9), w1 = new V(), a1 = new V(), b1 = new V(), q1 = new THREE.Quaternion()

export class Cloth {
  constructor(geometry, params) {
    this.params = params
    // glTF puede duplicar vértices: los volvemos a unir por posición
    const gp = geometry.attributes.position, gi = geometry.index.array, seen = new Map(), remap = [], src = []
    for (let i = 0; i < gp.count; i++) {
      const k = [gp.getX(i), gp.getY(i), gp.getZ(i)].map(v => Math.round(v * 1e5)).join()
      if (!seen.has(k)) { seen.set(k, src.length); src.push(i) }
      remap.push(seen.get(k))
    }
    const n = this.n = src.length; this.origen = src
    this.rest = new Float32Array(n * 3); this.loose = new Float32Array(n); this.sleeve = new Float32Array(n); this.rigid = new Float32Array(n); this.fold = new Float32Array(n)
    src.forEach((s, i) => {
      this.rest.set([gp.getX(s), gp.getY(s), gp.getZ(s)], i * 3)
      this.loose[i] = geometry.attributes._loose.getX(s); this.sleeve[i] = geometry.attributes._sleeve.getX(s)
      this.rigid[i] = geometry.attributes._rigid?.getX(s) ?? 0
    })
    this.pos = this.rest.slice(); this.old = this.rest.slice(); this.target = this.rest.slice(); this.before = this.rest.slice()
    this.vel = new Float32Array(n * 3); this.normal = new Float32Array(n * 3)
    this.tris = []
    for (let i = 0; i < gi.length; i += 3) { const t = [remap[gi[i]], remap[gi[i + 1]], remap[gi[i + 2]]]; if (new Set(t).size === 3) this.tris.push(...t) }
    this.tris = new Uint32Array(this.tris)
    this.buildConstraints()
    this.measure()
    this.buildPieces()

    // Marcos por partícula: orientan la malla fina
    this.quat = new Float32Array(n * 4); this.inv = new Float32Array(n * 4)
    this.computeNormals(this.rest); this.restNormal = this.normal.slice()
    this.buildTangents()
    this.frames(this.rest, this.inv, false)
    for (let i = 0; i < n; i++) for (let k = 0; k < 3; k++) this.inv[i * 4 + k] *= -1

    this.side = Math.ceil(Math.sqrt(n))
    this.texData = new Float32Array(this.side * this.side * 2 * 4)
    this.texture = new THREE.DataTexture(this.texData, this.side * 2, this.side, THREE.RGBAFormat, THREE.FloatType)
    this.root = { yaw: 0, yawVel: 0, pitch: 0, pitchTo: 0, off: new V(), offVel: new V() }
    this.matrix = new THREE.Matrix4()
    this.drag = null; this.hover = null; this.clock = 0
    this.forma = this.rest // la prenda como se modeló: a ella está atada la malla fina
    this.frames(this.pos, this.quat, true); this.upload()
  }

  // Otra pose de reposo: colgada de la percha (scripts/colgar.mjs). `pose`: las posiciones, en el orden de la malla original.
  colgar(pose, alto) {
    const R = this.rest = new Float32Array(this.n * 3), n = this.n; this.origen.forEach((s, i) => { for (let k = 0; k < 3; k++) R[i * 3 + k] = pose[s * 3 + k] })
    this.colgada = true; this.core.fill(0) // ya no hay un cuerpo adentro
    for (const A of ['pos', 'old', 'target', 'before']) this[A] = R.slice()
    for (let c = 0; c < this.cl.length; c++) { const a = this.ca3[c], b = this.cb3[c]; this.cl[c] = Math.hypot(R[a] - R[b], R[a + 1] - R[b + 1], R[a + 2] - R[b + 2]) }
    for (let i = 0; i < n; i++) { const d = Math.hypot(Math.max(0, Math.abs(R[i * 3]) - 0.45), Math.max(0, alto - 0.12 - Math.abs(R[i * 3]) * 0.4 - R[i * 3 + 1])); this.loose[i] = clamp(d / 1.5, 0, 1) ** 0.8 } // sujeta donde apoya, suelta hacia abajo
    for (const p of this.pieces) {
      const c = [0, 0, 0], l = p.ids.length; for (const i of p.ids) for (let k = 0; k < 3; k++) c[k] += R[i * 3 + k] / l
      p.ids.forEach((i, j) => { for (let k = 0; k < 3; k++) p.rel[j * 3 + k] = R[i * 3 + k] - c[k] })
    }
    this.computeNormals(this.pos); this.frames(this.pos, this.quat, true); this.upload()
  }

  buildConstraints() {
    const R = this.rest, T = this.tris, edges = new Map()
    const add = (a, b, c) => { const k = a < b ? a * 65536 + b : b * 65536 + a; edges.has(k) ? edges.get(k).push(c) : edges.set(k, [c]) }
    for (let i = 0; i < T.length; i += 3) { add(T[i], T[i + 1], T[i + 2]); add(T[i + 1], T[i + 2], T[i]); add(T[i + 2], T[i], T[i + 1]) }
    const A = [], B = [], L = [], C = [], len = (a, b) => Math.hypot(R[a * 3] - R[b * 3], R[a * 3 + 1] - R[b * 3 + 1], R[a * 3 + 2] - R[b * 3 + 2])
    this.adj = Array.from({ length: this.n }, () => [])
    for (const [k, opp] of edges) {
      const a = Math.floor(k / 65536), b = k % 65536
      this.adj[a].push(b); this.adj[b].push(a)
      A.push(a); B.push(b); L.push(len(a, b)); C.push(0)
      if (opp.length === 2 && opp[0] !== opp[1]) { A.push(opp[0]); B.push(opp[1]); L.push(len(opp[0], opp[1])); C.push(1) }
    }
    // Vecinos en una lista plana, ya multiplicados por 3
    this.start = new Uint32Array(this.n + 1); this.adj.forEach((l, i) => { this.start[i + 1] = this.start[i] + l.length }); this.link = Uint32Array.from(this.adj.flat(), j => j * 3)
    // Orden mezclado para que el error no se acumule siempre hacia el mismo lado
    const order = A.map((_, i) => i); let s = 7
    for (let i = order.length - 1; i > 0; i--) { s = (s * 16807) % 2147483647; const j = s % (i + 1);[order[i], order[j]] = [order[j], order[i]] }
    this.ca = Uint16Array.from(order, i => A[i]); this.cb = Uint16Array.from(order, i => B[i])
    this.ca3 = Uint32Array.from(this.ca, i => i * 3); this.cb3 = Uint32Array.from(this.cb, i => i * 3)
    this.cl = Float32Array.from(order, i => L[i]); this.ck = Uint8Array.from(order, i => C[i])
  }

  measure() {
    const R = this.rest; let W = 0, D = 0, lo = 1e9, hi = -1e9
    for (let i = 0; i < this.n; i++) {
      lo = Math.min(lo, R[i * 3 + 1]); hi = Math.max(hi, R[i * 3 + 1])
      if (this.sleeve[i] < 0.02) { W = Math.max(W, Math.abs(R[i * 3])); D = Math.max(D, Math.abs(R[i * 3 + 2])) }
    }
    this.height = hi - lo; this.W = W; this.D = D
    this.core = new Float32Array(this.n) // qué tan adentro puede entrar cada punto
    for (let i = 0; i < this.n; i++) {
      const q = Math.hypot(R[i * 3] / W, R[i * 3 + 2] / D)
      this.core[i] = this.sleeve[i] > 0.5 ? Math.min(q * 0.97, 0.98) : q * 0.8
    }
  }

  // Grupos conexos de partículas rígidas: cuello, puño izquierdo, puño derecho
  buildPieces() {
    const seen = new Uint8Array(this.n), R = this.rest; this.pieces = []
    for (let s = 0; s < this.n; s++) {
      if (seen[s] || this.rigid[s] < 0.5) continue
      const ids = [], queue = [s]; seen[s] = 1
      while (queue.length) { const i = queue.pop(); ids.push(i); for (const j of this.adj[i]) if (!seen[j] && this.rigid[j] >= 0.5) { seen[j] = 1; queue.push(j) } }
      if (ids.length < 6) continue
      const c = [0, 0, 0]; for (const i of ids) for (let k = 0; k < 3; k++) c[k] += R[i * 3 + k] / ids.length
      this.pieces.push({ ids: Uint32Array.from(ids), rel: Float32Array.from(ids.flatMap(i => [R[i * 3] - c[0], R[i * 3 + 1] - c[1], R[i * 3 + 2] - c[2]])), rot: new THREE.Quaternion() })
    }
  }

  // Shape matching (Müller 2016): busca el giro que mejor explica la pieza y lleva cada punto hacia ahí
  holdPiece(p, amount) {
    const P = this.pos, { ids, rel, rot } = p, n = ids.length, A = MA.fill(0); let cx = 0, cy = 0, cz = 0
    for (const i of ids) { cx += P[i * 3]; cy += P[i * 3 + 1]; cz += P[i * 3 + 2] }
    cx /= n; cy /= n; cz /= n
    for (let k = 0; k < n; k++) {
      const o = ids[k] * 3, x = P[o] - cx, y = P[o + 1] - cy, z = P[o + 2] - cz
      for (let c = 0; c < 3; c++) { const r = rel[k * 3 + c]; A[c * 3] += x * r; A[c * 3 + 1] += y * r; A[c * 3 + 2] += z * r }
    }
    for (let it = 0; it < 3; it++) {
      const w = w1.set(0, 0, 0); let d = 1e-9
      for (let c = 0; c < 3; c++) {
        const a = a1.set(+(c === 0), +(c === 1), +(c === 2)).applyQuaternion(rot), b = b1.set(A[c * 3], A[c * 3 + 1], A[c * 3 + 2])
        d += a.dot(b); w.add(a.cross(b))
      }
      w.multiplyScalar(1 / Math.abs(d)); const l = w.length(); if (l < 1e-6) break
      rot.premultiply(q1.setFromAxisAngle(w.multiplyScalar(1 / l), l)).normalize()
    }
    for (let k = 0; k < n; k++) {
      const o = ids[k] * 3, a = a1.fromArray(rel, k * 3).applyQuaternion(rot)
      P[o] += (a.x + cx - P[o]) * amount; P[o + 1] += (a.y + cy - P[o + 1]) * amount; P[o + 2] += (a.z + cz - P[o + 2]) * amount
    }
  }

  // Cuánto se está plegando la tela en cada punto: alimenta las arrugas finas del material
  measureFolds() {
    const P = this.pos, S = this.tmp ??= new Float32Array(this.n), C = this.cnt ??= new Uint8Array(this.n); S.fill(0); C.fill(0)
    for (let c = 0; c < this.ca.length; c++) {
      const i = this.ca[c], j = this.cb[c], a = i * 3, b = j * 3
      const x = P[a] - P[b], y = P[a + 1] - P[b + 1], z = P[a + 2] - P[b + 2], e = Math.max(0, 1 - Math.sqrt(x * x + y * y + z * z) / this.cl[c])
      S[i] += e; S[j] += e; C[i]++; C[j]++
    }
    for (let i = 0; i < this.n; i++) this.fold[i] += (smooth(S[i] / C[i], 0.004, 0.07) * (1 - this.rigid[i]) - this.fold[i]) * 0.2
  }

  computeNormals(P) {
    const N = this.normal, T = this.tris; N.fill(0)
    for (let i = 0; i < T.length; i += 3) {
      const a = T[i] * 3, b = T[i + 1] * 3, c = T[i + 2] * 3
      const ux = P[b] - P[a], uy = P[b + 1] - P[a + 1], uz = P[b + 2] - P[a + 2], vx = P[c] - P[a], vy = P[c + 1] - P[a + 1], vz = P[c + 2] - P[a + 2]
      const x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx
      for (const o of [a, b, c]) { N[o] += x; N[o + 1] += y; N[o + 2] += z }
    }
    for (let i = 0; i < N.length; i += 3) { const l = Math.sqrt(N[i] * N[i] + N[i + 1] * N[i + 1] + N[i + 2] * N[i + 2]) || 1; N[i] /= l; N[i + 1] /= l; N[i + 2] /= l }
  }

  buildTangents() {
    const e = new V(), n = new V(), d = new V(), R = this.rest
    this.tan = this.adj.map((list, i) => {
      n.fromArray(this.normal, i * 3); e.set(1, 0, 0); if (Math.abs(n.x) > 0.8) e.set(0, 0, 1)
      e.addScaledVector(n, -e.dot(n)).normalize()
      return list.map(j => d.fromArray(R, j * 3).sub(n.fromArray(R, i * 3)).dot(e))
    })
  }

  frames(P, out, relative) {
    const q = new THREE.Quaternion(), p = new THREE.Quaternion(), m = new THREE.Matrix4(), t = new V(), n = new V(), b = new V()
    for (let i = 0; i < this.n; i++) {
      t.set(0, 0, 0)
      const list = this.adj[i], w = this.tan[i], x = P[i * 3], y = P[i * 3 + 1], z = P[i * 3 + 2]
      for (let k = 0; k < list.length; k++) { const j = list[k] * 3; t.x += (P[j] - x) * w[k]; t.y += (P[j + 1] - y) * w[k]; t.z += (P[j + 2] - z) * w[k] }
      n.fromArray(this.normal, i * 3)
      t.addScaledVector(n, -t.dot(n)).normalize(); b.crossVectors(n, t)
      q.setFromRotationMatrix(m.makeBasis(t, b, n))
      if (relative) q.multiply(p.fromArray(this.inv, i * 4))
      q.toArray(out, i * 4)
    }
  }

  // Pesos de la malla fina: 8 partículas por vértice, buscadas por vecindad (una manga nunca se pega al torso)
  bind(geometry) {
    const p = geometry.attributes.position, nrm = geometry.attributes.normal, R = this.rest, K = 8, S = 0.12, grid = new Map()
    const key = (x, y, z) => x + ',' + y + ',' + z, c = v => Math.floor(v / S)
    for (let i = 0; i < this.n; i++) { const k = key(c(R[i * 3]), c(R[i * 3 + 1]), c(R[i * 3 + 2])); (grid.get(k) ?? grid.set(k, []).get(k)).push(i) }
    const near = this.adj.map((l, i) => { // dos anillos
      const s = new Set([i, ...l]); for (const j of l) for (const k of this.adj[j]) s.add(k); return [...s]
    })
    const idx = [0, 1].map(() => new Float32Array(p.count * 4)), wgt = [0, 1].map(() => new Float32Array(p.count * 4))
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), y = p.getY(i), z = p.getZ(i), nx = nrm.getX(i), ny = nrm.getY(i), nz = nrm.getZ(i)
      const d2 = j => (R[j * 3] - x) ** 2 + (R[j * 3 + 1] - y) ** 2 + (R[j * 3 + 2] - z) ** 2
      let best = -1, bd = 1e9
      for (let r = 1; best < 0 && r < 5; r++) for (let a = -r; a <= r; a++) for (let b = -r; b <= r; b++) for (let e = -r; e <= r; e++)
        for (const j of grid.get(key(c(x) + a, c(y) + b, c(z) + e)) ?? []) {
          const facing = this.restNormal[j * 3] * nx + this.restNormal[j * 3 + 1] * ny + this.restNormal[j * 3 + 2] * nz
          const d = d2(j) * (facing < 0 ? 4 : 1); if (d < bd) { bd = d; best = j }
        }
      const list = near[Math.max(best, 0)].map(j => [j, Math.sqrt(d2(j))]).sort((a, b) => a[1] - b[1])
      const far = (list[K] ?? list.at(-1))[1] * 1.001; let sum = 0
      const w = list.slice(0, K).map(([, d]) => { const v = (1 - d / far) ** 2; sum += v; return v })
      w.forEach((v, k) => { idx[k >> 2][i * 4 + k % 4] = list[k][0]; wgt[k >> 2][i * 4 + k % 4] = v / sum })
    }
    for (const k of [0, 1]) {
      geometry.setAttribute('cIdx' + k, new THREE.BufferAttribute(idx[k], 4))
      geometry.setAttribute('cWgt' + k, new THREE.BufferAttribute(wgt[k], 4))
    }
    return { idx, wgt }
  }

  upload() {
    const D = this.texData
    for (let i = 0; i < this.n; i++) {
      const o = i * 8, p = i * 3, q = i * 4
      // posición guardada como traslación: x' = R·x + t
      const qx = this.quat[q], qy = this.quat[q + 1], qz = this.quat[q + 2], qw = this.quat[q + 3], x = this.forma[p], y = this.forma[p + 1], z = this.forma[p + 2]
      const tx = 2 * (qy * z - qz * y), ty = 2 * (qz * x - qx * z), tz = 2 * (qx * y - qy * x)
      D[o] = this.pos[p] - (x + qw * tx + qy * tz - qz * ty); D[o + 1] = this.pos[p + 1] - (y + qw * ty + qz * tx - qx * tz); D[o + 2] = this.pos[p + 2] - (z + qw * tz + qx * ty - qy * tx)
      D[o + 3] = this.fold[i]
      D[o + 4] = qx; D[o + 5] = qy; D[o + 6] = qz; D[o + 7] = qw
    }
    this.texture.needsUpdate = true
  }

  raycast(ray) { return tocar(ray, this.pos, this.tris) }

  // Partículas alrededor de un punto, caminando por la superficie
  patch(hit, radius) {
    const out = [], seen = new Set([hit.i]), queue = [hit.i], p = new V()
    while (queue.length) {
      const i = queue.shift(), d = p.fromArray(this.pos, i * 3).distanceTo(hit.point)
      if (d > radius && out.length) continue
      out.push({ i, w: Math.max(0.05, 1 - smooth(d, 0, radius)) })
      for (const j of this.adj[i]) if (!seen.has(j)) { seen.add(j); queue.push(j) }
    }
    return out
  }

  startDrag(hit) {
    this.hover = null
    const items = this.patch(hit, this.params.agarre / CM).map(o => ({ ...o, from: new V().fromArray(this.pos, o.i * 3) }))
    this.drag = { items, start: hit.point.clone(), want: new V(), now: new V(), k: 0 }
  }
  moveDrag(point) {
    if (!this.drag) return
    const d = this.drag.want.subVectors(point, this.drag.start), l = d.length(), max = this.params.recorrido / CM
    if (l > 1e-5) d.multiplyScalar(max * Math.tanh(l / max) / l)
  }
  endDrag() { this.drag = null }

  // El cursor apoya apenas sobre la tela y la arrastra un poco
  touch(hit, motion, dir) {
    if (!hit) { this.hover = null; return }
    const h = this.hover ??= { motion: new V() }
    h.items = this.patch(hit, 0.2); h.motion.lerp(motion.clampLength(0, 2.5), 0.35); h.dir = dir.clone(); h.age = 0
  }

  update(dt, spin) {
    this.clock = Math.min(this.clock + dt, STEP * 3)
    let moved = false
    if (this.idle && !spin.active) { this.clock = 0; return false }
    while (this.clock >= STEP) { this.clock -= STEP; this.step(spin); moved = true }
    if (!moved) return false
    this.computeNormals(this.pos); this.frames(this.pos, this.quat, true); this.measureFolds(); this.upload()
    return true
  }

  // Pares de partículas que están cerca ahora pero no lo estaban en reposo. Se buscan una vez por paso.
  findContacts() {
    const P = this.pos, R = this.forma, n = this.n, S = 0.075, M = 4096
    const head = this.head ??= new Int32Array(M), next = this.next ??= new Int32Array(n); head.fill(-1)
    const A = this.hitA ??= new Uint32Array(6000), Z = this.hitB ??= new Uint32Array(6000), hash = (x, y, z) => ((x * 73856093) ^ (y * 19349663) ^ (z * 83492791)) & (M - 1)
    let c = 0
    for (let i = 0; i < n; i++) {
      const o = i * 3, X = Math.floor(P[o] / S), Y = Math.floor(P[o + 1] / S), W = Math.floor(P[o + 2] / S)
      for (let a = -1; a < 2; a++) for (let b = -1; b < 2; b++) for (let d = -1; d < 2; d++)
        for (let j = head[hash(X + a, Y + b, W + d)]; j >= 0 && c < 6000; j = next[j]) {
          const k = j * 3, x = P[o] - P[k], y = P[o + 1] - P[k + 1], z = P[o + 2] - P[k + 2]
          if (x * x + y * y + z * z > S * S) continue
          const u = R[o] - R[k], v = R[o + 1] - R[k + 1], w = R[o + 2] - R[k + 2]
          if (u * u + v * v + w * w > 0.0144) { A[c] = o; Z[c++] = k }
        }
      const h = hash(X, Y, W); next[i] = head[h]; head[h] = i
    }
    return c
  }

  // Brisa: ráfagas lentas que nunca se repiten igual y ondas que suben por la tela.
  // `a` ya viene multiplicada por la rigidez de la caída, así el recorrido no depende de los otros valores.
  blow(W, a) {
    if (!a) { if (this.t) { W.fill(0); this.t = 0 } return }
    const t = this.t = (this.t ?? 0) + STEP, P = this.pos, N = this.normal, sin = Math.sin
    const gust = 0.55 + 0.3 * sin(t * 0.43) + 0.25 * sin(t * 0.71 + 1.3) * sin(t * 0.19), ramp = a * Math.min(1, t / 3)
    const dx = 0.45 * sin(t * 0.31 + 0.6), dz = 0.5 * sin(t * 0.9) // la dirección va virando
    for (let i = 0, o = 0; i < this.n; i++, o += 3) {
      const l = this.loose[i], f = ramp * l * l, x = P[o], y = P[o + 1], z = P[o + 2]
      const wave = gust * (sin(x * 2.6 + y * 3.4 + t * 1.9) * 0.6 + sin(z * 4.1 - x * 3.7 + y * 2.2 + t * 2.7) * 0.4)
      W[o] = f * (N[o] * wave + dx * gust); W[o + 1] = f * N[o + 1] * wave; W[o + 2] = f * (N[o + 2] * wave + dz * gust)
    }
  }

  // Mirando hacia otro lado, de una: la pose y las velocidades giran enteras
  poner(yaw) {
    const r = this.root, d = yaw - r.yaw, c = Math.cos(d), s = Math.sin(d)
    for (const A of [this.pos, this.old, this.vel, this.target, this.before]) for (let o = 0; o < A.length; o += 3) { const x = A[o], z = A[o + 2]; A[o] = x * c + z * s; A[o + 2] = z * c - x * s }
    q1.setFromAxisAngle(a1.set(0, 1, 0), d); for (const p of this.pieces) p.rot.premultiply(q1) // el cuello y los puños recuerdan hacia dónde miran
    r.yaw = yaw; r.yawVel = 0; r.goal = null; this.still = 0
  }

  // Un sacudón leve: la prenda cabecea, vuelve a su lugar, y una ráfaga corta le revuelve la tela
  sacudir(fuerza) {
    const r = this.root; this.racha = fuerza; this.semilla = Math.random() * 6; this.lado = -(this.lado ?? 1); this.still = 0
    if (Math.abs(r.yawVel) < 0.6) { r.goal ??= r.yaw; r.yawVel += this.lado * 1.5 * fuerza } // si ya venía girando, no la frena
    r.offVel.y += 0.35 * fuerza
  }
  turbulencia(W, a) {
    const P = this.pos, N = this.normal, sin = Math.sin, s = this.semilla, t = this.rachaT = (this.racha > 0 ? this.rachaT ?? 0 : 0) + STEP; a *= this.racha
    for (let i = 0, o = 0; i < this.n; i++, o += 3) {
      const l = this.loose[i], x = P[o], y = P[o + 1], z = P[o + 2], f = a * l * (0.35 + 0.65 * l)
      const w = sin(x * 5.2 + y * 4.1 + t * 17 + s) * 0.6 + sin(z * 6.3 - x * 3.1 + y * 6.7 - t * 23 + s * 2) * 0.5
      W[o] += f * (N[o] * w + 0.3 * sin(y * 4 + t * 19 + s)); W[o + 1] += f * N[o + 1] * w; W[o + 2] += f * N[o + 2] * w
    }
    this.racha *= Math.exp(-STEP * 4.5); if (this.racha < 0.02) this.racha = this.rachaT = 0
  }

  // Quieta y sin nadie tocándola, no hay nada que calcular
  get idle() {
    const r = this.root
    return !this.params.brisa && !this.racha && this.still > 40 && !this.drag && !(this.hover?.fade > 0.02) && r.goal == null && Math.abs(r.yawVel) < 0.002 && Math.abs(r.pitchTo - r.pitch) < 0.0005
  }

  step(spin) {
    const { balanceo, doblado, memoria, amortiguacion, friccion, aire, cuello, brisa = 0 } = this.params, r = this.root, g = this.drag
    // Giro con peso: sigue al puntero sin saltos y frena solo
    if (spin.active) r.goal = null
    if (r.goal != null) { // giro pedido desde el panel, por el camino más corto
      const d = Math.atan2(Math.sin(r.goal - r.yaw), Math.cos(r.goal - r.yaw))
      r.yawVel += (clamp(d * 4, -4.5, 4.5) - r.yawVel) * 0.12
      if (Math.abs(d) < 0.004 && Math.abs(r.yawVel) < 0.02) r.goal = null
    } else if (spin.active) r.yawVel += (clamp(spin.dx / STEP, -9, 9) - r.yawVel) * 0.22
    else r.yawVel *= Math.exp(-STEP * 1.9)
    spin.dx = 0
    r.yaw += r.yawVel * STEP
    r.pitchTo = clamp(r.pitchTo + spin.dy, -0.45, 0.45); spin.dy = 0
    r.pitch += (r.pitchTo - r.pitch) * 0.12
    // Al tirar, el conjunto cede un poco
    if (this.colgada) r.pitchTo = 0, r.offVel.set(0, 0, 0) // de la percha solo gira
    const pull = new V(); if (g && !this.colgada) pull.copy(g.now).multiplyScalar(0.07)
    r.offVel.addScaledVector(pull.sub(r.off), 60 * STEP).multiplyScalar(Math.exp(-STEP * 11)); r.off.addScaledVector(r.offVel, STEP)
    this.before.set(this.target)
    this.matrix.makeRotationFromEuler(new THREE.Euler(r.pitch, r.yaw, 0)).setPosition(r.off)
    const e = this.matrix.elements, R = this.rest, T = this.target, n = this.n
    for (let i = 0; i < n * 3; i += 3) for (let k = 0; k < 3; k++) T[i + k] = e[k] * R[i] + e[4 + k] * R[i + 1] + e[8 + k] * R[i + 2] + e[12 + k]
    if (g) { g.now.lerp(g.want, 0.3); g.k = Math.min(1, g.k + 0.12) }
    const h = this.hover; if (h) { h.motion.multiplyScalar(0.86); if (++h.age > 90) h.fade = (h.fade ?? 1) * 0.97; else h.fade = 1 }

    const P = this.pos, O = this.old, U = this.vel, N = this.normal, L = this.loose, B = this.before
    const damp = amortiguacion, airN = aire, airT = airN * 0.15
    const bend = 1 / doblado / (H * H), stretch = 1e-7 / (H * H)
    const { ca3: ca, cb3: cb, cl, ck, core } = this, kb = 1 / (2 + bend), ks = 1 / (2 + stretch)
    const cos = Math.cos(-r.yaw), sin = Math.sin(-r.yaw)
    this.computeNormals(P)
    // Memoria local: cada punto tiende al desplazamiento de sus vecinos. Reparte los pliegues y deshace pellizcos.
    const M = this.local ??= new Float32Array(n * 3), local = memoria
    // Fricción interna: iguala la velocidad con la de los vecinos. Mata el temblor, deja vivir los pliegues.
    const F = this.mean ??= new Float32Array(n * 3), rub = friccion, caida = 2 * Math.PI / balanceo
    for (let i = 0, o = 0; i < n; i++, o += 3) {
      const from = this.start[i], to = this.start[i + 1], m = 1 / (to - from); let x = 0, y = 0, z = 0, a = 0, b = 0, c = 0
      for (let k = from; k < to; k++) { const j = this.link[k]; x += U[j]; y += U[j + 1]; z += U[j + 2]; a += P[j] - B[j]; b += P[j + 1] - B[j + 1]; c += P[j + 2] - B[j + 2] }
      F[o] = x * m; F[o + 1] = y * m; F[o + 2] = z * m; M[o] = a * m; M[o + 1] = b * m; M[o + 2] = c * m
    }
    for (let i = 0; i < n * 3; i++) U[i] += (F[i] - U[i]) * rub
    // Constantes por partícula: se calculan una vez por paso, no por subpaso
    const KK = this.kk ??= new Float32Array(n), CC = this.cc ??= new Float32Array(n), DD = this.dd ??= new Float32Array(n), brake = 1 - Math.exp(-airN * H)
    for (let i = 0; i < n; i++) {
      const w = mix(48, caida * (1 + 0.4 * this.sleeve[i]), smooth(L[i], 0, 0.75) ** 0.45)
      KK[i] = w * w; CC[i] = damp + (1 - smooth(L[i], 0, 0.35)) * 60; DD[i] = 1 / (1 + H * (CC[i] + airT) + H * H * (KK[i] + local))
    }
    const W = this.wind ??= new Float32Array(n * 3); this.blow(W, brisa / CM * caida * caida)
    if (this.racha) { if (!brisa) { W.fill(0); this.t = 1 } this.turbulencia(W, 5 / CM * caida * caida) }
    let fast = 0
    const contacts = this.findContacts(), A = this.hitA, Z = this.hitB, T2 = THICK * THICK
    for (let s = 1; s <= SUB; s++) {
      const f = s / SUB
      for (let i = 0, o = 0; i < n; i++, o += 3) {
        const k = KK[i], c = CC[i], den = DD[i], vd = (U[o] * N[o] + U[o + 1] * N[o + 1] + U[o + 2] * N[o + 2]) * brake
        for (let a = o; a < o + 3; a++) {
          const p = O[a] = P[a], d = T[a] - B[a], t = B[a] + d * f - p
          U[a] = (U[a] - vd * N[a] + H * (k * t + local * (t + M[a]) + c * d * RATE + W[a])) * den
        }
      }
      if (h) for (const { i, w } of h.items) {
        const o = i * 3, a = w * h.fade * Math.min(1, L[i] * 3)
        for (let k = 0; k < 3; k++) { const m = k ? k === 1 ? 'y' : 'z' : 'x'; U[o + k] += H * a * (h.dir[m] * 12 + (h.motion[m] - U[o + k]) * 9) }
      }
      for (let i = 0; i < n * 3; i++) P[i] += U[i] * H
      if (g) for (const { i, w, from } of g.items) {
        const o = i * 3, a = w * 0.3 * g.k
        P[o] += (from.x + g.now.x - P[o]) * a; P[o + 1] += (from.y + g.now.y - P[o + 1]) * a; P[o + 2] += (from.z + g.now.z - P[o + 2]) * a
      }
      for (let c = 0; c < ca.length; c++) {
        const a = ca[c], b = cb[c], x = P[a] - P[b], y = P[a + 1] - P[b + 1], z = P[a + 2] - P[b + 2]
        const l = Math.sqrt(x * x + y * y + z * z) || 1e-9, m = (cl[c] - l) / l * (ck[c] ? kb : ks)
        P[a] += x * m; P[a + 1] += y * m; P[a + 2] += z * m; P[b] -= x * m; P[b + 1] -= y * m; P[b + 2] -= z * m
      }
      for (let c = 0; c < contacts; c++) {
        const a = A[c], b = Z[c], x = P[a] - P[b], y = P[a + 1] - P[b + 1], z = P[a + 2] - P[b + 2], q = x * x + y * y + z * z
        if (q >= T2 || q < 1e-12) continue
        const l = Math.sqrt(q), m = (THICK - l) / l * 0.4
        P[a] += x * m; P[a + 1] += y * m; P[a + 2] += z * m; P[b] -= x * m; P[b + 1] -= y * m; P[b + 2] -= z * m
      }
      for (const p of this.pieces) this.holdPiece(p, cuello)
      // Torso invisible (en el espacio que gira con la camiseta)
      for (let i = 0, o = 0; i < n; i++, o += 3) {
        const x = P[o] - r.off.x, z = P[o + 2] - r.off.z - Math.sin(r.pitch) * R[o + 1]
        const u = (x * cos + z * sin) / this.W, v = (-x * sin + z * cos) / this.D, q = Math.sqrt(u * u + v * v), min = core[i]
        if (q < min && q > 1e-4) {
          const m = (min / q - 1) * 0.5, du = u * m * this.W, dv = v * m * this.D
          P[o] += du * cos - dv * sin; P[o + 2] += du * sin + dv * cos
        }
      }
      for (let i = 0; i < n * 3; i++) U[i] = (P[i] - O[i]) / H
      fast = 0
      for (let o = 0; o < n * 3; o += 3) { const q = U[o] * U[o] + U[o + 1] * U[o + 1] + U[o + 2] * U[o + 2]; if (q > fast) fast = q; if (q > 49) { const m = 7 / Math.sqrt(q); U[o] *= m; U[o + 1] *= m; U[o + 2] *= m } }
    }
    this.still = fast < 0.0004 ? (this.still ?? 0) + 1 : 0
  }
}

// Primer triángulo que cruza el rayo
export function tocar(ray, P, T) {
  const a = new V(), b = new V(), c = new V(), h = new V(); let best = null, bd = 1e9
  for (let i = 0; i < T.length; i += 3) {
    if (!ray.intersectTriangle(a.fromArray(P, T[i] * 3), b.fromArray(P, T[i + 1] * 3), c.fromArray(P, T[i + 2] * 3), false, h)) continue
    const d = h.distanceToSquared(ray.origin)
    if (d < bd) { bd = d; best = { point: h.clone(), i: T[i] } }
  }
  return best
  }

// Inyecta la deformación en cualquier material de three (también en el de sombras)
export function drape(material, cloth, shade = true) {
  material.onBeforeCompile = s => {
    s.uniforms.uCloth = { value: cloth.texture }
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>
      uniform highp sampler2D uCloth;
      attribute vec4 cIdx0, cIdx1, cWgt0, cWgt1;
      ${shade ? 'attribute float _ao; varying float vAo, vPliegue; float pliegue;' : ''}
      vec3 qrot(vec4 q, vec3 v) { return v + 2.0 * cross(q.xyz, cross(q.xyz, v) + q.w * v); }
      void clothAdd(float i, float w, vec3 p, vec3 n, inout vec3 op, inout vec3 on) {
        int k = int(i + 0.5), s = ${cloth.side};
        ivec2 c = ivec2((k % s) * 2, k / s);
        vec4 q = texelFetch(uCloth, c + ivec2(1, 0), 0);
        op += w * (qrot(q, p) + texelFetch(uCloth, c, 0).xyz); on += w * qrot(q, n);${shade ? ' pliegue += w * texelFetch(uCloth, c, 0).w;' : ''}
      }
      void clothAll(vec3 p, vec3 n, out vec3 op, out vec3 on) {
        op = on = vec3(0.0);${shade ? ' pliegue = 0.0;' : ''}
        for (int i = 0; i < 4; i++) { clothAdd(cIdx0[i], cWgt0[i], p, n, op, on); clothAdd(cIdx1[i], cWgt1[i], p, n, op, on); }
      }`)
      .replace('#include <beginnormal_vertex>', `vec3 clothP, objectNormal; clothAll(position, normal, clothP, objectNormal);
        #ifdef USE_TANGENT
          vec3 objectTangent = tangent.xyz;
        #endif`)
      .replace('#include <begin_vertex>', shade ? 'vec3 transformed = clothP; vAo = _ao; vPliegue = pliegue;' : 'vec3 clothN, transformed; clothAll(position, normal, transformed, clothN);')
    if (shade) s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vAo, vPliegue;')
      .replace('#include <aomap_fragment>', `#include <aomap_fragment>
        { float o = pow(clamp(vAo, 0.0, 1.0), 1.6), inner = gl_FrontFacing ? 1.0 : 0.22; // el interior casi no recibe luz
          reflectedLight.indirectDiffuse *= o * inner; reflectedLight.indirectSpecular *= o * inner;
          reflectedLight.directDiffuse *= mix(1.0, o, 0.6) * inner; reflectedLight.directSpecular *= o * inner; }`)
  }
  material.customProgramCacheKey = () => 'tela' + shade + cloth.side
  return material
}
