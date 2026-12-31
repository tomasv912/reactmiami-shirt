import * as THREE from 'three'
import { RectAreaLightUniformsLib } from '../vendor/RectAreaLightUniformsLib.js'
import { CONFIG, MOVIL, ANGOSTA } from './config.js'
import { drape } from './cloth.js'
import { Desenfoque } from './desenfoque.js'
import { traer } from './modelo.js'
import { Tela } from './tela.js'
import { Capas, vestir, repetida } from './layers.js'
import { CATALOGO } from './disenos.js'
import { DIRECCIONES } from './direcciones.js'
import { crearEditor, armarCapas, inicial, bordado, imagenes } from './editor.js'
import { crearFijo } from './fijo.js'
import { crearBarra } from './barra.js'

const $ = id => document.getElementById(id)
const canvas = $('escena'), say = t => { $('estado').textContent = t; $('estado').hidden = !t }
const V = CONFIG.valores, quieto = matchMedia('(prefers-reduced-motion: reduce)').matches; if (quieto) V.tela.brisa = 0 // quien pidió menos movimiento, no la ve
const LIVIANO = MOVIL ? CONFIG.movil : null; document.documentElement.classList.toggle('movil', MOVIL)
const LOCAL = location.hostname === 'localhost'

let renderer
try { renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' }) }
catch (err) { say('Este navegador no tiene WebGL activado'); throw err }
let pintar = 3 // cuadros pendientes: si nada cambia, no se dibuja
const refrescar = () => { pintar = 3 }
renderer.userData = { pintar: refrescar, anisotropia: LIVIANO ? 4 : 8 }
RectAreaLightUniformsLib.init()

const scene = new THREE.Scene()
scene.background = new THREE.Color(0)
const camera = new THREE.PerspectiveCamera(24, 1, 0.5, 40)

// ---------- Luz: el HDRI y las luces del .blend, más un relleno frontal ----------
const studio = new THREE.Scene(), pmrem = new THREE.PMREMGenerator(renderer), areas = []
const cielo = new THREE.Mesh(new THREE.SphereGeometry(20, 32, 16), new THREE.ShaderMaterial({
  uniforms: { map: { value: null }, fuerza: { value: 0.5 }, giro: { value: 0 } }, side: THREE.BackSide, depthWrite: false,
  vertexShader: 'varying vec3 d; void main() { d = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
  // mismo mapeo que Blender; la imagen guarda el HDR en escala logarítmica (scripts/texturas.py)
  fragmentShader: `uniform sampler2D map; uniform float fuerza, giro; varying vec3 d;
    void main() { vec3 n = normalize(d); vec2 u = vec2(fract(atan(n.z, n.x) / 6.2831853 + 0.5 + giro), asin(clamp(n.y, -1.0, 1.0)) / 3.14159265 + 0.5);
      gl_FragColor = vec4((exp2(textureLod(map, u, 0.0).rgb * log2(1.0 + 18.338867 * 16.0)) - 1.0) / 16.0 * fuerza, 1.0); }`,
}))
const panelDeLuz = (x, y, z, w, h) => {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }))
  m.position.set(x, y, z); m.lookAt(0, 0, 0); studio.add(m); return m.material.color
}
studio.add(cielo)
const rellenos = [panelDeLuz(-2.5, 2.2, 6, 5, 5), panelDeLuz(4, 0.5, 5, 2.5, 5)]
const estudio = new THREE.TextureLoader().loadAsync(CONFIG.texturas + 'estudio.webp').then(map => { map.minFilter = THREE.LinearFilter; map.generateMipmaps = false; cielo.material.uniforms.map.value = map })
let ambiente = null, ambienteViejo = true
function iluminar() {
  const l = V.luz, u = cielo.material.uniforms
  u.fuerza.value = l.hdri; u.giro.value = l.giro / 360; rellenos[0].setScalar(l.relleno); rellenos[1].setScalar(l.relleno * 0.5)
  const nuevo = pmrem.fromScene(studio, 0.02); scene.environment = nuevo.texture; ambiente?.dispose(); ambiente = nuevo; ambienteViejo = false
}

