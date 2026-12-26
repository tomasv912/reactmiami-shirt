// Todo lo que probablemente quieras tocar está acá.
export const CONFIG = {
  modelo: './models/camiseta.obj', // reemplazá este archivo por tu OBJ (o cambiá la ruta)
  textura: null,                   // ej. './models/camiseta.png' — usa los UV del OBJ
  rotacion: [0, 0, 0],             // grados, por si tu OBJ viene de costado o de espaldas
  ajustes: true,                   // false = oculta el panel de ajustes en producción

  // Diseño que se proyecta cuando no hay textura
  diseño: { base: '#ff4f7b', raya: '#ff6b8f', ribete: '#fff3e4', texto: '#fff3e4', nombre: 'MIAMI', numero: '10' },

  // Física por defecto (los sliders del panel cambian estos valores)
  fisica: { rigidez: 1, rebote: 0.8, viento: 0.25 },
}
