// La percha: una fila de puntos con sección ovalada, de un hombro al otro. La usan la página, para dibujarla, y scripts/colgar.mjs, para que la tela caiga encima.
export const PERCHA = { ancho: 0.52, alto: 0.87, caida: 0.36, z: -0.1 } // en unidades del modelo (39 cm); `alto` y `z`: el medio, donde sale el gancho
export function columna(pasos = 80) {
  const { ancho, alto, caida, z } = PERCHA, l = []
  for (let i = 0; i <= pasos; i++) {
    const x = -ancho + 2 * ancho * i / pasos, a = Math.abs(x)
    l.push([x, alto - caida * (Math.sqrt(a * a + 0.0036) - 0.06) - 2 * Math.max(0, a - 0.42) ** 2, z + 0.25 * x * x, 0.032 - 0.004 * a / ancho, 0.032 + 0.035 * (a / ancho) ** 2]) // x, y, z, medio alto y medio fondo
  }
  return l
}