function addLights(list) {
  for (const l of list) {
    const color = new THREE.Color(...l.color); let o, k
    const frente = () => o.target.position.copy(new THREE.Vector3(0, 0, -1).applyQuaternion(new THREE.Quaternion(...l.quat)).add(new THREE.Vector3(...l.pos)))
    if (l.type === 'AREA') { o = new THREE.RectAreaLight(color, 1, l.w, l.h); k = 1 / (Math.PI * l.w * l.h); o.quaternion.fromArray(l.quat) }
    else if (l.type === 'SUN') { o = new THREE.DirectionalLight(color); k = 1; frente() }
    else if (l.type === 'SPOT') { o = new THREE.SpotLight(color, 1, 0, l.angle / 2, l.blend); k = 1 / (4 * Math.PI); frente() }
    else { o = new THREE.PointLight(color); k = 1 / (4 * Math.PI) }
    o.position.fromArray(l.pos); scene.add(o); if (o.target) scene.add(o.target)
    const clave = 'area' + (areas.length + 1); V.luz[clave] ??= l.energy
    areas.push(() => { o.intensity = V.luz[clave] * k })
  }
}

// ---------- Valores de config.js ----------
const fino = { uRib: { value: repetida('./disenos/tela/rib.avif', renderer) }, uTejidoN: { value: null }, uTejidoR: { value: null }, uArrugas: { value: null }, uRaso: { value: new THREE.Vector4() }, uRayas: { value: new THREE.Vector2() }, uTela: { value: new THREE.Vector4() }, uArr: { value: new THREE.Vector3() }, uFino: { value: new THREE.Vector3() }, uCaja: { value: new THREE.Vector4() }, uZona: { value: new THREE.Vector4() }, uBordado: { value: new THREE.Vector4() }, uBordadoC: { value: null }, uBordadoN: { value: null } }, deTela = []
const telas = new Map(), texturasDe = id => { // se cargan recién cuando se usan
  const t = CATALOGO.telas[id]; if (!telas.has(id)) telas.set(id, [t.normal, t.roughness, t.arrugas.normal].map(u => repetida(u, renderer)))
  return telas.get(id)
}
function aplicar(grupo) {
  if (!grupo || grupo === 'luz') {
    areas.forEach(f => f()); ambienteViejo = true
    renderer.toneMapping = V.luz.tono === 'agx' ? THREE.AgXToneMapping : THREE.NeutralToneMapping; renderer.toneMappingExposure = 2 ** V.luz.exposicion
  }
  if (!grupo || grupo === 'material') {
    const m = V.material, t = CATALOGO.telas[m.tela];
    [fino.uTejidoN.value, fino.uTejidoR.value, fino.uArrugas.value] = texturasDe(m.tela)
    fino.uRaso.value.set(t.rugosidad, t.metal, t.celdas, t.rayas ? m.rayas : 0); if (t.rayas) fino.uRayas.value.set(t.rayas.cantidad, t.rayas.corrimiento)
    fino.uTela.value.set(t.repeticion, m.trama, CATALOGO.tramaEnImpreso, m.vinilo)
    fino.uArr.value.set(t.arrugas.repeticion, t.arrugas.reposo, m.arrugas); fino.uFino.value.set(m.cuello, m.hilo, m.interior)
    for (const x of deTela) x.roughness = m.rugosidad
  }
  if (grupo === 'camara') resize()
  if (grupo === 'tela' && tela) tela.quieta = false
  refrescar()
}

let tela = null, editor = null, girando = false, half = new THREE.Vector3(0.8, 0.95, 0.4)
const spin = { active: false, dx: 0, dy: 0 }

// ---------- Encuadre: scroll acerca o aleja, Shift + arrastrar mueve la cámara ----------
let zoom = 1
const vista = new THREE.Vector2(), destino = new THREE.Vector2()
const encuadrar = () => { // cuanto más cerca, más lejos se puede ir; alejado vuelve solo al centro
  const k = Math.max(0, 1 - 1 / zoom) * 1.2
  destino.x = THREE.MathUtils.clamp(destino.x, -half.x * k, half.x * k); destino.y = THREE.MathUtils.clamp(destino.y, -half.y * k, half.y * k); refrescar()
}
const desplazar = (px, py) => { // lo que está bajo el cursor acompaña a la mano
  const u = 2 * camera.position.z * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) / (canvas.clientHeight * camera.zoom)
  destino.x -= px * u; destino.y += py * u; encuadrar()
}

