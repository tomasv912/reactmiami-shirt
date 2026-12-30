import { LADO } from './layers.js'
import { marco } from './editor.js'

// Una dirección sin nada para personalizar: se elige la base y cada una trae lo suyo puesto. Misma forma que el editor.
export function crearFijo({ id, catalogo: C }, alCambiar) {
  const clave = 'camiseta-direccion-' + id, estado = { ...C.inicial }, actual = () => C.bases.find(b => b.id === estado.base)
  try { const g = localStorage.getItem(clave); if (C.bases.some(b => b.id === g)) estado.base = g } catch {}
  return {
    estado,
    elegirBase(base) { estado.base = base; try { localStorage.setItem(clave, base) } catch {} alCambiar() },
    armar: capas => Promise.all([
      capas.imagen(actual().imagen, { x: LADO / 2, y: LADO / 2, ancho: LADO }, { acabado: 'sublimado' }),
      ...actual().impresos.map(i => capas.imagen(i.imagen, i.caja, { acabado: 'mate' })),
    ]),
    bordado: () => ({ url: actual().escudo.bordado, caja: marco(actual().escudo.caja) }),
    imagenes: () => C.bases.flatMap(b => [b.imagen, ...b.impresos.map(i => i.imagen)]),
  }
}
