import * as THREE from 'three'

// Motion blur: cada píxel se estira en la dirección en que se mueve ese pedazo de tela (arrastre, giro, sacudones y cámara).
// Solo trabaja cuando algo se mueve de verdad: quieta, la imagen es exactamente la misma de siempre.
const MARGEN = 12 // hasta cuántos texeles de velocidad se extiende hacia afuera de la silueta (cada uno, 4 píxeles)
const PANTALLA = 'varying vec2 u; void main() { u = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }'

export class Desenfoque {
  constructor(renderer, scene, camera, objeto, obturador) {
    Object.assign(this, { renderer, scene, camera, objeto, obturador }); this.corte = true; this.quietos = [] // lo que no es tela no deja rastro
    this.antesVP = new THREE.Matrix4(); this.vp = new THREE.Matrix4(); this.mover = new THREE.Matrix4(); this.p = new THREE.Vector3(); this.q = new THREE.Vector3(); this.tam = new THREE.Vector2()
  }
  // Cambió la camiseta o su pose de golpe: ese salto no es movimiento
  cortar() { this.corte = true }

  preparar() {
    const r = this.renderer, rt = (extra) => new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, generateMipmaps: false, depthBuffer: false, ...extra })
    this.color = new THREE.WebGLRenderTarget(1, 1, { samples: 4, generateMipmaps: false })
    // Con estas dos líneas three dibuja acá igual que en la pantalla (tono y sRGB) y con los mismos shaders
    this.color.isXRRenderTarget = true; Object.assign(this.color.texture, { colorSpace: r.outputColorSpace, internalFormat: 'RGBA8' })
    this.vel = rt({ depthBuffer: true }); this.dil = [rt(), rt()]
    this.mVel = new THREE.ShaderMaterial({
      side: THREE.DoubleSide, toneMapped: false, uniforms: { uCloth: { value: null }, uAntes: { value: null }, uLado: { value: 1 }, uVP: { value: new THREE.Matrix4() }, uVPAntes: { value: new THREE.Matrix4() }, k: { value: new THREE.Vector2() }, aspecto: { value: 1 }, tope: { value: 0.05 } },
      vertexShader: `uniform highp sampler2D uCloth, uAntes; uniform int uLado; uniform mat4 uVP, uVPAntes; uniform vec2 k; attribute vec4 cIdx0, cIdx1, cWgt0, cWgt1; varying vec2 v;
        vec3 una(highp sampler2D t, float i, vec3 p) { int n = int(i + 0.5); ivec2 c = ivec2((n % uLado) * 2, n / uLado); vec4 q = texelFetch(t, c + ivec2(1, 0), 0); return p + 2.0 * cross(q.xyz, cross(q.xyz, p) + q.w * p) + texelFetch(t, c, 0).xyz; }
        vec3 pose(highp sampler2D t) { vec3 s = vec3(0.0); for (int i = 0; i < 4; i++) { s += cWgt0[i] * una(t, cIdx0[i], position); s += cWgt1[i] * una(t, cIdx1[i], position); } return s; }
        void main() {
          vec4 a = vec4(pose(uCloth), 1.0), p = uVP * a, t = uVP * vec4(pose(uAntes), 1.0), c = uVPAntes * a; vec2 n = p.xy / p.w;
          v = ((n - t.xy / t.w) * k.x + (n - c.xy / c.w) * k.y) * 0.5; gl_Position = p;
        }`,
      fragmentShader: `varying vec2 v; uniform float aspecto, tope; void main() { vec2 w = v * vec2(aspecto, 1.0); float l = length(w); gl_FragColor = vec4(v * (l > tope ? tope / l : 1.0), 0.0, 1.0); }`,
    })
    const pase = (uniforms, fragmentShader) => new THREE.ShaderMaterial({ uniforms, vertexShader: PANTALLA, fragmentShader, depthTest: false, depthWrite: false, toneMapped: false, blending: THREE.NoBlending })
    this.mDil = pase({ t: { value: null }, d: { value: new THREE.Vector2() } }, `varying vec2 u; uniform sampler2D t; uniform vec2 d;
      void main() { vec2 m = vec2(0.0); float g = 0.0; for (int i = -${MARGEN}; i <= ${MARGEN}; i++) { vec2 v = texture2D(t, u + d * float(i)).xy; float l = dot(v, v); if (l > g) { g = l; m = v; } } gl_FragColor = vec4(m, 0.0, 1.0); }`)
    this.mFin = pase({ tColor: { value: this.color.texture }, tVel: { value: this.vel.texture }, tDil: { value: this.dil[1].texture }, px: { value: new THREE.Vector2() } }, `varying vec2 u; uniform sampler2D tColor, tVel, tDil; uniform vec2 px;
      void main() {
        vec4 s = texture2D(tVel, u); vec2 v = mix(texture2D(tDil, u).xy, s.xy / max(s.w, 1e-3), smoothstep(0.0, 1.0, s.w)); // sobre la tela, su velocidad; al lado, la del borde
        float largo = length(v * px); if (largo < 0.75) { gl_FragColor = texture2D(tColor, u); return; }
        float azar = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) - 0.5; vec3 c = vec3(0.0);
        for (int i = 0; i < 20; i++) c += pow(texture2D(tColor, u + v * ((float(i) + 0.5 + azar) / 20.0 - 0.5)).rgb, vec3(2.2)); // se promedia en luz lineal
        gl_FragColor = vec4(pow(c / 20.0, vec3(1.0 / 2.2)), 1.0);
      }`)
    this.cuadrado = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.mFin); this.cuadrado.frustumCulled = false; this.lamina = new THREE.Scene().add(this.cuadrado); this.listo = true
  }
  pasar(material, destino) { this.cuadrado.material = material; this.renderer.setRenderTarget(destino); this.renderer.render(this.lamina, this.camera) }

  // Dibuja el cuadro. Devuelve si hizo falta desenfocar.
  dibujar(tela, dt, activo) {
    const { renderer: r, scene, camera, objeto } = this
    objeto.updateMatrixWorld(); camera.updateMatrixWorld(); this.vp.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse).multiply(objeto.matrixWorld)
    if (this.corte) { this.antesVP.copy(this.vp); tela.olvidar(); this.corte = false }
    r.getDrawingBufferSize(this.tam); const { x: w, y: h } = this.tam, T = this.obturador
    // Cuánto se mueve en pantalla lo que más se mueve, en píxeles
    let pixeles = 0
    if (activo) {
      pixeles = tela.rapidez * T * camera.projectionMatrix.elements[5] / camera.position.z * h / 2
      for (const x of [-1, 1]) for (const y of [-1, 1]) for (const z of [-0.4, 0.4]) { const a = this.p.set(x * 0.8, y, z).applyMatrix4(this.vp), b = this.q.set(x * 0.8, y, z).applyMatrix4(this.antesVP); pixeles = Math.max(pixeles, Math.hypot((a.x - b.x) * w, (a.y - b.y) * h) / 2 * T / Math.max(dt, 0.004)) }
    }
    if (pixeles < 1.5) { r.render(scene, camera); this.antesVP.copy(this.vp); return false }
    if (!this.listo) this.preparar()
    if (!tela.previa) tela.olvidar()
    const vw = Math.ceil(w / 4), vh = Math.ceil(h / 4)
    if (this.color.width !== w || this.color.height !== h) { this.color.setSize(w, h); for (const t of [this.vel, ...this.dil]) t.setSize(vw, vh) }
    const u = this.mVel.uniforms, fondo = scene.background
    r.setRenderTarget(this.color); r.render(scene, camera)
    u.uCloth.value = tela.texture; u.uAntes.value = tela.previa; u.uLado.value = tela.side; u.uVP.value.copy(this.vp); u.uVPAntes.value.copy(this.antesVP)
    u.k.value.set(tela.rapidez ? T / tela.lapso : 0, T / Math.max(dt, 0.004)); u.aspecto.value = w / h
    const ocultos = this.quietos.filter(o => o.visible); for (const o of ocultos) o.visible = false
    scene.overrideMaterial = this.mVel; scene.background = null; r.setRenderTarget(this.vel); r.setClearColor(0, 0); r.clear(); r.render(scene, camera)
    scene.overrideMaterial = null; for (const o of ocultos) o.visible = true; scene.background = fondo; r.setClearColor(0, 1)
    const d = this.mDil.uniforms; d.t.value = this.vel.texture; d.d.value.set(1 / vw, 0); this.pasar(this.mDil, this.dil[0]); d.t.value = this.dil[0].texture; d.d.value.set(0, 1 / vh); this.pasar(this.mDil, this.dil[1])
    this.mFin.uniforms.px.value.set(w, h); this.pasar(this.mFin, null); this.antesVP.copy(this.vp)
    return true
  }
}