// ---------- Tamaño y resolución ----------
let calidad = 1 // baja sola si la placa no llega a 60 cuadros
const TOPE = 8e6 // píxeles: en pantallas muy grandes, más que esto cuesta y no se nota
function resize() {
  const w = canvas.clientWidth, h = canvas.clientHeight
  if (!w || !h) return
  const d = Math.max(1, Math.min(THREE.MathUtils.clamp(devicePixelRatio, 1.5, LIVIANO?.nitidez ?? 2), Math.sqrt(TOPE / (w * h))) * calidad) // nunca menos que la pantalla común: más abajo se ven los bordes
  renderer.setPixelRatio(d); renderer.setSize(w, h, false)
  camera.aspect = w / h; camera.fov = 2 * THREE.MathUtils.radToDeg(Math.atan(12 / V.camara.lente)) // sensor de 24 mm de alto
  const t = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2))
  const distancia = Math.max(half.y * Math.max(1.3, h / Math.max(h - (w < ANGOSTA ? 200 : 152), 120)) / t, /* en pantallas bajas deja libre la barra */ half.x * 1.22 / (t * camera.aspect)) + half.z
  camera.position.set(vista.x, vista.y, distancia); camera.near = Math.max(0.1, distancia - 2.5); camera.far = distancia + 3
  camera.updateProjectionMatrix(); for (const d of DIRECCIONES) d.editor?.medir(w, h); refrescar()
}
const watchSize = new ResizeObserver(resize); watchSize.observe(canvas)

