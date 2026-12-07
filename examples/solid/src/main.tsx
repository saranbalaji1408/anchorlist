import { installDriver } from './driver'

const container = document.getElementById('root')
if (!container) throw new Error('#root not found')
// Scenarios mount lists through `window.__driver`.
installDriver(container)
