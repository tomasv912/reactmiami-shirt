# Camiseta 3D

Sitio estático (three.js, sin build). Se sube tal cual a Vercel, Netlify, GitHub Pages, etc.

```bash
python3 -m http.server 8000
```

## Actualizar el modelo desde Blender

```bash
pip install bpy
```

```bash
python scripts/exportar.py Miami-Shirt.blend models/camiseta.glb
```

El script usa la malla más grande que tenga un modificador Armature. De los pesos del rig sale la soltura de la tela: `raiz` queda sujeta y cada hueso más abajo en la cadena cae más suelto. Los huesos que empiezan con `manga` se tratan como mangas. Avisa si hay imágenes sin empaquetar.

## Archivos

- `src/config.js`: valores iniciales de la tela, exposición y `ajustes: false` para ocultar el panel.
- `src/cloth.js`: simulación de tela y deformación de la malla en GPU.
- `src/main.js`: escena, luces y puntero.
- `vendor/`: three.js 0.180.0.

## Diseños y capas

Todo lo que el cliente puede elegir está en `src/disenos.js`. Las posiciones y tamaños van en píxeles de la plantilla de 4096.

- `plantilla/plantilla-uv.svg` y `.png`: plantilla para diseñar. Los bordes con la misma letra se cosen entre sí y las muescas (A1, A2, A3) marcan los puntos que coinciden. Dejá unos 24 px de sangrado fuera de cada pieza.
- **Bases:** imagen a todo color (hasta 4096 × 4096), zonas de color con máscara, o las dos cosas.
- **Máscaras:** blanco sobre transparente o sobre negro. Con 2048 × 2048 alcanza.
- **Sponsors y escudos:** PNG recortado y transparente. En blanco si se van a poder teñir; con `colorFijo: true` conservan sus colores.
- **Tipografía:** dos imágenes en grilla, letras y números. El ancho de cada carácter se mide solo.
- **Acabados:** sublimado, vinilo mate, vinilo brillante y metalizado.

`disenos/prueba/` es material de ejemplo, generado con `scripts/pruebas.py`. La plantilla se regenera con `scripts/plantilla.py` si cambian los UV.

- `src/layers.js`: compone las capas en GPU y las suma al material.
- `src/editor.js`: panel de propuestas.
