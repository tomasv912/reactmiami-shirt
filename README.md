# Camiseta 3D

Sitio estático (three.js, sin build). Se sube tal cual a Vercel, Netlify, GitHub Pages, etc.

```bash
python3 -m http.server 8000
```

## Direcciones

Cada dirección de diseño es un paquete aparte, listado en `src/direcciones.js`: su modelo (`.glb`), su catálogo y sus texturas. Lo demás (tela, luz, materiales, capas) es compartido. Se eligen arriba; cada una recuerda lo último que se eligió en ella.

- **A:** `src/disenos.js` y `disenos/miami/`. Se personaliza sobre la camiseta.
- **B:** `src/fichi.js` y `disenos/fichi/`. Una sola base con seis opciones ("Bases v2" de Figma), con los sponsors en un lugar fijo y sin parche. En la Base 6 van en la espalda, en celeste, y se elige cuál arriba y cuál abajo (`atras`); nunca se repiten. El nombre y el número se escriben sobre la espalda: son las formas y el lugar de la versión 3 de A, con sus colores y contornos en `dorsal`.

Arriba a la izquierda están las secciones: **Directions**, para personalizar, y **Comparison**, donde se ve la misma camiseta colgada de una percha (`?s=comparison` abre ahí). La caída se calcula una vez por modelo y se guarda; en la página sigue siendo tela viva, sujeta en los hombros:

```bash
node scripts/colgar.mjs models/camiseta.glb models/colgada-a.glb
node scripts/colgar.mjs models/fichi.glb models/colgada-b.glb
python scripts/optimizar.py
```

La forma de la percha está en `src/percha.js`; si cambia, hay que volver a colgarlas. El caño y el gancho están en `src/colgador.js`.

`?d=b` abre en esa dirección y `?solo=b` muestra esa sola, sin el selector.

## Actualizar el modelo desde Blender

El .blend manda: geometría, materiales, luces, HDRI y texturas salen de ahí; el diseño viene de Figma. Las imágenes tienen que estar empaquetadas (File > External Data > Pack Resources).

```bash
pip install bpy numpy scipy pillow
```

```bash
python scripts/exportar.py Miami-Shirt.blend models/camiseta.glb
```

```bash
python scripts/exportar.py Miami-Fichiv1.blend models/fichi.glb Miami-Shirtv3.blend
```

El tercer archivo es opcional: de ahí sale el UV derecho de la franja del hombro (`Sleeves`), si la malla es la misma.

```bash
python scripts/texturas.py Miami-Shirt.blend disenos/miami
```

Si otra versión de la camiseta solo cambia los vivos (los tubitos), se saca esa pieza sola y se reutiliza todo lo demás:

```bash
python scripts/vivos.py Miami-Shirtv2.blend Relieve models/camiseta.glb models/vivos-2.glb
```

El archivo se suma a `vivos` en `src/direcciones.js` y cada modelo dice cuáles lleva (`modelos` en `src/disenos.js`). Si en ese .blend se corrigió el UV de una pieza sin tocar la malla, se pasa a todas las bases con `scripts/uv.py` (así se enderezó la franja de las mangas, `Sleeves`, que viene de Miami-Shirtv3.blend; si se vuelve a exportar desde el blend original, hay que correrlo de nuevo, y después `scripts/mangas.py`, que acomoda los logos grandes al borde de esa franja a partir de `plantilla/mangas/`).

Se exportan las mallas visibles con modificador Armature. La más grande es la camiseta; costuras, franjas y parche la acompañan. Los materiales se reconocen por nombre: `Remera_quads` (tela), `Stiff` (rib: cuello y puños, y también define qué es rígido, salvo el ruedo, que cuelga como la tela), `Sewing` (hilo) y `Tag` (parche). De los pesos del rig sale la soltura: `raiz` queda sujeta y cada hueso más abajo en la cadena cae más suelto; los que empiezan con `manga` son mangas.

## Archivos

- `src/config.js`: valores de arranque. El botón "Copiar" del panel devuelve el bloque `valores` para pegar ahí. `ajustes: false` saca el panel.
- `src/cloth.js`: simulación de tela y deformación de la malla en GPU. `src/hilo.js` la corre en un hilo aparte y `src/tela.js` es su cara en la página.
- `src/ajustes.js`: panel de valores.
- `src/main.js`: escena, luces, puntero y resolución automática.
- `vendor/`: three.js 0.180.0.

## Peso

La página no usa los `.glb`, `.png` ni `.jpg`: baja su versión liviana, que está al lado (`.bin`, `.webp` y `.avif`). Hay que rehacerla cada vez que cambie un modelo o una imagen:

