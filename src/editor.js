import * as THREE from 'three'
import { CATALOGO as C } from './disenos.js'
import { LADO } from './layers.js'

// Personalización sobre la camiseta. Cada impreso es una zona: con el cursor encima aparecen sus botones.
const CLAVE = 'camiseta-propuesta-2'
const de = (lista, id) => lista.find(o => o.id === id)
const ciclo = (lista, x, d) => lista[(lista.indexOf(x) + d + lista.length) % lista.length]

// ---------- Estado ----------
// Un sponsor que no existe en su lugar (el símbolo, atrás) pasa a su versión completa
function normalizar(e) {
  const v = C.versiones[e.version]
  for (const l of ['sponsor', 'sponsor2']) if (!v[l][e[l]]) e[l] = de(C.sponsors, e[l]).marca
  if (!v.miami[e.miamiLugar]) e.miamiLugar = 0
  return e
}
function leer() {
  try { // lo guardado puede ser de un catálogo viejo
    const g = { ...C.inicial, ...JSON.parse(localStorage.getItem(CLAVE) || '{}') }
    const vale = C.versiones[g.version] && [['base', C.bases], ['sponsor', C.sponsors], ['sponsor2', C.sponsors], ['pecho', C.pechos], ['escudo', C.escudos], ['mangas', C.mangas], ['miami', C.miami]].every(([k, l]) => de(l, g[k]))
    if (vale && de(C.sponsors, g.sponsor).marca !== de(C.sponsors, g.sponsor2).marca) return normalizar(g)
  } catch {}
  return { ...C.inicial }
}

// Lo impreso en este momento: clave de la zona, imagen y caja en la plantilla
function impresos(e) {
  const v = C.versiones[e.version], p = de(C.pechos, e.pecho), m = de(C.mangas, e.mangas)
  return [
    ...m.cajas.map((caja, i) => ({ clave: 'mangas', parte: i, imagen: m.imagen, tinte: m.tinte, caja, zona: { ...caja, ancho: caja.ancho - 128, alto: m.alto ?? caja.alto } })), // sin el margen vacío del componente
    { clave: 'pecho', imagen: C.marca, caja: p.marca },
    { clave: 'escudo', imagen: de(C.escudos, e.escudo).imagen, caja: p.escudo },
    ...['sponsor', 'sponsor2'].map(l => ({ clave: l, imagen: de(C.sponsors, e[l]).imagen, caja: v[l][e[l]] })),
    { clave: 'miami', imagen: de(C.miami, e.miami).imagen, caja: v.miami[e.miamiLugar], oculto: !e.miamiVisible },
  ]
}

// Capas de abajo hacia arriba. Lo oculto solo se insinúa mientras el cursor está encima.
export const armarCapas = (capas, e) => {
  const b = de(C.bases, e.base), entera = { x: LADO / 2, y: LADO / 2, ancho: LADO }
  return Promise.all([
    capas.imagen(b.imagen, entera, { acabado: 'sublimado' }),
    b.impreso && capas.imagen(b.impreso, entera, { acabado: b.acabado ?? 'mate' }),
    ...impresos(e).map(i => (!i.oculto || e.insinuar) && capas.imagen(i.imagen, i.caja, { acabado: 'mate', tinte: i.tinte, opacidad: i.oculto ? 0.35 : 1 })),
  ])
}
// El escudo va bordado: su textura propia y dónde cae en la plantilla
export const bordado = e => {
  const i = impresos(e).find(x => x.clave === 'escudo'), { x, y, ancho, alto } = i.caja, k = C.bordado.margen / 2 / LADO, u = x / LADO, v = y / LADO
  return { url: de(C.escudos, e.escudo).bordado, caja: [u - ancho * k, v - alto * k, u + ancho * k, v + alto * k] }
}
export const inicial = () => ({ ...C.inicial })

// ---------- Botones ----------
const ICONOS = {
  antes: 'M12.5 4 6.5 10l6 6', despues: 'M7.5 4l6 6-6 6', sube: 'M4 12.5 10 6.5l6 6', baja: 'M4 7.5l6 6 6-6',
  voltear: 'M4 9.5a6 6 0 0 1 10.6-3.2M16 10.5A6 6 0 0 1 5.4 13.7M15 2.8v3.7h-3.7M5 17.2v-3.7h3.7',
  ver: 'M2 10s3-5 8-5 8 5 8 5-3 5-8 5-8-5-8-5ZM10 12.2a2.2 2.2 0 1 0 0-4.4 2.2 2.2 0 0 0 0 4.4Z',
  tapar: 'M2 10s3-5 8-5 8 5 8 5-3 5-8 5-8-5-8-5ZM10 12.2a2.2 2.2 0 1 0 0-4.4 2.2 2.2 0 0 0 0 4.4ZM3.5 16.5l13-13',
}
const ZONAS = { sponsor: 'Sponsor', sponsor2: 'Segundo sponsor', pecho: 'Marca y escudo', escudo: 'Escudo', mangas: 'Mangas', miami: 'React Miami' }

