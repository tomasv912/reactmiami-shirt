"""Prepara una base exportada sobre la plantilla para usarla en la web.

    python scripts/preparar.py "UV.png" disenos/miami/base-1-degrade
    python scripts/preparar.py "UV.png" disenos/miami/base-2-rosa fa9a01      (símbolo del cuello en otro color)

Genera <salida>.webp con los colores extendidos hacia los márgenes (así no aparece blanco en las costuras)
y <salida>-impreso.png con el símbolo del cuello, en crema o en el color indicado, para darle acabado de vinilo.
El símbolo es siempre el mismo: si ya hay un cuello-<color>.png, la segunda no hace falta.
"""
import sys
import numpy as np
from PIL import Image, ImageFilter

src, out, color = (*sys.argv[1:], 'fff3de')[:3]
im = np.asarray(Image.open(src).convert('RGBA')).astype(np.int16).copy(); H, W = im.shape[:2]
rgb = im[..., :3]
# lo vacío es lo transparente; si el PNG no trae transparencia, lo casi blanco
hueco = im[..., 3] < 128
vacio = Image.fromarray(((hueco if hueco.any() else rgb.min(2) > 240) * 255).astype(np.uint8))
borde = np.asarray(vacio.filter(ImageFilter.MaxFilter(9))) > 0  # come el halo de compresión del borde
lleno, n = ~borde, 0
P = lambda a, d, e: np.roll(np.pad(a, [(1, 1), (1, 1)] + [(0, 0)] * (a.ndim - 2)), d, e)[1:-1, 1:-1]
while not lleno.all() and n < 60:
    n += 1
    for eje, d in ((0, 1), (0, -1), (1, 1), (1, -1)):
        r, m = P(rgb, d, eje), P(lleno, d, eje); g = m & ~lleno; rgb[g] = r[g]; lleno |= g
Image.fromarray(rgb.astype(np.uint8)).save(out + '.webp', quality=95, method=6)

# color de los logos
crema = np.array(list(bytes.fromhex(color))); d = np.linalg.norm(rgb - crema, axis=2); a = np.clip((95 - d) / 60, 0, 1)
a[int(H * .045):] = 0; a[:, :int(W * .505)] = 0; a[borde] = 0  # solo el parche del cuello
m = np.dstack([np.broadcast_to(crema, rgb.shape), a * 255]).astype(np.uint8); Image.fromarray(m, 'RGBA').save(out + '-impreso.png', optimize=True)
print(W, 'x', H, 'impreso', round(a.mean() * 100, 2), '%')
