"""Logos grandes de las mangas: son más anchos que la franja, y la franja tiene el UV enderezado y la tela de al lado no.
Sin esto se cortan en el borde. Se corre después de scripts/uv.py, con los mismos dos .blend:

    python scripts/mangas.py Miami-Shirt.blend Miami-Shirtv3.blend models/camiseta.glb plantilla/mangas disenos/miami

- Donde la franja y la tela se separan, corre la parte de afuera del logo (una imagen por manga: -izq y -der).
- Donde se pisan (2 a 6 px), lleva el borde de la franja al de la tela, solo a la altura del logo.
"""
import bpy, json, struct, sys
import numpy as np
from collections import Counter
from PIL import Image

viejo, nuevo, glb, entrada, salida = sys.argv[1:6]
FRANJAS = {'izq': (345, 434), 'der': (1007, 1096)}  # en px de Figma, igual que las cajas de src/disenos.js
CAJAS = {'logo': ((260, 260.66), (921.34, 260.66)), 'color': ((260, 260.66), (921.34, 260.66)), 'palmeras': ((271.23, 219.03), (932.57, 219.03))}
Y, ALTO = 1424.4, 454.15
suave = lambda t: (lambda t: t * t * (3 - 2 * t))(np.clip(t, 0, 1))

def borde(archivo):
    bpy.ops.wm.open_mainfile(filepath=archivo, use_scripts=False); m = bpy.data.objects['Sleeves'].data
    uv = np.array([(d.uv[0] * 2048, (1 - d.uv[1]) * 2048) for d in m.uv_layers.active.data]); e = Counter(k for p in m.polygons for k in p.edge_keys)
    v = {i for k, n in e.items() if n == 1 for i in k}; return np.array([uv[l.index] for l in m.loops if l.vertex_index in v])
a, b = borde(viejo), borde(nuevo); corre = {}
for manga, (x0, x1) in FRANJAS.items():
    for lado, x in ((0, x0), (1, x1)):
        q = np.abs(b[:, 0] - x) < 6; y, i = np.unique(b[q, 1].round(2), return_index=True)
        corre[manga, lado] = (y, (a[q, 0] - b[q, 0])[i], (a[q, 0] - x)[i])  # contra la franja nueva y contra la línea de Figma

for nombre, cajas in CAJAS.items():
    im = Image.open(f'{entrada}/{nombre}.png').convert('RGBA'); W, H = im.size; o = np.asarray(im).astype(float); o[..., :3] *= o[..., 3:] / 255
    for (manga, (x0, x1)), (cx, cw) in zip(FRANJAS.items(), cajas):
        u = cx + (np.arange(W) + .5) / W * cw; r = np.empty_like(o)
        for j in range(H):
            v = Y + (j + .5) / H * ALTO; l, d = (np.interp(v, *corre[manga, k][::2]) for k in (0, 1)); f = u.copy()
            if l < 0: f[u < x0 + l / 2] -= l
            if d > 0: f[u > x1 + d / 2] -= d
            s = (f - cx) / cw * W - .5
            for c in range(4): r[j, :, c] = np.interp(s, np.arange(W), o[j, :, c], 0, 0)
        al = r[..., 3:]; r[..., :3] = np.where(al > 0, r[..., :3] * 255 / np.maximum(al, 1e-6), 0)
        Image.fromarray(np.clip(r, 0, 255).round().astype(np.uint8), 'RGBA').save(f'{salida}/manga-{nombre}-{manga}.png', optimize=True)

d = open(glb, 'rb').read(); n = struct.unpack('<I', d[12:16])[0]; j = json.loads(d[20:20 + n]); b0 = 28 + n; d = bytearray(d)
nodo = next(x for x in j['nodes'] if x.get('extras', {}).get('rol') == 'sleeves')
for p in j['meshes'][nodo['mesh']]['primitives']:
    acc = j['accessors'][p['attributes']['TEXCOORD_0']]; i = b0 + j['bufferViews'][acc['bufferView']].get('byteOffset', 0) + acc.get('byteOffset', 0)
    uv = np.frombuffer(bytes(d[i:i + 8 * acc['count']]), 'f').reshape(-1, 2).copy() * 2048; antes = uv.copy()
    alto = suave((uv[:, 1] - 1510) / 50) * suave((1793 - uv[:, 1]) / 50)
    for manga, (x0, x1) in FRANJAS.items():
        mia = np.abs(uv[:, 0] - (x0 + x1) / 2) < 60
        for lado, x, s in ((0, x0, -1), (1, x1, 1)):
            y, dif, _ = corre[manga, lado]; k = np.interp(uv[:, 1], y, dif)
            uv[:, 0] += np.where(mia & (k * s < 0), k * alto * suave(1 - np.abs(antes[:, 0] - x) / 45), 0)
    print('franja: corrida hasta', np.abs(uv - antes).max().round(2), 'px'); d[i:i + 8 * acc['count']] = (uv / 2048).astype('f').tobytes()
open(glb, 'wb').write(d)
