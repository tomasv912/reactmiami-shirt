// Genera la camiseta provisoria: node scripts/make-shirt.mjs > models/camiseta.obj
// Superficie implícita -> surface nets -> recorte de cuello, mangas y dobladillo -> ribetes.
const smin = (a, b, k) => { const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.min(a, b) - h * h * k / 4 }
const smax = (a, b, k) => -smin(-a, -b, k)
const lerp = (a, b, t) => a + (b - a) * t
const sat = t => Math.min(1, Math.max(0, t))
const A = [0.25, 0.79], B = [0.62, 0.575]
const AB = [B[0] - A[0], B[1] - A[1]], LEN = Math.hypot(...AB), DIR = AB.map(v => v / LEN)
const along = (x, y) => (Math.abs(x) - A[0]) * DIR[0] + (y - A[1]) * DIR[1]

function field(x, y, z) {
  const ax = Math.abs(x)
  const a = lerp(0.365, 0.35, sat(y / 0.8)), b = lerp(0.165, 0.1, sat((y - 0.55) / 0.4) ** 1.5)
  let torso = (((ax / a) ** 2.3 + (Math.abs(z) / b) ** 2.3) ** (1 / 2.3) - 1) * b
  torso = smax(torso, (ax - 0.1) * 0.36 + (y - 0.965) * 0.93, 0.1)
  const neck = Math.max((Math.hypot(ax / 0.1, (z + 0.005) / 0.088) - 1) * 0.088, 0.8 - y)
  const s = along(x, y), r = lerp(0.112, 0.118, sat(s / LEN))
  const px = (ax - A[0]) - DIR[0] * s, py = (y - A[1]) - DIR[1] * s
  const sleeve = Math.max(Math.hypot(px, py, z * 1.12) - r, -s - 0.05)
  let d = smin(smin(torso, neck, 0.05), sleeve, 0.06)
  // Arrugas: caída vertical en el ruedo, tensión en la axila, pliegues en la manga.
  const th = Math.atan2(z / 0.16, x / 0.36), low = sat(1 - y / 0.75), arm = Math.exp(-((ax - 0.3) ** 2 + (y - 0.6) ** 2) / 0.02)
  d += 0.007 * low * Math.sin(th * 7 + 1.2 * Math.sin(y * 7)) + 0.003 * low * Math.sin(th * 13 + y * 9 + 1)
  d += 0.006 * arm * Math.sin((ax * 0.8 + y) * 62 + z * 9)
  d += 0.004 * sat(s / 0.15) * Math.sin(s * 40 + z * 24 + x * 3)
  return d
}

const h = 0.0135, min = [-0.82, -0.06, -0.24], n = [122, 86, 37]
const id = (i, j, k) => i + n[0] * (j + n[1] * k)
const val = new Float32Array(n[0] * n[1] * n[2])
for (let k = 0; k < n[2]; k++) for (let j = 0; j < n[1]; j++) for (let i = 0; i < n[0]; i++)
  val[id(i, j, k)] = field(min[0] + i * h, min[1] + j * h, min[2] + k * h)
let P = [], F = []
const cell = new Int32Array(val.length).fill(-1)
for (let k = 0; k < n[2] - 1; k++) for (let j = 0; j < n[1] - 1; j++) for (let i = 0; i < n[0] - 1; i++) {
  let c = 0, sum = [0, 0, 0]
  for (let ax = 0; ax < 3; ax++) for (let u = 0; u < 2; u++) for (let v = 0; v < 2; v++) {
    const p = [0, 0, 0]; p[(ax + 1) % 3] = u; p[(ax + 2) % 3] = v
    const q = [...p]; q[ax] = 1
    const a = val[id(i + p[0], j + p[1], k + p[2])], b = val[id(i + q[0], j + q[1], k + q[2])]
    if (a < 0 !== b < 0) { const t = a / (a - b); c++; p[ax] = t; for (let m = 0; m < 3; m++) sum[m] += p[m] }
  }
  if (c) { cell[id(i, j, k)] = P.length; P.push([i, j, k].map((g, m) => min[m] + (g + sum[m] / c) * h)) }
}
for (let k = 1; k < n[2] - 1; k++) for (let j = 1; j < n[1] - 1; j++) for (let i = 1; i < n[0] - 1; i++)
  for (let ax = 0; ax < 3; ax++) {
    const g = [i, j, k], e = [0, 0, 0]; e[ax] = 1
    const a = val[id(i, j, k)], b = val[id(i + e[0], j + e[1], k + e[2])]
    if (a < 0 === b < 0) continue
    const u = (ax + 1) % 3, v = (ax + 2) % 3
    const at = (du, dv) => { const q = [...g]; q[u] -= du; q[v] -= dv; return cell[id(...q)] }
    let q = [at(1, 1), at(0, 1), at(0, 0), at(1, 0)]
    if (q.includes(-1)) continue
    if (a >= 0) q.reverse()
    F.push([q[0], q[1], q[2]], [q[0], q[2], q[3]])
  }

