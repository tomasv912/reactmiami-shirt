import * as THREE from 'three'

// Dibuja frente (izquierda) y espalda (derecha) en un mismo canvas.
function drawDesign(d) {
  const S = 1024, cv = document.createElement('canvas'); cv.width = S * 2; cv.height = S
  const g = cv.getContext('2d')
  g.fillStyle = d.base; g.fillRect(0, 0, S * 2, S)
  g.fillStyle = d.raya
  for (const o of [0, S]) for (let i = -9; i <= 9; i++) g.fillRect(o + S / 2 + i * 62 - 15.5, 0, 31, S)
  g.fillStyle = d.texto; g.textAlign = 'center'; g.textBaseline = 'alphabetic'
  const text = (t, x, y, px, max) => { g.font = `800 ${px}px "Saira Condensed", "Arial Narrow", sans-serif`; g.fillText(t, x, y, max) }
  text(d.nombre, S / 2, 505, 118, 370)
  text(d.numero, S / 2 + 118, 360, 74, 90)
  text(d.nombre, S * 1.5, 372, 84, 330)
  text(d.numero, S * 1.5, 690, 390, 400)
  const t = new THREE.CanvasTexture(cv)
  t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8
  return t
}

// Material de tela. Sin textura, proyecta el diseño sobre la pose de reposo: no hacen falta UV.
export function makeFabric({ map, design, trim, size }) {
  const mat = new THREE.MeshPhysicalMaterial({
    color: trim ? design.ribete : '#ffffff', map: map || null, side: THREE.DoubleSide, shadowSide: THREE.DoubleSide,
    roughness: 0.72, sheen: 0.25, sheenRoughness: 0.5, sheenColor: new THREE.Color('#ffd9cf'), envMapIntensity: 0.55,
  })
  const project = !map && !trim
  const uniforms = { uDesign: { value: project ? drawDesign(design) : null }, uSpan: { value: Math.max(size.x, size.y) * 1.02 } }
  mat.onBeforeCompile = s => {
    Object.assign(s.uniforms, uniforms)
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vRest;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvRest = position;')
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vRest;\nuniform sampler2D uDesign;\nuniform float uSpan;')
      .replace('#include <map_fragment>', `#include <map_fragment>
        ${project ? `{
          vec2 q = vRest.xy / uSpan + 0.5;
          vec2 dx = dFdx(q) * vec2(0.5, 1.0), dy = dFdy(q) * vec2(0.5, 1.0);
          bool back = vRest.z < 0.0;
          float x = back ? 1.0 - q.x : q.x;
          x = clamp(x, 0.002, 0.998);
          diffuseColor.rgb *= textureGrad(uDesign, vec2(x * 0.5 + (back ? 0.5 : 0.0), q.y), back ? dx * vec2(-1.0, 1.0) : dx, back ? dy * vec2(-1.0, 1.0) : dy).rgb;
        }` : ''}
        { // trama de malla deportiva, se desvanece antes de generar moiré
          vec2 k = vRest.xy * 210.0; k.x += 0.5 * floor(k.y);
          float fade = 1.0 - smoothstep(0.25, 0.7, max(fwidth(vRest.x), fwidth(vRest.y)) * 210.0);
          float hole = 1.0 - smoothstep(0.16, 0.36, length(fract(k) - 0.5));
          diffuseColor.rgb *= 1.0 - 0.22 * hole * fade;
        }
        if (!gl_FrontFacing) diffuseColor.rgb = ${project ? `vec3(${new THREE.Color(design.base).toArray().map(v => (v * 0.55).toFixed(4)).join(',')})` : 'diffuseColor.rgb * 0.55'};`)
  }
  mat.customProgramCacheKey = () => `tela-${project}-${design.base}`
  return mat
}
