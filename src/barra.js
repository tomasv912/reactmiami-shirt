// Lo fijo de la pantalla: arriba las secciones y las direcciones, abajo la base y sus colores.
export const nodo = (tipo, clase, padre) => { const n = document.createElement(tipo); n.className = clase; if (tipo === 'button') n.type = 'button'; padre?.append(n); return n }
export const FLECHA = '<svg viewBox="0 0 12 12" aria-hidden="true"><path d="M7.4 3.2 4.6 6l2.8 2.8"/></svg>'
const CURVA = 'cubic-bezier(.2,.8,.2,1)', calmo = matchMedia('(prefers-reduced-motion: reduce)')

// `direcciones`: las que se ofrecen. `alElegir(direccion, base)` y `alCambiar(direccion, seccion)` avisan lo que se tocó.
export function crearBarra(raiz, { secciones, direcciones, alElegir, alCambiar }) {
  let dir = null
  const menu = nodo('nav', 'menu', raiz), grupo = (clase, lista, hacer) => { const g = nodo('div', clase, menu); return [g, lista.map(o => { const b = nodo('button', '', g); b.textContent = o.nombre; b.onclick = () => hacer(o); return b })] }
  const [partes, pestanas] = grupo('secciones', secciones, s => alCambiar(null, s.id)), [arriba, botones] = grupo('direcciones', direcciones, d => alCambiar(d))
  partes.setAttribute('role', 'group'); partes.setAttribute('aria-label', 'Section')
  arriba.hidden = direcciones.length < 2; arriba.setAttribute('role', 'group'); arriba.setAttribute('aria-label', 'Direction')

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
    anterior.hidden = siguiente.hidden = !varios // con un solo modelo se elige directo en los cuadraditos
    const t = varios ? modelos.find(m => m.id === b.modelo).nombre : b.nombre; if (t !== leido.textContent) rotulo(t, d)
    const grupo = dir.id + b.modelo; if (visto && grupo !== visto) entrar(d); visto = grupo
  }
  return {
    // La dirección elegida; mientras carga, su nombre late
    mostrar(nueva, d) { dir = nueva; barra.hidden = false; pintar(d) },
    marcar(id, seccion, cargando) {
      const una = (l, de, id, late) => l.forEach((b, i) => { const si = de[i].id === id; b.setAttribute('aria-pressed', si); b.setAttribute('aria-busy', si && late) })
      una(pestanas, secciones, seccion, cargando === 'seccion'); una(botones, direcciones, id, cargando === 'direccion')
    },
  }
}
