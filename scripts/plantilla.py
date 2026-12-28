"""Genera la plantilla UV (SVG y PNG 4096) desde models/camiseta.glb.

    python scripts/plantilla.py        (requiere: pip install numpy pillow)

Las costuras que se unen llevan la misma letra y color; las muescas (1, 2, 3) marcan los puntos que coinciden.
"""
import json, struct
from collections import defaultdict
import numpy as np
from PIL import Image, ImageDraw, ImageFont

N = 4096
COL = ['#ff5a4f', '#2f9bff', '#26b35a', '#d58a00', '#b05cff', '#00a7a7', '#e0459b', '#7a8a00', '#5a6cff', '#c2562a']

def leer(ruta='models/camiseta.glb'):
    b = open(ruta, 'rb').read(); n = struct.unpack('<I', b[12:16])[0]; j = json.loads(b[20:20 + n]); B = b[28 + n:]
    def acc(i):
        a = j['accessors'][i]; v = j['bufferViews'][a['bufferView']]
        c = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3}[a['type']]; t = {5126: '<f4', 5123: '<u2', 5125: '<u4'}[a['componentType']]
        return np.frombuffer(B, t, a['count'] * c, v.get('byteOffset', 0) + a.get('byteOffset', 0)).reshape(-1, c)
    p = max((p for m in j['meshes'] for p in m['primitives'] if 'TEXCOORD_0' in p['attributes']), key=lambda p: j['accessors'][p['indices']]['count'])
    return acc(p['attributes']['POSITION']), acc(p['attributes']['TEXCOORD_0']), acc(p['indices']).reshape(-1, 3).astype(int)

def islas(P, U, T):
    par = list(range(len(P)))
    def f(x):
        while par[x] != x: par[x] = par[par[x]]; x = par[x]
        return x
    uvk = {}
    for i, k in enumerate(map(tuple, np.round(np.c_[P, U], 5))):  # une duplicados por normal
        if k in uvk: par[f(i)] = f(uvk[k])
        else: uvk[k] = i
    canon = np.array([uvk[tuple(k)] for k in np.round(np.c_[P, U], 5)])
    for a, b, c in T: par[f(a)] = f(b); par[f(b)] = f(c)
    return canon, np.array([f(i) for i in range(len(P))])

def nombre(c, tris):
    if tris < 400: return 'Tapeta'
    if tris < 2000 and abs(c[0]) > 0.5: return 'Puño'
    if c[1] > 0.7: return 'Cuello'
    if abs(c[0]) > 0.3: return 'Manga izquierda' if c[0] > 0 else 'Manga derecha'
    return 'Frente' if c[2] > 0 else 'Espalda'

def piezas():
    P, U, T = leer(); canon, isl = islas(P, U, T); T = canon[T]
    pk = [tuple(x) for x in np.round(P, 4)]
    nombres = {}
    for i in np.unique(isl):
        m = isl[T[:, 0]] == i
        nombres[i] = nombre(P[T[m]].reshape(-1, 3).mean(0), m.sum())
    cnt = defaultdict(int)
    for t in T:
        for a, b in ((t[0], t[1]), (t[1], t[2]), (t[2], t[0])): cnt[(min(a, b), max(a, b))] += 1
    borde = [e for e, n in cnt.items() if n == 1]
    ady = defaultdict(list)
    for a, b in borde: ady[a].append(b); ady[b].append(a)
    loops, libres = [], {tuple(sorted(e)) for e in borde}
    while libres:  # recorre aristas, no vértices: un contorno puede tocarse a sí mismo
        l = list(next(iter(libres))); libres.discard(tuple(sorted(l)))
        while l[-1] != l[0]:
            sig = [x for x in ady[l[-1]] if tuple(sorted((l[-1], x))) in libres]
            if not sig: break
            libres.discard(tuple(sorted((l[-1], sig[0])))); l.append(sig[0])
        if l[-1] == l[0]: l.pop()
        if len(l) > 8: loops.append(l)
    return P, U, T, isl, nombres, borde, loops, pk

