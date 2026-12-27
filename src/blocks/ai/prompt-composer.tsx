'use client'
import { iconSize } from '../../design-system/tokens/tokens'
import * as Menu from '@radix-ui/react-dropdown-menu'
import { AnimatePresence, motion } from 'motion/react'
import { Archive, Camera, Check, ChevronDown, ChevronRight, Compass, CornerDownLeft, FileText, FlaskConical, Leaf, Mic, PenLine, Plus, RotateCcw, SlidersHorizontal, Square, Stethoscope, Upload, Wind, X } from 'lucide-react'
import { useEffect, useId, useLayoutEffect, useMemo, useRef, useState, type ClipboardEvent, type KeyboardEvent, type ReactNode } from 'react'
import { Tooltip } from '../../components/overlays/tooltip/tooltip'
import { TextMorph } from '../../components/typography/text-morph/text-morph'
import { transitions } from '../../design-system/motion/presets'
import { useReducedMotion } from '../../hooks/use-reduced-motion'
import { useInterval } from '../../hooks/use-timers'
import { cx } from '../../utilities/cx'
import { Button } from '../../components/actions/button/button'
import { GlideHighlight } from '../../design-system/motion/indicator'
import styles from './prompt-composer.module.css'

export type ComposerEffort = 'Low' | 'Medium' | 'High'

export interface ComposerModel {
  id: string
  /** Full name shown in the model menu. */
  name: string
  /** Short name shown on the model chip. */
  short: string
  /** One line description in the menu. */
  note: string
  /** Glyph family for the model. */
  mark: 'claude' | 'openai' | 'gemini'
  defaultEffort: ComposerEffort
}

export interface Suggestion {
  id: string
  label: string
  prompt: string
  icon?: 'summary' | 'draft' | 'bug'
}

export interface ComposerAttachment {
  name: string
  kind: 'file' | 'paste' | 'drive' | 'github' | 'screenshot'
}

export interface ComposerMessage {
  text: string
  /** Commands and mentions found in the text. */
  tokens: string[]
  attachments: ComposerAttachment[]
  model: string
  effort: ComposerEffort
  webSearch: boolean
  thinking: boolean
}

export const sampleModels: ComposerModel[] = [
  { id: 'fenwick-large', name: 'Fenwick Large', short: 'Fenwick L', note: 'Best for complex case reviews', mark: 'claude', defaultEffort: 'Medium' },
  { id: 'fenwick-mid', name: 'Fenwick Mid', short: 'Fenwick M', note: 'Balanced for daily notes', mark: 'claude', defaultEffort: 'Medium' },
  { id: 'fenwick-quick', name: 'Fenwick Quick', short: 'Fenwick Q', note: 'Fast for short lookups', mark: 'claude', defaultEffort: 'Low' },
  { id: 'tarn-2', name: 'Tarn 2', short: 'Tarn 2', note: 'Careful step by step reasoning', mark: 'openai', defaultEffort: 'Medium' },
  { id: 'orrery-4', name: 'Orrery 4', short: 'Orrery 4', note: 'Long records and photos', mark: 'gemini', defaultEffort: 'Medium' },
]

export const sampleSuggestions: Suggestion[] = [
  { id: 'history', label: 'Check which of Biscuit\u2019s vaccines are overdue', prompt: 'Check which of Biscuit\u2019s vaccines are overdue and list the due dates.', icon: 'summary' },
  { id: 'aftercare', label: 'Write an aftercare card for Ilario Pesce', prompt: 'Write a short aftercare card for Ilario Pesce about his cat\u2019s dental cleaning.', icon: 'draft' },
  { id: 'limp', label: 'Work out why Tuesday\u2019s calf is lame', prompt: 'Work out the likely causes of the lame calf from Tuesday\u2019s farm call and suggest next steps.', icon: 'bug' },
]

