import { CATALOGO as C } from './disenos.js'

const de = (lista, id) => lista.find(o => o.id === id)
const version = e => de(C.versiones, e.version)
// React Miami depende de los sponsors: si el de la espalda ocupa su lugar, no va
const lugarMiami = e => version(e).miami !== null || !de(C.sponsors, e.sponsor2).imagen

// Una fila por cosa personalizable: flecha a cada lado de la camiseta, a la altura que corresponde
const FILAS = [
  { clave: 'base', titulo: 'Diseño', lista: C.bases, lado: null },
  { clave: 'version', titulo: 'Versión', lista: C.versiones, lado: e => version(e).lado },
  { clave: 'sponsor', titulo: 'Sponsor 1', lista: C.sponsors, lado: 'frente' },
  { clave: 'sponsor2', titulo: 'Sponsor 2', lista: C.sponsors, lado: e => version(e).lado },
  { clave: 'escudo', titulo: 'Escudo', lista: C.escudo.opciones, lado: 'frente' },
  { clave: 'pecho', titulo: 'Pecho', lista: C.pechos, lado: 'frente' },
  { clave: 'mangas', titulo: 'Mangas', lista: C.mangas.opciones, lado: 'manga' },
  { clave: 'miami', titulo: 'React Miami', lista: C.miami.opciones, lado: 'espalda', visible: e => lugarMiami(e) },
  { clave: 'dorsal', titulo: 'Dorsal', lista: C.dorsales, lado: 'espalda' },
].filter(f => f.lista?.length > 1) // con una sola opción no hay nada que elegir
const CLAVE = 'camiseta-propuesta'
const flecha = d => `<svg viewBox="0 0 20 20" aria-hidden="true"><path d="${d < 0 ? 'M12.5 4 6.5 10l6 6' : 'M7.5 4l6 6-6 6'}"/></svg>`

export function crearEditor(raiz, { alCambiar, mirar, precargar }) {
  const estado = { ...C.inicial }, refrescos = []
  try { // lo guardado puede ser de un catálogo viejo: solo se acepta lo que todavía existe
    const g = JSON.parse(localStorage.getItem(CLAVE) || '{}')
    for (const f of FILAS) if (f.lista.some(o => o.id === g[f.clave])) estado[f.clave] = g[f.clave]
  } catch {}

  for (const f of FILAS) {
    const fila = document.createElement('div'), valor = document.createElement('span'), n = f.lista.length
    fila.className = 'fila-op'; fila.setAttribute('role', 'group'); fila.setAttribute('aria-label', f.titulo)
    valor.setAttribute('aria-live', 'polite')
    const indice = () => f.lista.findIndex(o => o.id === estado[f.clave])
    const mostrar = () => {
      const i = indice(); valor.textContent = f.lista[i].nombre
      precargar([1, -1].map(d => f.lista[(i + d + n) % n].imagen).filter(Boolean)) // las vecinas, para que el cambio sea inmediato
    }
    refrescos.push(() => { mostrar(); fila.style.visibility = !f.visible || f.visible(estado) ? '' : 'hidden' })
    const mover = d => {
      const antes = estado[f.clave], nuevo = f.lista[(indice() + d + n) % n]; estado[f.clave] = nuevo.id
      // Si el otro lugar ya tiene esa marca, los sponsors se intercambian
      const otro = { sponsor: 'sponsor2', sponsor2: 'sponsor' }[f.clave]
      if (otro && nuevo.marca && de(C.sponsors, estado[otro]).marca === nuevo.marca) estado[otro] = antes
      for (const r of refrescos) r()
      mirar(typeof f.lado === 'function' ? f.lado(estado) : f.lado)
      try { localStorage.setItem(CLAVE, JSON.stringify(estado)) } catch {}
      alCambiar()
    }
    for (const d of [-1, 1]) {
      const b = document.createElement('button'); b.type = 'button'; b.innerHTML = flecha(d)
      b.setAttribute('aria-label', `${f.titulo}: ${d < 0 ? 'anterior' : 'siguiente'}`)
      if (d < 0) b.append(f.titulo); else b.prepend(valor)
      b.onclick = () => mover(d); fila.append(b)
    }
    // Scroll sobre la fila: un paso por gesto, sin saltearse opciones con el trackpad
    let suma = 0, ultimo = 0, libre = 0
    fila.addEventListener('wheel', e => {
      e.preventDefault(); const t = e.timeStamp
      if (t - ultimo > 500) suma = 0
      ultimo = t; if (t < libre) return
      suma += (Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY) * (e.deltaMode === 1 ? 16 : 1)
      if (Math.abs(suma) >= 40) { mover(Math.sign(suma)); suma = 0; libre = t + 260 }
    }, { passive: false })
    raiz.append(fila)
  }
  for (const r of refrescos) r()
  return estado
}

// Traduce la elección a capas, de abajo hacia arriba
export const armarCapas = (capas, e) => {
  const b = de(C.bases, e.base), d = de(C.dorsales ?? [], e.dorsal) ?? {}
  const tinta = { acabado: d.acabado ?? C.acabadoTexto, tinte: d.colorFijo ? undefined : b.tinta }
  const v = version(e), pecho = de(C.pechos, e.pecho), escudo = de(C.escudo.opciones, e.escudo), manga = de(C.mangas.opciones, e.mangas), miami = de(C.miami.opciones, e.miami)
  const mate = { acabado: 'mate' }
  const sponsor = clave => {
    const o = de(C.sponsors, e[clave]), l = v[clave]
    return o.imagen && capas.imagen(o.imagen, { x: l.x, y: l.y ?? o.ySolo, ancho: Math.min(l.ancho, o.ancho), alto: Math.min(l.alto, o.alto) }, mate)
  }
  return Promise.all([
    capas.imagen(b.imagen, { x: 2048, y: 2048, ancho: 4096 }, { acabado: 'sublimado' }),
    b.impreso && capas.imagen(b.impreso, { x: 2048, y: 2048, ancho: 4096 }, { acabado: b.acabado ?? 'mate' }),
    ...(C.fijos ?? []).map(f => capas.imagen(f.imagen, f, { acabado: f.acabado })),
    ...C.mangas.x.map(x => capas.imagen(manga.imagen, { x, y: C.mangas.y, ancho: manga.ancho }, { ...mate, tinte: manga.tinte })),
    capas.imagen(C.marca.imagen, { ...C.marca, ...pecho.marca }, mate),
    capas.imagen(escudo.imagen, { ...C.escudo, ...pecho.escudo }, mate),
    sponsor('sponsor'), sponsor('sponsor2'),
    miami.imagen && lugarMiami(e) && capas.imagen(miami.imagen, C.miami, mate),
    d.imagen && capas.imagen(d.imagen, d.posicion, tinta),
    d.texto && capas.texto(d.texto, C.letras, C.nombre, tinta),
    d.numero && capas.texto(d.numero, C.numeros, C.numero, tinta),
  ])
}
