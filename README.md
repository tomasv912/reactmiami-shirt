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

El script exporta las mallas visibles que tengan un modificador Armature. La más grande es la camiseta; las demás (el parche) conservan su propio material. De los pesos del rig sale la soltura de la tela: `raiz` queda sujeta y cada hueso más abajo en la cadena cae más suelto. Los huesos que empiezan con `manga` se tratan como mangas. El cuello y los puños son rígidos: si el modelo tiene un grupo de vértices `rigido`, se usa ese; si no, se detectan por su lugar en la plantilla UV. Avisa si hay imágenes sin empaquetar.

## Archivos

- `src/config.js`: valores iniciales de la tela, exposición `parche` para la imagen del parche y `ajustes: true` para mostrar el panel de la tela.
- `src/cloth.js`: simulación de tela y deformación de la malla en GPU.
- `src/main.js`: escena, luces y puntero.
- `vendor/`: three.js 0.180.0.

## Diseños y capas

Todo lo que el cliente puede elegir está en `src/disenos.js`. Las posiciones y tamaños van en píxeles de la plantilla de 4096.

- `plantilla/plantilla-uv.svg` y `.png`: plantilla para diseñar. Los bordes con la misma letra se cosen entre sí y las muescas (A1, A2, A3) marcan los puntos que coinciden. Dejá unos 24 px de sangrado fuera de cada pieza.
- **Bases:** una imagen a todo color por diseño (hasta 4096 × 4096). Pasala por `python scripts/preparar.py "Base.png" disenos/miami/nombre`: extiende los colores hacia las costuras y separa los logos en crema para darles acabado de vinilo. Con más de una opción en la lista aparecen las flechas.
- **Sponsors y escudos:** PNG recortado y transparente. En blanco toman la `tinta` de la base; con `colorFijo: true` conservan sus colores.
- **Tipografía:** dos imágenes en grilla, letras y números. El ancho de cada carácter se mide solo.
- **Acabados:** sublimado, vinilo mate, vinilo brillante y metalizado.

`disenos/miami/` tiene el diseño, el parche y el HDRI; `disenos/tela/`, las texturas de la tela (`scripts/tela.py`). La plantilla se regenera con `scripts/plantilla.py` si cambian los UV.

- `src/layers.js`: compone las capas en GPU y las suma al material.
- `src/editor.js`: flechas de personalización. Cada fila es una entrada de `FILAS`.
