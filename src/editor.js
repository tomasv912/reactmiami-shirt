import { CATALOGO as C } from './disenos.js'

// Una fila por cosa personalizable: flecha a cada lado de la camiseta, a la altura que corresponde
const FILAS = [
  { clave: 'base', titulo: 'Diseño', lista: C.bases, lado: null },
  ...C.lugares.map(l => ({ ...l, lista: l.opciones })),
  { clave: 'dorsal', titulo: 'Dorsal', lista: C.dorsales, lado: 'espalda' },
].filter(f => f.lista?.length > 1) // con una sola opción no hay nada que elegir
const CLAVE = 'camiseta-propuesta'
const flecha = d => `<svg viewBox="0 0 20 20" aria-hidden="true"><path d="${d < 0 ? 'M12.5 4 6.5 10l6 6' : 'M7.5 4l6 6-6 6'}"/></svg>`

export function crearEditor(raiz, { alCambiar, mirar, precargar }) {
  const estado = { ...Object.fromEntries(C.lugares.map(l => [l.clave, l.opciones[0]?.id])), ...C.inicial }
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
    const mover = d => {
      estado[f.clave] = f.lista[(indice() + d + n) % n].id; mostrar(); mirar(f.lado)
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
    mostrar(); raiz.append(fila)
  }
  return estado
}

// Traduce la elección a capas, de abajo hacia arriba
export const armarCapas = (capas, e) => {
  const de = (lista, id) => lista.find(o => o.id === id), b = de(C.bases, e.base), d = de(C.dorsales ?? [], e.dorsal) ?? {}
  const tinta = { acabado: d.acabado ?? C.acabadoTexto, tinte: d.colorFijo ? undefined : b.tinta }
  return Promise.all([
    capas.imagen(b.imagen, { x: 2048, y: 2048, ancho: 4096 }, { acabado: 'sublimado' }),
    b.impreso && capas.imagen(b.impreso, { x: 2048, y: 2048, ancho: 4096 }, { acabado: b.acabado ?? 'mate' }),
    ...(C.fijos ?? []).map(f => capas.imagen(f.imagen, f, { acabado: f.acabado })),
    ...C.lugares.map(l => { const o = de(l.opciones, e[l.clave]) ?? l.opciones[0]; return o?.imagen && capas.imagen(o.imagen, l, { acabado: o.acabado ?? 'mate', tinte: o.tinte }) }),
    d.imagen && capas.imagen(d.imagen, d.posicion, tinta),
    d.texto && capas.texto(d.texto, C.letras, C.nombre, tinta),
    d.numero && capas.texto(d.numero, C.numeros, C.numero, tinta),
  ])
}
