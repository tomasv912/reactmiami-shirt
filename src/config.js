export const CONFIG = {
  modelo: './models/camiseta.glb', // se genera con scripts/exportar.py
  texturas: './disenos/miami/',    // se generan con scripts/texturas.py
  ajustes: true,                   // panel de valores; false = lo saca de la página
  editor: true,
  brillo: { cada: 5, dura: 1.6, fuerza: 1 }, // la luz que marca lo que se puede cambiar: segundos entre pasadas, cuánto tarda y qué tan fuerte es                    // flechas para personalizar
  zoom: 2.5,                       // scroll: acerca hasta 250% y aleja en la misma proporción

  // Valores de arranque. El botón "Copiar" del panel devuelve este mismo bloque.
  // null = usar lo que dice el .blend. `brisa`: recorrido máximo aproximado del ruedo, en cm; 0 = quieta
  valores: {
    tela: { brisa: 2.2, balanceo: 0.5, amortiguacion: 4.75, aire: 9.4, friccion: 0.78, doblado: 9450, memoria: 110, cuello: 0.5, agarre: 2, recorrido: 31 },
    material: { rugosidad: null, trama: 0.5, arrugas: 0.28, cuello: 1, vinilo: 0.35, hilo: 0.3, interior: 0.5 },
    luz: { hdri: null, giro: 0, area1: null, area2: null, relleno: 3.6, exposicion: 0, tono: 'neutro' },
    camara: { lente: 56 },
  },
}
