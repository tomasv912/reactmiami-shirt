"""Pasa a models/camiseta.glb el UV de una pieza que se corrigió en otro .blend (la malla tiene que ser la misma).

    python scripts/uv.py Miami-Shirt.blend Miami-Shirtv3.blend Sleeves models/camiseta.glb      (requiere: pip install bpy)

El primer .blend es el que generó el GLB. Cada vértice se reconoce por el UV que tenía.
"""
import bpy, json, struct, sys
import numpy as np

viejo, nuevo, pieza, glb = sys.argv[1:5]
def leer(archivo):
    bpy.ops.wm.open_mainfile(filepath=archivo, use_scripts=False)
    o = bpy.data.objects[pieza]
    for m in o.modifiers:
        if m.type == 'ARMATURE': m.show_viewport = False
        if m.type == 'SUBSURF': m.levels = min(m.levels, 1)
    me = o.evaluated_get(bpy.context.evaluated_depsgraph_get()).to_mesh(); uv = np.zeros(2 * len(me.loops), 'f'); me.uv_layers.active.data.foreach_get('uv', uv)
    uv = uv.reshape(-1, 2); uv[:, 1] = 1 - uv[:, 1]; return uv
a, b = leer(viejo), leer(nuevo); assert a.shape == b.shape, 'La malla no es la misma'

d = open(glb, 'rb').read(); n = struct.unpack('<I', d[12:16])[0]; j = json.loads(d[20:20 + n]); bin_ = bytearray(d[28 + n:])
nodo = next(x for x in j['nodes'] if x.get('extras', {}).get('rol') == pieza.lower())
for p in j['meshes'][nodo['mesh']]['primitives']:
    acc = j['accessors'][p['attributes']['TEXCOORD_0']]; v = j['bufferViews'][acc['bufferView']]
    assert acc['componentType'] == 5126 and not v.get('byteStride')
    i = v.get('byteOffset', 0) + acc.get('byteOffset', 0); uv = np.frombuffer(bin_, 'f', 2 * acc['count'], i).reshape(-1, 2)
    k = np.array([((a - q) ** 2).sum(1).argmin() for q in uv]); print(pieza, len(uv), 'vértices; peor coincidencia', np.abs(a[k] - uv).max() * 4096, 'px; corridos hasta', np.abs(b[k] - uv).max() * 4096, 'px')
    assert np.abs(a[k] - uv).max() * 4096 < .5, 'El GLB no salió de ese .blend, o ya está corregido'
    bin_[i:i + uv.nbytes] = b[k].astype('f').tobytes()
    for c in ('min', 'max'): acc.pop(c, None)
t = json.dumps(j, separators=(',', ':'), ensure_ascii=False).encode(); t += b' ' * (-len(t) % 4)
open(glb, 'wb').write(struct.pack('<4sII', b'glTF', 2, 28 + len(t) + len(bin_)) + struct.pack('<I4s', len(t), b'JSON') + t + struct.pack('<I4s', len(bin_), b'BIN\0') + bin_)
