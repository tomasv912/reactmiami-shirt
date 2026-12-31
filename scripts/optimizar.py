"""Deja livianos los modelos y las imágenes que baja la página. Es el último paso: correrlo cada vez que cambie algo.

    python scripts/optimizar.py            (requiere numpy y Pillow 11.3 o más nuevo)

- models/*.glb    -> models/*.bin   mismas mallas, con los números redondeados (posición: menos de 0,001 cm) y comprimidas. Las lee src/modelo.js.
- PNG y JPG       -> .webp sin pérdida; las texturas de relieve suave, .avif de alta calidad.
- base-* y cuello-* -> 2k/, la mitad de grandes: las que usan los celulares.
Los originales quedan al lado: la página no los usa, pero son la entrada de los demás scripts.
"""
import glob, gzip, json, os, struct
from multiprocessing import Pool
import numpy as np
from PIL import Image

AVIF = {'arrugas-normal', 'raso-arrugas-normal', 'rib'}
TIPOS, LARGOS = {5126: '<f4', 5123: '<u2', 5125: '<u4', 5121: 'u1'}, {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3}
BITS = {'POSITION': 16, 'NORMAL': 11, '_AO': 10} # los UV y lo demás, 16; la puntada repite cientos de veces la imagen, 22

def planos(q): # diferencias entre vecinos, separadas por byte: así comprime mucho mejor. q: (cantidad, componentes)
    d = np.diff(q.astype(np.int64), axis=0, prepend=0); z = ((d << 1) ^ (d >> 63)).astype(np.uint32); n = max(1, (int(z.max()).bit_length() + 7) // 8)
    return n, b''.join(((z[:, c] >> 8 * k) & 255).astype(np.uint8).tobytes() for c in range(z.shape[1]) for k in range(n))

def modelo(ruta):
    b = open(ruta, 'rb').read(); n = struct.unpack('<I', b[12:16])[0]; j = json.loads(b[20:20 + n]); datos = b[28 + n:]
    def leer(i):
        a = j['accessors'][i]; v = j['bufferViews'][a['bufferView']]; assert 'byteStride' not in v
        return np.frombuffer(datos, TIPOS[a['componentType']], a['count'] * LARGOS[a['type']], v.get('byteOffset', 0) + a.get('byteOffset', 0)).reshape(a['count'], -1)
    nodos = [(x, p, i) for x in j['nodes'] if 'mesh' in x for i, p in enumerate(j['meshes'][x['mesh']]['primitives'])]
    assert not any(k in x for x, _, _ in nodos for k in ('translation', 'rotation', 'scale', 'matrix'))
    todas = np.concatenate([leer(p['attributes']['POSITION']) for _, p, _ in nodos]); rango = (todas.min(0), todas.max(0)) # uno solo por archivo: las costuras entre piezas siguen coincidiendo
    mallas, cuerpo = [], b''
    for x, p, i in nodos:
        extra = x.get('extras', {}); m = {'rol': extra.get('rol'), 'material': extra.get('materiales', '').split(',')[i], 'escena': extra.get('escena'), 'partes': []}
        idx = leer(p['indices'])[:, 0].astype(np.int64)
        orden = np.unique(idx, return_index=True); orden = orden[0][np.argsort(orden[1])]; lugar = np.zeros(idx.max() + 1, np.int64); lugar[orden] = np.arange(len(orden)) # vértices en el orden en que se usan
        for k, a in p['attributes'].items():
            if m['escena'] and k == 'NORMAL': continue # la malla de la simulación calcula las suyas
            v = leer(a)[orden].astype(np.float64); lo, hi = rango if k == 'POSITION' else (np.full(v.shape[1], v.min()), np.full(v.shape[1], v.max())) if k == 'NORMAL' else (v.min(0), v.max(0))
            tope = 2 ** (22 if hi[0] - lo[0] > 4 and k.startswith('TEX') else BITS.get(k, 16)) - 1; paso = np.where(hi > lo, (hi - lo) / tope, 1)
            nb, s = planos(np.round((v - lo) / paso).astype(np.int64)); cuerpo += s
            m['partes'].append([k, len(v), v.shape[1], nb, lo.tolist(), paso.tolist()])
        nb, s = planos(lugar[idx][:, None]); cuerpo += s; m['partes'].append(['index', len(idx), 1, nb])
        mallas.append(m)
    cab = json.dumps(mallas, separators=(',', ':')).encode(); salida = ruta[:-4] + '.bin'
    open(salida, 'wb').write(gzip.compress(struct.pack('<I', len(cab)) + cab + cuerpo, 9, mtime=0)); return ruta, salida

def imagen(ruta):
    base = os.path.splitext(ruta)[0]; im = Image.open(ruta); im = im.convert('RGBA' if 'A' in im.getbands() or 'transparency' in im.info else 'RGB')
    if os.path.basename(base) in AVIF: salida = base + '.avif'; im.save(salida, quality=90, subsampling='4:4:4', speed=3)
    else: salida = base + '.webp'; im.save(salida, lossless=True, quality=100, method=6)
    return ruta, salida

def mitad(ruta): # se achica con la transparencia premultiplicada, para que los bordes no se ensucien
    carpeta, nombre = os.path.split(ruta); os.makedirs(carpeta + '/2k', exist_ok=True); salida = f'{carpeta}/2k/{nombre}'
    im = Image.open(ruta); im = im.convert('RGBa').resize((2048, 2048), Image.LANCZOS).convert('RGBA') if 'A' in im.getbands() else im.convert('RGB').resize((2048, 2048), Image.LANCZOS)
    im.save(salida, quality=92, method=6); return ruta, salida

if __name__ == '__main__':
    with Pool(4) as p:
        r = p.map(modelo, sorted(glob.glob('models/*.glb'))) + p.map(imagen, sorted(glob.glob('disenos/*/*.png') + glob.glob('disenos/*/*.jpg')), 1) + p.map(mitad, sorted(glob.glob('disenos/*/base-*.webp') + glob.glob('disenos/*/cuello-*.webp')), 1)
    for a, b in r: print(f'{os.path.getsize(a) // 1024:6} KB -> {os.path.getsize(b) // 1024:5} KB  {b}')
    print('total', *(f'{sum(map(os.path.getsize, l)) / 1e6:.2f} MB' for l in zip(*r)))