// ---------- Puntero: sobre la camiseta se toca la tela, sobre el fondo se rota ----------
const ray = new THREE.Raycaster(), plane = new THREE.Plane(), tmp = new THREE.Vector3(), prev = new THREE.Vector3()
let mode = null, id = null, x = 0, y = 0, recorrido = 0, time = 0, over = false
// Dos dedos: pellizcar acerca o aleja, y arrastrarlos juntos mueve la cámara
const dedos = new Map(); let pinza = null
const medirPinza = () => { const [a, b] = dedos.values(); return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, d: Math.max(20, Math.hypot(a.x - b.x, a.y - b.y)) } }
const pellizcar = () => {
  const p = medirPinza(), antes = zoom; desplazar(p.x - pinza.x, p.y - pinza.y)
  zoom = THREE.MathUtils.clamp(zoom * p.d / pinza.d, 1 / CONFIG.zoom.lejos, CONFIG.zoom.cerca); pinza = p
  const u = 2 * camera.position.z * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) / canvas.clientHeight * (1 / antes - 1 / zoom) // lo que está entre los dedos queda ahí
  destino.x += (p.x - canvas.clientWidth / 2) * u; destino.y -= (p.y - canvas.clientHeight / 2) * u; encuadrar()
}
const soltarDedo = e => { if (dedos.delete(e.pointerId) && mode === 'pinza' && dedos.size < 2) mode = pinza = null }
const aim = e => {
  const r = canvas.getBoundingClientRect()
  ray.setFromCamera(new THREE.Vector2((e.clientX - r.left) / r.width * 2 - 1, 1 - (e.clientY - r.top) / r.height * 2), camera)
  return tela.raycast(ray.ray)
}
canvas.addEventListener('pointerdown', e => {
  if (e.pointerType === 'touch') {
    dedos.set(e.pointerId, { x: e.clientX, y: e.clientY })
    if (dedos.size === 2 && tela && !girando) { tela.endDrag(); tela.touch(null); spin.active = false; canvas.setPointerCapture(e.pointerId); mode = 'pinza'; id = null; pinza = medirPinza(); return }
  }
  if (!tela || girando || mode || e.button) return
  canvas.classList.add('raton') // el borde de foco es solo para quien llega con el teclado
  if (e.shiftKey) {
    canvas.setPointerCapture(e.pointerId); id = e.pointerId; x = e.clientX; y = e.clientY
    tela.touch(null); over = false; mode = 'mover'; canvas.style.cursor = 'grabbing'; return
  }
  const hit = aim(e)
  canvas.setPointerCapture(e.pointerId); id = e.pointerId; x = e.clientX; y = e.clientY
  tela.touch(null)
  if (hit) { mode = 'tela'; plane.setFromNormalAndCoplanarPoint(camera.getWorldDirection(tmp), hit.point); tela.startDrag(hit) }
  else { mode = 'rotar'; spin.active = true }
  recorrido = 0; canvas.style.cursor = 'grabbing'
})
canvas.addEventListener('pointermove', e => {
  if (dedos.has(e.pointerId)) dedos.set(e.pointerId, { x: e.clientX, y: e.clientY })
  if (!tela || girando) return
  if (mode === 'pinza') { pellizcar(); return }
  if (mode && e.pointerId !== id) return
  if (mode) recorrido += Math.abs(e.movementX) + Math.abs(e.movementY)
  if (mode === 'rotar') { spin.dx += (e.clientX - x) * 0.008; spin.dy += (e.clientY - y) * 0.003; x = e.clientX; y = e.clientY; return }
  if (mode === 'mover') { desplazar(e.clientX - x, e.clientY - y); x = e.clientX; y = e.clientY; return }
  if (!mode && e.shiftKey) { tela.touch(null); over = false; canvas.style.cursor = 'move'; return }
  if (!mode && e.pointerType === 'touch') return
  const hit = aim(e)
  if (mode === 'tela') { if (ray.ray.intersectPlane(plane, tmp)) tela.moveDrag(tmp); return }
  canvas.style.cursor = !hit ? 'ew-resize' : editor?.texto(e.clientX, e.clientY) ? 'text' : 'grab'
  if (e.pointerType !== 'mouse') return
  if (hit) {
    const dt = Math.max((e.timeStamp - time) / 1000, 0.008)
    tela.touch(hit, over ? tmp.subVectors(hit.point, prev).divideScalar(dt).clone() : new THREE.Vector3(), ray.ray.direction)
    prev.copy(hit.point); time = e.timeStamp
  } else tela.touch(null)
  over = !!hit
})
const release = e => {
  soltarDedo(e)
  if (!mode || e.pointerId !== id) return
  if (mode === 'rotar' && recorrido < 4 && e.type === 'pointerup') editor?.cerrar() // un clic en el fondo cierra el panel
  tela.endDrag(); spin.active = false; mode = null; over = false
}
canvas.addEventListener('dblclick', e => { if (tela && !girando && !e.shiftKey && aim(e)) editor?.escribir(e.clientX, e.clientY) })
for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) canvas.addEventListener(t, release)
canvas.addEventListener('pointerleave', e => { if (!mode) { tela?.touch(null); over = false } })
for (const t of ['keydown', 'keyup']) addEventListener(t, e => { if (e.key === 'Shift' && !mode) canvas.style.cursor = t === 'keydown' ? 'move' : '' })
canvas.addEventListener('blur', () => canvas.classList.remove('raton'))
canvas.addEventListener('keydown', e => {
  const m = e.shiftKey && { ArrowLeft: [60, 0], ArrowRight: [-60, 0], ArrowUp: [0, 60], ArrowDown: [0, -60] }[e.key]
  if (m) { desplazar(...m); e.preventDefault(); return }
  const d = { ArrowLeft: -1.8, ArrowRight: 1.8 }[e.key]
  if (d && tela && !girando) { tela.impulso(d); e.preventDefault() }
})

// Scroll: arriba acerca, abajo aleja
canvas.addEventListener('wheel', e => {
  e.preventDefault()
  const px = (e.deltaY || e.deltaX) * (e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? innerHeight : 1)
  // el pellizco del trackpad llega como wheel + ctrl, con deltas mucho más chicos
  zoom = THREE.MathUtils.clamp(zoom * Math.exp(-THREE.MathUtils.clamp(px, -120, 120) * (e.ctrlKey ? 0.01 : 0.001)), 1 / CONFIG.zoom.lejos, CONFIG.zoom.cerca); encuadrar()
}, { passive: false })

