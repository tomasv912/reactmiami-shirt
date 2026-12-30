// Las direcciones que se muestran: cada una con su modelo y su catálogo. El motor (tela, luz, materiales, capas) es el mismo.
// ?d=b abre en esa dirección; ?solo=b muestra esa sola, sin el selector.
import { CATALOGO } from './disenos.js'
import { FICHI } from './fichi.js'

export const DIRECCIONES = [
  { id: 'a', nombre: 'Direction A', catalogo: CATALOGO, editable: true, modelo: './models/camiseta.glb', // se generan con scripts/exportar.py
    vivos: ['./models/vivos-2.glb', './models/vivos-3.glb'] }, // otros vivos para la misma camiseta (scripts/vivos.py)
  { id: 'b', nombre: 'Direction B', catalogo: FICHI, modelo: './models/fichi.glb' }, // sin `editable`: los sponsors van fijos; solo se escriben el nombre y el número
]
