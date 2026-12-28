export const CONFIG = {
  modelo: './models/camiseta.glb', // se genera con scripts/exportar.py
  texturas: './disenos/miami/',    // se generan con scripts/texturas.py
  ajustes: true,                   // panel de valores; false = lo saca de la página
  editor: true,                    // flechas para personalizar
  zoom: 1.5,                       // scroll: acerca hasta 150% y aleja en la misma proporción

  // Valores de arranque. El botón "Copiar" del panel devuelve este mismo bloque.
  // null = usar lo que dice el .blend
  valores: {
    tela: { balanceo: 1.5, amortiguacion: 1.3, aire: 2.9, friccion: 0.21, doblado: 2400, memoria: 110, cuello: 0.5, agarre: 6.5, recorrido: 20 },
    material: { rugosidad: null, trama: 0.5, arrugas: 0.28, cuello: 1, vinilo: 0.35, hilo: 0.3 },
    luz: { hdri: null, giro: 0, area1: null, area2: null, relleno: 3.6, exposicion: 0, tono: 'neutro' },
    camara: { lente: 56, apertura: 0.7, foco: 0 },
    efectos: { glow: 0.35, umbral: 0.85, radio: 0.75, vineta: 0.25, grano: 0.03 },
  },
}
