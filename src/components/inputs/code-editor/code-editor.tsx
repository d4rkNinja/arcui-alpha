'use client'
export { CodeEditorDemo } from './code-editor-demo'
import { TriangleAlert } from 'lucide-react'
import { AnimatePresence, motion } from 'motion/react'
import { useId, useRef, useState, type KeyboardEvent, type ReactNode } from 'react'
import { collapse, swap, transitions } from '../../../design-system/motion/presets'
import { iconSize } from '../../../design-system/tokens/tokens'
import { useReducedMotion } from '../../../hooks/use-reduced-motion'
import { cx } from '../../../utilities/cx'
import { CopyButton } from '../../actions/copy-button/copy-button'
import s from './code-editor.module.css'

const keywords = /\b(const|let|var|function|return|if|else|for|of|in|while|try|catch|throw|import|export|default|from|async|await|new|type|true|false|null|undefined)\b|("[^"\n]*"|'[^'\n]*'|`[^`]*`)|(\/\/.*)|\b(\d+(?:\.\d+)?)\b/g
function highlight(code: string) {
  const out: (string | { t: string; c: string })[] = []
  let last = 0
  for (const m of code.matchAll(keywords)) {
    out.push(code.slice(last, m.index), { t: m[0], c: m[1] ? s.keyword! : m[2] ? s.string! : m[3] ? s.comment! : s.number! })
    last = m.index + m[0].length
  }
  out.push(code.slice(last))
  return out
}

/** Indexes of lines that are not in the saved text, so inserting a line marks only that line. */
function changedLines(lines: string[], saved: string | undefined) {
  if (saved === undefined) return new Set<number>()
  const left = new Map<string, number>()
  for (const line of saved.split('\n')) left.set(line, (left.get(line) ?? 0) + 1)
  const out = new Set<number>()
  lines.forEach((line, i) => {
    const n = left.get(line) ?? 0
    if (n) left.set(line, n - 1)
    else out.add(i)
  })
  return out
}

export interface CodeEditorProps {
  /** Starting text when the editor keeps its own state. */
  initial?: string
  /** The text, when the caller keeps the state. */
  value?: string
  /** Called with the text after every edit. */
  onChange?: (code: string) => void
  /** Name of the text box for assistive tech. */
  label?: string
  /** Shown under the file name. Highlighting is the same for every language. */
  language?: string
  /** File name shown as the title. */
  file?: string
  /** The last saved text. Lines that differ are marked in the gutter and counted under the title. */
  saved?: string
  /** A problem on one line (counted from 1), shown on that line and below the code. */
  problem?: { line: number; message: string } | null
  /** Runs on Ctrl or Command with S. */
  onSave?: () => void
  /** Controls placed in the header beside the copy button. */
  actions?: ReactNode
  /** The text can be read, selected and copied but not edited. */
  readOnly?: boolean
}

