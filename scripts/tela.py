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