const efforts: ComposerEffort[] = ['Low', 'Medium', 'High']
const effortText: Record<ComposerEffort, string> = { Low: 'Brief', Medium: 'Standard', High: 'Thorough' }
const commands = [
  { value: '/recap', note: 'Condense a record or file' },
  { value: '/handout', note: 'Write a card for the owner' },
  { value: '/walkthrough', note: 'Step through a finding' },
  { value: '/dose', note: 'Check a dose range' },
]
const mentionGroups = [
  { group: 'Patient records', options: [{ value: '@biscuit-chart', note: 'Beagle, 6 years' }, { value: '@rabies-schedule.pdf', note: 'Vaccine PDF' }] },
  { group: 'Reference sheets', options: [{ value: '@route-sheet-tue', note: 'Tuesday route' }, { value: '@formulary', note: 'Clinic formulary' }] },
]
const reply = 'This reply is a simulation, so nothing left your browser. Pass onSend and return an async iterable of text to stream a real answer into this thread. Stop cancels the signal you receive, and progress and errors are handled for you.'

type Phase = 'idle' | 'thinking' | 'streaming' | 'done' | 'stopped' | 'error'
type Upload = ComposerAttachment & { id: number; progress: number }
type Option = { value: string; note: string; group?: string }

const isAsyncIterable = (value: unknown): value is AsyncIterable<string> =>
  typeof value === 'object' && value !== null && Symbol.asyncIterator in value

function wait(ms: number, signal: AbortSignal) {
  return new Promise<void>((resolve, reject) => {
    if (signal.aborted) return reject(new DOMException('Aborted', 'AbortError'))
    const id = window.setTimeout(() => { signal.removeEventListener('abort', stop); resolve() }, ms)
    const stop = () => { window.clearTimeout(id); reject(new DOMException('Aborted', 'AbortError')) }
    signal.addEventListener('abort', stop, { once: true })
  })
}

function ModelMark({ mark }: { mark: ComposerModel['mark'] }) {
  const Icon = mark === 'claude' ? Leaf : mark === 'openai' ? Compass : Wind
  return <Icon className={styles.mark} data-mark={mark} size={iconSize.md} strokeWidth={2.25} aria-hidden="true" />
}

const suggestionIcon = { summary: FileText, draft: PenLine, bug: Stethoscope } as const

function Ring({ value, className }: { value: number; className?: string }) {
  const r = 15
  const c = 2 * Math.PI * r
  return (
    <svg className={className} viewBox="0 0 36 36" aria-hidden="true">
      <circle className={styles.ringTrack} cx="18" cy="18" r={r} />
      <circle className={styles.ringValue} cx="18" cy="18" r={r} strokeDasharray={c} strokeDashoffset={c * (1 - Math.min(1, Math.max(0, value)))} />
    </svg>
  )
}

