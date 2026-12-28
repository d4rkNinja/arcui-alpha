'use client'
export { CodeEditorDemo } from './code-editor-demo'
import { motion } from 'motion/react'
import { useId, useState, type KeyboardEvent } from 'react'
import { transitions } from '../../../design-system/motion/presets'
import { useReducedMotion } from '../../../hooks/use-reduced-motion'
import { CopyButton } from '../../actions/copy-button/copy-button'
import s from './code-editor.module.css'

const keywords = /\b(const|let|var|function|return|if|else|for|while|import|export|from|async|await|new|type)\b|("[^"\n]*"|'[^'\n]*'|`[^`]*`)|(\/\/.*)|\b(\d+(?:\.\d+)?)\b/g
function highlight(code: string) {
  const out: (string | { t: string; c: string })[] = []
  let last = 0
  for (const m of code.matchAll(keywords)) {
    out.push(code.slice(last, m.index), { t: m[0], c: m[1] ? s.keyword : m[2] ? s.string : m[3] ? s.comment : s.number })
    last = m.index + m[0].length
  }
  out.push(code.slice(last))
  return out
}

/** A small code editor: line numbers, highlighting, Tab indent, a gliding active line and the caret position. Escape then Tab leaves the field. */
export function CodeEditor({ initial = 'const greet = (name) => {\n  // say hello\n  return `Hello, ${name}`\n}', onChange, label = 'Code', language = 'JavaScript' }: { /** Starting text. */ initial?: string; /** Called with the text after every edit. */ onChange?: (code: string) => void; /** Name of the text box for assistive tech. */ label?: string; /** Shown in the header. Highlighting is the same for every language. */ language?: string }) {
  const reduced = useReducedMotion()
  const hintId = useId()
  const [code, setCode] = useState(initial)
  const [at, setAt] = useState({ line: 0, column: 0 })
  const [trap, setTrap] = useState(true)
  const set = (v: string) => { setCode(v); onChange?.(v) }
  const caret = (el: HTMLTextAreaElement) => {
    const before = el.value.slice(0, el.selectionStart).split('\n')
    setAt({ line: before.length - 1, column: before[before.length - 1]!.length })
  }
  const key = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Escape') return setTrap(false)
    if (e.key !== 'Tab' || !trap || e.shiftKey) return
    e.preventDefault()
    const el = e.currentTarget, start = el.selectionStart
    set(`${code.slice(0, start)}  ${code.slice(el.selectionEnd)}`)
    requestAnimationFrame(() => el.setSelectionRange(start + 2, start + 2))
  }
  const lines = code.split('\n').length
  return (
    <div className={s.root}>
      <div className={s.head}>
        <span className={s.language}>{language}</span>
        <CopyButton value={code} />
      </div>
      <div className={s.scroll}>
        <pre aria-hidden="true" className={s.gutter}>{Array.from({ length: lines }, (_, i) => <span key={i} data-active={i === at.line || undefined}>{i + 1}</span>)}</pre>
        <div className={s.pane}>
          <motion.span aria-hidden="true" className={s.activeLine} initial={false} animate={{ y: `${at.line * 100}%` }} transition={reduced ? { duration: 0 } : transitions.press} />
          <pre aria-hidden="true" className={s.code}>{highlight(code).map((p, i) => (typeof p === 'string' ? p : <span key={i} className={p.c}>{p.t}</span>))}{'\n'}</pre>
          <textarea className={s.input} aria-label={label} aria-describedby={hintId} spellCheck={false} value={code} wrap="off" onChange={(e) => { set(e.target.value); caret(e.target) }} onKeyDown={key} onFocus={() => setTrap(true)} onSelect={(e) => caret(e.currentTarget)} />
        </div>
      </div>
      <div className={s.status}>
        <span>Ln {at.line + 1}, Col {at.column + 1}</span>
        <span>{lines} {lines === 1 ? 'line' : 'lines'}</span>
        <span id={hintId} className={s.hint}>Esc then Tab to leave</span>
      </div>
    </div>
  )
}
