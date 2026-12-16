// @ts-check
import { createList } from './list.js'

/** @typedef {{ id: string, text: string, mine: boolean }} Message */

const WORDS = 'the list keeps the row you are reading in place while older messages load above it'.split(' ')

/**
 * A message with deterministic text, so the page looks the same on every load.
 * @param {string} id
 * @param {number} n
 * @returns {Message}
 */
function message(id, n) {
  const words = Array.from({ length: 3 + ((n * 7) % 40) }, (_, i) => WORDS[(n + i) % WORDS.length])
  return { id, text: words.join(' '), mine: n % 3 === 0 }
}

/**
 * A chat pinned to the newest message that loads older pages near the top.
 * @param {HTMLElement} element
 */
export function createChat(element, { pageSize = 20, pages = 5 } = {}) {
  let loaded = 0
  /** @type {Message[]} */
  let messages = Array.from({ length: 50 }, (_, i) => message(`m${i}`, i))

  const list = createList(element, {
    items: messages,
    getKey: (m) => m.id,
    renderRow: (m) => {
      const bubble = document.createElement('div')
      bubble.className = m.mine ? 'bubble me' : 'bubble'
      bubble.textContent = m.text
      return bubble
    },
    align: 'end',
    hasMoreStart: true,
    onStartReached: () => loadOlder(),
  })

  /** Prepends a page of older messages (a real app would fetch them). */
  function loadOlder() {
    loaded++
    const older = Array.from({ length: pageSize }, (_, i) => message(`p${loaded}-${i}`, loaded * 100 + i))
    messages = [...older, ...messages]
    list.update({ items: messages, hasMoreStart: loaded < pages })
  }

  /** Appends a new message: the list follows it while pinned to the end. */
  function send() {
    messages = [...messages, message(`m${messages.length}`, messages.length)]
    list.update({ items: messages })
  }

  return { list, loadOlder, send, pages: () => loaded }
}
