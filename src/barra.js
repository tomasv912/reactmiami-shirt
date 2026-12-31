// Lo fijo de la pantalla: arriba las direcciones y la ayuda, abajo la base y sus colores.
import { MOVIL } from './config.js'
export const nodo = (tipo, clase, padre) => { const n = document.createElement(tipo); n.className = clase; if (tipo === 'button') n.type = 'button'; padre?.append(n); return n }
export const FLECHA = '<svg viewBox="0 0 12 12" aria-hidden="true"><path d="M7.4 3.2 4.6 6l2.8 2.8"/></svg>'
export const CRUZ = '<svg viewBox="0 0 12 12" aria-hidden="true"><path d="m2.8 2.8 6.4 6.4m0-6.4L2.8 9.2"/></svg>'
const INFO = '<svg viewBox="0 0 16 16" aria-hidden="true"><circle cx="8" cy="8" r="6"/><path d="M8 7.3v4M8 4.7V6"/></svg>'
// Lo que cuenta la ayuda: [nombre, texto]. Las direcciones, solo si se muestran.
const guia = dirs => [
  ['Rotate', 'Drag the background'],
  ['Zoom', MOVIL ? 'Pinch' : 'Scroll'],
  ['Move', MOVIL ? 'Drag with two fingers' : 'Shift + drag'],
  ['Fabric', 'Drag the shirt to pull it'],
  ['Components', `${MOVIL ? 'Tap' : 'Hover or click'} a circle on the shirt, then use the arrows`],
  ['Name + Number', MOVIL ? 'Tap the circle on the back' : 'Double-click them on the back'],
  ['Base + Color', 'Arrows and dots at the bottom'],
  ...[['a', 'Three bases, three colors each. Sponsors, crest, sleeves and numbers can be swapped'], ['b', 'One shirt, six bases with fixed sponsors. Name and number can be edited. In Base 6, choose which sponsor goes on top']].flatMap(([id, t]) => dirs.filter(d => d.id === id).map(d => [d.nombre, t])),
]
const CURVA = 'cubic-bezier(.2,.8,.2,1)', calmo = matchMedia('(prefers-reduced-motion: reduce)')

