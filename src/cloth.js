import * as THREE from 'three'

// Simulación de tela (XPBD con subpasos) sobre una malla liviana.
//  - Las aristas casi no se estiran: es lo que hace que se lea como tela y no como goma.
//  - Cada partícula recuerda su pose; cuánto la respeta depende de `loose` (0 = sujeta, 1 = ruedo).
//  - El aire frena mucho a la tela de frente y poco de canto.
//  - Un torso invisible evita que el frente atraviese la espalda.
const SUB = 8, STEP = 1 / 60, H = STEP / SUB
const mix = THREE.MathUtils.lerp, clamp = THREE.MathUtils.clamp, smooth = THREE.MathUtils.smoothstep
const V = THREE.Vector3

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
    const n = this.n = src.length
    this.rest = new Float32Array(n * 3); this.loose = new Float32Array(n); this.sleeve = new Float32Array(n)
    src.forEach((s, i) => {
      this.rest.set([gp.getX(s), gp.getY(s), gp.getZ(s)], i * 3)
      this.loose[i] = geometry.attributes._loose.getX(s); this.sleeve[i] = geometry.attributes._sleeve.getX(s)
    })
    this.pos = this.rest.slice(); this.old = this.rest.slice(); this.target = this.rest.slice(); this.before = this.rest.slice()
    this.vel = new Float32Array(n * 3); this.normal = new Float32Array(n * 3)
    this.tris = []
    for (let i = 0; i < gi.length; i += 3) { const t = [remap[gi[i]], remap[gi[i + 1]], remap[gi[i + 2]]]; if (new Set(t).size === 3) this.tris.push(...t) }
    this.tris = new Uint32Array(this.tris)
    this.buildConstraints()
    this.measure()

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
    this.frames(this.pos, this.quat, true); this.upload()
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
    // Orden mezclado para que el error no se acumule siempre hacia el mismo lado
    const order = A.map((_, i) => i); let s = 7
    for (let i = order.length - 1; i > 0; i--) { s = (s * 16807) % 2147483647; const j = s % (i + 1);[order[i], order[j]] = [order[j], order[i]] }
    this.ca = Uint16Array.from(order, i => A[i]); this.cb = Uint16Array.from(order, i => B[i])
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

  computeNormals(P) {
    const N = this.normal, T = this.tris; N.fill(0)
    for (let i = 0; i < T.length; i += 3) {
      const a = T[i] * 3, b = T[i + 1] * 3, c = T[i + 2] * 3
      const ux = P[b] - P[a], uy = P[b + 1] - P[a + 1], uz = P[b + 2] - P[a + 2], vx = P[c] - P[a], vy = P[c + 1] - P[a + 1], vz = P[c + 2] - P[a + 2]
      const x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx
      for (const o of [a, b, c]) { N[o] += x; N[o + 1] += y; N[o + 2] += z }
    }
    for (let i = 0; i < N.length; i += 3) { const l = Math.hypot(N[i], N[i + 1], N[i + 2]) || 1; N[i] /= l; N[i + 1] /= l; N[i + 2] /= l }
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
  }

  upload() {
    const D = this.texData
    for (let i = 0; i < this.n; i++) {
      const o = i * 8, p = i * 3, q = i * 4
      // posición guardada como traslación: x' = R·x + t
      const qx = this.quat[q], qy = this.quat[q + 1], qz = this.quat[q + 2], qw = this.quat[q + 3], x = this.rest[p], y = this.rest[p + 1], z = this.rest[p + 2]
      const tx = 2 * (qy * z - qz * y), ty = 2 * (qz * x - qx * z), tz = 2 * (qx * y - qy * x)
      D[o] = this.pos[p] - (x + qw * tx + qy * tz - qz * ty); D[o + 1] = this.pos[p + 1] - (y + qw * ty + qz * tx - qx * tz); D[o + 2] = this.pos[p + 2] - (z + qw * tz + qx * ty - qy * tx)
      D[o + 4] = qx; D[o + 5] = qy; D[o + 6] = qz; D[o + 7] = qw
    }
    this.texture.needsUpdate = true
  }

  raycast(ray) {
    const P = this.pos, T = this.tris, a = new V(), b = new V(), c = new V(), h = new V(); let best = null, bd = 1e9
    for (let i = 0; i < T.length; i += 3) {
      if (!ray.intersectTriangle(a.fromArray(P, T[i] * 3), b.fromArray(P, T[i + 1] * 3), c.fromArray(P, T[i + 2] * 3), false, h)) continue
      const d = h.distanceToSquared(ray.origin)
      if (d < bd) { bd = d; best = { point: h.clone(), i: T[i] } }
    }
    return best
  }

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
    const items = this.patch(hit, 0.17).map(o => ({ ...o, from: new V().fromArray(this.pos, o.i * 3) }))
    this.drag = { items, start: hit.point.clone(), want: new V(), now: new V(), k: 0 }
  }
  moveDrag(point) {
    if (!this.drag) return
    const d = this.drag.want.subVectors(point, this.drag.start), l = d.length(), max = 0.5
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
    while (this.clock >= STEP) { this.clock -= STEP; this.step(spin); moved = true }
    if (!moved) return
    this.computeNormals(this.pos); this.frames(this.pos, this.quat, true); this.upload()
  }

  step(spin) {
    const { soltura, amortiguacion } = this.params, r = this.root, g = this.drag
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
    const pull = new V(); if (g) pull.copy(g.now).multiplyScalar(0.07)
    r.offVel.addScaledVector(pull.sub(r.off), 60 * STEP).multiplyScalar(Math.exp(-STEP * 11)); r.off.addScaledVector(r.offVel, STEP)
    this.before.set(this.target)
    this.matrix.makeRotationFromEuler(new THREE.Euler(r.pitch, r.yaw, 0)).setPosition(r.off)
    const e = this.matrix.elements, R = this.rest, T = this.target, n = this.n
    for (let i = 0; i < n * 3; i += 3) for (let k = 0; k < 3; k++) T[i + k] = e[k] * R[i] + e[4 + k] * R[i + 1] + e[8 + k] * R[i + 2] + e[12 + k]
    if (g) { g.now.lerp(g.want, 0.3); g.k = Math.min(1, g.k + 0.12) }
    const h = this.hover; if (h) { h.motion.multiplyScalar(0.86); if (++h.age > 90) h.fade = (h.fade ?? 1) * 0.97; else h.fade = 1 }

    const P = this.pos, O = this.old, U = this.vel, N = this.normal, L = this.loose, B = this.before
    const damp = mix(0.5, 5, amortiguacion), airN = mix(1.5, 7, amortiguacion), airT = airN * 0.12
    const bend = 1 / mix(5000, 900, soltura) / (H * H), stretch = 1e-7 / (H * H)
    const cos = Math.cos(-r.yaw), sin = Math.sin(-r.yaw)
    this.computeNormals(P)
    // Memoria local: cada punto tiende al desplazamiento de sus vecinos. Reparte los pliegues y deshace pellizcos.
    const M = this.local ??= new Float32Array(n * 3), local = mix(900, 260, soltura)
    for (let i = 0, o = 0; i < n; i++, o += 3) {
      const l = this.adj[i]
      for (let k = 0; k < 3; k++) { let m = 0; for (const j of l) m += P[j * 3 + k] - B[j * 3 + k]; M[o + k] = m / l.length }
    }
    for (let s = 1; s <= SUB; s++) {
      const f = s / SUB
      for (let i = 0, o = 0; i < n; i++, o += 3) {
        const l = L[i], w = mix(48, mix(6.5, 2.6, soltura), smooth(l, 0, 0.75) ** 0.45), k = w * w, c = damp + (1 - smooth(l, 0, 0.35)) * 60
        const vd = U[o] * N[o] + U[o + 1] * N[o + 1] + U[o + 2] * N[o + 2], den = 1 / (1 + H * (c + airT) + H * H * (k + local))
        for (let a = 0; a < 3; a++) {
          O[o + a] = P[o + a]
          const t = mix(B[o + a], T[o + a], f), tv = (T[o + a] - B[o + a]) / STEP
          U[o + a] = (U[o + a] - vd * N[o + a] * (1 - Math.exp(-airN * H)) + H * (k * (t - P[o + a]) + local * (t + M[o + a] - P[o + a]) + c * tv)) * den
        }
      }
      if (h) for (const { i, w } of h.items) {
        const o = i * 3, a = w * h.fade * Math.min(1, L[i] * 3)
        for (let k = 0; k < 3; k++) { const m = k ? k === 1 ? 'y' : 'z' : 'x'; U[o + k] += H * a * (h.dir[m] * 12 + (h.motion[m] - U[o + k]) * 9) }
      }
      for (let i = 0; i < n * 3; i++) P[i] += U[i] * H
      if (g) for (const { i, w, from } of g.items) {
        const o = i * 3, a = w * 0.5 * g.k
        P[o] += (from.x + g.now.x - P[o]) * a; P[o + 1] += (from.y + g.now.y - P[o + 1]) * a; P[o + 2] += (from.z + g.now.z - P[o + 2]) * a
      }
      for (let c = 0; c < this.ca.length; c++) {
        const a = this.ca[c] * 3, b = this.cb[c] * 3, x = P[a] - P[b], y = P[a + 1] - P[b + 1], z = P[a + 2] - P[b + 2]
        const l = Math.sqrt(x * x + y * y + z * z) || 1e-9, m = (this.cl[c] - l) / l / (2 + (this.ck[c] ? bend : stretch))
        P[a] += x * m; P[a + 1] += y * m; P[a + 2] += z * m; P[b] -= x * m; P[b + 1] -= y * m; P[b + 2] -= z * m
      }
      // Torso invisible (en el espacio que gira con la camiseta)
      for (let i = 0, o = 0; i < n; i++, o += 3) {
        const x = P[o] - r.off.x, z = P[o + 2] - r.off.z - Math.sin(r.pitch) * R[o + 1]
        const u = (x * cos + z * sin) / this.W, v = (-x * sin + z * cos) / this.D, q = Math.hypot(u, v), min = this.core[i]
        if (q < min && q > 1e-4) {
          const m = (min / q - 1) * 0.5, du = u * m * this.W, dv = v * m * this.D
          P[o] += du * cos - dv * sin; P[o + 2] += du * sin + dv * cos
        }
      }
      for (let i = 0; i < n * 3; i++) U[i] = (P[i] - O[i]) / H
      for (let o = 0; o < n * 3; o += 3) { const v = Math.hypot(U[o], U[o + 1], U[o + 2]); if (v > 7) { const m = 7 / v; U[o] *= m; U[o + 1] *= m; U[o + 2] *= m } }
    }
  }
}

