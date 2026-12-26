import * as THREE from 'three'
import { RoomEnvironment } from '../vendor/RoomEnvironment.js'
import { CONFIG } from './config.js'
import { fetchText, parseShirt } from './model.js'
import { WiggleRig } from './wiggle.js'
import { makeFabric } from './fabric.js'

const $ = id => document.getElementById(id)
const canvas = $('escena'), status = $('estado')
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches
const say = t => { status.textContent = t; status.hidden = !t }

const params = { ...CONFIG.fisica }
try { Object.assign(params, JSON.parse(localStorage.getItem('camiseta-fisica') || '{}')) } catch {}
if (calm) params.viento = 0

let renderer
try { renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true }) }
catch (err) { say('Tu navegador no tiene WebGL activado, así que no puede mostrar la camiseta.'); throw err }
renderer.toneMapping = THREE.NeutralToneMapping
renderer.shadowMap.enabled = true
renderer.shadowMap.type = THREE.PCFSoftShadowMap

const scene = new THREE.Scene()
const camera = new THREE.PerspectiveCamera(26, 1, 0.1, 20)
const pmrem = new THREE.PMREMGenerator(renderer)
scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture
scene.environmentIntensity = 0.75
const sun = new THREE.DirectionalLight('#fff1dd', 2.6)
sun.position.set(-1.8, 2.6, 2.4)
sun.castShadow = true
sun.shadow.mapSize.set(1024, 1024)
sun.shadow.normalBias = 0.012; sun.shadow.bias = -0.0006; sun.shadow.radius = 5
Object.assign(sun.shadow.camera, { left: -1.1, right: 1.1, top: 1.1, bottom: -1.1, near: 0.5, far: 8 })
const rim = new THREE.DirectionalLight('#9ff4ff', 1.6)
rim.position.set(2.4, 0.6, -2)
scene.add(sun, rim)

// Sombra de contacto en el piso
const blob = document.createElement('canvas'); blob.width = blob.height = 128
{ const g = blob.getContext('2d'), r = g.createRadialGradient(64, 64, 0, 64, 64, 64); r.addColorStop(0, 'rgba(0,60,72,.55)'); r.addColorStop(1, 'rgba(0,60,72,0)'); g.fillStyle = r; g.fillRect(0, 0, 128, 128) }
const floor = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 0.75), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(blob), transparent: true, depthWrite: false }))
floor.rotation.x = -Math.PI / 2; floor.position.y = -0.68
scene.add(floor)

let rig = null, meshes = [], size = new THREE.Vector3(1.3, 1, 0.3), source = null
const spin = { active: false, dyaw: 0, dpitch: 0, idle: 0 }

function build() {
  const parsed = parseShirt(source.text, source.rot)
  const next = new WiggleRig(parsed.parts.map(p => p.geometry), parsed.size, params)
  for (const m of meshes) { scene.remove(m); m.geometry.dispose(); m.material.dispose() }
  if (rig) { scene.remove(rig.group, rig.helper); rig.skeleton.dispose() }
  rig = next; size = parsed.size
  meshes = parsed.parts.map(({ name, geometry }) => {
    rig.bind(geometry)
    const mat = makeFabric({ map: geometry.attributes.uv ? source.map : null, design: CONFIG.diseño, trim: /ribete|trim|collar|cuello/i.test(name) && !source.map, size })
    const m = new THREE.SkinnedMesh(geometry, mat)
    m.bind(rig.skeleton, new THREE.Matrix4())
    m.castShadow = m.receiveShadow = true
    m.frustumCulled = false
    m.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 3)
    scene.add(m)
    return m
  })
  rig.root.yaw = -0.35
  if (!calm) rig.root.yawVel = 1.2
  rig.helper.visible = $('huesos').checked
  scene.add(rig.group, rig.helper)
  resize()
}

const texFrom = url => new THREE.TextureLoader().loadAsync(url).then(t => { t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; return t })

function resize() {
  const w = canvas.clientWidth, h = canvas.clientHeight
  if (!w || !h) return
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2))
  renderer.setSize(w, h, false)
  camera.aspect = w / h
  const half = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2))
  const dist = Math.max(size.y * 0.76 / half, size.x * 0.56 / (half * camera.aspect))
  camera.position.set(0, 0.02, dist + size.z / 2)
  camera.lookAt(0, -0.045, 0)
  camera.updateProjectionMatrix()
}
const watchSize = new ResizeObserver(resize)
watchSize.observe(canvas)

// ---------- Interacción ----------
const ray = new THREE.Raycaster(), ndc = new THREE.Vector2(), plane = new THREE.Plane(), hitPoint = new THREE.Vector3(), tmp = new THREE.Vector3()
let mode = null, last = null, down = null
const aim = e => {
  const r = canvas.getBoundingClientRect()
  ndc.set((e.clientX - r.left) / r.width * 2 - 1, -(e.clientY - r.top) / r.height * 2 + 1)
  ray.setFromCamera(ndc, camera)
}
// Chequeo barato para el hover: ¿hay algún hueso cerca del rayo?
const nearFabric = () => rig?.nodes.some(n => ray.ray.distanceSqToPoint(n.pos) < 0.006)

