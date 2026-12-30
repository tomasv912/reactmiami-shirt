import * as THREE from 'three'
import { CATALOGO as C } from './disenos.js'
import { LADO } from './layers.js'
import { letrero, limpiar } from './dorsal.js'

// Personalización sobre la camiseta. Cada cosa intercambiable lleva un círculo apoyado en la tela: con el cursor encima, o al tocarlo, aparece su panel.
const CLAVE = 'camiseta-propuesta-2'
const de = (lista, id) => lista.find(o => o.id === id)
const SPONSORS = [...C.sponsors, ...C.principales], marca = id => de(SPONSORS, id).marca
const TRES = ['sponsor', 'sponsor2', 'sponsor3']

// ---------- Estado ----------
// Un sponsor que no existe en su lugar (el símbolo, atrás) pasa a su versión completa
function normalizar(e) {
  const v = C.versiones[e.version]
  for (const l of TRES) if (v[l] && !v[l][e[l]]) e[l] = marca(e[l])
  if (v.miami.length && !v.miami[e.miamiLugar]) e.miamiLugar = 0
  return e
}
function leer() {
  try { // lo guardado puede ser de un catálogo viejo
    const g = { ...C.inicial, ...JSON.parse(localStorage.getItem(CLAVE) || '{}') }
    g.base = C.basesViejas[g.base] ?? g.base
    const vale = C.versiones[g.version] && [['base', C.bases], ['sponsor', SPONSORS], ['sponsor2', C.sponsors], ['sponsor3', C.sponsors], ['pecho', C.pechos], ['escudo', C.escudos], ['mangas', C.mangas], ['miami', C.miami], ['dorsal', C.dorsales]].every(([k, l]) => de(l, g[k]))
    g.nombre = limpiar.nombre(g.nombre); g.numero = limpiar.numero(g.numero)
    // Databricks y Neon, siempre los dos
    const [x, y, z] = TRES.map(l => vale && marca(g[l]))
    if (vale && (g.version === 'react' ? x === 'react' && y !== z : x !== 'react' && x !== y)) return normalizar(g)
  } catch {}
  return { ...C.inicial }
}

// Lo impreso en este momento: clave de la zona, imagen y caja en la plantilla
function impresos(e) {
  const v = C.versiones[e.version], p = de(C.pechos, e.pecho), m = de(C.mangas, e.mangas), negro = de(C.bases, e.base).cremaEnNegro, enNegro = (caja, o) => !!negro && (negro === true || caja.y < negro) && !o?.fija
  return [
    ...m.cajas.map((caja, i) => ({ clave: 'mangas', parte: i, imagen: m.imagenes[i], tinte: m.tinte, caja, zona: { ...caja, ancho: m.ancho ?? caja.ancho, alto: m.alto ?? caja.alto } })), // sin el margen vacío del componente
    { clave: 'pecho', imagen: C.marca, caja: p.marca, enNegro: enNegro(p.marca) },
    { clave: 'escudo', imagen: de(C.escudos, e.escudo).imagen, caja: p.escudo },
    ...TRES.filter(l => v[l]).map(l => ({ clave: l, imagen: de(SPONSORS, e[l]).imagen, caja: v[l][e[l]], enNegro: enNegro(v[l][e[l]], de(SPONSORS, e[l])) })),
    ...(v.miami.length ? [{ clave: 'miami', imagen: de(C.miami, e.miami).imagen, caja: v.miami[e.miamiLugar], oculto: !e.miamiVisible, enNegro: enNegro(v.miami[e.miamiLugar], de(C.miami, e.miami)) }] : []),
  ]
}