// Inyecta la deformación en cualquier material de three (también en el de sombras)
export function drape(material, cloth, shade = true) {
  material.onBeforeCompile = s => {
    s.uniforms.uCloth = { value: cloth.texture }
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>
      uniform highp sampler2D uCloth;
      attribute vec4 cIdx0, cIdx1, cWgt0, cWgt1;
      ${shade ? 'attribute float _ao; varying float vAo;' : ''}
      vec3 qrot(vec4 q, vec3 v) { return v + 2.0 * cross(q.xyz, cross(q.xyz, v) + q.w * v); }
      void clothAdd(float i, float w, vec3 p, vec3 n, inout vec3 op, inout vec3 on) {
        int k = int(i + 0.5), s = ${cloth.side};
        ivec2 c = ivec2((k % s) * 2, k / s);
        vec4 q = texelFetch(uCloth, c + ivec2(1, 0), 0);
        op += w * (qrot(q, p) + texelFetch(uCloth, c, 0).xyz); on += w * qrot(q, n);
      }
      void clothAll(vec3 p, vec3 n, out vec3 op, out vec3 on) {
        op = on = vec3(0.0);
        for (int i = 0; i < 4; i++) { clothAdd(cIdx0[i], cWgt0[i], p, n, op, on); clothAdd(cIdx1[i], cWgt1[i], p, n, op, on); }
      }`)
      .replace('#include <beginnormal_vertex>', `vec3 clothP, objectNormal; clothAll(position, normal, clothP, objectNormal);
        #ifdef USE_TANGENT
          vec3 objectTangent = tangent.xyz;
        #endif`)
      .replace('#include <begin_vertex>', shade ? 'vec3 transformed = clothP; vAo = _ao;' : 'vec3 clothN, transformed; clothAll(position, normal, transformed, clothN);')
    if (shade) s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vAo;')
      .replace('#include <aomap_fragment>', `#include <aomap_fragment>
        { float o = pow(clamp(vAo, 0.0, 1.0), 1.6), inner = gl_FrontFacing ? 1.0 : 0.22; // el interior casi no recibe luz
          reflectedLight.indirectDiffuse *= o * inner; reflectedLight.indirectSpecular *= o * inner;
          reflectedLight.directDiffuse *= mix(1.0, o, 0.6) * inner; reflectedLight.directSpecular *= o * inner; }`)
  }
  material.customProgramCacheKey = () => 'tela' + shade + cloth.side
  return material
}