function clip(keep) { // conserva keep(p) >= 0, cortando triángulos con precisión
  const d = P.map(keep), cut = new Map(), out = []
  const mid = (a, b) => {
    const key = a < b ? a + '_' + b : b + '_' + a
    if (!cut.has(key)) { const t = d[a] / (d[a] - d[b]); cut.set(key, P.push(P[a].map((v, m) => lerp(v, P[b][m], t))) - 1) }
    return cut.get(key)
  }
  for (const f of F) {
    const poly = []
    f.forEach((a, m) => { const b = f[(m + 1) % 3]; if (d[a] >= 0) poly.push(a); if (d[a] >= 0 !== d[b] >= 0) poly.push(mid(a, b)) })
    for (let m = 2; m < poly.length; m++) out.push([poly[0], poly[m - 1], poly[m]])
  }
  F = out
}
clip(p => p[1])
clip(p => { // solo la boca de la manga, no el torso
  const perp = Math.abs(-(Math.abs(p[0]) - A[0]) * DIR[1] + (p[1] - A[1]) * DIR[0])
  return Math.max(LEN - along(p[0], p[1]), perp - 0.2)
})
clip(p => 0.945 - 0.6 * p[2] + 3 * p[0] ** 2 - p[1])

// Bordes abiertos -> ribetes en forma de cinta redondeada
const edges = new Map()
for (const f of F) f.forEach((a, m) => edges.set(a + '_' + f[(m + 1) % 3], [a, f[(m + 1) % 3]]))
const next = new Map()
for (const [a, b] of edges.values()) if (!edges.has(b + '_' + a)) next.set(a, b)
const loops = []
while (next.size) {
  let s = next.keys().next().value; const loop = []
  while (next.has(s)) { loop.push(s); const t = next.get(s); next.delete(s); s = t }
  if (loop.length > 20) loops.push(loop)
}
const sub = (a, b) => a.map((v, i) => v - b[i]), unit = a => { const l = Math.hypot(...a) || 1; return a.map(v => v / l) }
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
const trim = [], bodyCount = F.length
for (const loop of loops) {
  let pts = loop.map(i => P[i])
  for (let r = 0; r < 6; r++) pts = pts.map((p, i) => p.map((v, m) => (v * 2 + pts[(i + 1) % pts.length][m] + pts.at(i - 1)[m]) / 4))
  const c = [0, 1, 2].map(m => pts.reduce((s, p) => s + p[m], 0) / pts.length)
  let N = [0, 0, 0]
  pts.forEach((p, i) => { const x = cross(sub(p, c), sub(pts[(i + 1) % pts.length], c)); N = N.map((v, m) => v + x[m]) })
  N = unit(N)
  const neck = c[1] > 0.85, wide = neck ? 0.017 : 0.011, thick = neck ? 0.0065 : 0.0048, S = 10, base = P.length
  pts.forEach((p, i) => {
    const t = unit(sub(pts[(i + 1) % pts.length], pts.at(i - 1))), o = unit(cross(t, N)), up = cross(o, t)
    for (let s = 0; s < S; s++) { const a = s / S * Math.PI * 2; P.push(p.map((v, m) => v + o[m] * Math.cos(a) * thick + up[m] * Math.sin(a) * wide)) }
  })
  const L = pts.length
  for (let i = 0; i < L; i++) for (let s = 0; s < S; s++) {
    const a = base + i * S + s, b = base + i * S + (s + 1) % S, c2 = base + (i + 1) % L * S + s, d = base + (i + 1) % L * S + (s + 1) % S
    trim.push([a, c2, b], [b, c2, d])
  }
}
// Orientación de los ribetes hacia afuera
const all = [...F, ...trim], map = new Map(), lines = ['# Camiseta provisoria, generada por scripts/make-shirt.mjs'], N = P.map(() => [0, 0, 0])
for (const f of all) { const x = cross(sub(P[f[1]], P[f[0]]), sub(P[f[2]], P[f[0]])); for (const i of f) N[i] = N[i].map((v, m) => v + x[m]) }
const vn = []
for (const f of all) for (const i of f) if (!map.has(i)) {
  map.set(i, map.size + 1)
  lines.push('v ' + P[i].map(v => v.toFixed(4)).join(' ')); vn.push('vn ' + unit(N[i]).map(v => v.toFixed(3)).join(' '))
}
lines.push(...vn)
all.forEach((f, i) => {
  if (i === 0) lines.push('o tela'); if (i === bodyCount) lines.push('o ribete')
  lines.push('f ' + f.map(a => map.get(a) + '//' + map.get(a)).join(' '))
})
console.error(`${map.size} vértices, ${all.length} triángulos, ${loops.length} bordes`)
console.log(lines.join('\n'))