// Capas de abajo hacia arriba. Lo oculto solo se insinúa mientras el cursor está encima.
export const armarCapas = (capas, e) => {
  const b = de(C.bases, e.base), entera = { x: LADO / 2, y: LADO / 2, ancho: LADO }
  return Promise.all([
    capas.imagen(b.imagen, entera, { acabado: 'sublimado' }),
    b.impreso && capas.imagen(b.impreso, entera, { acabado: b.acabado ?? 'mate' }),
    ...impresos(e).map(i => (!i.oculto || e.insinuar) && capas.imagen(i.imagen, i.caja, { acabado: 'mate', tinte: i.tinte, enNegro: i.enNegro, opacidad: i.oculto ? 0.35 : 1 })),
    letrero(e, b),
  ])
}
// El escudo va bordado: su textura propia y dónde cae en la plantilla
export const bordado = e => {
  const i = impresos(e).find(x => x.clave === 'escudo'), { x, y, ancho, alto } = i.caja, k = C.bordado.margen / 2 / LADO, u = x / LADO, v = y / LADO
  return { url: de(C.escudos, e.escudo).bordado, caja: [u - ancho * k, v - alto * k, u + ancho * k, v + alto * k] }
}
export const inicial = () => ({ ...C.inicial })

// ---------- Qué se puede cambiar ----------
const otra = m => m === 'databricks' ? 'neon' : 'databricks'
// El sponsor de una marca para un lugar, del mismo tipo si existe ahí
const deMarca = (lugar, m, tipo) => (SPONSORS.find(o => o.marca === m && o.tipo === tipo && lugar[o.id]) ?? de(SPONSORS, m)).id
const unir = l => { // la caja que las contiene
  const x0 = Math.min(...l.map(c => c.x - c.ancho / 2)), x1 = Math.max(...l.map(c => c.x + c.ancho / 2)), y0 = Math.min(...l.map(c => c.y - c.alto / 2)), y1 = Math.max(...l.map(c => c.y + c.alto / 2))
  return { x: (x0 + x1) / 2, y: (y0 + y1) / 2, ancho: x1 - x0, alto: y1 - y0 }
}
function principal(e, m) { // Databricks y Neon siguen siempre los dos
  const v = C.versiones, tipo = de(SPONSORS, e.sponsor).tipo
  if (m === marca(e.sponsor)) return
  if (m === 'react') { // el de adelante se va atrás, al lugar libre
    if (e.version === 'arriba') e.sponsor3 = e.sponsor
    else { e.sponsor3 = e.sponsor2; e.sponsor2 = e.sponsor }
    e.version = 'react'; e.sponsor = C.principales[0].id
  } else if (e.version === 'react') { // el otro se queda donde estaba
    const arriba = marca(e.sponsor2) !== m
    e.version = arriba ? 'arriba' : 'abajo'; if (!arriba) e.sponsor2 = e.sponsor3
    e.sponsor = m
  } else { const antes = e.sponsor; e.sponsor = deMarca(v[e.version].sponsor, m, tipo); e.sponsor2 = marca(antes) }
}
// Filas del panel: [nombre, opciones [valor, texto], valor actual, qué hacer al elegir]
function filas(e, k) {
  const v = C.versiones[e.version], lista = (nombre, l, clave) => [nombre, l.map(o => [o.id, o.nombre]), e[clave], id => { e[clave] = id }]
  const tipos = (l, lugar = v[l]) => ['Type', SPONSORS.filter(o => o.marca === marca(e[l]) && lugar[o.id]).map(o => [o.id, o.tipo]), e[l], id => { e[l] = id }]
  const marcas = l => l.map(m => [m, C.marcas[m]])
  if (k === 'sponsor') {
    const dos = e.version === 'frente'
    return [
      ['Amount', [[1, '1'], [2, '2']], dos ? 2 : 1, n => {
        if (n === 1) e.version = 'arriba'
        else { if (e.version === 'react') { e.sponsor = e.sponsor2; e.sponsor2 = e.sponsor3 } e.version = 'frente' }
      }],
      ['Sponsor', dos ? [...['databricks', 'neon'].map(m => [m, `${C.marcas[m]} + ${C.marcas[otra(m)]}`]), ...marcas(['react'])] : marcas(['databricks', 'neon', 'react']), marca(e.sponsor), m => principal(e, m)],
      tipos('sponsor'),
    ]
  }
  if (k === 'sponsor2' || k === 'sponsor3') {
    const par = e.version !== 'react' ? 'sponsor' : k === 'sponsor2' ? 'sponsor3' : 'sponsor2'
    const cual = ['Sponsor', marcas(['databricks', 'neon']), marca(e[k]), m => { // las marcas no se repiten: se intercambian
      const mio = e[k], suyo = e[par]; e[k] = deMarca(v[k], m, de(SPONSORS, mio).tipo); e[par] = deMarca(v[par], marca(mio), de(SPONSORS, suyo).tipo)
    }]
    return e.version === 'react' ? [cual, tipos(k)] : [['Position', [['arriba', 'Top'], ['abajo', 'Bottom']], e.version, x => { e.version = x }], cual, tipos(k)]
  }
  if (k === 'miami') return [
    ['Visibility', [[true, 'Visible'], [false, 'Hidden']], e.miamiVisible, x => { e.miamiVisible = x }],
    lista('Version', C.miami, 'miami'),
    ['Position', e.version === 'frente' ? [[1, 'Top'], [0, 'Bottom']] : [[0, e.version === 'arriba' ? 'Bottom' : 'Top']], e.miamiLugar, x => { e.miamiLugar = x }],
  ]
  if (k === 'pecho') return [lista('Layout', C.pechos, 'pecho'), lista('Crest', C.escudos, 'escudo')]
  if (k === 'mangas') {
    const m = de(C.mangas, e.mangas)
    return [
      ['Design', [...new Set(C.mangas.map(o => o.diseno))].map(d => [d, d]), m.diseno, d => { e.mangas = C.mangas.find(o => o.diseno === d && o.tipo === m.tipo).id }],
      ['Type', C.mangas.filter(o => o.diseno === m.diseno).map(o => [o.id, o.tipo]), m.id, id => { e.mangas = id }],
    ]
  }
  if (k === 'dorsal') return [ // sin opciones: se escribe
    ['Name', null, e.nombre, t => { e.nombre = limpiar.nombre(t) }], ['Number', null, e.numero, t => { e.numero = limpiar.numero(t) }], lista('Version', C.dorsales, 'dorsal'),
  ]
  return []
}
// Cambiar de base conserva lo elegido; lo que nadie tocó pasa a lo propio de la nueva
function vestirBase(e, id) {
  const antes = { ...C.inicial, ...de(C.bases, e.base).propio }, ahora = { ...C.inicial, ...de(C.bases, id).propio }
  for (const c of ['dorsal', 'escudo', 'mangas']) if (e[c] === antes[c]) e[c] = ahora[c]
  e.base = id
}
const titulo = (e, k) => ({ sponsor: 'Main Sponsor (front)', sponsor2: e.version === 'react' ? 'Top Sponsor (back)' : 'Second Sponsor (back)', sponsor3: 'Bottom Sponsor (back)', pecho: 'Brand + Crest', mangas: 'Sleeves', miami: 'React Miami (back)', dorsal: 'Name + Number (back)' })[k]
// Lo que ocupan el nombre y el número, para encontrarlos con el cursor
const RENGLONES = Object.fromEntries([['nombre', 500, 64], ['numero', 460, C.dorsal.numero.alto]].map(([k, w, h]) => [k, { x: C.dorsal.x * 2, y: (C.dorsal[k].pie - h / 2) * 2, ancho: w * 2, alto: h * 2 }]))
// Dónde va cada círculo. Lo que se elige junto lleva uno solo.
function lugares(e) {
  const i = impresos(e), caja = k => i.filter(x => x.clave === k).map(x => x.zona ?? x.caja), dos = e.version === 'frente'
  const pecho = [...caja('pecho'), ...caja('escudo')]
  return Object.entries({
    mangas: caja('mangas'), pecho: e.pecho === 'vertical' ? [unir(pecho)] : pecho,
    sponsor: dos ? [unir([...caja('sponsor'), ...caja('sponsor2')])] : caja('sponsor'),
    sponsor2: dos ? [] : caja('sponsor2'), sponsor3: caja('sponsor3'), miami: caja('miami'), dorsal: [unir(Object.values(RENGLONES))],
  }).flatMap(([clave, l]) => l.map((caja, parte) => ({ clave, parte, caja })))
}

