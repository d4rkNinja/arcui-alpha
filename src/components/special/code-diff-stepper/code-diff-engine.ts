/** Pure helpers for the code walkthrough: tokenising, pairing tokens between versions and evaluating a move at progress p. */

export type Kind = 'kw' | 'fn' | 'tag' | 'attr' | 'str' | 'num' | 'com' | 'plain' | 'punct'

export interface Tok {
  text: string
  kind: Kind
  /** Column in characters. */
  x: number
  /** Line index. */
  y: number
}

/** A token as it currently is on screen, used to start a move from wherever the last one stopped. */
export interface PTok extends Tok {
  o: number
}

export interface MTok {
  id: string
  text: string
  kind: Kind
  mode: 'still' | 'keep' | 'add' | 'remove'
  x0: number
  y0: number
  x1: number
  y1: number
  o0: number
  /** Characters typed before this token, for added tokens. */
  typeFrom: number
}

export interface Model {
  tokens: MTok[]
  /** Added tokens in typing order. */
  typing: MTok[]
  typeTotal: number
  lines0: number
  lines1: number
  from: number
  to: number
  moving: boolean
}

export interface Tokenized {
  tokens: Tok[]
  lines: string[]
  cols: number
}

const KEYWORDS = new Set(['function', 'return', 'const', 'let', 'var', 'import', 'export', 'from', 'default', 'if', 'else', 'await', 'async', 'new', 'class', 'type', 'interface', 'true', 'false', 'null', 'undefined', 'for', 'of', 'in', 'throw', 'try', 'catch', 'extends', 'as'])
const pattern = /(\/\/.*$)|("(?:[^"\\]|\\.)*"|'(?:[^'\\]|\\.)*'|`(?:[^`\\]|\\.)*`)|([A-Za-z_$][\w$]*)|(\d+(?:\.\d+)?)|(\s+)|(.)/g

export function tokenize(code: string): Tokenized {
  const lines = code.replace(/\t/g, '  ').split('\n')
  const tokens: Tok[] = []
  let cols = 1
  lines.forEach((line, y) => {
    cols = Math.max(cols, line.length)
    let inTag = false
    let prev = ''
    for (const m of line.matchAll(pattern)) {
      const x = m.index ?? 0
      const text = m[0]
      if (m[5]) continue
      const rest = line.slice(x + text.length)
      const next = rest.trimStart()[0] ?? ''
      let kind: Kind = 'punct'
      if (m[1]) kind = 'com'
      else if (m[2]) kind = 'str'
      else if (m[3]) {
        if (prev === '<' || prev === '</') {
          kind = 'tag'
          inTag = true
        } else if (inTag && next === '=') kind = 'attr'
        else if (KEYWORDS.has(text)) kind = 'kw'
        else if (next === '(') kind = 'fn'
        else kind = 'plain'
      } else if (m[4]) kind = 'num'
      else if (text === '>' || text === '/') {
        if (text === '>') inTag = false
      }
      if (text === '<' && line[x + 1] === '/') {
        tokens.push({ text: '</', kind: 'punct', x, y })
        prev = '</'
        continue
      }
      if (text === '/' && prev === '</') continue
      tokens.push({ text, kind, x, y })
      prev = text
    }
  })
  return { tokens, lines, cols }
}

/** Longest common subsequence of two string lists, as index pairs. */
export function lcs(a: string[], b: string[]): Array<[number, number]> {
  const n = a.length
  const m = b.length
  const table = Array.from({ length: n + 1 }, () => new Int16Array(m + 1))
  for (let i = n - 1; i >= 0; i -= 1) for (let j = m - 1; j >= 0; j -= 1) table[i][j] = a[i] === b[j] ? table[i + 1][j + 1] + 1 : Math.max(table[i + 1][j], table[i][j + 1])
  const out: Array<[number, number]> = []
  let i = 0
  let j = 0
  while (i < n && j < m) {
    if (a[i] === b[j]) {
      out.push([i, j])
      i += 1
      j += 1
    } else if (table[i + 1][j] >= table[i][j + 1]) i += 1
    else j += 1
  }
  return out
}

export interface LineDiff {
  added: number[]
  removed: number
}

/** Which lines of `next` the step introduced, and how many lines of `prev` it removed. */
export function lineDiff(prev: string[] | null, next: string[]): LineDiff {
  if (!prev) return { added: [], removed: 0 }
  const kept = lcs(prev, next)
  const keptNext = new Set(kept.map(([, j]) => j))
  return { added: next.map((_, j) => j).filter((j) => !keptNext.has(j)), removed: prev.length - kept.length }
}

export function staticModel(t: Tokenized, index: number): Model {
  return {
    tokens: t.tokens.map((k, i) => ({ id: `s${index}-${i}`, text: k.text, kind: k.kind, mode: 'still', x0: k.x, y0: k.y, x1: k.x, y1: k.y, o0: 1, typeFrom: 0 })),
    typing: [],
    typeTotal: 0,
    lines0: t.lines.length,
    lines1: t.lines.length,
    from: index,
    to: index,
    moving: false,
  }
}