// `direcciones`: las que se ofrecen. `alElegir(direccion, base)` y `alCambiar(direccion)` avisan lo que se tocó; `alAyudar()`, que se abre la ayuda.
export function crearBarra(raiz, { direcciones, alElegir, alCambiar, alAyudar }) {
  let dir = null
  const cabecera = nodo('div', 'cabecera', raiz), arriba = nodo('div', 'direcciones', cabecera), botones = direcciones.map(d => {
    const b = nodo('button', '', arriba); b.textContent = d.nombre; b.onclick = () => alCambiar(d); return b
  })
  arriba.hidden = direcciones.length < 2; arriba.setAttribute('role', 'group'); arriba.setAttribute('aria-label', 'Direction')

  // Ayuda: el mismo panel de los componentes. Se cierra con la cruz, con Escape o tocando afuera.
  const info = nodo('button', 'info', cabecera), ayuda = nodo('div', 'opciones ayuda', cabecera); ayuda.hidden = true; ayuda.id = 'ayuda'
  info.innerHTML = INFO; info.setAttribute('aria-label', 'How it works'); info.setAttribute('aria-expanded', false); info.setAttribute('aria-controls', 'ayuda')
  ayuda.setAttribute('role', 'dialog'); ayuda.setAttribute('aria-label', 'How it works')
  const fila = (i, ...l) => { const f = nodo('div', 'fila', ayuda); f.style.setProperty('--i', i); f.append(...l); return f }, texto = (t, c = '') => { const s = nodo('span', c); s.textContent = t; return s }
  const cruz = nodo('button', 'cruz'); cruz.innerHTML = CRUZ; cruz.setAttribute('aria-label', 'Close'); fila(0, texto('How it works', 'titulo'), cruz)
  guia(direcciones).forEach(([k, t], i) => fila(i + 1, texto(k), texto(t, 'dice')))
  const ayudar = (si, foco) => { if (si === !ayuda.hidden) return; if (si) alAyudar?.(); ayuda.hidden = !si; info.setAttribute('aria-expanded', si); if (foco) (si ? cruz : info).focus() }
  info.onclick = e => ayudar(ayuda.hidden, e.detail === 0); cruz.onclick = e => ayudar(false, e.detail === 0)
  addEventListener('keydown', e => { if (e.key === 'Escape') ayudar(false, ayuda.contains(document.activeElement)) })
  addEventListener('pointerdown', e => { if (!ayuda.contains(e.target) && !info.contains(e.target)) ayudar(false) }, true)

  const barra = nodo('div', 'barra', raiz), modelo = nodo('div', 'modelo', barra), colores = nodo('div', 'colores', barra)
  barra.setAttribute('role', 'group'); barra.setAttribute('aria-label', 'Base'); colores.setAttribute('role', 'group'); colores.setAttribute('aria-label', 'Color')
  const anterior = nodo('button', '', modelo), leido = nodo('span', 'leido', modelo), cual = nodo('span', 'cual', modelo), siguiente = nodo('button', 'despues', modelo)
  anterior.innerHTML = siguiente.innerHTML = FLECHA; anterior.setAttribute('aria-label', 'Previous base'); siguiente.setAttribute('aria-label', 'Next base'); leido.setAttribute('aria-live', 'polite'); cual.setAttribute('aria-hidden', true)

  const actual = () => dir.catalogo.bases.find(b => b.id === dir.estado.base)
  const elegir = (id, d) => { if (id !== dir.estado.base) { alElegir(dir, id); pintar(d) } }
  // Al cambiar rota el texto y los colores entran de a uno, del lado de la flecha
  const letras = t => { const g = nodo('span', ''); for (const c of t) nodo('i', '', g).textContent = c; return g }
  function rotulo(t, d, entran) {
    const antes = cual.lastChild, ahora = letras(t); leido.textContent = t
    if (!d || !antes || calmo.matches) { cual.replaceChildren(ahora); return }
    antes.className = 'sale'; cual.replaceChildren(antes, ahora)
    ;[...ahora.children].forEach((n, i) => {
      const v = antes.children[i]; if (v?.textContent === n.textContent) { v.style.visibility = 'hidden'; return } // lo que no cambia, quieto
      v?.animate({ opacity: [1, 0], transform: ['none', `translateX(${-d * 8}px)`] }, { duration: 160, easing: 'ease-in', fill: 'both' })
      n.animate({ opacity: [0, 1], transform: [`translateX(${d * 10}px)`, 'none'] }, { duration: 380, delay: 90, easing: CURVA, fill: 'backwards' })
    })
    setTimeout(() => antes.remove(), 260)
  }
  function entrar(d) {
    if (!d || calmo.matches) return
    const l = [...colores.children].filter(n => !n.hidden); if (d < 0) l.reverse()
    l.forEach((n, i) => { n.getAnimations().forEach(a => a.cancel()); n.animate([{ opacity: 0, transform: `translateX(${d * 10}px) scale(.6)` }, {}], { duration: 400, delay: 50 + i * 60, easing: CURVA, fill: 'backwards' }) })
  }
  const pasarModelo = d => () => { // con el último color que se le vio, o el primero
    const { modelos, bases } = dir.catalogo, b = actual(), n = modelos.length, m = modelos[(modelos.findIndex(x => x.id === b.modelo) + d + n) % n], l = bases.filter(x => x.modelo === m.id)
    elegir((l.find(x => x.id === dir.estado.otras?.[m.id]?.base) ?? l[0]).id, d)
  }
  anterior.onclick = pasarModelo(-1); siguiente.onclick = pasarModelo(1)
  let visto = ''
  function pintar(d) {
    const { modelos, bases } = dir.catalogo, b = actual(), l = bases.filter(x => x.modelo === b.modelo), varios = modelos.length > 1
    while (colores.children.length < l.length) nodo('button', '', colores)
    ;[...colores.children].forEach((n, i) => { // se reusan: el foco no se pierde
      n.hidden = !l[i]; if (!l[i]) return
      n.style.setProperty('--muestra', l[i].muestra); n.setAttribute('aria-label', l[i].nombre); n.setAttribute('aria-pressed', l[i] === b); n.onclick = () => elegir(l[i].id, varios ? 0 : i - l.indexOf(b) > 0 ? 1 : -1)
    })
    anterior.hidden = siguiente.hidden = !varios // con un solo modelo se elige directo en los colores
    const t = varios ? modelos.find(m => m.id === b.modelo).nombre : b.nombre; if (t !== leido.textContent) rotulo(t, d)
    const grupo = dir.id + b.modelo; if (visto && grupo !== visto) entrar(d); visto = grupo
  }
  return {
    // La dirección elegida; mientras carga, su nombre late
    mostrar(nueva, d) { dir = nueva; barra.hidden = false; pintar(d) },
    marcar(id, cargando) { // la pill viaja hasta la elegida; el destello es solo cuando se mueve
      const i = direcciones.findIndex(d => d.id === id); if (arriba.dataset.lado && arriba.dataset.lado !== String(i)) arriba.dataset.viaja = i; arriba.dataset.lado = i
      botones.forEach((b, i) => { const si = direcciones[i].id === id; b.setAttribute('aria-pressed', si); b.setAttribute('aria-busy', si && !!cargando) })
    },
  }
}
