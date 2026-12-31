'use client'
import { memo, useCallback, useEffect, useRef, useState, type CSSProperties, type KeyboardEvent as ReactKeyboardEvent, type PointerEvent as ReactPointerEvent } from 'react'
import SegmentedControl from '../segmented-control/segmented-control'
import { cx } from '../../../utilities/cx'
import styles from './virtual-keyboard.module.css'

export type VirtualKeyboardLayout = 'compact' | 'letters'

export interface VirtualKeyboardProps {
  /** Controlled text. */
  value?: string
  /** Initial text when uncontrolled. */
  defaultValue?: string
  /** Called with the new text after every key. */
  onValueChange?: (value: string) => void
  /** Called with the new text after every key (older name for onValueChange). */
  onChange?: (value: string) => void
  /** Compact is a 60% board with numbers and modifiers. Letters is three letter rows with shift, delete and a space bar. */
  layout?: VirtualKeyboardLayout
  /** Custom rows that override the layout. Single characters plus "space", "backspace", "enter", "shift", "tab", "caps", "ctrl", "opt", "cmd". */
  rows?: string[][]
  /** Longest text kept. Older characters drop off the start. */
  maxLength?: number
  /** Where physical keys are heard. "window" ignores other text fields and shortcuts with Command, Control or Alt. */
  listen?: 'focus' | 'window'
  /** Shown while the text is empty. */
  placeholder?: string
  /** Hides the typed text area when you render the value yourself. */
  showOutput?: boolean
  /** Accessible name for the board. */
  label?: string
  /** Keys cannot be pressed, on screen or from a physical keyboard. The text stays readable. */
  disabled?: boolean
  /** Extra class on the root. */
  className?: string
}

const compactRows: string[][] = [
  ['`', '1', '2', '3', '4', '5', '6', '7', '8', '9', '0', '-', '=', 'backspace'],
  ['tab', 'q', 'w', 'e', 'r', 't', 'y', 'u', 'i', 'o', 'p', '[', ']', '\\'],
  ['caps', 'a', 's', 'd', 'f', 'g', 'h', 'j', 'k', 'l', ';', "'", 'enter'],
  ['shift', 'z', 'x', 'c', 'v', 'b', 'n', 'm', ',', '.', '/', 'shift'],
  ['ctrl', 'opt', 'cmd', 'space', 'cmd', 'opt', 'ctrl'],
]
const letterRows: string[][] = [
  [...'qwertyuiop'],
  [...'asdfghjkl'],
  ['shift', ...'zxcvbnm', 'backspace'],
  ['space'],
]

/** Flex weight per cap, tuned so every compact row spans 15 units. */
function weight(id: string, layout: VirtualKeyboardLayout, custom: boolean): number {
  if (custom || layout === 'letters') {
    if (id === 'space') return 6
    if (id === 'shift' || id === 'backspace') return 1.5
    if (id === 'enter' || id === 'tab' || id === 'caps') return 1.6
    return 1
  }
  switch (id) {
    case 'backspace': return 2
    case 'tab': return 1.5
    case '\\': return 1.5
    case 'caps': return 1.8
    case 'enter': return 2.2
    case 'shift': return 2.5
    case 'space': return 7
    case 'cmd': return 1.5
    case 'ctrl':
    case 'opt': return 1.25
    default: return 1
  }
}

const legends: Record<string, string> = { backspace: '\u232b', shift: '\u21e7', enter: '\u21b5', tab: 'tab', caps: 'caps', ctrl: 'ctrl', opt: 'opt', cmd: 'cmd', space: '' }
const names: Record<string, string> = { backspace: 'Delete', shift: 'Capital for next key', enter: 'New line', tab: 'Tab', caps: 'caps, Capital lock', ctrl: 'ctrl, Control', opt: 'opt, Option', cmd: 'cmd, Command', space: 'Space bar' }
const small = new Set(['tab', 'caps', 'ctrl', 'opt', 'cmd', 'backspace', 'enter', 'shift'])
const shifted: Record<string, string> = { '`': '~', '1': '!', '2': '@', '3': '#', '4': '$', '5': '%', '6': '^', '7': '&', '8': '*', '9': '(', '0': ')', '-': '_', '=': '+', '[': '{', ']': '}', '\\': '|', ';': ':', "'": '"', ',': '<', '.': '>', '/': '?' }
const codeMap: Record<string, string> = { Minus: '-', Equal: '=', BracketLeft: '[', BracketRight: ']', Backslash: '\\', Semicolon: ';', Quote: "'", Comma: ',', Period: '.', Slash: '/', Backquote: '`', Space: 'space', Backspace: 'backspace', Enter: 'enter', NumpadEnter: 'enter', Tab: 'tab', CapsLock: 'caps', ShiftLeft: 'shift', ShiftRight: 'shift', ControlLeft: 'ctrl', ControlRight: 'ctrl', AltLeft: 'opt', AltRight: 'opt', MetaLeft: 'cmd', MetaRight: 'cmd' }