export function crearEditor(raiz, { camera, canvas, brillo, alCambiar, mirar, precargar, refrescar }) {
  const estado = leer()
  let tela = null, puntos = null, zonas = [], activa = null, sobreBoton = false, gracia = 0, cierre = 0, tamano = [1, 1], pose = null

  // --- Acciones ---
  const cambiar = lado => {
    normalizar(estado)
    try { const { insinuar, ...g } = estado; localStorage.setItem(CLAVE, JSON.stringify(g)) } catch {}
    ubicar(); botones(); if (lado) mirar(lado); alCambiar()
  }
  const elegir = d => {
    const k = activa.clave
    if (k === 'sponsor' || k === 'sponsor2') {
      const otro = k === 'sponsor' ? 'sponsor2' : 'sponsor', antes = estado[k], hay = C.versiones[estado.version][k]
      const nuevo = ciclo(C.sponsors.filter(o => hay[o.id]), de(C.sponsors, antes), d)
      // las dos marcas no se repiten: si la otra ya está puesta, se intercambian
      if (nuevo.marca === de(C.sponsors, estado[otro]).marca) estado[otro] = antes
      estado[k] = nuevo.id
    } else { const l = { pecho: C.pechos, escudo: C.escudos, mangas: C.mangas, miami: C.miami }[k]; estado[k] = ciclo(l, de(l, estado[k]), d).id }
    cambiar()
  }
  const acciones = () => { // [icono, nombre, qué hace]
    const k = activa.clave, v = estado.version, l = []
    if (k === 'miami' && !estado.miamiVisible) return [['tapar', 'Mostrar', () => { estado.miamiVisible = true; cambiar() }]]
    if (k === 'sponsor' && v === 'frente' || k === 'sponsor2') l.push(v === 'frente'
      ? ['voltear', 'Pasar a la espalda', () => {
        if (activa.clave === 'sponsor') {
          [estado.sponsor, estado.sponsor2] = [estado.sponsor2, estado.sponsor]
          // el botón que está bajo el cursor pasa a manejar el sponsor de la espalda
          const g = [grupos.sponsor2, grupos.sponsor]; [grupos.sponsor, grupos.sponsor2] = g
          for (const k of ['sponsor', 'sponsor2']) { grupos[k].dataset.clave = k; grupos[k].setAttribute('aria-label', ZONAS[k]) }
          activa = { clave: 'sponsor2', parte: 0 }
        }
        estado.version = 'arriba'; cambiar('espalda') }]
      : ['voltear', 'Pasar al frente', () => { estado.version = 'frente'; cambiar('frente') }])
    if (k === 'sponsor2' && v !== 'frente') l.push([v === 'arriba' ? 'baja' : 'sube', v === 'arriba' ? 'Bajar' : 'Subir', () => { estado.version = v === 'arriba' ? 'abajo' : 'arriba'; cambiar() }])
    if (k === 'miami') {
      if (C.versiones[v].miami.length > 1) l.push([estado.miamiLugar ? 'baja' : 'sube', estado.miamiLugar ? 'Bajar' : 'Subir', () => { estado.miamiLugar = 1 - estado.miamiLugar; cambiar() }])
      l.push(['ver', 'Ocultar', () => { estado.miamiVisible = false; cambiar() }])
    }
    return l
  }

  const grupos = {}
  for (const [k, nombre] of Object.entries(ZONAS)) {
    const g = grupos[k] = document.createElement('div'); g.className = 'zona'; g.dataset.clave = k; g.setAttribute('role', 'group'); g.setAttribute('aria-label', nombre)
    // Con teclado: el foco abre la zona y la camiseta gira para mostrarla
    g.addEventListener('focusin', e => { const k = g.dataset.clave; if (e.target.matches(':focus-visible') && activa?.clave !== k) { clave(k); mirar({ mangas: 'manga', miami: 'espalda', sponsor2: estado.version === 'frente' ? 'frente' : 'espalda' }[k] ?? 'frente') } })
    g.addEventListener('focusout', e => { if (!g.contains(e.relatedTarget) && !sobreBoton) cerrar(300) })
    g.addEventListener('pointerover', e => { if (e.target.closest('button')) { sobreBoton = true; clearTimeout(cierre) } })
    g.addEventListener('pointerout', e => { if (!e.relatedTarget?.closest?.('.zona button')) { sobreBoton = false; gracia = performance.now() + 350; cerrar(400) } })
    // Scroll sobre los botones: un paso por gesto, sin saltearse opciones con el trackpad
    let suma = 0, ultimo = 0, libre = 0
    g.addEventListener('wheel', e => {
      e.preventDefault(); const t = e.timeStamp
      if (t - ultimo > 500) suma = 0
      ultimo = t; if (t < libre || !activa || activa.clave === 'miami' && !estado.miamiVisible) return
      suma += (Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY) * (e.deltaMode === 1 ? 16 : 1)
      if (Math.abs(suma) >= 40) { elegir(Math.sign(suma)); suma = 0; libre = t + 260 }
    }, { passive: false })
    raiz.append(g)
  }
  function botones() {
    if (!activa) return
    const g = grupos[activa.clave], flechas = !(activa.clave === 'miami' && !estado.miamiVisible)
    const lista = [...(flechas ? [['antes', 'Anterior', () => elegir(-1)], ['despues', 'Siguiente', () => elegir(1)]] : []), ...acciones()]
    // se reusan los botones: así no se pierde el foco ni el cursor
    const papel = i => ({ ver: 'ojo', tapar: 'ojo', sube: 'mover', baja: 'mover' }[i] ?? i), hay = lista.map(l => papel(l[0]))
    for (const b of [...g.children]) if (!hay.includes(b.dataset.papel)) b.remove()
    lista.forEach(([icono, nombre, hacer], i) => {
      let b = g.children[i]
      if (b?.dataset.papel !== hay[i]) { b = Object.assign(document.createElement('button'), { type: 'button' }); b.dataset.papel = hay[i]; g.insertBefore(b, g.children[i] ?? null) }
      if (b.dataset.icono !== icono) { b.dataset.icono = icono; b.innerHTML = `<svg viewBox="0 0 20 20" aria-hidden="true"><path d="${ICONOS[icono]}"/></svg>` }
      b.setAttribute('aria-label', `${ZONAS[activa.clave]}: ${nombre.toLowerCase()}`); b.onclick = hacer
    })
  }

  // --- Zonas ---
  const clave = k => abrir(zonas.find(z => z.clave === k && enPantalla(z)) ?? zonas.find(z => z.clave === k))
  function abrir(z) {
    clearTimeout(cierre); if (!z || z === activa) return
    const antes = activa; activa = z; pose = null
    if (antes && antes.clave !== z.clave) grupos[antes.clave].classList.remove('abierta')
    botones(); grupos[z.clave].classList.add('abierta'); insinuar(); refrescar()
  }
  function cerrar(espera = 0) {
    clearTimeout(cierre)
    cierre = setTimeout(() => {
      if (!activa || sobreBoton) return
      grupos[activa.clave].classList.remove('abierta'); activa = null; insinuar(); refrescar()
    }, espera)
  }
  const insinuar = () => { const v = activa?.clave === 'miami' && !estado.miamiVisible; if (v !== !!estado.insinuar) { estado.insinuar = v; alCambiar() } }

  // Cada zona se ata a la tela en una grilla de puntos: el vértice de la malla más cercano a cada uno en la plantilla
  const NX = 5, NY = 4
  function ubicar() {
    if (!puntos) return
    const { uv, idx, wgt } = puntos
    zonas = impresos(estado).map(({ clave, parte = 0, caja, zona }) => {
      const { x, y, ancho, alto } = zona ?? caja
      const nodos = []
      for (let j = 0; j < NY; j++) for (let i = 0; i < NX; i++) {
        const u = (x + (i / (NX - 1) - 0.5) * ancho) / LADO, v = (y + (j / (NY - 1) - 0.5) * alto) / LADO
        let mejor = 0, d = Infinity
        for (let n = 0; n < uv.count; n++) { const q = (uv.getX(n) - u) ** 2 + (uv.getY(n) - v) ** 2; if (q < d) { d = q; mejor = n } }
        nodos.push([0, 1].flatMap(k => [0, 1, 2, 3].map(c => [idx[k].getComponent(mejor, c) * 3, wgt[k].getComponent(mejor, c)])))
      }
      return { clave, parte, nodos, uv: [(x - ancho / 2) / LADO, (y - alto / 2) / LADO, (x + ancho / 2) / LADO, (y + alto / 2) / LADO] }
    })
    if (activa) activa = zonas.find(z => z.clave === activa.clave && z.parte === activa.parte) ?? zonas.find(z => z.clave === activa.clave)
  }

  // Dónde se ve una zona ahora: caja en pantalla, o null si mira para otro lado
  const p = new THREE.Vector3(), a = new THREE.Vector3(), b = new THREE.Vector3(), ojo = new THREE.Vector3()
  function enPantalla(z) {
    const pts = z.nodos.map(n => { p.set(0, 0, 0); for (const [i, w] of n) { p.x += tela.pos[i] * w; p.y += tela.pos[i + 1] * w; p.z += tela.pos[i + 2] * w } return p.clone() })
    const [w, h] = tamano, r = { x0: Infinity, y0: Infinity, x1: -Infinity, y1: -Infinity }; let vistos = 0
    for (let j = 0; j < NY; j++) for (let i = 0; i < NX; i++) {
      const q = pts[j * NX + i], i1 = Math.min(i, NX - 2), j1 = Math.min(j, NY - 2), o = pts[j1 * NX + i1]
      a.subVectors(pts[j1 * NX + i1 + 1], o); b.subVectors(pts[(j1 + 1) * NX + i1], o); a.cross(b).normalize() // la v crece hacia abajo: la normal queda hacia adentro
      if (-a.dot(ojo.subVectors(camera.position, q).normalize()) < 0.12) continue
      p.copy(q).project(camera); const x = (p.x + 1) / 2 * w, y = (1 - p.y) / 2 * h; vistos++
      r.x0 = Math.min(r.x0, x); r.x1 = Math.max(r.x1, x); r.y0 = Math.min(r.y0, y); r.y1 = Math.max(r.y1, y)
    }
    return vistos >= pts.length * 0.4 ? r : null
  }
  const dentro = (r, x, y, mx, my) => r && x > r.x0 - mx && x < r.x1 + mx && y > r.y0 - my && y < r.y1 + my

  // Lo llama main.js con cada movimiento del puntero sobre el lienzo
  function apuntar(x, y, sobreTela) {
    if (!tela || performance.now() < gracia) return // pasando de un botón a otro
    let mejor = null, area = Infinity
    if (sobreTela) for (const z of zonas) {
      const r = enPantalla(z); if (!dentro(r, x, y, 8, 8)) continue
      const s = (r.x1 - r.x0) * (r.y1 - r.y0); if (s < area) { area = s; mejor = z } // si se pisan, gana la más chica
    }
    if (mejor) return abrir(mejor)
    // Camino hacia los botones: la zona sigue abierta en su franja
    if (activa && pose && dentro(pose, x, y, 150, 14)) return clearTimeout(cierre)
    if (activa) cerrar(200)
  }

  // Antes de cada cuadro
  let encendido = 0
  function cuadro(dt) {
    encendido += ((activa ? 1 : 0) - encendido) * (1 - Math.exp(-dt * 12)); brillo.uZona.value.w = encendido < 0.003 ? 0 : encendido
    if (activa) { const [x0, y0, x1, y1] = activa.uv; brillo.uCaja.value.set(x0, y0, x1, y1) }
    if (!activa || !tela) return
    const fijo = (sobreBoton || performance.now() < gracia) && pose // con el cursor en un botón, los botones no se mueven
    let r = enPantalla(activa)
    if (!r && !fijo) { // se fue de la vista: puede ser que ahora se vea la otra manga
      const otra = zonas.find(z => z.clave === activa.clave && enPantalla(z))
      if (otra) { activa = otra; r = enPantalla(otra); pose = null }
      else { if (pose && !grupos[activa.clave].matches(':focus-within')) cerrar(0); return }
    }
    if (!pose) pose = r; else if (!fijo) for (const k in r) pose[k] += (r[k] - pose[k]) * (1 - Math.exp(-dt * 14))
    const g = grupos[activa.clave], solo = g.children.length < 2, [w, h] = tamano, n = g.children.length, y = THREE.MathUtils.clamp((pose.y0 + pose.y1) / 2, 24, h - 24)
    ;[...g.children].forEach((c, i) => {
      if (fijo && c.style.transform) return
      const x = solo ? (pose.x0 + pose.x1) / 2 : i === 0 ? Math.max(24, pose.x0 - 30) : Math.min(w - 24 - (n - 1 - i) * 40, pose.x1 + 30 + (i - 1) * 40)
      c.style.transform = `translate(${x.toFixed(1)}px,${y.toFixed(1)}px) translate(-50%,-50%)`
    })
  }

  // Para que el teclado encuentre los grupos aunque estén cerrados
  for (const k in grupos) { activa = { clave: k }; botones() } activa = null

  return {
    estado, apuntar, cuadro, cerrar: () => { if (!sobreBoton) cerrar(0) }, get activa() { return activa?.clave }, enPantalla: k => zonas.filter(z => z.clave === k).map(enPantalla).find(Boolean),
    medir(w, h) { tamano = [w, h] },
    conectar(t, geometria) {
      tela = t; const at = geometria.attributes; puntos = { uv: at.uv, idx: [at.cIdx0, at.cIdx1], wgt: [at.cWgt0, at.cWgt1] }; ubicar()
      precargar([C.sponsors, C.miami, C.escudos, C.mangas].flat().map(o => o.imagen))
    },
  }
}
