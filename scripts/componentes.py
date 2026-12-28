"""Recorta los componentes de Figma en PNG transparentes.

    python scripts/componentes.py <carpeta con los sets exportados a 2x> disenos/miami

Cada recorte es la posición de la variante dentro de su set (px de Figma). `tinta`: logo de un solo color sobre
fondo plano, se separa por color. `disco`: escudo redondo, se corta con un círculo.
"""
import sys
import numpy as np
from PIL import Image

src, out = sys.argv[1:3]
RECORTES = {
    'databricks': ('sdb', 'tinta', 20, 20, 831, 131.2), 'databricks-texto': ('sdb', 'tinta', 20, 621.6, 831, 161.8),
    'databricks-simbolo': ('sdb', 'tinta', 300, 248.2, 271.4, 292),
    'neon': ('sneon', 'tinta', 20, 19.8, 559.3, 158.5), 'neon-simbolo': ('sneon', 'tinta', 165, 258.6, 271.6, 277.1),
    'marca': ('sbs', 'tinta', 21, 38.5, 76.2, 40), 'react-miami': ('srm', 'tinta', 20, 363.3, 481.2, 151.6),
    'manga-patron': ('ssl', 'tinta', 20, 20, 128.5, 647), 'manga-logo': ('ssl', 'tinta', 20, 687, 371.3, 647),
    **{'escudo-' + n: ('sesc', 'disco', 9.5, y + 9.5 - 20, 329.4, 329.4) for n, y in
       {'rosa': 20, 'negro-rosa': 387.36, 'negro': 754.72, 'rosa-verde': 1122.08, 'verde': 1489.45, 'blanco': 1856.81}.items()},
}
for nombre, (hoja, modo, x, y, w, h) in RECORTES.items():
    im = Image.open(f'{src}/{hoja}.png').convert('RGB'); m = 2
    a = np.asarray(im.crop((round(x * 2) - m, round(y * 2) - m, round((x + w) * 2) + m, round((y + h) * 2) + m))).astype(float)
    if modo == 'tinta':
        fondo, tinta = a[0, 0], np.array([255, 243, 222.]); v = tinta - fondo
        alfa = np.clip(((a - fondo) @ v) / (v @ v), 0, 1); a[:] = tinta
    else:
        H, W = a.shape[:2]; r = np.hypot(*np.mgrid[.5 - H / 2:H / 2, .5 - W / 2:W / 2]); R = w - .8
        alfa = np.clip(R - r + .5, 0, 1); borde = r > R - 1.5
        a[borde] = np.median(a[(r > R - 5) & (r < R - 2)], axis=0) # sin halo del fondo
    im = Image.fromarray(np.dstack([a, alfa * 255]).round().astype(np.uint8), 'RGBA'); im.save(f'{out}/{nombre}.png', optimize=True)
    print(nombre, im.size)
