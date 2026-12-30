import { LADO } from './layers.js'
import { marco } from './editor.js'
import { letrero, limpiar } from './dorsal.js'

// Una dirección con los sponsors fijos: se elige la base, que trae lo suyo puesto, y se escriben el nombre y el número.
export function crearFijo({ id, catalogo: C }, alCambiar) {
  const clave = 'camiseta-direccion-' + id, estado = { ...C.inicial }, actual = () => C.bases.find(b => b.id === estado.base)
  try {
    const t = localStorage.getItem(clave), g = t?.startsWith('{') ? JSON.parse(t) : { base: t } // antes se guardaba la base sola
    if (C.bases.some(b => b.id === g.base)) estado.base = g.base
    estado.nombre = limpiar.nombre(g.nombre ?? estado.nombre); estado.numero = limpiar.numero(g.numero ?? estado.numero)
  } catch {}
  const guardar = () => { try { localStorage.setItem(clave, JSON.stringify(estado)) } catch {} }
  return {
    estado, guardar,
    elegirBase(base) { estado.base = base; guardar(); alCambiar() },
    armar: capas => Promise.all([
      capas.imagen(actual().imagen, { x: LADO / 2, y: LADO / 2, ancho: LADO }, { acabado: 'sublimado' }),
      ...actual().impresos.map(i => capas.imagen(i.imagen, i.caja, { acabado: 'mate' })),
      letrero(estado, C, C.version, id),
    ]),
    bordado: () => ({ url: actual().escudo.bordado, caja: marco(actual().escudo.caja) }),
    imagenes: () => C.bases.flatMap(b => [b.imagen, ...b.impresos.map(i => i.imagen)]),
  }
}