// ---------- Direcciones ----------
// Cada una tiene su modelo, su tela y lo que se eligió en ella. En pantalla hay una sola: `activa`.
const capas = new Capas(renderer, LIVIANO?.textura), giro = new THREE.Group(); scene.add(giro) // `giro`: solo para pasar de una a otra
const desenfoque = new Desenfoque(renderer, scene, camera, giro, CONFIG.obturador, LIVIANO?.vecinos)
const pide = new URLSearchParams(location.search), sola = DIRECCIONES.find(d => d.id === pide.get('solo')), ULTIMA = 'camiseta-direccion'
let guardada = null; try { guardada = localStorage.getItem(ULTIMA) } catch {}
let activa = sola ?? DIRECCIONES.find(d => d.id === pide.get('d')) ?? DIRECCIONES.find(d => d.id === guardada) ?? DIRECCIONES[0], pedida = activa
const bordados = new Map(), cargarBordado = url => {
  if (!bordados.has(url)) bordados.set(url, Promise.all(['bordado', 'relieve'].map(async n => {
    const t = await new THREE.TextureLoader().loadAsync(`${url}-${n}.webp`)
    return Object.assign(t, { flipY: false, anisotropy: 8, colorSpace: n === 'bordado' ? THREE.SRGBColorSpace : THREE.NoColorSpace })
  })).catch(e => { bordados.delete(url); throw e }))
  return bordados.get(url)
}
// Muestra la dirección activa. Cada modelo lleva sus vivos: cambian junto con el diseño
const mostrar = () => {
  for (const d of DIRECCIONES) if (d.grupo) d.grupo.visible = d === activa
  editor = activa.editor; for (const d of DIRECCIONES) d.editor?.mostrar(d === activa)
  if (!activa.grupo) return
  if (tela !== activa.tela) desenfoque.cortar()
  tela = activa.tela; half = activa.half
  const { bases, modelos } = activa.catalogo, { modelo, tubitos } = bases.find(b => b.id === activa.estado.base), si = modelos.find(m => m.id === modelo).vivos, h = parseInt((tubitos ?? '#000000').slice(1), 16)
  for (const [rol, malla] of activa.mallas) { malla.visible = si.includes(rol); malla.material.userData.propio.value.set((h >> 16) / 255, (h >> 8 & 255) / 255, (h & 255) / 255, tubitos ? 1 : 0) }
}
let sacude = false // al elegir otra base, la camiseta nueva aparece con un sacudón
const componer = () => {
  const b = activa.bordado(), texturas = cargarBordado(b.url)
  return capas.componer(async () => (await Promise.all([activa.armar(capas), texturas]))[0], CATALOGO.acabados).then(async listo => {
    if (listo) { [fino.uBordadoC.value, fino.uBordadoN.value] = await texturas; fino.uBordado.value.set(...b.caja) }
    return listo
  })
  .then(listo => { if (listo) { mostrar(); if (sacude && tela && !girando) tela.sacudir(V.tela.sacudon); sacude = false } refrescar(); if (listo && tela) say('') }, err => { console.error(err); say(err.message) })
}
if (CONFIG.editor) $('editor').addEventListener('wheel', e => { e.preventDefault(); canvas.dispatchEvent(new WheelEvent('wheel', e)) }, { passive: false }) // la rueda sobre la interfaz también hace zoom
else $('editor').remove()
for (const d of DIRECCIONES) {
  if (sola && d !== sola) continue
  const fijo = d.editable ? null : crearFijo(d, componer)
  if (CONFIG.editor) d.editor = crearEditor($('editor'), {
    camera, canvas, brillo: fino, refrescar, fijo, alCambiar: componer,
    mirar: lado => { if (tela && lado) tela.girar({ espalda: Math.PI, manga: -1.1, otra: 1.1 }[lado] ?? 0) },
  })
  if (fijo) { Object.assign(d, fijo, { elegirBase: id => { fijo.elegirBase(id); d.editor?.ubicar() } }); continue }
  const estado = d.editor?.estado ?? inicial()
  Object.assign(d, { estado, armar: capas => armarCapas(capas, estado), bordado: () => bordado(estado), imagenes, elegirBase: id => d.editor.elegirBase(id) })
}
editor = activa.editor; for (const d of DIRECCIONES) d.editor?.mostrar(d === activa)
const barra = CONFIG.editor ? crearBarra($('editor'), { direcciones: sola ? [sola] : DIRECCIONES, alElegir: (d, id) => { sacude = !quieto; d.elegirBase(id) }, alCambiar: d => cambiarA(d), alAyudar: () => DIRECCIONES.forEach(d => d.editor?.cerrar?.()) }) : null
barra?.mostrar(activa); barra?.marcar(activa.id)

