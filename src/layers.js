import * as THREE from 'three'

// Compone las capas en GPU sobre dos texturas:
//   color    (4096; 2048 en celulares) lo que se ve
//   material (la mitad) R = cobertura del impreso, G = roughness, B = metalness (premultiplicados)
// Se redibuja solo cuando cambia algo: la animación no paga nada por la cantidad de capas.
export const LADO = 4096 // las posiciones se miden siempre en esta plantilla, tenga la textura el tamaño que tenga

export class Capas {
  constructor(renderer, lado = LADO) {
    this.renderer = renderer; this.liviana = lado < LADO
    const max = renderer.capabilities.maxTextureSize, rt = l => {
      const t = new THREE.WebGLRenderTarget(l, l, { depthBuffer: false, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter })
      t.texture.anisotropy = this.liviana ? 4 : renderer.capabilities.getMaxAnisotropy(); return t
    }
    this.color = rt(Math.min(lado, max)); this.material = rt(Math.min(lado / 2, max))
    this.nivel = Math.log2(LADO / 2 / this.material.width) // cuántos mipmaps menos tiene
    this.camera = new THREE.OrthographicCamera(-1, 1, 1, -1, -1, 1)
    this.scene = new THREE.Scene()
    // Se mezcla en sRGB, igual que Figma o Photoshop; el material lo pasa a lineal al leerlo.
    this.shader = new THREE.ShaderMaterial({
      uniforms: { tMap: { value: null }, conMapa: { value: 0 }, tinte: { value: new THREE.Vector3(1, 1, 1) }, valor: { value: new THREE.Vector4() }, paso: { value: 0 }, opacidad: { value: 1 }, enNegro: { value: 0 } },
      vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4((modelMatrix * vec4(position, 1.0)).xy, 0.0, 1.0); }',
      fragmentShader: `varying vec2 vUv; uniform sampler2D tMap; uniform float conMapa, paso, opacidad, enNegro; uniform vec3 tinte; uniform vec4 valor;
        void main() {
          vec4 t = conMapa > 0.5 ? texture2D(tMap, vUv) : vec4(1.0); t *= opacidad; // premultiplicada
          if (enNegro > 0.5 && t.a > 0.0) { // el crema pasa a negro; en los bordes, en proporción
            const vec3 crema = vec3(1.0, 0.961, 0.863); t.rgb = max(t.rgb - crema * t.a * clamp(1.0 - distance(t.rgb / t.a, crema) / 0.58, 0.0, 1.0), 0.0);
          }
          gl_FragColor = paso < 0.5 ? vec4(t.rgb * tinte, t.a) : vec4(valor.xyz * t.a, t.a);
        }`,
      transparent: true, depthTest: false, depthWrite: false, side: THREE.DoubleSide,
      blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
    })
    const g = new THREE.BufferGeometry() // v hacia abajo, como glTF
    g.setAttribute('position', new THREE.Float32BufferAttribute([-0.5, -0.5, 0, 0.5, -0.5, 0, 0.5, 0.5, 0, -0.5, 0.5, 0], 3))
    g.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 1, 0, 1, 1, 0, 1], 2)); g.setIndex([0, 1, 2, 0, 2, 3])
    this.quad = new THREE.Mesh(g, this.shader); this.quad.frustumCulled = false; this.scene.add(this.quad)
    this.cache = new Map(); this.turno = 0
  }

  textura(url) {
    if (this.liviana) url = url.replace(/\/((?:base|cuello)-[^/]+)$/, '/2k/$1') // las de plantilla completa; las genera scripts/optimizar.py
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

  async precargar(urls) { // de a tres, para no taparle la conexión a lo que se pida en el momento
    const l = [...new Set(urls)], bajar = async () => { while (l.length) await this.textura(l.shift()).catch(() => {}) }
    await Promise.all([bajar(), bajar(), bajar()])
  }

  async imagen(url, lugar, extra) {
    const map = await this.textura(url), r = map.image.height / map.image.width, w = Math.min(lugar.ancho, (lugar.alto ?? Infinity) / r)
    return { map, x: lugar.x, y: lugar.y, w, h: w * r, giro: lugar.giro, ...extra }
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
        usadas.add(c.map); u.tMap.value = c.map ?? null; u.conMapa.value = c.map ? 1 : 0; u.paso.value = paso; u.opacidad.value = c.opacidad ?? 1; u.enNegro.value = c.enNegro ? 1 : 0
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

// Suma color compuesto, tejido e impresos. `tipo`: 'tela', 'stiff' (cuello y puños) o 'hilo'.
// Devuelve los uniforms para poder ajustarlos en vivo.
export const repetida = (url, renderer, flipY = false) => { const t = new THREE.TextureLoader().load(url, () => renderer.userData.pintar?.()); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.flipY = flipY; t.anisotropy = renderer.userData.anisotropia ?? 8; return t }

// Rib de algodón: repeticiones de la imagen (8 canales) en el ancho de la plantilla. 56 = un canal cada 2,8 mm
const RIB = '56.0', SURCO = 'mix(1.0, fino.b / 0.92, min(uFino.x, 1.5))' // 0.92 = promedio de la imagen: de lejos el color no cambia

// `rib` (con 'tela'): toda la pieza va en rib, pero lleva impresos
export function vestir(material, capas, tipo, mapa, valores, renderer, rib = false) {
  const enTela = rib ? '0.0' : 'step(0.045, vPlantilla.y)' // el triangulito del cuello es de la misma malla que el cuerpo, pero va en rib
  const antes = material.onBeforeCompile, clave = material.customProgramCacheKey()
  const uniforms = {
    uPropio: material.userData.propio = { value: new THREE.Vector4(0, 0, 0, 0) }, // un color fijo en vez del diseño (los tubitos); w: si se usa
    uColor: { value: capas.color.texture }, uImpreso: { value: capas.material.texture },
    ...valores,
    ...(tipo === 'hilo' ? { uMapa: { value: repetida(mapa, renderer, true) } } : {}), // las demás texturas vienen en `valores`
  }
  const uvPlantilla = tipo === 'hilo' ? 'uv1' : 'uv' // el hilo trae dos UV: puntada y plantilla
  material.onBeforeCompile = (s, r) => {
    antes(s, r); Object.assign(s.uniforms, uniforms)
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\nvarying vec2 vPlantilla, vFino; ${tipo === 'hilo' ? 'attribute vec2 uv1;' : ''}`)
      // vFino: UV de Blender (v hacia arriba) girada 90°, como el nodo Mapping
      .replace('#include <uv_vertex>', `#include <uv_vertex>\nvPlantilla = ${uvPlantilla}; vFino = vec2(uv.y - 1.0, uv.x);`)
    s.fragmentShader = s.fragmentShader.replace('? 1.0 : 0.22;', '? 1.0 : 0.22 + uFino.z * 0.95;') // y con más luz
      .replace('#include <common>', `#include <common>
      varying vec2 vPlantilla, vFino; uniform sampler2D uColor, uImpreso, ${{ tela: 'uTejidoN, uTejidoR, uArrugas, uRib', stiff: 'uRib', hilo: 'uMapa' }[tipo]}; uniform vec4 uTela, uPropio; uniform vec3 uArr, uFino; uniform vec4 uRaso; uniform vec2 uRayas; // uRaso: rugosidad, metal, celdas, profundidad de las tiras
      uniform vec4 uCaja, uZona, uBordado; uniform sampler2D uBordadoC, uBordadoN; // uBordado: lugar del escudo.
      // uZona: x = posición de la luz, y = su fuerza, w = zona encendida
      // Inclina la normal según una textura con coordenadas q (la v de la textura crece hacia arriba en q)
      vec3 inclinar(vec3 N, vec3 pos, vec2 q, vec2 n) {
        vec3 px = dFdx(pos), py = dFdy(pos), a = cross(py, N), b = cross(N, px); vec2 ux = dFdx(q), uy = dFdy(q);
        vec3 T = a * ux.x + b * uy.x, B = a * ux.y + b * uy.y; float k = inversesqrt(max(max(dot(T, T), dot(B, B)), 1e-20));
        return normalize(N + (T * n.x + B * n.y) * k);
      }`)
      .replace('#include <map_fragment>', `
        vec3 pintura = texture2D(uColor, vPlantilla).rgb;
        pintura = mix(pintura, uPropio.rgb, uPropio.a);
        if (!gl_FrontFacing) pintura = mix(pintura, vec3(1.0), uFino.z); // el revés de la tela, más claro
        diffuseColor.rgb = mix(pow((pintura + 0.055) / 1.055, vec3(2.4)), pintura / 12.92, lessThanEqual(pintura, vec3(0.04045)));
        ${tipo === 'tela' ? `vec3 impreso = gl_FrontFacing ? texture2D(uImpreso, vPlantilla).rgb : vec3(0.0);
        vec3 fino = texture2D(uRib, vPlantilla * ${RIB}).rgb; float enRib = (1.0 - ${enTela}) * mix(1.0, uTela.z, impreso.r);
        diffuseColor.rgb *= mix(1.0, ${SURCO}, enRib);
        // La trama se apaga cuando cada punto ocupa menos de unos 3 píxeles: evita el moiré
        vec2 paso = fwidth(vPlantilla) * uTela.x * uRaso.z;
        vec2 qb = (vPlantilla - uBordado.xy) / max(uBordado.zw - uBordado.xy, 1e-5), dbx = dFdx(qb), dby = dFdy(qb);
        vec4 hilos = vec4(0.0); vec3 relieve = vec3(0.5, 0.5, 0.0);
        if (gl_FrontFacing && all(greaterThan(qb, vec2(0.0))) && all(lessThan(qb, vec2(1.0)))) {
          hilos = textureGrad(uBordadoC, qb, dbx, dby); relieve = textureGrad(uBordadoN, qb, dbx, dby).xyz;
          diffuseColor.rgb = mix(diffuseColor.rgb, hilos.rgb, hilos.a);
        }
        float cosido = relieve.z;
        float trama = ${enTela} * (1.0 - cosido) * mix(1.0, uTela.z, impreso.r) * (1.0 - smoothstep(0.28, 0.6, max(paso.x, paso.y)));
        // Tiras en bajo relieve: solo inclinan la normal en las dos paredes del canal, sin tocar color ni brillo
        float pared = 0.0;
        if (uRaso.w > 0.0 && gl_FrontFacing && ${enTela} > 0.5) {
          float x = fract(vPlantilla.x * uRayas.x + uRayas.y) - 0.5, w = max(fwidth(vPlantilla.x) * uRayas.x, 1e-5);
          float ancho = 0.06, real = max(ancho, w * 1.5); // de lejos la pared se ensancha y se suaviza, para que no titile
          pared = sign(x) * (1.0 - smoothstep(0.0, real, abs(abs(x) - 0.19))) * ancho / real * uRaso.w * (1.0 - cosido) * (1.0 - impreso.r);
        }` : tipo === 'stiff' ? `vec3 fino = texture2D(uRib, vPlantilla * ${RIB}).rgb; // canales verticales; de lejos se promedian solos
        diffuseColor.rgb *= ${SURCO};` : 'vec3 fino = texture2D(uMapa, vFino).rgb;'}
        ${tipo === 'hilo' ? 'diffuseColor.rgb = max(diffuseColor.rgb - 0.18, 0.0); diffuseColor.a = fino.b; if (fino.b < 0.01) discard;' : ''}`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n' + {
        tela: 'roughnessFactor = clamp(roughnessFactor * uRaso.x * mix(1.0, texture2D(uTejidoR, vPlantilla * uTela.x).g * 1.08, min(uTela.y, 1.0) * trama), 0.04, 1.0) * (1.0 - impreso.r) + impreso.g; roughnessFactor = mix(mix(roughnessFactor, 0.92, enRib * (1.0 - impreso.r)), 0.5, cosido);',
        stiff: 'roughnessFactor = 0.92;', hilo: 'roughnessFactor = uFino.y;' }[tipo])
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n' + (tipo === 'tela' ? `if (gl_FrontFacing) {
          vec2 n = (texture2D(uTejidoN, vPlantilla * uTela.x).xy * 2.0 - 1.0) * uTela.y * trama;
          n += (texture2D(uArrugas, vPlantilla * uArr.x).xy * 2.0 - 1.0) * (uArr.y + uArr.z * clamp(vPliegue, 0.0, 1.0)) * (1.0 - impreso.r * min(uRaso.y * 8.0, 1.0)); // el vinilo alisa el satinado
          n.x -= pared * 0.32; n += (fino.xy * 2.0 - 1.0) * uFino.x * enRib;
          const float e = 1.25 / 2048.0; // borde del impreso: pendiente de su cobertura
          n -= vec2(texture2D(uImpreso, vPlantilla + vec2(e, 0.0)).r - texture2D(uImpreso, vPlantilla - vec2(e, 0.0)).r,
                    texture2D(uImpreso, vPlantilla - vec2(0.0, e)).r - texture2D(uImpreso, vPlantilla + vec2(0.0, e)).r) * 0.45 * uTela.w * (1.0 - hilos.a);
          n = mix(n, (relieve.xy * 2.0 - 1.0) * 1.7, cosido);
          normal = inclinar(normal, -vViewPosition, vec2(vPlantilla.x, -vPlantilla.y), n);
        }` : tipo === 'stiff' ? 'normal = inclinar(normal, -vViewPosition, vec2(vPlantilla.x, -vPlantilla.y), (fino.xy * 2.0 - 1.0) * uFino.x);' // también del lado de adentro
        : 'if (gl_FrontFacing) normal = inclinar(normal, -vViewPosition, vFino, fino.xy * 2.0 - 1.0);'))
    // Una luz blanca que cruza lo seleccionable, y la zona que está bajo el cursor encendida
    if (tipo === 'tela') s.fragmentShader = s.fragmentShader.replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
      if (gl_FrontFacing && vPlantilla.y > 0.045 && uZona.y + uZona.w > 0.0) {
        float halo = (${[3, 4, 5].map(n => `textureLod(uImpreso, vPlantilla, ${(n - capas.nivel).toFixed(1)}).r`).join(' + ')}) / 3.0;
        float franja = (-vViewPosition.x + vViewPosition.y * -0.35 - uZona.x) / 0.17, luz = exp(-franja * franja) * uZona.y;
        vec2 cerca = smoothstep(uCaja.xy - 0.006, uCaja.xy, vPlantilla) * (1.0 - smoothstep(uCaja.zw, uCaja.zw + 0.006, vPlantilla));
        totalEmissiveRadiance += vec3(luz * (impreso.r * 1.1 + halo * 0.45) + uZona.w * cerca.x * cerca.y * (impreso.r * 0.16 + halo * 0.12));
      }`)
    if (tipo === 'tela') s.fragmentShader = s.fragmentShader.replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\nmetalnessFactor = max(metalnessFactor, uRaso.y * (1.0 - cosido)) * (1.0 - impreso.r) + impreso.b;')
  }
  material.customProgramCacheKey = () => clave + 'capas' + tipo + rib
  return material
}