function capFor(e: KeyboardEvent | ReactKeyboardEvent): string | null {
  const code = e.code
  if (codeMap[code]) return codeMap[code]
  if (code.startsWith('Key')) return code.slice(3).toLowerCase()
  if (code.startsWith('Digit')) return code.slice(5)
  return null
}

interface CapProps {
  id: string
  flex: number
  pressed: boolean
  latched: boolean
  disabled: boolean
  onDown: (id: string) => void
  onUp: (id: string) => void
  onActivate: (id: string) => void
}

const Cap = memo(function Cap({ id, flex, pressed, latched, disabled, onDown, onUp, onActivate }: CapProps) {
  const legend = legends[id] ?? id
  const label = names[id] ?? id
  const toggle = id === 'shift' || id === 'caps'
  const down = (e: ReactPointerEvent<HTMLButtonElement>) => {
    // React still delivers pointer events to a disabled button.
    if (disabled || (e.pointerType === 'mouse' && e.button !== 0)) return
    // A pointer press leaves focus on the board, so Space and Enter typed next do not press this key again.
    e.preventDefault()
    try { e.currentTarget.setPointerCapture(e.pointerId) } catch { /* pointer already released */ }
    onDown(id)
    onActivate(id)
  }
  return (
    <button
      type="button"
      disabled={disabled}
      className={cx(styles.cap, small.has(id) && styles.small, id === 'enter' && styles.primary)}
      style={{ '--w': flex } as CSSProperties}
      data-pressed={pressed || undefined}
      data-latched={latched || undefined}
      aria-label={label}
      aria-pressed={toggle ? latched : undefined}
      onPointerDown={down}
      onPointerUp={() => onUp(id)}
      onPointerCancel={() => onUp(id)}
      onClick={(e) => { if (e.detail === 0) onActivate(id) }}
    >
      <span className={styles.face} aria-hidden="true">
        {legend && <span className={styles.legend}>{legend}</span>}
        {toggle && <span className={styles.lamp} />}
      </span>
    </button>
  )
})

function isTextTarget(t: EventTarget | null): boolean {
  if (!(t instanceof HTMLElement)) return false
  return t.isContentEditable || t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT'
}

