// Las direcciones que se muestran: cada una con su modelo y su catálogo. El motor (tela, luz, materiales, capas) es el mismo.
// ?d=b abre en esa dirección; ?solo=b muestra esa sola, sin el selector.
import { CATALOGO } from './disenos.js'
import { FICHI } from './fichi.js'

export const DIRECCIONES = [
  { id: 'a', nombre: 'Direction A', catalogo: CATALOGO, editable: true, modelo: './models/camiseta.bin', colgada: './models/colgada-a.bin', // se generan con scripts/exportar.py y scripts/optimizar.py
    vivos: ['./models/vivos-2.bin', './models/vivos-3.bin'] }, // otros vivos para la misma camiseta (scripts/vivos.py)
  { id: 'b', nombre: 'Direction B', catalogo: FICHI, modelo: './models/fichi.bin', colgada: './models/colgada-b.bin' }, // sin `editable`: los sponsors van fijos; solo se escriben el nombre y el número
]

// Las dos partes de la página: ?s=comparison abre en la segunda
export const SECCIONES = [{ id: 'directions', nombre: 'Directions' }, { id: 'comparison', nombre: 'Comparison' }]
