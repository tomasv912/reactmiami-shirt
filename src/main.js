import * as THREE from 'three'
import { GLTFLoader } from '../vendor/GLTFLoader.js'
import { RectAreaLightUniformsLib } from '../vendor/RectAreaLightUniformsLib.js'
import { CONFIG } from './config.js'
import { Cloth, drape } from './cloth.js'
import { Capas, vestir } from './layers.js'
import { CATALOGO } from './disenos.js'
import { crearEditor, armarCapas } from './editor.js'

const $ = id => document.getElementById(id)
const canvas = $('escena'), say = t => { $('estado').textContent = t; $('estado').hidden = !t }
const params = { ...CONFIG.tela }
if (CONFIG.ajustes) try { Object.assign(params, JSON.parse(localStorage.getItem('camiseta-tela') || '{}')) } catch {}

let renderer
try { renderer = new THREE.WebGLRenderer({ canvas, antialias: true }) }
catch (err) { say('Este navegador no tiene WebGL activado'); throw err }
renderer.toneMapping = CONFIG.tono === 'agx' ? THREE.AgXToneMapping : THREE.NeutralToneMapping
renderer.toneMappingExposure = CONFIG.exposicion
RectAreaLightUniformsLib.init()

const scene = new THREE.Scene()
scene.background = new THREE.Color(0)
const camera = new THREE.PerspectiveCamera(24, 1, 0.1, 40)

