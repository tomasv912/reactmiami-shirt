import { Motor } from './motor.js'
const motor = new Motor()
onmessage = ({ data }) => { const r = motor.recibir(data); postMessage(r, [r.tex?.buffer, r.pos?.buffer].filter(Boolean)) }
