# Camiseta 3D con wiggle bones

Sitio estático (three.js, sin build). Se puede subir tal cual a Vercel, Netlify, GitHub Pages, etc.

```bash
python3 -m http.server 8000
```

## Poner tu camiseta

1. Reemplazá `models/camiseta.obj` por tu OBJ.
2. Si tenés textura, copiala a `models/` y poné la ruta en `textura`, en `src/config.js`. Usa los UV del OBJ.
3. Si aparece de espaldas, usá `rotacion: [0, 180, 0]`.

El modelo se centra, se escala y se para solo. Los huesos y pesos se generan a partir de la forma: un tubo para el torso y uno por manga.

## Archivos

- `src/config.js`: modelo, textura, colores, nombre y número, física y `ajustes: false` para ocultar el panel.
- `src/wiggle.js`: huesos y física.
- `src/model.js`: carga y normalización del OBJ.
- `src/fabric.js`: material y diseño proyectado cuando no hay textura.
- `scripts/make-shirt.mjs`: genera la camiseta provisoria.
- `vendor/`: three.js 0.180.0.
