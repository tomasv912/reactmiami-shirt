"""Convierte el .blend en models/camiseta.glb.

    python scripts/exportar.py Miami-Shirt.blend models/camiseta.glb      (requiere: pip install bpy)

El GLB lleva la camiseta con sus materiales, una malla liviana ("proxy") para simular la tela
y las luces de la escena (glTF no soporta luces Area, van como datos).
Del rig usa los pesos: 'raiz' queda sujeta y cada hueso más abajo en la cadena cae más suelto.
"""
import bpy, json, math, sys
from mathutils import Matrix

src, dst = sys.argv[1:3]
bpy.ops.wm.open_mainfile(filepath=src, use_scripts=False)
scene = bpy.context.scene
C = Matrix.Rotation(-math.pi / 2, 4, 'X')  # Z arriba -> Y arriba

rig = next(o for o in bpy.data.objects if o.type == 'ARMATURE')
shirt = max((o for o in bpy.data.objects if o.type == 'MESH' and any(m.type == 'ARMATURE' for m in o.modifiers)),
            key=lambda o: len(o.data.vertices))
depth = {b.name: len(b.parent_recursive) for b in rig.data.bones}
deepest = max(depth.values()) or 1

lights = []
for o in scene.objects:
    if o.type != 'LIGHT' or o.hide_render: continue
    p, q, _ = (C @ o.matrix_world).decompose()
    l = o.data
    lights.append(dict(type=l.type, energy=l.energy, color=list(l.color), pos=list(p), quat=[q.x, q.y, q.z, q.w],
                       w=getattr(l, 'size', 0), h=l.size_y if l.type == 'AREA' and l.shape in ('RECTANGLE', 'ELLIPSE') else getattr(l, 'size', 0),
                       angle=getattr(l, 'spot_size', 0), blend=getattr(l, 'spot_blend', 0)))
missing = [i.filepath for i in bpy.data.images if i.source == 'FILE' and not i.packed_file and not i.has_data]

# Malla final: modificadores aplicados, pesos conservados
bpy.context.view_layer.objects.active = shirt
bpy.ops.object.select_all(action='DESELECT'); shirt.select_set(True)
if shirt.data.users > 1: shirt.data = shirt.data.copy()
for m in list(shirt.modifiers):
    if m.type == 'ARMATURE': shirt.modifiers.remove(m)
    else: bpy.ops.object.modifier_apply(modifier=m.name)
world = shirt.matrix_world.copy(); shirt.parent = None; shirt.matrix_world = world
bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)

# Oclusión ambiental por vértice
ao = shirt.data.color_attributes.new('ao_bake', 'FLOAT_COLOR', 'POINT')
shirt.data.color_attributes.active_color = ao
scene.render.engine = 'CYCLES'; scene.cycles.samples = 48
if scene.world: scene.world.light_settings.distance = 0.6
bpy.ops.object.bake(type='AO', target='VERTEX_COLORS')
values = [d.color[0] for d in ao.data]
shirt.data.color_attributes.remove(ao)
shirt.data.attributes.new('_ao', 'FLOAT', 'POINT').data.foreach_set('value', values)

# Proxy de simulación
proxy = shirt.copy(); proxy.data = shirt.data.copy(); proxy.name = 'proxy'; scene.collection.objects.link(proxy)
bpy.context.view_layer.objects.active = proxy
shirt.select_set(False); proxy.select_set(True)
d = proxy.modifiers.new('d', 'DECIMATE'); d.ratio = 2600 / sum(len(p.vertices) - 2 for p in proxy.data.polygons); d.use_collapse_triangulate = True
bpy.ops.object.modifier_apply(modifier='d')
me = proxy.data
me.materials.clear()
while me.uv_layers: me.uv_layers.remove(me.uv_layers[0])
me.attributes.remove(me.attributes['_ao'])
if 'custom_normal' in me.attributes: me.attributes.remove(me.attributes['custom_normal'])
me.polygons.foreach_set('use_smooth', [True] * len(me.polygons))
for e in me.edges: e.use_edge_sharp = False
names = [g.name for g in proxy.vertex_groups]
loose, sleeve = [], []
for v in me.vertices:
    g = [(names[x.group], x.weight) for x in v.groups if names[x.group] in depth]
    t = sum(w for _, w in g) or 1
    loose.append(sum(w * depth[n] for n, w in g) / t / deepest)
    sleeve.append(sum(w for n, w in g if n.lower().startswith('manga')) / t)
me.attributes.new('_loose', 'FLOAT', 'POINT').data.foreach_set('value', loose)
me.attributes.new('_sleeve', 'FLOAT', 'POINT').data.foreach_set('value', sleeve)
for o in (shirt, proxy): o.vertex_groups.clear()
shirt.name = 'camiseta'
proxy['escena'] = json.dumps(dict(luces=lights))

shirt.select_set(True); proxy.select_set(True)
bpy.ops.export_scene.gltf(filepath=dst, export_format='GLB', use_selection=True, export_attributes=True, export_extras=True,
                          export_skins=False, export_animations=False, export_yup=True)
print('OK', len(shirt.data.vertices), 'vértices;', len(me.vertices), 'partículas;', len(lights), 'luces; ao medio', round(sum(values) / len(values), 2))
if missing: print('FALTAN (no empaquetados):', *missing, sep='\n  ')