/** A small code editor: line numbers, highlighting, Tab and Shift Tab indent, a kept indent on Enter, changed line marks and a line problem. Escape then Tab leaves the field. */
export function CodeEditor({ initial = 'const greet = (name) => {\n  // say hello\n  return `Hello, ${name}`\n}', value, onChange, label = 'Code', language = 'JavaScript', file = 'greet.js', saved, problem = null, onSave, actions, readOnly = false }: CodeEditorProps) {
  const reduced = useReducedMotion()
  const hintId = useId()
  const problemId = useId()
  const [own, setOwn] = useState(initial)
  const code = value ?? own
  const [at, setAt] = useState({ line: 0, column: 0 })
  const [trap, setTrap] = useState(true)
  const [glide, setGlide] = useState(false)
  const byPointer = useRef(false)

  const set = (v: string) => { setOwn(v); onChange?.(v) }
  const caret = (el: HTMLTextAreaElement) => {
    const before = el.value.slice(0, el.selectionStart).split('\n')
    setGlide(byPointer.current)
    setAt({ line: before.length - 1, column: before[before.length - 1]!.length })
  }
  /** Replaces a range through the browser so undo keeps working, with a fallback where that is missing. */
  const replace = (el: HTMLTextAreaElement, text: string, from: number, to: number) => {
    el.setSelectionRange(from, to)
    if (typeof document.execCommand === 'function' && document.execCommand(text ? 'insertText' : 'delete', false, text)) return
    el.setRangeText(text, from, to, 'end')
    set(el.value)
    caret(el)
  }
  const key = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    byPointer.current = false
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's' && onSave) {
      e.preventDefault()
      return onSave()
    }
    if (e.key === 'Escape') return setTrap(false)
    // Nothing to indent in a read-only file, so Tab leaves it as usual.
    if (readOnly) return
    const el = e.currentTarget
    const { selectionStart: start, selectionEnd: end } = el
    const lineStart = el.value.lastIndexOf('\n', start - 1) + 1
    if (e.key === 'Enter' && !e.shiftKey && !e.ctrlKey && !e.metaKey) {
      e.preventDefault()
      const line = el.value.slice(lineStart, start)
      const indent = /^\s*/.exec(line)![0] + (/[{[(]\s*$/.test(line) ? '  ' : '')
      return replace(el, `\n${indent}`, start, end)
    }
    if (e.key !== 'Tab' || !trap) return
    if (!e.shiftKey) {
      e.preventDefault()
      return replace(el, '  ', start, end)
    }
    const spaces = /^ {1,2}/.exec(el.value.slice(lineStart))?.[0].length ?? 0
    if (!spaces) return
    e.preventDefault()
    replace(el, '', lineStart, lineStart + spaces)
    el.setSelectionRange(Math.max(lineStart, start - spaces), Math.max(lineStart, end - spaces))
  }

  const rows = code.split('\n')
  const changed = changedLines(rows, saved)
  const state = readOnly ? 'Read only' : saved === undefined ? `${rows.length} ${rows.length === 1 ? 'line' : 'lines'}` : code === saved ? 'Saved' : changed.size ? `${changed.size} ${changed.size === 1 ? 'line' : 'lines'} changed` : 'Lines removed'

  return (
    <div className={s.root} data-invalid={problem ? '' : undefined} data-readonly={readOnly || undefined}>
      <header className={s.head}>
        <div className={s.title}>
          <span className={s.file}>{file}</span>
          <span className={s.meta}>
            {language}
            <span aria-hidden="true">·</span>
            <span className={s.stateSlot} role="status">
              <AnimatePresence mode="popLayout" initial={false}>
                <motion.span key={state} className={cx(s.state, saved !== undefined && code !== saved && s.dirty)} {...swap(1)} exit={{ ...swap(1).exit, transition: transitions.instant }} transition={{ ...transitions.enter, delay: transitions.instant.duration }}>{state}</motion.span>
              </AnimatePresence>
            </span>
          </span>
        </div>
        <div className={s.actions}>
          <CopyButton value={code} label="Copy code" iconOnly variant="plain" />
          {actions}
        </div>
      </header>
      <div className={s.scroll}>
        <pre aria-hidden="true" className={s.gutter}>{rows.map((_, i) => <span key={i} data-active={i === at.line || undefined} data-changed={changed.has(i) || undefined} data-problem={problem?.line === i + 1 || undefined}>{i + 1}</span>)}</pre>
        <div className={s.pane}>
          <motion.span aria-hidden="true" className={s.activeLine} initial={false} animate={{ y: `${at.line * 100}%` }} transition={reduced || !glide ? transitions.instant : transitions.press} />
          {problem && <span aria-hidden="true" className={s.problemLine} style={{ translate: `0 ${(problem.line - 1) * 100}%` }} />}
          <pre aria-hidden="true" className={s.code}>{highlight(code).map((p, i) => (typeof p === 'string' ? p : <span key={i} className={p.c}>{p.t}</span>))}{'\n'}</pre>
          <textarea className={s.input} aria-label={label} aria-describedby={problem ? `${problemId} ${hintId}` : hintId} aria-invalid={problem ? true : undefined} spellCheck={false} autoCapitalize="off" autoCorrect="off" value={code} readOnly={readOnly} wrap="off" onChange={(e) => { set(e.target.value); byPointer.current = false; caret(e.target) }} onKeyDown={key} onPointerDown={() => { byPointer.current = true }} onFocus={() => setTrap(true)} onSelect={(e) => caret(e.currentTarget)} />
        </div>
      </div>
      <AnimatePresence initial={false}>
        {problem && (
          <motion.div key="problem" className={s.clip} {...collapse}>
            <p id={problemId} className={s.problem} role="alert"><TriangleAlert size={iconSize.md} aria-hidden="true" /><span>Line {problem.line}: {problem.message}</span></p>
          </motion.div>
        )}
      </AnimatePresence>
      <div className={s.status}>
        <span>Ln {at.line + 1}, Col {at.column + 1}</span>
        <span id={hintId} className={s.hint}>{readOnly ? 'Select to copy' : 'Esc then Tab to leave'}</span>
      </div>
    </div>
  )
}
