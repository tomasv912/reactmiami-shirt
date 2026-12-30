"""Convierte el .blend en models/camiseta.glb.

    python scripts/exportar.py Miami-Shirt.blend models/camiseta.glb      (requiere: pip install bpy)
    python scripts/exportar.py Miami-Fichiv1.blend models/fichi.glb Miami-Shirtv3.blend

El tercer archivo (opcional) es de dónde sale el UV de la franja de las mangas, `Sleeves`: la misma malla, con el UV derecho.

El GLB lleva la camiseta con sus materiales, una malla liviana ("proxy") para simular la tela
y las luces de la escena (glTF no soporta luces Area, van como datos).
Del rig usa los pesos: 'raiz' queda sujeta y cada hueso más abajo en la cadena cae más suelto.
"""
import bpy, bmesh, json, math, sys
from mathutils import Matrix
from mathutils.kdtree import KDTree

src, dst = sys.argv[1:3]
def uv_de(o): a = [0.0] * (2 * len(o.data.loops)); o.data.uv_layers.active.data.foreach_get('uv', a); return a
derecho = None
if len(sys.argv) > 3: bpy.ops.wm.open_mainfile(filepath=sys.argv[3], use_scripts=False); derecho = uv_de(bpy.data.objects['Sleeves'])
bpy.ops.wm.open_mainfile(filepath=src, use_scripts=False)
scene = bpy.context.scene
C = Matrix.Rotation(-math.pi / 2, 4, 'X')  # Z arriba -> Y arriba

if derecho:
    o = bpy.data.objects['Sleeves']; assert len(derecho) == 2 * len(o.data.loops), 'La franja no es la misma malla'
    o.data.uv_layers.active.data.foreach_set('uv', derecho)

rig = next(o for o in bpy.data.objects if o.type == 'ARMATURE')
# Solo lo visible: la malla más grande es la camiseta; el resto (parche, etc.) la acompaña con su propio material
sin_canto = None
meshes = [o for o in scene.objects if o.type == 'MESH' and not o.hide_get() and not o.hide_render and any(m.type == 'ARMATURE' for m in o.modifiers)]
shirt = max(meshes, key=lambda o: len(o.data.vertices))
depth = {b.name: len(b.parent_recursive) for b in rig.data.bones}
deepest = max(depth.values()) or 1

lights = []
for o in scene.objects:
    if o.type != 'LIGHT' or o.hide_render: continue
    p, q, esc = (C @ o.matrix_world).decompose()
    l = o.data
    lights.append(dict(type=l.type, energy=l.energy, color=list(l.color), pos=list(p), quat=[q.x, q.y, q.z, q.w],
                       w=getattr(l, 'size', 0) * esc.x, h=(l.size_y if l.type == 'AREA' and l.shape in ('RECTANGLE', 'ELLIPSE') else getattr(l, 'size', 0)) * esc.y,
                       angle=getattr(l, 'spot_size', 0), blend=getattr(l, 'spot_blend', 0)))
# Materiales: los valores sueltos del Principled. Las texturas las saca scripts/texturas.py.
mats = {}
for m in {m for o in meshes for m in o.data.materials if m}:
    n = next((n for n in m.node_tree.nodes if n.type == 'BSDF_PRINCIPLED'), None)
    if n: mats[m.name] = {k: n.inputs[k].default_value for k in ('Roughness', 'Metallic') if not n.inputs[k].is_linked}
fondo = next((n.inputs['Strength'].default_value for n in scene.world.node_tree.nodes if n.type == 'BACKGROUND'), 1) if scene.world else 1

# Malla final: modificadores aplicados, pesos conservados
def solo(o):
    bpy.ops.object.select_all(action='DESELECT'); o.select_set(True); bpy.context.view_layer.objects.active = o
for o in meshes:
    solo(o)
    if o.data.users > 1: o.data = o.data.copy()
    for m in list(o.modifiers):
        if m.type == 'ARMATURE': o.modifiers.remove(m)
        else:
            if m.type == 'SUBSURF': m.levels = min(m.levels, 1)
            if m.type == 'SOLIDIFY' and o == shirt: sin_canto = len(o.data.vertices); m.use_rim_only = True  # el espesor solo se ve en los bordes
            bpy.ops.object.modifier_apply(modifier=m.name)
    world = o.matrix_world.copy(); o.parent = None; o.matrix_world = world
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    o['materiales'] = ','.join(m.name if m else '' for m in o.data.materials)
    o['rol'] = 'camiseta' if o == shirt else o.name.lower()

