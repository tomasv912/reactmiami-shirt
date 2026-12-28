import * as THREE from 'three'

// Compone las capas en GPU sobre dos texturas:
//   color    (4096) lo que se ve
//   material (2048) R = cobertura del impreso, G = roughness, B = metalness (premultiplicados)
// Se redibuja solo cuando cambia algo: la animación no paga nada por la cantidad de capas.
export const LADO = 4096

export class Capas {
  constructor(renderer) {
    this.renderer = renderer
    const max = renderer.capabilities.maxTextureSize, rt = lado => {
      const t = new THREE.WebGLRenderTarget(lado, lado, { depthBuffer: false, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter })
      t.texture.anisotropy = renderer.capabilities.getMaxAnisotropy(); return t
    }
    this.color = rt(Math.min(LADO, max)); this.material = rt(Math.min(LADO / 2, max))
    this.camera = new THREE.OrthographicCamera(-1, 1, 1, -1, -1, 1)
    this.scene = new THREE.Scene()
    // Se mezcla en sRGB, igual que Figma o Photoshop; el material lo pasa a lineal al leerlo.
    this.shader = new THREE.ShaderMaterial({
      uniforms: { tMap: { value: null }, conMapa: { value: 0 }, tinte: { value: new THREE.Vector3(1, 1, 1) }, valor: { value: new THREE.Vector4() }, paso: { value: 0 } },
      vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4((modelMatrix * vec4(position, 1.0)).xy, 0.0, 1.0); }',
      fragmentShader: `varying vec2 vUv; uniform sampler2D tMap; uniform float conMapa, paso; uniform vec3 tinte; uniform vec4 valor;
        void main() {
          vec4 t = conMapa > 0.5 ? texture2D(tMap, vUv) : vec4(1.0); // premultiplicada
          gl_FragColor = paso < 0.5 ? vec4(t.rgb * tinte, t.a) : vec4(valor.xyz * t.a, t.a);
        }`,
      transparent: true, depthTest: false, depthWrite: false, side: THREE.DoubleSide,
      blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
    })
    const g = new THREE.BufferGeometry() // v hacia abajo, como glTF
    g.setAttribute('position', new THREE.Float32BufferAttribute([-0.5, -0.5, 0, 0.5, -0.5, 0, 0.5, 0.5, 0, -0.5, 0.5, 0], 3))
    g.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 1, 0, 1, 1, 0, 1], 2)); g.setIndex([0, 1, 2, 0, 2, 3])
    this.quad = new THREE.Mesh(g, this.shader); this.quad.frustumCulled = false; this.scene.add(this.quad)
    this.cache = new Map(); this.grillas = new Map(); this.turno = 0
  }

  textura(url) {
    if (!this.cache.has(url)) {
      const p = new THREE.ImageLoader().loadAsync(url).then(img => {
        const t = new THREE.Texture(img); t.flipY = false; t.premultiplyAlpha = true
        const chica = img.width < 2000; t.generateMipmaps = chica; t.minFilter = chica ? THREE.LinearMipmapLinearFilter : THREE.LinearFilter
        t.anisotropy = 4; t.needsUpdate = true; return t
      }, () => { this.cache.delete(url); throw new Error('No se pudo cargar ' + url) })
      this.cache.set(url, p)
    }
    return this.cache.get(url)
  }

  precargar(urls) { for (const u of urls) this.textura(u).catch(() => {}) }

  // Escribe con una tipografía hecha imagen. Devuelve una capa por letra.
  async texto(txt, fuente, lugar, extra) {
    const map = await this.textura(fuente.imagen), W = map.image.width, H = map.image.height, cw = W / fuente.columnas, ch = H / fuente.filas
    let caja = this.grillas.get(fuente.imagen)
    if (!caja) {
      const c = document.createElement('canvas'); c.width = W; c.height = H
      const x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(map.image, 0, 0); const px = x.getImageData(0, 0, W, H).data
      caja = {}
      ;[...fuente.orden].forEach((l, i) => {
        const x0 = Math.round(i % fuente.columnas * cw), y0 = Math.round(Math.floor(i / fuente.columnas) * ch); let a = cw, b = -1
        for (let y = 0; y < ch - 1; y++) for (let k = 0; k < cw - 1; k++) if (px[((y0 + y) * W + x0 + k) * 4 + 3] > 40) { if (k < a) a = k; if (k > b) b = k }
        if (b >= 0) caja[l] = { x0, y0, a: Math.max(0, a - 2), b: Math.min(cw, b + 3) }
      })
      this.grillas.set(fuente.imagen, caja)
    }
    const k = lugar.alto / ch, esp = fuente.espacio * ch, hueco = cw * 0.35
    const letras = [...txt].map(l => l === ' ' ? { w: hueco } : caja[l] && { ...caja[l], w: caja[l].b - caja[l].a }).filter(Boolean)
    const total = letras.reduce((s, l) => s + l.w, 0) + esp * Math.max(0, letras.length - 1)
    const sx = k * Math.min(1, lugar.anchoMax / (total * k || 1)); let x = lugar.x - total * sx / 2
    return letras.map(l => {
      const w = l.w * sx, capa = l.y0 === undefined ? null : { map, x: x + w / 2, y: lugar.y, w, h: lugar.alto, uv: [(l.x0 + l.a) / W, l.y0 / H, (l.x0 + l.b) / W, (l.y0 + ch) / H], ...extra }
      x += w + esp * sx; return capa
    }).filter(Boolean)
  }

  async imagen(url, lugar, extra) {
    const map = await this.textura(url), w = lugar.ancho
    return { map, x: lugar.x, y: lugar.y, w, h: w * map.image.height / map.image.width, giro: lugar.giro, ...extra }
  }

  // `armar` devuelve la lista de capas de abajo hacia arriba. Si llega un pedido nuevo, el viejo se descarta.
  async componer(armar, acabados) {
    const turno = ++this.turno, capas = (await armar()).flat().filter(Boolean)
    if (turno !== this.turno) return false
    const r = this.renderer, antes = r.getRenderTarget(), auto = r.autoClear, tono = r.toneMapping, fondo = r.getClearColor(new THREE.Color()), alfa = r.getClearAlpha()
    const u = this.shader.uniforms, uv = this.quad.geometry.attributes.uv, usadas = new Set()
    r.autoClear = false; r.toneMapping = THREE.NoToneMapping
    for (const [paso, rt] of [[0, this.color], [1, this.material]]) {
      r.setRenderTarget(rt); r.setClearColor(paso ? 0x000000 : 0xffffff, paso ? 0 : 1); r.clear()
      rt.texture.generateMipmaps = false
      const lista = capas.filter(c => !paso || !acabados[c.acabado]?.tinte)
      lista.forEach((c, i) => {
        if (i === lista.length - 1) rt.texture.generateMipmaps = true // una sola vez, al final
        const a = acabados[c.acabado] ?? {}, [u0, v0, u1, v1] = c.uv ?? [0, 0, 1, 1]
        usadas.add(c.map); u.tMap.value = c.map ?? null; u.conMapa.value = c.map ? 1 : 0; u.paso.value = paso
        const h = parseInt((c.tinte ?? '#ffffff').slice(1), 16); u.tinte.value.set((h >> 16) / 255, (h >> 8 & 255) / 255, (h & 255) / 255)
        u.valor.value.set(1, a.roughness ?? 0.5, a.metalness ?? 0, 1)
        uv.setXY(0, u0, v0); uv.setXY(1, u1, v0); uv.setXY(2, u1, v1); uv.setXY(3, u0, v1); uv.needsUpdate = true
        const m = this.quad; m.position.set((c.x ?? LADO / 2) / LADO * 2 - 1, (c.y ?? LADO / 2) / LADO * 2 - 1, 0); m.scale.set((c.w ?? LADO) / LADO * 2, (c.h ?? LADO) / LADO * 2, 1); m.rotation.z = THREE.MathUtils.degToRad(c.giro ?? 0)
        this.shader.uniformsNeedUpdate = true
        r.render(this.scene, this.camera)
      })
    }
    r.setRenderTarget(antes); r.autoClear = auto; r.toneMapping = tono; r.setClearColor(fondo, alfa)
    // Lo que no se usa en esta propuesta deja la memoria de la placa (la imagen queda en RAM)
    for (const p of this.cache.values()) p.then(t => { if (turno === this.turno && !usadas.has(t)) t.dispose() }, () => {})
    return true
  }
}