def main():
    P, U, T, isl, nombres, borde, loops, pk = piezas()
    ek = lambda a, b: tuple(sorted((pk[a], pk[b])))
    lados = defaultdict(list)
    for a, b in borde: lados[ek(a, b)].append((a, b))
    # tramos contiguos de cada contorno que se cosen contra la misma pieza
    tramos = []
    for l in loops:
        es = list(zip(l, l[1:] + l[:1])); quien = []
        for a, b in es:
            otros = [isl[x] for x, y in lados[ek(a, b)] if {x, y} != {a, b}]
            quien.append(otros[0] if otros else None)
        ini = next((i for i in range(len(es)) if quien[i] != quien[i - 1]), 0)
        es, quien = es[ini:] + es[:ini], quien[ini:] + quien[:ini]
        for e, q in zip(es, quien):
            if tramos and tramos[-1]['l'] is l and tramos[-1]['q'] == q: tramos[-1]['e'].append(e)
            else: tramos.append(dict(l=l, q=q, e=[e], i=isl[e[0]]))
    letra, usado, costuras = 0, {}, []
    for t in tramos:
        if t['q'] is None: continue
        ks = [ek(*e) for e in t['e']]; largo = [np.linalg.norm(P[a] - P[b]) for a, b in t['e']]
        if sum(largo) < 0.08: continue
        id_ = next((usado[k] for k in ks if k in usado), None)
        if id_ is None:
            id_ = letra; letra += 1; ac = np.cumsum(largo) / sum(largo)
            mu = {ks[int(np.searchsorted(ac, f))]: n for n, f in ((1, .25), (2, .5), (3, .75))} if t['q'] != t['i'] else {}
            costuras.append(dict(muescas=mu))
            for k in ks: usado[k] = id_
        t['id'] = id_
    uv = lambda i: (float(U[i][0]) * N, float(U[i][1]) * N)
    svg = [f'<svg xmlns="http://www.w3.org/2000/svg" width="{N}" height="{N}" viewBox="0 0 {N} {N}" font-family="Geist, Arial, sans-serif">', '<g id="piezas" fill="#fff" fill-opacity=".08" stroke="#888" stroke-width="3">']
    im = Image.new('RGBA', (N, N), (0, 0, 0, 0)); d = ImageDraw.Draw(im)
    font = lambda s: ImageFont.truetype(FUENTE, s) if FUENTE else ImageFont.load_default(s)
    for l in loops:
        pts = [uv(i) for i in l]; svg.append('<polygon points="' + ' '.join(f'{x:.1f},{y:.1f}' for x, y in pts) + '"/>')
        d.polygon(pts, fill=(255, 255, 255, 20)); d.line(pts + pts[:1], fill='#888', width=4)
    svg += ['</g>', '<g id="costuras" fill="none" stroke-width="10">']; rot = []
    for t in tramos:
        if 'id' not in t: continue
        c = COL[t['id'] % len(COL)]; pts = [uv(t['e'][0][0])] + [uv(b) for _, b in t['e']]
        svg.append(f'<polyline stroke="{c}" points="' + ' '.join(f'{x:.1f},{y:.1f}' for x, y in pts) + '"/>'); d.line(pts, fill=c, width=10)
        cen = np.mean([uv(i) for i in t['l']], 0)
        def marca(a, b, txt, s):
            m = (np.array(uv(a)) + uv(b)) / 2; v = np.array(uv(b)) - uv(a); n = np.array([-v[1], v[0]]) / (np.linalg.norm(v) or 1)
            if np.dot(cen - m, n) < 0: n = -n
            if nombres[t['i']] == 'Cuello': n = np.array([0, np.sign(cen[1] - m[1]) or 1])
            q = m + n * 28
            svg.append(f'<path stroke="{c}" d="M{m[0]:.1f} {m[1]:.1f}L{q[0]:.1f} {q[1]:.1f}"/>'); d.line([tuple(m), tuple(q)], fill=c, width=10)
            rot.append((*(m + n * (28 + s * .8)), txt, c, s))
        a, b = t['e'][len(t['e']) // 2]; chico = nombres[t['i']] in ('Cuello', 'Tapeta')
        for e in t['e']:
            n_ = costuras[t['id']]['muescas'].get(ek(*e))
            if n_: marca(*e, f'{chr(65 + t["id"])}{n_}', 30 if chico else 46)
        if not costuras[t['id']]['muescas']: marca(a, b, chr(65 + t['id']), 46)
    svg += ['</g>', '<g id="textos" text-anchor="middle" dominant-baseline="central">']
    for i, n in nombres.items():
        if n in ('Tapeta', 'Puño'): continue
        q = U[np.unique(T[isl[T[:, 0]] == i])] * N; lo, hi = q.min(0), q.max(0)
        x, y, s = (lo[0] + hi[0]) / 2, (lo[1] + hi[1]) / 2, 40 if n == 'Cuello' else 84
        if s == 84: y = lo[1] + (hi[1] - lo[1]) * .62
        if n == 'Cuello': y = lo[1] + 26
        rot.append((x, y, n, '#888', s))
    for x, y, txt, c, s in rot:
        svg.append(f'<text x="{x:.0f}" y="{y:.0f}" fill="{c}" font-size="{s}">{txt}</text>'); d.text((x, y), txt, fill=c, font=font(s), anchor='mm')
    svg += ['</g></svg>']
    open('plantilla/plantilla-uv.svg', 'w').write('\n'.join(svg)); im.save('plantilla/plantilla-uv.png', optimize=True)
    print(len(loops), 'piezas;', letra, 'costuras;', sorted(nombres.values()))

import os
FUENTE = os.environ.get('FUENTE')
if __name__ == '__main__': main()
