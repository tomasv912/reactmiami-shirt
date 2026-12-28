import { CATALOGO as C } from './disenos.js'

const CLAVE = 'camiseta-propuesta'
const el = (t, props = {}, ...hijos) => { const n = Object.assign(document.createElement(t), props); n.append(...hijos); return n }
const limpiar = (t, fuente, largo) => [...t.toUpperCase()].filter(l => fuente.orden.includes(l) || (l === ' ' && fuente === C.letras)).slice(0, largo).join('')

export function crearEditor(raiz, { alCambiar, mirar }) {
  const estado = { ...C.inicial, zonas: {} }
  try { // lo guardado puede ser de un catálogo viejo: solo se acepta lo que todavía existe
    const g = JSON.parse(localStorage.getItem(CLAVE) || '{}'), color = c => /^#[0-9a-f]{6}$/i.test(c)
    if (C.bases.some(b => b.id === g.base)) estado.base = g.base
    if (g.sponsor === '' || C.sponsors.some(b => b.id === g.sponsor)) estado.sponsor = g.sponsor
    if (C.acabados[g.acabado]) estado.acabado = g.acabado
    if (typeof g.nombre === 'string') estado.nombre = limpiar(g.nombre, C.letras, C.nombre.largo)
    if (typeof g.numero === 'string') estado.numero = limpiar(g.numero, C.numeros, C.numero.largo)
    for (const k of ['textoColor', 'sponsorColor']) if (color(g[k])) estado[k] = g[k]
    for (const [k, v] of Object.entries(g.zonas ?? {})) if (color(v)) estado.zonas[k] = v
  } catch {}
  const cambio = () => { try { localStorage.setItem(CLAVE, JSON.stringify(estado)) } catch {} alCambiar(estado) }
  const base = () => C.bases.find(b => b.id === estado.base)

  const grupo = (titulo, ...h) => { const g = el('div', { className: 'grupo' }, el('span', { textContent: titulo }), ...h); g.setAttribute('role', 'group'); g.setAttribute('aria-label', titulo); return g }
  const opciones = (titulo, lista, clave, lado) => {
    const caja = el('div', { className: 'opciones' })
    for (const [id, nombre] of lista) {
      const b = el('button', { type: 'button', textContent: nombre }); b.setAttribute('aria-pressed', estado[clave] === id)
      b.onclick = () => { estado[clave] = id; for (const o of caja.children) o.setAttribute('aria-pressed', o === b); if (clave === 'base') pintarZonas(); if (clave === 'sponsor') verTinta(); mirar(lado); cambio() }
      caja.append(b)
    }
    return grupo(titulo, caja)
  }
  const colores = (titulo, leer, poner, lado) => {
    const caja = el('div', { className: 'colores' })
    for (const c of C.colores) {
      const b = el('button', { type: 'button', title: c }); b.style.background = c; b.setAttribute('aria-label', `${titulo} ${c}`); b.setAttribute('aria-pressed', leer() === c)
      b.onclick = () => { poner(c); for (const o of caja.children) o.setAttribute('aria-pressed', o === b); if (lado) mirar(lado); cambio() }
      caja.append(b)
    }
    return grupo(titulo, caja)
  }
  const campo = (titulo, id, clave, fuente, largo) => {
    const i = el('input', { id, type: 'text', value: estado[clave], maxLength: largo, autocomplete: 'off', spellcheck: false, inputMode: clave === 'numero' ? 'numeric' : 'text' })
    i.oninput = () => { const p = i.selectionStart, v = limpiar(i.value, fuente, largo); if (v !== i.value) { i.value = v; i.setSelectionRange(p, p) } estado[clave] = v; mirar('espalda'); cambio() }
    i.onfocus = () => mirar('espalda')
    const l = el('label', { className: 'campo', htmlFor: id }, titulo, i); return l
  }
  const zonas = el('div', { className: 'zonas' })
  const pintarZonas = () => zonas.replaceChildren(...base().zonas.map(z => {
    const k = estado.base + '/' + z.id; return colores(z.nombre, () => estado.zonas[k] ?? z.color, c => { estado.zonas[k] = c })
  }))
  pintarZonas()
  const tintaSponsor = colores('Color del sponsor', () => estado.sponsorColor, c => { estado.sponsorColor = c }, 'frente')
  const verTinta = () => { tintaSponsor.hidden = !C.sponsors.some(s => s.id === estado.sponsor && !s.colorFijo) }
  verTinta()
  raiz.replaceChildren(
    opciones('Diseño', C.bases.map(b => [b.id, b.nombre]), 'base', null), zonas,
    opciones('Sponsor', [['', 'Ninguno'], ...C.sponsors.map(s => [s.id, s.nombre])], 'sponsor', 'frente'),
    opciones('Acabado del sponsor', Object.entries(C.acabados).map(([k, a]) => [k, a.nombre]), 'acabado', 'frente'),
    tintaSponsor,
    campo('Nombre', 'nombre', 'nombre', C.letras, C.nombre.largo), campo('Número', 'numero', 'numero', C.numeros, C.numero.largo),
    colores('Color de nombre y número', () => estado.textoColor, c => { estado.textoColor = c }, 'espalda'))
  return estado
}

// Traduce la elección a capas, de abajo hacia arriba
export const armarCapas = (capas, e) => {
  const b = C.bases.find(x => x.id === e.base), s = C.sponsors.find(x => x.id === e.sponsor), tinta = { acabado: C.acabadoTexto, tinte: e.textoColor }
  return Promise.all([
    b.imagen && capas.imagen(b.imagen, { x: 2048, y: 2048, ancho: 4096 }, { acabado: 'sublimado' }),
    ...b.zonas.map(async z => ({ map: z.mascara ? await capas.textura(z.mascara) : null, mascara: !!z.mascara, tinte: e.zonas[`${b.id}/${z.id}`] ?? z.color, acabado: 'sublimado' })),
    ...C.fijos.map(f => capas.imagen(f.imagen, f, { acabado: f.acabado })),
    s && capas.imagen(s.imagen, s.posicion ?? C.sponsorPosicion, { acabado: e.acabado, tinte: s.colorFijo ? undefined : e.sponsorColor }),
    capas.texto(e.nombre, C.letras, C.nombre, tinta),
    capas.texto(e.numero, C.numeros, C.numero, tinta),
  ])
}