// El HDRI de la escena más un relleno frontal: sin él, el frente queda casi a oscuras, como en Blender
const estudio = new THREE.TextureLoader().loadAsync(CONFIG.estudio).then(map => {
  map.colorSpace = THREE.SRGBColorSpace
  const studio = new THREE.Scene()
  // Mismo mapeo que Blender. La imagen es de 8 bits y perdió los picos de luz: `ganancia` los recupera.
  const cielo = new THREE.Mesh(new THREE.SphereGeometry(20, 32, 16), new THREE.ShaderMaterial({
    uniforms: { map: { value: map }, ganancia: { value: CONFIG.ganancia } }, side: THREE.BackSide, depthWrite: false,
    vertexShader: 'varying vec3 d; void main() { d = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `uniform sampler2D map; uniform float ganancia; varying vec3 d;
      void main() { vec3 n = normalize(d); vec2 u = vec2(atan(n.z, n.x) / 6.2831853 + 0.5, asin(clamp(n.y, -1.0, 1.0)) / 3.14159265 + 0.5);
        vec3 c = textureLod(map, u, 0.0).rgb; gl_FragColor = vec4(c * ganancia * (1.0 + 2.0 * dot(c, vec3(0.333))), 1.0); }`,
  }))
  const box = (x, y, z, w, h, p) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(p, p, p), side: THREE.DoubleSide }))
    m.position.set(x, y, z); m.lookAt(0, 0, 0); studio.add(m)
  }
  studio.add(cielo); box(-2.5, 2.2, 6, 5, 5, CONFIG.relleno); box(4, 0.5, 5, 2.5, 5, CONFIG.relleno * 0.5)
  const pmrem = new THREE.PMREMGenerator(renderer)
  scene.environment = pmrem.fromScene(studio, 0.02).texture
})

function addLights(list) {
  for (const l of list) {
    const color = new THREE.Color(...l.color); let o
    if (l.type === 'AREA') { o = new THREE.RectAreaLight(color, l.energy / (Math.PI * l.w * l.h), l.w, l.h); o.quaternion.fromArray(l.quat) }
    else if (l.type === 'SUN') { o = new THREE.DirectionalLight(color, l.energy); o.target.position.copy(new THREE.Vector3(0, 0, -1).applyQuaternion(new THREE.Quaternion(...l.quat)).add(new THREE.Vector3(...l.pos))) }
    else if (l.type === 'SPOT') { o = new THREE.SpotLight(color, l.energy / (4 * Math.PI), 0, l.angle / 2, l.blend); o.target.position.copy(new THREE.Vector3(0, 0, -1).applyQuaternion(new THREE.Quaternion(...l.quat)).add(new THREE.Vector3(...l.pos))) }
    else o = new THREE.PointLight(color, l.energy / (4 * Math.PI))
    o.position.fromArray(l.pos); scene.add(o); if (o.target) scene.add(o.target)
  }
}

let cloth = null, wire = null, half = new THREE.Vector3(0.8, 0.95, 0.4)
const spin = { active: false, dx: 0, dy: 0 }

function resize() {
  const w = canvas.clientWidth, h = canvas.clientHeight
  if (!w || !h) return
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2)); renderer.setSize(w, h, false)
  camera.aspect = w / h
  const t = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2))
  camera.position.set(0, 0, Math.max(half.y * 1.3 / t, half.x * 1.22 / (t * camera.aspect)) + half.z)
  camera.lookAt(0, 0, 0); camera.updateProjectionMatrix()
}
const watchSize = new ResizeObserver(resize); watchSize.observe(canvas)

// ---------- Puntero: sobre la camiseta se toca la tela, sobre el fondo se rota ----------
const ray = new THREE.Raycaster(), plane = new THREE.Plane(), tmp = new THREE.Vector3(), prev = new THREE.Vector3()
let mode = null, id = null, x = 0, y = 0, time = 0, over = false
const aim = e => {
  const r = canvas.getBoundingClientRect()
  ray.setFromCamera(new THREE.Vector2((e.clientX - r.left) / r.width * 2 - 1, 1 - (e.clientY - r.top) / r.height * 2), camera)
  return cloth.raycast(ray.ray)
}
canvas.addEventListener('pointerdown', e => {
  if (!cloth || mode || e.button) return
  const hit = aim(e)
  canvas.setPointerCapture(e.pointerId); id = e.pointerId; x = e.clientX; y = e.clientY
  cloth.touch(null)
  if (hit) { mode = 'tela'; plane.setFromNormalAndCoplanarPoint(camera.getWorldDirection(tmp), hit.point); cloth.startDrag(hit) }
  else { mode = 'rotar'; spin.active = true }
  canvas.style.cursor = 'grabbing'
})
canvas.addEventListener('pointermove', e => {
  if (!cloth) return
  if (mode && e.pointerId !== id) return
  if (mode === 'rotar') { spin.dx += (e.clientX - x) * 0.008; spin.dy += (e.clientY - y) * 0.003; x = e.clientX; y = e.clientY; return }
  const hit = aim(e)
  if (mode === 'tela') { if (ray.ray.intersectPlane(plane, tmp)) cloth.moveDrag(tmp); return }
  canvas.style.cursor = hit ? 'grab' : 'ew-resize'
  if (e.pointerType !== 'mouse') return
  if (hit) {
    const dt = Math.max((e.timeStamp - time) / 1000, 0.008)
    cloth.touch(hit, over ? tmp.subVectors(hit.point, prev).divideScalar(dt).clone() : new THREE.Vector3(), ray.ray.direction)
    prev.copy(hit.point); time = e.timeStamp
  } else cloth.touch(null)
  over = !!hit
})
const release = e => {
  if (!mode || e.pointerId !== id) return
  cloth.endDrag(); spin.active = false; mode = null; over = false
}
for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) canvas.addEventListener(t, release)
canvas.addEventListener('pointerleave', () => { if (!mode) { cloth?.touch(null); over = false } })
canvas.addEventListener('keydown', e => {
  const d = { ArrowLeft: -1.8, ArrowRight: 1.8 }[e.key]
  if (d && cloth) { cloth.root.goal = null; cloth.root.yawVel = THREE.MathUtils.clamp(cloth.root.yawVel + d, -9, 9); e.preventDefault() }
})

// ---------- Zoom con scroll: arriba acerca, abajo aleja ----------
let zoom = 1
canvas.addEventListener('wheel', e => {
  e.preventDefault()
  const px = e.deltaY * (e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? innerHeight : 1)
  // el pellizco del trackpad llega como wheel + ctrl, con deltas mucho más chicos
  zoom = THREE.MathUtils.clamp(zoom * Math.exp(-THREE.MathUtils.clamp(px, -120, 120) * (e.ctrlKey ? 0.01 : 0.001)), 1 / CONFIG.zoom, CONFIG.zoom)
}, { passive: false })

// ---------- Panel ----------
if (!CONFIG.ajustes) $('ajustes').remove()
else {
  for (const k of ['soltura', 'amortiguacion']) {
    $(k).value = params[k]
    $(k).addEventListener('input', () => { params[k] = +$(k).value; try { localStorage.setItem('camiseta-tela', JSON.stringify(params)) } catch {} })
  }
  $('malla').addEventListener('change', e => { if (wire) wire.visible = e.target.checked })
}

// ---------- Propuestas ----------
const capas = new Capas(renderer)
let estado = { ...CATALOGO.inicial }
const componer = () => capas.componer(() => armarCapas(capas, estado), CATALOGO.acabados)
  .then(listo => { if (listo && cloth) say('') }, err => { console.error(err); say(err.message) })
if (CONFIG.editor) estado = crearEditor($('editor'), {
  alCambiar: componer,
  precargar: urls => capas.precargar(urls),
  mirar: lado => { if (cloth && lado) cloth.root.goal = lado === 'espalda' ? Math.PI : 0 },
})
else $('editor').remove()

// ---------- Arranque ----------
try {
  const compuesta = componer()
  const gltf = await new GLTFLoader().loadAsync(CONFIG.modelo, e => say(`Cargando ${(e.loaded / 1048576).toFixed(1)} MB`))
  gltf.scene.updateMatrixWorld(true)
  let proxy = null; const meshes = []
  gltf.scene.traverse(o => { if (o.userData.escena) { proxy = o; addLights(JSON.parse(o.userData.escena).luces) } })
  gltf.scene.traverse(o => { if (o.isMesh && o !== proxy) meshes.push(o) })
  const box = new THREE.Box3().setFromObject(proxy), c = box.getCenter(new THREE.Vector3())
  box.getSize(half).multiplyScalar(0.5)
  scene.children.forEach(o => { if (o.isLight || o.type === 'Object3D') o.position.sub(c) })
  for (const o of [proxy, ...meshes]) o.geometry.applyMatrix4(new THREE.Matrix4().makeTranslation(-c.x, -c.y, -c.z).multiply(o.matrixWorld))
  cloth = new Cloth(proxy.geometry, params)
  for (const o of meshes) {
    cloth.bind(o.geometry)
    const material = drape(o.material, cloth)
    if (o.userData.rol === 'camiseta') vestir(material, capas, CATALOGO, renderer)
    else if (CONFIG.parche) material.map = Object.assign(await new THREE.TextureLoader().loadAsync(CONFIG.parche), { flipY: false, colorSpace: THREE.SRGBColorSpace, anisotropy: 8 })
    if (o.userData.rol !== 'camiseta') material.roughness = 0.8
    if (o.userData.rol !== 'camiseta') Object.assign(material, { polygonOffset: true, polygonOffsetFactor: -8, polygonOffsetUnits: -8 }) // apoyado encima, sin que la tela lo atraviese
    const m = new THREE.Mesh(o.geometry, material)
    m.frustumCulled = false; scene.add(m)
  }
  const g = new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(cloth.pos, 3)); g.setIndex(new THREE.BufferAttribute(cloth.tris, 1))
  wire = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: '#fff', wireframe: true, transparent: true, opacity: 0.35, depthTest: false }))
  wire.frustumCulled = false; wire.visible = !!$('malla')?.checked; scene.add(wire)
  await Promise.all([compuesta, estudio])
  resize(); if ($('estado').textContent.startsWith('Cargando')) say('')
  const clock = new THREE.Clock()
  renderer.setAnimationLoop(() => {
    const dt = Math.min(clock.getDelta(), 0.1)
    if (Math.abs(zoom - camera.zoom) > 1e-4) { camera.zoom += (zoom - camera.zoom) * (1 - Math.exp(-dt * 10)); camera.updateProjectionMatrix() }
    cloth.update(dt, spin)
    if (wire.visible) g.attributes.position.needsUpdate = true
    renderer.render(scene, camera)
  })
} catch (err) { console.error(err); say('No se pudo cargar la camiseta') }

if (location.hostname === 'localhost') window.__app = { get cloth() { return cloth }, params, spin, camera, capas, componer, get estado() { return estado }, renderer }