export function movingModel(prev: PTok[], prevLines: number, next: Tokenized, from: number, to: number): Model {
  const pairs = lcs(prev.map((k) => k.text), next.tokens.map((k) => k.text))
  const oldUsed = new Set(pairs.map(([i]) => i))
  const newUsed = new Set(pairs.map(([, j]) => j))
  // Leftover words with the same text pair up by distance, so a word that moved far still glides.
  next.tokens.forEach((nt, j) => {
    if (newUsed.has(j)) return
    let best = -1
    let bestD = Infinity
    prev.forEach((pt, i) => {
      if (oldUsed.has(i) || pt.text !== nt.text) return
      const d = Math.abs(pt.y - nt.y) * 8 + Math.abs(pt.x - nt.x)
      if (d < bestD) {
        bestD = d
        best = i
      }
    })
    if (best >= 0) {
      pairs.push([best, j])
      oldUsed.add(best)
      newUsed.add(j)
    }
  })
  const tokens: MTok[] = []
  for (const [i, j] of pairs) {
    const a = prev[i]
    const b = next.tokens[j]
    tokens.push({ id: `k${j}`, text: b.text, kind: b.kind, mode: 'keep', x0: a.x, y0: a.y, x1: b.x, y1: b.y, o0: a.o, typeFrom: 0 })
  }
  prev.forEach((a, i) => {
    if (!oldUsed.has(i)) tokens.push({ id: `r${i}`, text: a.text, kind: a.kind, mode: 'remove', x0: a.x, y0: a.y, x1: a.x, y1: a.y, o0: a.o, typeFrom: 0 })
  })
  const typing: MTok[] = []
  next.tokens.forEach((b, j) => {
    if (newUsed.has(j)) return
    const t: MTok = { id: `a${j}`, text: b.text, kind: b.kind, mode: 'add', x0: b.x, y0: b.y, x1: b.x, y1: b.y, o0: 1, typeFrom: 0 }
    typing.push(t)
    tokens.push(t)
  })
  typing.sort((p, q) => p.y1 - q.y1 || p.x1 - q.x1)
  let total = 0
  for (const t of typing) {
    t.typeFrom = total
    total += t.text.length
  }
  return { tokens, typing, typeTotal: total, lines0: prevLines, lines1: next.lines.length, from, to, moving: true }
}

export const clamp01 = (v: number) => Math.max(0, Math.min(1, v))
export const easeInOut = (x: number) => (x < 0.5 ? 4 * x * x * x : 1 - (-2 * x + 2) ** 3 / 2)
const easeOut = (x: number) => 1 - (1 - x) ** 3

export interface Frame {
  x: number
  y: number
  o: number
  /** Share of the token revealed, 1 when fully shown. */
  shown: number
}

/** The state of one token at move progress p. Pure, so a move can be scrubbed and reversed. */
export function frameAt(t: MTok, model: Model, p: number): Frame {
  if (t.mode === 'still') return { x: t.x1, y: t.y1, o: 1, shown: 1 }
  if (t.mode === 'remove') {
    const e = easeOut(clamp01(p / 0.28))
    return { x: t.x0, y: t.y0 - 0.35 * e, o: t.o0 * (1 - e), shown: 1 }
  }
  if (t.mode === 'keep') {
    const delay = Math.min(0.22, t.y1 * 0.025)
    const e = easeInOut(clamp01((p - 0.12 - delay) / 0.55))
    return { x: t.x0 + (t.x1 - t.x0) * e, y: t.y0 + (t.y1 - t.y0) * e, o: t.o0 + (1 - t.o0) * e, shown: 1 }
  }
  const typed = clamp01((p - 0.45) / 0.55) * model.typeTotal
  const shown = clamp01((typed - t.typeFrom) / Math.max(1, t.text.length))
  const chars = Math.floor(shown * t.text.length + 1e-6)
  return { x: t.x1, y: t.y1, o: chars > 0 ? 1 : 0, shown: chars / t.text.length }
}

/** Caret position in characters and lines at progress p, or null when nothing is being typed. */
export function caretAt(model: Model, p: number): { x: number; y: number; o: number } | null {
  if (!model.typeTotal) return null
  const typed = Math.floor(clamp01((p - 0.45) / 0.55) * model.typeTotal)
  const t = [...model.typing].reverse().find((k) => k.typeFrom <= typed) ?? model.typing[0]
  if (!t) return null
  return { x: t.x1 + Math.min(t.text.length, typed - t.typeFrom), y: t.y1, o: p > 0.43 && p < 0.995 ? 1 : 0 }
}

export function linesAt(model: Model, p: number) {
  return model.lines0 + (model.lines1 - model.lines0) * easeInOut(clamp01((p - 0.15) / 0.6))
}

/** Capture what is on screen now, so the next move starts from it. */
export function snapshot(model: Model, p: number): PTok[] {
  const out: PTok[] = []
  for (const t of model.tokens) {
    const f = frameAt(t, model, p)
    if (f.o < 0.05 || f.shown < 1) continue
    out.push({ text: t.text, kind: t.kind, x: f.x, y: f.y, o: f.o })
  }
  return out.sort((a, b) => Math.round(a.y * 4) - Math.round(b.y * 4) || a.x - b.x)
}

export function toPTok(t: Tokenized): PTok[] {
  return t.tokens.map((k) => ({ ...k, o: 1 }))
}
