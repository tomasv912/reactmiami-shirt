export const CONFIG = {
  modelo: './models/camiseta.glb', // se genera con scripts/exportar.py
  ajustes: false,                  // true = muestra el panel para ajustar la tela
  editor: true,                    // flechas para personalizar
  estudio: './disenos/miami/estudio.jpg', // HDRI de la escena
  ganancia: 3,                     // fuerza del HDRI
  relleno: 3.6,                    // luz frontal agregada; 0 = solo las luces de Blender
  parche: './disenos/miami/parche.png',                    // imagen del parche del frente (Tag.png en Blender), usa sus propios UV
  tono: 'neutro',                  // 'neutro' respeta los colores de marca; 'agx' es el de Blender, más apagado
  exposicion: 1,
  zoom: 1.5,                       // scroll: acerca hasta 150% y aleja en la misma proporción
  tela: { soltura: 0.6, amortiguacion: 0.5, rigidez: 0.4 }, // 0 a 1. `rigidez` es la del cuello y los puños
}