// Trae el modelo de una dirección y le arma la tela y los materiales. Una sola vez.
const cargar = d => d.lista ??= (async () => {
  const piezas = (await Promise.all([d.modelo, ...d.vivos ?? []].map(traer))).flat(), proxy = piezas.find(p => p.escena), datos = JSON.parse(proxy.escena), mallas = piezas.filter(p => p !== proxy)
  proxy.geometry.computeBoundingBox(); const box = proxy.geometry.boundingBox.clone(), c = box.getCenter(new THREE.Vector3())
  if (!areas.length) { // las luces son las de la primera: todas las direcciones comparten el estudio
    addLights(datos.luces); scene.children.forEach(o => { if (o.isLight || o.type === 'Object3D') o.position.sub(c) })
    V.luz.hdri ??= datos.hdri ?? 1; for (const m of [V.material, ...Object.values(CONFIG.materiales)]) m.rugosidad ??= datos.materiales?.Remera_quads?.Roughness ?? 0.5
  }
  for (const { geometry } of piezas) geometry.translate(-c.x, -c.y, -c.z)
  const suya = await Tela.crear(proxy.geometry, mallas.map(m => m.geometry), V.tela, LIVIANO ? { subpasos: LIVIANO.subpasos, vecinos: LIVIANO.vecinos, suave: true } : undefined), grupo = new THREE.Group(), vivos = []
  grupo.visible = false
  for (const { geometry, rol, material: nombre } of mallas) {
    const m = drape(new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, roughness: datos.materiales?.[nombre]?.Roughness ?? 0.5 }), suya)
    const encima = k => Object.assign(m, { polygonOffset: true, polygonOffsetFactor: -k, polygonOffsetUnits: -k }) // apoyado sobre la tela, sin que lo atraviese
    if (nombre === 'Tag') {
      m.map = Object.assign(await new THREE.TextureLoader().loadAsync(CONFIG.texturas + 'parche.webp'), { flipY: false, colorSpace: THREE.SRGBColorSpace, anisotropy: 8 }); encima(8)
    } else if (nombre === 'Sewing') {
      vestir(m, capas, 'hilo', CONFIG.texturas + 'hilo.webp', fino, renderer); m.transparent = true; m.depthWrite = false; encima(4)
    } else if (nombre === 'Stiff' && rol !== 'sleeves') vestir(m, capas, 'stiff', null, fino, renderer)
    else { vestir(m, capas, 'tela', null, fino, renderer, rol === 'sleeves'); m.roughness = V.material.rugosidad; deTela.push(m); if (rol !== 'camiseta') encima(2) } // la franja del hombro va en rib, con lo impreso encima
    if (rol === 'camiseta' && nombre === 'Remera_quads') d.editor?.conectar(suya, geometry)
    const malla = new THREE.Mesh(geometry, m); malla.frustumCulled = false; if (m.transparent) malla.renderOrder = 1; grupo.add(malla)
    if (d.catalogo.modelos.some(m => m.vivos.includes(rol))) vivos.push([rol, malla])
  }
  giro.add(grupo); Object.assign(d, { grupo, tela: suya, mallas: vivos, half: box.getSize(new THREE.Vector3()).multiplyScalar(0.5) })
  return d
})().catch(e => { d.lista = null; throw e })

// De una dirección a otra: la camiseta gira hasta quedar de canto y ahí entra la nueva, mirando hacia el mismo lado
let pase = null
const girar = (de, a, dura, curva) => quieto ? null : new Promise(fin => { pase = { de, a, dura, curva, t: 0, fin } })
const avanzarGiro = dt => {
  if (!pase) return
  const p = pase, k = Math.min(1, (p.t += dt) / p.dura); giro.rotation.y = p.de + (p.a - p.de) * p.curva(k); refrescar()
  if (k === 1) { pase = null; p.fin() }
}
let cambiando = false
async function cambiarA(d) {
  pedida = d; barra?.marcar(d.id, !d.grupo); if (cambiando) return
  cambiando = true
  try {
    while (pedida !== activa) {
      const nueva = pedida, d = DIRECCIONES.indexOf(nueva) > DIRECCIONES.indexOf(activa) ? 1 : -1
      await cargar(nueva); await Promise.all([nueva.armar(capas), cargarBordado(nueva.bordado().url), renderer.compileAsync(nueva.grupo, camera, scene)])
      if (pedida !== nueva) continue
      barra?.marcar(nueva.id); editor?.mostrar(false); barra?.mostrar(nueva, d)
      tela.endDrag(); tela.touch(null); spin.active = false; mode = null; over = false; girando = true
      await girar(0, d * Math.PI / 2, 0.38, k => k * k)
      nueva.tela.poner(activa.tela.yaw); activa = nueva; nueva.tela.avanzar(0, { active: false, dx: 0, dy: 0 }, 1); await nueva.tela.turno
      await componer(); resize(); giro.rotation.y = quieto ? 0 : -d * Math.PI / 2; desenfoque.cortar()
      await girar(-d * Math.PI / 2, 0, 0.62, k => 1 - (1 - k) ** 3); girando = false
      try { localStorage.setItem(ULTIMA, activa.id) } catch {}
    }
  } catch (e) { console.error(e); pedida = activa; say('No se pudo cargar esta dirección'); setTimeout(say, 3000, '') }
  girando = false; cambiando = false; barra?.marcar(activa.id); barra?.mostrar(activa); editor?.mostrar(true)
}

