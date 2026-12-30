import * as THREE from 'three'

// Lee los modelos comprimidos con scripts/optimizar.py. Devuelve las piezas: { rol, material, escena, geometry }
const NOMBRES = { POSITION: 'position', NORMAL: 'normal', TEXCOORD_0: 'uv', TEXCOORD_1: 'uv1' }
export async function traer(url) {
  const r = await fetch(url); if (!r.ok) throw new Error('No se pudo cargar ' + url)
  let b = await r.arrayBuffer(); const m = new Uint8Array(b, 0, 2)
  if (m[0] === 0x1f && m[1] === 0x8b) b = await new Response(new Blob([b]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()
  const n = new DataView(b).getUint32(0, true), bytes = new Uint8Array(b); let o = 4 + n
  // Cada número viene como diferencia con el anterior, repartido en `planos` de a un byte
  const numeros = (cantidad, planos, hacer) => {
    let v = 0
    for (let i = 0; i < cantidad; i++) { let z = 0; for (let k = 0; k < planos; k++) z |= bytes[o + k * cantidad + i] << 8 * k; v += (z >>> 1) ^ -(z & 1); hacer(i, v) }
    o += cantidad * planos
  }
  return JSON.parse(new TextDecoder().decode(bytes.subarray(4, 4 + n))).map(({ partes, ...pieza }) => {
    const geometry = new THREE.BufferGeometry()
    for (const [clave, cantidad, ancho, planos, desde, paso] of partes) {
      if (clave === 'index') { const a = new Uint32Array(cantidad); numeros(cantidad, planos, (i, v) => { a[i] = v }); geometry.setIndex(new THREE.BufferAttribute(a, 1)); continue }
      const a = new Float32Array(cantidad * ancho); for (let c = 0; c < ancho; c++) numeros(cantidad, planos, (i, v) => { a[i * ancho + c] = desde[c] + v * paso[c] })
      geometry.setAttribute(NOMBRES[clave] ?? clave.toLowerCase(), new THREE.BufferAttribute(a, ancho))
    }
    return { ...pieza, geometry }
  })
}
