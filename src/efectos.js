import * as THREE from 'three'

// Imagen final: profundidad de campo, glow, viñeta y grano. Todo en HDR, antes del tone mapping.
const VERT = 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }'
const pase = (uniforms, fragmentShader, extra) => new THREE.ShaderMaterial({ uniforms, vertexShader: VERT, fragmentShader: 'varying vec2 vUv;\n' + fragmentShader, depthTest: false, depthWrite: false, toneMapped: false, ...extra })
const u = value => ({ value }), NIVELES = 5

export class Efectos {
  constructor(renderer) {
    this.renderer = renderer
    const rt = o => new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, depthBuffer: false, ...o })
    this.escena = rt({ depthBuffer: true, samples: 4 }); this.escena.depthTexture = new THREE.DepthTexture(4, 4, THREE.UnsignedIntType)
    const punto = { minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter }
    this.media = rt(punto); this.foco = rt()
    this.baja = Array.from({ length: NIVELES }, () => rt()); this.sube = Array.from({ length: NIVELES - 1 }, () => rt())
    this.camara = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1)
    this.tri = new THREE.Mesh(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3)).setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 2, 0, 0, 2], 2)))
    this.tri.frustumCulled = false; this.lienzo = new THREE.Scene(); this.lienzo.add(this.tri)

    // Media resolución. Alfa = círculo de confusión con signo, en píxeles (negativo = delante del foco, 1000 = fondo).
    this.mPrepara = pase({ t: u(null), z: u(null), px: u(new THREE.Vector2()), cam: u(new THREE.Vector4()), tope: u(20) }, `
      uniform sampler2D t; uniform highp sampler2D z; uniform vec2 px; uniform vec4 cam; uniform float tope;
      void main() {
        vec3 c = vec3(0.0); float w = 0.0, cerca = 1.0;
        for (int i = 0; i < 4; i++) { vec2 o = vUv + (vec2(i & 1, i >> 1) - 0.5) * px; vec3 s = texture2D(t, o).rgb; float k = 1.0 / (1.0 + max(s.r, max(s.g, s.b))); c += s * k; w += k; cerca = min(cerca, texture2D(z, o).r); }
        float d = cam.x * cam.y / (cam.y - cerca * (cam.y - cam.x)); // profundidad en unidades de escena
        gl_FragColor = vec4(c / w, cerca >= 1.0 ? 1000.0 : clamp(cam.w * (d - cam.z) / d, -tope, tope));
      }`)
    // Cada muestra se reparte por el área de su propio desenfoque; lo de atrás no ensucia lo nítido de adelante
    this.mBokeh = pase({ t: u(null), px: u(new THREE.Vector2()), tope: u(20) }, `
      uniform sampler2D t; uniform vec2 px; uniform float tope;
      void main() {
        vec4 m = texture2D(t, vUv); float yo = m.a > 900.0 ? 0.0 : abs(m.a), suma = 1.0, lleva = yo; vec3 c = m.rgb;
        for (int i = 1; i <= 48; i++) {
          float r = sqrt(float(i) / 48.0) * tope, a = float(i) * 2.39996323;
          vec4 s = texture2D(t, vUv + vec2(cos(a), sin(a)) * r * px); float k = s.a > 900.0 ? 0.0 : abs(s.a);
          if (s.a > m.a) k = min(k, yo * 2.0);
          float e = smoothstep(r - 0.75, r + 0.75, k); if (s.a > 900.0 && yo > 0.0) e = smoothstep(r - 0.75, r + 0.75, yo);
          c += mix(c / suma, s.rgb, e); lleva += mix(lleva / suma, max(k, yo), e); suma += 1.0;
        }
        gl_FragColor = vec4(c / suma, lleva / suma);
      }`)
    this.mUmbral = pase({ t: u(null), px: u(new THREE.Vector2()), umbral: u(1) }, `
      uniform sampler2D t; uniform vec2 px; uniform float umbral;
      void main() {
        vec3 c = vec3(0.0); float w = 0.0;
        for (int x = -1; x <= 1; x++) for (int y = -1; y <= 1; y++) { vec3 s = texture2D(t, vUv + vec2(x, y) * px * 1.5).rgb; float k = 1.0 / (1.0 + dot(s, vec3(0.333))); c += s * k; w += k; }
        c /= w; float l = max(c.r, max(c.g, c.b)), b = clamp(l - umbral * 0.5, 0.0, umbral); // rodilla suave
        gl_FragColor = vec4(c * max(b * b / (2.0 * umbral + 1e-4), l - umbral) / max(l, 1e-4), 1.0);
      }`)
    this.mBaja = pase({ t: u(null), px: u(new THREE.Vector2()) }, `
      uniform sampler2D t; uniform vec2 px;
      void main() { vec3 c = texture2D(t, vUv).rgb * 4.0; for (int i = 0; i < 4; i++) c += texture2D(t, vUv + (vec2(i & 1, i >> 1) * 2.0 - 1.0) * px).rgb; gl_FragColor = vec4(c / 8.0, 1.0); }`)
    this.mSube = pase({ t: u(null), base: u(null), px: u(new THREE.Vector2()), radio: u(0.7) }, `
      uniform sampler2D t, base; uniform vec2 px; uniform float radio;
      void main() {
        vec3 c = vec3(0.0);
        for (int x = -1; x <= 1; x++) for (int y = -1; y <= 1; y++) c += texture2D(t, vUv + vec2(x, y) * px).rgb * float((2 - abs(x)) * (2 - abs(y)));
        gl_FragColor = vec4(mix(texture2D(base, vUv).rgb, c / 16.0, radio), 1.0);
      }`)
    this.mFinal = pase({ t: u(null), foco: u(null), brillo: u(null), conFoco: u(0), glow: u(0), vineta: u(0), grano: u(0), azar: u(0), aspecto: u(1) }, `
      uniform sampler2D t, foco, brillo; uniform float conFoco, glow, vineta, grano, azar, aspecto;
      float ruido(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031 + azar); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
      void main() {
        vec3 c = texture2D(t, vUv).rgb;
        if (conFoco > 0.5) { vec4 f = texture2D(foco, vUv); c = mix(c, f.rgb, smoothstep(0.35, 1.1, f.a)); }
        c += texture2D(brillo, vUv).rgb * glow;
        vec2 d = (vUv - 0.5) * vec2(aspecto, 1.0); c *= mix(1.0, smoothstep(1.05, 0.25, length(d)), vineta);
        gl_FragColor = vec4(c, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        float l = dot(gl_FragColor.rgb, vec3(0.299, 0.587, 0.114));
        gl_FragColor.rgb += (ruido(gl_FragCoord.xy) + ruido(gl_FragCoord.xy + 71.7) - 1.0) * grano * sqrt(max(l, 0.0)) * (1.0 - 0.6 * l); // el negro queda negro
      }`, { toneMapped: true })
  }

  medida(w, h) {
    if (w === this.w && h === this.h) return
    this.w = w; this.h = h; this.escena.setSize(w, h)
    const m = k => [Math.max(2, Math.ceil(w / k)), Math.max(2, Math.ceil(h / k))]
    this.media.setSize(...m(2)); this.foco.setSize(...m(2))
    this.baja.forEach((r, i) => r.setSize(...m(4 << i))); this.sube.forEach((r, i) => r.setSize(...m(4 << i)))
  }

  pasar(material, destino, valores) {
    for (const [k, v] of Object.entries(valores)) { const o = material.uniforms[k]; if (Array.isArray(v)) o.value.set(...v); else o.value = v }
    this.tri.material = material; this.renderer.setRenderTarget(destino); this.renderer.render(this.lienzo, this.camara)
  }

  // `e`: valores de efectos, `lente`: desenfoque en fracción de alto de pantalla a distancia infinita, `foco`: distancia enfocada
  dibujar(scene, camera, e, lente, foco, azar) {
    const r = this.renderer, t = this.escena.texture, { w, h } = this, px = o => [1 / o.width, 1 / o.height]
    r.setRenderTarget(this.escena); r.render(scene, camera)
    const conFoco = lente > 0, H = this.media.height, tope = Math.max(3, H * 0.022)
    if (conFoco) {
      this.pasar(this.mPrepara, this.media, { t, z: this.escena.depthTexture, px: [1 / w, 1 / h], cam: [camera.near, camera.far, foco, lente * H / 2], tope })
      this.pasar(this.mBokeh, this.foco, { t: this.media.texture, px: px(this.media), tope })
    }
    if (e.glow > 0) {
      this.pasar(this.mUmbral, this.baja[0], { t, px: [1 / w, 1 / h], umbral: e.umbral })
      for (let i = 1; i < NIVELES; i++) this.pasar(this.mBaja, this.baja[i], { t: this.baja[i - 1].texture, px: px(this.baja[i - 1]) })
      for (let i = NIVELES - 2; i >= 0; i--) { const s = i === NIVELES - 2 ? this.baja[i + 1] : this.sube[i + 1]; this.pasar(this.mSube, this.sube[i], { t: s.texture, base: this.baja[i].texture, px: px(s), radio: e.radio }) }
    }
    this.pasar(this.mFinal, null, { t, foco: this.foco.texture, brillo: this.sube[0].texture, conFoco: +conFoco, glow: e.glow, vineta: e.vineta, grano: e.grano, azar, aspecto: w / h })
  }
}
