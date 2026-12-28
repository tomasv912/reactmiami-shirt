# Camiseta 3D

Sitio estático (three.js, sin build). Se sube tal cual a Vercel, Netlify, GitHub Pages, etc.

```bash
python3 -m http.server 8000
```

## Actualizar el modelo desde Blender

El .blend manda: geometría, materiales, luces, HDRI y texturas salen de ahí; el diseño viene de Figma. Las imágenes tienen que estar empaquetadas (File > External Data > Pack Resources).

```bash
pip install bpy numpy pillow
```

```bash
python scripts/exportar.py Miami-Shirt.blend models/camiseta.glb
```

```bash
python scripts/texturas.py Miami-Shirt.blend disenos/miami
```

Se exportan las mallas visibles con modificador Armature. La más grande es la camiseta; costuras, franjas y parche la acompañan. Los materiales se reconocen por nombre: `Remera_quads` (tela), `Stiff` (cuello y puños, y también define qué es rígido), `Sewing` (hilo) y `Tag` (parche). De los pesos del rig sale la soltura: `raiz` queda sujeta y cada hueso más abajo en la cadena cae más suelto; los que empiezan con `manga` son mangas.

## Archivos

- `src/config.js`: valores de arranque. El botón "Copiar" del panel devuelve el bloque `valores` para pegar ahí. `ajustes: false` saca el panel.
- `src/cloth.js`: simulación de tela y deformación de la malla en GPU. `src/hilo.js` la corre en un hilo aparte y `src/tela.js` es su cara en la página.
- `src/ajustes.js`: panel de valores.
- `src/main.js`: escena, luces, puntero y resolución automática.
- `vendor/`: three.js 0.180.0.

## Diseños y capas

Todo lo que el cliente puede elegir está en `src/disenos.js`. Las posiciones y tamaños van en píxeles de la plantilla de 4096.

- `plantilla/plantilla-uv.svg` y `.png`: plantilla para diseñar. Los bordes con la misma letra se cosen entre sí y las muescas (A1, A2, A3) marcan los puntos que coinciden. Dejá unos 24 px de sangrado fuera de cada pieza.
- **Bases:** el frame "UV" de Figma exportado a 2x (4096 × 4096), sin logos. Pasala por `python scripts/preparar.py "Base.png" disenos/miami/nombre`: extiende los colores hacia las costuras y separa los logos en crema para darles acabado de vinilo. Con más de una opción en la lista aparecen las flechas.
- **Componentes** (sponsors, escudos, mangas, React Miami, marca): PNG recortados con `scripts/componentes.py` a partir de los sets de Figma exportados a 2x. "React Miami" con sombra sale de su SVG.
- **Versiones:** `versiones` define dónde va cada sponsor. Si el de la espalda ocupa abajo, React Miami no se muestra (`miami: null`).
- **Tipografía:** dos imágenes en grilla, letras y números. El ancho de cada carácter se mide solo.
- **Acabados:** sublimado, vinilo mate, vinilo brillante y metalizado.

`disenos/miami/` tiene el diseño, el parche y el HDRI; `disenos/tela/`, las texturas de la tela (`scripts/tela.py`). La plantilla se regenera con `scripts/plantilla.py` si cambian los UV.

- `src/layers.js`: compone las capas en GPU y las suma al material.
- `src/editor.js`: flechas de personalización. Cada fila es una entrada de `FILAS`.