canvas.addEventListener('pointerdown', e => {
  if (!rig || mode || e.button) return
  aim(e)
  canvas.setPointerCapture(e.pointerId)
  const hit = ray.intersectObjects(meshes, false)[0]
  last = { x: e.clientX, y: e.clientY, id: e.pointerId }
  down = { x: e.clientX, y: e.clientY, t: performance.now(), dir: ray.ray.direction.clone() }
  if (hit) {
    mode = 'grab'
    hitPoint.copy(hit.point)
    plane.setFromNormalAndCoplanarPoint(camera.getWorldDirection(tmp), hit.point)
    rig.startGrab(hit.point)
  } else { mode = 'spin'; spin.active = true; spin.dyaw = spin.dpitch = 0 }
  canvas.style.cursor = 'grabbing'
})
canvas.addEventListener('pointermove', e => {
  if (!rig) return
  aim(e)
  if (!mode) {
    const over = nearFabric()
    canvas.style.cursor = over ? 'grab' : 'ew-resize'
    if (over && last && !calm && e.pointerType === 'mouse') { // el mouse roza la tela
      const p = ray.ray.at(camera.position.z - size.z / 2, tmp).clone()
      const d = new THREE.Vector3(e.clientX - last.x, last.y - e.clientY, 0), l = Math.min(d.length(), 40)
      if (l > 1) rig.poke(p, d.normalize().setZ(-0.5), l * 0.009, 0.12)
    }
    last = { x: e.clientX, y: e.clientY }
    return
  }
  if (e.pointerId !== last.id) return
  if (mode === 'grab') { if (ray.ray.intersectPlane(plane, tmp)) rig.moveGrab(tmp) }
  else {
    spin.dyaw += (e.clientX - last.x) * 0.009
    spin.dpitch += (e.clientY - last.y) * 0.004
  }
  last.x = e.clientX; last.y = e.clientY
})
const release = e => {
  if (!mode || e.pointerId !== last.id) return
  if (mode === 'grab') {
    rig.endGrab()
    if (e.type === 'pointerup' && Math.hypot(e.clientX - down.x, e.clientY - down.y) < 6 && performance.now() - down.t < 300) rig.poke(hitPoint, down.dir, 3.2)
  }
  mode = null; spin.active = false; last = null
  canvas.style.cursor = 'grab'
}
for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) canvas.addEventListener(t, release)
canvas.addEventListener('keydown', e => {
  if (!rig) return
  const r = rig.root
  if (e.key === 'ArrowLeft') r.yawVel -= 2
  else if (e.key === 'ArrowRight') r.yawVel += 2
  else if (e.key === ' ' || e.key === 'Enter') rig.shake()
  else return
  e.preventDefault()
})

// ---------- Panel ----------
$('sacudir').onclick = () => rig?.shake()
if (!CONFIG.ajustes) $('ajustes').remove()
for (const k of ['rigidez', 'rebote', 'viento']) {
  const el = $(k)
  if (!el) continue
  el.value = params[k]
  el.addEventListener('input', () => {
    params[k] = +el.value
    try { localStorage.setItem('camiseta-fisica', JSON.stringify(params)) } catch {}
  })
}
if (!CONFIG.ajustes) { const hidden = document.createElement('input'); hidden.type = 'checkbox'; hidden.id = 'huesos'; hidden.hidden = true; document.body.append(hidden) }
$('huesos').addEventListener('change', e => { if (rig) rig.helper.visible = e.target.checked })
$('girar')?.addEventListener('click', () => { if (!source) return; source.rot = [source.rot[0], (source.rot[1] + 180) % 360, source.rot[2]]; build() })
$('archivo')?.addEventListener('change', e => { loadFiles(e.target.files); e.target.value = '' })

async function loadFiles(files) {
  const list = [...files], obj = list.find(f => /\.obj$/i.test(f.name)), img = list.find(f => /^image\/(png|jpe?g|webp)$/.test(f.type))
  if (!obj && !img) return say('Elegí un archivo .obj y, si tenés, su textura en PNG o JPG.')
  const before = source
  try {
    say('Armando los huesos…')
    const next = { text: source?.text, map: source?.map ?? null, rot: source?.rot ?? [0, 0, 0] }
    if (obj) { next.text = await obj.text(); next.map = null; next.rot = [0, 0, 0] }
    if (img) { const url = URL.createObjectURL(img); try { next.map = await texFrom(url) } finally { URL.revokeObjectURL(url) } }
    source = next
    build()
    say(img && !meshes.some(m => m.geometry.attributes.uv) ? 'Este OBJ no trae UV, así que la textura no se puede aplicar.' : '')
  } catch (err) { source = before; say(`No pude abrir ese archivo. ${err.message}`) }
}
if (CONFIG.ajustes) {
  addEventListener('dragover', e => e.preventDefault())
  addEventListener('drop', e => { e.preventDefault(); if (e.dataTransfer.files.length) loadFiles(e.dataTransfer.files) })
}

// ---------- Arranque ----------
const clock = new THREE.Clock()
renderer.setAnimationLoop(() => {
  const dt = Math.min(clock.getDelta(), 0.05)
  if (!rig) return
  rig.update(dt, spin)
  const s = 1 + rig.root.off.y; floor.scale.setScalar(s); floor.position.x = rig.root.off.x
  renderer.render(scene, camera)
})
try {
  say('Cargando camiseta…')
  const [text, map] = await Promise.all([
    fetchText(CONFIG.modelo, b => say(`Cargando camiseta… ${(b / 1048576).toFixed(1)} MB`)),
    CONFIG.textura ? texFrom(CONFIG.textura) : null,
    Promise.race([document.fonts.load('800 100px "Saira Condensed"').catch(() => {}), new Promise(r => setTimeout(r, 2500))]),
  ])
  if (!source) { source = { text, map, rot: CONFIG.rotacion }; build() }
  say('')
} catch (err) { console.error(err); say(err.message) }

if (location.hostname === 'localhost') window.__camiseta = { get rig() { return rig }, camera, params, spin }
