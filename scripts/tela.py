"""Genera las texturas repetibles de la tela en disenos/tela.

    python scripts/tela.py        (requiere: pip install numpy pillow)
"""
import numpy as np
from PIL import Image

OUT = 'disenos/tela/'

# Tejido repetible: 8 x 8 celdas de malla deportiva. Normal en formato OpenGL (+Y arriba), roughness en gris
S = 1024; n = 8; yy, xx = np.mgrid[0:S, 0:S] / S * n
alt = np.zeros((S, S))
for ox, oy in ((0, 0), (.5, .5)):
    dx, dy = (xx + ox) % 1 - .5, (yy + oy) % 1 - .5; alt -= np.exp(-((dx / .17) ** 2 + (dy / .2) ** 2) ** 1.4)
alt += .16 * np.cos(2 * np.pi * (xx * 3 + .18 * np.cos(2 * np.pi * yy * 6)))
gx, gy = (np.roll(alt, -1, 1) - np.roll(alt, 1, 1)) * S / n / 2, (np.roll(alt, -1, 0) - np.roll(alt, 1, 0)) * S / n / 2
v = np.dstack([-gx * .16, gy * .16, np.ones_like(gx)]); v /= np.linalg.norm(v, axis=2, keepdims=True)
Image.fromarray(((v * .5 + .5) * 255).round().astype(np.uint8)).save(OUT + 'tejido-normal.png', optimize=True)
Image.fromarray(np.clip(235 - (alt + 1) * 25, 0, 255).astype(np.uint8)).save(OUT + 'tejido-roughness.jpg', quality=92)

# Arrugas finas repetibles: crestas angostas a partir de ruido periódico
S = 1024; rng = np.random.default_rng(5); fr = np.hypot(np.fft.fftfreq(S)[:, None], np.fft.fftfreq(S)[None]) * S
def ruido(f0, an): z = np.fft.ifft2(np.fft.fft2(rng.normal(size=(S, S))) * np.exp(-((fr - f0) / an) ** 2)).real; return z / z.std()
alt = sum(p * np.exp(-np.abs(ruido(f, f * .5)) * 2.2) for f, p in ((5, 1), (10, .5), (20, .2)))
alt = np.fft.ifft2(np.fft.fft2(alt) * np.exp(-(fr / 70) ** 2)).real
gx, gy = (np.roll(alt, -1, 1) - np.roll(alt, 1, 1)) * 14, (np.roll(alt, -1, 0) - np.roll(alt, 1, 0)) * 14
v = np.dstack([-gx, gy, np.ones_like(gx)]); v /= np.linalg.norm(v, axis=2, keepdims=True)
Image.fromarray(((v * .5 + .5) * 255).round().astype(np.uint8)).save(OUT + 'arrugas-normal.png', optimize=True)

# Satinado de los 90: sarga diagonal fina y arruguitas cortas de satén
S = 512; yy, xx = np.mgrid[0:S, 0:S] / S; fase = 2 * np.pi * (14 * xx + 10 * yy)
alt = np.cos(fase + .35 * np.sin(2 * np.pi * 28 * yy)) + .3 * np.cos(2 * np.pi * (28 * yy - 14 * xx))
gx, gy = (np.roll(alt, -1, 1) - np.roll(alt, 1, 1)) * S / 28, (np.roll(alt, -1, 0) - np.roll(alt, 1, 0)) * S / 28
v = np.dstack([-gx * .11, gy * .11, np.ones_like(gx)]); v /= np.linalg.norm(v, axis=2, keepdims=True)
Image.fromarray(((v * .5 + .5) * 255).round().astype(np.uint8)).save(OUT + 'raso-normal.png', optimize=True)
Image.fromarray(np.clip(225 - alt * 18, 0, 255).astype(np.uint8)).save(OUT + 'raso-roughness.jpg', quality=92)
S = 1024; rng = np.random.default_rng(9); fy, fx = np.fft.fftfreq(S)[:, None] * S, np.fft.fftfreq(S)[None] * S; fr = np.hypot(fx, fy)
def capa(peso): z = np.fft.ifft2(np.fft.fft2(rng.normal(size=(S, S))) * peso).real; return z / z.std()
def cortas(largo, junto): a = fy * .97 + fx * .26; b = fx * .97 - fy * .26; return capa(np.exp(-((np.abs(a) - junto) / (junto * .45)) ** 2 - (b / largo) ** 2)) # casi horizontales
zonas = np.clip(capa(np.exp(-(fr / 5) ** 2)) * .5 + .6, .1, 1.4)
alt = (np.exp(-np.abs(cortas(26, 62)) * 1.8) + .5 * np.exp(-np.abs(cortas(45, 110)) * 1.8)) * zonas + .8 * capa(np.exp(-((fr - 5) / 3) ** 2))
alt = np.fft.ifft2(np.fft.fft2(alt) * np.exp(-(fr / 150) ** 2)).real
gx, gy = (np.roll(alt, -1, 1) - np.roll(alt, 1, 1)) * 4, (np.roll(alt, -1, 0) - np.roll(alt, 1, 0)) * 4
v = np.dstack([-gx, gy, np.ones_like(gx)]); v /= np.linalg.norm(v, axis=2, keepdims=True)
Image.fromarray(((v * .5 + .5) * 255).round().astype(np.uint8)).save(OUT + 'raso-arrugas-normal.png', optimize=True)

# Rib de algodón (cuello, puños y tapeta): 8 canales verticales. RG = normal OpenGL, B = luz que llega (surcos oscuros y fibra)
S = 512; n = 8; yy, xx = np.mgrid[0:S, 0:S] / S; rng = np.random.default_rng(3)
fy, fx = np.fft.fftfreq(S)[:, None] * S, np.fft.fftfreq(S)[None] * S
def fibra(ax, ay): z = np.fft.ifft2(np.fft.fft2(rng.normal(size=(S, S))) * np.exp(-(fx / ax) ** 2 - (fy / ay) ** 2)).real; return z / z.std()
x = xx * n + .008 * fibra(3, 10); c = np.abs((x % 1) - .5) * 2                                # 0 = lomo, 1 = surco
lomo = np.sqrt(np.clip(1 - (c * .97) ** 2.6, 0, 1))
lado = ((x % 1) - .5); punto = np.cos(2 * np.pi * (yy * 26 + np.abs(lado) * 1.1))             # la V de cada punto del tejido
alt = lomo + (.03 * punto + .03 * fibra(110, 110) + .02 * fibra(40, 40)) * lomo
gx, gy = (np.roll(alt, -1, 1) - np.roll(alt, 1, 1)) * S / n / 2, (np.roll(alt, -1, 0) - np.roll(alt, 1, 0)) * S / n / 2
v = np.dstack([-gx * .32, gy * .32, np.ones_like(gx)]); v /= np.linalg.norm(v, axis=2, keepdims=True)
luz = np.clip(.42 + .58 * lomo ** .8 + (.03 * punto + .025 * fibra(60, 60)) * lomo, 0, 1)
Image.fromarray((np.dstack([v[..., 0] * .5 + .5, v[..., 1] * .5 + .5, luz]) * 255).round().astype(np.uint8)).save(OUT + 'rib.png', optimize=True)
print('Rib: luz media', luz.mean())
