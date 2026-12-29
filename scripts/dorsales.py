"""Pasa los dorsales de Figma a trazos para dibujar cualquier nombre y número.

    python scripts/dorsales.py v1.svg v2.svg v3.svg src/dorsales.js

Cada SVG es una sección "Dorsales for Version 1" (v1, v2, v3) exportada tal cual. Solo se usan las formas: los
colores de cada base están en src/disenos.js. Los avances son el ancho de cada caja de texto en Figma.
"""
import json, re, sys
import xml.etree.ElementTree as ET

*svgs, salida = sys.argv[1:]
LETRAS = 'abcdefghijklmnñopqrstuvwxyz'
# x de la caja y avance: primero los números 0-9, después las letras
CAJAS = [
    ([80, 393, 611, 869, 1127, 85, 351, 629, 871, 1125], [152, 91, 106, 106, 134, 104, 128, 105, 143, 128],
     [106, 180, 251, 338, 416, 484, 551, 642, 717, 775, 852, 923, 990, 1080, 106, 181, 285, 357, 461, 533, 600, 668, 744, 818, 907, 977, 1048],
     [34, 31, 47, 38, 28, 27, 51, 35, 18, 37, 31, 27, 50, 35, 35, 64, 32, 64, 32, 27, 28, 36, 34, 49, 30, 31, 26]),
    ([80, 393, 611, 869, 1127, 85, 351, 629, 871, 1125], [238, 92, 211, 208, 224, 214, 202, 209, 206, 202],
     [106, 171, 244, 309, 382, 449, 503, 572, 642, 683, 726, 797, 838, 934, 106, 176, 248, 320, 392, 448, 504, 557, 625, 697, 794, 862, 934],
     [45, 53, 45, 53, 47, 34, 49, 50, 21, 23, 51, 21, 76, 50, 50, 52, 52, 52, 36, 36, 33, 48, 52, 77, 48, 52, 43]),
    (None, None, # dibujados a mano en Figma: sin caja de texto
     [106, 191, 271, 351, 433, 513, 591, 671, 765, 846, 936, 1019, 1099, 1189, 127, 191, 271, 351, 431, 511, 591, 671, 751, 836, 1019, 1101, 1193],
     [45, 40, 40, 40, 37, 37, 40, 40, 18, 40, 43, 40, 50, 44, 44, 40, 40, 40, 40, 40, 40, 40, 45, 60, 40, 46, 37]),
]
NS, HREF = '{http://www.w3.org/2000/svg}', '{http://www.w3.org/1999/xlink}href'
EJES = {'M': 'xy', 'L': 'xy', 'H': 'x', 'V': 'y', 'C': 'xyxyxy', 'Q': 'xyxy', 'Z': ''}

def partes(d):
    for c, n in re.findall(r'([MLHVCQZ])([^MLHVCQZ]*)', d):
        assert c in EJES, c
        yield c, [float(v) for v in re.findall(r'-?\d*\.?\d+(?:e-?\d+)?', n)]
def mover(d, dx, dy):
    f = lambda v: f'{round(v, 2):g}'
    return ''.join(c + ' '.join(f(v - (dx if EJES[c][i % len(EJES[c])] == 'x' else dy)) for i, v in enumerate(n)) for c, n in partes(d))
def caja(d):
    x, y = [], []
    for c, n in partes(d):
        for i, v in enumerate(n): (x if EJES[c][i % len(EJES[c])] == 'x' else y).append(v)
    return min(x), min(y), max(x), max(y)

estilos = []
for svg, (nx, na, lx, la) in zip(svgs, CAJAS):
    raiz = ET.parse(svg).getroot(); defs = {p.get('id'): p.get('d') for p in raiz.iter(NS + 'path') if p.get('id')}
    seccion = next(g for g in raiz.iter(NS + 'g') if (g.get('id') or '').startswith('Dorsales for'))
    formas, simbolos = {}, []
    for g in seccion:
        k = re.sub(r'_\d+$', '', g.get('id') or '')
        if k not in ('Union', 'Subtract') and not k.isascii(): k = 'ñ' # Figma la exporta mal codificada
        nodo = g if g.tag != NS + 'g' else next((h for h in g if h.tag in (NS + 'path', NS + 'use')), None)
        if nodo is None or nodo.get('fill') in (None, '#1E1E1E'): continue
        d = nodo.get('d') or defs.get((nodo.get(HREF) or '#')[1:])
        if k == 'Union': simbolos.append(''.join(h.get('d') for h in g.iter(NS + 'path')))
        elif k == 'Subtract': formas.setdefault('Subtract', []).append(d)
        elif len(k) == 1: formas[k] = d
    base = {f: max(caja(formas[c])[3] for c in cs) for f, cs in ((0, 'lhim'), (1, 'xz'))} # línea de apoyo de cada fila
    letras = {}
    for i, c in enumerate(LETRAS):
        if c in formas: letras[c] = {'a': la[i], 'd': mover(formas[c], 40 + lx[i], base[i > 13])}
    numeros = {}
    if nx:
        for i in range(10):
            d = formas[str(i)]; x0, y0, x1, y1 = caja(d); pie = max(caja(formas[str(k)])[3] for k in ((1, 2) if i < 5 else (7,)))
            s = next(s for s in simbolos if x0 - 8 < sum(caja(s)[::2]) / 2 < x1 + 8 and y0 < sum(caja(s)[1::2]) / 2 < y1)
            numeros[i] = {'a': na[i], 'd': mover(d, 40 + nx[i], pie), 's': mover(s, 40 + nx[i], pie)}
    else:
        b = caja(formas['b']); aire = 4 * (40 - (b[2] - b[0])) # el espacio de la tipografía de las letras, a su escala
        orden = sorted(formas['Subtract'], key=lambda d: (caja(d)[1] > 200, caja(d)[0]))
        for i, d in enumerate(orden):
            x0, _, x1, y1 = caja(d); numeros[i] = {'a': round(x1 - x0 + aire, 1), 'd': mover(d, x0 - aire / 2, y1)}
        letras['ñ'] = {'a': 44, 'd': letras['n']['d'] + 'M11 -63V-69L15 -73H20L25 -68H28V-73H34V-67L30 -63H25L20 -68H17V-63Z'} # la fuente no la trae
    assert set(letras) == set(LETRAS) and len(numeros) == 10
    alto = lambda t, c: round(-caja(t[c]['d'])[1], 1)
    estilos.append({'letra': alto(letras, 'l'), 'numero': alto(numeros, 1), 'letras': letras, 'numeros': numeros})
    print(svg, len(letras), 'letras', len(numeros), 'números', estilos[-1]['letra'], estilos[-1]['numero'])
open(salida, 'w').write('// Generado con scripts/dorsales.py. a: avance, d: trazo desde la línea de apoyo, s: símbolo\nexport const DORSALES = ' + json.dumps(estilos, ensure_ascii=False, separators=(',', ':')) + '\n')
