"""Saca de otro .blend solo los vivos (los tubitos), para usarlos sobre la misma camiseta.

    python scripts/vivos.py Miami-Shirtv2.blend Relieve models/camiseta.glb models/vivos-2.glb      (requiere: pip install bpy)

Si los vivos son de un solo color y un logo puede caer encima de su lugar en la plantilla, se agrega un tramo
libre, en píxeles del frame de 2048: su UV va y vuelve en ese alto y el color sale siempre de ahí.

    python scripts/vivos.py Miami-Shirtv3.blend Relieve_Lineas models/camiseta.glb models/vivos-3.glb 1745 1965

La camiseta del .blend tiene que ser la misma que la de camiseta.glb: todo lo demás se reutiliza.
El nombre del archivo es el que se pone en `vivos`, en src/disenos.js.
"""
import bpy, json, os, struct, sys
import numpy as np
from mathutils import Vector
from mathutils.kdtree import KDTree

src, nombre, camiseta, dst = sys.argv[1:5]
b = open(camiseta, 'rb').read(); n = struct.unpack('<I', b[12:16])[0]; j = json.loads(b[20:20 + n]); B = b[28 + n:]
def acc(i, k):
    a = j['accessors'][i]; v = j['bufferViews'][a['bufferView']]
    return np.frombuffer(B, '<f4', a['count'] * k, v.get('byteOffset', 0) + a.get('byteOffset', 0)).reshape(-1, k)
tela = next(o for o in j['nodes'] if o['name'] == 'camiseta')
partes = [(acc(p['attributes']['POSITION'], 3), acc(p['attributes']['_AO'], 1)[:, 0]) for p in j['meshes'][tela['mesh']]['primitives']]
P, AO = (np.concatenate(x) for x in zip(*partes))
arbol = KDTree(len(P))
for i, p in enumerate(P): arbol.insert(p, i)
arbol.balance()

bpy.ops.wm.open_mainfile(filepath=src, use_scripts=False)
o = bpy.data.objects[nombre]; o.hide_set(False); bpy.ops.object.select_all(action='DESELECT'); o.select_set(True); bpy.context.view_layer.objects.active = o
for m in list(o.modifiers):
    if m.type == 'ARMATURE': o.modifiers.remove(m)
    else: bpy.ops.object.modifier_apply(modifier=m.name)
mundo = o.matrix_world.copy(); o.parent = None; o.matrix_world = mundo
bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
# Oclusión: la del punto de tela más cercano, igual que en exportar.py
cerca = [arbol.find_n(Vector((v.co.x, v.co.z, -v.co.y)), 6) for v in o.data.vertices]
o.data.attributes.new('_ao', 'FLOAT', 'POINT').data.foreach_set('value', [max(float(AO[i]) for _, i, _ in c) for c in cerca])
print('distancia a la tela, máxima:', round(max(c[0][2] for c in cerca), 4))
if len(sys.argv) > 6:
    a, b = (1 - float(v) / 2048 for v in sys.argv[5:7]); capa = o.data.uv_layers.active.data
    uv = np.empty(len(capa) * 2); capa.foreach_get('uv', uv); largo = a - b
    uv[1::2] = a - np.abs((a - uv[1::2] + largo) % (2 * largo) - largo) # va y vuelve por el tramo: la trama conserva su escala
    capa.foreach_set('uv', uv)
o.vertex_groups.clear()
o['materiales'] = ','.join(m.name for m in o.data.materials); o['rol'] = os.path.splitext(os.path.basename(dst))[0]
bpy.ops.export_scene.gltf(filepath=dst, export_format='GLB', use_selection=True, export_attributes=True, export_extras=True,
                          export_skins=False, export_materials='PLACEHOLDER', export_animations=False, export_yup=True)
print('OK', len(o.data.vertices), 'vértices')