```bash
python scripts/optimizar.py
```

`src/modelo.js` lee los modelos. Primero se baja solo lo que se ve; el resto (las otras bases, los logos y la otra dirección) se va trayendo con la camiseta ya en pantalla.

En Vercel no hay que configurar nada: `vercel.json` pone el caché y `.vercelignore` deja afuera los originales. Las imágenes y los modelos se guardan en el navegador y se renuevan solos por detrás: si cambiás uno, quien ya entró puede ver el anterior una vez más. `vendor/` se guarda un año: si se actualiza three.js, cambiale el nombre a la carpeta.

## Diseños y capas

Todo lo que el cliente puede elegir está en `src/disenos.js`. Las posiciones y tamaños van en píxeles de la plantilla de 4096.

- `plantilla/plantilla-uv.svg` y `.png`: plantilla para diseñar. Los bordes con la misma letra se cosen entre sí y las muescas (A1, A2, A3) marcan los puntos que coinciden. Dejá unos 24 px de sangrado fuera de cada pieza.
- **Bases:** el frame "UV" de Figma exportado a 2x (4096 × 4096), sin logos. Pasala por `python scripts/preparar.py "Base.png" disenos/miami/base-<modelo>-<color>`: extiende los colores hacia las costuras y separa el símbolo del cuello para darle acabado de vinilo (es siempre el mismo: `cuello-crema`, `-naranja` o `-rosa`). En `src/disenos.js`, `modelos` son las tres bases de la barra de abajo y `bases`, los colores de cada una.
- **Bases de la dirección B:** cada variante de "Bases v2" a 4096, sin sponsors ni escudo, en `disenos/fichi/base-<n>.webp`; los sponsors y el escudo, aparte y con fondo transparente, para que vayan en vinilo y bordado.
- **Componentes** (sponsors, escudos, mangas, React Miami, marca): PNG recortados con `scripts/componentes.py` a partir de los sets de Figma exportados a 2x. Las mangas son el render transparente de cada variante a 2x, sin recortar; la negra es la crema teñida. "React Miami" con sombra sale de su SVG. `react-1/2/3.png` son el render transparente de cada variante de "React Sponsor", recortado a lo visible (con la textura de Figma incluida).
- **Bordado:** solo el escudo. `python scripts/bordado.py disenos/miami` (usa scipy) convierte cada `escudo-*.png` en hilos con relieve; hay que correrlo de nuevo si cambia un escudo. El de la dirección B va más grande: `python scripts/bordado.py disenos/fichi 1400`.
- **Lugares:** `versiones` dice dónde va cada sponsor y React Miami según haya dos al frente, uno arriba atrás o uno abajo atrás. Las medidas se copian tal cual del frame de 2048 (sección "Location" de Figma) con `caja(x, y, ancho, alto)`. Lo que no está en un lugar, no se ofrece ahí. **Databricks y Neon están siempre los dos.** Si adelante va React Miami (`principales`, solo al medio), los dos pasan a la espalda, uno arriba y otro abajo; el React Miami de atrás, que es el único que se puede ocultar, no tiene lugar en ese armado.
- **Dorsales:** `scripts/dorsales.py` pasa las secciones "Dorsales" de Figma (SVG) a trazos en `src/dorsales.js`; `src/dorsal.js` dibuja con ellos el nombre y el número. Los colores salen de cada base (`dorsal`) y el lugar y tamaño, de `dorsal` en `src/disenos.js`. Los acentos se escriben sin tilde.
- **Acabados:** sublimado, vinilo mate, vinilo brillante y metalizado.

`disenos/miami/` tiene el diseño, el parche y el HDRI; `disenos/tela/`, las texturas de la tela y del rib de algodón del cuello, los puños, el triangulito y la franja del hombro (`scripts/tela.py`; el ancho de los canales es `RIB` en `src/layers.js` y su relieve, `cuello` en `src/config.js`). La plantilla se regenera con `scripts/plantilla.py` si cambian los UV.

- `src/layers.js`: compone las capas en GPU y las suma al material.
- `src/barra.js`: el selector de direcciones y la barra de bases y colores. `src/fijo.js`: las direcciones con los sponsors fijos.
- `src/editor.js`: personalización sobre la camiseta. Cada cosa intercambiable lleva un círculo apoyado en la tela, visible solo de frente; con el cursor encima, o al tocarlo, aparece su panel; con un clic o al cambiar algo queda fijo hasta cerrarlo (`filas` define qué se elige en cada uno, `lugares` dónde va cada círculo). La luz que recorre los impresos se regula en `brillo`, en `src/config.js`.