/** An on screen keyboard for short notes. Typing on a physical keyboard or clicking a key presses the matching cap, lights the key and adds the character to the note above. */
export function VirtualKeyboard({
  value, defaultValue = '', onValueChange, onChange, layout = 'compact', rows, maxLength = 280,
  listen = 'focus', placeholder = 'Start typing', showOutput = true, label = 'Keyboard', disabled = false, className,
}: VirtualKeyboardProps) {
  const [inner, setInner] = useState(defaultValue)
  const text = value ?? inner
  const textRef = useRef(text)
  textRef.current = text
  const [pressed, setPressed] = useState<ReadonlySet<string>>(new Set())
  const [shiftLatch, setShiftLatch] = useState(false)
  const [capsOn, setCapsOn] = useState(false)
  const latchRef = useRef({ shift: false, caps: false })
  latchRef.current = { shift: shiftLatch, caps: capsOn }
  const rootRef = useRef<HTMLDivElement>(null)
  const outRef = useRef<HTMLDivElement>(null)

  const commit = useCallback((next: string) => {
    const clipped = next.length > maxLength ? next.slice(next.length - maxLength) : next
    setInner(clipped)
    onValueChange?.(clipped)
    onChange?.(clipped)
  }, [maxLength, onValueChange, onChange])

  const apply = useCallback((id: string, physicalChar?: string) => {
    const current = textRef.current
    if (id === 'backspace') return commit(current.slice(0, -1))
    if (id === 'enter') return commit(current + '\n')
    if (id === 'space') return commit(current + ' ')
    if (id === 'tab') return commit(current + '  ')
    if (id === 'shift') return setShiftLatch((s) => !s)
    if (id === 'caps') return setCapsOn((s) => !s)
    if (id === 'ctrl' || id === 'opt' || id === 'cmd') return
    if (physicalChar !== undefined) {
      setShiftLatch(false)
      return commit(current + physicalChar)
    }
    const { shift, caps } = latchRef.current
    let ch = id
    if (/^[a-z]$/.test(id)) ch = shift !== caps ? id.toUpperCase() : id
    else if (shift && shifted[id]) ch = shifted[id]
    if (shift) setShiftLatch(false)
    commit(current + ch)
  }, [commit])

  const mark = useCallback((id: string, on: boolean) => {
    setPressed((prev) => {
      if (prev.has(id) === on) return prev
      const next = new Set(prev)
      if (on) next.add(id)
      else next.delete(id)
      return next
    })
  }, [])

  useEffect(() => {
    const root = rootRef.current
    const target: HTMLElement | Window | null = listen === 'window' ? window : root
    if (!target || disabled) return
    const onDown = (ev: Event) => {
      const e = ev as KeyboardEvent
      if (e.metaKey || e.ctrlKey || e.altKey) { const id = capFor(e); if (id) mark(id, true); return }
      const inBoard = !!root && e.target instanceof Node && root.contains(e.target)
      // Page wide listening takes keys only when nothing else has focus and the board is on screen.
      if (listen === 'window' && !inBoard) {
        if (isTextTarget(e.target) || (e.target !== document.body && e.target !== document.documentElement)) return
        const box = root?.getBoundingClientRect()
        if (box && box.height > 0 && (box.bottom < 0 || box.top > window.innerHeight)) return
        // Space keeps scrolling the page until there is something to type after.
        if (e.key === ' ' && !textRef.current) return
      }
      const id = capFor(e)
      if (!id) return
      mark(id, true)
      if (e.key === 'Tab') return
      const onButton = inBoard && e.target instanceof HTMLButtonElement
      if (onButton && (e.key === 'Enter' || e.key === ' ')) return
      if (id === 'shift' || id === 'caps' || id === 'ctrl' || id === 'opt' || id === 'cmd') return
      e.preventDefault()
      if (e.key.length === 1) apply(id, e.key)
      else apply(id)
    }
    const onUp = (ev: Event) => {
      const id = capFor(ev as KeyboardEvent)
      if (id) mark(id, false)
    }
    const onBlur = () => setPressed(new Set())
    target.addEventListener('keydown', onDown)
    target.addEventListener('keyup', onUp)
    window.addEventListener('blur', onBlur)
    return () => {
      target.removeEventListener('keydown', onDown)
      target.removeEventListener('keyup', onUp)
      window.removeEventListener('blur', onBlur)
    }
  }, [listen, apply, mark, disabled])

  const down = useCallback((id: string) => mark(id, true), [mark])
  const up = useCallback((id: string) => mark(id, false), [mark])
  const activate = useCallback((id: string) => apply(id), [apply])

  const board = rows ?? (layout === 'letters' ? letterRows : compactRows)
  const lines = text.split('\n')
  const cols = Math.max(...board.map((r) => r.reduce((n, id) => n + weight(id, layout, !!rows), 0)))

  useEffect(() => {
    const el = outRef.current
    if (el) el.scrollTop = el.scrollHeight
  }, [text])

  return (
    <div ref={rootRef} className={cx(styles.root, className)} data-disabled={disabled || undefined} tabIndex={-1} onPointerDown={() => rootRef.current?.focus({ preventScroll: true })}>
      {showOutput && (
        <div>
          <div ref={outRef} className={styles.output} role="textbox" aria-multiline="true" aria-readonly="true" aria-label="Typed text" tabIndex={0}>
            {text === '' ? (
              <span className={styles.line}><span className={styles.caret} aria-hidden="true" /><span className={styles.placeholder}>{placeholder}</span></span>
            ) : (
              lines.map((line, li) => (
                <span key={li} className={styles.line}>
                  {[...line].map((ch, ci) => <span key={`${li}-${ci}`} className={styles.ch}>{ch}</span>)}
                  {li === lines.length - 1 && <span key={text.length} className={styles.caret} aria-hidden="true" />}
                </span>
              ))
            )}
          </div>
          {text.length > maxLength * 0.8 && <span className={styles.count} role="status">{maxLength - text.length} characters left</span>}
        </div>
      )}
      <div className={styles.frame}>
          <div className={styles.board} role="group" aria-label={label} style={{ '--cols': cols } as CSSProperties}>
            {board.map((row, ri) => (
              <div key={ri} className={styles.row} data-indent={layout === 'letters' && !rows && ri === 1 ? '' : undefined}>
                {row.map((id, ci) => (
                  <Cap
                    key={`${id}-${ci}`}
                    id={id}
                    flex={weight(id, layout, !!rows)}
                    pressed={pressed.has(id)}
                    latched={(id === 'shift' && shiftLatch) || (id === 'caps' && capsOn)}
                    onDown={down}
                    onUp={up}
                    onActivate={activate}
                    disabled={disabled}
                  />
                ))}
              </div>
            ))}
          </div>
      </div>
    </div>
  )
}

/** Keyboard with a switch under it to change between the compact and letters boards. Typing anywhere on the page presses its keys. */
export function VirtualKeyboardDemo(props: VirtualKeyboardProps) {
  const [layout, setLayout] = useState<VirtualKeyboardLayout>(props.layout ?? 'compact')
  // Phones start on the letters board, whose keys are wide enough to tap.
  useEffect(() => {
    if (!props.layout && window.matchMedia?.('(max-width: 480px)').matches) setLayout('letters')
  }, [props.layout])
  return (
    <div className={styles.demo}>
      <VirtualKeyboard listen="window" {...props} layout={layout} />
      <SegmentedControl
        label="Board style"
        value={layout}
        onValueChange={(v) => setLayout(v === 'letters' ? 'letters' : 'compact')}
        options={[{ value: 'compact', label: 'Compact' }, { value: 'letters', label: 'Letters' }]}
      />
    </div>
  )
}
