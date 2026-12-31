import * as THREE from 'three'
import { tocar } from './cloth.js'

// La tela vista desde la página: la simulación corre en otro hilo y acá solo llega el resultado.
export class Tela {
  static async crear(proxy, mallas, params, precision) {
    const t = new Tela(); t.params = params; t.vecinos = precision?.vecinos ?? 8; await t.conectar()
    const plana = (g, claves) => Object.fromEntries(claves.map(k => [k, [new Float32Array(g.attributes[k].array), g.attributes[k].itemSize]]))
    const pedido = { crear: { ...plana(proxy, ['position', '_loose', '_sleeve', '_rigid']), index: [new Uint32Array(proxy.index.array), 1] }, params: { ...params }, precision, mallas: mallas.map(g => plana(g, ['position', 'normal'])) }, r = await t.pedir(pedido)
    t.tris = r.tris; t.pos = r.pos; t.side = r.lado; t.quieta = false; t.ms = 0; t.yaw = 0; t.lapso = 1 / 60; t.rapidez = 0; t.cuando = 0
    t.texture = new THREE.DataTexture(r.tex, r.lado * 2, r.lado, THREE.RGBAFormat, THREE.FloatType); t.texture.needsUpdate = true
    mallas.forEach((g, i) => { for (const k of r.enlaces[i].idx.keys()) { g.setAttribute('cIdx' + k, new THREE.BufferAttribute(r.enlaces[i].idx[k], 4)); g.setAttribute('cWgt' + k, new THREE.BufferAttribute(r.enlaces[i].wgt[k], 4)) } })
    // En el celular la tela se calcula en cada cuadro, sin otro hilo: así ninguno espera una pose que viene en camino
    if (precision?.suave) {
      const { Motor } = await import('./motor.js'), m = new Motor(); m.recibir({ ...pedido, mallas: [] }); t.cerca = m; t.hilo?.terminate(); t.hilo = null
    }
    t.ordenes = []; t.dt = 0; t.giro = { active: false, dx: 0, dy: 0 }
    return t
  }

  // Si el navegador no deja abrir el hilo, la misma simulación corre acá
  async conectar() {
    try {
      const w = new Worker(new URL('./hilo.js', import.meta.url), { type: 'module' }); this.hilo = w
      this.pedir = (m, pasa = []) => new Promise((ok, mal) => { w.onmessage = e => ok(e.data); w.onerror = e => { e.preventDefault?.(); mal(new Error(e.message || 'hilo')) }; w.postMessage(m, pasa) })
      await Promise.race([this.pedir({ ordenes: [], ping: true }), new Promise((_, mal) => setTimeout(() => mal(new Error('sin respuesta')), 8000))])
      this.aparte = true
    } catch {
      const { Motor } = await import('./motor.js'), m = new Motor(); this.aparte = false
      this.pedir = async x => m.recibir(x)
    }
  }

  orden(...o) {
    // de los movimientos solo importa el último
    const u = this.ordenes.at(-1); if (u && u[0] === o[0] && (o[0] === 'mover' || o[0] === 'tocar')) this.ordenes.pop()
    this.ordenes.push(o); this.quieta = false
  }
  raycast(ray) { return tocar(ray, this.pos, this.tris) }
  startDrag(h) { this.orden('agarrar', { i: h.i, point: h.point.toArray() }) }
  moveDrag(p) { this.orden('mover', p.toArray()) }
  endDrag() { this.orden('soltar') }
  touch(h, motion, dir) { if (h) { this.orden('tocar', { i: h.i, point: h.point.toArray() }, motion.toArray(), dir.toArray()); this.tocada = true } else if (this.tocada) { this.orden('tocar', null); this.tocada = false } }
  girar(a) { this.orden('girar', a) }
  poner(a) { this.orden('poner', a) }
  sacudir(f) { if (f) this.orden('sacudir', f) }
  impulso(v) { this.orden('impulso', v) }

  // Un pedido por vez. Devuelve true si llegó una pose nueva desde la última llamada.
  avanzar(dt, spin, pasos) {
    const nueva = this.nueva; this.nueva = false
    this.dt = Math.min(this.dt + dt, 0.1)
    if (this.ocupada || (this.quieta && !spin.active && !pasos)) return nueva
    this.ocupada = true
    const viejo = this.viejo ?? {}, m = { dt: this.dt, pasos, params: { ...this.params }, ordenes: this.ordenes, giro: { ...spin }, ...viejo }
    this.ordenes = []; this.dt = 0; spin.dx = spin.dy = 0; this.viejo = null
    if (this.cerca) {
      this.recibir(this.cerca.recibir(m)); this.turno = Promise.resolve()
      if (this.ms > 8 && this.cerca.tela.subpasos > 3) { this.cerca.tela.subpasos--; this.ms = 0 } // a un teléfono más lento le alcanza con menos precisión
    } else this.turno = this.pedir(m, this.aparte ? [viejo.tex?.buffer, viejo.pos?.buffer].filter(Boolean) : []).then(r => this.recibir(r))
    if (this.rapidez && performance.now() - this.cuando > 60) this.rapidez = 0 // dejaron de llegar poses: está quieta
    if (this.cerca) { const ya = this.nueva; this.nueva = false; return nueva || ya }
    return nueva
  }
  recibir(r) {
    this.ocupada = false
    this.quieta = r.quieta && !this.ordenes.length
    if (!r.movida) return
    const ahora = performance.now(); this.lapso = Math.min(0.05, Math.max(0.008, (ahora - this.cuando) / 1000)); this.cuando = ahora
    if (this.seguir) this.comparar(r.pos)
    this.viejo = { tex: this.texture.image.data, pos: this.pos }
    this.texture.image.data = r.tex; this.texture.needsUpdate = true; this.pos = r.pos; this.yaw = r.yaw; this.nueva = true
    this.ms += (r.ms - this.ms) * 0.1
  }

  // Para el motion blur: guarda la pose anterior y cuánto se movió lo más rápido (unidades por segundo)
  comparar(pos) {
    const { data, width, height } = this.texture.image; let m = 0
    if (!this.previa) this.previa = new THREE.DataTexture(new Float32Array(data.length), width, height, THREE.RGBAFormat, THREE.FloatType)
    this.previa.image.data.set(data); this.previa.needsUpdate = true
    for (let i = 0; i < pos.length; i += 9) { const x = pos[i] - this.pos[i], y = pos[i + 1] - this.pos[i + 1], z = pos[i + 2] - this.pos[i + 2]; m = Math.max(m, x * x + y * y + z * z) }
    this.rapidez = Math.sqrt(m) / this.lapso
  }
  olvidar() { this.comparar(this.pos) }
}