# Oclusión ambiental por vértice
scene.render.engine = 'CYCLES'; scene.cycles.samples = 48
if scene.world: scene.world.light_settings.distance = 0.6
for o in meshes: o.hide_render = o != shirt  # lo que va apoyado encima mancharía la tela
solo(shirt)
ao = shirt.data.color_attributes.new('ao_bake', 'FLOAT_COLOR', 'POINT'); shirt.data.color_attributes.active_color = ao
bpy.ops.object.bake(type='AO', target='VERTEX_COLORS')
values = [d.color[0] for d in ao.data]
shirt.data.color_attributes.remove(shirt.data.color_attributes['ao_bake'])
arbol = KDTree(len(values))
for v in shirt.data.vertices: arbol.insert(v.co, v.index)
arbol.balance()
for o in meshes:  # y toma la del punto de tela más cercano
    v = values if o == shirt else [max((values[i] for _, i, _ in arbol.find_n(x.co, 6)), default=1) for x in o.data.vertices]
    o.data.attributes.new('_ao', 'FLOAT', 'POINT').data.foreach_set('value', v)

# Zonas rígidas: lo que tenga el material 'Stiff' (o un grupo de vértices 'rigido', si existe)
if 'rigido' not in shirt.vertex_groups:
    g = shirt.vertex_groups.new(name='rigido'); s = shirt.data.materials.find('Stiff')
    duros = {v for p in shirt.data.polygons if p.material_index == s for v in p.vertices} if s >= 0 else set()
    # El ruedo puede ser del mismo material, pero cuelga como el resto de la tela: se saca lo que está unido al punto más bajo
    vecinos = {}
    for e in shirt.data.edges:
        a, b = e.vertices
        if a in duros and b in duros: vecinos.setdefault(a, []).append(b); vecinos.setdefault(b, []).append(a)
    altura = lambda v: shirt.data.vertices[v].co.z
    piso = min(altura(v.index) for v in shirt.data.vertices); cola = [v for v in duros if altura(v) < piso + 0.02]
    while cola:
        v = cola.pop()
        if v in duros: duros.discard(v); cola += vecinos.get(v, [])
    g.add(list(duros), 1.0, 'REPLACE'); print('vértices rígidos', len(duros))

# Proxy de simulación
# (sin el canto de los bordes: ese espesor es solo visual)
proxy = shirt.copy(); proxy.data = shirt.data.copy(); proxy.name = 'proxy'; scene.collection.objects.link(proxy)
solo(proxy); del proxy['rol'], proxy['materiales']
if sin_canto:
    b = bmesh.new(); b.from_mesh(proxy.data); b.verts.ensure_lookup_table()
    bmesh.ops.delete(b, geom=b.verts[sin_canto:], context='VERTS'); b.to_mesh(proxy.data); b.free()
d = proxy.modifiers.new('d', 'DECIMATE'); d.ratio = 5000 / sum(len(p.vertices) - 2 for p in proxy.data.polygons); d.use_collapse_triangulate = True
bpy.ops.object.modifier_apply(modifier='d')
me = proxy.data
me.materials.clear()
while me.uv_layers: me.uv_layers.remove(me.uv_layers[0])
me.attributes.remove(me.attributes['_ao'])
if 'custom_normal' in me.attributes: me.attributes.remove(me.attributes['custom_normal'])
me.polygons.foreach_set('use_smooth', [True] * len(me.polygons))
for e in me.edges: e.use_edge_sharp = False
names = [g.name for g in proxy.vertex_groups]
loose, sleeve, rigid = [], [], []
for v in me.vertices:
    g = [(names[x.group], x.weight) for x in v.groups if names[x.group] in depth]
    t = sum(w for _, w in g) or 1
    loose.append(sum(w * depth[n] for n, w in g) / t / deepest)
    rigid.append(sum(x.weight for x in v.groups if names[x.group] == 'rigido'))
    sleeve.append(sum(w for n, w in g if n.lower().startswith('manga')) / t)
me.attributes.new('_loose', 'FLOAT', 'POINT').data.foreach_set('value', loose)
me.attributes.new('_sleeve', 'FLOAT', 'POINT').data.foreach_set('value', sleeve)
me.attributes.new('_rigid', 'FLOAT', 'POINT').data.foreach_set('value', rigid)
for o in (*meshes, proxy): o.vertex_groups.clear()
shirt.name = 'camiseta'
proxy['escena'] = json.dumps(dict(luces=lights, materiales=mats, hdri=fondo))

for o in (*meshes, proxy): o.select_set(True)
bpy.ops.export_scene.gltf(filepath=dst, export_format='GLB', use_selection=True, export_attributes=True, export_extras=True,
                          export_skins=False, export_materials='PLACEHOLDER', export_animations=False, export_yup=True)
print('OK', len(shirt.data.vertices), 'vértices;', len(me.vertices), 'partículas;', len(lights), 'luces;', len(meshes), 'mallas')
