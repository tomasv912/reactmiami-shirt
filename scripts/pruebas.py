"""Genera las imágenes de prueba de disenos/prueba. Se borran cuando estén los diseños reales.

    FUENTE=una-fuente.ttf python scripts/pruebas.py
"""
import os, sys
import numpy as np
from PIL import Image, ImageDraw, ImageFont, ImageFilter
sys.path.insert(0, 'scripts')
from plantilla import piezas

OUT, F, M = 'disenos/prueba/', os.environ['FUENTE'], 2048
P, U, T, isl, nombres, *_ = piezas()

def pieza(nombre, sangrado=12):
    im = Image.new('L', (M, M)); d = ImageDraw.Draw(im)
    for t in T:
        if nombres[isl[t[0]]].startswith(nombre): d.polygon([tuple(U[i] * M) for i in t], fill=255)
    return np.array(im.filter(ImageFilter.MaxFilter(sangrado * 2 + 1))) > 0
y, x = np.mgrid[0:M, 0:M]; y3 = np.zeros((M, M), np.float32)
frente, espalda, mangas, cuello, tapeta = (pieza(n) for n in ('Frente', 'Espalda', 'Manga', 'Cuello', 'Tapeta'))
puños = (mangas | pieza('Puño')) & (y > .966 * M)

# Banda horizontal: misma altura real en frente, espalda y mangas (usa la posición 3D, no los UV)
from collections import defaultdict
alto = Image.new('F', (M, M)); 
buf = np.full((M, M), np.nan, np.float32)
for t in T:
    q = U[t] * M; x0, y0 = np.floor(q.min(0)).astype(int); x1, y1 = np.ceil(q.max(0)).astype(int) + 1
    X, Y = np.meshgrid(np.arange(x0, x1) + .5, np.arange(y0, y1) + .5)
    (ax, ay), (bx, by), (cx, cy) = q; D = (by - cy) * (ax - cx) + (cx - bx) * (ay - cy)
    if abs(D) < 1e-9: continue
    a = ((by - cy) * (X - cx) + (cx - bx) * (Y - cy)) / D; b = ((cy - ay) * (X - cx) + (ax - cx) * (Y - cy)) / D; c = 1 - a - b
    k = (a > -.02) & (b > -.02) & (c > -.02); v = a * P[t[0]][1] + b * P[t[1]][1] + c * P[t[2]][1]
    s = buf[y0:y1, x0:x1]; s[k] = v[k]
for _ in range(12):  # sangrado
    n = np.isnan(buf)
    for ax_, sh in ((0, 1), (0, -1), (1, 1), (1, -1)):
        r = np.roll(buf, sh, ax_); g = np.isnan(buf) & ~np.isnan(r); buf[g] = r[g]
h = np.nan_to_num(buf, nan=9)
# Bases: una imagen a todo color por diseño
hexa = lambda c: np.array([int(c[i:i + 2], 16) for i in (1, 3, 5)], float)
def base(nombre, fondo, detalles, m=None, color=None):
    im = np.broadcast_to(hexa(fondo) if isinstance(fondo, str) else fondo, (M, M, 3)).copy()
    if m is not None: im[m] = hexa(color)
    im[cuello | tapeta | puños] = hexa(detalles)
    Image.fromarray(np.clip(im, 0, 255).astype(np.uint8)).save(OUT + f'base-{nombre}.jpg', quality=93, subsampling=0)
base('lisa', '#d8232f', '#ffffff')
franja = (((x - .2379 * M + 52) // 104) % 2 == 0) & frente | (((x - .6712 * M + 52) // 104) % 2 == 0) & espalda
base('franjas', '#ffffff', '#111113', franja, '#6db9ea')
base('banda', '#14164a', '#d8232f', (h < .3) & (h > -.02) & (frente | espalda), '#d8232f')
t = np.clip((h + .95) / 1.7, 0, 1)[..., None]
base('degrade', hexa('#12164a') * (1 - t) + hexa('#e6345c') * t + np.random.default_rng(1).normal(0, 1.2, (M, M, 1)), '#14164a')

# Tipografía como imagen: una grilla para letras y otra para números, con tratamiento de línea interior
def grilla(chars, cols, w, h, px, archivo):
    f = ImageFont.truetype(F, px); filas = -(-len(chars) // cols); im = Image.new('L', (cols * w, filas * h)); d = ImageDraw.Draw(im)
    for i, c in enumerate(chars): d.text((i % cols * w + w / 2, i // cols * h + h * .82), c, fill=255, font=f, anchor='ms')
    e = lambda r: np.array(im.filter(ImageFilter.MinFilter(r * 2 + 1))).astype(int)
    k = max(2, px // 45); a = np.clip(np.array(im).astype(int) - e(k) + e(k * 2), 0, 255).astype(np.uint8)
    o = Image.new('RGBA', im.size, 'white'); o.putalpha(Image.fromarray(a)); o.save(OUT + archivo, optimize=True)
grilla("ABCDEFGHIJKLMNÑOPQRSTUVWXYZÁÉÍÓÚÜ-'.", 9, 230, 330, 250, 'letras.png')
grilla('0123456789', 5, 480, 760, 800, 'numeros.png')

# Sponsors inventados y escudo
def logo(archivo, w, h, dibujar):
    im = Image.new('RGBA', (w * 2, h * 2), (255, 255, 255, 0)); dibujar(ImageDraw.Draw(im), w * 2, h * 2); im.resize((w, h), Image.LANCZOS).save(OUT + archivo, optimize=True)
fn = lambda s: ImageFont.truetype(F, s)
logo('sponsor-norte.png', 1100, 300, lambda d, w, h: (d.polygon([(40, h - 90), (230, 70), (420, h - 90), (230, h - 210)], fill='white'), d.text((500, h * .5), 'NORTE', fill='white', font=fn(520), anchor='lm')))
logo('sponsor-aurora.png', 1100, 300, lambda d, w, h: (d.rounded_rectangle((0, 0, w - 1, h - 1), 60, fill='#ffd21f'), d.text((w / 2, h * .5), 'AURORA', fill='#14164a', font=fn(520), anchor='mm')))
logo('escudo.png', 360, 420, lambda d, w, h: (d.polygon([(20, 20), (w - 20, 20), (w - 20, h * .58), (w / 2, h - 20), (20, h * .58)], fill='white'), d.polygon([(60, 60), (w - 60, 60), (w - 60, h * .56), (w / 2, h - 75), (60, h * .56)], fill='#14164a'), d.text((w / 2, h * .43), '3D', fill='white', font=fn(420), anchor='mm')))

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
