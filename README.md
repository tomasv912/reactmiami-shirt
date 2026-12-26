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
