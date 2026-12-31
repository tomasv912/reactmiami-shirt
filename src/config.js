// Celulares y tablets: se usa la versión liviana (CONFIG.movil). ?movil=1 la prueba en la compu y ?movil=0 la apaga
const pide = new URLSearchParams(location.search).get('movil')
export const MOVIL = pide ? pide !== '0' : matchMedia('(hover: none) and (pointer: coarse)').matches

export const CONFIG = {
  // textura: lado de la plantilla (las imágenes son las de disenos/*/2k). nitidez: píxeles por punto de pantalla, tope y con cuánto arranca.
  // subpasos y vecinos: precisión de la simulación y de cómo la sigue la malla (en la compu, 8 y 8). calma: cuadros por segundo cuando solo se mueve la brisa
  movil: { textura: 2048, nitidez: 2, arranque: 0.8, subpasos: 5, vecinos: 4, calma: 30 },

  texturas: './disenos/miami/',    // se generan con scripts/texturas.py
  ajustes: true,                   // panel de valores; false = lo saca de la página
  editor: true,                    // direcciones, bases y círculos para personalizar
  brillo: { cada: 5, dura: 1.6, fuerza: 1 }, // la luz que marca lo que se puede cambiar: segundos entre pasadas, cuánto tarda y qué tan fuerte es
  zoom: { cerca: 4, lejos: 2.5 }, // scroll: acerca hasta 400% y aleja hasta 250%

  obturador: 1 / 40, // motion blur: segundos de movimiento que se ven en cada cuadro. Se prende en Ajustes, Cámara

  // Valores de arranque. El botón "Copiar" del panel devuelve este mismo bloque.
  // null = usar lo que dice el .blend. `brisa`: recorrido máximo aproximado del ruedo, en cm; 0 = quieta
  valores: {
    tela: { brisa: 2.2, sacudon: 1, balanceo: 0.5, amortiguacion: 4.75, aire: 9.4, friccion: 0.78, doblado: 9450, memoria: 110, cuello: 0.5, agarre: 2, recorrido: 31 },
    material: { tela: 'malla', rugosidad: 0.39, trama: 2, rayas: 2, arrugas: 0, cuello: 1, vinilo: 0.94, hilo: 1, interior: 0.6 },
    luz: { hdri: 0.5, giro: 0, area1: 25, area2: 50, relleno: 3.6, exposicion: 0, tono: 'neutro' },
    camara: { lente: 56, desenfoque: false },
  },
  // Material de las otras telas: se aplica al elegirlas en el panel
  materiales: {
    raso: { rugosidad: null, trama: 0.5, rayas: 1, arrugas: 0.28, cuello: 1, vinilo: 0.35, hilo: 0.3, interior: 0.5 },
  },
}
