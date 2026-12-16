import { createDom } from '../../../scenarios/src/dom'
import type { Driver } from '../../../scenarios/src/driver'
import { createChat } from './chat.js'

const element = document.getElementById('scroller')
if (!element) throw new Error('#scroller not found')
const chat = createChat(element)

// Test hooks: the scenarios' DOM probes (`window.__driver`) and the chat.
declare global {
  interface Window {
    chat: ReturnType<typeof createChat>
  }
}
window.chat = chat
// Only the DOM half of the driver: the guide's example has no driver of its own.
window.__driver = createDom('scroller') as Driver
