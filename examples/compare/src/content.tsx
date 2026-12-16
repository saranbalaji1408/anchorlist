import type { ReactNode } from 'react'
import { rng } from './lists/data'

/**
 * Deterministic content shared by every pane. Each scenario builds its items
 * once and every step builds its payload once, so all four panes receive
 * exactly the same data.
 */
const WORDS =
  'lorem ipsum dolor sit amet consectetur adipiscing elit sed do eiusmod tempor incididunt ut labore et dolore magna aliqua ut enim ad minim veniam quis nostrud exercitation'.split(
    ' ',
  )

export class Gen {
  private random: () => number
  private next = 0
  constructor(seed: number) {
    this.random = rng(seed)
  }
  int(min: number, max: number): number {
    return min + Math.floor(this.random() * (max - min + 1))
  }
  chance(p: number): boolean {
    return this.random() < p
  }
  words(min: number, max: number): string {
    return Array.from({ length: this.int(min, max) }, () => WORDS[this.int(0, WORDS.length - 1)]).join(' ')
  }
  id(prefix: string): string {
    return `${prefix}${this.next++}`
  }
}

// Chat ---------------------------------------------------------------------

export interface Message {
  id: string
  author: 'me' | 'them'
  text: string
  /** A picture: 48 px placeholder until loaded, then `height` px. */
  image?: { height: number; loaded: boolean }
  /** Key of the quoted message, for "jump to replied message". */
  replyTo?: string
}

export function message(g: Gen, author: Message['author'] = g.chance(0.4) ? 'me' : 'them', loaded = true): Message {
  const m: Message = { id: g.id('m'), author, text: g.words(2, 36) }
  if (g.chance(0.15)) m.image = { height: g.int(140, 260), loaded }
  return m
}

export function renderMessage(m: Message): ReactNode {
  return (
    <div data-id={m.id} className={`msg ${m.author}`}>
      <div className="bubble">
        {m.replyTo ? <div className="quote">replying to {m.replyTo}</div> : null}
        {m.image ? <div className="img" style={{ height: m.image.loaded ? m.image.height : 48 }} /> : null}
        <span className="mid">{m.id}</span> {m.text}
      </div>
    </div>
  )
}

// Feed ---------------------------------------------------------------------

export interface Post {
  id: string
  title: string
  body: string
  /** Media height in px (it changes when the media's real size is known). */
  media: number
  fresh?: boolean
}

export function post(g: Gen, fresh = false): Post {
  return { id: g.id(fresh ? 'new' : 'p'), title: g.words(2, 6), body: g.words(8, 40), media: g.chance(0.6) ? g.int(120, 220) : 0, fresh }
}

export function renderPost(p: Post): ReactNode {
  return (
    <article data-id={p.id} className={p.fresh ? 'post fresh' : 'post'}>
      <h3>
        <span className="mid">{p.id}</span> {p.title}
      </h3>
      {p.media ? <div className="media" style={{ height: p.media }} /> : null}
      <p>{p.body}</p>
    </article>
  )
}

// Log ----------------------------------------------------------------------

export interface Line {
  id: string
  level: 'debug' | 'info' | 'warn' | 'error'
  text: string
  /** Stack frames shown when expanded. */
  stack?: string[]
  open?: boolean
}

const LEVELS: Line['level'][] = ['debug', 'info', 'info', 'info', 'warn', 'error']

export function line(g: Gen): Line {
  const level = LEVELS[g.int(0, LEVELS.length - 1)]!
  const l: Line = { id: g.id('l'), level, text: g.words(3, 18) }
  if (level === 'error') l.stack = Array.from({ length: g.int(4, 9) }, () => `at ${g.words(1, 2).replace(' ', '.')} (${g.words(1, 1)}.ts:${g.int(1, 400)})`)
  return l
}

export function renderLine(l: Line): ReactNode {
  return (
    <div data-id={l.id} className={`line ${l.level}`}>
      <span className="mid">{l.id}</span> <b>{l.level}</b> {l.text}
      {l.stack ? <span className="toggle">{l.open ? ' [-]' : ' [+]'}</span> : null}
      {l.open && l.stack ? (
        <pre>
          {l.stack.map((f, i) => (
            <div key={i}>{f}</div>
          ))}
        </pre>
      ) : null}
    </div>
  )
}