// El sistema puede sacarle la placa a una pestaña que quedó atrás (pasa en los celulares): al volver se arma todo de nuevo
canvas.addEventListener('webglcontextrestored', () => { ambienteViejo = true; componer(); refrescar() })

// ---------- Arranque ----------
try {
  const compuesta = componer()
  await cargar(activa); await compuesta; mostrar()
  const medidor = pide.has('medir') && Object.assign(document.body.appendChild(document.createElement('p')), { id: 'medidor' }) // ?medir=1: cómo está rindiendo
  aplicar(); await estudio; resize()
  await renderer.compileAsync(scene, camera)
  if ($('estado').textContent.startsWith('Cargando')) say('')

  // ---------- Cuadro a cuadro ----------
  let cuadros = 0, suma = 0, buenos = 0, seguidos = 0, media = 16, corte = 0
  // La luz que pasa por encima de lo seleccionable. Espera mientras se está eligiendo.
  const B = CONFIG.brillo; let pasada = B.cada - 1.5
  const destello = dt => {
    const z = fino.uZona.value; z.y = 0
    if (!editor || quieto || !activa.editable || girando) return
    if (pasada < B.cada && editor.activa) return
    pasada += dt; const k = (pasada - B.cada) / B.dura
    if (k > 1) pasada = 0; else if (k > 0) { z.x = THREE.MathUtils.lerp(-1.6, 1.6, k); z.y = B.fuerza; refrescar() }
  }
  // Los fondos desenfocados de la barra y la cabecera cuestan: van solo cuando la camiseta puede quedar atrás
  let tapado = null
  const tapar = () => {
    const h = canvas.clientHeight, k = h / 2 * camera.zoom / (Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) * (camera.position.z - half.z * 0.5))
    const si = mode === 'tela' || girando || h / 2 - (half.y - vista.y) * k < 64 || h / 2 - (half.y + vista.y) * k < (canvas.clientWidth < ANGOSTA ? 96 : 72)
    if (si !== tapado) document.documentElement.classList.toggle('tapado', tapado = si)
  }
  const cuadro = (dt, pasos) => {
    if (Math.abs(zoom - camera.zoom) > 1e-4) { camera.zoom += (zoom - camera.zoom) * (1 - Math.exp(-dt * 10)); camera.updateProjectionMatrix(); refrescar() }
    if (vista.distanceToSquared(destino) > 1e-9) { vista.lerp(destino, 1 - Math.exp(-dt * 18)); camera.position.x = vista.x; camera.position.y = vista.y; camera.updateMatrixWorld(); refrescar() }
    if (tela.avanzar(dt, spin, pasos)) refrescar()
    avanzarGiro(dt); destello(dt); editor?.cuadro(dt)
    tapar()
    if (!pintar) return false
    pintar--
    if (ambienteViejo) iluminar()
    tela.seguir = V.camara.desenfoque; if (!tela.seguir) tela.rapidez = 0
    if (desenfoque.dibujar(tela, dt, tela.seguir)) refrescar() // el último cuadro siempre queda nítido
    return true
  }
  let previo = 0, peorCuadro = 0, trabajo = 0 // para el medidor
  // Resolución según lo que rinda la placa. Con zoom la tela ocupa toda la pantalla y cuesta más: se recuerda aparte, así al alejarse vuelve la nitidez.
  const tramos = [0, 1].map(() => ({ calidad: 1, limite: 1, antes: 1, peor: 0, enVano: 0, bajo: false, fija: false })); let tramo = tramos[0]
  const poner = c => { tramo.calidad = c; cuadros = suma = buenos = 0; if (c !== calidad) { calidad = c; resize() } }
  function medir(ms) {
    suma += ms; if (++cuadros < 45) return
    const s = tramo; media = suma / cuadros; cuadros = suma = 0
    if (media > 21 && !s.fija) {
      const puede = calidad > 0.5 && renderer.getPixelRatio() > 1; buenos = 0
      if (s.bajo) { if (media > s.peor * 0.92) s.enVano++; else { s.enVano = 0; s.antes = calidad } }
      // Si bajarla no ayuda, el límite es otro (el modo ahorro va a 30): vuelve a como estaba y queda así
      if (s.enVano > 1 || s.enVano && !puede) { s.fija = true; poner(s.antes) }
      else if (puede) { s.limite = calidad; s.peor = media; s.bajo = true; poner(Math.max(0.5, calidad * THREE.MathUtils.clamp(Math.sqrt(17 / media), 0.65, 0.88))) } // de una vez, no de a escalones
      else s.bajo = false
    } else if (media < 17.5) { s.bajo = false; if (++buenos > 8 && calidad < s.limite * 0.86) poner(Math.min(1, calidad / 0.85)) }
  }
  renderer.setAnimationLoop(t => {
    const paso = previo ? (t - previo) / 1000 : 0; previo = t // la hora de la pantalla es pareja; la del reloj, no
    const dt = Math.min(Math.max(paso, 0), 0.1), antes = performance.now(), dibujo = cuadro(dt)
    peorCuadro = Math.max(peorCuadro, paso * 1000); trabajo = Math.max(trabajo, performance.now() - antes)
    const toca = tramos[tramo === tramos[1] ? +(camera.zoom > 1.3) : +(camera.zoom > 1.6)]
    const asentado = Math.abs(zoom - camera.zoom) < 0.02 // recién cuando el zoom se asentó
    if (toca !== tramo && asentado) { tramo = toca; seguidos = 0; poner(tramo.calidad) }
    if (!dibujo || !asentado) seguidos = cuadros = suma = 0; else if (++seguidos > 5) medir(dt * 1000)
    if (medidor && t > corte) { corte = t + 400; medidor.textContent = `${dibujo ? Math.round(1000 / media) + ' cuadros/s' : 'En reposo'} · peor ${Math.round(peorCuadro)} ms · código ${trabajo.toFixed(1)} ms · tela ${tela.ms.toFixed(1)} ms · ${canvas.width} × ${canvas.height}${LIVIANO ? ' · celular' : ''}`; peorCuadro = trabajo = 0 }
  })
  // Recién con la primera en pantalla se baja lo demás, de lo más probable a lo menos: primero lo que falta de esta dirección, después la otra
  if (CONFIG.editor) setTimeout(async () => {
    await capas.precargar(activa.imagenes())
    if (LIVIANO) { for (const d of sola ? [] : DIRECCIONES) if (!d.grupo) for (const u of [d.modelo, ...d.vivos ?? []]) await fetch(u).catch(() => {}); return } // la otra queda bajada y se arma recién al elegirla
    for (const d of sola ? [] : DIRECCIONES) if (!d.grupo) { await cargar(d).then(() => Promise.all([d.armar(capas), cargarBordado(d.bordado().url)])).catch(() => {}); await capas.precargar(d.imagenes()) }
  }, 500)
  // Para pruebas: avance exacto, sin depender del reloj
  if (LOCAL) window.__app = { get editor() { return editor }, set pasada(v) { pasada = v }, get tela() { return tela }, get activa() { return activa }, get girando() { return cambiando }, DIRECCIONES, cambiarA, giro, desenfoque, V, spin, camera, capas, componer, renderer, scene, aplicar, resize, cuadro, get calidad() { return calidad }, get zoom() { return zoom }, destino,
    async avanzar(n) { renderer.setAnimationLoop(null); if (calidad !== 1) { calidad = 1; resize() } await tela.turno; tela.avanzar(0, spin, n); await tela.turno; refrescar(); cuadro(0.016, 1); await tela.turno } }
} catch (err) { console.error(err); say('No se pudo cargar la camiseta') }
