// Cuelga la camiseta de la percha: la deja caer y guarda cómo queda la malla de la simulación. La página la usa como pose de reposo.
//   node scripts/colgar.mjs models/camiseta.glb models/colgada-a.glb
//   node scripts/colgar.mjs models/fichi.glb models/colgada-b.glb
// Después, python scripts/optimizar.py. Hay que rehacerla si cambia el modelo o la percha (src/percha.js).
import fs from 'fs'
import { PERCHA, columna } from '../src/percha.js'
const [,, entra, sale] = process.argv
const b = fs.readFileSync(entra), largo = b.readUInt32LE(12), j = JSON.parse(b.subarray(20, 20 + largo)), datos = b.subarray(28 + largo)
const TIPO = { 5126: Float32Array, 5125: Uint32Array, 5123: Uint16Array }, leer = i => { const a = j.accessors[i], v = j.bufferViews[a.bufferView], c = a.count * { SCALAR: 1, VEC2: 2, VEC3: 3 }[a.type], T = TIPO[a.componentType], o = (v.byteOffset ?? 0) + (a.byteOffset ?? 0); return new T(datos.buffer.slice(datos.byteOffset + o, datos.byteOffset + o + c * T.BYTES_PER_ELEMENT)) }
const { primitives: [malla] } = j.meshes[j.nodes.find(x => x.name.startsWith('proxy')).mesh], todos = leer(malla.attributes.POSITION), indice = leer(malla.indices)
// glTF puede duplicar vértices: se unen por posición, igual que en src/cloth.js
const V = [], de = [], rig = [], man = [], T = [], visto = new Map(), rigido = leer(malla.attributes._RIGID), manga = leer(malla.attributes._SLEEVE)
for (let i = 0; i < todos.length / 3; i++) { const p = todos.subarray(i * 3, i * 3 + 3), k = [...p].map(v => Math.round(v * 1e5)).join(); if (!visto.has(k)) { visto.set(k, V.length / 3); V.push(...p); rig.push(rigido[i]); man.push(manga[i]) } de.push(visto.get(k)) }
for (let i = 0; i < indice.length; i += 3) { const t = [0, 1, 2].map(k => de[indice[i + k]]); if (new Set(t).size === 3) T.push(t) }
const n = V.length / 3, P = Float64Array.from(V), O = P.slice(), U = new Float64Array(n * 3), R = P.slice()
const dist = (A, a, b) => Math.hypot(A[a * 3] - A[b * 3], A[a * 3 + 1] - A[b * 3 + 1], A[a * 3 + 2] - A[b * 3 + 2])
// aristas y dobleces
const E = new Map(), adj = Array.from({ length: n }, () => new Set())
for (const t of T) for (let k = 0; k < 3; k++) { const a = t[k], b = t[(k + 1) % 3], c = t[(k + 2) % 3], q = Math.min(a, b) * 65536 + Math.max(a, b); E.has(q) ? E.get(q).push(c) : E.set(q, [c]); adj[a].add(b); adj[b].add(a) }
let C = []; for (const [q, o] of E) { const a = Math.floor(q / 65536), b = q % 65536; C.push([a, b, dist(R, a, b), 0]); if (o.length === 2 && o[0] !== o[1]) C.push([o[0], o[1], dist(R, o[0], o[1]), 1]) }
let s = 7; const az = () => (s = s * 16807 % 2147483647) / 2147483647; C.sort(() => az() - .5)
const m = C.length, ca = Uint32Array.from(C, c => c[0] * 3), cb = Uint32Array.from(C, c => c[1] * 3), cl = Float64Array.from(C, c => c[2]), ck = Uint8Array.from(C, c => c[3])
const anillo = adj.map((l, i) => { let z = new Set([i]); for (let k = 0; k < 3; k++) for (const a of [...z]) for (const b of adj[a]) z.add(b); return z })
// piezas rígidas
const vis = new Uint8Array(n), piezas = []
for (let i = 0; i < n; i++) if (!vis[i] && rig[i] > .5) { const l = [], c = [i]; vis[i] = 1; while (c.length) { const a = c.pop(); l.push(a); for (const b of adj[a]) if (!vis[b] && rig[b] > .5) { vis[b] = 1; c.push(b) } } if (l.length > 5) { const o = [0, 0, 0]; for (const a of l) for (let k = 0; k < 3; k++) o[k] += R[a * 3 + k] / l.length; piezas.push({ l, manga: man[l[0]] > .5, rel: l.map(a => [0, 1, 2].map(k => R[a * 3 + k] - o[k])), Q: [1, 0, 0, 0, 1, 0, 0, 0, 1] }) } }
console.log(n, m, piezas.map(p => p.l.length + (p.manga ? 'm' : 'c')).join())
const col = columna(), X = PERCHA.ancho, GROSOR = 0.052 // separación entre telas
const SUB = 10, H = 1 / 60 / SUB, G = 12, aire = 1.5, kd = 1 / (2 + 3e-6 / H / H), ks = 1 / (2 + 1e-8 / H / H), fr = 0.5, pasos = 500, NN = new Float64Array(n * 3)
const norm = () => { NN.fill(0); for (const [i, j, k] of T) { const a = i * 3, b = j * 3, c = k * 3, ux = P[b] - P[a], uy = P[b + 1] - P[a + 1], uz = P[b + 2] - P[a + 2], vx = P[c] - P[a], vy = P[c + 1] - P[a + 1], vz = P[c + 2] - P[a + 2], x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx; for (const o of [a, b, c]) { NN[o] += x; NN[o + 1] += y; NN[o + 2] += z } } for (let o = 0; o < n * 3; o += 3) { const l = Math.hypot(NN[o], NN[o + 1], NN[o + 2]) || 1; NN[o] /= l; NN[o + 1] /= l; NN[o + 2] /= l } }
function sostener(p, w) { // la rotación se itera como en Müller 2016, con matriz
  const N = p.l.length, c = [0, 0, 0]; for (const a of p.l) for (let k = 0; k < 3; k++) c[k] += P[a * 3 + k] / N
  const A = new Float64Array(9); p.l.forEach((a, i) => { for (let u = 0; u < 3; u++) for (let v = 0; v < 3; v++) A[u * 3 + v] += (P[a * 3 + u] - c[u]) * p.rel[i][v] })
  const Q = p.Q; for (let it = 0; it < 4; it++) {
    const w3 = [0, 0, 0]; let d = 1e-9
    for (let v = 0; v < 3; v++) { const r = [Q[v], Q[3 + v], Q[6 + v]], a = [A[v], A[3 + v], A[6 + v]]; w3[0] += r[1] * a[2] - r[2] * a[1]; w3[1] += r[2] * a[0] - r[0] * a[2]; w3[2] += r[0] * a[1] - r[1] * a[0]; d += r[0] * a[0] + r[1] * a[1] + r[2] * a[2] }
    let l = Math.hypot(...w3) / Math.abs(d); if (l < 1e-8) break; const e = w3.map(x => x / Math.abs(d) / l), co = Math.cos(l), si = Math.sin(l)
    for (let v = 0; v < 3; v++) { const r = [Q[v], Q[3 + v], Q[6 + v]], dt = (e[0] * r[0] + e[1] * r[1] + e[2] * r[2]) * (1 - co); Q[v] = r[0] * co + (e[1] * r[2] - e[2] * r[1]) * si + e[0] * dt; Q[3 + v] = r[1] * co + (e[2] * r[0] - e[0] * r[2]) * si + e[1] * dt; Q[6 + v] = r[2] * co + (e[0] * r[1] - e[1] * r[0]) * si + e[2] * dt }
  }
  p.l.forEach((a, i) => { const r = p.rel[i]; for (let u = 0; u < 3; u++) P[a * 3 + u] += (Q[u * 3] * r[0] + Q[u * 3 + 1] * r[1] + Q[u * 3 + 2] * r[2] + c[u] - P[a * 3 + u]) * w })
}
const contacto = []; for (let i = 0; i < n; i++) if (R[i * 3 + 1] > .3) contacto.push(i * 3, i * 3, 0); for (const c of C) if (!c[3] && R[c[0] * 3 + 1] > .3) for (const f of [.25, .5, .75]) contacto.push(c[0] * 3, c[1] * 3, f)
const S = .08, cel = new Map()
for (let q = 1; q <= pasos; q++) {
  norm()
  // pares cercanos que no son vecinos en la tela
  cel.clear(); const pares = []; for (let i = 0; i < n; i++) { const o = i * 3, a = Math.floor(P[o] / S), b = Math.floor(P[o + 1] / S), c = Math.floor(P[o + 2] / S); for (let x = -1; x < 2; x++) for (let y = -1; y < 2; y++) for (let z = -1; z < 2; z++) for (const j of cel.get((a + x) * 1e6 + (b + y) * 1e3 + c + z) ?? []) if (dist(P, i, j) < S && !anillo[i].has(j)) { const l = Math.min(GROSOR, dist(R, i, j) * .9); pares.push(o, j * 3, l) } const k = a * 1e6 + b * 1e3 + c; (cel.get(k) ?? cel.set(k, []).get(k)).push(i) }
  const fin = q / pasos, am = Math.exp(-H * (aire + (fin > .5 ? 60 * (fin - .5) : 0)))
  for (let u = 0; u < SUB; u++) {
    for (let o = 0; o < n * 3; o += 3) {
      const v = (U[o] * NN[o] + U[o + 1] * NN[o + 1] + U[o + 2] * NN[o + 2]) * (1 - Math.exp(-H * 8)); U[o + 1] -= G * H * Math.min(1, q / 90)
      for (let k = o; k < o + 3; k++) { U[k] = (U[k] - v * NN[k]) * am; O[k] = P[k]; P[k] += U[k] * H }
    }
    for (let c = 0; c < m; c++) { const a = ca[c], b = cb[c], x = P[a] - P[b], y = P[a + 1] - P[b + 1], z = P[a + 2] - P[b + 2], l = Math.sqrt(x * x + y * y + z * z) || 1e-9, w = (cl[c] - l) / l * (ck[c] ? kd : ks); P[a] += x * w; P[a + 1] += y * w; P[a + 2] += z * w; P[b] -= x * w; P[b + 1] -= y * w; P[b + 2] -= z * w }
    for (let c = 0; c < pares.length; c += 3) { const a = pares[c], b = pares[c + 1], L = pares[c + 2], x = P[a] - P[b], y = P[a + 1] - P[b + 1], z = P[a + 2] - P[b + 2], l = Math.sqrt(x * x + y * y + z * z) || 1e-9; if (l >= L) continue; const w = (L - l) / l * .4; P[a] += x * w; P[a + 1] += y * w; P[a + 2] += z * w; P[b] -= x * w; P[b + 1] -= y * w; P[b + 2] -= z * w }
    for (const p of piezas) sostener(p, p.manga ? 0.005 : 0.08)
    // contacto con la percha: vértices y puntos intermedios de cada arista
    for (let c = 0; c < contacto.length; c += 3) {
      const a = contacto[c], b = contacto[c + 1], f = contacto[c + 2], x = P[a] * (1 - f) + P[b] * f, y = P[a + 1] * (1 - f) + P[b + 1] * f, z = P[a + 2] * (1 - f) + P[b + 2] * f
      if (y < .45 || Math.abs(x) > X + .08) continue
      const k0 = Math.round((x + X) / (2 * X) * 80); let bd = 1e9, bq; for (let k = Math.max(0, k0 - 5); k <= Math.min(80, k0 + 5); k++) { const c = col[k], e = c[3] / c[4], d = (x - c[0]) ** 2 + (y - c[1]) ** 2 + ((z - c[2]) * e) ** 2; if (d < bd) { bd = d; bq = c } }
      if (!bq) continue
      const r = bq[3] + 0.015, d = Math.sqrt(bd); if (d >= r || d < 1e-9) continue; const w = (r / d - 1) / ((1 - f) ** 2 + f * f), v = [(x - bq[0]) * w, (y - bq[1]) * w, (z - bq[2]) * w]
      for (let q = 0; q < 3; q++) { P[a + q] += v[q] * (1 - f); P[b + q] += v[q] * f }
      for (let q = 0; q < 3; q++) { P[a + q] -= (P[a + q] - O[a + q]) * fr * (1 - f); P[b + q] -= (P[b + q] - O[b + q]) * fr * f }
    }
    for (let k = 0; k < n * 3; k++) U[k] = (P[k] - O[k]) / H
    for (let o = 0; o < n * 3; o += 3) { const v = Math.hypot(U[o], U[o + 1], U[o + 2]); if (v > 4) for (let k = o; k < o + 3; k++) U[k] *= 4 / v }
  }
  if (q % (pasos / 5) === 0) { let v = 0, lo = [9, 9, 9], hi = [-9, -9, -9]; for (let o = 0; o < n * 3; o++) { v += U[o] ** 2; lo[o % 3] = Math.min(lo[o % 3], P[o]); hi[o % 3] = Math.max(hi[o % 3], P[o]) } console.log(q, 'rms', Math.sqrt(v / n).toFixed(4), lo.map(x => x.toFixed(2)).join(), hi.map(x => x.toFixed(2)).join(), 'pares', pares.length / 3) }
}
const k = C.map((c, i) => c[3] ? null : dist(P, c[0], c[1]) / c[2]).filter(Boolean).sort((a, b) => a - b); console.log('estira p1 p50 p99', k[Math.floor(k.length * .01)].toFixed(3), k[k.length >> 1].toFixed(3), k[Math.floor(k.length * .99)].toFixed(3))
const pos = Float32Array.from(todos, (_, i) => P[de[Math.floor(i / 3)] * 3 + i % 3]), ind = Uint32Array.from(indice), lo = [0, 1, 2].map(k => Math.min(...pos.filter((_, i) => i % 3 === k))), hi = [0, 1, 2].map(k => Math.max(...pos.filter((_, i) => i % 3 === k)))
const cuerpo = Buffer.concat([Buffer.from(pos.buffer), Buffer.from(ind.buffer)]), g = { asset: { version: '2.0' }, scene: 0, scenes: [{ nodes: [0] }], nodes: [{ name: 'colgada', mesh: 0, extras: { rol: 'colgada' } }], meshes: [{ primitives: [{ attributes: { POSITION: 0 }, indices: 1 }] }], buffers: [{ byteLength: cuerpo.length }],
  bufferViews: [{ buffer: 0, byteOffset: 0, byteLength: pos.byteLength }, { buffer: 0, byteOffset: pos.byteLength, byteLength: ind.byteLength }], accessors: [{ bufferView: 0, componentType: 5126, count: pos.length / 3, type: 'VEC3', min: lo, max: hi }, { bufferView: 1, componentType: 5125, count: ind.length, type: 'SCALAR' }] }
let texto = Buffer.from(JSON.stringify(g)); texto = Buffer.concat([texto, Buffer.alloc((4 - texto.length % 4) % 4, 32)])
const u32 = (...l) => { const x = Buffer.alloc(l.length * 4); l.forEach((v, i) => x.writeUInt32LE(v, i * 4)); return x }
fs.writeFileSync(sale, Buffer.concat([u32(0x46546c67, 2, 28 + texto.length + cuerpo.length, texto.length, 0x4e4f534a), texto, u32(cuerpo.length, 0x004e4942), cuerpo]))
