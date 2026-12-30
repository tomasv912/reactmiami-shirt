// Panel de valores exactos: [clave, nombre, mínimo, máximo, paso, unidad]
const GRUPOS = {
  tela: ['Tela', [
    ['brisa', 'Brisa', 0, 8, 0.1, 'cm'], ['sacudon', 'Sacudón al cambiar', 0, 3, 0.05, ''], ['balanceo', 'Balanceo', 0.5, 4, 0.05, 's'], ['amortiguacion', 'Amortiguación', 0, 8, 0.05, '1/s'], ['aire', 'Resistencia del aire', 0, 12, 0.1, '1/s'],
    ['friccion', 'Fricción interna', 0, 0.8, 0.01, ''], ['doblado', 'Rigidez al doblar', 50, 12000, 50, ''], ['memoria', 'Memoria de forma', 0, 600, 5, ''],
    ['cuello', 'Rigidez cuello y puños', 0, 1, 0.01, ''], ['agarre', 'Radio de agarre', 2, 20, 0.5, 'cm'], ['recorrido', 'Tirón máximo', 5, 40, 1, 'cm']]],
  material: ['Material', [
    ['tela', 'Tela', { raso: 'Satinado 90s', malla: 'Malla deportiva' }],
    ['rugosidad', 'Rugosidad', 0, 1, 0.01, ''], ['trama', 'Trama', 0, 2, 0.01, ''], ['rayas', 'Profundidad de las tiras', 0, 2, 0.01, ''], ['arrugas', 'Arrugas al plegar', 0, 1, 0.01, ''],
    ['cuello', 'Relieve cuello y puños', 0, 4, 0.05, ''], ['vinilo', 'Relieve del vinilo', 0, 2, 0.01, ''], ['hilo', 'Rugosidad del hilo', 0, 1, 0.01, ''], ['interior', 'Interior más claro', 0, 1, 0.01, '']]],
  luz: ['Luz', [
    ['hdri', 'HDRI', 0, 3, 0.01, ''], ['giro', 'Giro del HDRI', -180, 180, 1, '°'], ['area1', 'Luz 1', 0, 200, 1, 'W'], ['area2', 'Luz 2', 0, 200, 1, 'W'],
    ['relleno', 'Relleno frontal', 0, 10, 0.1, ''], ['exposicion', 'Exposición', -3, 3, 0.05, 'EV'], ['tono', 'Color', { neutro: 'Fiel a la marca', agx: 'AgX (Blender)' }]]],
  camara: ['Cámara', [
    ['lente', 'Lente', 24, 200, 1, 'mm'], ['desenfoque', 'Motion blur', true]]],
}
const CLAVE = 'camiseta-valores', copia = o => JSON.parse(JSON.stringify(o))

// `valores` se modifica en el lugar. `base` son los de arranque, para restablecer.
// `materiales`: los de las otras telas. Cada tela recuerda lo que se le tocó mientras la página esté abierta.
export function crearAjustes(raiz, valores, alCambiar, materiales) {
  const base = copia(valores), pintar = []; let porTela = {}
  const cambiarTela = v => {
    const m = valores.material; porTela[m.tela] = copia(m)
    Object.assign(m, porTela[v] ?? (v === base.material.tela ? base.material : materiales[v]), { tela: v }); pintar.forEach(f => f())
  }
  const guardar = () => { // solo lo que cambió, así un cambio en config.js se sigue viendo
    const d = {}; for (const g in base) for (const k in base[g]) if (valores[g][k] !== base[g][k]) (d[g] ??= {})[k] = valores[g][k]
    try { localStorage.setItem(CLAVE, JSON.stringify(d)) } catch {}
  }
  let viejos = {}; try { viejos = JSON.parse(localStorage.getItem(CLAVE) || '{}') } catch {}
  const panel = raiz.querySelector('.panel')
  for (const [g, [titulo, filas]] of Object.entries(GRUPOS)) {
    const caja = document.createElement('details'), s = document.createElement('summary'); s.textContent = titulo; caja.name = 'grupo'; caja.append(s)
    for (const [k, nombre, min, max, paso, unidad] of filas) {
      if (base[g][k] === undefined) continue
      const f = document.createElement('div'), id = `${g}-${k}`; f.className = 'valor'
      const l = document.createElement('label'); l.htmlFor = id; l.textContent = nombre; f.append(l)
      const poner = v => { if (k === 'tela') cambiarTela(v); valores[g][k] = v; guardar(); mostrar(); alCambiar(g, k) }; let mostrar
      if (min === true) {
        const c = document.createElement('input'); c.type = 'checkbox'; c.id = id; c.setAttribute('role', 'switch')
        c.onchange = () => poner(c.checked); mostrar = () => { c.checked = valores[g][k] }; f.append(c)
        if (typeof viejos[g]?.[k] === 'boolean') valores[g][k] = viejos[g][k]
      } else if (typeof min === 'object') {
        const c = document.createElement('select'); c.id = id
        for (const [v, t] of Object.entries(min)) c.append(new Option(t, v))
        c.onchange = () => poner(c.value); mostrar = () => { c.value = valores[g][k] }; f.append(c)
        if (viejos[g]?.[k] in min) valores[g][k] = viejos[g][k]
      } else {
        const dec = (String(paso).split('.')[1] ?? '').length, fijo = v => +Math.min(max, Math.max(min, v)).toFixed(4)
        const n = document.createElement('input'), r = document.createElement('input'), t = document.createElement('span'), c = document.createElement('span')
        n.type = 'number'; n.id = id; n.step = paso; n.min = min; n.max = max; r.type = 'range'; r.min = min; r.max = max; r.step = paso; r.setAttribute('aria-label', nombre)
        t.textContent = unidad; c.className = 'num'; c.append(n, t); f.append(c, r)
        n.onchange = () => { const v = parseFloat(n.value); Number.isFinite(v) ? poner(fijo(v)) : mostrar() }
        r.oninput = () => poner(+r.value); l.ondblclick = () => poner(base[g][k])
        mostrar = () => { r.value = valores[g][k]; if (document.activeElement !== n || +n.value !== valores[g][k]) n.value = +(+valores[g][k]).toFixed(Math.max(dec, 2)) }
        if (Number.isFinite(viejos[g]?.[k])) valores[g][k] = fijo(viejos[g][k])
      }
      pintar.push(mostrar); caja.append(f)
    }
    panel.append(caja)
  }
  const pie = document.createElement('div'); pie.className = 'pie'
  const boton = (t, f) => { const b = document.createElement('button'); b.type = 'button'; b.textContent = t; b.onclick = () => f(b); pie.append(b) }
  boton('Copiar', async b => {
    try { await navigator.clipboard.writeText(JSON.stringify(valores, null, 2)); b.textContent = 'Copiado' } catch { b.textContent = 'No se pudo copiar' }
    setTimeout(() => { b.textContent = 'Copiar' }, 1500)
  })
  boton('Restablecer', () => { for (const g in base) Object.assign(valores[g], base[g]); porTela = {}; guardar(); pintar.forEach(f => f()); for (const g in base) alCambiar(g) })
  const medidor = document.createElement('p'); medidor.className = 'medidor'; panel.append(pie, medidor)
  pintar.forEach(f => f())
  return { medir: t => { if (raiz.open) medidor.textContent = t }, get abierto() { return raiz.open } }
}
