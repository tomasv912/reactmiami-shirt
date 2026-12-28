export const CONFIG = {
  modelo: './models/camiseta.glb', // se genera con scripts/exportar.py
  ajustes: true,                   // false = oculta el panel en producción
  editor: true,                    // panel para armar propuestas
  tono: 'neutro',                  // 'neutro' respeta los colores de marca; 'agx' es el de Blender, más apagado
  exposicion: 1,
  zoom: 1.5,                       // scroll: acerca hasta 150% y aleja en la misma proporción
  tela: { soltura: 0.5, amortiguacion: 0.5 }, // 0 a 1, valores iniciales del panel
}
