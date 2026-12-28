"""Convierte cada escudo en un bordado: color con hilos y relieve.

    python scripts/bordado.py disenos/miami

De <escudo-*.png> salen <...-bordado.webp> (color, con la sombra de apoyo en el alfa) y <...-relieve.webp>
(inclinación de la superficie en R y G, altura en B). Las formas angostas van en puntada satén, cruzadas a su trazo;
las grandes, en relleno con la dirección que le toca a cada color.
"""
import glob, sys
from multiprocessing import Pool
import numpy as np
from PIL import Image
from scipy import ndimage as nd

N, M = 1024, 48            # lado de la imagen y margen alrededor del escudo
HILO, PUNTADA = 11.0, 84.0  # grosor del hilo y largo de la puntada, en píxeles (el escudo mide unos 5,5 cm)
yy, xx = np.mgrid[:N, :N].astype(np.float32)

def bordar(ruta):
    im = Image.open(ruta).convert('RGBA').resize((N - 2 * M,) * 2, Image.LANCZOS)
    a = np.zeros((N, N, 4), np.float32); a[M:-M, M:-M] = np.asarray(im); rgb = a[..., :3]
    c = (N - 1) / 2; r = np.hypot(xx - c, yy - c); R = (N - 2 * M) / 2 - 1; disco = r < R
    # Colores planos del escudo: cada píxel va al más cercano
    muestras = rgb[disco][::37]; paleta = []
    for _ in range(4):
        d = np.min([np.linalg.norm(muestras - p, axis=1) for p in paleta], axis=0) if paleta else None
        if d is not None and np.mean(d > 60) < 0.01: break
        cand = muestras if d is None else muestras[d > 60]
        q, n = np.unique((cand // 12).astype(int), axis=0, return_counts=True); m = q[n.argmax()]
        paleta.append(np.median(cand[(cand // 12 == m).all(1)], axis=0))
    paleta = np.maximum(np.array(paleta), 20); zona = np.argmin(((rgb[:, :, None] - paleta) ** 2).sum(3), axis=2); zona[~disco] = -1
    altura = np.zeros((N, N), np.float32); luz = np.ones((N, N), np.float32); borde = R - r
    for k in range(len(paleta)):
        m = zona == k
        dist = nd.distance_transform_edt(m)
        gordo = nd.distance_transform_edt(dist <= 17) <= 21 # lo que queda al pasarle un pincel de ese radio: las formas grandes
        s = nd.gaussian_filter(dist, 3.5); gy, gx = np.gradient(s)
        # orientación del trazo sin signo (tensor de estructura), para que no salte de un lado al otro
        jx, jy, jc = [nd.gaussian_filter(v, 5) for v in (gx * gx - gy * gy, 2 * gx * gy, gx * gx + gy * gy)]
        saten = np.arctan2(jy, jx) / 2
        fijo = np.deg2rad([28, -52, 80, -12][k])
        raso = m & ~gordo
        for sel, ang in ((raso, np.round(saten / np.deg2rad(15)) * np.deg2rad(15)), (m & ~raso, fijo)):
            ca, sa = np.cos(ang), np.sin(ang); largo, cruz = (xx - c) * ca + (yy - c) * sa, -(xx - c) * sa + (yy - c) * ca
            fila = np.floor(cruz / HILO); f = cruz / HILO - fila - .5
            azar = np.modf(np.abs(np.sin(fila * 12.9898 + k * 78.2)) * 43758.5)[0]
            perfil = np.sqrt(np.clip(1 - (f * 1.9) ** 2, 0, 1))
            if sel is raso: h = perfil * 4; fin = 1
            else: # relleno: las puntadas se hunden en los extremos, corridas de fila en fila
                t = np.modf(np.abs(largo / PUNTADA + (fila % 4) * .25 + azar * .08 + 50))[0]; fin = np.clip(np.minimum(t, 1 - t) * PUNTADA / 4.5, 0, 1) ** .5
                h = perfil * 3.8 * (.35 + .65 * fin)
            bulto = np.minimum(dist, 11) / 11 # cada zona se abomba y cae en su contorno
            h = h + 4 * np.sqrt(np.clip(1 - (1 - bulto) ** 2, 0, 1))
            altura = np.where(sel, h, altura)
            luz = np.where(sel, (.62 + .38 * perfil) * (.86 + .14 * fin) * (.955 + .09 * azar) * (.72 + .28 * np.clip(dist / 5, 0, 1)), luz)
    # Remate: un cordón de puntadas radiales alrededor de todo
    B = 30; aro = disco & (borde < B); vueltas = round(2 * np.pi * R / HILO); f = np.modf(np.arctan2(yy - c, xx - c) / (2 * np.pi) * vueltas + vueltas + borde * .012)[0] - .5
    perfil = np.sqrt(np.clip(1 - (f * 1.9) ** 2, 0, 1)); lomo = np.sqrt(np.clip(1 - ((borde - B / 2) / (B / 2)) ** 2, 0, 1))
    altura = np.where(aro, perfil * 4 + lomo * 13, altura); luz = np.where(aro, (.62 + .38 * perfil) * (.6 + .4 * lomo ** .6), luz)
    tinta = paleta[np.clip(zona, 0, None)]
    anillo = disco & (np.abs(borde - B / 2) < 4); tinta[aro | ~disco] = np.median(rgb[anillo], axis=0)
    altura = nd.gaussian_filter(altura, .9); gy, gx = np.gradient(altura)
    n = np.dstack([-gx, gy]) / 2.2 # x hacia la derecha, y hacia arriba
    color = np.clip(nd.gaussian_filter(tinta, (1.1, 1.1, 0)) * luz[..., None], 0, 255)
    alfa = np.clip(borde + .5, 0, 1); sombra = np.clip(1 - np.maximum(-borde, 0) / 26, 0, 1) ** 2 * .5
    total = alfa + sombra * (1 - alfa); color *= (alfa / np.maximum(total, 1e-3))[..., None]
    salida = ruta[:-4]
    Image.fromarray(np.dstack([color, total * 255]).round().astype(np.uint8), 'RGBA').save(salida + '-bordado.webp', quality=90, method=6, exact=True)
    rel = np.dstack([np.clip(n * .5 + .5, 0, 1) * 255, alfa * 255]); rel[~disco] = [127.5, 127.5, 0]
    Image.fromarray(rel.round().astype(np.uint8)).save(salida + '-relieve.webp', quality=88, method=6)
    print(salida, len(paleta), 'colores')

if __name__ == '__main__':
    with Pool(3) as p: p.map(bordar, sorted(glob.glob(sys.argv[1] + '/escudo-*.png')))
