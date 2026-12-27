'use client'
import { motion } from 'motion/react'
import { useState, type KeyboardEvent } from 'react'
import { transitions } from '../../../design-system/motion/presets'
import { kit, Row, Stack, Swap } from '../../kit/kit'
import { CopyButton } from '../../actions/copy-button/copy-button'

const keywords = /\b(const|let|var|function|return|if|else|for|while|import|export|from|async|await|new|type)\b|("[^"\n]*"|'[^'\n]*'|`[^`]*`)|(\/\/.*)|\b(\d+(?:\.\d+)?)\b/g
function highlight(code: string) {
  const out: (string | { t: string; c: string })[] = []
  let last = 0
  for (const m of code.matchAll(keywords)) {
    out.push(code.slice(last, m.index), { t: m[0], c: m[1] ? 'var(--tone-violet)' : m[2] ? 'var(--tone-teal)' : m[3] ? 'var(--text-muted)' : 'var(--tone-amber)' })
    last = m.index + m[0].length
  }
  out.push(code.slice(last))
  return out
}

/** A small code editor: line numbers, highlighting, Tab indent and an active line marker. Escape then Tab leaves the field. */
export function CodeEditor({ initial = 'const greet = (name) => {\n  // say hello\n  return `Hello, ${name}`\n}', onChange, label = 'Code' }: { initial?: string; onChange?: (code: string) => void; label?: string }) {
  const [code, setCode] = useState(initial)
  const [line, setLine] = useState(0)
  const [trap, setTrap] = useState(true)
  const set = (v: string) => { setCode(v); onChange?.(v) }
  const caret = (el: HTMLTextAreaElement) => setLine(el.value.slice(0, el.selectionStart).split('\n').length - 1)
  const key = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Escape') return setTrap(false)
    if (e.key !== 'Tab' || !trap) return
    e.preventDefault()
    const el = e.currentTarget, at = el.selectionStart
    set(`${code.slice(0, at)}  ${code.slice(el.selectionEnd)}`)
    requestAnimationFrame(() => el.setSelectionRange(at + 2, at + 2))
  }
  const metrics = { margin: 0, padding: 'var(--space-3)', font: 'var(--weight-regular) var(--text-sm) / var(--line-md) var(--font-mono)', whiteSpace: 'pre' as const, tabSize: 2 }
  const lines = code.split('\n').length
  return (
    <Stack>
      <Row between><span className={kit.muted}><Swap id={lines}>{lines} lines</Swap></span><CopyButton value={code} /></Row>
      <div className={kit.scroll} style={{ display: 'flex', border: 'var(--border-width) solid var(--border)', borderRadius: 'var(--radius-control)', background: 'var(--surface)' }}>
        <pre aria-hidden="true" className={kit.muted} style={{ ...metrics, textAlign: 'end' }}>{Array.from({ length: lines }, (_, i) => i + 1).join('\n')}</pre>
        <div style={{ position: 'relative', flex: 1, minWidth: 'max-content' }}>
          <motion.span aria-hidden="true" animate={{ y: line * 24 }} transition={transitions.press} style={{ position: 'absolute', insetInline: 0, top: 'var(--space-3)', height: '1.5rem', background: 'var(--accent-subtle)' }} />
          <pre aria-hidden="true" style={{ ...metrics, position: 'relative' }}>{highlight(code).map((p, i) => (typeof p === 'string' ? p : <span key={i} style={{ color: p.c }}>{p.t}</span>))}{'\n'}</pre>
          <textarea aria-label={label} spellCheck={false} value={code} wrap="off" onChange={(e) => { set(e.target.value); caret(e.target) }} onKeyDown={key} onFocus={() => setTrap(true)} onSelect={(e) => caret(e.currentTarget)} style={{ ...metrics, position: 'absolute', inset: 0, width: '100%', height: '100%', border: 0, background: 'transparent', color: 'transparent', caretColor: 'var(--foreground)', resize: 'none', overflow: 'hidden' }} />
        </div>
      </div>
    </Stack>
  )
}
