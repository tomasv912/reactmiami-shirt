"""Saca del .blend las texturas empaquetadas y las deja listas para la web.

    python scripts/texturas.py Miami-Shirt.blend disenos/miami      (requiere: pip install bpy numpy pillow)
"""
import bpy, io, os, subprocess, sys, tempfile
import numpy as np
from PIL import Image

src, out = sys.argv[1:3]
bpy.ops.wm.open_mainfile(filepath=src, use_scripts=False)
M = bpy.data.materials
nodo = lambda mat, nombre: M[mat].node_tree.nodes[nombre].image
crudo = lambda i: i.packed_files[0].packed_file.data
foto = lambda i, modo='RGB': np.asarray(Image.open(io.BytesIO(crudo(i))).convert(modo)).astype(np.float32) / 255
lineal = lambda c: np.where(c <= .04045, c / 12.92, ((c + .055) / 1.055) ** 2.4)
chica = lambda a: a.reshape(a.shape[0] // 2, 2, a.shape[1] // 2, 2, -1).mean((1, 3)).squeeze()
guardar = lambda a, n: Image.fromarray((np.clip(a, 0, 1) * 255).round().astype(np.uint8)).save(f'{out}/{n}', optimize=True)

# Diseño (con márgenes y máscara de vinilo) y parche
with tempfile.TemporaryDirectory() as t:
    open(t + '/base.png', 'wb').write(crudo(nodo('Remera_quads', 'Image Texture')))
    subprocess.run(['python3', os.path.dirname(os.path.abspath(__file__)) + '/preparar.py', t + '/base.png', out + '/base-2'], check=True)
open(out + '/parche.png', 'wb').write(crudo(nodo('Tag', 'Image Texture')))

# Stiff: Blender usa el normal map como altura de un Bump. Acá se calcula el normal equivalente. RG = normal, B = roughness
alt = chica(lineal(foto(nodo('Stiff', 'Image Texture.002'))) @ np.array([.2126, .7152, .0722]))
bump = M['Stiff'].node_tree.nodes['Bump'].inputs
escala = M['Stiff'].node_tree.nodes['Mapping'].inputs['Scale'].default_value[0]
k = bump['Distance'].default_value * bump['Strength'].default_value / (3.2 / escala / alt.shape[0]) / 2  # 3.2 = unidades de mundo por unidad de UV
gx, gy = (np.roll(alt, -1, 1) - np.roll(alt, 1, 1)) * k, (np.roll(alt, 1, 0) - np.roll(alt, -1, 0)) * k
z = 1 / np.sqrt(gx ** 2 + gy ** 2 + 1)
rug = chica(lineal(foto(nodo('Stiff', 'Image Texture.001'), 'L')))
print('Stiff: pendiente media', np.abs(gx).mean(), 'roughness', rug.min(), rug.mean(), rug.max())
guardar(np.dstack([-gx * z * .5 + .5, -gy * z * .5 + .5, rug]), 'stiff.png')

# Hilo: RG = normal, B = opacidad (con la rampa del nodo)
r = [e.position for e in M['Sewing'].node_tree.nodes['Color Ramp'].color_ramp.elements]
nor = foto(nodo('Sewing', 'Image Texture.002')); alfa = np.clip((lineal(foto(nodo('Sewing', 'Image Texture.001'), 'L')) - r[0]) / (r[1] - r[0]), 0, 1)
print('Hilo: opacidad', alfa.max(), 'roughness', lineal(foto(nodo('Sewing', 'Image Texture.003'), 'L')).mean())
Image.fromarray((np.dstack([nor[..., 0], nor[..., 1], alfa]) * 255).round().astype(np.uint8)).resize((512, 512), Image.LANCZOS).save(out + '/hilo.png', optimize=True)

# HDRI: 1024 x 512, 8 bits logarítmicos. En el shader: (2^(v * log2(1 + MAX * 16)) - 1) / 16
i = next(n for n in bpy.context.scene.world.node_tree.nodes if n.type == 'TEX_ENVIRONMENT').image
w, h = i.size; a = np.empty(w * h * 4, np.float32); i.pixels.foreach_get(a); f = w // 1024
a = a.reshape(h // f, f, 1024, f, 4).mean((1, 3))[::-1, :, :3]
guardar(np.log2(1 + a * 16) / np.log2(1 + a.max() * 16), 'estudio.png'); print('HDRI: MAX =', a.max())