// ---------- Círculos y panel ----------
const nodo = (tipo, clase, padre) => { const n = document.createElement(tipo); n.className = clase; if (tipo === 'button') n.type = 'button'; padre?.append(n); return n }
const FLECHA = '<svg viewBox="0 0 12 12" aria-hidden="true"><path d="M7.4 3.2 4.6 6l2.8 2.8"/></svg>', CRUZ = '<svg viewBox="0 0 12 12" aria-hidden="true"><path d="m2.8 2.8 6.4 6.4m0-6.4L2.8 9.2"/></svg>'
const LADO_DE = { mangas: 'manga', sponsor2: 'espalda', sponsor3: 'espalda', miami: 'espalda', dorsal: 'espalda' }

export function crearEditor(raiz, { camera, canvas, brillo, alCambiar, mirar, precargar, refrescar }) {
  const estado = leer(), circulos = new Map()
  let tela = null, puntos = null, abierto = null, encima = null, tamano = [1, 1], escala = 1, alto = 1
  raiz.lang = 'en'
  // La rueda sobre la interfaz también hace zoom
  raiz.addEventListener('wheel', e => { e.preventDefault(); canvas.dispatchEvent(new WheelEvent('wheel', e)) }, { passive: false })

  // --- Panel ---
  const panel = nodo('div', 'opciones', raiz), cabeza = nodo('div', 'fila', panel), nombre = nodo('span', 'titulo', cabeza), cruz = nodo('button', 'cruz', cabeza), cuerpo = new Map()
  panel.hidden = true; panel.setAttribute('role', 'dialog'); nombre.id = 'titulo-opciones'; panel.setAttribute('aria-labelledby', nombre.id)
  cruz.innerHTML = CRUZ; cruz.setAttribute('aria-label', 'Close'); cruz.onclick = e => cerrar(e.detail === 0)
  addEventListener('keydown', e => { if (e.key === 'Escape' && abierto) cerrar(panel.contains(document.activeElement)) })
  function llenar() {
    const l = filas(estado, abierto.clave); nombre.textContent = titulo(estado, abierto.clave)
    for (const [k, f] of cuerpo) if (!l.some(x => x[0] === k)) { f.fila.remove(); cuerpo.delete(k) }
    l.forEach(([k, opciones, actual, elegir], i) => {
      let f = cuerpo.get(k)
      if (!f) { // las filas se reusan: la flecha bajo el cursor no se mueve ni pierde el foco
        const fila = nodo('div', 'fila'); fila.style.setProperty('--i', i + 1); nodo('span', '', fila).textContent = k
        const caja = nodo('div', 'valor-opcion', fila)
        if (!opciones) {
          const campo = nodo('input', '', caja); campo.type = 'text'; campo.autocomplete = 'off'; campo.spellcheck = false; campo.setAttribute('aria-label', k)
          if (k === 'Number') campo.inputMode = 'numeric'
          campo.onkeydown = e => { if (e.key === 'Enter') campo.blur() }
          cuerpo.set(k, f = { fila, campo })
        } else {
        const antes = nodo('button', '', caja), texto = nodo('span', '', caja), despues = nodo('button', 'despues', caja)
        antes.innerHTML = despues.innerHTML = FLECHA; antes.setAttribute('aria-label', `${k}: previous`); despues.setAttribute('aria-label', `${k}: next`); texto.setAttribute('aria-live', 'polite')
        cuerpo.set(k, f = { fila, antes, texto, despues })
        }
      }
      if (panel.children[i + 1] !== f.fila) panel.insertBefore(f.fila, panel.children[i + 1] ?? null)
      if (f.campo) {
        if (f.campo.value !== actual) f.campo.value = actual
        f.campo.oninput = e => { if (e.isComposing) return; elegir(f.campo.value); fijar(); cambiar() }; f.campo.oncompositionend = f.campo.oninput; return
      }
      const n = Math.max(0, opciones.findIndex(o => o[0] === actual)), pasar = d => () => { elegir(opciones[(n + d + opciones.length) % opciones.length][0]); fijar(); cambiar() }
      f.texto.textContent = opciones[n][1]; f.antes.onclick = pasar(-1); f.despues.onclick = pasar(1)
      f.antes.disabled = f.despues.disabled = opciones.length < 2
    })
  }
  function cambiar() {
    normalizar(estado)
    try { const { insinuar, ...g } = estado; localStorage.setItem(CLAVE, JSON.stringify(g)) } catch {}
    ubicar(); if (abierto) llenar(); alCambiar()
  }

  // --- Barra de abajo: el modelo y sus colores ---
  const barra = nodo('div', 'barra', raiz), modelo = nodo('div', 'modelo', barra), colores = nodo('div', 'colores', barra)
  barra.setAttribute('role', 'group'); barra.setAttribute('aria-label', 'Base'); colores.setAttribute('role', 'group'); colores.setAttribute('aria-label', 'Color')
  const anterior = nodo('button', '', modelo), leido = nodo('span', 'leido', modelo), cual = nodo('span', 'cual', modelo), siguiente = nodo('button', 'despues', modelo)
  anterior.innerHTML = siguiente.innerHTML = FLECHA; anterior.setAttribute('aria-label', 'Previous base'); siguiente.setAttribute('aria-label', 'Next base'); leido.setAttribute('aria-live', 'polite'); cual.setAttribute('aria-hidden', true)
  const elegirBase = (id, d) => { if (id !== estado.base) { vestirBase(estado, id); cambiar(); pintarBarra(d) } }
  // Al cambiar de modelo rota el número y los colores entran de a uno, del lado de la flecha
  const calmo = matchMedia('(prefers-reduced-motion: reduce)'), CURVA = 'cubic-bezier(.2,.8,.2,1)'
  const letras = t => { const g = nodo('span', ''); for (const c of t) nodo('i', '', g).textContent = c; return g }
  function rotulo(t, d) {
    const antes = cual.lastChild, ahora = letras(t); leido.textContent = t
    if (!d || !antes || calmo.matches) { cual.replaceChildren(ahora); return }
    antes.className = 'sale'; cual.replaceChildren(antes, ahora)
    ;[...ahora.children].forEach((n, i) => {
      const v = antes.children[i]; if (v?.textContent === n.textContent) { v.style.visibility = 'hidden'; return } // lo que no cambia, quieto
      v?.animate({ opacity: [1, 0], transform: ['none', `translateX(${-d * 8}px)`] }, { duration: 160, easing: 'ease-in', fill: 'both' })
      n.animate({ opacity: [0, 1], transform: [`translateX(${d * 10}px)`, 'none'] }, { duration: 380, delay: 90, easing: CURVA, fill: 'backwards' })
    })
    const l = [...colores.children].filter(n => !n.hidden); if (d < 0) l.reverse()
    l.forEach((n, i) => { n.getAnimations().forEach(a => a.cancel()); n.animate([{ opacity: 0, transform: `translateX(${d * 10}px) scale(.6)` }, {}], { duration: 400, delay: 50 + i * 60, easing: CURVA, fill: 'backwards' }) })
    setTimeout(() => antes.remove(), 260)
  }
  const pasarModelo = d => () => { // el mismo color si ese modelo lo tiene; si no, el primero
    const b = de(C.bases, estado.base), n = C.modelos.length, m = C.modelos[(C.modelos.findIndex(x => x.id === b.modelo) + d + n) % n], l = C.bases.filter(x => x.modelo === m.id)
    elegirBase((l.find(x => x.color === b.color) ?? l[0]).id, d)
  }
  anterior.onclick = pasarModelo(-1); siguiente.onclick = pasarModelo(1)
  function pintarBarra(d) {
    const b = de(C.bases, estado.base), l = C.bases.filter(x => x.modelo === b.modelo)
    while (colores.children.length < l.length) nodo('button', '', colores)
    ;[...colores.children].forEach((n, i) => { // se reusan: el foco no se pierde
      n.hidden = !l[i]; if (!l[i]) return
      n.style.setProperty('--muestra', l[i].muestra); n.setAttribute('aria-label', l[i].nombre); n.setAttribute('aria-pressed', l[i] === b); n.onclick = () => elegirBase(l[i].id)
    })
    const t = de(C.modelos, b.modelo).nombre; if (t !== leido.textContent) rotulo(t, d)
  }
  pintarBarra()

  function abrir(c, teclado) {
    clearTimeout(espera); clearTimeout(salida); salida = 0; if (abierto === c) return
    if (abierto) marcar(abierto, false)
    fijo = false
    abierto = c; cuerpo.forEach(f => f.fila.remove()); cuerpo.clear(); llenar(); marcar(c, true)
    panel.hidden = true; panel.offsetWidth; panel.hidden = false; acomodar(c) // así entra de nuevo, fila por fila
   ; insinuar(); refrescar()
    if (teclado) panel.querySelector('input, button:not(.cruz):enabled')?.focus()
  }
  function cerrar(foco) { // sin tocar `espera`: puede estar por abrirse otro
    clearTimeout(salida); salida = 0
    if (!abierto) return
    const c = abierto; marcar(c, false); abierto = null; fijo = false; panel.hidden = true; insinuar(); refrescar(); if (foco) c.boton.focus()
  }
  const marcar = (c, si) => { c.boton.classList.toggle('abierto', si); c.boton.setAttribute('aria-expanded', si) }
  // Con mouse el panel sigue abierto sobre el círculo, sobre el panel y en el camino de uno a otro
  // Un clic en el círculo, o cambiar algo, lo deja fijo: se puede rotar y mirar hasta cerrarlo
  let fijo = false, espera = 0, salida = 0, lejos = Infinity
  const fijar = () => { fijo = true; clearTimeout(espera); clearTimeout(salida); salida = 0 }
  const irse = ms => { salida ||= setTimeout(() => { salida = 0; if (!panel.querySelector(':focus-visible')) cerrar() }, ms) }
  addEventListener('pointermove', e => {
    if (!abierto || fijo || e.pointerType !== 'mouse') return
    const q = panel.getBoundingClientRect(), dx = Math.max(q.left - e.clientX, 0, e.clientX - q.right), dy = Math.max(q.top - e.clientY, 0, e.clientY - q.bottom), d = Math.hypot(dx, dy), c = abierto.r
    const acerca = d < lejos - 0.5; lejos = d
    if (d < 16 || c && Math.hypot(e.clientX - c.x, e.clientY - c.y) < 26 || acerca && !e.buttons) { clearTimeout(salida); salida = 0; if (d >= 16 && !(c && Math.hypot(e.clientX - c.x, e.clientY - c.y) < 26)) irse(350) } else irse(200)
  })
  document.documentElement.addEventListener('pointerleave', e => { if (abierto && !fijo && e.pointerType === 'mouse') irse(200) })
  // Al costado de lo que se cambia, sin taparlo; después queda quieto
  function acomodar(c) {
    const [w, h] = tamano, a = panel.offsetWidth, l = panel.offsetHeight, r = c.r ?? { x: w / 2, y: h / 2, x0: w / 2, x1: w / 2 }
    const der = Math.max(r.x1, r.x + 24) + 20, izq = Math.min(r.x0, r.x - 24) - 20 - a, medio = p.set(0, 0, 0).project(camera).x * w / 2 + w / 2
    const x = r.x < medio - 30 && izq >= 12 || der + a > w - 12 && izq >= 12 ? izq : der
    panel.style.left = Math.round(THREE.MathUtils.clamp(x, 12, Math.max(12, w - a - 12))) + 'px'
    panel.style.top = Math.round(THREE.MathUtils.clamp(r.y - l / 2, 52, Math.max(52, h - l - 88))) + 'px'
  }
  // React Miami oculto se insinúa mientras se lo está mirando
  const insinuar = () => { const v = !estado.miamiVisible && (abierto ?? encima)?.clave === 'miami'; if (v !== !!estado.insinuar) { estado.insinuar = v; alCambiar() } }

  // --- Círculos: cada uno atado a los vértices de la tela que tiene debajo ---
  const atar = (x, y) => {
    const { uv, idx, wgt } = puntos, u = x / LADO, v = y / LADO; let mejor = 0, d = Infinity
    for (let n = 0; n < uv.count; n++) { const q = (uv.getX(n) - u) ** 2 + (uv.getY(n) - v) ** 2; if (q < d) { d = q; mejor = n } }
    return [0, 1].flatMap(k => [0, 1, 2, 3].map(c => [idx[k].getComponent(mejor, c) * 3, wgt[k].getComponent(mejor, c)]))
  }
  function ubicar() {
    const hay = new Set()
    for (const { clave, parte, caja } of lugares(estado)) {
      const id = clave + parte; hay.add(id); let c = circulos.get(id)
      if (!c) {
        const boton = nodo('button', 'circulo'); c = { clave, parte, boton, normal: new THREE.Vector3(), op: 0 }; circulos.set(id, c)
        boton.dataset.clave = clave; boton.setAttribute('aria-haspopup', 'dialog'); boton.setAttribute('aria-expanded', false)
        boton.onclick = e => { if (abierto === c && fijo) cerrar(e.detail === 0); else { abrir(c, e.detail === 0); fijar() } }
        boton.onpointerenter = e => { if (e.pointerType === 'mouse') { encima = c; insinuar(); clearTimeout(espera); if (!fijo) espera = setTimeout(() => { if (encima === c && !fijo) abrir(c) }, abierto ? 140 : 40) } }
        boton.onpointerleave = () => { if (encima === c) { encima = null; insinuar() } }
        // Con teclado la camiseta gira para mostrarlo
        boton.onfocus = () => { if (boton.matches(':focus-visible') && !(c.op > 0.6)) mirar(LADO_DE[clave] === 'espalda' ? 'espalda' : clave === 'mangas' ? (parte ? 'manga' : 'otra') : 'frente') }
        raiz.insertBefore(boton, panel)
      }
      c.boton.setAttribute('aria-label', titulo(estado, clave)); c.boton.hidden = false
      const firma = [caja.x, caja.y, caja.ancho, caja.alto].join()
      if (puntos && c.firma !== firma) {
        c.firma = firma; const { x, y, ancho, alto } = caja, R = 110
        c.nodos = [-R, 0, R].flatMap(j => [-R, 0, R].map(i => atar(x + i, y + j))); c.bordes = [atar(x - ancho / 2, y), atar(x + ancho / 2, y)]
        c.uv = [(x - ancho / 2) / LADO, (y - alto / 2) / LADO, (x + ancho / 2) / LADO, (y + alto / 2) / LADO]; c.op = -1
      }
    }
    for (const [id, c] of circulos) if (!hay.has(id)) { c.boton.hidden = true; c.r = null; if (encima === c) encima = null }
    if (abierto?.boton.hidden) { // sus lugares se unieron en uno: sigue abierto ahí
      const c = circulos.get(abierto.clave + 0); marcar(abierto, false); if (hay.has(abierto.clave + 0)) marcar(abierto = c, true); else { abierto = null; panel.hidden = true }
    }
  }

  // Qué renglón del dorsal hay en ese punto de la pantalla
  let renglones = null
  function texto(x, y) {
    if (!puntos || !(circulos.get('dorsal0')?.op > 0.3)) return null
    renglones ??= Object.entries(RENGLONES).map(([k, c]) => [k, [[-1, 0], [1, 0], [0, -1], [0, 1]].map(([i, j]) => atar(c.x + i * c.ancho / 2, c.y + j * c.alto / 2))])
    const [w, h] = tamano
    return renglones.find(([, l]) => {
      const [x0, x1, y0, y1] = l.map((m, i) => { en(m, p).project(camera); return i < 2 ? (p.x + 1) / 2 * w : (1 - p.y) / 2 * h })
      return x > Math.min(x0, x1) && x < Math.max(x0, x1) && y > Math.min(y0, y1) && y < Math.max(y0, y1)
    })?.[0] ?? null
  }
  // Doble clic en el nombre o en el número: a escribir
  function escribir(x, y) {
    const k = texto(x, y); if (!k) return
    abrir(circulos.get('dorsal0')); fijar(); const { campo } = cuerpo.get(k === 'nombre' ? 'Name' : 'Number'); campo.focus(); campo.select()
  }

  const p = new THREE.Vector3(), a = new THREE.Vector3(), b = new THREE.Vector3(), n = new THREE.Vector3(), centro = new THREE.Vector3(), t1 = new THREE.Vector3(), t2 = new THREE.Vector3(), ojo = new THREE.Vector3()
  const en = (nodo, q) => { q.set(0, 0, 0); for (const [i, w] of nodo) { q.x += tela.pos[i] * w; q.y += tela.pos[i + 1] * w; q.z += tela.pos[i + 2] * w } return q }
  // Apoyado en la tela: el círculo se achata según hacia dónde mira ese pedazo de camiseta
  function apoyar(c, dt) {
    const [w, h] = tamano, q = c.nodos
    a.set(0, 0, 0); b.set(0, 0, 0); centro.set(0, 0, 0)
    for (let k = 0; k < 3; k++) { a.add(en(q[k * 3 + 2], p)).sub(en(q[k * 3], p)); b.add(en(q[6 + k], p)).sub(en(q[k], p)) }
    for (const m of q) centro.addScaledVector(en(m, p), 1 / 9)
    n.crossVectors(a, b).normalize().negate() // la v crece hacia abajo: la normal queda hacia adentro
    if (c.op < 0) c.normal.copy(n); else c.normal.lerp(n, 1 - Math.exp(-dt * 14)).normalize()
    const cara = c.normal.dot(ojo.subVectors(camera.position, centro).normalize()), op = THREE.MathUtils.smoothstep(cara, 0.3, 0.55)
    t1.crossVectors(ojo.set(0, 1, 0), c.normal); if (t1.lengthSq() < 1e-4) t1.set(1, 0, 0); t1.normalize(); t2.crossVectors(c.normal, t1)
    const lado = i => (en(c.bordes[i], p).project(camera).x + 1) / 2 * w, l = lado(0), r = lado(1)
    p.copy(centro).project(camera); const x = (p.x + 1) / 2 * w, y = (1 - p.y) / 2 * h
    c.r = { x, y, x0: Math.min(l, r), x1: Math.max(l, r) }
    const f = v => (v * escala).toFixed(3), s = c.boton.style, m = `translate(${x.toFixed(1)}px,${y.toFixed(1)}px) matrix(${f(t1.x)},${f(-t1.y)},${f(-t2.x)},${f(t2.y)},0,0)`
    if (c.m !== m) s.transform = c.m = m
    if (Math.abs(op - c.op) > 0.004 || op === 0 && c.op !== 0 || op === 1 && c.op !== 1) { c.op = op; s.opacity = op; s.pointerEvents = op > 0.3 ? 'auto' : 'none'; if (op <= 0.3 && encima === c) { encima = null; insinuar() } }
  }

  // Antes de cada cuadro
  let encendido = 0
  function cuadro(dt) {
    const z = encima ?? abierto; if (z?.uv) brillo.uCaja.value.set(...z.uv)
    const antes = encendido; encendido += ((z ? 1 : 0) - encendido) * (1 - Math.exp(-dt * 12)); if (encendido < 0.003) encendido = 0
    if (Math.abs(antes - encendido) > 1e-3 || !encendido && antes) refrescar()
    brillo.uZona.value.w = encendido
    if (!tela) return
    escala = THREE.MathUtils.clamp(alto * camera.zoom / 600, 0.6, 1) // con la camiseta chica en pantalla, se achican
    for (const c of circulos.values()) if (!c.boton.hidden) apoyar(c, dt)
  }
  ubicar()

  return {
    estado, cuadro, texto, escribir, cerrar: () => cerrar(false), get activa() { return (abierto ?? encima)?.clave }, circulo: (k, i = 0) => { const c = circulos.get(k + i); return c && !c.boton.hidden && { ...c.r, op: c.op } },
    medir(w, h) { tamano = [w, h]; alto = h / 1.3; if (abierto) acomodar(abierto) },
    conectar(t, geometria) {
      tela = t; const at = geometria.attributes; puntos = { uv: at.uv, idx: [at.cIdx0, at.cIdx1], wgt: [at.cWgt0, at.cWgt1] }; ubicar()
      precargar([SPONSORS, C.miami, C.escudos, C.mangas, C.bases].flat().flatMap(o => [o.imagen, o.impreso, ...(o.imagenes ?? [])]).filter(Boolean))
    },
  }
}