// Suma color compuesto, tejido e impresos al material que venga de Blender
export function vestir(material, capas, { tela, arrugas, tramaEnImpreso, relieve }, renderer) {
  const antes = material.onBeforeCompile, clave = material.customProgramCacheKey()
  const cargar = url => { const t = new THREE.TextureLoader().load(url); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = renderer.capabilities.getMaxAnisotropy(); return t }
  if (tela.base !== undefined) material.roughness = tela.base
  const uniforms = {
    uColor: { value: capas.color.texture }, uImpreso: { value: capas.material.texture }, uTejidoN: { value: cargar(tela.normal) }, uTejidoR: { value: cargar(tela.roughness) }, uArrugas: { value: cargar(arrugas.normal) },
    uArr: { value: new THREE.Vector3(arrugas.repeticion, arrugas.reposo, arrugas.pliegue) },
    uTela: { value: new THREE.Vector4(tela.repeticion, tela.intensidad, tramaEnImpreso, relieve) },
  }
  material.onBeforeCompile = (s, r) => {
    antes(s, r); Object.assign(s.uniforms, uniforms)
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vPlantilla;').replace('#include <uv_vertex>', '#include <uv_vertex>\nvPlantilla = uv;')
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
      varying vec2 vPlantilla; uniform sampler2D uColor, uImpreso, uTejidoN, uTejidoR, uArrugas; uniform vec4 uTela; uniform vec3 uArr;`)
      .replace('#include <map_fragment>', `
        vec3 pintura = texture2D(uColor, vPlantilla).rgb;
        diffuseColor.rgb = mix(pow((pintura + 0.055) / 1.055, vec3(2.4)), pintura / 12.92, lessThanEqual(pintura, vec3(0.04045)));
        vec3 impreso = gl_FrontFacing ? texture2D(uImpreso, vPlantilla).rgb : vec3(0.0);
        // La trama se apaga cuando cada punto ocupa menos de unos 3 píxeles: evita el moiré
        vec2 paso = fwidth(vPlantilla) * uTela.x * ${tela.celdas.toFixed(1)};
        float trama = mix(1.0, uTela.z, impreso.r) * (1.0 - smoothstep(0.28, 0.6, max(paso.x, paso.y)));`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
        roughnessFactor = roughnessFactor * texture2D(uTejidoR, vPlantilla * uTela.x).g * (1.0 - impreso.r) + impreso.g;`)
      .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\nmetalnessFactor = metalnessFactor * (1.0 - impreso.r) + impreso.b;')
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        if (gl_FrontFacing) {
          vec3 px = dFdx(-vViewPosition), py = dFdy(-vViewPosition); vec2 ux = dFdx(vPlantilla), uy = dFdy(vPlantilla);
          vec3 a = cross(py, normal), b = cross(normal, px);
          vec3 T = a * ux.x + b * uy.x, B = -(a * ux.y + b * uy.y); // +Y del normal map = arriba en la imagen
          float k = inversesqrt(max(max(dot(T, T), dot(B, B)), 1e-20));
          vec2 n = (texture2D(uTejidoN, vPlantilla * uTela.x).xy * 2.0 - 1.0) * uTela.y * trama;
          n += (texture2D(uArrugas, vPlantilla * uArr.x).xy * 2.0 - 1.0) * (uArr.y + uArr.z * clamp(vPliegue, 0.0, 1.0));
          // Borde del impreso: pendiente de su cobertura
          const float e = 1.25 / 2048.0;
          vec2 g = vec2(texture2D(uImpreso, vPlantilla + vec2(e, 0.0)).r - texture2D(uImpreso, vPlantilla - vec2(e, 0.0)).r,
                        texture2D(uImpreso, vPlantilla - vec2(0.0, e)).r - texture2D(uImpreso, vPlantilla + vec2(0.0, e)).r);
          n -= g * 0.45 * uTela.w;
          normal = normalize(normal + (T * n.x + B * n.y) * k);
        }`)
  }
  material.customProgramCacheKey = () => clave + 'capas'
  return material
}