/** The practice assistant prompt box: one mode menu beside the add and dictate buttons, an inline command list, attachments, starter chips and a streaming reply in a ruled thread. Simulated unless onSend streams. */
export function PromptComposer({
  onSend,
  greeting = 'What do you need before the next visit?',
  suggestions = sampleSuggestions,
  models = sampleModels,
  defaultModel,
  placeholder = 'Ask about a patient, / for commands, @ for records',
  maxLength = 4000,
  className,
}: {
  /** Called with every sent message. Return an async iterable of text deltas to stream a real reply. Stop aborts the signal. */
  onSend?: (message: ComposerMessage, options: { signal: AbortSignal }) => void | Promise<void> | AsyncIterable<string>
  /** Heading shown before the first message. */
  greeting?: string
  /** Up to three starter chips shown under the composer. */
  suggestions?: Suggestion[]
  /** Models in the model menu. */
  models?: ComposerModel[]
  /** Id of the model selected first. Defaults to the first model. */
  defaultModel?: string
  /** Placeholder of the empty textarea. */
  placeholder?: string
  /** Character limit. A ring counter appears at 80 percent. */
  maxLength?: number
  /** Class on the root element. */
  className?: string
}) {
  const reduced = useReducedMotion()
  const uid = useId()
  const area = useRef<HTMLTextAreaElement>(null)
  const files = useRef<HTMLInputElement>(null)
  const abort = useRef<AbortController | null>(null)
  const nextId = useRef(1)
  const [text, setText] = useState('')
  const [caret, setCaret] = useState(0)
  const [active, setActive] = useState(0)
  const [dismissed, setDismissed] = useState('')
  const [modelId, setModelId] = useState(defaultModel ?? models[0]?.id ?? '')
  const [effort, setEffort] = useState<ComposerEffort>(models.find((m) => m.id === (defaultModel ?? models[0]?.id))?.defaultEffort ?? 'Medium')
  const [web, setWeb] = useState(false)
  const [thinking, setThinking] = useState(false)
  const [listening, setListening] = useState(false)
  const [uploads, setUploads] = useState<Upload[]>([])
  const [sent, setSent] = useState<ComposerMessage | null>(null)
  const [phase, setPhase] = useState<Phase>('idle')
  const [chunks, setChunks] = useState<string[]>([])
  const [progress, setProgress] = useState(0)
  const [status, setStatus] = useState('')
  const model = models.find((m) => m.id === modelId) ?? models[0]

  useEffect(() => () => abort.current?.abort(), [])
  useInterval(() => setUploads((list) => list.map((u) => (u.progress < 1 ? { ...u, progress: Math.min(1, u.progress + 0.12) } : u))), uploads.some((u) => u.progress < 1) ? 120 : null)
  useLayoutEffect(() => {
    const el = area.current
    if (!el) return
    el.style.height = 'auto'
    el.style.height = `${Math.min(el.scrollHeight, 8 * 24)}px`
  }, [text])

  const busy = phase === 'thinking' || phase === 'streaming'
  const uploading = uploads.some((u) => u.progress < 1)
  const over = text.length > maxLength
  const ready = text.trim().length > 0 && !uploading && !over

  const before = text.slice(0, caret)
  const slash = /(?:^|\n)(\/\S*)$/.exec(before)
  const at = /(?:^|\s)(@\S*)$/.exec(before)
  const trigger = slash?.[1] ?? at?.[1] ?? ''
  const options = useMemo<Option[]>(() => {
    if (!trigger || dismissed === trigger) return []
    const key = trigger.toLowerCase()
    if (trigger.startsWith('/')) return commands.filter((c) => c.value.startsWith(key))
    return mentionGroups.flatMap((g) => g.options.filter((o) => o.value.toLowerCase().startsWith(key)).map((o) => ({ ...o, group: g.group })))
  }, [trigger, dismissed])
  const listOpen = options.length > 0 && !options.some((o) => o.value === trigger)
  const activeIndex = Math.min(active, Math.max(0, options.length - 1))

  const insert = (value: string) => {
    const start = caret - trigger.length
    const next = `${text.slice(0, start)}${value} ${text.slice(caret)}`
    setText(next)
    const pos = start + value.length + 1
    setCaret(pos)
    window.requestAnimationFrame(() => { area.current?.focus(); area.current?.setSelectionRange(pos, pos) })
  }

  const addUpload = (name: string, kind: ComposerAttachment['kind'], progress = 0) => setUploads((list) => [...list, { id: nextId.current++, name, kind, progress }])

  async function run(message: ComposerMessage) {
    abort.current?.abort()
    const ctrl = new AbortController()
    abort.current = ctrl
    setSent(message)
    setChunks([])
    setProgress(0)
    setPhase('thinking')
    setStatus('Question sent. The reply is simulated unless onSend streams one.')
    try {
      const result = onSend?.(message, { signal: ctrl.signal })
      if (isAsyncIterable(result)) {
        let words = 0
        for await (const delta of result) {
          if (ctrl.signal.aborted) break
          words += delta.split(/\s+/).filter(Boolean).length
          setPhase('streaming')
          setChunks((c) => [...c, delta])
          setProgress(1 - 1 / (1 + words / 40))
        }
      } else {
        await result
        await wait(message.thinking || message.webSearch ? 1200 : 650, ctrl.signal)
        setPhase('streaming')
        const words = reply.split(/(?<=\s)/)
        for (let i = 0; i < words.length; i += 2) {
          setChunks((c) => [...c, words.slice(i, i + 2).join('')])
          setProgress(Math.min(1, (i + 2) / words.length))
          await wait(reduced ? 20 : 70, ctrl.signal)
        }
      }
      if (ctrl.signal.aborted) throw new DOMException('Aborted', 'AbortError')
      setProgress(1)
      setPhase('done')
      setStatus('Answer complete.')
    } catch (error) {
      if (ctrl.signal.aborted) { setPhase('stopped'); setStatus('Answer stopped.') }
      else { setPhase('error'); setStatus(`The answer failed: ${error instanceof Error ? error.message : 'unknown error'}`) }
    }
  }

  function send() {
    if (busy) { abort.current?.abort(); return }
    if (!ready) {
      setStatus(uploading ? 'Wait for the attachments to finish.' : over ? 'The question is over the length limit.' : 'Write a question first.')
      return
    }
    const tokens = text.match(/(?:^|\s)([/@]\S+)/g)?.map((t) => t.trim()) ?? []
    const message: ComposerMessage = { text: text.trim(), tokens, attachments: uploads.map(({ name, kind }) => ({ name, kind })), model: model?.id ?? '', effort, webSearch: web, thinking }
    setText('')
    setCaret(0)
    setUploads([])
    void run(message)
  }

  function onKeyDown(e: KeyboardEvent<HTMLTextAreaElement>) {
    if (listOpen) {
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); setActive((activeIndex + (e.key === 'ArrowDown' ? 1 : options.length - 1)) % options.length); return }
      if (e.key === 'Enter' || e.key === 'Tab') { e.preventDefault(); insert(options[activeIndex].value); return }
      if (e.key === 'Escape') { e.preventDefault(); setDismissed(trigger); return }
    }
    if (e.key === 'Escape') {
      if (listening) { setListening(false); setStatus('Dictation cancelled.'); return }
      if (busy) { abort.current?.abort(); return }
    }
    if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); send() }
  }

  function onPaste(e: ClipboardEvent<HTMLTextAreaElement>) {
    const pasted = e.clipboardData.getData('text')
    if (pasted.length > 600) {
      e.preventDefault()
      addUpload('Pasted text', 'paste', 1)
      setStatus('The long paste was added as an attachment.')
    }
  }

  const chooseModel = (id: string) => {
    const next = models.find((m) => m.id === id)
    if (!next) return
    setModelId(id)
    setEffort(next.defaultEffort)
    setStatus(`Model ${next.name}, ${effortText[next.defaultEffort]} effort.`)
  }

  const ratio = text.length / maxLength
  const thread = sent !== null
  const still = reduced ? transitions.instant : undefined
  const summary: ReactNode = (() => {
    if (!sent) return null
    if (phase === 'thinking') return <span className={styles.shimmer}>{sent.webSearch ? 'Cross-checking records' : 'Thinking it through'}</span>
    return (
      <>
        {sent.webSearch && <span className={styles.step}>Cross-checked 6 records</span>}
        {sent.thinking && <span className={styles.step}>Showed its working</span>}
      </>
    )
  })()

  return (
    <div className={cx(styles.root, thread && styles.thread, className)} data-house="">
      <div className={styles.stage}>
        {thread ? (
          <div className={styles.messages} aria-label="Conversation">
            <motion.div className={styles.turn} initial={reduced ? false : { opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={still ?? transitions.press}>
              <span className={styles.who}>You</span>
              <div className={styles.bubble}>
                {sent.text}
                {sent.attachments.length > 0 && <span className={styles.bubbleFiles}>{sent.attachments.map((a) => a.name).join(', ')}</span>}
              </div>
            </motion.div>
            <div className={styles.turn}>
              <span className={styles.who}>Assistant</span>
              <div className={styles.answer}>
                <div className={styles.steps}>{summary}</div>
                {chunks.length > 0 && <p className={styles.reply}>{chunks.map((c, i) => <span key={i} className={styles.chunk}>{c}</span>)}</p>}
                {phase === 'stopped' && <p className={styles.note}>You stopped this answer.</p>}
                {phase === 'error' && <p className={styles.error}>The answer failed.</p>}
                {(phase === 'done' || phase === 'stopped' || phase === 'error') && sent && (
                  <Button type="button" variant="ghost" size="sm" className={styles.retry} onClick={() => void run(sent)}><RotateCcw size={iconSize.sm} aria-hidden="true" /> Ask again</Button>
                )}
              </div>
            </div>
          </div>
        ) : (
          <h2 className={styles.greeting}>{greeting}</h2>
        )}

        <motion.div layout="position" transition={still ?? transitions.spring} className={styles.dock}>
          <div className={styles.composer}>
            {uploads.length > 0 && (
              <ul className={styles.chips} aria-label="Attachments">
                <AnimatePresence initial={false}>
                  {uploads.map((u) => (
                    <motion.li key={u.id} layout="position" className={styles.attach} initial={reduced ? false : { opacity: 0, scale: 0.9 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.95, transition: reduced ? transitions.instant : transitions.exit }} transition={still ?? transitions.press}>
                      <span className={styles.attachIcon}>{u.progress < 1 ? <Ring value={u.progress} className={styles.attachRing} /> : <Check size={iconSize.sm} aria-hidden="true" />}</span>
                      <span className={styles.attachName}>{u.name}</span>
                      <Button type="button" variant="ghost" size="xs" iconOnly className={styles.attachRemove} aria-label={u.progress < 1 ? `Cancel upload of ${u.name}` : `Remove ${u.name}`} onClick={() => setUploads((l) => l.filter((x) => x.id !== u.id))}><X size={iconSize.xs} /></Button>
                    </motion.li>
                  ))}
                </AnimatePresence>
              </ul>
            )}

            {/* reuse-ok: chromeless auto-growing combobox inside the composer; Textarea forces a visible label, border and minimum height */}
            <textarea
              ref={area}
              className={styles.input}
              rows={1}
              aria-label="Your question"
              aria-describedby={`${uid}-hint`}
              aria-controls={listOpen ? `${uid}-list` : undefined}
              aria-activedescendant={listOpen ? `${uid}-o${activeIndex}` : undefined}
              aria-expanded={listOpen}
              role="combobox"
              aria-autocomplete="list"
              placeholder={placeholder}
              value={text}
              onChange={(e) => { setText(e.target.value); setCaret(e.target.selectionStart); setActive(0); setDismissed('') }}
              onSelect={(e) => setCaret(e.currentTarget.selectionStart)}
              onKeyDown={onKeyDown}
              onPaste={onPaste}
            />
            <span id={`${uid}-hint`} className={styles.srOnly}>Enter asks. Shift Enter adds a line. Type / for commands or @ for patient records and reference sheets.</span>

            {listOpen && (
              <ul className={styles.list} role="listbox" id={`${uid}-list`} aria-label={trigger.startsWith('/') ? 'Commands' : 'Records and reference sheets'}>
                <GlideHighlight hover="[data-glide-row]" className={styles.glide} />
                {options.map((o, i) => (
                  <li key={o.value} role="presentation">
                    {o.group && options[i - 1]?.group !== o.group && <span className={styles.group}>{o.group}</span>}
                    {/* reuse-ok: listbox option row, one hit area; focus stays in the textarea */}
                    <button type="button" tabIndex={-1} role="option" id={`${uid}-o${i}`} aria-selected={i === activeIndex} data-active={i === activeIndex || undefined} data-glide-row="" className={styles.option} onMouseDown={(e) => e.preventDefault()} onClick={() => insert(o.value)}>
                      <span>{o.value}</span><span className={styles.optionNote}>{o.note}</span>
                    </button>
                  </li>
                ))}
              </ul>
            )}

            <div className={styles.toolbar}>
              <Menu.Root>
                <Tooltip content="Add to message">
                  <Menu.Trigger asChild><Button type="button" variant="ghost" size="sm" iconOnly aria-label="Add to message"><Plus size={iconSize.lg} /></Button></Menu.Trigger>
                </Tooltip>
                <Menu.Portal>
                  <Menu.Content data-house="" className={styles.menu} align="start" sideOffset={8} onCloseAutoFocus={(e) => { e.preventDefault(); area.current?.focus() }}>
                    <Menu.Item className={styles.menuItem} onSelect={() => files.current?.click()}><Upload size={iconSize.md} /> Attach files</Menu.Item>
                    <Menu.Item className={styles.menuItem} onSelect={() => { addUpload('visit-notes.doc', 'drive'); setStatus('The clinic vault is simulated in this preview.') }}><Archive size={iconSize.md} /> Pull from the clinic vault</Menu.Item>
                    <Menu.Item className={styles.menuItem} onSelect={() => { addUpload('bloodwork-biscuit.csv', 'github'); setStatus('Lab results are simulated in this preview.') }}><FlaskConical size={iconSize.md} /> Add lab results</Menu.Item>
                    <Menu.Item className={styles.menuItem} onSelect={() => { addUpload('Paw photo.png', 'screenshot'); setStatus('Photos are simulated in this preview.') }}><Camera size={iconSize.md} /> Snap a photo</Menu.Item>
                  </Menu.Content>
                </Menu.Portal>
              </Menu.Root>
              {/* reuse-ok: hidden picker opened from the menu item; FileDropzone has no open() and draws its own target and list */}
              <input ref={files} type="file" multiple className={styles.srOnly} tabIndex={-1} aria-label="Upload files" onChange={(e) => { [...(e.target.files ?? [])].forEach((f) => addUpload(f.name, 'file')); e.target.value = ''; setStatus('Uploading files.') }} />

              {model && (
                <Menu.Root>
                  <Menu.Trigger asChild>
                    <Button type="button" variant="ghost" size="sm" className={styles.model}>
                      <SlidersHorizontal size={iconSize.md} aria-hidden="true" />
                      <span className={styles.modelName}>Mode</span>
                      <span className={styles.effort}><TextMorph>{`${model.short}, ${effortText[effort]}`}</TextMorph></span>
                      {web || thinking ? <span className={styles.srOnly}>, extras on</span> : null}
                      <ChevronDown size={iconSize.sm} className={styles.chevron} aria-hidden="true" />
                    </Button>
                  </Menu.Trigger>
                  <Menu.Portal>
                    <Menu.Content data-house="" className={styles.menu} align="start" sideOffset={8} onCloseAutoFocus={(e) => { e.preventDefault(); area.current?.focus() }}>
                      <Menu.Label className={styles.menuLabel}>Engine</Menu.Label>
                      <Menu.RadioGroup value={model.id} onValueChange={chooseModel}>
                        {models.map((m) => (
                          <Menu.RadioItem key={m.id} value={m.id} className={cx(styles.menuItem, styles.modelItem)}>
                            <ModelMark mark={m.mark} />
                            <span className={styles.modelText}><span>{m.name}</span><span className={styles.optionNote}>{m.note}</span></span>
                            <Menu.ItemIndicator className={styles.indicator}><Check size={iconSize.sm} /></Menu.ItemIndicator>
                          </Menu.RadioItem>
                        ))}
                      </Menu.RadioGroup>
                      <Menu.Separator className={styles.separator} />
                      <Menu.Label className={styles.menuLabel}>Depth of answer</Menu.Label>
                      <div className={styles.efforts} role="radiogroup" aria-label="Depth of answer" onKeyDown={(e) => {
                        if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return
                        e.preventDefault(); e.stopPropagation()
                        const i = efforts.indexOf(effort)
                        setEffort(efforts[(i + (e.key === 'ArrowRight' ? 1 : efforts.length - 1)) % efforts.length])
                      }}>
                        {efforts.map((f) => (
                          <Menu.Item key={f} role="radio" aria-checked={f === effort} className={styles.effortItem} data-on={f === effort || undefined} onSelect={(e) => { e.preventDefault(); setEffort(f); setStatus(`Depth ${effortText[f]}.`) }}>{effortText[f]}</Menu.Item>
                        ))}
                      </div>
                      <Menu.Separator className={styles.separator} />
                      <Menu.Label className={styles.menuLabel}>Extras</Menu.Label>
                      <Menu.CheckboxItem className={cx(styles.menuItem, styles.modelItem)} checked={web} onCheckedChange={(v) => { setWeb(v); setStatus(v ? 'Cross-checking is on.' : 'Cross-checking is off.') }} onSelect={(e) => e.preventDefault()}>
                        <span className={styles.modelText}><span>Cross-check records</span><span className={styles.optionNote}>Compare against the chart and formulary</span></span>
                        <Menu.ItemIndicator className={styles.indicator}><Check size={iconSize.sm} /></Menu.ItemIndicator>
                      </Menu.CheckboxItem>
                      <Menu.CheckboxItem className={cx(styles.menuItem, styles.modelItem)} checked={thinking} onCheckedChange={(v) => { setThinking(v); setStatus(v ? 'Showing the working is on.' : 'Showing the working is off.') }} onSelect={(e) => e.preventDefault()}>
                        <span className={styles.modelText}><span>Show the working</span><span className={styles.optionNote}>List the steps behind the answer</span></span>
                        <Menu.ItemIndicator className={styles.indicator}><Check size={iconSize.sm} /></Menu.ItemIndicator>
                      </Menu.CheckboxItem>
                    </Menu.Content>
                  </Menu.Portal>
                </Menu.Root>
              )}

              <span className={styles.spacer} />

              <Button type="button" variant="ghost" size="sm" className={cx(styles.tool, listening && styles.listening)} aria-pressed={listening} aria-label="Dictate" onClick={() => { setListening(!listening); setStatus(listening ? 'Dictation stopped.' : 'Dictation is simulated in this preview.') }}>
                {listening ? <span className={styles.wave} aria-hidden="true"><i /><i /><i /><i /></span> : <Mic size={iconSize.md} aria-hidden="true" />}
                <span className={styles.toolLabel}>Dictate</span>
              </Button>

              {ratio >= 0.8 && <span className={cx(styles.counter, ratio >= 0.95 && styles.warn)} role="img" aria-label={`${text.length} of ${maxLength} characters`}><Ring value={ratio} className={styles.counterRing} /></span>}

              <Button type="button" variant={ready && !busy ? 'primary' : 'secondary'} size="sm" className={styles.send} data-ready={ready || undefined} aria-disabled={!busy && !ready} aria-label={busy ? 'Stop generating' : over ? 'Ask with the message over the limit' : uploading ? 'Ask after uploads finish' : 'Ask'} onClick={send}>
                {busy && <span className={styles.sendTrack} aria-hidden="true"><motion.span className={styles.sendFill} initial={false} animate={{ scaleX: progress }} transition={still ?? transitions.spring} /></span>}
                <AnimatePresence mode="popLayout" initial={false}>
                  <motion.span key={busy ? 'stop' : 'send'} className={styles.glyph} initial={reduced ? false : { opacity: 0, scale: 0.8, y: busy ? 0 : 4 }} animate={{ opacity: 1, scale: 1, y: 0 }} exit={reduced ? { opacity: 0, transition: transitions.instant } : { opacity: 0, y: busy ? 0 : -4, transition: transitions.exit }} transition={still ?? transitions.morph}>
                    {busy ? <Square size={iconSize.xs} fill="currentColor" aria-hidden="true" /> : <CornerDownLeft size={iconSize.md} aria-hidden="true" />}
                    <span>{busy ? 'Stop' : 'Ask'}</span>
                  </motion.span>
                </AnimatePresence>
              </Button>
            </div>
          </div>

          <AnimatePresence initial={false}>
            {!thread && suggestions.length > 0 && (
              <motion.section key="suggestions" className={styles.starters} aria-label="Starting points" exit={reduced ? { opacity: 0, transition: transitions.instant } : { opacity: 0, transition: transitions.exit }}>
                <h3 className={styles.startersHead}>Try one of these</h3>
                <ul className={styles.suggestions}>
                  {suggestions.slice(0, 3).map((s) => {
                    const Icon = suggestionIcon[s.icon ?? 'summary']
                    return (
                      <li key={s.id}>
                        <Button type="button" variant="secondary" size="sm" className={styles.suggestion} onClick={() => { setText(s.prompt); setCaret(s.prompt.length); area.current?.focus() }}><Icon size={iconSize.md} aria-hidden="true" /><span className={styles.suggestionText}>{s.label}</span><ChevronRight size={iconSize.sm} className={styles.go} aria-hidden="true" /></Button>
                      </li>
                    )
                  })}
                </ul>
              </motion.section>
            )}
          </AnimatePresence>
        </motion.div>
      </div>
      <p className={styles.srOnly} role="status" aria-live="polite">{status}</p>
    </div>
  )
}
